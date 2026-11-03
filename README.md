# Synapse 360 — SIRH du projet Master 2

Synapse 360 est un SIRH développé en groupe pour une entreprise fictive de services de **150 collaborateurs**. Le périmètre retenu comprend le **socle GTA obligatoire**, le **module C — Entretiens et performance** et le **module D — Administration du personnel (ADP)**.

La direction graphique commune est **Bleu brume & sable** : couleurs douces, présentation épurée et cartes arrondies.

**État de la base au 3 novembre 2026 :** le prototype utilise 18 collaborateurs fictifs, une connexion de démonstration et un stockage local en fichiers. Les fonctions présentes doivent être testées et complétées. Une authentification réelle avec contrôle des droits et une base de données persistante restent à mettre en place pour satisfaire le cahier des charges.

## Liens de travail

| Ressource | Accès |
| --- | --- |
| Dépôt commun | [jler1546/sirh-vibe-coding-m2](https://github.com/jler1546/sirh-vibe-coding-m2) |
| Tableau GitHub Project | [Suivi des tâches](https://github.com/users/jler1546/projects/2) |
| Issues et pull requests | [Tâches](https://github.com/jler1546/sirh-vibe-coding-m2/issues) · [Demandes d’intégration](https://github.com/jler1546/sirh-vibe-coding-m2/pulls) |
| Drive partagé | [Dossier du projet](https://drive.google.com/drive/folders/1C5OgTp1nDCL2izclTDKAhx6XEIBb0kuR) |
| Cahier des charges | [CDC partagé dans 01_Cadrage](https://docs.google.com/document/d/1u6X872jU9o3xmSp6Dwwor9ml9X_bWwK9/edit) |
| Fonctionnalités et critères de validation | [Google Sheet — Fonctionnalités](https://docs.google.com/spreadsheets/d/1MzQ1xEN1TS7PnP-GBWv4iKXVQoF26qCrD98eMMBv_W8/edit) |
| Matrice des droits | [Google Sheet — Droits](https://docs.google.com/spreadsheets/d/10IFhhAY52RbkrwM0I-62B6ofDuADJEnYdU7xicKSYD0/edit) |
| Cahier de recette | [Google Sheet — Tests et résultats](https://docs.google.com/spreadsheets/d/1rD4ay-qaOsptVowPCE8utDtfTC1yNbYcEOm_nFJNVE4/edit) |
| Journal IA | [04_Journal_IA](https://drive.google.com/drive/folders/1VGVc1ivERzbBHPsQx4sJpNSxzU6ms16J) · [Modèle vierge Excel](https://drive.google.com/file/d/1jT_cdh0OR25smGuBpIwJAXJ8W-qNydgR/view) |
| Journal effectivement rempli | Version de référence à désigner par l’équipe dans 04_Journal_IA |
| Projet Bolt | Nom : **sirh-vibe-coding-m2** ; lien de l’espace de référence à renseigner |
| Maquettes Figma et application déployée | Liens à renseigner après leur validation |

## Quel outil utiliser ?

| Outil | Usage |
| --- | --- |
| Google Sheets | Décrire les fonctionnalités, décider des droits et consigner les tests. |
| GitHub Issues et Project | Attribuer les tâches, suivre leur avancement et signaler les anomalies. |
| Dépôt GitHub | Conserver les fichiers de l’application, les commits et les pull requests. |
| Bolt | Développer et prévisualiser une évolution précise sur la branche prévue. |
| Drive | Ranger les données de préparation, décisions de réunion, journaux et livrables. |
| Figma | Préparer et partager les maquettes. |

**Un même identifiant, par exemple `GTA-01`, relie le besoin dans les Sheets, les droits, la tâche GitHub et les tests.** Les décisions métier sont conservées dans les Sheets. L’avancement du développement est suivi dans GitHub.

La matrice distingue **Exigence du CDC**, **Interprétation du CDC** et **Choix de l’équipe**. Les lignes « À définir » et les propositions restent à arbitrer avant leur développement.

## Lots et responsabilités

| Lot | Travaux à couvrir | Pilotage |
| --- | --- | --- |
| Core RH | Connexion, accueil, navigation, composants communs, droits, import, liste et fiche collaborateur | Hugo et Marie ; répartition interne à préciser |
| Données collaborateurs | Fichier complet, qualité des données, rattachements managers, profils, dictionnaire et CSV validé | Référent à désigner |
| GTA | Demandes d’absence, jours ouvrés, soldes, validations, historique, planning et tableau de bord manager | Membres à confirmer |
| Entretiens et performance | Campagnes, formulaires, compétences, objectifs, double validation, PDF, historique et 9-box | Membres à confirmer |
| ADP | GED, échéances, documents types, organigramme, analytics et visites médicales | Membres à confirmer |
| Travaux communs | Base de données, intégration, tests entre modules, déploiement, journal IA, rapports et soutenance | Responsabilités à répartir |

Le Core RH est notre lot d’organisation : il regroupe notamment des fonctions du socle obligatoire GTA. **Tous les modules utilisent le même référentiel collaborateur et la même fiche salarié.** Le Core RH fournit le cadre commun ; les modules y rattachent leurs fonctions métier.

Chaque tâche doit avoir un responsable principal, un relecteur, un résultat attendu, des critères de validation, une date cible et les dépendances utiles. Le référent d’intégration, à désigner, coordonne les fusions.

## Branches et projet Bolt

Le projet Bolt porte le même nom que le dépôt : **`sirh-vibe-coding-m2`**. Le nom sert au repérage ; **le dépôt connecté et la branche sélectionnée déterminent où le code est enregistré**.

Les branches ci-dessous existent déjà. Conserver leur orthographe lors de leur sélection dans Bolt.

| Branche | Usage |
| --- | --- |
| `main` | Version commune retenue après relecture et tests |
| `Connexion,-accueil-et-éléments-communs-(CORE-RH)` | Core RH |
| `Gestion-des-temps-(Socle-de-bse)` | GTA |
| `Entretiens-et-performance-(Socle-2)` | Entretiens et performance |
| `Administration-du-personnel-(ADP---Solcle-3)` | ADP |
| `Autres-(données-collaborateurs,-fiabilisation-etc)` | Données et fiabilisation |
| `Autres-(docs,-etc)` | Documentation et autres livrables |

Une branche contient une version complète du projet. Son nom indique le périmètre convenu ; il ne réserve pas automatiquement les fichiers ou les accès. Réutiliser les branches existantes. Ne pas créer une nouvelle branche pour la préparation du Core RH.

Dans un projet Bolt partagé, le propriétaire gère la liaison GitHub et la sélection de branche. Coordonner les changements de branche et les modifications du même espace. Pour développer simultanément sur des branches différentes, organiser des espaces de travail distincts reliés à ces branches ; ne pas changer le contexte d’un espace pendant qu’un autre groupe y travaille.

Seul le propriétaire du projet Bolt gère l’intégration GitHub. Les modifications réalisées par des collaborateurs sont synchronisées lorsqu’il revient dans le projet ; il doit vérifier leur enregistrement.

Les modifications des composants communs, de `navigation.js`, de `styles.css`, des droits, du serveur et du schéma des données doivent être coordonnées entre les groupes concernés. Les branches isolent le code, pas automatiquement une base de données ou un stockage partagé.

## Déroulement d’une tâche

1. Choisir la fonctionnalité dans le Sheet, préciser ses critères et arbitrer les droits nécessaires.
2. Créer ou actualiser l’Issue GitHub avec l’identifiant de fonctionnalité, les liens utiles, le responsable et le relecteur.
3. Coordonner la récupération des nouveautés de `main` dans la branche du groupe.
4. Vérifier dans Bolt le dépôt connecté, la branche et la synchronisation.
5. Développer une évolution ciblée et alimenter le journal de prompts au fil des échanges.
6. Exécuter les tests concernés, dont les accès interdits, et renseigner la recette : résultat obtenu, testeur, date et éventuelle anomalie GitHub.
7. Vérifier les commits et l’état **Synced to GitHub**, puis contrôler les changements dans GitHub.
8. Ouvrir une pull request vers `main`. Expliquer le besoin, les changements, comment tester, les résultats réellement observés et les limites.
9. Faire relire et tester par une autre personne. Le référent intègre après validation et résolution des conflits.
10. Les autres groupes récupèrent les nouveautés de `main`, puis retestent les parcours communs concernés.

Une carte organise le travail, un commit enregistre une modification et une pull request propose son intégration. Les statuts proposés pour le Project sont **À préciser → Prêt → En cours → À tester → Terminé**.

Avant une fusion, vérifier les critères attendus, les résultats du relecteur, la connexion, la navigation et les fonctions existantes concernées. **La synchronisation Bolt/GitHub ne fusionne pas automatiquement les branches.** Une fusion ne publie pas non plus automatiquement l’application.

### Sens des pull requests

| Opération | Base — destination | Compare — source |
| --- | --- | --- |
| Intégrer une évolution GTA dans la version commune | `main` | `Gestion-des-temps-(Socle-de-bse)` |
| Récupérer la version commune dans la branche GTA | `Gestion-des-temps-(Socle-de-bse)` | `main` |

## Travailler dans Bolt

Réutiliser le projet déjà connecté. S’il faut importer le dépôt, choisir GitHub depuis l’accueil Bolt, autoriser l’accès au dépôt et sélectionner `jler1546/sirh-vibe-coding-m2`. L’import démarre sur la branche par défaut : le propriétaire doit sélectionner la branche prévue via l’icône GitHub avant tout prompt.

Avant et après chaque séance, vérifier le dépôt, la branche, l’aperçu et l’état de synchronisation. Coordonner toute modification directe sur GitHub avec les personnes qui travaillent dans Bolt sur la même branche.

Les comptes ayant un budget limité, préparer les besoins et règles métier en amont, puis demander une évolution ciblée. Analyser une erreur avant de relancer des corrections.

[BOLT-PROMPT.md](BOLT-PROMPT.md) fournit un contexte de départ **pour le Core RH**. Remplacer le champ « Tâche de cette session » par un objectif et ses critères. Les autres groupes doivent adapter le contexte à leur branche et à leur module.

## Navigation et références visuelles

Le menu commun comprend **Accueil**, **Mon espace**, **Tableau de bord**, **Collaborateurs**, **Temps & activités**, **Entretiens & performance** et **Administration du personnel**. **Paramétrage** est séparé pour le profil RH_ADMIN de démonstration.

Le catalogue de référence est [navigation.js](navigation.js). Tableau de bord, Collaborateurs et ADP réutilisent `core-rh.html?view=...` avec les onglets adaptés. L’import CSV est accessible depuis Paramétrage.

La charte écrite [design/CHARTE-UI.md](design/CHARTE-UI.md) et [design/tokens.json](design/tokens.json) permettent de poursuivre le travail si l’illustration initiale `design/reference.png` ne peut pas être lue. Cette image ne remplace pas le menu actuel.

Les entrées GTA et Entretiens décrivent les fonctions à construire. Leur présence dans le menu ne signifie pas que les traitements sont terminés. Les filtres d’interface par rôle ne remplacent pas une authentification et un contrôle d’accès serveur.

## Données et stockage

Le jeu de travail actuel contient **18 collaborateurs fictifs**. Les 150 collaborateurs correspondent au scénario cible. Le référent données conserve l’original, la préparation et le CSV validé dans [02_Donnees](https://drive.google.com/drive/folders/1ePLG506xieA4giins2jIErA0UicMVqdy).

`data/collaborateurs.json` alimente l’accueil, le Core RH et les API. L’import fait correspondre notamment `id_collaborateur` à `id`, `profil_acces` à `role` et `niveau_classification` à `classification`. Coordonner toute modification des champs et identifiants.

Après une modification du référentiel, exécuter `npm run export:collaborateurs` pour régénérer le CSV des 19 colonnes d’import. Cet export ne contient pas toutes les informations du JSON, les documents ou les photos. Il n’est pas régénéré automatiquement à chaque import.

L’accueil calcule les collaborateurs chargés, l’effectif actif et les embauches du mois à ce jour. Un contrat est actif si l’embauche a eu lieu et si sa fin est absente ou non passée, jour de fin inclus. Les dates manquantes ou invalides sont signalées dans l’aperçu.

L’import et la GED écrivent actuellement des fichiers locaux. Documents et photos utilisent `data/ged/` et `data/photos/`. Ces dossiers et `data/imports/` sont ignorés par Git : prévoir la sauvegarde des fichiers utiles. Une modification faite par l’application ne devient pas automatiquement un commit.

Le nettoyage a conservé les dossiers et retiré l’ancienne source d’aperçu et un CSV d’essai. Les références documentaires dans le JSON ne prouvent pas la présence de PDF dans la GED. Les anciennes versions restent dans l’historique Git.

**Le CDC exige une base de données persistante, SQLite étant accepté en démonstration. Le stockage en fichiers actuel ne valide pas cette exigence.** Le choix de la base, sa mise en place et sa persistance après déploiement font partie des travaux communs. Utiliser des données fictives.

## Lancer et vérifier le projet

Prérequis : **Node.js 20 ou plus récent**. Le `package.json` ne déclare actuellement aucune dépendance à installer.

```sh
npm run dev
```

Ouvrir http://localhost:5173. Le port peut être changé avec `PORT`. `npm start` lance le même serveur. Utiliser ce serveur plutôt qu’un double-clic sur les HTML, car les pages chargent des JSON et appellent des API. Arrêter avec Ctrl+C.

```sh
npm test
npm run export:collaborateurs
```

La première commande vérifie les calculs de l’accueil et le réimport CSV, notamment les dates selon le fuseau horaire. La seconde actualise l’export CSV ; contrôler le résultat avant partage. Ces vérifications ne remplacent pas la recette des parcours, des droits et du rendu.

La connexion mène à l’accueil sans authentifier réellement un compte. L’authentification email/mot de passe et les restrictions serveur doivent être implémentées.

### Repères dans le code

| Fichiers | Usage |
| --- | --- |
| `index.html`, `accueil.html`, `app.js`, `home-data.js` | Connexion de démonstration et accueil |
| `core-rh.html`, `core-rh.js` | Fiche salarié et vues Core RH / ADP |
| `mon-espace.html`, `mon-espace.js` | Espace personnel de démonstration |
| `navigation.js`, `data/modules.csv` | Catalogue partagé et export des destinations |
| `modules.html`, `modules.js` | Entrées GTA et Entretiens, fonctions métier à construire |
| `styles.css`, `design/` | Styles, charte, tokens, palette, logo et référence initiale |
| `data/collaborateurs.json`, `data/collaborateurs.csv` | Référentiel et export des colonnes d’import |
| `import-api.mjs`, `scripts/export-collaborateurs.mjs` | Import CSV et régénération de l’export |
| `ged-api.mjs` | Gestion documentaire, photos et traitements associés |
| `server.mjs`, `package.json` | Serveur, API et commandes |
| `tests/cleanup.test.mjs` | Vérifications automatisées présentes |

## Journal de prompts

Le journal est un **livrable noté sur 4 points sur 20**. Le CDC impose **au moins 20 entrées réelles sur l’ensemble du projet**, tous groupes et outils IA confondus. Ce minimum n’est pas demandé par personne ou par module.

Le [modèle vierge Excel](https://drive.google.com/file/d/1jT_cdh0OR25smGuBpIwJAXJ8W-qNydgR/view) est rangé dans [04_Journal_IA](https://drive.google.com/drive/folders/1VGVc1ivERzbBHPsQx4sJpNSxzU6ms16J). **Un modèle vide n’est pas le journal réalisé.** Désigner le fichier de travail commun et ajouter son lien dans la table des ressources. Si les groupes tiennent des journaux séparés, désigner une personne pour leur consolidation.

Chaque entrée doit comprendre les huit champs du §11, page 17 :

| Champ | Contenu attendu |
| --- | --- |
| Date & Outil | Date réelle et outil IA utilisé, avec le modèle/version si connu. |
| Objectif | Ce que l’on voulait obtenir, en une phrase. |
| Prompt initial | Texte exact envoyé à l’IA, mot pour mot. |
| Résultat brut | Résumé ou extrait du code ou du texte effectivement produit. |
| Problèmes identifiés | Erreurs fonctionnelles, métier, ergonomiques ou limites observées. |
| Prompt affiné | Texte de la correction réellement envoyée, avec les précisions ajoutées. |
| Résultat final | Solution retenue, code conservé et modifications manuelles éventuelles. |
| Apprentissage | Ce que cette session a appris sur le prompting. |

Renseigner le journal **au fil des échanges**, y compris avec ChatGPT, Bolt ou d’autres outils déclarés. Ne pas inventer des dates, prompts, erreurs ou résultats pour compléter le minimum. Si aucun affinage n’a eu lieu ou si une session est restée inaboutie, le préciser honnêtement.

Pour retrouver les preuves, ajouter si utile l’auteur, le module, l’identifiant de fonctionnalité et le lien vers une conversation, une capture, un commit ou une pull request. Ces compléments ne remplacent pas les huit champs. Un compteur d’entrées ne prouve pas leur qualité ou leur authenticité.

## Livrables et prochaines décisions

Les livrables comprennent le **rapport de cadrage de 5 à 10 pages**, l’application déployée avec son README, le journal de prompts, le **rapport final de 15 à 25 pages** et la soutenance. Les dates doivent être confirmées avec l’enseignant, car le CDC contient des indications contradictoires.

Avant les développements parallèles, confirmer :

- Les membres de chaque lot, leur répartition interne et leurs premières tâches datées.
- Le référent données, les propriétaires des espaces Bolt, le référent d’intégration et les relecteurs.
- Le fichier collaborateurs de référence, les champs partagés et les règles d’import.
- Les droits restant à définir et le périmètre manager : le CDC mentionne à la fois `id_manager` et le service.
- Le choix de la base de données, le déploiement et les responsabilités sur les travaux communs.
- La version de référence du journal réellement alimenté.

Ne déclarer une fonction terminée qu’après vérification des critères et consignation des résultats. La présence d’une page, d’une route API ou d’un lien de menu ne suffit pas.

## Documentation officielle

- [GitHub flow : branches, commits, relecture et fusion](https://docs.github.com/en/get-started/using-github/github-flow)
- [GitHub Projects](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-projects)
- [Accès au Project](https://docs.github.com/en/issues/planning-and-tracking-with-projects/managing-your-project/managing-access-to-your-projects)
- [Bolt : GitHub, branches et synchronisation](https://support.bolt.new/integrations/git)
- [Bolt : collaboration](https://support.bolt.new/collaboration/collaborate)
