-- ════════════════════════════════════════════════════════════════════
-- Moka Réservation — Sprint 7 — Préparation de la bêta
--
--  1. Suspension contrôlée d'un compte (administration Moka)
--  2. Journal des actions sensibles (RGPD, administration)
--  3. Incidents techniques (suivi des erreurs, alertes)
--  4. Notifications automatiques : réglages, file d'envoi fiable
--     (rappels 24 h / 2 h, récapitulatif du lendemain, paiements)
--  5. RGPD : export et anonymisation d'une cliente, demandes de compte
--  6. Abonnements Moka (Stripe Billing, séparé des paiements des clientes)
--  7. Espace administrateur : fonctions agrégées, sans accès aux fiches clientes
--  8. Formulaire de contact (support)
--
-- Aucune donnée existante n'est supprimée ni modifiée (ajouts de colonnes,
-- de tables, de fonctions ; contraintes élargies).
-- ════════════════════════════════════════════════════════════════════

-- ─── 1. Suspension ──────────────────────────────────────────────────
alter table public.businesses
  add column suspended_at timestamptz,
  add column suspended_reason text check (char_length(suspended_reason) <= 300);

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
  where b.slug = lower(btrim(p_slug)) and s.booking_enabled and b.suspended_at is null
  limit 1;
$$;

-- ─── 2. Journal des actions sensibles ───────────────────────────────
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses (id) on delete set null,
  actor_id uuid references auth.users (id) on delete set null,
  actor_kind text not null default 'user' check (actor_kind in ('user', 'platform_admin', 'system')),
  action text not null check (char_length(action) between 3 and 80),
  target_type text check (char_length(target_type) <= 40),
  target_id text check (char_length(target_id) <= 80),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_business_idx on public.audit_log (business_id, created_at desc);
create index audit_log_created_idx on public.audit_log (created_at desc);

