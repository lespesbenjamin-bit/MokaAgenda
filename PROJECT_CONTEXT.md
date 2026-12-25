# PROJECT_CONTEXT — Moka Réservation

> Fichier de reprise : à fournir en début de toute nouvelle conversation Claude.
> Dernière mise à jour : 20 novembre 2026 — Sprint 1 validé en production (parcours inscription → onboarding → tableau de bord testé). Sprint 2 : migration exécutée dans Supabase, PR #2 fusionnée et déployée ; recette manuelle en cours. Sprint 3 : PR #3 fusionnée et déployée (20/11). **Sprint 4 (réservation en ligne) : PR #4 fusionnée et déployée (20/11).** **Sprint 5 (déplacements, frais, tournées) développé et testé sur la branche `sprint-5-deplacements`** — migration `20261123000001` + clé `TRAVEL_SIGNING_SECRET` à installer avant fusion. Sprint 5 **non commencé** (attente de validation).

## Le produit

Moka Réservation (dépôt `lespesbenjamin-bit/MokaAgenda`) est un SaaS multi-entreprises de réservation et de gestion pour les professionnelles de la beauté : à domicile, en institut ou hybride. Édité par Moka Studio (Benjamin LESPES). Interface et documentation en français.

### Décisions produit définitives
- Positionnement hybride (domicile / institut / mixte).
- Acompte optionnel, configurable par prestation (aucun, montant fixe, pourcentage) ; confirmation après paiement si acompte exigé ; suivi du solde.
- Confirmation automatique des réservations, disponibilités vérifiées côté serveur, anti-conflit, temps de trajet pris en compte plus tard.
- Environnement démo obligatoire : base Supabase distincte, données fictives signalées, réinitialisable, paiements en mode test uniquement.
- Abonnements prévus : plans Solo et Complet (Stripe, sprint ultérieur).

## Stack

Next.js 16.4 (App Router, **Proxy** au lieu de Middleware, sans Cache Components) · React 19 · TypeScript strict · Tailwind CSS 4 · composants style shadcn/ui · Zod 4 · Supabase (Auth, PostgreSQL, Storage, RLS) via `@supabase/ssr` · Vercel · Vitest.

⚠️ Next.js 16 diffère des versions connues : lire `node_modules/next/dist/docs/` avant de coder (voir `AGENTS.md`).

## Design « Blanc vif » (choisi le 19/11, prime sur les mentions crème/terracotta des cahiers des charges)
Blanc `#FFFFFF`, surface `#FAFAFA`, orange vif `#FF6B2C` (accents), orange fort `#CC4A0C` (boutons, contraste AA), encre `#18181B`. Police Plus Jakarta Sans. Logo « moka. ». Détails : `docs/ARCHITECTURE.md`.

## État d'avancement

