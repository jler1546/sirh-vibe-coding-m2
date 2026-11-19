# Project memory

## Product intent & audience

- Application de gestion des collaborateurs / employés (anciens et actuels).
- Données alimentées depuis un fichier CSV au démarrage.
- Règles métier de validation appliquées dès le chargement initial des données.

## Brand personality & voice

- Communication technique directe, factuelle, en français.
- Signalement explicite des erreurs avant toute proposition de correction.

## Visual design & UX direction

- Serveur de développement Vite (port 5173 par défaut).
- Commande de démarrage : `npm run dev`.
- Aperçu attendu sur le port 5173 en mode bac à sable.

## Decisions, constraints & rationale

- Ne pas modifier les fichiers source sans autorisation explicite de l'utilisateur.
- Aucun commit, push, merge ou changement de branche.
- En cas d'échec de démarrage, transmettre l'erreur exacte avant de proposer une correction.
- Règle de validation : un ancien collaborateur ne peut pas avoir `compte_actif` à vrai/oui.
- L'erreur de démarrage actuelle provient de la ligne 35 du fichier CSV : un ancien collaborateur est incorrectement marqué avec `compte_actif` actif.

## Open questions & assumptions

- Nom/chemin exact du fichier CSV concerné non identifié dans l'échange.
- Correction proposée (passer `compte_actif` à `non` sur la ligne 35) en attente de validation utilisateur.
- Stack technique complète non confirmée au-delà de Vite/npm.
- Impact potentiel d'autres lignes du CSV sur la validation non vérifié.