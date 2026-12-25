# Rapport de tests

## Sprint 7 — Préparation du lancement bêta (25 décembre 2026)

Branche `sprint-7-lancement`. Seuls les tests réellement exécutés sont indiqués comme réussis.

### Audit global préalable (sur `main` après fusion du Sprint 6)
Base de départ : unitaires 191/191, base 189/189, typage/lint sans erreur, `npm audit` 0 vulnérabilité.

| Fonctionnalité | État | Tests | Problèmes | Priorité |
|---|---|---|---|---|
| Inscription / connexion | développée | unitaires + HTTP | SMTP Supabase par défaut : emails seulement à l'équipe, ~30/h | **P0** (configuration) |
| Paiements Stripe réels | développés | événements simulés | aucun paiement réel testé (pas d'accès à Stripe ici) | **P0** (recette) |
| Sauvegardes | — | — | plan Supabase gratuit : aucune sauvegarde automatique | **P0** (configuration) |
| Textes légaux | absents | — | CGU, confidentialité, mentions légales manquantes | **P0** → modèles créés, validation juridique requise |
| Rappels / emails différés | absents | — | aucun rappel, aucun email de paiement | P1 → **fait** |
| Abonnements Moka | absents | — | — | P1 → **fait** (bêta gratuite) |
| Administration, RGPD, suivi des incidents | absents | — | — | P1 → **faits** |
| Recettes manuelles Sprints 2–6 | non faites | — | — | P1 (vous) |
| Usage commercial sur Vercel Hobby | — | — | interdit par les conditions Vercel, crons 1/jour | P1 (configuration) |
| CSP, pages commerciales, accessibilité mobile, modèles d'emails Supabase en français | partiels | — | — | P2 → **faits** sauf modèles Supabase (configuration) |
| Limiteur de débit en mémoire | en place | unitaires | non partagé entre instances | P2 (après bêta) |
| Mises à jour majeures (FullCalendar 7, ESLint 10, TypeScript 7) | — | — | — | P3 |

### Exécutions (résultats réels)
| Suite | Résultat |
|---|---|
| Unitaires (`npm test`) | **211/211** (+20 : emails automatiques 5 ; abonnements, webhook, tâches, incidents, contact 15) |
| Base PostgreSQL (`npm run test:db`) | **213/213** (+24 Sprint 7, dont 2 tests de charge à connexions parallèles réelles) |
| HTTP, 3 constructions (`npm run test:e2e:all`) | production **79**, sans configuration **39**, démo **81** (+27 / +20 / +28) |
| Retour arrière | migration Sprint 7 appliquée → script de retour arrière → les 189 tests des Sprints 1–6 passent → migration réappliquée sur une base remplie : OK |
| Accessibilité (axe-core, WCAG 2 A/AA) | 14 écrans × mobile : **0 violation** après correction (étiquettes du formulaire d'offre, tableau défilant non focalisable) ; aucun débordement horizontal à 375 px |
| Typage, lint, build, `npm audit` | sans erreur ; 0 vulnérabilité |

### Couverture Sprint 7
- **File de notifications** : rappels 24 h / 2 h créés une seule fois ; réglage respecté ; rappel ignoré si le rendez-vous est annulé ou déplacé, nouveau rappel programmé ; récapitulatif unique par jour à l'heure choisie ; emails « paiement reçu », « paiement refusé » (une seule fois), « remboursement » ; nouvel essai différé puis échec + incident après 5 tentatives ; envoi bloqué réservé une seule fois ; **6 connexions simultanées sur 60 emails : chacun réservé une seule fois**.
- **Charge** : 10 créations simultanées sur le même créneau → une seule réussit.
- **RGPD** : export, anonymisation (refusée si RDV à venir ou autre entreprise ; montants conservés), demande de suppression, journal immuable, purge (jamais les paiements).
- **Abonnements** : aucun prélèvement réel sans `MOKA_BILLING_LIVE=1` ; offre sans prix Stripe refusée ; pas de second abonnement ; client Stripe créé avec clé d'idempotence ; webhook : signature, secret distinct de celui des acomptes, doublon, événement de compte connecté ignoré, facture impayée, erreur → nouvel essai.
- **Administration** : non-admin refusé partout ; suspension (page publique coupée) et réactivation ; offre par défaut non désactivable ; aucune donnée cliente renvoyée.
- **HTTP** : 9 pages publiques, marquage « à faire valider », formulaire de contact, en-têtes de sécurité, tâches planifiées (401), webhook d'abonnement, exports et pages privées protégés.

### Non vérifiable ici (à faire en recette — `docs/BETA_LAUNCH_CHECKLIST.md`)
- Envoi réel des emails (Resend) et des alertes ; SMTP Supabase.
- Stripe réel (Connect et Billing) : l'environnement n'a pas accès à api.stripe.com.
- Exécution réelle de GitHub Actions et des crons Vercel.
- Parcours complets dans un navigateur connecté à la vraie Supabase (les parcours sont couverts par les tests de base, les tests HTTP et les aperçus d'écrans).
- Conformité juridique des textes.

## Sprint 6 — Finances et arrhes Stripe (20 novembre 2026)

### Audit préalable du Sprint 5 (sur `main` après fusion de la PR #5)
- Tests unitaires 162/162, tests de base 161/161, typage et lint sans erreur — **réellement exécutés**.
- Aucun blocage. Points traités dans ce sprint : prestations avec acompte refusées en ligne (attendu), montant d'acompte calculé hors base, champ « acompte » = montant demandé et non encaissé, pas de statut TVA d'entreprise, CA réalisé dépendant du statut « terminé », `booking_holds` sans lien client/paiement.

### Exécutions (résultats réels)
| Suite | Résultat |
|---|---|
| Unitaires (`npm test`) | **191/191** (+29 : calculs financiers 19, couche Stripe 10, arrhes ; 1 test Sprint 4 et 1 test de navigation mis à jour : comportements volontairement changés) |
| Base PostgreSQL (`npm run test:db`) | **189/189** (+28 : Sprint 6 27, démo financière 1 ; 1 test Sprint 4 mis à jour : « acompte requis » devient « paiement en ligne non activé ») |
| HTTP, 3 constructions (`npm run test:e2e:all`) | production **52**, sans configuration **19**, démo **53** (+11 chacune) |
| Typage, lint, build de production | sans erreur |
| Contrôle des tests (sabotage) | signature des opérations serveur retirée → 1 échec ; double protection anti-doublon (session déjà payée + réservation déjà convertie) retirée → 1 échec ; un seul niveau retiré : aucun échec (l'autre niveau protège encore, ce qui est voulu). Migration restaurée → 27/27 |
| Visuel (Playwright, ordinateur + mobile) | tableau de bord financier, paramètres financiers, récapitulatif avec arrhes, liste des prestations avec arrhes ; corrigé : deux libellés de listes tronqués |

### Couverture
- **Calculs** : réalisé vs prévisionnel vs à clôturer ; TVA 20 % et franchise ; domicile/institut, catégories, prestations, frais de déplacement ; annulations et arrhes conservées ; encaissements (arrhes, soldes, remboursements, frais Stripe, virements, à valider, reste dû) ; charges décaissées vs estimées ; proratisation (jours, fréquences, arrêt, année complète) ; marge, taux, résultat, cotisations sur CA ou bénéfice (jamais négatives), revenu disponible, rentabilité horaire ; répartition des coûts par prestation ; seuil de 5 observations ; fiche cliente ; objectifs et simulation ; périodes.
- **Base** : permissions (collaboratrice, autre entreprise, visiteur : aucune donnée financière) ; aucune écriture directe dans le registre ; règlement non validé non encaissé ; plafond du reste dû ; idempotence ; immuabilité (modification et suppression refusées même pour le superutilisateur) ; ajustements en insertion seule ; remboursements plafonnés ; opérations serveur non signées/anciennes refusées ; compte non prêt → arrhes impossibles ; compte déjà relié ailleurs refusé ; événement de compte plus ancien ignoré ; montant d'arrhes recalculé par la base (montant envoyé ignoré) ; aucune réservation temporaire hors horaires (essai complet) ; créneau bloqué pendant le paiement ; nouvelle tentative = même réservation ; **paiement réussi** ; **webhook en double** ; **montant incohérent** ; **paiement abandonné** ; **paiement tardif** (créneau repris → remboursement ; créneau libre → confirmé) ; **réservations concurrentes** (2 connexions simultanées → une seule) ; **événements dans le désordre** ; remboursement partiel, depuis le tableau de bord Stripe, retour en arrière impossible ; contestations, virements ; réconciliation ; suivi de la cliente par lien privé.
- **Couche Stripe (faux client, aucun réseau)** : signature du webhook (absente, fausse, corps modifié) ; confirmation avec frais relus ; email avec lien déchiffré ; doublon ; session non payée (paiement refusé) ignorée ; remboursement automatique avec clé d'idempotence ; erreur → événement en échec et nouvel essai Stripe ; clé `sk_live_` refusée hors production ; chiffrement du lien (mauvaise clé ou altération refusées).
- **HTTP** : webhook non signé refusé ; réconciliation protégée ; pages finances et export CSV inaccessibles sans connexion ; page de retour de paiement neutre, non indexée, sans confirmation tirée de l'URL.

### Non vérifiable ici (à faire en recette)
- **Aucun appel réel à Stripe** : l'environnement de développement n'a pas accès à api.stripe.com. Création de compte connecté, page d'inscription Stripe, session Checkout, webhook réel, remboursement réel, frais réels et virements : à vérifier en mode test (`docs/SETUP.md` §4 « Sprint 6 » et §7).
- Envoi réel des emails (Resend non configuré).
- Les pages Finances avec les vraies données Supabase (vérifiées ici via l'aperçu avec données fictives et en base PostgreSQL locale).
- La conformité juridique des textes arrhes/acompte et du délai de rétractation : relecture par un professionnel du droit.

## Sprint 5 — Déplacements et tournées (20 novembre 2026)

Branche `sprint-5-deplacements`. Seuls les tests réellement exécutés sont indiqués comme réussis.

**Audit du Sprint 4** : unitaires 129/129, base 136/136, typage OK, aucun blocage.

| Suite | Résultat |
|---|---|
| Typage strict / lint | ✅ 0 erreur, 0 avertissement |
| Unitaires (`npm test`) | ✅ 162 / 162 (33 nouveaux : coûts, frais, zones, enchaînements, rentabilité, optimisation, adaptateur IGN, signatures, limiteur) |
| Base de données + RLS (`npm run test:db`) | ✅ 161 / 161 (23 Sprint 5 + 3 démo) |
| HTTP : production / sans configuration / démo | ✅ 41 / 8 / 42 |
| Visuel (Playwright, 390 px et 1280 px) | ✅ étape adresse, récapitulatif avec frais, paramètres ; 2 défauts corrigés (libellé « Prestation » en double, champ distance trop étroit) |

### Couverture
- **Signature** : trajet non signé, mal signé, modifié après signature ou périmé → refusé ; clé illisible par anon/authenticated.
- **Adresses privées** : page publique et tarifs sans point de départ ni coordonnées ; arrêts lisibles seulement avec une preuve serveur de moins de 5 min ; isolement entre entreprises (trajets, véhicules, réglages, zones) ; le personnel ne peut pas modifier les tarifs.
- **Enchaînements** : trajet non calculé → refus ; trop court depuis le PRÉCÉDENT, vers le SUIVANT, institut ↔ domicile → refus ; marge appliquée (25 min → 35 min) ; changement de dernière minute refusé ; contournement réservé à la professionnelle ; déplacements désactivés = comportement du Sprint 4.
- **Réservation publique à domicile** : adresse non signée, falsifiée, périmée, d'une autre entreprise, code postal différent → refus ; trajet depuis le départ inconnu → refus (aucun tarif inventé) ; frais calculés en base (inclus, minimum) ; coût du trajet figé (énergie, usure, temps) ; créneau incompatible avec le trajet → refus ; zones (exclusion, jour, minimum, supplément, hors zone) ; « offert au-delà ».
- **Tournées** : échange de deux rendez-vous en une transaction avec revérification ; proposition périmée → refus ; trajet impossible → tout est annulé.
- **Fournisseur** (sans réseau, réponses au format réel relevé sur data.geopf.fr) : lecture géocodage/itinéraire, unités, indisponibilité (nouvel essai), quota (429), réseau coupé, adresse ambiguë ou introuvable.
- **Contrôle des tests** : en neutralisant volontairement la vérification des signatures et le contrôle du rendez-vous suivant dans la base, 4 tests échouent ; une fois restaurés, les 161 passent.

### Non vérifiable ici (à faire en recette)
- **Appels réels à l'IGN** : l'environnement de développement n'a pas accès à data.geopf.fr. Le format des réponses a été vérifié par deux appels manuels (géocodage et itinéraire) ; le fonctionnement en ligne dépend de la recette.
- **Carte** : le fond IGN ne se charge pas ici ; la page « Mes tournées » n'a pas été vérifiée visuellement avec des données réelles.
- **Trafic en temps réel** : non fourni par l'IGN (compensé par la marge).
- Interface connectée au vrai Supabase (comme aux sprints précédents).


## Sprint 4 — Réservation en ligne (20 novembre 2026)

Branche : `sprint-4-reservation-en-ligne`. Seuls les tests réellement exécutés sont indiqués comme réussis.

### Audit préalable du Sprint 3
Unitaires 103/103, base 103/103, typage OK : aucun blocage fonctionnel. Manques bloquants pour le Sprint 4 corrigés : pas d'adresse publique (slug), pas de réglages de réservation.
**Défaut trouvé et corrigé** : `checkSlot()` ignorait les périodes occupées sans identifiant lorsqu'aucun rendez-vous n'était exclu (sans effet sur l'agenda, dont les périodes ont toujours un identifiant ; bloquant pour la réservation publique). Couvert par un test.

| Suite | Commande | Résultat |
|---|---|---|
| Typage TypeScript strict | `npx tsc --noEmit` | ✅ 0 erreur |
| Lint | `npm run lint` | ✅ 0 erreur, 0 avertissement |
| Tests unitaires | `npm test` | ✅ 129 / 129 (26 nouveaux) |
| Base de données + RLS (PostgreSQL 16) | `npm run test:db` | ✅ 136 / 136 (30 Sprint 4 + 3 démo) |
| HTTP — build production | `npm run test:e2e:all` | ✅ 40 / 40 |
| HTTP — build sans configuration | idem | ✅ 7 / 7 |
| HTTP — build démo | idem | ✅ 41 / 41 |
| Vérification visuelle (Playwright, 390 px et 1280 px) | aperçu local | ✅ 7 écrans ; logo masqué par la couverture corrigé |

**Contrôle des tests** : en retirant le refus des acomptes, le contrôle du lien secret et l'isolement par entreprise de la recherche de cliente, 4 tests échouent.

### Couverture
- **Sans compte** : rôle `anon` refusé sur toutes les tables ; uniquement les fonctions publiques.
- **Page publique** : seules les prestations actives, réservables, non archivées ; adresse de départ et email pro jamais exposés ; page désactivée ou inconnue → rien.
- **Créneaux** : même moteur que l'agenda ; plages par lieu, pause, rendez-vous existants + tampon, jour fermé, congé, délai minimum, horizon, changement d'heure (unitaires).
- **Réservation** : confirmée, source « en ligne », prix lu au catalogue (prix envoyé par le navigateur ignoré), coûts figés, historique, 2 notifications préparées ; visible par la pro, invisible pour une autre entreprise.
- **Refus** : créneau occupé ou dans le tampon, hors horaires, période bloquée (motif non exposé), trop tôt, trop loin, hors grille, prestation inactive / sur devis / avec acompte / lieu non proposé / d'une autre entreprise, conditions non acceptées, email, téléphone, nom, jeton, lieu invalides ; adresse domicile incomplète ou code postal invalide.
- **Doublons** : même email → même fiche, nom et notes conservés, téléphone complété ; même téléphone au format +33 / 0033 → même fiche ; même cliente chez une autre pro → fiche distincte ; double soumission → un seul rendez-vous ; plafond par contact.
- **Concurrence** : deux réservations simultanées sur deux connexions → une seule réussit.
- **Lien secret** : consultation, mauvais lien, déplacement libre / occupé, annulation qui libère le créneau, action après annulation refusée, délai et autorisations figés à la réservation, journal d'envoi réservé au bon lien.
- **Emails** (unitaires) : contenu, fuseau, échappement HTML, démo jamais envoyée même avec une clé, absence de configuration = « non envoyé », succès et échec Resend simulés.
- **Sécurité HTTP** : page inconnue → 404 propre sans détail technique ; lien invalide → message ; en-têtes `no-referrer`, `noindex`, `no-store`, `DENY`.
- **Démo** : page publique fictive ouverte, rendez-vous « en ligne » sans acompte, réservation test arrivée dans l'agenda démo.

### Non vérifiable ici (à faire en recette)
- Parcours complet dans un navigateur connecté au **vrai** Supabase (PostgREST non installable dans cet environnement) : les fonctions SQL sont testées directement avec les rôles réels, l'interface sur données fictives.
- **Envoi réel d'emails** : nécessite un compte Resend (aucune clé configurée).
- La limitation par IP est en mémoire par instance Vercel (meilleur effort) ; les plafonds en base font foi.


## Sprint 3 — Agenda et disponibilités (20 novembre 2026)

Branche : `sprint-3-agenda`. Seuls les tests réellement exécutés sont indiqués comme réussis.

### Synthèse des exécutions

| Suite | Commande | Résultat |
|---|---|---|
| Typage TypeScript strict | `npm run typecheck` | ✅ 0 erreur |
| Lint | `npm run lint` | ✅ 0 erreur, 0 avertissement |
| Tests unitaires | `npm test` | ✅ 103 / 103 (dont 15 nouveaux pour le moteur de disponibilités et les statuts) |
| Base de données + RLS (PostgreSQL 16) | `npm run test:db` | ✅ 103 / 103 (dont 35 Sprint 3 et 3 sur l'agenda démo) |
| HTTP — build production | `npm run test:e2e:all` | ✅ 35 / 35 |
| HTTP — build sans configuration | idem | ✅ 2 / 2 |
| HTTP — build démo | idem | ✅ 36 / 36 |
| Non-régression Sprints 1 et 2 | toutes les suites | ✅ |

**Contrôle des tests** : en supprimant la contrainte anti-chevauchement et le contrôle des horaires, 11 tests échouent. Les tests détectent donc l'absence de ces protections.

### Couverture

- **Création** : horaires calculés, montants figés (total, acompte, solde), prestation figée, historique « créé » avec l'auteur ; refus sans prestation.
- **Modification / déplacement** : déplacement historisé ; déplacement vers un créneau occupé refusé **sans rien modifier** ; changement de prestation avec recalcul des montants ; prix ajusté manuellement sans toucher au catalogue.
- **Annulation et statuts** : transitions autorisées et refusées, « terminé » / « absente » impossibles avant l'heure, rendez-vous clôturé non modifiable, annulation datée qui libère le créneau, historique en lecture seule et impossible à effacer.
- **Conflits** : chevauchement refusé, rendez-vous accolés acceptés, préparation et temps tampon pris en compte.
- **Horaires** : pause, durée dépassant la plage, jour fermé, avant ouverture, alternance domicile / institut d'une hybride, adresse obligatoire à domicile, congés et indisponibilité limitée à un lieu, plages qui se chevauchent refusées, enregistrement des horaires tout ou rien.
- **Prestations de durées différentes** : 15 min à 2 h 30 (démo) ; 30 min + 15 min de tampon (tests).
- **Changement de tarif après réservation** : le rendez-vous garde son prix ; une prestation archivée reste identifiable.
- **Isolation (2 entreprises + staff + visiteur)** : aucune lecture croisée (rendez-vous, prestations du rendez-vous, horaires, blocages, historique) ; impossible de modifier, annuler ou déplacer chez l'autre, ni de créer un rendez-vous chez l'autre ou avec sa cliente, son adresse ou sa prestation ; les agendas de deux entreprises ne se gênent pas ; le staff prend des rendez-vous mais ne modifie pas les horaires ; blocages de réservation en ligne inaccessibles.
- **Réservations simultanées** : deux connexions réservent le même créneau au même instant → une seule réussit, l'autre est refusée.
- **Fuseaux et changement d'heure** : jour du passage à l'heure d'été (28 mars 2027) correct ; entreprise en Martinique (UTC−4) contrôlée dans son propre fuseau ; conversions heure locale ↔ UTC testées en hiver, en été et le jour du changement.
- **Moteur côté application** : mêmes scénarios que PostgreSQL, créneaux libres (pauses, rendez-vous, délai minimum, jours fermés ou bloqués).
- **Démo** : horaires hybrides et plus de 20 rendez-vous réellement insérés dans PostgreSQL (horaires et absence de chevauchement vérifiés par la base), passés terminés / annulés / absents, futurs confirmés / en attente, adresses à domicile, prestation figée pour chacun ; annulation d'un rendez-vous démo.
- **HTTP** : 4 nouvelles pages privées redirigent vers la connexion.
- **Visuel** (aperçu local, données démo, ordinateur 1440 px et mobile 390 px) : semaine, jour, mois, liste mobile, formulaire de rendez-vous, horaires et blocages. Corrections : filtre par défaut qui masquait les rendez-vous terminés, champs d'heure trop étroits en format 12 h.

### Ce qui n'a PAS pu être testé ici

| Point | Raison | Procédure |
|---|---|---|
| Appels réels de l'application vers Supabase (création, déplacement, statut depuis l'interface) | pas d'accès à votre projet ; serveurs Supabase locaux non téléchargeables dans cet environnement | `docs/SETUP.md` §4 « Sprint 3 » |
| Glisser-déposer réel dans un navigateur connecté | dépend du point précédent | idem |
| Réinitialisation démo avec l'agenda | projet démo non créé | `docs/SETUP.md` §3 |

Chaque opération de l'interface a son équivalent SQL testé avec les droits réels d'une utilisatrice.

---

## Sprint 2 — Prestations et CRM clientes (20 novembre 2026)

Branche : `sprint-2-prestations-clientes`. Seuls les tests réellement exécutés sont indiqués comme réussis.

### Synthèse des exécutions

| Suite | Commande | Résultat |
|---|---|---|
| Typage TypeScript strict | `npm run typecheck` | ✅ 0 erreur |
| Lint | `npm run lint` | ✅ 0 erreur, 0 avertissement |
| Tests unitaires | `npm test` | ✅ 88 / 88 (dont 41 nouveaux) |
| Base de données + RLS (PostgreSQL 16) | `npm run test:db` | ✅ 65 / 65 (34 Sprint 1 + 31 Sprint 2) |
| HTTP — build production | `npm run test:e2e:all` | ✅ 31 / 31 |
| HTTP — build sans configuration | idem | ✅ 2 / 2 |
| HTTP — build démo | idem | ✅ 32 / 32 |
| Non-régression Sprint 1 | toutes les suites ci-dessus | ✅ |

**Contrôle des tests RLS** : RLS désactivée sur `customers` et règle de modification des prestations ouverte → 5 tests échouent. Les tests détectent donc la faille. Pour les prestations, une seconde barrière (règle de lecture) bloquait encore la modification.

### Couverture

- **Prestations** : création et modification (validation du formulaire), duplication atomique avec tarifs et coûts, archivage et réutilisation d'un nom archivé, unicité des noms actifs, tarifs domicile/institut, promo, supplément, HT/TTC, marge indicative (positive, négative, prix nul), validation des acomptes (négatif, > 100 %, fixe > prix le plus bas), instantané pour un futur rendez-vous.
- **Clientes** : création, modification, recherche (nom sans accents, email, téléphone en tout format), adresses multiples avec une seule principale, coordonnées GPS refusées sans géocodage, consentements, normalisation email/téléphone identique entre application et base, doublons (email, téléphone, nom + date de naissance ; un homonyme n'est pas un doublon).
- **Import CSV** : séparateurs `,` `;` tabulation, guillemets, retours à la ligne, BOM, correspondance automatique des colonnes, dates françaises et ISO, erreurs par ligne, doublons avec l'existant et dans le fichier, idempotence (clé d'import unique en base).
- **Sécurité (2 entreprises, propriétaire + staff, visiteur)** : lecture, modification, archivage, suppression et duplication interdits chez l'autre entreprise ; rattachement croisé impossible (clés étrangères composites) pour prestation→catégorie, adresse, consentement, tarif et coût ; `business_id` non modifiable ; `created_by` non falsifiable ; staff : clientes oui, catalogue non ; photos dans le dossier de sa seule entreprise.
- **Démo** : les 6 catégories, 20 prestations, 25 clientes et 35 adresses sont réellement insérées dans PostgreSQL (contraintes + RLS) ; une adresse principale par cliente ; emails `@exemple.demo` ; aucune coordonnée GPS.
- **HTTP** : 6 nouvelles pages privées redirigent vers la connexion ; l'aperçu local répond 404 en production.
- **Visuel** (captures ordinateur 1440 px et mobile 390 px, via l'aperçu local avec données démo) : liste des prestations (tableau / cartes), formulaire avec calcul de marge en direct, catégories, liste et fiche clientes, adresses, import. Interactions vérifiées : filtre « à domicile » (12 prestations), tri, fenêtre de confirmation d'archivage, recherche cliente par téléphone et par nom sans accent, chargement d'un CSV et correspondance des colonnes.

### Corrections faites pendant le sprint

| Problème | Correction |
|---|---|
| Une contrainte d'unicité révélait l'existence d'un tarif chez une autre entreprise avant la clé étrangère | Unicité incluant `business_id` |
| Numéros `0033…` normalisés différemment en base et dans l'application | Même règle des deux côtés, testée |
| Boutons d'action sur deux lignes dans le tableau | Icônes avec info-bulle et libellé accessible |
| Filtres occupant tout l'écran mobile | Repliés derrière « Filtres et tri » |
| Adresses à l'étroit dans la fiche cliente | Cartes empilées |

### Ce qui n'a PAS pu être testé ici

| Point | Raison | Procédure |
|---|---|---|
| Requêtes de l'application envoyées à l'API Supabase réelle (PostgREST) et envoi de photos (Storage) | Pas d'accès à votre projet ; le téléchargement local des serveurs Supabase a été refusé par l'environnement | `docs/SETUP.md` §4 « Sprint 2 » |
| Parcours complet connecté dans le navigateur | Dépend du point précédent | idem |
| Réinitialisation démo avec les nouvelles données | Projet démo non créé | `docs/SETUP.md` §3 |

Les mêmes règles sont néanmoins vérifiées en base : chaque opération de l'application a son équivalent SQL testé avec les droits réels.

---

## Sprint 1 — Fondations

Date : 19 novembre 2026 · Branche : `sprint-1-5-fiabilisation`

Seuls les tests réellement exécutés sont indiqués comme réussis.

## 1. Synthèse des exécutions

| Suite | Commande | Environnement | Résultat |
|---|---|---|---|
| Typage TypeScript strict | `npm run typecheck` | local | ✅ 0 erreur |
| Lint (ESLint Next.js) | `npm run lint` | local | ✅ 0 erreur, 0 avertissement |
| Tests unitaires | `npm test` | Node 22 | ✅ 46 / 46 |
| Tests base de données + RLS | `npm run test:db` | PostgreSQL 16 local + reproduction Supabase | ✅ 34 / 34 |
| Tests HTTP — build production | `npm run test:e2e:all` | `next build` + `next start` | ✅ 24 / 24 |
| Tests HTTP — build sans config Supabase | idem | idem | ✅ 2 / 2 |
| Tests HTTP — build démo | idem | idem | ✅ 26 / 26 |
| Build de production | `npm run build` | avec et sans variables Supabase | ✅ |

**Contrôle des tests RLS** : en désactivant volontairement la RLS sur `businesses` et en ouvrant l'insertion des adresses, 6 tests échouent. Les tests détectent donc bien une faille.

## 2. Ce que couvrent les tests

**Isolation multi-entreprises (2 comptes, 2 entreprises, + 1 staff + 1 compte sans entreprise)** — A ne peut, sur l'entreprise B : ni lire l'entreprise, ses paramètres, membres, adresses, abonnement ; ni la modifier ; ni ajouter/modifier/supprimer une adresse ; ni s'ajouter comme membre ; ni déposer un fichier dans son dossier de logos. A ne peut pas non plus s'attribuer un abonnement, se déclarer administrateur, ni modifier `created_by`. Un visiteur non connecté n'a accès à aucune table. Le staff lit mais ne modifie pas. Aucune clé service_role n'est utilisée : rôle `authenticated` + JWT simulé.

**Contraintes** — devise EUR, fuseau horaire valide, étape d'onboarding 1–5, une adresse par type, suppression en cascade.

**Onboarding (niveau base)** — les 5 étapes rejouées avec les mêmes requêtes que l'application, puis relecture complète comme après reconnexion.

**Unitaires** — validation inscription / mot de passe / onboarding / logo, reprise d'étape, anti-redirection ouverte, protection des routes, configuration Supabase, garde-fous démo, cohérence des fixtures, non-renvoi des mots de passe dans les formulaires.

**HTTP** — pages publiques 200 ; 11 pages privées → `/connexion?next=…` ; faux cookie refusé ; lien email invalide géré ; `next=//evil.com` neutralisé ; 404 ; en-têtes de sécurité ; aucune clé secrète dans le JavaScript envoyé au navigateur ; route démo inexistante en production ; en démo : bandeau, bouton démo, réinitialisation refusée sans secret et refusée sur un projet qui n'est pas la démo.

**Visuel** — captures ordinateur et mobile : accueil, connexion, inscription (erreurs serveur affichées), connexion démo, tableau de bord.

## 3. Ce qui n'a PAS pu être testé ici

Ces points nécessitent les vrais projets Supabase et Vercel (non accessibles depuis l'environnement de développement) :

| Point | Pourquoi | Procédure |
|---|---|---|
| Envoi et clic des emails (confirmation, mot de passe) | service email Supabase | `docs/SETUP.md` §4 |
| Connexion réelle et persistance de session | serveur Supabase Auth | idem |
| Onboarding complet dans le navigateur, envoi réel du logo | Supabase Auth + Storage | idem |
| Affichage du tableau de bord connecté | dépend des précédents | idem |
| Réinitialisation démo réussie | nécessite le projet `moka-demo` | `docs/SETUP.md` §3 |
| Exécution des migrations sur Supabase hébergé | testé sur PostgreSQL 16 + reproduction ; Supabase utilise PostgreSQL 15/17 avec les mêmes fonctionnalités | coller le SQL dans le SQL Editor |

## 4. Problèmes trouvés et corrigés pendant cet audit

| Priorité | Problème | Correction |
|---|---|---|
| Bloquant | Authentification, base, onboarding, RLS et démo absents (seule l'étape 1 existait) | Développés |
| Bloquant | Sans variables Supabase, le build échouait (pages privées pré-rendues) | Lecture des cookies avant la configuration ; absence de config = non connectée |
| Important | Les champs saisis étaient effacés après une erreur de formulaire (React 19) | Valeurs renvoyées par le serveur (jamais les mots de passe) |
| Important | Une mise à jour bloquée par la RLS ne renvoie pas d'erreur (0 ligne) | Détection explicite du « 0 ligne » → refus |
| Important | Script de typage en échec sur un dépôt neuf (types de routes non générés) | `next typegen` avant `tsc` |
| Amélioration | Script de tests HTTP : serveur précédent resté actif sur le port | Arrêt complet entre deux configurations |
