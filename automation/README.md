# Automatisation du référentiel Core RH

## Flux prévu

`CSV maître Drive → Apps Script (toutes les 15 min) → CSV de la branche CORE-RH-FUSION → validation GitHub Actions → upsert dans Supabase Synapse360-dev`

La branche commune reste la seule branche synchronisée. Les identifiants sont conservés ; le script rejette les colonnes inattendues, les champs essentiels vides, les doublons d’identifiants/e-mails/noms, les sexes manquants et les managers non référencés. Les champs conditionnels (fin de contrat, sortie, etc.) restent autorisés vides.

Les données du projet sont fictives : voir [DONNEES_FICTIVES.md](../DONNEES_FICTIVES.md). Les permissions d’application continuent à suivre la matrice de l’équipe et les contrôles côté serveur ; la synchronisation ne crée ni ne modifie les rôles.

## Mise en service (une seule fois)

### 1. Configurer les secrets GitHub

Dans le dépôt GitHub, ouvrir **Settings → Secrets and variables → Actions → New repository secret** et ajouter :

- `SUPABASE_URL` : URL du projet `Synapse360-dev` ;
- `SUPABASE_SECRET_KEY` : clé secrète serveur Supabase, jamais la clé publique.

Le workflow n’effectue pas d’écriture si ces secrets sont absents. Il lance quand même la validation à blanc du CSV et affiche une notice.

### 2. Installer le pont Drive → GitHub

1. Ouvrir [Google Apps Script](https://script.google.com) et créer un projet.
2. Depuis ce dépôt, ouvrir [drive-roster-to-github.gs](drive-roster-to-github.gs), copier son contenu dans `Code.gs`, puis enregistrer.
3. Créer un jeton GitHub pour le dépôt privé `jler1546/sirh-vibe-coding-m2`, en limitant l’accès à ce seul dépôt et en donnant uniquement **Contents: Read and write** (Metadata reste en lecture seule). Si `jler1546` n’apparaît pas comme propriétaire ou si GitHub ne propose pas de sélection limitée au dépôt, ne pas choisir **All repositories** : demander au propriétaire du dépôt de créer le jeton depuis le bon compte ou d’autoriser cet accès.
4. Dans **Paramètres du projet → Propriétés du script**, ajouter la propriété `GITHUB_TOKEN` avec ce jeton. Ne pas le coller dans le code ni dans un document.
5. Dans l’éditeur, sélectionner `setupDriveRosterAutomation` puis cliquer **Exécuter** une seule fois. Autoriser les accès Google demandés : cette fonction synchronise le CSV immédiatement, puis installe le contrôle toutes les 15 minutes. Le push du CSV déclenche ensuite automatiquement GitHub Actions pour l’import Supabase.

Apps Script compare l’empreinte du CSV au dernier fichier envoyé : aucun commit n’est créé si le maître Drive n’a pas changé. Le CSV n’est pas recopié dans les journaux d’exécution.

## Fonctionnement ensuite

Après une modification du fichier maître `02_Donnees/Synapse360_250/01_collaborateurs_ENRICHI_250.csv`, Apps Script contrôle les 250 lignes et les 55 colonnes. Si les contrôles passent, il met à jour le CSV de la branche commune. GitHub Actions relance alors le validateur et applique un upsert idempotent dans `Synapse360-dev`. En cas d’écart de structure ou de données, le push et l’import sont bloqués et l’exécution signale l’erreur.

La démo Bolt utilise encore son stockage JSON local. Sur son prochain démarrage, le serveur compare l’empreinte du CSV à celle du dernier chargement et recharge le roster si le fichier a changé. Pour déclencher immédiatement ce rafraîchissement dans le terminal Bolt de la branche commune : `npm run demo:adp:refresh`. Les autres fichiers de recette ne sont pas supprimés.

## Limite actuelle à traiter

Le pipeline automatise la circulation et l’import des données, mais le code des écrans n’interroge pas encore Supabase comme base d’exécution : il lit le roster JSON local. Cette dernière étape doit remplacer ce stockage par un accès serveur à Supabase, en réutilisant les trois rôles existants et la matrice des droits. Tant qu’elle n’est pas faite, les données peuvent arriver dans Supabase sans être visibles immédiatement dans une session Bolt déjà lancée.