create or replace function private.audit(p_business uuid, p_kind text, p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (business_id, actor_id, actor_kind, action, target_type, target_id, details)
  values (p_business, (select auth.uid()), p_kind, p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;
revoke all on function private.audit(uuid, text, text, text, text, jsonb) from public;

/** Journalisation d'une action sensible faite côté application (export CSV, export complet…). */
create or replace function public.log_sensitive_action(p_business uuid, p_action text, p_target_type text default null, p_target_id text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_business_role(p_business, array['business_owner']::public.member_role[]) then
    raise exception 'MOKA_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_action !~ '^[a-z_.]{3,80}$' then
    raise exception 'MOKA_INVALID_INPUT' using errcode = 'P0001';
  end if;
  perform private.audit(p_business, 'user', p_action, left(p_target_type, 40), left(p_target_id, 80));
end;
$$;
revoke all on function public.log_sensitive_action(uuid, text, text, text) from public, anon;
grant execute on function public.log_sensitive_action(uuid, text, text, text) to authenticated;

create or replace function private.audit_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and (old.business_id is null or not exists (select 1 from public.businesses where id = old.business_id))
     and old.created_at < now() - interval '13 months' then
    return old;
  end if;
  raise exception 'MOKA_LEDGER_IMMUTABLE' using errcode = '42501';
end;
$$;
create trigger audit_log_guard before update or delete on public.audit_log
  for each row execute function private.audit_guard();

revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
alter table public.audit_log enable row level security;
create policy audit_log_owner on public.audit_log for select to authenticated
  using (business_id is not null and (select private.has_business_role(business_id, array['business_owner']::public.member_role[])));

-- ─── 3. Incidents techniques ────────────────────────────────────────
-- Aucune donnée personnelle : code, message court, contexte technique.
create table public.app_incidents (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('booking', 'payment', 'billing', 'email', 'travel', 'cron', 'app', 'webhook')),
  severity text not null check (severity in ('info', 'warning', 'critical')),
  code text not null check (char_length(code) between 2 and 80),
  message text check (char_length(message) <= 300),
  business_id uuid references public.businesses (id) on delete set null,
  context jsonb not null default '{}'::jsonb,
  occurrences integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  alerted_at timestamptz,
  resolved_at timestamptz
);
create index app_incidents_open_idx on public.app_incidents (last_seen_at desc) where resolved_at is null;
create unique index app_incidents_dedupe_uidx on public.app_incidents (source, code, coalesce(business_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where resolved_at is null;
revoke all on public.app_incidents from anon, authenticated;
alter table public.app_incidents enable row level security;

-- ─── 4. Notifications automatiques ──────────────────────────────────
create table public.notification_settings (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  customer_reminder_24h boolean not null default true,
  customer_reminder_2h boolean not null default false,
  pro_booking_emails boolean not null default true,
  pro_payment_emails boolean not null default true,
  pro_daily_digest boolean not null default true,
  pro_digest_hour smallint not null default 19 check (pro_digest_hour between 6 and 22),
  updated_at timestamptz not null default now()
);
create trigger notification_settings_lock before update on public.notification_settings
  for each row execute function private.lock_business_id();
revoke all on public.notification_settings from anon, authenticated;
grant select, insert on public.notification_settings to authenticated;
grant update (customer_reminder_24h, customer_reminder_2h, pro_booking_emails, pro_payment_emails, pro_daily_digest, pro_digest_hour)
  on public.notification_settings to authenticated;
alter table public.notification_settings enable row level security;
create policy notification_settings_select on public.notification_settings for select to authenticated
  using ((select private.is_business_member(business_id)));
create policy notification_settings_write on public.notification_settings for all to authenticated
  using ((select private.has_business_role(business_id, array['business_owner']::public.member_role[])))
  with check ((select private.has_business_role(business_id, array['business_owner']::public.member_role[])));

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'booking_confirmed_customer', 'booking_new_pro',
  'booking_cancelled_customer', 'booking_cancelled_pro',
  'booking_rescheduled_customer', 'booking_rescheduled_pro',
  'reminder_customer', 'reminder_customer_24h', 'reminder_customer_2h',
  'pro_daily_digest', 'payment_received_pro', 'payment_failed_pro', 'refund_customer'
));
alter table public.notifications drop constraint notifications_status_check;
alter table public.notifications add constraint notifications_status_check
  check (status in ('pending', 'sending', 'sent', 'failed', 'skipped', 'simulated'));
alter table public.notifications
  add column payload jsonb not null default '{}'::jsonb,
  add column dedupe_key text check (char_length(dedupe_key) <= 200),
  add column locked_at timestamptz;
create unique index notifications_dedupe_uidx on public.notifications (dedupe_key) where dedupe_key is not null;

-- Réglages : « emails de réservation à la professionnelle » respectés.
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
         coalesce(s.notification_email, b.email) as pro_email, coalesce(ns.pro_booking_emails, true) as pro_on
    into v_a
  from public.appointments a
  join public.customers c on c.id = a.customer_id
  join public.businesses b on b.id = a.business_id
  left join public.business_settings s on s.business_id = a.business_id
  left join public.notification_settings ns on ns.business_id = a.business_id
  where a.id = p_appointment;

  if v_a.customer_email is not null then
    v_kind := 'booking_' || p_event || '_customer';
    insert into public.notifications (business_id, appointment_id, kind, recipient)
    values (v_a.business_id, v_a.id, v_kind, v_a.customer_email)
    returning id into v_id;
    v_out := v_out || jsonb_build_object('id', v_id, 'kind', v_kind, 'recipient', v_a.customer_email);
  end if;

  if v_a.pro_email is not null and v_a.pro_on then
    v_kind := case when p_event = 'confirmed' then 'booking_new_pro' else 'booking_' || p_event || '_pro' end;
    insert into public.notifications (business_id, appointment_id, kind, recipient)
    values (v_a.business_id, v_a.id, v_kind, v_a.pro_email)
    returning id into v_id;
    v_out := v_out || jsonb_build_object('id', v_id, 'kind', v_kind, 'recipient', v_a.pro_email);
  end if;
  return v_out;
end;
$$;

create or replace function private.pro_email(p_business uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(s.notification_email, b.email) from public.businesses b
  left join public.business_settings s on s.business_id = b.id where b.id = p_business;
$$;
revoke all on function private.pro_email(uuid) from public;

-- Paiement en ligne reçu → email à la professionnelle ; remboursement Stripe effectué → email à la cliente.
create or replace function private.queue_payment_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_customer_email text;
  v_on boolean;
  v_pay public.payments%rowtype;
begin
  if tg_table_name = 'payments' then
    if new.method <> 'card_online' or new.status <> 'succeeded' then
      return null;
    end if;
    select coalesce(pro_payment_emails, true) into v_on from public.notification_settings where business_id = new.business_id;
    v_email := private.pro_email(new.business_id);
    if v_email is not null and coalesce(v_on, true) then
      insert into public.notifications (business_id, appointment_id, kind, recipient, payload, dedupe_key)
      values (new.business_id, new.appointment_id, 'payment_received_pro', v_email,
              jsonb_build_object('amount_cents', new.amount_cents, 'payment_id', new.id),
              'payment_received_pro|' || new.id)
      on conflict do nothing;
    end if;
  elsif new.status = 'succeeded' and (tg_op = 'INSERT' or old.status is distinct from 'succeeded') then
    select * into v_pay from public.payments where id = new.payment_id;
    if v_pay.method <> 'card_online' then
      return null;
    end if;
    select coalesce(a.conditions_snapshot ->> 'customer_email', c.email) into v_customer_email
    from public.appointments a left join public.customers c on c.id = a.customer_id
    where a.id = v_pay.appointment_id;
    if v_customer_email is null then
      select h.customer_email into v_customer_email from public.booking_holds h where h.checkout_session_id = v_pay.stripe_checkout_session_id;
    end if;
    if v_customer_email is not null then
      insert into public.notifications (business_id, appointment_id, kind, recipient, payload, dedupe_key)
      values (new.business_id, v_pay.appointment_id, 'refund_customer', v_customer_email,
              jsonb_build_object('amount_cents', new.amount_cents, 'refund_id', new.id), 'refund_customer|' || new.id)
      on conflict do nothing;
    end if;
  end if;
  return null;
end;
$$;
revoke all on function private.queue_payment_notifications() from public;
create trigger payments_notify after insert on public.payments
  for each row execute function private.queue_payment_notifications();
create trigger refunds_notify after insert or update of status on public.refunds
  for each row execute function private.queue_payment_notifications();

-- ─── 5. RGPD ────────────────────────────────────────────────────────
create table public.data_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses (id) on delete set null,
  requested_by uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('account_deletion', 'account_export')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'rejected')),
  message text check (char_length(message) <= 1000),
  admin_note text check (char_length(admin_note) <= 1000),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
revoke all on public.data_requests from anon, authenticated;
grant select on public.data_requests to authenticated;
alter table public.data_requests enable row level security;
create policy data_requests_owner on public.data_requests for select to authenticated
  using (business_id is not null and (select private.has_business_role(business_id, array['business_owner']::public.member_role[])));

create or replace function public.request_account_deletion(p_business uuid, p_message text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.has_business_role(p_business, array['business_owner']::public.member_role[]) then
    raise exception 'MOKA_NOT_FOUND' using errcode = 'P0002';
  end if;
  select id into v_id from public.data_requests where business_id = p_business and kind = 'account_deletion' and status in ('open', 'in_progress');
  if found then
    return v_id;
  end if;
  insert into public.data_requests (business_id, requested_by, kind, message)
  values (p_business, auth.uid(), 'account_deletion', left(nullif(btrim(coalesce(p_message, '')), ''), 1000))
  returning id into v_id;
  perform private.audit(p_business, 'user', 'account.deletion_requested', 'data_request', v_id::text);
  return v_id;
end;
$$;
revoke all on function public.request_account_deletion(uuid, text) from public, anon;
grant execute on function public.request_account_deletion(uuid, text) to authenticated;

/** Droit d'accès d'une cliente : toutes ses données, en un document. Journalisé. */
create or replace function public.export_customer_data(p_customer uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.customers%rowtype;
  v_out jsonb;
begin
  select * into v_c from public.customers where id = p_customer;
  if not found or not private.has_business_role(v_c.business_id, array['business_owner']::public.member_role[]) then
    raise exception 'MOKA_NOT_FOUND' using errcode = 'P0002';
  end if;
  v_out := jsonb_build_object(
    'export', jsonb_build_object('generated_at', now(), 'business', (select name from public.businesses where id = v_c.business_id)),
    'customer', to_jsonb(v_c) - 'email_normalized' - 'phone_normalized' - 'import_key' - 'created_by' - 'updated_by',
    'addresses', coalesce((select jsonb_agg(to_jsonb(a) - 'business_id') from public.customer_addresses a where a.customer_id = p_customer), '[]'::jsonb),
    'consents', coalesce((select jsonb_agg(to_jsonb(x) - 'business_id') from public.customer_consents x where x.customer_id = p_customer), '[]'::jsonb),
    'appointments', coalesce((select jsonb_agg(jsonb_build_object(
        'starts_at', a.starts_at, 'status', a.status, 'place', a.place, 'source', a.source,
        'address', concat_ws(', ', a.address_line1, a.address_line2, a.postal_code, a.city),
        'price_total_cents', a.price_total_cents, 'customer_comment', a.customer_comment,
        'services', (select jsonb_agg(i.service_name order by i.position) from public.appointment_items i where i.appointment_id = a.id))
        order by a.starts_at) from public.appointments a where a.customer_id = p_customer), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('received_at', p.received_at, 'amount_cents', p.amount_cents,
        'kind', p.kind, 'method', p.method, 'status', p.status) order by p.received_at)
        from public.payments p where p.customer_id = p_customer), '[]'::jsonb)
  );
  perform private.audit(v_c.business_id, 'user', 'customer.exported', 'customer', p_customer::text);
  return v_out;
end;
$$;
revoke all on function public.export_customer_data(uuid) from public, anon;
grant execute on function public.export_customer_data(uuid) to authenticated;

/**
 * Droit à l'effacement d'une cliente : anonymisation irréversible.
 * Les montants (rendez-vous terminés, paiements) sont conservés pour les
 * obligations comptables, sans nom, coordonnées, adresse ni commentaire.
 * Refusé s'il reste un rendez-vous à venir (à annuler d'abord).
 */
create or replace function public.anonymize_customer(p_customer uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.customers%rowtype;
begin
  select * into v_c from public.customers where id = p_customer for update;
  if not found or not private.has_business_role(v_c.business_id, array['business_owner']::public.member_role[]) then
    raise exception 'MOKA_NOT_FOUND' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.appointments a where a.customer_id = p_customer and a.status in ('pending', 'confirmed') and a.starts_at > now()) then
    raise exception 'MOKA_CUSTOMER_HAS_UPCOMING' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'MOKA_INVALID_INPUT' using errcode = 'P0001';
  end if;
  update public.customers set first_name = 'Cliente', last_name = 'supprimée', email = null, phone = null, birth_date = null,
    notes = null, preferences = null, import_key = null, archived_at = coalesce(archived_at, now())
  where id = p_customer;
  delete from public.customer_addresses where customer_id = p_customer;
  delete from public.customer_consents where customer_id = p_customer;
  update public.appointments set address_id = null, address_line1 = null, address_line2 = null, postal_code = null, city = null,
    latitude = null, longitude = null, customer_comment = null, notes_internal = null,
    conditions_snapshot = conditions_snapshot - 'customer_name' - 'customer_email' - 'customer_phone'
  where customer_id = p_customer;
  update public.notifications set recipient = 'anonymise' where appointment_id in (select id from public.appointments where customer_id = p_customer);
  update public.booking_holds set payload = null, customer_email = null, latitude = null, longitude = null
  where appointment_id in (select id from public.appointments where customer_id = p_customer);
  perform private.audit(v_c.business_id, 'user', 'customer.anonymized', 'customer', p_customer::text,
                        jsonb_build_object('reason', left(p_reason, 200)));
end;
$$;
revoke all on function public.anonymize_customer(uuid, text) from public, anon;
grant execute on function public.anonymize_customer(uuid, text) to authenticated;

-- ─── 6. Abonnements Moka (indépendants des paiements des clientes) ──
create table public.plans (
  id text primary key check (id ~ '^[a-z0-9_-]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  description text check (char_length(description) <= 500),
  price_cents integer check (price_cents between 0 and 1000000),
  currency text not null default 'eur' check (currency ~ '^[a-z]{3}$'),
  billing_interval text not null default 'month' check (billing_interval in ('month', 'year')),
  trial_days smallint not null default 0 check (trial_days between 0 and 365),
  stripe_price_id text check (stripe_price_id ~ '^price_[A-Za-z0-9]{6,80}$'),
  features text[] not null default '{}',
  limits jsonb not null default '{}'::jsonb,
  is_public boolean not null default true,
  is_active boolean not null default true,
  is_default boolean not null default false,
  position smallint not null default 0,
  updated_at timestamptz not null default now()
);
create unique index plans_one_default_uidx on public.plans (is_default) where is_default;
insert into public.plans (id, name, description, price_cents, trial_days, features, is_public, is_default, position)
values ('beta', 'Bêta gratuite', 'Toutes les fonctionnalités pendant la bêta, sans engagement.', 0, 0,
        array['Agenda et réservation en ligne', 'Clientes et prestations', 'Déplacements et tournées', 'Finances et arrhes en ligne'], true, true, 0)
on conflict do nothing;

create table public.business_subscriptions (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  plan_id text not null references public.plans (id),
  status text not null default 'beta' check (status in ('beta', 'trialing', 'active', 'past_due', 'unpaid', 'canceled', 'incomplete')),
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  livemode boolean,
  last_event_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  stripe_invoice_id text not null unique,
  amount_cents integer not null,
  currency text not null default 'eur',
  status text not null check (char_length(status) <= 30),
  hosted_invoice_url text check (char_length(hosted_invoice_url) <= 500),
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz not null default now()
);
create index subscription_invoices_business_idx on public.subscription_invoices (business_id, created_at desc);

revoke all on public.plans, public.business_subscriptions, public.subscription_invoices from anon, authenticated;
grant select on public.plans, public.business_subscriptions, public.subscription_invoices to authenticated;
alter table public.plans enable row level security;
alter table public.business_subscriptions enable row level security;
alter table public.subscription_invoices enable row level security;
create policy plans_read on public.plans for select to authenticated using (is_active);
create policy business_subscriptions_owner on public.business_subscriptions for select to authenticated
  using ((select private.has_business_role(business_id, array['business_owner']::public.member_role[])));
create policy subscription_invoices_owner on public.subscription_invoices for select to authenticated
  using ((select private.has_business_role(business_id, array['business_owner']::public.member_role[])));

create or replace function public.public_plans()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'description', description, 'price_cents', price_cents,
           'currency', currency, 'billing_interval', billing_interval, 'trial_days', trial_days, 'features', features,
           'is_default', is_default) order by position, id), '[]'::jsonb)
  from public.plans where is_public and is_active;