| Élément | État |
|---|---|
| Socle, design, navigation responsive, pages « À venir » | ✅ en production |
| Schéma SQL + RLS + Storage | ✅ testé (PostgreSQL local) et exécuté sur Supabase |
| Authentification complète | ✅ développée, testée hors Supabase réel — **recette manuelle à faire** |
| Onboarding 5 étapes persistant + logo | ✅ développé, testé au niveau base — **recette manuelle à faire** |
| Tableau de bord connecté | ✅ développé — **recette manuelle à faire** |
| Environnement démo | ✅ développé, garde-fous testés — **projet Supabase/Vercel démo à créer** |
| **Prestations** (catégories, formulaire complet, liste, duplication, archivage, marge indicative) | ✅ Sprint 2 — testé (unitaires, PostgreSQL, visuel) — **recette à faire** |
| **Clientes** (fiche à onglets, adresses, préférences, consentements, doublons, import CSV) | ✅ Sprint 2 — idem |
| Démo v2 (6 catégories, 20 prestations, 25 clientes) | ✅ données testées en base — projet démo à créer |
| **Agenda** (jour/semaine/mois, création, modification, glisser-déposer, statuts, historique) | ✅ Sprint 3 — testé (unitaires, PostgreSQL, visuel) — **recette à faire** |
| **Disponibilités** (plages par jour et par lieu, pauses, congés, fermetures, indisponibilités) | ✅ Sprint 3 — conflits garantis par PostgreSQL |
| Tableau de bord : indicateurs réels de rendez-vous | ✅ Sprint 3 |
| Moteur de disponibilités réutilisable (`src/lib/domain/availability.ts`, `freeSlots`) | ✅ utilisé par l'agenda ET la réservation publique |
| **Réservation en ligne** `/reserver/<slug>` (6 étapes, sans compte, domicile/institut) | ✅ Sprint 4 — testé (unitaires, PostgreSQL, HTTP, visuel) — **SQL à exécuter, recette à faire** |
| **Lien de gestion** `/reservation/<jeton>` (confirmation, annulation, déplacement) | ✅ Sprint 4 |
| Emails transactionnels (confirmation, alerte pro, annulation, modification) | ✅ développés — **envoi réel seulement après configuration Resend** ; simulés en démo |
| Paramètres → Réservation en ligne (activation, adresse, présentation, couverture, règles, partage) | ✅ Sprint 4 (le reste des paramètres reste « À venir ») |
| **Déplacements** : Paramètres → Déplacements (points de départ localisés, véhicule, coûts, marge, 5 modes de frais) et Zones (rayon routier, codes postaux, exclusions, supplément, minimum, jours, carte) | ✅ Sprint 5 — testé (unitaires, PostgreSQL, HTTP, visuel) — **SQL + clé à installer, recette à faire** |
| **Agenda intelligent** : refus d'un rendez-vous si le trajet depuis le précédent OU vers le suivant ne tient pas (marge comprise), contrôlé par la base | ✅ Sprint 5 |
| **Mes tournées** (/tournees) : carte, ordre, km, temps de route, coût, frais, temps non productif ; « Optimiser » propose, rien n'est appliqué sans validation | ✅ Sprint 5 |
| Réservation publique à domicile : adresse vérifiée, zone, frais affichés avant confirmation, seuls les créneaux compatibles avec les trajets | ✅ Sprint 5 |
| Rentabilité indicative par rendez-vous (marge avant charges fixes, coût du temps, €/h) | ✅ Sprint 5 |
| **Finances** (/finances) : tableau de bord (CA réalisé / prévisionnel / à clôturer, HT, TVA, TTC, encaissements, frais Stripe, virements, charges décaissées vs estimées, charges fixes proratisées, marge, résultat, cotisations, revenu disponible estimé, évolution), rentabilité par prestation, paiements, objectifs + simulation, exports CSV | ✅ Sprint 6 — testé (unitaires, PostgreSQL, HTTP, visuel) — **SQL à exécuter, recette à faire** |
| Paramètres → Finances (régime, TVA, cotisations paramétrables, provision, charges fixes, arrhes/acompte) et → Paiement en ligne (Stripe Connect) | ✅ Sprint 6 |
| **Arrhes en ligne Stripe** (Connect, paiement direct sur le compte de la pro, réservation temporaire 35 min, confirmation uniquement par webhook signé, remboursement automatique si créneau perdu) | ✅ Sprint 6 — testé avec événements Stripe simulés ; **aucun appel réel à Stripe vérifié** (compte Stripe à créer) |
| Règlements sur la fiche RDV (espèces, carte, virement, chèque), validation explicite, remboursements, écritures d'ajustement, registre immuable | ✅ Sprint 6 |
| Fiche cliente → Finances (RDV terminés, CA, panier, dernière visite, fréquence, marge estimée) | ✅ Sprint 6 |
| **Emails automatiques** (rappel 24 h / 2 h facultatif, récapitulatif du lendemain, paiement reçu/refusé, remboursement) via une file en base (doublons impossibles, 5 essais, incident si échec), Paramètres → Notifications | ✅ Sprint 7 — testé PostgreSQL + unitaires — **tâches planifiées à brancher (secrets GitHub ou Vercel Pro)** |
| **RGPD** : export et anonymisation d'une cliente, export complet du compte, demande de suppression, journal des actions sensibles, durées de conservation appliquées par la purge quotidienne | ✅ Sprint 7 |
| **Abonnements Moka** (Stripe Billing sur le compte plateforme, séparé des acomptes) : offre par défaut « Bêta gratuite », aucun prix fixé, aucun prélèvement réel sans `MOKA_BILLING_LIVE=1` | ✅ Sprint 7 — testé avec faux client Stripe |
| **Espace administrateur** `/admin` (équipe Moka seulement) : indicateurs agrégés, entreprises, suspension motivée, offres, incidents, support, demandes RGPD, journal — aucun accès aux fiches clientes | ✅ Sprint 7 — **ajouter votre compte dans `platform_admins`** |
| **Suivi des incidents** + alerte email (`ALERT_EMAIL`), en-têtes de sécurité (CSP, HSTS) | ✅ Sprint 7 |
| **Pages publiques** : fonctionnalités, tarifs (depuis la base), guide, FAQ, contact, CGU / confidentialité / mentions légales / sous-traitants (**modèles à faire valider par un juriste**) | ✅ Sprint 7 |
| Boutique, marketplace, SMS | non commencés (hors périmètre Sprint 7) |

