# Synapse 360 — SIRH du projet Master 2

Synapse 360 est le SIRH développé en groupe pour une entreprise fictive de services de 150 collaborateurs. Le projet couvre le socle obligatoire de gestion des temps et des absences (GTA), le module Entretiens et performance et le module Administration du personnel (ADP).

La direction graphique commune est **Bleu brume & sable** : couleurs douces, présentation épurée et cartes arrondies.

Ce dépôt est la base commune de l’équipe. Le code, les branches et les pull requests sont conservés ici ; le tableau Project organise les tâches ; Drive rassemble les documents et livrables ; Figma sert aux maquettes ; Bolt sert à développer et prévisualiser l’application.

## Liens de travail

| Ressource | Accès |
| --- | --- |
| Dépôt commun | [jler1546/sirh-vibe-coding-m2](https://github.com/jler1546/sirh-vibe-coding-m2) |
| Tableau Project | [Suivi du projet](https://github.com/users/jler1546/projects/2) |
| Tâches | [Issues du dépôt](https://github.com/jler1546/sirh-vibe-coding-m2/issues) |
| Propositions d’intégration | [Pull requests](https://github.com/jler1546/sirh-vibe-coding-m2/pulls) |
| Cahier des charges | `CDC_SIRH_M2(1).docx` — lien Drive à renseigner par l’équipe |
| Drive partagé | Lien à renseigner par l’équipe |
| Maquettes Figma | Lien à renseigner par l’équipe |
| Journal de prompts commun | Lien à renseigner par l’équipe |
| Espaces Bolt des groupes | Liens à renseigner par les pilotes |
| Application déployée | URL et état de validation à renseigner après publication |

## Périmètre et organisation des lots

| Lot | Fonctions ou travaux couverts | Équipe ou responsable |
| --- | --- | --- |
| Core RH | Connexion, accueil, navigation, composants communs, droits, modèle de données, import, annuaire et fiche salarié | Hugo et Marie ; répartition des tâches dans les Issues |
| Données collaborateurs | Adaptation du fichier à Synapse 360, qualité des données, rattachements managers, CSV de référence et fichiers de test | Référent données à désigner |
| GTA | Demandes d’absence, calcul des jours ouvrés, soldes CP/RTT, validations, historique et tableau de bord manager | Groupe GTA ; membres à renseigner |
| Entretiens et performance | Campagnes, formulaires, compétences, objectifs, double validation, PDF, historique et matrice 9-box | Groupe Entretiens ; membres à renseigner |
| ADP | GED, échéances contractuelles, documents types, organigramme, indicateurs d’effectifs et visites médicales | Groupe ADP ; membres à renseigner |
| Autres | Intégration, tests communs, déploiement, documentation, journal IA, rapports et soutenance | Responsables à répartir entre les groupes |

Le Core RH regroupe notamment des exigences obligatoires du socle GTA du cahier des charges. Tous les modules utilisent le même référentiel collaborateur et la même fiche salarié. Les périmètres, règles métier et critères de validation sont précisés dans les Issues.

Les rôles de l’application sont `RH_ADMIN`, `MANAGER` et `COLLABORATEUR`. Ils sont indépendants des permissions GitHub.

## Navigation de l’application

Le menu commun comporte sept rubriques : **Accueil**, **Mon espace**, **Tableau de bord**, **Collaborateurs**, **Temps & activités**, **Entretiens & performance** et **Administration du personnel**. Le lien **Paramétrage** est séparé en bas du menu pour le profil RH_ADMIN de démonstration.

Le catalogue de référence est `navigation.js`, utilisé par les menus et les accès rapides. Les liens Tableau de bord, Collaborateurs et ADP réutilisent les fonctions de `core-rh.html` via le paramètre `view` ; ils ouvrent les onglets adaptés sans dupliquer les dossiers salariés. L’import CSV est accessible depuis Paramétrage.

Les pages d’entrée GTA et Entretiens décrivent leurs rubriques et indiquent les fonctions à construire. Leur présence dans le menu ne signifie pas que les traitements métier sont terminés. Le serveur vérifie la session et filtre les dossiers accessibles. Le menu utilise le profil issu de cette session.

## Accès et responsabilités

Chaque membre utilise son propre compte GitHub et doit avoir accepté l’invitation au dépôt privé. L’accès au Project est distinct : les personnes chargées du suivi doivent également pouvoir y modifier les tâches.

Chaque groupe désigne un pilote et un relecteur. Un référent d’intégration, à désigner par l’équipe, coordonne les fusions. Ces responsabilités sont des règles de fonctionnement d’équipe ; leur présence dans ce README ne configure pas de protection technique des branches.

Pour chaque tâche prête à démarrer, renseigner un responsable principal, un relecteur, le lot, le statut, les critères de validation et les dépendances utiles.

## Branches de travail

Les noms ci-dessous correspondent aux branches présentes lors de cette mise à jour. Les conserver à l’identique lors de leur sélection dans Bolt.

| Branche | Usage |
| --- | --- |
| `main` | Version commune retenue après relecture et tests |
| `Connexion,-accueil-et-éléments-communs-(CORE-RH)` | Connexion, accueil et éléments communs |
| `Gestion-des-temps-(Socle-de-bse)` | GTA |
| `Entretiens-et-performance-(Socle-2)` | Entretiens et performance |
| `Administration-du-personnel-(ADP---Solcle-3)` | Administration du personnel |
| `Autres-(données-collaborateurs,-fiabilisation-etc)` | Données et fiabilisation |
| `Autres-(docs,-etc)` | Documentation et autres livrables |

Une branche contient une version complète du projet. Son nom indique le périmètre de travail convenu, mais ne réserve pas automatiquement les fichiers ou les accès au groupe correspondant.

Les lots du Project servent au classement des tâches : un lot ne nécessite pas forcément une branche distincte. Pour le Core RH, travailler directement sur `Connexion,-accueil-et-éléments-communs-(CORE-RH)` : ne pas créer de nouvelle branche pour cette préparation.

## Parcours de contribution

1. Prendre une tâche, vérifier ses règles et ses dépendances, puis actualiser son statut.
2. Récupérer les nouveautés utiles de `main` dans la branche de travail, après coordination avec les autres personnes qui l’utilisent.
3. Vérifier le dépôt et la branche sélectionnés dans Bolt avant de modifier le code.
4. Développer une évolution cohérente, tester et consigner les résultats observés.
5. Vérifier l’enregistrement des commits et la synchronisation avec GitHub.
6. Ouvrir une pull request vers `main` avec le besoin traité, les changements, la méthode de test, les résultats et les limites restantes.
7. Faire relire et tester par une autre personne ; corriger sur la même branche si nécessaire.
8. Le référent intègre la proposition après validation et résolution des éventuels conflits.
9. Les autres groupes récupèrent les nouveautés de `main`, puis retestent les parcours communs concernés.

### Sens des pull requests

| Opération | Base — destination | Compare — source |
| --- | --- | --- |
| Proposer une évolution GTA à la version commune | `main` | `Gestion-des-temps-(Socle-de-bse)` |
| Récupérer la version commune dans la branche GTA | `Gestion-des-temps-(Socle-de-bse)` | `main` |

Avant la fusion, vérifier les critères attendus, les résultats du relecteur, la connexion, la navigation et les fonctions existantes concernées. Les changements de menu, de charte, de composants partagés, de droits et de structure des données doivent être coordonnés entre groupes.

Une fusion dans `main` ne constitue pas à elle seule un déploiement. La synchronisation Bolt/GitHub ne fusionne pas automatiquement les branches.

### Suivi des tâches

Le tableau commun utilise les statuts **À préciser → Prêt → En cours → À tester → Terminé**.

Une carte décrit le travail ; un commit enregistre le code ; une pull request propose son intégration. Le passage d’une carte en Terminé ne prouve pas à lui seul qu’une fonctionnalité fonctionne.

## Travailler dans Bolt

Pour créer un espace à partir de ce dépôt :

1. Depuis l’accueil Bolt, choisir **GitHub**, puis connecter le compte concerné.
2. Autoriser l’accès à ce dépôt et sélectionner `jler1546/sirh-vibe-coding-m2`, ou importer l’URL https://github.com/jler1546/sirh-vibe-coding-m2.
3. Choisir **Choose this repository**, puis vérifier et sélectionner la branche du groupe via l’icône GitHub avant tout prompt de développement. L’import démarre sur la branche par défaut.
4. Vérifier l’aperçu et la commande de lancement `npm run dev`.
5. En fin de séance, vérifier le dépôt, la branche et l’état **Synced to GitHub**.

Pour un projet Bolt déjà connecté, vérifier sa configuration et réutiliser la connexion existante. Un projet déjà ouvert ne doit pas être remplacé par une copie indépendante sans coordination.

Le fonctionnement proposé est un espace Bolt par groupe, connecté au même dépôt sur sa branche. Le propriétaire de chaque espace gère la liaison GitHub. Dans un espace partagé, les modifications des collaborateurs sont synchronisées lorsque le propriétaire revient dans le projet ; il doit en vérifier l’enregistrement.

Compte tenu du budget de prompts limité, préparer les règles métier et les demandes en amont, construire par évolutions ciblées, puis analyser les erreurs avant de relancer des corrections. Le fichier [BOLT-PROMPT.md](BOLT-PROMPT.md) donne le contexte actuel du Core RH : remplacer le champ « Tâche de cette session » par un objectif précis et ses critères avant de l’envoyer.

## Lancer le projet localement

Prérequis : **Node.js 20 ou plus récent**, conformément à `package.json`.

Depuis le dossier du dépôt :

```sh
npm ci
npm run import:core-roster
npm run prepare:core-accounts
npm run dev
```

Avant ces commandes, télécharger l’onglet **collaborateurs** du Google Sheet de référence au format CSV et placer le fichier à la racine sous le nom `.collaborateurs-drive.csv`. L’import remplace le référentiel local par le contenu du CSV. Les matricules et profils restent ceux du Drive.

Ouvrir http://localhost:5173. Le port peut être changé via la variable d’environnement `PORT`. Le script `npm start` lance le même serveur.

Utiliser le serveur Node pour ouvrir l’application. Les nouveaux comptes utilisent bcryptjs pour générer les empreintes dans Bolt.

Exécuter `npm test` pour vérifier les calculs de l’accueil et le réimport CSV, notamment les dates selon le fuseau horaire. La validation des dates CSV utilise UTC pour éviter les rejets de dates valides sur un serveur en heure française.

La commande prépare un compte pour chaque collaborateur du référentiel. Le CSV d’import et le référentiel utilisent les mêmes adresses de test `matricule@synapse360.test` et les mêmes profils. La colonne `mot_de_passe` du CSV source fixe le mot de passe commun de démonstration. Il figure également dans `.core-credentials.csv`. Si la colonne est absente, la commande génère et affiche un mot de passe commun. Le serveur vérifie les empreintes stockées dans `.core-accounts.json`. Ces fichiers, le CSV source et le référentiel local sont ignorés par Git. Chaque environnement prépare ses propres identifiants de démonstration.

Après un changement de référentiel, relancer `npm run prepare:core-accounts`. La commande conserve le mot de passe commun quand les identifiants, e-mails et profils concordent. Si le CSV fixe le mot de passe, modifier la colonne sur toutes les lignes puis relancer la préparation pour le changer. Sans cette colonne, l’option `npm run prepare:core-accounts -- --rotate` génère un nouveau mot de passe.

### Aperçu sans identifiants

Sur la page de connexion, ouvrir **Démo** et choisir Collaborateur, Manager ou Administrateur RH. Le mode démo charge des dossiers fictifs séparés et propose **Changer de profil** dans le bandeau. La préparation des comptes du CSV sert à la connexion classique.

### Droits Core RH

| Profil | Dossiers accessibles | Actions |
| --- | --- | --- |
| COLLABORATEUR | Sa fiche depuis Mon espace | Consulter ses informations |
| MANAGER | Sa fiche et les dossiers dont `id_manager` correspond à son identifiant | Rechercher et filtrer dans ce périmètre |
| RH_ADMIN | Tous les dossiers | Rechercher, filtrer et importer depuis Paramétrage |

À confirmer en équipe selon la matrice : périmètre manager fondé sur le rattachement direct, import réservé aux RH. L’import RH permet les mises à jour selon ses validations existantes. L’annuaire professionnel global et l’édition directe des profils restent des décisions distinctes.

Le formulaire vérifie l’adresse et le mot de passe. Le serveur crée une session et relit le profil issu de `profil_acces` dans le référentiel importé. Chaque appel d’import ou de GED utilise l’identité de cette session. L’API Core RH transmet uniquement les fiches du périmètre autorisé. La connexion est valable jusqu’à la déconnexion, l’expiration ou le redémarrage du serveur. La base de données et la gestion des comptes de production restent à prévoir.

### Consulter en tant qu’un collaborateur

Avec un compte RH_ADMIN, utiliser **Consulter en tant que** sur l’accueil et choisir la personne. Le bandeau indique son nom, son profil et le mode lecture seule. **Revenir à mon compte RH** termine la simulation. Le changement s’applique à la session de ce navigateur et ses autres onglets Synapse 360.

Le serveur conserve l’identité du RH et applique les droits de la personne sélectionnée pendant la consultation. Les imports et opérations de modification sont bloqués pendant le proxy, y compris pour un profil RH simulé. Le terminal du serveur trace l’entrée et la sortie avec les identifiants du RH et de la personne simulée.

En recette, se connecter avec chaque compte, comparer les fiches reçues et tenter d’ouvrir Paramétrage et l’API d’import avec un compte non RH. Tester aussi une demande GED hors périmètre et une requête qui déclare un identifiant RH différent de celui de la session.

## Fichiers de référence

| Fichier | Rôle |
| --- | --- |
| `index.html`, `accueil.html`, `app.js` | Connexion et accueil de démonstration, navigation et aperçu |
| `core-rh.html`, `core-rh.js` | Interface Core RH et interactions du dossier salarié |
| `mon-espace.html`, `mon-espace.js` | Interface de l’espace personnel de démonstration |
| `navigation.js` | Catalogue et navigation partagés entre les pages |
| `modules.html`, `modules.js` | Pages d’entrée GTA et Entretiens, rubriques métier à construire |
| `styles.css` | Styles communs et adaptations d’affichage |
| `design/CHARTE-UI.md` | Référence écrite des couleurs, composants et dispositions, utilisable sans image dans Bolt |
| `design/reference.png` | Illustration initiale facultative ; utiliser la charte écrite si l’image ne peut pas être lue |
| `design/tokens.json`, `design/palette.csv`, `design/logo.svg` | Palette, valeurs de conception et symbole graphique |
| `home-data.js` | Chiffres et aperçu de l’accueil calculés depuis le référentiel collaborateurs |
| `data/.core-roster.json` | Référentiel local créé par l’import, partagé par le Core RH et les API |
| `data/collaborateurs.csv` | Export des 19 colonnes d’import, régénéré depuis le JSON |
| `scripts/export-collaborateurs.mjs` | Régénération du CSV avec `npm run export:collaborateurs` |
| `data/modules.csv` | Export des sept rubriques et de leurs destinations ; catalogue de référence dans `navigation.js` |
| `import-api.mjs` | Analyse et exécution d’import CSV, historique et fichiers associés |
| `ged-api.mjs` | Gestion documentaire, métadonnées, photos et traitements associés |
| `server.mjs`, `package.json` | Serveur Node, routes API et commandes de lancement |
| `BOLT-PROMPT.md` | Contexte actuel et emplacement pour une tâche Core RH ciblée |

Pour modifier la palette, coordonner les variables de `styles.css` et les valeurs de `design/tokens.json`. La police initiale proposée est Segoe UI avec repli system-ui, sans fichier de police externe.

## Données et stockage

Le référent données conserve l’original, la version de travail et un CSV de référence identifié. Il contrôle les colonnes du CDC, les valeurs, les identifiants et les rattachements managers, et prépare les cas de test.

Dans le code actuel, l’import et la GED écrivent des fichiers JSON et des fichiers locaux. Le stockage comprend notamment `data/.core-roster.json`, l’historique d’import et les métadonnées documentaires ; les documents et photos sont enregistrés sous `data/ged/` et `data/photos/`.

Le CSV Collaborateurs du Drive contient **100 collaborateurs fictifs**. L’import les charge dans le référentiel local. Les 150 collaborateurs décrivent le scénario cible, pas le nombre actuellement chargé. L’accueil utilise le même JSON : nombre de collaborateurs chargés, effectif actif et embauches du mois jusqu’au jour courant. Un contrat est actif si l’embauche a eu lieu et si sa fin est absente ou n’est pas encore passée ; le jour de fin est inclus. Les dates manquantes ou invalides sont signalées « À vérifier » dans l’aperçu.

Après une modification du référentiel, exécuter `npm run export:collaborateurs`, puis contrôler le CSV avant de le partager. Cet export couvre les 19 colonnes d’import ; il ne remplace pas une sauvegarde complète du JSON, des informations de visite médicale ou de la GED. Il n’est pas régénéré automatiquement lors d’un import.

La préparation Core RH retire l’ancienne source d’aperçu à chiffres fixes et le CSV d’essai E100/E101. Les anciennes traces de consultation GED et la collecte d’essai clôturée sont remises à zéro. Les 18 dossiers et leurs informations restent conservés ; les anciennes versions restent disponibles dans l’historique Git. Les listes GED, demandes et historiques démarrent vides. Les références documentaires présentes dans le JSON ne prouvent pas la présence de fichiers PDF dans la GED.

Les fichiers déposés pendant les essais (`data/imports/`, `data/ged/`, `data/photos/`) sont ignorés par Git. Sauvegarder les fichiers utiles séparément ; ignorer un dossier ne constitue pas une sauvegarde. Le menu et les accès rapides restent définis dans `navigation.js`.

Les branches Git isolent le code, pas automatiquement une base ou un stockage partagé. Les modifications faites par l’application ne deviennent pas automatiquement des commits. Coordonner les évolutions de schéma, les réimports et la restauration du jeu de démonstration.

Le projet utilise des données fictives. Le choix d’une base persistante et la conservation du stockage dans l’environnement déployé restent à valider pour répondre au CDC.

## État technique et recette

État documentaire établi le **3 novembre 2026**, pour la base de travail de la branche Core RH. Ce tableau distingue la présence de code de sa validation fonctionnelle.

| Élément | Constat et validation attendue |
| --- | --- |
| Connexion et accueil | Connexion email et mot de passe pour les comptes de test préparés |
| Core RH et espace personnel | Pages et scripts présents ; parcours à vérifier dans l’aperçu |
| Import CSV | Routes serveur et code d’analyse/exécution présents ; recette des contrôles, du réimport et des droits à réaliser |
| GED | Routes et fonctions documentaires présentes ; recette des fichiers, des droits et de la persistance à réaliser |
| Authentification et autorisations | Session serveur, périmètres Core RH et contrôle d’import ; recette par profil à documenter |
| Stockage | Fichiers JSON et fichiers locaux ; base et persistance en environnement publié à valider |
| GTA et Entretiens | Exigences du projet ; couverture fonctionnelle à suivre et démontrer dans les Issues et la recette |
| Déploiement | URL et validation en ligne à renseigner par l’équipe |

Ne déclarer une fonctionnalité terminée qu’après vérification des critères et consignation des résultats. Après une intégration importante, retester les parcours communs et les modules concernés.

## Journal IA et livrables

Chaque groupe documente ses échanges réels avec les outils IA au fil du travail. Le journal commun contient au moins **20 entrées**, avec les huit champs du CDC : date et outil, objectif, prompt initial exact, résultat brut, problèmes identifiés, prompt affiné, résultat final et apprentissage.

Les livrables comprennent le cadrage, l’application déployée et son README, le journal, le rapport final et la soutenance. Les dates doivent être confirmées avec l’enseignant : le cahier des charges comporte des indications contradictoires.

## Documentation officielle

- [GitHub flow : branches, commits, relecture et fusion](https://docs.github.com/en/get-started/using-github/github-flow)
- [GitHub Projects : organisation du travail](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-projects)
- [Accès au Project](https://docs.github.com/en/issues/planning-and-tracking-with-projects/managing-your-project/managing-access-to-your-projects)
- [Bolt : import, branches et synchronisation GitHub](https://support.bolt.new/integrations/git)