$$;
revoke all on function public.public_plans() from public;
grant execute on function public.public_plans() to anon, authenticated;

-- Valeurs par défaut pour les entreprises existantes et futures.
insert into public.notification_settings (business_id) select id from public.businesses on conflict do nothing;
insert into public.business_subscriptions (business_id, plan_id, status)
select id, (select id from public.plans where is_default), 'beta' from public.businesses on conflict do nothing;
create or replace function private.business_sprint7_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notification_settings (business_id) values (new.id) on conflict do nothing;
  insert into public.business_subscriptions (business_id, plan_id, status)
  values (new.id, (select id from public.plans where is_default), 'beta') on conflict do nothing;
  return null;
end;
$$;
revoke all on function private.business_sprint7_defaults() from public;
create trigger businesses_sprint7_defaults after insert on public.businesses
  for each row execute function private.business_sprint7_defaults();

-- ─── 8. Contact / support ───────────────────────────────────────────
create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  email text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  topic text not null check (topic in ('beta', 'support', 'billing', 'privacy', 'other')),
  message text not null check (char_length(btrim(message)) between 10 and 3000),
  user_id uuid references auth.users (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now()
);
create index support_requests_created_idx on public.support_requests (created_at desc);
revoke all on public.support_requests from anon, authenticated;
alter table public.support_requests enable row level security;