Branche `sprint-1-5-fiabilisation` fusionnée dans `main` (PR #1) et déployée sur https://moka-agenda.vercel.app.

### Configuration réalisée (19/11)
- Projet Supabase de production : **MokaAgenda** — migrations 1 et 2 exécutées.
- Auth : *Confirm email* activé ; Site URL et Redirect URLs (`/auth/confirm`, `https://moka-agenda.vercel.app/**`, localhost) configurées.
- Vercel (projet `moka-agenda`, équipe `coaching6`) : variables Supabase + `NEXT_PUBLIC_SITE_URL` ajoutées ; site vérifié en ligne (connexion sans alerte de configuration, pages privées redirigées).

### Reste à faire
- [x] Inscription testée en production (19/11)
- [x] Parcours Sprint 1 complet validé en production (20/11)
- [x] Sprint 2 : migration exécutée, PR #2 fusionnée et déployée (20/11)
- [ ] Sprint 2 : recette `docs/SETUP.md` §4 « Sprint 2 »
- [x] Sprint 3 : migration exécutée, PR #3 fusionnée et déployée (20/11)
- [ ] Sprint 3 : recette manuelle §4 « Sprint 3 » (configurer les horaires d'abord)
- [x] Sprint 4 : migration exécutée, PR #4 fusionnée et déployée (20/11)
- [ ] Sprint 4 : activer la page dans Paramètres, recette §4 « Sprint 4 »
- [x] Sprint 5 : migration exécutée, clé installée, PR #5 fusionnée et déployée (20/11)
- [ ] Sprint 6 : exécuter `supabase/migrations/20261124000001_sprint6_finances_paiements.sql`, fusionner, puis Stripe (compte plateforme en mode test, Connect, webhook, variables — voir `docs/SETUP.md` §7)
- [ ] Emails de réservation : compte Resend + domaine vérifié, puis `RESEND_API_KEY` et `EMAIL_FROM` dans Vercel (voir `docs/SETUP.md` §5)
- [ ] Modèles d'emails personnalisés (reportés volontairement ; en attendant, ouvrir le lien de confirmation dans le même navigateur)
- [ ] SMTP personnalisé avant ouverture aux clientes
- [ ] Projets Supabase + Vercel de démonstration
- [ ] **Sprint 7** : suivre `docs/BETA_LAUNCH_CHECKLIST.md` (migration, compte admin, secrets, SMTP, sauvegardes, recettes, validation juridique)

## Où trouver quoi

- `docs/SETUP.md` — configuration Supabase / Vercel / démo / emails + recette manuelle (Sprints 1 à 4)
- `src/lib/domain/` — règles métier pures (tarifs, acomptes, marges, doublons, import CSV, disponibilités, fuseaux, statuts)
- `docs/ARCHITECTURE.md` — couches, flux d'authentification, design system
- `docs/DATABASE_SCHEMA.md` — tables, politiques RLS, tables futures
- `docs/TEST_REPORT.md` — tests exécutés et résultats
- `docs/ROADMAP.md` — suite du projet
- `supabase/migrations/` — SQL (à exécuter dans l'ordre)
- `supabase/demo/fixtures.json` — données fictives de la démo

## Hypothèses techniques

- Un seul agenda par entreprise (V1). Les horaires et conflits sont garantis par PostgreSQL (déclencheurs + contrainte d'exclusion, extension `btree_gist`).
- Agenda : FullCalendar 6.1 (+ Luxon pour le fuseau de l'entreprise). Ne pas passer à FullCalendar 7 sans revue (API différente).
- Réservation publique : la cliente (rôle `anon`) n'accède à AUCUNE table ; uniquement aux fonctions `public_*` (security definer, périmètre étroit). Prix et durées relus en base ; disponibilité revérifiée sous verrou. Lien de gestion = jeton aléatoire 256 bits, seule son empreinte SHA-256 est stockée.
- Prestations avec acompte : visibles mais non réservables en ligne jusqu'au Sprint 6 (Stripe).
- Emails : fournisseur Resend isolé dans `src/server/notifications/mailer.ts` ; démo = toujours simulé ; sans configuration = non envoyé (statut `skipped` journalisé dans `notifications`).
- Seuls les rendez-vous pris en ligne déclenchent un email à la cliente quand la professionnelle les annule ou les déplace.
- Déplacements : fournisseur IGN Géoplateforme (gratuit, sans clé, sans trafic temps réel) derrière un adaptateur (`src/server/travel/`). Aucune distance inventée : la base n'accepte que des trajets SIGNÉS par le serveur (HMAC, clé `private.app_secrets` = `TRAVEL_SIGNING_SECRET`). Frais et zones de la réservation publique recalculés en base.
- Déplacements désactivés par défaut : tant qu'ils le sont, l'agenda se comporte comme au Sprint 4.

## Règles de travail convenues

- Travailler par étapes, vérifier typage + lint + tests + build après chaque étape, ne jamais déclarer fonctionnel ce qui n'a pas été vérifié.
- Ne pas passer au sprint suivant sans accord explicite.
- Ne jamais supprimer ou écraser de données existantes ; ne pas modifier les secrets.
- Aucune clé service_role pour les actions utilisatrices (uniquement réinitialisation démo).
- Aucune donnée fictive en production ; modules non développés = « À venir ».
- Quand du SQL est à exécuter dans Supabase, le coller en entier dans la réponse.
- L'utilisateur n'est pas développeur : instructions pas à pas pour Supabase, GitHub et Vercel.

## Commandes

```bash
npm run dev            # développement local
npm run check          # typage + lint + tests unitaires + build
npm run test:db        # tests SQL/RLS (PostgreSQL local requis)
npm run test:e2e:all   # build + tests HTTP en production, sans config, et démo
# Aperçu local des écrans sans base (jamais en production) :
# MOKA_UI_PREVIEW=1 npm run dev  →  http://localhost:3000/apercu-dev/prestations (ou /reserver, /reserver-recap, /rdv-client)
```
