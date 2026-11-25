# Automatisation du référentiel Core RH

## Flux prévu

`Google Sheet Fichier collaborateurs SYNAPSE → Apps Script → CSV GitHub → contrôle GitHub Actions → mise à jour de Supabase Synapse360-dev`

Le script de cette branche lit le Google Sheet **Fichier collaborateurs SYNAPSE**, onglet `Collaborateurs`, et alimente `data/adp-demo/referentiel-collaborateurs.csv` sur `feature/otp-supabase-authentification`. Pour un départ, renseigner le statut `SORTI` et la date de sortie dans la feuille en conservant le matricule.

L’export contient les données RH avec les rôles métier renseignés dans la feuille. La démo garde ses identifiants fictifs préexistants depuis son fichier de recette. Les nouveaux dossiers obtiennent un mot de passe local au démarrage du bac à sable. L’activation d’un compte Supabase Auth se fait depuis la page de connexion.

## Mettre à jour le script Apps Script

1. Ouvrir le projet Apps Script de synchronisation existant et remplacer `Code.gs` par [drive-roster-to-github.gs](drive-roster-to-github.gs). Sa version initiale lisait un CSV désormais placé dans `OLD`.
2. Ajouter `ROSTER_SPREADSHEET_ID` dans les propriétés du script, avec l’identifiant du Google Sheet maître. Conserver `GITHUB_TOKEN`. Le jeton a besoin d’un accès en écriture au contenu de ce dépôt.
3. Exécuter `syncDriveRosterToGitHub` et lire le statut. La première exécution peut demander l’accès à la feuille Google Sheets. La fonction `setupDriveRosterAutomation` installe le déclencheur de 15 minutes si le projet n'en a pas déjà un.
4. Après un changement de données dans la feuille, vérifier le passage de l’étape **Importer dans Synapse360-dev** dans GitHub Actions. Le workflow utilise les secrets serveur `SUPABASE_URL` et `SUPABASE_SECRET_KEY` déjà configurés.

## Contrôles

Le script contrôle la structure du CSV, l’unicité des matricules et des adresses e-mail, les rattachements et les dates de fin pour les CDD, les stages et les alternances. Les soldes CP et RTT peuvent rester vides dans ce référentiel. L’application les retrouve dans le module Temps. GitHub Actions valide ensuite le fichier avant l’import en base.

Si les données de la feuille correspondent déjà au CSV, aucun commit n’est créé. Le script envoie la version lue du CSV à GitHub pour que GitHub refuse une mise à jour concurrente de ce fichier. L’exécution suivante relit son contenu.

La branche OTP utilise Supabase pour la connexion et la vérification de l’identité. Les écrans lisent leur copie locale du référentiel, initialisée depuis le CSV GitHub. Après récupération du nouveau commit dans Bolt, le prochain démarrage recharge la copie si le CSV a changé. Dans le terminal de l’application, `npm run demo:adp:refresh` force ce rechargement.