create or replace function public.public_contact(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_email text := lower(btrim(coalesce(p ->> 'email', '')));
begin
  if (select count(*) from public.support_requests where created_at > now() - interval '1 hour') >= 60
     or (select count(*) from public.support_requests where email = v_email and created_at > now() - interval '1 day') >= 5 then
    raise exception 'MOKA_RATE_LIMITED' using errcode = 'P0001';
  end if;
  begin
    insert into public.support_requests (name, email, topic, message, user_id)
    values (btrim(p ->> 'name'), v_email, coalesce(p ->> 'topic', 'other'), btrim(p ->> 'message'), auth.uid())
    returning id into v_id;
  exception when check_violation or not_null_violation then
    raise exception 'MOKA_INVALID_INPUT' using errcode = 'P0001';
  end;
  return v_id;
end;
$$;
revoke all on function public.public_contact(jsonb) from public;
grant execute on function public.public_contact(jsonb) to anon, authenticated;

-- ─── Tâches serveur signées : notifications, incidents, abonnements ─
-- Message signé : job|v1|<op>|<ts>|<payload exact> (clé serveur du Sprint 5).
create or replace function private.notification_data(n public.notifications)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
  v_tz text;
  v_day date;
begin
  select jsonb_build_object('business_name', b.name, 'slug', b.slug, 'timezone', coalesce(s.timezone, 'Europe/Paris'),
           'reply_to', coalesce(s.notification_email, b.email), 'phone', b.phone)
    into v
  from public.businesses b left join public.business_settings s on s.business_id = b.id where b.id = n.business_id;
  v_tz := v ->> 'timezone';
  if n.appointment_id is not null then
    v := v || (select jsonb_build_object(
      'appointment', jsonb_build_object('id', a.id, 'starts_at', a.starts_at, 'status', a.status, 'place', a.place,
        'duration_minutes', a.duration_minutes, 'price_total_cents', a.price_total_cents,
        'deposit_amount_cents', a.deposit_amount_cents,
        'customer_first_name', coalesce(split_part(a.conditions_snapshot ->> 'customer_name', ' ', 1), c.first_name),
        'customer_name', coalesce(a.conditions_snapshot ->> 'customer_name', btrim(c.first_name || ' ' || c.last_name)),
        'address', case when a.place = 'home' then concat_ws(', ', a.address_line1, a.postal_code, a.city)
                        else (select concat_ws(', ', l.address_line1, l.postal_code, l.city) from public.locations l
                              where l.business_id = a.business_id and l.kind = 'salon' limit 1) end,
        'services', (select jsonb_agg(i.service_name order by i.position) from public.appointment_items i
                     where i.appointment_id = a.id and coalesce(i.kind, 'service') = 'service')))
      from public.appointments a left join public.customers c on c.id = a.customer_id where a.id = n.appointment_id);
  end if;
  if n.kind = 'pro_daily_digest' then
    v_day := (n.payload ->> 'day')::date;
    v := v || jsonb_build_object('day', v_day, 'appointments', coalesce((
      select jsonb_agg(jsonb_build_object('starts_at', a.starts_at, 'place', a.place, 'city', case when a.place = 'home' then a.city end,
               'customer', btrim(c.first_name || ' ' || left(c.last_name, 1) || '.'),
               'services', (select string_agg(i.service_name, ' + ' order by i.position) from public.appointment_items i
                            where i.appointment_id = a.id and coalesce(i.kind, 'service') = 'service'))
             order by a.starts_at)
      from public.appointments a left join public.customers c on c.id = a.customer_id
      where a.business_id = n.business_id and a.status in ('pending', 'confirmed')
        and (a.starts_at at time zone v_tz)::date = v_day), '[]'::jsonb));
  end if;
  return v || jsonb_build_object('payload', n.payload);
end;
$$;
revoke all on function private.notification_data(public.notifications) from public;

create or replace function public.server_job_op(p_op text, p_payload text, p_ts bigint, p_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p jsonb;
  v_out jsonb := '[]'::jsonb;
  v_count integer := 0;
  v_n public.notifications;
  v_row record;
  v_now timestamptz := now();
  v_business uuid;
  v_event_at timestamptz;
  v_inc public.app_incidents%rowtype;
begin
  if p_op is null or p_payload is null or p_ts is null
     or not private.signature_ok(concat_ws('|', 'job', 'v1', p_op, p_ts::text, p_payload), p_signature)
     or abs(extract(epoch from now()) - p_ts) > 300 then
    raise exception 'MOKA_BAD_SIGNATURE' using errcode = 'P0001';
  end if;
  p := p_payload::jsonb;
  v_event_at := case when p ? 'event_at' then to_timestamp((p ->> 'event_at')::bigint) end;

  case p_op
  -- Planifie les rappels (idempotent : clé de déduplication par rendez-vous, type et horaire).
  when 'schedule' then
    for v_row in
      select a.id, a.business_id, a.starts_at, coalesce(a.conditions_snapshot ->> 'customer_email', c.email) as email,
             ns.customer_reminder_24h as r24, ns.customer_reminder_2h as r2
      from public.appointments a
      join public.customers c on c.id = a.customer_id
      join public.businesses b on b.id = a.business_id
      join public.notification_settings ns on ns.business_id = a.business_id
      where a.status in ('pending', 'confirmed') and b.suspended_at is null
        and a.starts_at > v_now + interval '90 minutes' and a.starts_at <= v_now + interval '26 hours'
        and coalesce(a.conditions_snapshot ->> 'customer_email', c.email) is not null
    loop
      if v_row.r24 and v_row.starts_at > v_now + interval '20 hours' then
        insert into public.notifications (business_id, appointment_id, kind, recipient, scheduled_for, payload, dedupe_key)
        values (v_row.business_id, v_row.id, 'reminder_customer_24h', v_row.email, greatest(v_now, v_row.starts_at - interval '24 hours'),
                jsonb_build_object('starts_at', v_row.starts_at), concat_ws('|', 'r24', v_row.id, extract(epoch from v_row.starts_at)::bigint))
        on conflict do nothing;
        get diagnostics v_count = row_count;
      end if;
      if v_row.r2 and v_row.starts_at <= v_now + interval '3 hours' then
        insert into public.notifications (business_id, appointment_id, kind, recipient, scheduled_for, payload, dedupe_key)
        values (v_row.business_id, v_row.id, 'reminder_customer_2h', v_row.email, greatest(v_now, v_row.starts_at - interval '2 hours'),
                jsonb_build_object('starts_at', v_row.starts_at), concat_ws('|', 'r2', v_row.id, extract(epoch from v_row.starts_at)::bigint))
        on conflict do nothing;
      end if;
    end loop;
    -- Récapitulatif du lendemain : à partir de l'heure choisie, dans le fuseau de l'entreprise.
    for v_row in
      select b.id, coalesce(s.timezone, 'Europe/Paris') as tz, private.pro_email(b.id) as email
      from public.businesses b
      join public.notification_settings ns on ns.business_id = b.id
      left join public.business_settings s on s.business_id = b.id
      where ns.pro_daily_digest and b.suspended_at is null
        and extract(hour from v_now at time zone coalesce(s.timezone, 'Europe/Paris')) >= ns.pro_digest_hour
    loop
      if v_row.email is not null and exists (
        select 1 from public.appointments a where a.business_id = v_row.id and a.status in ('pending', 'confirmed')
          and (a.starts_at at time zone v_row.tz)::date = (v_now at time zone v_row.tz)::date + 1) then
        insert into public.notifications (business_id, kind, recipient, payload, dedupe_key)
        values (v_row.id, 'pro_daily_digest', v_row.email,
                jsonb_build_object('day', (v_now at time zone v_row.tz)::date + 1),
                concat_ws('|', 'digest', v_row.id, (v_now at time zone v_row.tz)::date + 1))
        on conflict do nothing;
      end if;
    end loop;
    return jsonb_build_object('ok', true);

  -- Réserve un lot de messages à envoyer (verrou, aucun double envoi entre deux exécutions).
  when 'claim' then
    update public.notifications set status = 'pending', locked_at = null
    where status = 'sending' and locked_at < v_now - interval '15 minutes';
    for v_n in
      update public.notifications n set status = 'sending', locked_at = v_now, attempts = n.attempts + 1, updated_at = v_now
      where n.id in (
        select id from public.notifications
        where status = 'pending' and scheduled_for <= v_now and attempts < 5
          and kind in ('reminder_customer_24h', 'reminder_customer_2h', 'pro_daily_digest', 'payment_received_pro', 'payment_failed_pro', 'refund_customer')
        order by scheduled_for limit least(coalesce((p ->> 'limit')::integer, 50), 200)
        for update skip locked)
      returning n.*
    loop
      -- Rappel devenu sans objet (annulé, déplacé) : ignoré.
      if v_n.kind in ('reminder_customer_24h', 'reminder_customer_2h') and not exists (
        select 1 from public.appointments a where a.id = v_n.appointment_id and a.status in ('pending', 'confirmed')
          and a.starts_at = (v_n.payload ->> 'starts_at')::timestamptz and a.starts_at > v_now) then
        update public.notifications set status = 'skipped', locked_at = null, error = 'Rendez-vous annulé ou déplacé' where id = v_n.id;
        continue;
      end if;
      v_out := v_out || jsonb_build_object('id', v_n.id, 'kind', v_n.kind, 'recipient', v_n.recipient, 'attempts', v_n.attempts,
                                           'data', private.notification_data(v_n));
    end loop;
    return jsonb_build_object('items', v_out);

  when 'complete' then
    update public.notifications set
      status = case when p ->> 'status' in ('sent', 'simulated', 'skipped') then p ->> 'status'
                    when attempts >= 5 then 'failed' else 'pending' end,
      scheduled_for = case when p ->> 'status' = 'failed' and attempts < 5 then v_now + make_interval(mins => (5 * power(2, attempts))::integer) else scheduled_for end,
      sent_at = case when p ->> 'status' in ('sent', 'simulated') then v_now else sent_at end,
      provider = left(p ->> 'provider', 40), provider_message_id = left(p ->> 'message_id', 200),
      error = left(p ->> 'error', 500), locked_at = null, updated_at = v_now
    where id = (p ->> 'id')::uuid and status = 'sending'
    returning * into v_n;
    if v_n.status = 'failed' then
      perform private.record_incident('email', 'warning', 'EMAIL_FAILED', 'Email non délivré après 5 essais : ' || v_n.kind, v_n.business_id, '{}'::jsonb);
    end if;
    return jsonb_build_object('status', v_n.status);

  when 'payment_failed' then
    select business_id into v_business from public.payment_accounts where stripe_account_id = p ->> 'stripe_account_id';
    if v_business is not null and private.pro_email(v_business) is not null
       and coalesce((select pro_payment_emails from public.notification_settings where business_id = v_business), true) then
      insert into public.notifications (business_id, kind, recipient, payload, dedupe_key)
      values (v_business, 'payment_failed_pro', private.pro_email(v_business),
              jsonb_build_object('amount_cents', (p ->> 'amount_cents')::integer, 'reason', left(p ->> 'reason', 200)),
              'payment_failed|' || (p ->> 'payment_intent_id'))
      on conflict do nothing;
    end if;
    return jsonb_build_object('business_id', v_business);

  when 'incident' then
    v_inc := private.record_incident(p ->> 'source', p ->> 'severity', p ->> 'code', p ->> 'message',
                                      nullif(p ->> 'business_id', '')::uuid, coalesce(p -> 'context', '{}'::jsonb));
    -- Une alerte par incident critique et par heure au plus.
    if v_inc.severity = 'critical' and (v_inc.alerted_at is null or v_inc.alerted_at < v_now - interval '1 hour') then
      update public.app_incidents set alerted_at = v_now where id = v_inc.id;
      return jsonb_build_object('id', v_inc.id, 'alert', true);
    end if;
    return jsonb_build_object('id', v_inc.id, 'alert', false);

  -- Conservation : purge des données techniques anciennes (jamais des données comptables).
  when 'purge' then
    delete from public.notifications where created_at < v_now - interval '13 months';
    delete from public.payment_events where received_at < v_now - interval '13 months';
    delete from public.booking_holds where status <> 'open' and created_at < v_now - interval '30 days' and appointment_id is null
      and checkout_session_id is null;
    delete from public.booking_holds where status = 'converted' and created_at < v_now - interval '13 months';
    delete from public.travel_estimates where expires_at < v_now - interval '30 days';
    delete from public.geocoded_addresses where created_at < v_now - interval '13 months';
    delete from public.app_incidents where resolved_at < v_now - interval '6 months';
    delete from public.support_requests where status = 'done' and created_at < v_now - interval '12 months';
    return jsonb_build_object('ok', true);

  -- Abonnements (événements Stripe Billing de la plateforme Moka).
  when 'billing_customer' then
    update public.business_subscriptions set stripe_customer_id = p ->> 'customer_id', updated_at = v_now
    where business_id = (p ->> 'business_id')::uuid and (stripe_customer_id is null or stripe_customer_id = p ->> 'customer_id');
    get diagnostics v_count = row_count;
    return jsonb_build_object('ok', v_count = 1);

  when 'billing_subscription' then
    v_business := coalesce(nullif(p ->> 'business_id', '')::uuid,
                           (select business_id from public.business_subscriptions where stripe_customer_id = p ->> 'customer_id'));
    if v_business is null then
      raise exception 'MOKA_BILLING_UNKNOWN' using errcode = 'P0001';
    end if;
    update public.business_subscriptions set
      plan_id = coalesce((select id from public.plans where stripe_price_id = p ->> 'price_id'), plan_id),
      status = case p ->> 'status' when 'trialing' then 'trialing' when 'active' then 'active' when 'past_due' then 'past_due'
                 when 'unpaid' then 'unpaid' when 'canceled' then 'canceled' when 'incomplete_expired' then 'canceled'
                 when 'paused' then 'past_due' else 'incomplete' end,
      stripe_customer_id = coalesce(stripe_customer_id, p ->> 'customer_id'),
      stripe_subscription_id = p ->> 'subscription_id',
      trial_ends_at = to_timestamp(nullif(p ->> 'trial_end', '')::bigint),
      current_period_end = to_timestamp(nullif(p ->> 'current_period_end', '')::bigint),
      cancel_at_period_end = coalesce((p ->> 'cancel_at_period_end')::boolean, false),
      livemode = (p ->> 'livemode')::boolean,
      last_event_at = coalesce(v_event_at, last_event_at), updated_at = v_now
    where business_id = v_business and (v_event_at is null or last_event_at is null or last_event_at <= v_event_at);
    -- Abonnement terminé : retour sur l'offre par défaut (aucune donnée supprimée).
    update public.business_subscriptions set plan_id = (select id from public.plans where is_default), status = 'beta',
      stripe_subscription_id = null, cancel_at_period_end = false
    where business_id = v_business and status = 'canceled' and (select id from public.plans where is_default) is not null
      and p ->> 'status' in ('canceled', 'incomplete_expired');
    if p ->> 'status' in ('past_due', 'unpaid') then
      perform private.record_incident('billing', 'warning', 'SUBSCRIPTION_PAYMENT_FAILED', 'Échec de paiement d''un abonnement', v_business, '{}'::jsonb);
    end if;
    perform private.audit(v_business, 'system', 'subscription.' || coalesce(p ->> 'status', 'updated'), 'subscription', p ->> 'subscription_id');
    return jsonb_build_object('business_id', v_business);

  when 'billing_invoice' then
    v_business := (select business_id from public.business_subscriptions where stripe_customer_id = p ->> 'customer_id');
    if v_business is null then
      raise exception 'MOKA_BILLING_UNKNOWN' using errcode = 'P0001';
    end if;
    insert into public.subscription_invoices (business_id, stripe_invoice_id, amount_cents, currency, status, hosted_invoice_url, period_start, period_end)
    values (v_business, p ->> 'invoice_id', (p ->> 'amount_cents')::integer, lower(coalesce(p ->> 'currency', 'eur')), left(p ->> 'status', 30),
            left(p ->> 'hosted_invoice_url', 500), to_timestamp(nullif(p ->> 'period_start', '')::bigint), to_timestamp(nullif(p ->> 'period_end', '')::bigint))
    on conflict (stripe_invoice_id) do update set status = excluded.status, amount_cents = excluded.amount_cents,
      hosted_invoice_url = coalesce(excluded.hosted_invoice_url, public.subscription_invoices.hosted_invoice_url);
    return jsonb_build_object('business_id', v_business);

  when 'billing_target' then
    -- Données nécessaires pour ouvrir le paiement d'un abonnement (offre, client Stripe existant).
    return (select jsonb_build_object('plan_id', pl.id, 'stripe_price_id', pl.stripe_price_id, 'trial_days', pl.trial_days,
                                      'stripe_customer_id', bs.stripe_customer_id, 'status', bs.status)
            from public.plans pl, public.business_subscriptions bs
            where pl.id = p ->> 'plan_id' and pl.is_active and bs.business_id = (p ->> 'business_id')::uuid);

  else
    raise exception 'MOKA_INVALID_INPUT' using errcode = 'P0001';
  end case;
end;
$$;

create or replace function private.record_incident(p_source text, p_severity text, p_code text, p_message text, p_business uuid, p_context jsonb)
returns public.app_incidents
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.app_incidents;
begin
  update public.app_incidents set occurrences = occurrences + 1, last_seen_at = now(),
    severity = case when p_severity = 'critical' then 'critical' else severity end,
    message = coalesce(left(p_message, 300), message)
  where resolved_at is null and source = p_source and code = left(p_code, 80)
    and coalesce(business_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(p_business, '00000000-0000-0000-0000-000000000000'::uuid)
  returning * into v;
  if found then
    return v;
  end if;
  insert into public.app_incidents (source, severity, code, message, business_id, context)
  values (p_source, p_severity, left(p_code, 80), left(p_message, 300), p_business, coalesce(p_context, '{}'::jsonb))
  returning * into v;
  return v;
end;
$$;
revoke all on function private.record_incident(text, text, text, text, uuid, jsonb) from public;
revoke all on function public.server_job_op(text, text, bigint, text) from public;
grant execute on function public.server_job_op(text, text, bigint, text) to anon, authenticated;

-- ─── 7. Administration Moka ──────────────────────────────────────────
-- Réservée aux comptes de public.platform_admins (ajoutés à la main en SQL).
-- Les fonctions ne renvoient que des agrégats et des informations de compte :
-- jamais de fiche cliente, d'adresse ni de note.
create or replace function private.require_platform_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'MOKA_FORBIDDEN' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.require_platform_admin() from public;

create or replace function public.admin_is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.is_platform_admin() $$;
revoke all on function public.admin_is_platform_admin() from public, anon;
grant execute on function public.admin_is_platform_admin() to authenticated;

create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  return jsonb_build_object(
    'businesses', (select count(*) from public.businesses),
    'businesses_onboarded', (select count(*) from public.businesses where onboarding_completed_at is not null),
    'businesses_suspended', (select count(*) from public.businesses where suspended_at is not null),
    'booking_enabled', (select count(*) from public.business_settings where booking_enabled),
    'appointments_30d', (select count(*) from public.appointments where created_at > now() - interval '30 days'),
    'online_bookings_30d', (select count(*) from public.appointments where source = 'online' and created_at > now() - interval '30 days'),
    'payments_30d_cents', (select coalesce(sum(amount_cents), 0) from public.payments where method = 'card_online' and status = 'succeeded' and received_at > now() - interval '30 days'),
    'stripe_accounts_ready', (select count(*) from public.payment_accounts where charges_enabled),
    'subscriptions', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.business_subscriptions group by status) s),
    'emails_failed_7d', (select count(*) from public.notifications where status = 'failed' and updated_at > now() - interval '7 days'),
    'emails_pending', (select count(*) from public.notifications where status in ('pending', 'sending') and scheduled_for <= now()),
    'open_incidents', (select count(*) from public.app_incidents where resolved_at is null),
    'last_job_run', (select max(sent_at) from public.notifications where kind in ('reminder_customer_24h', 'pro_daily_digest', 'payment_received_pro')),
    'open_data_requests', (select count(*) from public.data_requests where status in ('open', 'in_progress')),
    'open_support', (select count(*) from public.support_requests where status = 'open')
  );
end;
$$;

create or replace function public.admin_businesses()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  return coalesce((select jsonb_agg(row order by (row ->> 'created_at') desc) from (
    select jsonb_build_object(
      'id', b.id, 'name', b.name, 'slug', b.slug, 'activity_mode', b.activity_mode, 'created_at', b.created_at,
      'onboarded', b.onboarding_completed_at is not null, 'suspended_at', b.suspended_at, 'suspended_reason', b.suspended_reason,
      'owner_email', (select u.email from public.business_members m join auth.users u on u.id = m.user_id
                      where m.business_id = b.id and m.role = 'business_owner' order by m.created_at limit 1),
      'booking_enabled', coalesce(s.booking_enabled, false),
      'plan_id', bs.plan_id, 'subscription_status', bs.status, 'current_period_end', bs.current_period_end,
      'appointments_total', (select count(*) from public.appointments a where a.business_id = b.id),
      'appointments_30d', (select count(*) from public.appointments a where a.business_id = b.id and a.created_at > now() - interval '30 days'),
      'customers', (select count(*) from public.customers c where c.business_id = b.id),
      'stripe_ready', coalesce(pa.charges_enabled, false), 'stripe_connected', pa.business_id is not null,
      'travel_enabled', coalesce(ts.enabled, false),
      'emails_failed_7d', (select count(*) from public.notifications n where n.business_id = b.id and n.status = 'failed' and n.updated_at > now() - interval '7 days')
    ) as row
    from public.businesses b
    left join public.business_settings s on s.business_id = b.id
    left join public.business_subscriptions bs on bs.business_id = b.id
    left join public.payment_accounts pa on pa.business_id = b.id
    left join public.travel_settings ts on ts.business_id = b.id
  ) t), '[]'::jsonb);
end;
$$;

create or replace function public.admin_set_suspension(p_business uuid, p_suspend boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'MOKA_INVALID_INPUT' using errcode = 'P0001';
  end if;
  update public.businesses set suspended_at = case when p_suspend then coalesce(suspended_at, now()) end,
    suspended_reason = case when p_suspend then left(btrim(p_reason), 300) end
  where id = p_business;
  if not found then
    raise exception 'MOKA_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform private.audit(p_business, 'platform_admin', case when p_suspend then 'admin.business_suspended' else 'admin.business_reactivated' end,
                        'business', p_business::text, jsonb_build_object('reason', left(btrim(p_reason), 300)));
end;
$$;

create or replace function public.admin_upsert_plan(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  begin
    insert into public.plans (id, name, description, price_cents, billing_interval, trial_days, stripe_price_id, features, is_public, is_active, position)
    values (p ->> 'id', btrim(p ->> 'name'), nullif(btrim(coalesce(p ->> 'description', '')), ''), nullif(p ->> 'price_cents', '')::integer,
            coalesce(p ->> 'billing_interval', 'month'), coalesce((p ->> 'trial_days')::smallint, 0), nullif(btrim(coalesce(p ->> 'stripe_price_id', '')), ''),
            coalesce((select array_agg(left(btrim(x), 120)) from jsonb_array_elements_text(p -> 'features') x where btrim(x) <> ''), '{}'),
            coalesce((p ->> 'is_public')::boolean, true), coalesce((p ->> 'is_active')::boolean, true), coalesce((p ->> 'position')::smallint, 0))
    on conflict (id) do update set name = excluded.name, description = excluded.description, price_cents = excluded.price_cents,
      billing_interval = excluded.billing_interval, trial_days = excluded.trial_days, stripe_price_id = excluded.stripe_price_id,
      features = excluded.features, is_public = excluded.is_public,
      is_active = case when public.plans.is_default then true else excluded.is_active end,
      position = excluded.position, updated_at = now();
  exception when check_violation or not_null_violation or invalid_text_representation then
    raise exception 'MOKA_INVALID_INPUT' using errcode = 'P0001';
  end;
  perform private.audit(null, 'platform_admin', 'admin.plan_saved', 'plan', p ->> 'id', p - 'description' - 'features');
end;
$$;

create or replace function public.admin_set_business_plan(p_business uuid, p_plan text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  if not exists (select 1 from public.plans where id = p_plan and is_active) or char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'MOKA_INVALID_INPUT' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.business_subscriptions where business_id = p_business and stripe_subscription_id is not null) then
    raise exception 'MOKA_HAS_STRIPE_SUBSCRIPTION' using errcode = 'P0001';
  end if;
  update public.business_subscriptions set plan_id = p_plan, status = 'beta', updated_at = now() where business_id = p_business;
  perform private.audit(p_business, 'platform_admin', 'admin.plan_assigned', 'business', p_business::text,
                        jsonb_build_object('plan', p_plan, 'reason', left(btrim(p_reason), 300)));
end;
$$;

create or replace function public.admin_lists()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  return jsonb_build_object(
    'plans', coalesce((select jsonb_agg(to_jsonb(p) order by p.position, p.id) from public.plans p), '[]'::jsonb),
    'incidents', coalesce((select jsonb_agg(to_jsonb(i) - 'context' || jsonb_build_object('business_name', b.name) order by i.last_seen_at desc)
                           from (select * from public.app_incidents order by resolved_at nulls first, last_seen_at desc limit 50) i
                           left join public.businesses b on b.id = i.business_id), '[]'::jsonb),
    'audit', coalesce((select jsonb_agg(jsonb_build_object('created_at', l.created_at, 'action', l.action, 'actor_kind', l.actor_kind,
                                                           'business_name', b.name, 'target_type', l.target_type) order by l.created_at desc)
                       from (select * from public.audit_log order by created_at desc limit 50) l
                       left join public.businesses b on b.id = l.business_id), '[]'::jsonb),
    'data_requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'status', r.status, 'created_at', r.created_at,
                                                                   'business_name', b.name, 'message', r.message) order by r.created_at desc)
                               from public.data_requests r left join public.businesses b on b.id = r.business_id
                               where r.status in ('open', 'in_progress')), '[]'::jsonb),
    'support', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'email', s.email, 'topic', s.topic,
                                                             'message', s.message, 'created_at', s.created_at) order by s.created_at desc)
                         from (select * from public.support_requests where status = 'open' order by created_at desc limit 50) s), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_close_item(p_kind text, p_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  if p_kind = 'incident' then
    update public.app_incidents set resolved_at = now() where id = p_id and resolved_at is null;
  elsif p_kind = 'support' then
    update public.support_requests set status = 'done' where id = p_id;
  elsif p_kind = 'data_request' then
    update public.data_requests set status = 'done', handled_at = now(), admin_note = left(p_note, 1000) where id = p_id;
  else
    raise exception 'MOKA_INVALID_INPUT' using errcode = 'P0001';
  end if;
  perform private.audit(null, 'platform_admin', 'admin.' || p_kind || '_closed', p_kind, p_id::text);
end;
$$;

revoke all on function public.admin_overview() from public, anon;
revoke all on function public.admin_businesses() from public, anon;
revoke all on function public.admin_set_suspension(uuid, boolean, text) from public, anon;
revoke all on function public.admin_upsert_plan(jsonb) from public, anon;
revoke all on function public.admin_set_business_plan(uuid, text, text) from public, anon;
revoke all on function public.admin_lists() from public, anon;
revoke all on function public.admin_close_item(text, uuid, text) from public, anon;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_businesses() to authenticated;
grant execute on function public.admin_set_suspension(uuid, boolean, text) to authenticated;
grant execute on function public.admin_upsert_plan(jsonb) to authenticated;
grant execute on function public.admin_set_business_plan(uuid, text, text) to authenticated;
grant execute on function public.admin_lists() to authenticated;
grant execute on function public.admin_close_item(text, uuid, text) to authenticated;

-- Statut de suspension lisible par les membres (bandeau dans l'application).
create or replace function public.business_status(p_business uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('suspended_at', b.suspended_at, 'suspended_reason', b.suspended_reason,
                            'plan_id', bs.plan_id, 'subscription_status', bs.status, 'current_period_end', bs.current_period_end,
                            'cancel_at_period_end', bs.cancel_at_period_end)
  from public.businesses b left join public.business_subscriptions bs on bs.business_id = b.id
  where b.id = p_business and private.is_business_member(p_business);
$$;
revoke all on function public.business_status(uuid) from public, anon;
grant execute on function public.business_status(uuid) to authenticated;
