"use client";

import { useActionState } from "react";
import { FormAlert } from "@/components/ui/form-alert";
import { Checkbox, Input, Label, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { contactAction } from "@/server/actions/contact";

export function ContactForm({ defaultTopic = "beta" }: { defaultTopic?: string }) {
  const [state, action] = useActionState(contactAction, {});
  if (state.success) return <FormAlert type="success">{state.success}</FormAlert>;
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4" noValidate={false}>
      {state.error && <FormAlert type="error">{state.error}</FormAlert>}
      <div className="flex flex-col gap-1.5"><Label htmlFor="c-name">Nom</Label><Input id="c-name" name="name" autoComplete="name" required maxLength={120} /></div>
      <div className="flex flex-col gap-1.5"><Label htmlFor="c-email">Email</Label><Input id="c-email" name="email" type="email" autoComplete="email" required maxLength={254} /></div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="c-topic">Sujet</Label>
        <Select id="c-topic" name="topic" defaultValue={defaultTopic}>
          <option value="beta">Rejoindre la bêta</option>
          <option value="support">Aide sur mon compte</option>
          <option value="billing">Abonnement</option>
          <option value="privacy">Données personnelles (RGPD)</option>
          <option value="other">Autre</option>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5"><Label htmlFor="c-msg">Message</Label><Textarea id="c-msg" name="message" required minLength={10} maxLength={3000} rows={6} /></div>
      <div aria-hidden="true" className="absolute left-[-9999px]"><label>Site web<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <Checkbox name="consent" required label="J'accepte que ces informations soient utilisées uniquement pour me répondre (supprimées 12 mois après traitement)." />
      <SubmitButton pendingLabel="Envoi…" className="self-start">Envoyer</SubmitButton>
    </form>
  );
}
