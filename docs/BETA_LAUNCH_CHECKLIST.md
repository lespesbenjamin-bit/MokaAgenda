# Check-list de lancement de la bêta

Cocher dans l'ordre. **Tant qu'une case « Bloquant » n'est pas cochée, la recommandation reste NO-GO.**

## A. Installation du Sprint 7 (≈ 20 min)
- [ ] **Bloquant** — Sauvegarde de la base (`DEPLOYMENT_GUIDE` §2)
- [ ] **Bloquant** — Exécuter la migration Sprint 7 dans Supabase (*SQL Editor*) → « Success »
- [ ] **Bloquant** — Se déclarer administrateur (SQL de `ADMIN_GUIDE.md`) → `/admin` s'ouvre
- [ ] Fusionner la PR du Sprint 7 → déploiement Vercel « Ready »
- [ ] Vercel : `ALERT_EMAIL` ; vérifier que `CRON_SECRET` existe (32 caractères ou plus)
- [ ] GitHub : secrets `MOKA_SITE_URL` et `CRON_SECRET` → *Actions → Tâches planifiées → Run workflow* → vert
- [ ] Stripe : ajouter `payment_intent.payment_failed` au webhook Connect

## B. Infrastructure
- [ ] **Bloquant** — Supabase : SMTP personnalisé Resend + modèles d'emails en français (`DEPLOYMENT_GUIDE` §5) → une inscription avec une adresse extérieure reçoit l'email
- [ ] **Bloquant** — Resend : domaine vérifié, `RESEND_API_KEY` et `EMAIL_FROM` sur Vercel
- [ ] **Bloquant** — Supabase Pro (sauvegardes quotidiennes, pas de mise en pause)
- [ ] **Bloquant avant toute facturation** — Vercel Pro (usage commercial)
- [ ] MFA activé sur le compte administrateur Supabase et Vercel
- [ ] Projets de démonstration (Supabase + Vercel) créés (`SETUP.md` §3) — facultatif pour la bêta

## C. Paiements
- [ ] **Bloquant** — Stripe en mode test : compte connecté d'une pro de test, paiement d'arrhes `4242…`, abandon, carte refusée, remboursement (`SETUP.md` §4 « Sprint 6 »)
- [ ] **Bloquant** — Réconciliation quotidienne : aucune alerte pendant 3 jours
- [ ] Passage en live : seulement après les cases ci-dessus **et** relecture juridique des textes arrhes/acompte
- [ ] Abonnements Moka : rester sur « Bêta gratuite » ; webhook d'abonnement et prix Stripe seulement quand les tarifs seront décidés

## D. Recettes fonctionnelles (`SETUP.md` §4)
- [ ] **Bloquant** — Sprint 1 (déjà validé le 20/11)
- [ ] **Bloquant** — Sprints 2 et 3 : prestations, clientes, agenda, disponibilités
- [ ] **Bloquant** — Sprint 4 : réservation en ligne de bout en bout sur téléphone
- [ ] **Bloquant** — Sprint 5 : réservation à domicile avec trajet
- [ ] **Bloquant** — Sprint 7 : rappels, récapitulatif, RGPD, admin, contact
- [ ] Test sur iPhone (Safari) et Android (Chrome) : réservation publique + agenda

## E. Juridique
- [ ] **Bloquant** — Mentions légales complétées (SIRET, adresse, contact)
- [ ] **Bloquant** — CGU, politique de confidentialité, accord de sous-traitance relus par un juriste ; retirer le bandeau « à faire valider » ensuite
- [ ] Région Supabase et localisation Resend vérifiées, page Sous-traitants mise à jour

## F. Lancement
- [ ] 3 à 5 professionnelles pilotes, inscrites par vous, avec un appel de prise en main
- [ ] Pendant 2 semaines : regarder `/admin` chaque jour (incidents, emails en échec)
- [ ] Recueillir les retours via la page Contact

## Coûts mensuels à prévoir
Supabase Pro 25 $ + Vercel Pro ≈ 20 $ + Resend 0 $ (jusqu'à 3 000 emails/mois) ≈ **45 $ / mois**, hors frais Stripe (payés par les pros sur leurs encaissements). Détail : `DEPLOYMENT_GUIDE.md` §8.
