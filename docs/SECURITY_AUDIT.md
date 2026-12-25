# Audit de sécurité et RGPD — Sprint 7 (25 décembre 2026)

Audit technique réalisé sur le code et sur une base PostgreSQL locale reproduisant Supabase. **Ce n'est ni un test d'intrusion ni un avis juridique.** Les points « à valider » demandent un professionnel.

## 1. Contrôles exécutés (résultats réels)

| Contrôle | Méthode | Résultat |
|---|---|---|
| RLS activé sur toutes les tables | requête `pg_tables` (rowsecurity) | **47 / 47** tables protégées |
| Accès anonyme | requête des droits du rôle `anon` | **aucun droit sur les tables** ; 17 fonctions `public_*` / `server_*` seulement |
| Fonctions `security definer` | requête `pg_proc` | toutes ont un `search_path` fixé |
| Clé `service_role` | recherche dans le code | utilisée **uniquement** par la remise à zéro de la démo (refusée hors projet démo, testé) ; jamais dans le navigateur |
| Variables publiques | recherche `NEXT_PUBLIC_*` | URL Supabase, clé publique, environnement, URL du site : rien de secret |
| Opérations serveur sans compte (paiement, trajets, tâches) | tests base | signature HMAC obligatoire, refusée si absente, fausse ou de plus de 5 min |
| Isolation entre entreprises | tests base (Sprints 1–7) | une pro ne lit ni ne modifie jamais les données d'une autre (y compris RGPD, abonnements, réglages) |
| Administration | tests base | non-admin refusé sur chaque fonction `admin_*` ; aucune fonction admin ne renvoie de fiche cliente ; chaque action journalisée ; journal non modifiable même par le superutilisateur |
| Webhooks Stripe | tests unitaires + HTTP | signature obligatoire ; secrets distincts (acomptes / abonnements) ; doublons ignorés |
| Tâches planifiées | tests unitaires + HTTP | secret ≥ 16 caractères, comparaison à temps constant, 401 sinon |
| Formulaire de contact | tests | piège à robots, consentement, limites 5/jour/email et 60/heure au total |
| En-têtes | test HTTP | CSP, HSTS, `frame-ancestors 'none'`, `nosniff`, pas de `X-Powered-By` |
| Dépendances | `npm audit` | 0 vulnérabilité connue (25/12/2026) |
| Paiements | revue + tests | aucun numéro de carte stocké ; confirmation uniquement par webhook signé ; registre immuable ; clé live refusée hors production |
| Lien de gestion d'un rendez-vous | tests | jeton aléatoire, seul son empreinte est stockée ; copie chiffrée AES-GCM pour l'email après paiement |

## 2. Risques restants

| Risque | Gravité | Mesure / recommandation |
|---|---|---|
| Pas de sauvegarde automatique (plan Supabase gratuit) | **Élevée** | passer Supabase Pro avant la bêta |
| Emails d'authentification Supabase limités (SMTP par défaut) | **Élevée** (bloque les inscriptions) | SMTP Resend (`DEPLOYMENT_GUIDE` §5) |
| Limiteur de débit des pages publiques en mémoire (par instance Vercel) | Moyenne | les limites en base (réservations par contact, contact) restent actives ; limiteur partagé à prévoir |
| CSP avec `script-src 'unsafe-inline'` | Faible à moyenne | nécessaire au rendu Next.js sans nonce ; passer à un nonce par requête plus tard |
| Code source public (dépôt GitHub public) | Faible | aucun secret dans le dépôt (vérifié) ; la sécurité repose sur RLS et les secrets serveur. Rendre le dépôt privé est possible (voir coût GitHub Actions) |
| Double authentification non proposée | Moyenne | activer le MFA Supabase pour les comptes admin (*Authentication → MFA*) |
| Les prévisualisations Vercel utilisent la base de production | Moyenne | ne pas faire de tests destructifs sur une prévisualisation ; base de préproduction à créer plus tard |
| Aucun test sur la vraie Supabase / Stripe / Resend depuis cet environnement | **Élevée** tant que non fait | recettes de `docs/SETUP.md` §4 |

## 3. RGPD — mécanismes en place

- **Rôles** : Moka responsable pour les comptes des pros ; sous-traitant pour les données des clientes (à formaliser dans un accord de sous-traitance, art. 28 — **à rédiger avec un juriste**).
- **Information** : politique de confidentialité, mention courte sur le formulaire de réservation, liste des sous-traitants.
- **Droits** : export JSON d'une cliente, anonymisation (montants conservés), export complet du compte, demande de suppression traitée sous 30 jours.
- **Minimisation / conservation** : purge quotidienne (13 mois pour l'historique d'emails, les événements de paiement et les adresses géocodées ; 30 jours pour les estimations de trajet ; 12 mois pour les messages de contact traités ; 6 mois pour les incidents résolus).
- **Traçabilité** : `audit_log` immuable (exports, anonymisations, actions admin).
- **Cookies** : session uniquement, pas de mesure d'audience ni publicité.

## 4. À faire valider (hors technique)

Mentions légales (SIRET, adresse), CGU (résiliation, responsabilité, médiation), politique de confidentialité (bases légales, transferts hors UE), accord de sous-traitance avec les pros, durée de conservation comptable, textes « arrhes / acompte », région d'hébergement Supabase à confirmer, clauses de transfert de Vercel, Supabase, Stripe et Resend.

**La conformité juridique complète n'est pas affirmée.**
