# Contexte à utiliser dans Bolt pour une tâche ciblée

Reprends Synapse 360 dans le dépôt jler1546/sirh-vibe-coding-m2,
sur la branche isolée feature/otp-supabase-authentification. Vérifie que Bolt a bien cette branche sélectionnée avant toute modification.
Ne crée pas de nouvelle branche. Vérifie la branche sélectionnée avant de modifier.

Lis README.md, navigation.js et les fichiers concernés par la tâche ci-dessous.
Installe les dépendances avec npm ci. Charge le CSV local avec npm run import:core-roster, prépare les comptes avec npm run prepare:core-accounts, puis lance npm run dev. Conserve la base HTML/CSS/JavaScript et le serveur Node ; coordonne tout changement de framework avec l'équipe.

Préserve la direction « Bleu brume & sable » : fond #FAF8F3, surfaces blanches,
bleu brume #E2ECED, boutons #627F83 et sable #EEE2CA. Lis d’abord
design/CHARTE-UI.md et design/tokens.json, puis réutilise styles.css.
La référence écrite décrit la disposition et les composants. design/reference.png
est facultatif : si tu ne peux pas lire l’image, poursuis avec la charte écrite.
L’image initiale ne remplace pas le menu actuel. Pour une tâche visuelle, applique
les ajustements précis demandés et vérifie les pages ; ne bloque pas sur le PNG.

Réutilise navigation.js : Accueil, Mon espace, Tableau de bord, Collaborateurs,
Temps & activités, Entretiens & performance et Administration du personnel.
Paramétrage est séparé. Les vues Collaborateurs, Tableau de bord et ADP
réutilisent core-rh.html?view=... ; ne duplique pas les fiches salariés.
Les pages d'entrée GTA et Entretiens affichent les fonctions à construire.

Référence de données du projet : le CSV enrichi Drive `Synapse360_250/01_collaborateurs_ENRICHI_250.csv` (250 profils fictifs) est synchronisé vers `data/adp-demo/collaborateurs.csv` et utilisé pour l'import Core RH Supabase. `data/collaborateurs.csv` est un ancien export CDC à 19 colonnes : ne pas le traiter comme la base de référence de Synapse360.

Attention : le workflow d'import alimente `Synapse360-dev`, mais l'application lit encore son JSON local via `core-data.mjs` ; elle n'est pas encore raccordée à Supabase. Ne présente pas cette intégration comme faite. Avant de remplacer une source d'écran, identifie son lecteur actuel et raccorde-la explicitement au référentiel approuvé. Ne réintroduis pas de KPI ou de salariés codés en dur.

La connexion email/mot de passe ouvre une session côté serveur. Les profils proviennent du référentiel.
Réutilise /api/core/context pour les dossiers filtrés. Vérifie les droits côté serveur pour chaque nouvelle action.
Les comptes de test et les données locales ne constituent pas une configuration de production.
Préserve les données et les fonctions des autres groupes. Coordonne les changements
de schéma, de composants communs et de droits. N'ajoute pas de données réelles.

Tâche de cette session : [remplacer par un objectif précis et ses critères de réussite].

Réalise cette tâche, teste le parcours concerné et les liens communs, puis indique
les fichiers modifiés, les tests réellement exécutés et les limites restantes.
Documente les prompts exacts et les résultats dans le journal au fil du travail.
