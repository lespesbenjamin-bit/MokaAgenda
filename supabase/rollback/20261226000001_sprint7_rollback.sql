-- ════════════════════════════════════════════════════════════════════
-- RETOUR ARRIÈRE du Sprint 7 (20261226000001_sprint7_lancement.sql)
-- À n'exécuter QUE si le Sprint 7 doit être annulé, APRÈS une sauvegarde,
-- et APRÈS avoir remis en production le déploiement Vercel du Sprint 6.
-- Supprime : journal d'audit, incidents, réglages de notifications, offres et
-- abonnements, demandes RGPD, messages de contact, et les emails en file des
-- nouveaux types. Ne touche à aucun rendez-vous, cliente, paiement ou remboursement.
-- ════════════════════════════════════════════════════════════════════
begin;

drop trigger if exists payments_notify on public.payments;
drop trigger if exists refunds_notify on public.refunds;
drop trigger if exists businesses_sprint7_defaults on public.businesses;

drop function if exists public.server_job_op(text, text, bigint, text);
drop function if exists public.admin_is_platform_admin();
drop function if exists public.admin_overview();
drop function if exists public.admin_businesses();
drop function if exists public.admin_set_suspension(uuid, boolean, text);
drop function if exists public.admin_upsert_plan(jsonb);
drop function if exists public.admin_set_business_plan(uuid, text, text);
drop function if exists public.admin_lists();
drop function if exists public.admin_close_item(text, uuid, text);
drop function if exists public.business_status(uuid);
drop function if exists public.public_contact(jsonb);
drop function if exists public.public_plans();
drop function if exists public.request_account_deletion(uuid, text);
drop function if exists public.export_customer_data(uuid);
drop function if exists public.anonymize_customer(uuid, text);
drop function if exists public.log_sensitive_action(uuid, text, text, text);
drop function if exists private.notification_data(public.notifications);
drop function if exists private.record_incident(text, text, text, text, uuid, jsonb);
drop function if exists private.require_platform_admin();
drop function if exists private.queue_payment_notifications();
drop function if exists private.business_sprint7_defaults();
drop function if exists private.pro_email(uuid);

drop table if exists public.support_requests;
drop table if exists public.subscription_invoices;
drop table if exists public.business_subscriptions;
drop table if exists public.plans;
drop table if exists public.data_requests;
drop table if exists public.notification_settings;
drop table if exists public.app_incidents;
drop table if exists public.audit_log;
drop function if exists private.audit_guard();
drop function if exists private.audit(uuid, text, text, text, text, jsonb);

-- Notifications : retour aux types et statuts du Sprint 4.
delete from public.notifications where kind not in ('booking_confirmed_customer', 'booking_new_pro',
    'booking_cancelled_customer', 'booking_cancelled_pro',
    'booking_rescheduled_customer', 'booking_rescheduled_pro',
    'reminder_customer');
update public.notifications set status = 'pending' where status = 'sending';
drop index if exists public.notifications_dedupe_uidx;
alter table public.notifications drop column if exists payload, drop column if exists dedupe_key, drop column if exists locked_at;
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('booking_confirmed_customer', 'booking_new_pro',
    'booking_cancelled_customer', 'booking_cancelled_pro',
    'booking_rescheduled_customer', 'booking_rescheduled_pro',
    'reminder_customer'));
alter table public.notifications drop constraint notifications_status_check;
alter table public.notifications add constraint notifications_status_check check (status in ('pending', 'sent', 'failed', 'skipped', 'simulated'));

-- Fonctions redéfinies par le Sprint 7 : versions du Sprint 4.
create or replace function private.bookable_business(p_slug text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.id
  from public.businesses b
  join public.business_settings s on s.business_id = b.id
  where b.slug = lower(btrim(p_slug)) and s.booking_enabled
  limit 1;
$$;

create or replace function private.queue_booking_notifications(p_appointment uuid, p_event text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a record;
  v_out jsonb := '[]'::jsonb;
  v_id uuid;
  v_kind text;
begin
  select a.id, a.business_id, coalesce(a.conditions_snapshot ->> 'customer_email', c.email) as customer_email,
         coalesce(s.notification_email, b.email) as pro_email
    into v_a
  from public.appointments a
  join public.customers c on c.id = a.customer_id
  join public.businesses b on b.id = a.business_id
  left join public.business_settings s on s.business_id = a.business_id
  where a.id = p_appointment;

  if v_a.customer_email is not null then
    v_kind := 'booking_' || p_event || '_customer';
    insert into public.notifications (business_id, appointment_id, kind, recipient)
    values (v_a.business_id, v_a.id, v_kind, v_a.customer_email)
    returning id into v_id;
    v_out := v_out || jsonb_build_object('id', v_id, 'kind', v_kind, 'recipient', v_a.customer_email);
  end if;

  if v_a.pro_email is not null then
    v_kind := case when p_event = 'confirmed' then 'booking_new_pro' else 'booking_' || p_event || '_pro' end;
    insert into public.notifications (business_id, appointment_id, kind, recipient)
    values (v_a.business_id, v_a.id, v_kind, v_a.pro_email)
    returning id into v_id;
    v_out := v_out || jsonb_build_object('id', v_id, 'kind', v_kind, 'recipient', v_a.pro_email);
  end if;
  return v_out;
end;
$$;

alter table public.businesses drop column if exists suspended_at, drop column if exists suspended_reason;

commit;
