# Guide d'utilisation — professionnelles

Version courte en ligne : https://moka-agenda.vercel.app/guide. Ce document détaille chaque écran.

## Démarrer
1. **Créer son espace** : *Créer mon espace* → email + mot de passe → lien reçu par email → 5 étapes (activité, façon de travailler, zones/adresse, horaires, premières prestations). On peut fermer et reprendre plus tard : l'étape en cours est gardée.
2. **Prestations** : durée, prix, lieu (domicile / institut / les deux), temps de préparation et de rangement, coût des produits (pour la marge), arrhes éventuelles.
3. **Agenda → Disponibilités** : horaires par jour et par lieu, pauses, congés, fermetures.
4. **Paramètres → Déplacements / Zones** (à domicile) : point de départ, véhicule, coût au km, zones (rayon routier, codes postaux), frais de déplacement.

## Au quotidien
- **Agenda** : vue jour, semaine (liste sur téléphone), mois. *Nouveau rendez-vous* propose les créneaux possibles. Deux rendez-vous ne peuvent jamais se chevaucher. Glisser-déposer pour déplacer (vérifié par le serveur).
- **Mes tournées** : la journée à domicile sur une carte, km et temps de route ; « Optimiser » propose un ordre, rien n'est changé sans votre accord.
- **Clientes** : fiche avec historique, adresses, préférences, consentements ; import CSV.
- **Finances** : chiffre d'affaires réalisé et prévu, encaissements, charges, marge, rentabilité par prestation, objectifs, exports CSV.

## Réservation en ligne
*Paramètres → Réservation en ligne* : activer, choisir l'adresse de la page, délai minimum, règles d'annulation et de déplacement. Partager le lien (*Voir ma page*). Les clientes reçoivent un email de confirmation avec un lien pour gérer leur rendez-vous.

**Arrhes** : *Paramètres → Paiement en ligne → Connecter mon compte Stripe* (l'argent arrive directement sur votre compte Stripe ; frais Stripe à votre charge, aucune commission Moka). Puis activer les arrhes sur une prestation.

## Emails automatiques (*Paramètres → Notifications*)
| Email | Destinataire | Réglable |
|---|---|---|
| Confirmation, modification, annulation | cliente | non (indispensable) |
| Rappel la veille (24 h avant) | cliente | oui (activé par défaut) |
| Rappel 2 h avant | cliente | oui (désactivé par défaut) |
| Remboursement effectué | cliente | non |
| Nouvelle réservation, annulation, modification en ligne | vous | oui |
| Paiement reçu / refusé | vous | oui |
| Récapitulatif des rendez-vous du lendemain | vous | oui, avec l'heure d'envoi |

L'historique des 30 derniers emails est affiché sur la même page (programmé, envoyé, non envoyé, échec). Pas de SMS pour le moment.

## Vos données et celles de vos clientes
Vous êtes responsable des données de vos clientes ; Moka les héberge pour vous.
- **Une cliente demande ses données** : fiche cliente → onglet *Finances* → *Données personnelles (RGPD)* → *Exporter ses données*.
- **Une cliente demande l'effacement** : même endroit → cocher la confirmation → *Supprimer ses données personnelles* (impossible si elle a un rendez-vous à venir : annulez-le d'abord). Nom et coordonnées disparaissent, vos montants comptables restent justes. Irréversible.
- **Sauvegarder tout votre compte** : *Paramètres → Compte et données → Télécharger l'export complet* (fichier JSON).
- **Fermer votre compte** : même page → cocher la case → *Envoyer la demande* ; l'équipe Moka vous répond et supprime sous 30 jours.

## Abonnement (*Paramètres → Abonnement*)
Pendant la bêta : offre « Bêta gratuite », rien à payer. Quand des offres payantes existeront, vous choisirez vous-même ; rien n'est prélevé sans votre accord.

## Besoin d'aide
Page *Contact* (sujet « Aide sur mon compte »).
