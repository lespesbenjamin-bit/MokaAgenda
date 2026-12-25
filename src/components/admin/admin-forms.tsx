"use client";

import { useActionState, useState } from "react";
import { FormAlert } from "@/components/ui/form-alert";
import { Checkbox, Input, Label, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { assignPlanAction, closeItemAction, savePlanAction, suspendAction } from "@/server/actions/admin";
import type { FormState } from "@/lib/validation/auth";

function Alerts({ state }: { state: FormState }) {
  return (
    <>
      {state.error && <FormAlert type="error">{state.error}</FormAlert>}
      {state.success && <FormAlert type="success">{state.success}</FormAlert>}
    </>
  );
}

export function BusinessAdminActions({ id, suspended, planId, plans }: { id: string; suspended: boolean; planId: string; plans: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [s1, a1] = useActionState(suspendAction, {});
  const [s2, a2] = useActionState(assignPlanAction, {});
  if (!open) return <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setOpen(true)}>Gérer…</button>;
  return (
    <div className="mt-2 flex flex-col gap-3 rounded-xl border border-border p-3">
      <form action={a1} className="flex flex-col gap-2">
        <Alerts state={s1} />
        <input type="hidden" name="business_id" value={id} />
        <input type="hidden" name="op" value={suspended ? "reactivate" : "suspend"} />
        <Label htmlFor={`r-${id}`}>Motif (journalisé)</Label>
        <Input id={`r-${id}`} name="reason" minLength={5} maxLength={300} required />
        <SubmitButton size="sm" variant="outline" pendingLabel="…" className="self-start">{suspended ? "Réactiver le compte" : "Suspendre le compte"}</SubmitButton>
      </form>
      <form action={a2} className="flex flex-col gap-2 border-t border-border pt-3">
        <Alerts state={s2} />
        <input type="hidden" name="business_id" value={id} />
        <Label htmlFor={`p-${id}`}>Offre (hors abonnement Stripe)</Label>
        <Select id={`p-${id}`} name="plan_id" defaultValue={planId}>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        <Input name="reason" aria-label="Motif du changement d'offre (journalisé)" placeholder="Motif (journalisé)" minLength={5} maxLength={300} required />
        <SubmitButton size="sm" variant="outline" pendingLabel="…" className="self-start">Attribuer</SubmitButton>
      </form>
    </div>
  );
}

export function CloseItem({ id, kind, label = "Marquer comme traité" }: { id: string; kind: "incident" | "support" | "data_request"; label?: string }) {
  const [s, a] = useActionState(closeItemAction, {});
  return (
    <form action={a} className="flex items-center gap-2">
      {s.error && <span className="text-xs text-destructive">{s.error}</span>}
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      <SubmitButton size="sm" variant="outline" pendingLabel="…">{label}</SubmitButton>
    </form>
  );
}

export interface PlanRow { id: string; name: string; description: string | null; price_cents: number | null; billing_interval: string; trial_days: number; stripe_price_id: string | null; features: string[]; is_public: boolean; is_active: boolean; is_default: boolean; position: number }

export function PlanForm({ plan }: { plan?: PlanRow }) {
  const [s, a] = useActionState(savePlanAction, {});
  const k = (f: string) => `plan-${plan?.id ?? "new"}-${f}`;
  return (
    <form action={a} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      <Alerts state={s} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5"><Label htmlFor={k("id")}>Identifiant</Label><Input id={k("id")} name="id" defaultValue={plan?.id} readOnly={Boolean(plan)} pattern="[a-z0-9_-]{2,40}" required /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor={k("name")}>Nom</Label><Input id={k("name")} name="name" defaultValue={plan?.name} required /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor={k("price")}>Prix TTC (€, vide = gratuit)</Label><Input id={k("price")} name="price" inputMode="decimal" defaultValue={plan?.price_cents != null ? (plan.price_cents / 100).toString().replace(".", ",") : ""} /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor={k("billing_interval")}>Périodicité</Label><Select id={k("billing_interval")} name="billing_interval" defaultValue={plan?.billing_interval ?? "month"}><option value="month">Mensuelle</option><option value="year">Annuelle</option></Select></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor={k("trial_days")}>Jours d&apos;essai</Label><Input id={k("trial_days")} name="trial_days" inputMode="numeric" defaultValue={String(plan?.trial_days ?? 0)} /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor={k("stripe_price_id")}>Prix Stripe (price_…)</Label><Input id={k("stripe_price_id")} name="stripe_price_id" defaultValue={plan?.stripe_price_id ?? ""} /></div>
      </div>
      <div className="flex flex-col gap-1.5"><Label htmlFor={k("description")}>Description</Label><Input id={k("description")} name="description" defaultValue={plan?.description ?? ""} maxLength={500} /></div>
      <div className="flex flex-col gap-1.5"><Label htmlFor={k("features")}>Avantages (un par ligne)</Label><Textarea id={k("features")} name="features" defaultValue={plan?.features.join("\n") ?? ""} /></div>
      <div className="flex flex-wrap gap-4">
        <Checkbox name="is_public" defaultChecked={plan?.is_public ?? true} label="Affichée sur la page Tarifs" />
        <Checkbox name="is_active" defaultChecked={plan?.is_active ?? true} label="Active" />
        <div className="flex items-center gap-2"><Label htmlFor={k("position")}>Ordre</Label><Input id={k("position")} name="position" className="w-20" inputMode="numeric" defaultValue={String(plan?.position ?? 0)} /></div>
      </div>
      {plan?.is_default && <p className="text-xs text-muted-foreground">Offre par défaut des nouveaux comptes : elle reste toujours active.</p>}
      <SubmitButton size="sm" pendingLabel="…" className="self-start">{plan ? "Enregistrer" : "Créer l'offre"}</SubmitButton>
    </form>
  );
}
