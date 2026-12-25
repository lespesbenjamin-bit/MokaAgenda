"use client";

import { useActionState } from "react";
import { CreditCard, Download, Settings2 } from "lucide-react";
import { FormAlert } from "@/components/ui/form-alert";
import { Checkbox, Label, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { anonymizeCustomerAction, billingPortalAction, choosePlanAction, requestAccountDeletionAction, saveNotificationSettingsAction } from "@/server/actions/account";
import type { FormState } from "@/lib/validation/auth";

function Alerts({ state }: { state: FormState }) {
  return (
    <>
      {state.error && <FormAlert type="error">{state.error}</FormAlert>}
      {state.success && <FormAlert type="success">{state.success}</FormAlert>}
    </>
  );
}

export interface NotificationSettings {
  customer_reminder_24h: boolean;
  customer_reminder_2h: boolean;
  pro_booking_emails: boolean;
  pro_payment_emails: boolean;
  pro_daily_digest: boolean;
  pro_digest_hour: number;
}

export function NotificationSettingsForm({ s }: { s: NotificationSettings }) {
  const [state, action] = useActionState(saveNotificationSettingsAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <Alerts state={state} />
      <p className="text-sm font-semibold">Pour vos clientes</p>
      <Checkbox name="customer_reminder_24h" defaultChecked={s.customer_reminder_24h} label="Rappel la veille (24 h avant)" hint="Recommandé : réduit fortement les rendez-vous oubliés." />
      <Checkbox name="customer_reminder_2h" defaultChecked={s.customer_reminder_2h} label="Rappel 2 h avant" />
      <p className="pt-2 text-sm font-semibold">Pour vous</p>
      <Checkbox name="pro_booking_emails" defaultChecked={s.pro_booking_emails} label="Nouvelle réservation, annulation ou modification en ligne" />
      <Checkbox name="pro_payment_emails" defaultChecked={s.pro_payment_emails} label="Paiement en ligne reçu ou refusé" />
      <Checkbox name="pro_daily_digest" defaultChecked={s.pro_daily_digest} label="Récapitulatif des rendez-vous du lendemain" />
      <div className="flex max-w-xs flex-col gap-1.5">
        <Label htmlFor="pro_digest_hour">Heure d&apos;envoi du récapitulatif</Label>
        <Select id="pro_digest_hour" name="pro_digest_hour" defaultValue={String(s.pro_digest_hour)}>
          {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => (
            <option key={h} value={h}>{h} h</option>
          ))}
        </Select>
      </div>
      <p className="text-xs text-muted-foreground">
        Ces emails sont liés à vos rendez-vous (transactionnels). Moka n&apos;envoie aucune communication commerciale à vos clientes. Aucun SMS n&apos;est envoyé.
      </p>
      <SubmitButton pendingLabel="Enregistrement…" className="self-start">Enregistrer</SubmitButton>
    </form>
  );
}

export function AnonymizeCustomerForm({ id }: { id: string }) {
  const [state, action] = useActionState(anonymizeCustomerAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <Alerts state={state} />
      <input type="hidden" name="id" value={id} />
      <Field label="Motif" name="reason" defaultValue="Demande de la cliente" maxLength={200} />
      <Checkbox name="confirm" label="Je confirme : nom, coordonnées, adresses, notes et commentaires seront définitivement effacés" hint="Les montants restent dans vos finances (obligations comptables), sans aucune donnée personnelle." />
      <SubmitButton variant="outline" pendingLabel="Suppression…" className="self-start">Supprimer ses données personnelles</SubmitButton>
    </form>
  );
}

export function AccountDeletionForm() {
  const [state, action] = useActionState(requestAccountDeletionAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <Alerts state={state} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="message">Message (facultatif)</Label>
        <Textarea id="message" name="message" maxLength={1000} />
      </div>
      <Checkbox name="confirm" label="Je demande la suppression de mon compte et des données de mon entreprise" hint="Certaines données de facturation doivent être conservées le temps fixé par la loi ; tout le reste est supprimé." />
      <SubmitButton variant="outline" pendingLabel="Envoi…" className="self-start">Envoyer la demande</SubmitButton>
    </form>
  );
}

export function ChoosePlanButton({ planId, label }: { planId: string; label: string }) {
  const [state, action] = useActionState(choosePlanAction, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <Alerts state={state} />
      <input type="hidden" name="plan_id" value={planId} />
      <SubmitButton size="sm" pendingLabel="Ouverture de Stripe…"><CreditCard /> {label}</SubmitButton>
    </form>
  );
}

export function BillingPortalButton() {
  const [state, action] = useActionState(billingPortalAction, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <Alerts state={state} />
      <SubmitButton variant="outline" size="sm" pendingLabel="Ouverture…"><Settings2 /> Gérer mon abonnement (factures, carte, résiliation)</SubmitButton>
    </form>
  );
}

export function DownloadLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="inline-flex items-center gap-1.5 self-start rounded-full border border-border px-3 py-1.5 text-sm font-medium hover:border-primary">
      <Download className="size-4" /> {children}
    </a>
  );
}
