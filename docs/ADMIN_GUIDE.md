# Guide administrateur — équipe Moka

L'espace `/admin` est réservé à l'équipe Moka. Il ne donne **aucun accès** aux fiches des clientes des professionnelles : seulement des chiffres agrégés et des informations techniques. Chaque action est inscrite dans un journal qu'on ne peut ni modifier ni effacer.

## Devenir administrateur

Il n'existe aucun bouton pour cela (volontairement). Supabase → *SQL Editor* :

```sql
insert into public.platform_admins (user_id) select id from auth.users where email = 'votre-adresse@exemple.fr';
```

Pour retirer un administrateur : `delete from public.platform_admins where user_id = (select id from auth.users where email = '…');`

Une personne qui n'est pas administratrice voit « page introuvable » sur `/admin`.

## Vue d'ensemble (`/admin`)

- **Indicateurs** : entreprises inscrites, onboarding terminé, réservation en ligne active, rendez-vous des 30 derniers jours (dont en ligne), arrhes encaissées, comptes Stripe prêts, emails en échec / en attente, incidents ouverts, demandes RGPD, messages de support. Un cadre orange signale un point à regarder.
- **État des intégrations** : emails, Stripe, webhook, abonnements, clé de signature, tâches planifiées (date du dernier envoi), alertes. ⚠️ = à configurer.
- **Entreprises** : nom, propriétaire (email), date d'inscription, offre, nombre de rendez-vous et de clientes (des nombres, jamais les noms), Stripe, emails en échec.

## Actions

| Action | Où | Effet | Journalisé |
|---|---|---|---|
| Suspendre un compte | Entreprises → *Gérer…* → motif (5 caractères min.) | page de réservation coupée, bandeau dans l'espace de la pro ; données intactes et téléchargeables | oui |
| Réactiver | idem | tout redevient normal | oui |
| Changer l'offre | idem → *Attribuer* | impossible si la pro a un abonnement Stripe (le modifier dans Stripe) | oui |
| Créer / modifier une offre | `/admin/offres` | visible sur `/tarifs` si « Affichée » et « Active » ; l'offre par défaut ne peut pas être désactivée | oui |
| Clore un incident / un message / une demande | listes de `/admin` | marqué traité (un nouvel incident identique rouvrira une nouvelle ligne) | oui |

**Quand suspendre ?** Fraude, usage illicite, impayé prolongé après relances, demande de la pro. Toujours prévenir la professionnelle par email avec le motif.

## Demandes de suppression de compte (RGPD)

1. La pro envoie sa demande de suppression (Paramètres → Compte et données) ; la demande apparaît dans `/admin`.
2. Répondre par email sous quelques jours ; vérifier qu'elle a téléchargé ses données ; vérifier qu'aucun paiement n'est en cours ou contesté (Stripe).
3. Suppression (délai légal d'un mois) : Supabase → *Authentication → Users* → l'utilisatrice → *Delete user*, **puis** SQL `delete from public.businesses where id = '<identifiant>';` — supprime en cascade toute l'entreprise (le registre des paiements autorise la suppression uniquement dans ce cas). **Faire une sauvegarde avant.** Conserver hors de Moka ce que la loi impose (factures d'abonnement Moka : voir avec l'expert-comptable).
4. Clore la demande dans `/admin` avec une note.

Demande d'une **cliente** d'une pro : la rediriger vers la professionnelle (responsable de traitement), qui a les outils d'export et d'anonymisation sur la fiche cliente.

## Incidents

| Code fréquent | Signification | Que faire |
|---|---|---|
| `CRON_JOBS_FAILED` (critique) | les tâches planifiées ont échoué | vérifier `TRAVEL_SIGNING_SECRET` et la base ; logs Vercel (*Deployments → Functions*) |
| `RECONCILE_FAILED` (critique) | réconciliation Stripe impossible | vérifier la clé Stripe ; Stripe peut être en panne (status.stripe.com) |
| `STRIPE_…` / `BILLING_WEBHOOK_RETRY` | un événement Stripe n'a pas pu être traité | Stripe le renvoie automatiquement pendant 3 jours ; si l'incident grossit, transmettre le message |
| `EMAIL_FAILED` | un email n'est pas parti après 5 essais | vérifier Resend (quota, domaine vérifié) |
| `SUBSCRIPTION_PAYMENT_FAILED` | paiement d'un abonnement Moka refusé | la pro voit un bandeau ; relancer si besoin |
| `contact_failed` | le formulaire de contact n'a pas pu enregistrer un message | vérifier la base |

Un incident critique déclenche au plus un email par heure à `ALERT_EMAIL`.

## Ce que l'admin ne peut pas faire (volontairement)

Lire les fiches clientes, les notes, les adresses ; modifier un rendez-vous ou un paiement ; se connecter « à la place » d'une pro. Si une intervention sur des données est indispensable (support), demander l'accord écrit de la professionnelle et passer par Supabase en notant l'intervention.
