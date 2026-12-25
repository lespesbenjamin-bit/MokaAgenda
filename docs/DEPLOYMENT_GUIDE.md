# Guide de déploiement — Moka Réservation

Pour une personne non développeuse. Chaque étape dit **où cliquer** et **comment vérifier**.
Règle d'or : **sauvegarde avant toute migration**, et jamais de clé secrète dans une variable `NEXT_PUBLIC_…`.

## 1. Les environnements

| Environnement | Où | Base | Emails | Paiements |
|---|---|---|---|---|
| Production | https://moka-agenda.vercel.app (projet Vercel `moka-agenda`) | Supabase « MokaAgenda » | réels (Resend) | Stripe test, puis live après validation |
| Prévisualisation | lien Vercel créé pour chaque PR | **la même base que la production** (attention : ne pas y faire de tests destructifs) | réels | Stripe test |
| Démo | projet Vercel + Supabase séparés (à créer, `docs/SETUP.md` §3) | Supabase démo, remise à zéro chaque nuit | **simulés, jamais envoyés** | test uniquement |
| Local | `npm run dev` | au choix | simulés si `RESEND_API_KEY` absente | test uniquement |

## 2. Déployer une nouvelle version (procédure normale)

1. **Sauvegarde** : Supabase → projet → *Database → Backups*. Avec le plan Pro, vérifier qu'une sauvegarde de moins de 24 h existe. Avec le plan gratuit (aucune sauvegarde automatique) : *Database → Backups* n'est pas disponible → faire un export via *Table Editor → (chaque table) → Export to CSV* pour au minimum `businesses`, `customers`, `appointments`, `payments`, `refunds`. **Recommandation : passer au plan Pro avant d'ouvrir la bêta.**
2. **Migration SQL** (s'il y en a une) : Supabase → *SQL Editor → New query* → coller le SQL fourni → *Run*. Le résultat doit être « Success. No rows returned ». En cas d'erreur, **ne rien relancer** : copier le message et le transmettre.
3. **Variables** : Vercel → `moka-agenda` → *Settings → Environment Variables* → ajouter les nouvelles (Production **et** Preview).
4. **Fusion** : GitHub → la PR → *Merge pull request*. Vercel déploie tout seul (2–3 min).
5. **Vérification** : ouvrir le site, se connecter, ouvrir l'agenda et la page publique de réservation. Vercel → *Deployments* : le dernier doit être « Ready ».

## 3. Retour arrière (rollback)

### Code (immédiat, sans risque)
Vercel → `moka-agenda` → *Deployments* → choisir le dernier déploiement qui fonctionnait → menu « ⋯ » → **Promote to Production** (ou *Instant Rollback*). Le site revient à la version précédente en moins d'une minute. Les données ne sont pas touchées.

### Base de données
- Les migrations Moka **ajoutent** des tables et colonnes : l'ancienne version du code continue de fonctionner avec la nouvelle base. Dans la grande majorité des cas, **revenir sur le code suffit**.
- Sprint 7 uniquement : un script de retour arrière existe, `supabase/rollback/20261226000001_sprint7_rollback.sql` (testé : après son exécution, tous les tests des Sprints 1 à 6 passent). Il supprime les données propres au Sprint 7 (journal, incidents, offres, messages de contact, réglages de notifications). **À n'utiliser qu'après une sauvegarde et après avoir remis le code du Sprint 6 en production.**
- En dernier recours : *Database → Backups → Restore* (plan Pro) — remet toute la base à l'état de la sauvegarde, **les réservations prises depuis seront perdues**.

## 4. Tâches planifiées

| Tâche | Fréquence | Déclencheur |
|---|---|---|
| Emails différés (rappels, récapitulatif, paiements) `/api/cron/jobs` | toutes les 15 min | GitHub Actions (`.github/workflows/taches-planifiees.yml`) |
| Idem + purge des données anciennes `/api/cron/jobs?purge=1` | 1 fois / jour (03:10 UTC) | Vercel Cron |
| Réconciliation Stripe `/api/stripe/reconcile` | 1 fois / jour (05:30 UTC) | Vercel Cron |
| Remise à zéro de la démo `/api/demo/reset` | 1 fois / jour (04:00 UTC) | Vercel Cron (ne fait rien hors démo) |

Le plan gratuit de Vercel (Hobby) limite chaque tâche à **une exécution par jour** et est réservé à un usage non commercial : d'où GitHub Actions pour la tâche des 15 minutes. **Avant de facturer des clientes, passer Vercel en Pro** (usage commercial) ; on pourra alors remplacer GitHub Actions par un cron Vercel toutes les 15 min.

Configuration GitHub (une seule fois) : dépôt `MokaAgenda` → *Settings → Secrets and variables → Actions → New repository secret* :
- `MOKA_SITE_URL` = `https://moka-agenda.vercel.app`
- `CRON_SECRET` = **la même valeur** que la variable `CRON_SECRET` sur Vercel

Limites connues de GitHub : les exécutions planifiées peuvent être retardées de quelques minutes aux heures chargées, et sont **désactivées automatiquement après 60 jours sans activité** sur un dépôt public (GitHub envoie un email ; il suffit de les réactiver dans l'onglet *Actions*).

Vérifier : onglet *Actions* → « Tâches planifiées » → *Run workflow* → l'exécution doit être verte. Une exécution rouge = secret manquant ou différent.

## 5. Emails (Resend + Supabase)

Deux usages différents :
1. **Emails de l'application** (confirmations, rappels) : variables `RESEND_API_KEY` et `EMAIL_FROM` sur Vercel (`docs/SETUP.md` §5).
2. **Emails de connexion Supabase** (confirmation d'inscription, mot de passe oublié) : par défaut Supabase n'envoie qu'aux membres de l'équipe du projet, environ 30 par heure. **Bloquant pour la bêta.** Supabase → *Authentication → Emails → SMTP Settings* → *Enable custom SMTP* :
   - Host `smtp.resend.com`, Port `465`, Username `resend`, Password = une clé API Resend, Sender = l'adresse de `EMAIL_FROM`.
   - Puis *Authentication → Emails → Templates* : traduire les modèles en français (Confirm signup, Reset password).

Le domaine d'envoi doit être vérifié dans Resend (*Domains → Add domain*, enregistrements DNS à ajouter chez le registraire).

## 6. Stripe

- Acomptes des clientes (Stripe Connect) : `docs/SETUP.md` §7 ; ajouter l'événement `payment_intent.payment_failed` au webhook existant.
- Abonnements Moka (facultatif pendant la bêta gratuite) :
  1. Stripe (mode test) → *Developers → Webhooks → Add endpoint* → URL `https://moka-agenda.vercel.app/api/stripe/billing-webhook`, **« Events on your account »** (pas les comptes connectés) ; événements : `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `invoice.finalized`.
  2. Copier le secret `whsec_…` dans Vercel : `STRIPE_BILLING_WEBHOOK_SECRET`.
  3. *Settings → Billing → Customer portal* : activer le portail (annulation, mise à jour de la carte).
  4. Créer un produit et un prix dans Stripe, puis le renseigner dans `/admin/offres`. **Aucun prix n'est fixé par Moka sans votre décision.**
  5. `MOKA_BILLING_LIVE=1` seulement le jour où vous décidez de facturer réellement, avec des clés live.

## 7. Alertes

Vercel : `ALERT_EMAIL` = votre adresse. Un incident **critique** (tâches planifiées en panne, réconciliation Stripe impossible) envoie un email, au plus un par heure et par incident. Les autres (événement Stripe à reprendre, email non délivré, abonnement impayé) sont seulement listés dans `/admin` : y jeter un œil chaque jour pendant la bêta. Tous les incidents sont visibles dans `/admin`.

## 8. Coûts récurrents (vérifiés le 25/12/2026, à reconfirmer)

| Service | Plan conseillé | Prix |
|---|---|---|
| Supabase | Pro (sauvegardes quotidiennes 7 jours, pas de mise en pause) | 25 $ / mois (calcul inclus pour 1 projet ; projet démo : environ +10 $ / mois) |
| Vercel | Pro (usage commercial, crons fréquents) | environ 20 $ / mois par membre |
| Resend | Gratuit jusqu'à 3 000 emails / mois et 100 / jour, puis Pro | 0 $ puis 20 $ / mois (50 000 emails) |
| Stripe — acomptes | payé par chaque professionnelle sur son compte | 1,5 % + 0,25 € par carte standard de l'EEE |
| Stripe Billing — abonnements Moka | à la consommation | 0,7 % du montant facturé, en plus des frais de carte |
| GitHub Actions | dépôt **public** aujourd'hui : gratuit | si le dépôt devient privé : 2 000 min / mois gratuites, or ≈ 2 900 exécutions / mois (chacune comptée 1 min) → dépassement ; passer alors la tâche sur Vercel Pro |

Total minimum conseillé pour une bêta commerciale : **≈ 45 $ / mois** (Supabase Pro + Vercel Pro), hors frais Stripe.
