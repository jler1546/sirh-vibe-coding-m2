# Synapse 360 — SIRH du projet Master 2

> **Bac à sable collectif évolutif (branche dédiée)** : [sandbox/synapse360-demo-20261109](https://github.com/jler1546/sirh-vibe-coding-m2/tree/sandbox/synapse360-demo-20261109). Il démarre les **250 dossiers fictifs** dans un stockage propre à chaque révision du code, et permet de changer de rôle en démo sans réutiliser les comptes classiques. Les modifications issues des branches Core RH / GTA / Entretiens / ADP sont ajoutées **seulement après PR et validation**, sur la branche sandbox, jamais sur une branche collègue. [Règles de gouvernance et recette](sandbox/GOUVERNANCE_DEMO.md) · [Suivi #62](https://github.com/jler1546/sirh-vibe-coding-m2/issues/62).



Synapse 360 est un SIRH développé en groupe pour une entreprise fictive de services de **150 collaborateurs**. Le périmètre retenu comprend le **socle GTA obligatoire**, le **module C — Entretiens et performance** et le **module D — Administration du personnel (ADP)**.

La direction graphique commune est la charte **« Ardoise et argile » (nuancier Vivant)** : thèmes `clair-vif` et `sombre-vif`, police Instrument Sans. Référence : [design/CHARTE-UI.md](design/CHARTE-UI.md) et `tokens.css`.

## Application en ligne (soutenance du 2 décembre 2026)

**Adresse publique : https://synapse360.vercel.app** (l'ancienne adresse https://sirh-vibe-coding-m2.vercel.app mène au même site).

| Élément | État au 30 novembre 2026 |
| --- | --- |
| Hébergement | Vercel (branche `main`, publication automatique à chaque fusion, Node.js 22) |
| Base de données | Supabase (PostgreSQL + espaces de stockage privés) : fiches, absences, entretiens, documents, photos, décisions, journal |
| Données | 251 collaborateurs fictifs (Google Sheet « Fichier collaborateurs SYNAPSE »), 2 754 demandes d'absence, 1 085 entretiens, 814 comptes rendus d'entretiens signés dans la GED |
| Périmètre | Socle GTA obligatoire, module C (Entretiens & performance), module D (Administration du personnel) |
| Recette | 46 tests en 8 thèmes, tous réussis en recette automatique sur le site en ligne : [docs/RECETTE-ETAPE-12.md](docs/RECETTE-ETAPE-12.md) |

**Se connecter :** adresse e-mail professionnelle + mot de passe du Google Sheet « Fichier collaborateurs SYNAPSE » (onglet des comptes, accès réservé à l'équipe). Comptes conseillés pour une démonstration :

| Rôle | Personne | Identifiant |
| --- | --- | --- |
| RH_ADMIN | Clara MARTIN | 1001 |
| MANAGER | Karim BENYAHIA | 1046 |
| COLLABORATEUR | Anaïs GARNIER (équipe de Karim) | 1050 |

Le bouton « Démo » de la page de connexion reste en **lecture seule** en ligne : il afficherait les vraies données de la base.

**Exigences techniques du cahier des charges (§10), vérifiées sur le site en ligne :**

| Exigence | Où la voir |
| --- | --- |
| Authentification, 3 rôles, vues différenciées | Page de connexion ; menus et accès différents pour RH, manager et collaborateur |
| Import CSV, validation, erreurs lisibles | Administration → « Importer un fichier » : analyse avant import, erreurs colonne par colonne avec la correction attendue |
| Persistance | Toute saisie est enregistrée dans Supabase et reste après rechargement |
| Déploiement en ligne | https://synapse360.vercel.app |
| Export PDF | Compte rendu d'entretien signé, rapport du Tableau de bord, attestations et documents générés, « Mes données » |
| Interface responsive | Vérifiée sur 24 pages en 1280, 1024 et 768 px |
| Alertes visuelles (recommandé) | Bandeau d'alertes critiques sur l'Accueil et badge de la cloche dès la connexion |
| Graphiques (recommandé) | Tableau de bord : effectifs, pyramide des âges, turnover, absentéisme, rémunérations, égalité |

**Import en démonstration :** utiliser un fichier au format de la base en ligne (par exemple l'export Excel/CSV de l'application, quelques lignes « TEST »). Ne pas importer le fichier d'origine du cahier des charges sur la base en ligne : ses identifiants 1001 à 1100 désignent d'autres personnes que celles de la base, et ses codes de service (RH, IT, COMPTA…) ne sont pas ceux de l'entreprise fictive.

**Limites connues :** fichiers déposés limités à 3 Mo en ligne (limite d'envoi de Vercel) ; les codes envoyés par e-mail (mot de passe oublié, double authentification) ne peuvent pas arriver sur les adresses fictives `@synapse360.fr` / `@personnel.example` ; les envois faits depuis Bolt directement sur `main` ne sont publiés par Vercel qu'à la fusion suivante.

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
| Application déployée | [synapse360.vercel.app](https://synapse360.vercel.app) (Vercel + Supabase) |
| Cahier de recette de la mise en ligne | [docs/RECETTE-ETAPE-12.md](docs/RECETTE-ETAPE-12.md) (46 tests en 8 thèmes) |
| Maquettes Figma | Lien à renseigner |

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
| ADP | Dossier salarié et GED, échéances, génération de documents, organigramme, analytics et visites médicales | Membres à confirmer |
| Travaux communs | Base de données, intégration, tests entre modules, déploiement, journal IA, rapports et soutenance | Responsabilités à répartir |

Le Core RH est notre lot d’organisation : il regroupe notamment des fonctions du socle obligatoire GTA. **Tous les modules utilisent le même référentiel collaborateur et la même fiche salarié.** Le Core RH fournit le cadre commun ; les modules y rattachent leurs fonctions métier.

Chaque tâche doit avoir un responsable principal, un relecteur, un résultat attendu, des critères de validation, une date cible et les dépendances utiles. Le référent d’intégration, à désigner, coordonne les fusions.

## Branches et projet Bolt

Le projet Bolt porte le même nom que le dépôt : **`sirh-vibe-coding-m2`**. Le nom sert au repérage ; **le dépôt connecté et la branche sélectionnée déterminent où le code est enregistré**.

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

Le menu commun comprend **Accueil**, **Mon espace**, **Tableau de bord**, **Collaborateurs**, **Temps & activités**, **Entretiens & performance** et **Administration du personnel**. Le RH (RH_ADMIN) a en plus une dernière entrée **Administration** (`core-rh.html?view=parametrage`), absente en consultation « en tant que » et, en démonstration, réservée au bac à sable isolé.

Le catalogue de référence est [navigation.js](navigation.js). Tableau de bord, Collaborateurs et ADP réutilisent `core-rh.html?view=...` avec les onglets adaptés.

### Page Administration (RH uniquement)

Une seule page, qui regroupe l’ancienne page « Paramètres avancés » et l’ancien menu Administration.

**Nouveautés à tester** (bandeau en haut de la page, ouvert par défaut) : fonctions en avant-première, activées compte par compte, avec avis des testeurs (note et commentaire). Un badge « Nouveau » s’affiche sur l’entrée Administration du menu tant qu’une nouveauté n’a pas été vue. Première nouveauté : **Analyses Synapse** (bêta). Une fois activée, elle ajoute son widget en tête de page : une question en français, un agent qui croise les données du SIRH, des graphiques interactifs (ECharts, copie locale) et une lecture courte. Résultats toujours agrégés, groupes de moins de 5 personnes masqués, questions nominatives refusées. Sans clé `SYNAPSE_ANALYSES_API_KEY`, et toujours en démonstration, des réponses préparées sont utilisées. Détails : [docs/ANALYSES-SYNAPSE.md](docs/ANALYSES-SYNAPSE.md).

Six widgets permanents, dans cet ordre :

1. **Importer les données collaborateurs** (`#set-import`) : assistant d’import CSV (aperçu, import partiel, rapport, historique, alertes).
2. **Exporter les données collaborateurs** (`#set-export`) : toute l’entreprise, population actuels / anciens / tous, choix des colonnes, Excel ou CSV, nom de fichier daté. Chaque export (ici comme dans le Tableau de bord) est tracé au journal **avant** le téléchargement : origine, format, population, nombre de personnes et de colonnes, colonnes salariales ou personnelles incluses ; jamais les données exportées. Si la trace échoue, rien n’est téléchargé (sauf en démonstration classique, en lecture seule, sur données fictives).
3. **Valeurs des référentiels** (`#set-referentiels`) : structures juridiques, directions, services, établissements, équipes. Valeurs initialisées depuis les fiches, codes uniques (2 à 10 lettres ou chiffres pour les nouveaux codes), libellé modifiable (recopié dans les fiches rattachées), suppression refusée tant qu’une fiche, un service ou une équipe y est rattaché. Ces valeurs sont proposées dans la fiche (rattachements) et contrôlées à l’import dès que la liste est renseignée. Les natures de contrat restent figées.
4. **Rôles, droits et habilitations** (`#set-roles`) : la matrice de Marie (5 rôles, simulation, demandes, revue des accès), sans changement de logique.
5. **RGPD : effacer un profil** (`#set-rgpd`) : anonymisation ou suppression d’un doublon, avec e-mail d’information facultatif envoyé **avant** l’effacement (e-mail personnel, sinon professionnel ; message modifiable). En démonstration ou sans configuration Resend, l’envoi est simulé. Si l’envoi échoue, rien n’est effacé. Le journal note l’envoi et sa date, jamais l’adresse ni le message.
6. **Journal des modifications** (`#set-journal`) : qui a modifié quoi, quand et sur qui (filtres, détail avant → après, annulation d’une modification de fiche, export CSV, catalogue des droits). Il se met à jour sans recharger la page après une action sur les référentiels ou un effacement RGPD ; les liens « Voir dans le journal » des autres widgets l’ouvrent filtré sur le module concerné. Les actions du widget Rôles et droits ne sont pas tracées tant qu’il reste une simulation (rien n’est envoyé au serveur) ; leurs types sont déjà au catalogue, marqués « À venir ».

**Widgets réductibles :** chaque widget se plie ou se déplie en cliquant sur son en-tête (bouton accessible au clavier). Réduit, il ne garde que son titre et sa ligne d’explication. Les boutons « Tout réduire » et « Tout agrandir » sont au bout du sommaire. L’état de chaque widget est mémorisé sur le navigateur ; au premier affichage, tout est réduit. Le sommaire, les liens « Voir dans le journal » et les anciennes adresses déplient le widget visé. Rôles et droits et Journal ne se chargent qu’au premier dépliage ; une saisie en cours est conservée quand on réduit un widget.

**Transition du journal :** l’onglet « Journal » du Tableau de bord est conservé pour l’instant, avec un bandeau qui invite le RH à le retrouver dans Administration → Journal (bandeau masquable, choix mémorisé sur le navigateur). L’onglet sera retiré à l’étape suivante : les endroits à supprimer sont repérés par le commentaire « Transition : onglet à retirer à l’étape suivante ».

Les anciennes adresses (`/administration`, `/administration/import-export`, `/administration/roles-droits`, `/administration-roles.html`) redirigent vers le bon widget. La page et ses API (`/api/adp/settings/*`) sont refusées (403) au manager, au collaborateur et pendant un « en tant que ». L’ancienne page Import / export (création à 4 colonnes, annulation et rejeu, schéma) et ses routes `/api/administration/*` ont été retirées.

La charte écrite [design/CHARTE-UI.md](design/CHARTE-UI.md) et [design/tokens.json](design/tokens.json) permettent de poursuivre le travail si l’illustration initiale `design/reference.jpg` ne peut pas être lue. Cette image ne remplace pas le menu actuel.

Les entrées GTA et Entretiens décrivent les fonctions à construire. Leur présence dans le menu ne signifie pas que les traitements sont terminés. Les filtres d’interface par rôle ne remplacent pas une authentification et un contrôle d’accès serveur.

## Données et stockage

Le jeu de travail contient **251 collaborateurs fictifs** (Google Sheet « Fichier collaborateurs SYNAPSE »). Le référent données conserve l’original, la préparation et le CSV validé dans [02_Donnees](https://drive.google.com/drive/folders/1ePLG506xieA4giins2jIErA0UicMVqdy).

`data/collaborateurs.json` alimente l’accueil, le Core RH et les API. L’import fait correspondre notamment `id_collaborateur` à `id`, `profil_acces` à `role` et `niveau_classification` à `classification`. Coordonner toute modification des champs et identifiants.

Après une modification du référentiel, exécuter `npm run export:collaborateurs` pour régénérer le CSV des 19 colonnes d’import. Cet export ne contient pas toutes les informations du JSON, les documents ou les photos. Il n’est pas régénéré automatiquement à chaque import.

L’accueil calcule les collaborateurs chargés, l’effectif actif et les embauches du mois à ce jour. Un contrat est actif si l’embauche a eu lieu et si sa fin est absente ou non passée, jour de fin inclus. Les dates manquantes ou invalides sont signalées dans l’aperçu.

**Assistant d’import des collaborateurs (Import des collaborateurs, RH uniquement).**

- **Import partiel** : à l’étape 2 (aperçu), le bouton « Étape suivante : bilan → » est actif dès qu’au moins une ligne est importable, même si d’autres lignes sont en erreur ; celles-ci sont ignorées et peuvent être corrigées puis réimportées (lien « Lignes rejetées »). Au bilan, la case de confirmation de l’import partiel et l’acceptation des vigilances restent obligatoires. Côté serveur, `executeImport` n’écrit que les lignes valides acceptées : une ligne en erreur est refusée même si elle est envoyée dans `acceptedRowLines`, et un manager rejeté dans le lot entraîne le rejet de ses collaborateurs. Identifiant en double : dans l’import de la matrice dossier (`?type=dossier`), toutes les lignes portant cet identifiant sont rejetées ; dans l’import référentiel, seule la seconde l’est (expliqué dans le bilan et le rapport).
- **Aperçu lisible** : fenêtre élargie à l’étape 2, tableau de hauteur limitée dont la barre de défilement horizontale reste visible, colonnes « Ligne » et « ID » figées, boutons ◀ ▶ pour faire défiler d’une largeur visible.
- **Rapport d’import** : bouton « Voir le rapport » à l’aperçu (rapport prévisionnel, fichier réanalysé côté serveur sans écriture), au résultat et dans l’Historique des imports (rapport définitif). Le panneau affiche l’en-tête (fichier, date, auteur, type, mode), le bilan, les lignes importées (colonnes modifiées), rejetées (colonne, valeur reçue, problème, correction) et les vigilances, filtrables, et propose les téléchargements Excel (feuilles Bilan, Importées, Rejetées, Vigilances) et CSV. Routes : `POST /api/import/report?type=&format=json|csv|xlsx` (prévisionnel) et `GET /api/import/report/:id?format=json|csv|xlsx` (définitif, reconstruit depuis l’historique). Le rapport ne contient ni salaire ni coordonnées personnelles ; seules les valeurs des colonnes en erreur sont reprises. Les imports antérieurs à cette version n’ont pas la liste détaillée des lignes importées. Jeu d’essai : `tests/fixtures/matrice-import-partiel.csv` (10 lignes, 4 avec erreurs ; 5 créées / 5 rejetées en matrice dossier, 6 / 4 en import référentiel).

**Deux modes de stockage.** En local (`npm run dev`, Bolt, tests), l’application écrit des fichiers : documents et photos dans `data/ged/` et `data/photos/`, ignorés par Git avec `data/imports/`. **En ligne (Vercel)**, tout est enregistré dans **Supabase** : tables `sirh_*` (fiches, absences, documents, journal), tables du module Entretiens, et espaces de stockage privés `documents-rh`, `photos` et `justificatifs-absences`. Le choix est automatique (`data-source.mjs`). Une modification faite par l’application ne devient jamais un commit.

Le nettoyage a conservé les dossiers et retiré l’ancienne source d’aperçu et un CSV d’essai. Les références documentaires dans le JSON ne prouvent pas la présence de PDF dans la GED. Les anciennes versions restent dans l’historique Git.

**Persistance (exigence du CDC) : assurée en ligne par Supabase.** Les saisies survivent au rechargement de la page ; vérifié par la recette de la mise en ligne. Utiliser uniquement des données fictives.

## Lancer et vérifier le projet

Prérequis : **Node.js 22** (version utilisée par Vercel, fixée dans `package.json`). `npm ci` installe notamment bcryptjs, utilisé pour les mots de passe.

```sh
npm ci
npm run dev
```

**Source des dossiers collaborateurs : le Google Sheet « Fichier collaborateurs SYNAPSE »**, exporté sans mots de passe dans `data/adp-demo/referentiel-collaborateurs.csv`. Ce fichier est lu au démarrage et par l’import Supabase. Les identifiants fictifs de démo proviennent du fichier de recette historique. Un nouveau collaborateur reçoit un mot de passe local, disponible dans `.core-credentials.csv`. Pour un autre fichier ponctuel, définir `SYNAPSE_ROSTER_SOURCE`. Voir [la synchronisation Drive](automation/README.md).

`data/collaborateurs-test.csv` (100 profils fictifs) ne sert plus qu'aux tests automatisés, qui le désignent explicitement ; l'application ne le lit jamais.

**Mode démo** (« Accéder à la démo » sur la page de connexion) : une personne fixe par profil, avec son vrai dossier du fichier collaborateurs : Administrateur RH = Adam BERNARD (1002), Manager = Sophie ROUSSEAU (1035), Collaborateur = Laura FONTAINE (1034, dans l'équipe de Sophie ROUSSEAU). La liste est dans `DEMO_PEOPLE` (`core-auth.mjs`) ; si l'une de ces personnes n'est plus utilisable (sortie, changement de profil), la démo prend la première personne valide du profil.

Ouvrir http://localhost:5173. Le port peut être changé via la variable d’environnement `PORT`. **Sur cette branche ADP uniquement**, `npm run dev` démarre désormais automatiquement la recette de **250 profils** ; pour démarrer séparément l'ancien jeu commun de 100 profils, utiliser `npm run dev:core`. Le script `npm start` conserve le démarrage Core RH historique (non ADP). Arrêter le serveur occupant 5173 avant de lancer un autre serveur sur ce port.

Utiliser le serveur Node pour ouvrir l’application. Les nouveaux comptes utilisent bcryptjs pour générer les empreintes dans Bolt.

```sh
npm test
npm run export:collaborateurs
```

La première commande vérifie les calculs de l’accueil et le réimport CSV, notamment les dates selon le fuseau horaire. La seconde actualise l’export CSV ; contrôler le résultat avant partage. Ces vérifications ne remplacent pas la recette des parcours, des droits et du rendu.

La commande prépare un compte pour chaque collaborateur du référentiel. Le CSV d’import et le référentiel utilisent les mêmes adresses de test `matricule@synapse360.test` et les mêmes profils. La colonne `mot_de_passe` du CSV source (local prioritaire, sinon partagé) fixe le mot de passe commun de démonstration. Il figure également dans `.core-credentials.csv`. Si la colonne est absente, la commande génère et affiche un mot de passe commun. Le serveur vérifie les empreintes stockées dans `.core-accounts.json`. Ces fichiers, le CSV source et le référentiel local sont ignorés par Git. Chaque environnement prépare ses propres identifiants de démonstration.

Après un changement de référentiel, relancer `npm run prepare:core-accounts`. La commande conserve le mot de passe commun quand les identifiants, e-mails et profils concordent. Si le CSV fixe le mot de passe, modifier la colonne sur toutes les lignes puis relancer la préparation pour le changer. Sans cette colonne, l’option `npm run prepare:core-accounts -- --rotate` génère un nouveau mot de passe.

### Recette du module ADP avec 250 profils fictifs

Avec `npm run dev` (ou `npm run demo:adp`), le scénario charge l’export RH actuel, soit **251 dossiers fictifs**. Pour tester un rôle, utiliser les boutons **Démo**. En mode local, la connexion par mot de passe utilise l’e-mail professionnel et les identifiants individuels préparés dans `.core-credentials.csv`. Le contrat en cours et le statut actif déterminent l’accès.

**Sécurité :** ces identifiants partagés sont exclusivement destinés aux **données fictives et à la recette locale**. Ne jamais les réutiliser pour des comptes réels ni publier ce scénario avec des données sensibles. Les fichiers de comptes, de visites et de documents de cette instance sont enregistrés dans `data/.adp-demo/` et **ignorés par Git**. Ils peuvent être régénérés après réinitialisation de Bolt, mais **les modifications et documents ajoutés manuellement ne sont pas encore garantis persistants** : une base et un stockage durable restent nécessaires avant validation complète du CDC.

Le jeu reprend les fichiers `00_collaborateurs_CDC_250.csv` et `21_adp_visites_medicales.csv` du dossier [Données du projet](https://drive.google.com/drive/folders/1UoFSQlMLlWgIfBbvM3iZiwN2ya9y6_6V). Le matricule relie les visites au référentiel. Les statuts du fichier enrichi distinguent 240 personnes présentes et 10 fiches de personnes sorties dans ce jeu. Au premier lancement, des cas fictifs de retard, J+15, J+90 et J+91 sont préparés, ainsi que deux PDF archivés. La liste de métadonnées `22_adp_documents_metadonnees.csv` indique des fichiers non joints. Les pièces de recette visibles dans Synapse proviennent de la génération réelle ou d’un dépôt effectué dans l’interface.

1. **Fiche et GED** — ouvrir Collaborateurs → Annuaire → Sophie Meyer → Documents → Générer un document. Choisir un modèle, télécharger le PDF, puis retrouver le même document via **Voir dans le dossier**.
2. **Alertes** — depuis l’accueil, ouvrir les alertes RH. Contrôler le type, le nombre de jours et le dossier. La période d’essai est calculée par famille de classification. Un jour absent du mois cible est ramené à son dernier jour.
3. **Organigramme** — dans Collaborateurs → Organigramme, chercher la même personne, filtrer par service et ouvrir la fiche selon le profil.
4. **Indicateurs** — ouvrir Tableau de bord et comparer le total, les répartitions et l’ancienneté au PDF téléchargé.
5. **Visites** — dans Administration du personnel → Visites médicales, choisir **Tous les salariés** pour saisir une visite. La règle de recette ajoute cinq années à une visite périodique. Les RH peuvent renseigner l’échéance des autres types.
   - **Filtres** : *À organiser* (par défaut : retards, échéances sous 90 jours et salariés sans visite ou sans échéance), *À planifier dans les 90 jours*, *En retard*, *Sans visite ou échéance à renseigner*, *Tous les salariés*.
   - **Exporter (Excel)** télécharge `Synapse360-visites-medicales-AAAA-MM-JJ.xlsx` (route `GET /api/adp/visites.xlsx?filter=&q=`, RH uniquement), destiné à la médecine du travail. Il suit le filtre et la recherche de l’écran et contient trois feuilles :
     - *Visites* : une ligne par salarié, colonnes groupées (Salarié, Poste, Lieu de travail, Contrat, Contact pour la convocation, Suivi médical), bloc Suivi médical coloré selon le statut. Tri : en retard → aucune visite enregistrée (embauche la plus ancienne d’abord) → échéance à renseigner → à planifier → à jour. Pour un salarié sans visite : « Visite d’information et de prévention (embauche) » et, dans *Jours restants*, les jours écoulés depuis l’embauche (négatif).
     - *Synthèse* : comptes par statut, par établissement et par service, sur tout le périmètre.
     - *Informations* : date, filtre, recherche, nombre de lignes, règles de calcul, mention de confidentialité.
   - Aucune donnée de santé, aucun salaire ni coordonnée personnelle n’est exporté. Les risques du poste et le type de suivi (SI / SIA / SIR) ne figurent pas dans le référentiel : ils sont signalés « à compléter par l’employeur ». L’ancienne route CSV (`/api/adp/visites.csv`) reste disponible avec les mêmes filtres.
   - `xlsx-writer.js` accepte désormais des options de mise en forme facultatives (titre, bandeaux fusionnés, couleurs, volets figés, impression) ; les exports existants qui ne les utilisent pas produisent exactement le même fichier. Les listes **À planifier dans les 90 jours** et **En retard** sont exportables en CSV.

Pour la recette des droits, un manager peut ajouter et consulter les pièces autorisées de ses collaborateurs directs. Les pièces médicales, les bulletins d’autrui et les attestations de salaire d’autrui restent exclus de son dossier documentaire. Les exports et le suivi médical sont réservés au profil RH. Dans le bac à sable local, les opérations disponibles s’exécutent sur des données fictives isolées ; le mode Démo hors bac à sable et le Proxy restent en lecture seule. Ces choix sont documentés dans la [matrice des droits](https://docs.google.com/spreadsheets/d/10IFhhAY52RbkrwM0I-62B6ofDuADJEnYdU7xicKSYD0/edit). La relecture des fichiers communs et le choix de la base déployée relèvent du groupe.

### Démonstration ADP accessible sans effort (branche de correction)

Avec `npm run dev` sur cette branche de recette, le scénario ADP de 250 collaborateurs fictifs est lancé par défaut. La page de connexion affiche directement **trois boutons Démo** (Administrateur RH, Manager, Collaborateur), sans e-mail ni mot de passe et sans menu caché. Une fois entré, un **sélecteur de profil dans l'en-tête** permet de changer de vue à tout moment sans revenir à l'écran de connexion.

L'option **« Reprendre automatiquement ma démo »** conserve seulement le rôle fictif dans le navigateur. Après fermeture de l'onglet ou redémarrage du serveur, le retour sur la page de connexion reconstitue une session fictive ; après une déconnexion explicite, l'écran propose **« Reprendre ma démo »** en un clic sans relancer de connexion automatique. Cette option ne conserve pas les jetons, mots de passe ni les modifications de dossiers.

**Démo du bac à sable :** le profil Administrateur RH peut importer un CSV, gérer les visites médicales, déposer des documents, générer et archiver des PDF sur les 250 profils fictifs. Les managers peuvent déposer les pièces autorisées de leur équipe. Les contrôles de rôle restent appliqués. Les écritures sont limitées aux espaces GED, import et ADP du bac à sable ; elles sont stockées dans `data/.sandbox-demo/<révision>/`, ignoré par Git, sans modifier les données versionnées ni une autre branche. Les données locales peuvent être recréées si l’environnement Bolt est réinitialisé. À chaque lancement, seules les 2 copies les plus récentes sont conservées (la version lancée et la précédente) ; les plus anciennes sont supprimées automatiquement. Le fichier `.bolt/ignore` empêche l’assistant de Bolt de lire ces copies et les gros jeux de données fictives.

Parcours, limites et recette : [Guide Démo sans effort](adp/DEMO_SANS_EFFORT.md). Suivi : [GitHub #61](https://github.com/jler1546/sirh-vibe-coding-m2/issues/61).

### Droits Core RH

| Profil | Dossiers accessibles | Actions |
| --- | --- | --- |
| COLLABORATEUR | Sa fiche depuis Mon espace | Consulter ses informations |
| MANAGER | Sa fiche et les dossiers dont `id_manager` correspond à son identifiant | Rechercher et filtrer dans ce périmètre |
| RH_ADMIN | Tous les dossiers | Rechercher, filtrer et importer depuis Paramétrage |

À confirmer en équipe selon la matrice : périmètre manager fondé sur le rattachement direct, import réservé aux RH. L’import RH permet les mises à jour selon ses validations existantes. L’annuaire professionnel global et l’édition directe des profils restent des décisions distinctes.

Le formulaire vérifie l’adresse et le mot de passe. Le serveur crée une session et relit le profil issu de `profil_acces` dans le référentiel importé. Chaque appel d’import ou de GED utilise l’identité de cette session. L’API Core RH transmet uniquement les fiches du périmètre autorisé. La connexion est valable jusqu’à la déconnexion, l’expiration ou le redémarrage du serveur. La base de données et la gestion des comptes de production restent à prévoir.

### Consulter en tant qu’un collaborateur

Avec un compte RH_ADMIN (connexion classique ou profil RH de démonstration), cliquer sur la photo ou les initiales en haut à droite, puis **Proxy**. La liste est chargée depuis le serveur et comprend tous les comptes éligibles du référentiel, indépendamment des filtres de l’annuaire : collaborateurs, managers et RH. Les comptes inactifs ou sortis ne sont pas proposés. Dans le même menu, **Proxy → Revenir à mon compte RH** termine la simulation. Le changement s’applique à la session de ce navigateur et ses autres onglets Synapse 360.

Le menu du compte regroupe également **Paramètres** (mode nuit et langue français/anglais), **Mon espace** et **Déconnexion**. La photo est utilisée si elle existe ; les initiales restent affichées en cas d’absence ou d’échec de chargement. La langue s’applique à l’interface, y compris les formulaires, fenêtres dynamiques, infobulles et messages référencés dans le catalogue `i18n.js`. Les dates et nombres suivent la langue choisie. Les identités, coordonnées, saisies utilisateur, valeurs brutes du CSV et pièces jointes restent inchangées ; les documents générés conservent la langue de leur modèle. La préférence utilise la clé historique `synapse-menu-language` et reste disponible après navigation ou reconnexion.

Le serveur conserve l’identité du RH et applique les droits de la personne sélectionnée : le RH peut agir avec ses droits (décision de l’équipe du 29 novembre 2026). Chaque action est tracée au journal au nom du RH, avec la mention « en tant que ». Restent personnels au compte RH : mot de passe, double authentification et appareils de confiance. Le terminal du serveur trace l’entrée et la sortie avec les identifiants du RH et de la personne simulée.

En recette, se connecter avec chaque compte, comparer les fiches reçues et tenter d’ouvrir Paramétrage et l’API d’import avec un compte non RH. Tester aussi une demande GED hors périmètre et une requête qui déclare un identifiant RH différent de celui de la session.

### Repères dans le code

| Fichiers | Usage |
| --- | --- |
| `index.html`, `accueil.html`, `app.js` | Connexion et accueil de démonstration, navigation et aperçu |
| `core-rh.html`, `core-rh.js` | Interface Core RH et interactions du dossier salarié |
| `mon-espace.html`, `mon-espace.js` | Interface de l’espace personnel de démonstration |
| `navigation.js` | Catalogue et navigation partagés entre les pages |
| `modules.html`, `modules.js` | Pages d’entrée GTA et Entretiens, rubriques métier à construire |
| `styles.css` | Styles communs et adaptations d’affichage |
| `design/CHARTE-UI.md` | Référence écrite des couleurs, composants et dispositions, utilisable sans image dans Bolt |
| `design/reference.jpg` | Illustration initiale facultative ; utiliser la charte écrite si l’image ne peut pas être lue |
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
| `tests/cleanup.test.mjs` | Vérifications automatisées présentes |

### Envoyer un document RH généré par e-mail

Après génération d’un PDF, un administrateur RH peut cliquer sur **Envoyer par e-mail**. Le serveur joint le PDF archivé et utilise l’adresse du collaborateur enregistrée dans son dossier.

Pour activer l’envoi hors démo, renseigner `RESEND_API_KEY` et `SYNAPSE_EMAIL_FROM` dans l’environnement du serveur, puis le redémarrer. L’adresse d’expédition doit être autorisée par Resend. Conserver la clé dans les secrets du serveur. Le bouton est désactivé dans les environnements de démo et lorsque ces variables sont absentes.

## Journal de prompts

Le journal est un **livrable noté sur 4 points sur 20**. Le CDC impose **au moins 20 entrées réelles sur l’ensemble du projet**, tous groupes et outils IA confondus. Ce minimum n’est pas demandé par personne ou par module.

Le [modèle vierge Excel](https://drive.google.com/file/d/1jT_cdh0OR25smGuBpIwJAXJ8W-qNydgR/view) est rangé dans [04_Journal_IA](https://drive.google.com/drive/folders/1VGVc1ivERzbBHPsQx4sJpNSxzU6ms16J). **Un modèle vide n’est pas le journal réalisé.** Désigner le fichier de travail commun et ajouter son lien dans la table des ressources. Si les groupes tiennent des journaux séparés, désigner une personne pour leur consolidation.

Dans le code actuel, l’import et la GED écrivent des fichiers JSON et des fichiers locaux. Le stockage comprend notamment `data/.core-roster.json`, l’historique d’import et les métadonnées documentaires ; les documents et photos sont enregistrés sous `data/ged/` et `data/photos/`.

Le CSV Collaborateurs du Drive contient **100 collaborateurs fictifs**. L’import les charge dans le référentiel local. Les 150 collaborateurs décrivent le scénario cible, pas le nombre actuellement chargé. L’accueil utilise le même JSON : nombre de collaborateurs chargés, effectif actif et embauches du mois jusqu’au jour courant. Un contrat est actif si l’embauche a eu lieu et si sa fin est absente ou n’est pas encore passée ; le jour de fin est inclus. Les dates manquantes ou invalides sont signalées « À vérifier » dans l’aperçu.

Après une modification du référentiel, exécuter `npm run export:collaborateurs`, puis contrôler le CSV avant de le partager. Cet export couvre les 19 colonnes d’import ; il ne remplace pas une sauvegarde complète du JSON, des informations de visite médicale ou de la GED. Il n’est pas régénéré automatiquement lors d’un import.

La préparation Core RH retire l’ancienne source d’aperçu à chiffres fixes et le CSV d’essai E100/E101. Les anciennes traces de consultation GED et la collecte d’essai clôturée sont remises à zéro. Les 18 dossiers et leurs informations restent conservés ; les anciennes versions restent disponibles dans l’historique Git. Les listes GED, demandes et historiques démarrent vides. Les références documentaires présentes dans le JSON ne prouvent pas la présence de fichiers PDF dans la GED.

Les fichiers déposés pendant les essais (`data/imports/`, `data/ged/`, `data/photos/`) sont ignorés par Git. Sauvegarder les fichiers utiles séparément ; ignorer un dossier ne constitue pas une sauvegarde. Le menu et les accès rapides restent définis dans `navigation.js`.

Les branches Git isolent le code, pas automatiquement une base ou un stockage partagé. Les modifications faites par l’application ne deviennent pas automatiquement des commits. Coordonner les évolutions de schéma, les réimports et la restauration du jeu de démonstration.

Le projet utilise des données fictives. Le choix d’une base persistante et la conservation du stockage dans l’environnement déployé restent à valider pour répondre au CDC.

## État technique et recette

État au **30 novembre 2026**, sur le site en ligne (détail et résultats : [docs/RECETTE-ETAPE-12.md](docs/RECETTE-ETAPE-12.md)).

| Élément | État |
| --- | --- |
| Connexion et rôles | E-mail + mot de passe ; RH, manager et collaborateur vérifiés en ligne |
| Core RH, annuaire, organigramme, Mon espace | Vérifiés en ligne pour les 3 rôles |
| Import CSV | Analyse, import partiel, erreurs lisibles et rapport ; vérifiés en ligne |
| GED et photos | Supabase Storage (privé, droits contrôlés par le serveur) ; 3 Mo par fichier en ligne |
| Stockage | Supabase en ligne, fichiers en local |
| GTA, Entretiens, Administration du personnel | Recette automatique en ligne réussie (46 tests) ; recette par l’équipe à consigner dans le cahier |
| Déploiement | https://synapse360.vercel.app (Vercel, publication à chaque fusion dans `main`) |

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

### Initialisation automatique des comptes de test

`npm run dev` et `npm start` créent automatiquement le référentiel et les comptes manquants à partir du CSV partagé (ou du CSV local prioritaire). Chaque nouvel environnement dispose ainsi des comptes de l’exercice dès le premier démarrage. Installer les dépendances avec `npm ci` reste nécessaire lors d’une installation neuve.

Un référentiel existant n’est jamais réimporté automatiquement ; les comptes déjà présents sont conservés. Après une modification volontaire du référentiel ou pour réinitialiser les comptes, utiliser explicitement `npm run prepare:core-accounts`. Pour réimporter les données de départ, utiliser `npm run import:core-roster` (cette commande remplace le référentiel local). Les environnements conservent des données et sessions indépendantes.

### Organigramme pour tous les profils

Le menu Organigramme est accessible aux collaborateurs, managers et RH, y compris en démonstration et en consultation simulée. Il présente toute l’entreprise du référentiel de la session (données séparées pour la démo). Seuls les matricules, noms, prénoms, postes, services et rattachements sont transmis pour cet affichage. Les dossiers personnels restent soumis aux périmètres existants.

Chaque lien hiérarchique est défini par `id_manager`, qui référence le champ `id` du responsable. Ni le rôle MANAGER, ni le service, ni le titre du poste ne génèrent de rattachement automatique. Les personnes sans responsable sont affichées à la racine. Le filtre de service met en évidence le service sans supprimer le contexte hiérarchique. Les personnes dont le responsable manque et les cycles éventuels sont affichés sans bloquer le rendu ; ils nécessitent une correction dans les données.

L’organigramme s’ouvre sur le responsable direct de la personne connectée, ses collègues directs et sa propre équipe. Les cartes se replient et se déplient ; « Niveau supérieur » remonte vers le responsable, « Centrer » explore une branche et « Mon équipe » restaure la vue initiale. Le sélecteur de personne permet de rejoindre une autre équipe. Les rattachements restent fondés sur `id_manager`.

### Annuaire partagé et accès aux dossiers

Tous les profils peuvent consulter l’annuaire de l’entreprise : nom, prénom, poste, e-mail professionnel et équipe (service `code_service`). Les dossiers détaillés sont transmis séparément : chacun conserve son propre dossier, les managers accèdent aussi aux collaborateurs directement rattachés par `id_manager`, et les RH accèdent à tous les dossiers. Les coordonnées publiques n’étendent pas les autorisations GED ou d’import. La démonstration utilise uniquement son jeu de données fictif séparé.

## Référentiel finalisé et règles de personnel

Le CSV partagé contient 100 personnes : 80 courantes (74 salariés/formation et 6 prestataires) et 20 anciennes, selon les dates de référence du jeu. Les champs `sexe`, `categorie_personnel`, `honoraires_mensuels`, `statut_collaborateur` et `compte_actif` sont désormais importés et exportés. `mot_de_passe` reste réservé à la préparation locale des comptes de l’exercice et n’est pas ajouté aux fiches API. Les accords des intitulés sont ceux validés dans le fichier ; le serveur ne déduit pas le sexe des prénoms.

Les CSV à virgules et à points-virgules sont acceptés. L’assistant normalise les dates françaises JJ/MM/AAAA en ISO AAAA-MM-JJ. Les champs optionnels vides d’un fichier avec `statut_collaborateur` effacent explicitement l’ancienne valeur, notamment les salaires et soldes des prestataires. Pour les anciens formats sans cette colonne, un champ vide conserve le comportement historique « inchangé » en modification. Vérifier l’aperçu et les changements de rôle avant exécution.

Un prestataire conserve ses honoraires ; salaire brut, CP, RTT et classification sont vides et affichés « Non applicable ». Une attestation de salaire n’est pas générée pour un prestataire. Les soldes salariés inconnus restent non renseignés et ne sont pas remplacés par zéro.

Un ancien collaborateur, une date de fin dépassée ou `compte_actif=Non` bloque la connexion ; une session déjà ouverte est révoquée à la requête suivante. L’annuaire et l’organigramme courants excluent les anciens côté serveur. Dans Collaborateurs, seul RH_ADMIN peut utiliser le filtre « Anciens collaborateurs » ou « Tous les collaborateurs ». Le proxy ne propose pas de compte inactif.

Les managers consultent leurs dossiers et ceux des descendants directs et indirects, avec protection contre les cycles. Ils n’obtiennent pas les dossiers d’autres branches ni ceux des anciens. Les restrictions documentaires GED existantes restent en place : l’accès aux descendants n’ouvre pas aux managers la GED réservée aux RH.

### Mettre à jour un environnement déjà préparé

Le démarrage conserve volontairement les données locales existantes. Pour appliquer ce nouveau jeu à un environnement déjà initialisé : sauvegarder les essais utiles, vérifier l’absence d’un CSV local `.collaborateurs-drive.csv` qui remplace le jeu partagé, puis lancer `npm run import:core-roster` et `npm run prepare:core-accounts`, avant de relancer `npm run dev`. L’import initial remplace le référentiel ; pour préserver les dossiers et pièces existants, utiliser de préférence l’assistant RH avec aperçu et validation des modifications. Aucun réimport destructif automatique n’est ajouté. Les dates d’effet historiques des contrats n’ont pas été inventées ; seul l’état final validé est stocké.

Validation : `npm test` comprend un environnement HTTP jetable vérifiant les comptes bloqués, la révocation de session, les anciens réservés aux RH, les équipes indirectes, l’isolation des autres branches et le cycle import/export du fichier finalisé.

### Modification personnelle et navigation

Dans Mon espace, les collaborateurs et managers consultent leurs informations personnelles en lecture seule. Le bloc de modification n’est pas rendu pour ces profils et l’API refuse leurs écritures. L’édition personnelle conservée pour RH_ADMIN reste limitée au nom, prénom, e-mail et date de naissance, hors Démo et Proxy ; les champs RH restent exclus. Si le RH change sa propre adresse, elle est synchronisée avec son compte et son fichier local d’identifiants sans changer le mot de passe. Les autres sessions associées à l’ancienne adresse deviennent invalides.

Le repli/dépliage de l’organigramme conserve la position de la carte cliquée, y compris lors du masquage d’un ancêtre. Les titres et sous-titres de page sont harmonisés à 24/13 px sur ordinateur et 22/12 px sur mobile ; le sous-titre de Collaborateurs est supprimé.

### Mon espace enrichi

Tous les profils disposent de leur fiche personnelle, du contrat (type, entrée, fin, temps de travail, classification et rémunération ou honoraires), de leur service et de leur ligne hiérarchique issue de `id_manager`. L’entité juridique et d’éventuels niveaux d’organisation supplémentaires ne sont pas inventés : ils restent non renseignés si les données ne sont pas disponibles. La ligne hiérarchique n’expose que les noms, postes et rattachements professionnels autorisés. Le lien Entretiens et performances ouvre le module existant ; aucune campagne ni évaluation fictive n’est créée.

Les bulletins de paie, contrats et attestations internes visibles sont accessibles uniquement à leur destinataire (ou aux RH). Un manager peut consulter ses propres documents, sans obtenir ceux de son équipe. Les pièces d’embauche conservent leurs conditions de confirmation et de visibilité. Les dépôts personnels sont possibles uniquement dans une collecte ouverte. Les bulletins doivent être déposés par les RH : aucun document ni montant de paie n’est généré artificiellement.

L’organigramme utilise la piste Brume & sauge en clair et Ardoise nocturne en sombre, sélectionnées dans les paramètres du menu de compte.

### Compteurs et fiches dans l’organigramme

Chaque carte de responsable affiche « dépliés / total » : le nombre de personnes actuellement affichées dans sa branche, rapporté à tous ses descendants directs et indirects du référentiel courant. Le responsable lui-même est exclu. Le total reste celui de sa branche complète même avec un filtre de service ou une recherche ; le numérateur reflète les cartes effectivement dépliées. Les personnes anciennes sont exclues du référentiel courant. Exemple : François Perrin a 79 descendants courants et affiche 10/79 lorsque seuls ses N−1 sont dépliés.

Cliquer sur un nom ouvre une petite bulle d’annuaire près de la carte, sans bloquer l’écran : prénom/nom, poste, e-mail et équipe uniquement. La bulle appelle le mode résumé de l’API, qui ne transmet aucun détail contractuel ou salarial, même pour un RH. La route respecte le profil simulé du Proxy. Échap ou un clic à l’extérieur ferme la bulle. Les dossiers détaillés restent consultables dans l’annuaire selon les droits habituels.

Dans l’onglet Organigramme, Ctrl + et Ctrl − (⌘ sur Mac) règlent le zoom de l’arbre ; Ctrl 0 rétablit le zoom initial à 100 %. Les raccourcis sont interceptés uniquement lorsque cet onglet est visible ; le zoom habituel du navigateur reste disponible ailleurs.

La molette seule règle le zoom lorsque le pointeur est sur le canevas de l’organigramme, avec ou sans Ctrl/⌘. Les gestes en dehors du canevas ne sont pas interceptés.


### Navigation de l’organigramme

La molette seule règle le zoom dans le canevas ; déplacer la vue se fait en glissant le fond ou avec les flèches du clavier. Les boutons −/+ et Ctrl/⌘ +/− restent disponibles. La double flèche ouvre la vue agrandie ; Échap ou le même bouton revient à la présentation normale. Les personnes sans rattachements descendants sont réparties en deux ou trois colonnes verticales équilibrées ; les responsables gardent des branches distinctes. La disposition combine ainsi largeur et hauteur au lieu de former une seule longue liste. Seules les relations entre cartes réellement affichées sont tracées. Le thème et la langue se règlent dans le menu du compte ; les raccourcis indépendants du thème et du paramétrage ne sont plus affichés.

Dans l’organigramme, cliquer sur une carte ou son nom recentre sur cette personne, son N+1 et ses rattachements directs ; les autres branches sont repliées. Une icône de carte d’identité distincte ouvre la bulle annuaire avec les informations autorisées, sans changer le niveau affiché.

Le zoom est interpolé sans reconstruire les cartes ; les déplacements par glisser sont regroupés par image. Les changements de niveau et de branches utilisent des transitions courtes, avec des liaisons recalculées pendant le mouvement. La préférence système de réduction des animations désactive ces transitions.

### Tableau de Bord Effectifs & RH Analytics

Le tableau de bord est réservé au profil RH_ADMIN. Les managers et collaborateurs n’ont ni entrée de menu, ni raccourci, ni accès direct à cette vue.

La période (début et fin de période), la population et les filtres déterminent le même périmètre à l’écran et dans le PDF. Dans le tableau de bord, les prestataires sont exclus par défaut ; la case « Inclure les prestataires » (sous Contrat) les ajoute à l’effectif et au dénominateur du taux de précarité. Le taux correspond aux CDD, stages et alternances divisés par l’effectif sélectionné. Les dates de fin sont inclusives.

Les graphiques indiquent les effectifs, pourcentages et tailles d’échantillon. Un clic sur une catégorie ouvre la liste correspondante dans le périmètre autorisé. Les âges utilisent des tranches continues de cinq ans, y compris les tranches vides. Le bouton de réinitialisation restaure le périmètre courant.

Les ETP utilisent uniquement les quotités valides des salariés, hors prestataires ; les valeurs manquantes sont signalées. Les entrées et sorties suivent la période et les filtres structurels, indépendamment du filtre de population. La qualité des données et les définitions figurent aussi dans le PDF. Les affectations historiques n’étant pas conservées, aucune comparaison historique d’organisation n’est reconstituée.

Le menu du compte propose un bouton soleil/lune pour changer de thème. Les menus utilisent des transitions et respectent la préférence de réduction des animations.

La navigation principale utilise un menu déroulant dans l’en-tête : Accueil par défaut, puis le nom du module courant. Les choix suivent les droits du profil ; les réglages du compte restent dans le menu de l’avatar. Le menu est accessible au clavier et se ferme avec Échap ou un clic extérieur. L’assistante de direction rattachée à la direction générale apparaît latéralement dans l’organigramme ; ce placement ne modifie ni son N+1 ni les droits.

Les bulles de l’organigramme restent des résumés professionnels pour tous les rôles : identité, poste, e-mail, équipe et manager. Le dossier complet est accessible uniquement selon les droits existants. Les coordonnées publiques peuvent être chargées indépendamment du filtre d’anciens collaborateurs de l’annuaire. Une recherche identique n’entraîne pas un second rendu inutile de l’arbre.

Le Tableau de Bord RH est organisé en cinq onglets : Synthèse (vue par défaut), Effectifs & organisation, Rémunérations, Mouvements et Qualité des données. Les filtres et l’export PDF sont communs. Les rémunérations utilisent les salaires contractuels bruts mensuels valides ; les zéros sont conservés, les valeurs absentes ou négatives sont exclues et signalées. Les moyennes et médianes indiquent le périmètre renseigné, les prestataires restent séparés dans les honoraires. La projection annuelle multiplie la masse mensuelle par douze, sans charges patronales ni historique de paie. Les mouvements mensuels suivent les dates disponibles, sans inventer de turnover ni de comparaison historique. Les anomalies ouvrent les dossiers concernés selon les droits. Le rapport PDF reprend aussi les rémunérations agrégées et les mouvements mensuels.

Les cinq filtres Population, Service, Contrat, Classification et Établissement acceptent plusieurs valeurs via des listes à cases à cocher. Les valeurs d’un même filtre sont réunies (OU), les filtres différents sont croisés (ET). Aucune valeur métier sélectionnée signifie tous les choix ; Population conserve au moins un choix, et « Toutes les fiches » remplace les autres populations. Les valeurs sont transmises au PDF dans des paramètres répétés pour conserver exactement la sélection, y compris les libellés contenant des virgules.

Annuaire et Organigramme sont deux entrées distinctes du menu principal. L’annuaire (`core-rh.html?view=collaborateurs`) conserve la liste et les fiches ; l’arbre utilise la vue dédiée `core-rh.html?view=organigramme`, sans duplication du moteur hiérarchique. Les anciens liens vers l’onglet Organigramme sont réorientés vers la page dédiée. La recherche de l’arbre propose uniquement les correspondances après saisie, avec sélection au clic ou au clavier, sans bouton Rechercher ni liste complète au repos.

L’onglet Positions (RH_ADMIN et MANAGER uniquement) représente un arbre de postes occupés. Les collaborateurs sont regroupés par intitulé, service et responsable ; chaque carte affiche ses occupants et les ETP calculables avec les quotités accessibles au profil. Les capacités cibles sont initialement non renseignées et peuvent être définies explicitement par les RH ; aucun objectif n’est déduit de l’effectif actuel. Cette vue dispose de sa propre recherche, du pliage/dépliage, de la navigation vers le responsable, du zoom et du déplacement dans l’arbre.

Les positions disposent d’un référentiel durable `.positions.json` dans le même stockage isolé que les collaborateurs. Les identifiants Pxxxxxx, les rattachements entre postes, les capacités et les affectations sont conservés indépendamment des libellés des personnes. Les responsables sont individuels, les postes équivalents d’un service sous le même responsable sont collectifs ; les positions restent présentes après un départ. Les ETP apparaissent par personne, par poste et dans le total du périmètre exploré (postes repliés inclus, sans doublon). Une fiche au clic détaille occupants, dates d’affectation explicites, durée, dates contractuelles autorisées et historique des modifications enregistrées. Les RH peuvent renseigner les capacités et dates d’affectation ; les managers restent en consultation dans leur périmètre. Les dates d’embauche ne sont jamais utilisées comme dates d’affectation implicites.

Le regroupement des positions neutralise les variantes de genre des intitulés (Chargé/Chargée, Assistant/Assistante, etc.), sans modifier les intitulés individuels. Le service et le responsable restent distinctifs et les responsables conservent leurs positions individuelles. Les positions existantes équivalentes sont migrées : identifiant principal conservé, anciens enregistrements archivés dans le référentiel, affectations et historique réunis. Les capacités connues sont additionnées lorsque toutes sont renseignées ; sinon le total reste à confirmer, avec conservation du montant partiel connu.

Quinze positions vacantes de démonstration (1 ETP cible chacune) sont initialisées une seule fois sur sept services : RH, IT, Ventes, Marketing, Logistique, Comptabilité et Achats. Elles sont distinctes des positions occupées, rattachées aux responsables existants, et restent identifiables après recrutement. Les postes vacants apparaissent par défaut dans l’arbre avec les postes occupés, sans filtre à activer. Une liste permanente au-dessus de l’arbre présente tous les postes vacants ; cliquer sur un poste ouvre sa branche hiérarchique. Les RH peuvent créer un dossier salarié depuis « Recruter » : le moteur d’import valide les données, le service et le responsable proviennent du poste, les dates d’affectation sont explicites et les ETP sont mis à jour après rechargement. Les managers consultent uniquement. Le nouveau dossier est créé sans accès de connexion actif ; son activation reste une étape RH distincte. Un poste pourvu ne peut pas être recruté une seconde fois.

## Index égalité professionnelle

Le Tableau de bord (profil RH) comporte un onglet **Index égalité professionnelle** calculé automatiquement par `equality-index.js` selon la méthode Egapro : écart de rémunération par CSP et tranche d’âge (seuils de pertinence 5 % non-cadres, 2 % cadres), écart de taux d’augmentations, écart de taux de promotions (250 salariés et plus), retours de congé maternité et parité des 10 plus hautes rémunérations. L’onglet a ses propres filtres : **année** (année civile, arrêtée à aujourd’hui pour l’année en cours) et **type de contrat** ; les filtres communs du tableau de bord sont masqués sur cet onglet. Le barème 50-249 ou 250+ est choisi selon l’effectif retenu (hors stagiaires, alternants, prestataires et salariés présents moins de 6 mois sur la période). L’index n’est calculable que si les indicateurs calculables totalisent au moins 75 points.

L’historique est servi par `GET /api/core/equality-events` (RH_ADMIN). En démo ADP, il provient du fichier **fictif** `data/adp-demo/egalite-professionnelle.csv` (`id_collaborateur,evenement,jours_avant_aujourdhui`, événements `AUGMENTATION`, `PROMOTION`, `RETOUR_MATERNITE`), régénérable avec `node scripts/generate-equality-demo.mjs`. Hors démo, le serveur lit `data/egalite-professionnelle.csv` s’il existe (colonne `date_evenement` au format AAAA-MM-JJ acceptée) ; sinon les indicateurs correspondants sont non calculables.

## Turnover, absentéisme et filtre Sexe

Le Tableau de bord comporte deux onglets calculés par `hr-rates.js` sur la période des filtres (début de période → fin de période), avec les filtres Service, Contrat, Classification, Établissement et **Sexe** (nouveau filtre Femmes / Hommes / Non renseigné, également appliqué aux autres onglets et à l’export PDF). Les prestataires sont exclus.

- **Turnover** : ((entrées + sorties) / 2) / effectif en début de période × 100, avec taux d’entrée, taux de sortie, détail par service, par contrat et par motif. Une fin de CDD, de stage ou d’alternance compte comme une sortie. Un filtre **Motif de départ**, propre à l’onglet (démission, licenciement, rupture conventionnelle, fin de contrat, fin de période d’essai, retraite, mutation, décès, non renseigné), restreint les sorties comptées ; les entrées restent toutes comptées. L’import du référentiel conserve désormais `date_sortie` et `motif_sortie` du CSV (réimport nécessaire pour un environnement déjà initialisé).
- **Absentéisme** : jours ouvrés d’absence / jours ouvrés théoriques × 100 (lundi-vendredi hors jours fériés, au prorata de la quotité). Motifs comptés : maladie (module Temps & activités) ; accident du travail ou de trajet, maladie professionnelle et absence injustifiée dès qu’ils seront saisissables dans le module. Détail par motif, durée d’arrêt, service et mois. Un filtre **Type d’absence**, propre à l’onglet, restreint le calcul aux motifs choisis ; les codes (`MALADIE`, `ACCIDENT_TRAVAIL`, `MALADIE_PRO`, `ABSENCE_INJUSTIFIEE`, définis dans `ABSENCE_REASONS` de `hr-rates.js`) sont à rapprocher des types d’absence du futur module Temps.

Les absences sont servies par `GET /api/core/absences` (RH_ADMIN) et proviennent **uniquement du module Temps & activités** : arrêts maladie de l’historique (`gta/historique-absences.json`) et arrêts déclarés dans l’application, hors arrêts annulés ou refusés ; les demi-journées sont prises en compte. Le tableau de bord relit ces absences toutes les 30 secondes et se met à jour sans recharger la page. Les motifs accident du travail, maladie professionnelle et absence injustifiée seront comptés dès que le module permettra de les saisir (l’ancien fichier fictif `data/adp-demo/absences.csv` est supprimé).

**Taille du dépôt et import dans Bolt.** Bolt refuse d’importer un dépôt dont les fichiers texte dépassent 7,8 Mo au total. Le dépôt en compte environ 7,0 Mo : avant d’ajouter un gros fichier de données (CSV, JSON), vérifiez la taille totale. L’historique des absences `gta/historique-absences.json` est écrit au format « colonnes » (`{ columns, rows }`, noms de champs une seule fois) par `gta/import-historique.py`, ce qui lui fait perdre un tiers de son poids sans rien changer à son contenu ; `leave-store.mjs` relit aussi l’ancien format (liste d’objets).

## Export Excel des collaborateurs filtrés

Le bouton **Exporter (Excel)** du Tableau de bord télécharge un vrai classeur `.xlsx` (généré dans le navigateur par `xlsx-writer.js`, sans dépendance) contenant les personnes correspondant aux filtres : population et filtres communs, ou toutes les fiches filtrées sur les onglets Turnover et Absentéisme. Une fenêtre permet de choisir les colonnes (identité, poste et organisation, contrat, rémunération, temps, formation ; liste dans `EXPORT_COLUMNS` de `people-export.js`) ; le choix est mémorisé sur le navigateur. Le classeur comporte une feuille « Collaborateurs » (en-tête figé, filtres automatiques, dates jj/mm/aaaa, montants numériques) et une feuille « Filtres » qui rappelle le périmètre exporté. Réservé aux profils RH ; les données exportées restent soumises au RGPD.

## Organisation des onglets du Tableau de bord

Ordre : **Synthèse · Effectifs · Mouvements & turnover · Absentéisme · Rémunérations · Égalité F/H · Qualité des données**. La Synthèse ajoute trois tuiles cliquables (turnover, absentéisme, index égalité de l’année) qui ouvrent l’onglet détaillé. L’ancien onglet Mouvements est fusionné dans « Mouvements & turnover » (tableau des entrées et sorties par mois). L’onglet Qualité des données affiche le nombre de dossiers en anomalie. L’export PDF inclut désormais les sections Mouvements et turnover, Absentéisme et Index égalité professionnelle ; les historiques sont lus par `hr-history.mjs`, partagé avec les API `/api/core/absences` et `/api/core/equality-events`.

## Indicateurs du Tableau de bord (révision)

- **Synthèse** : « Part de contrats non CDI » (CDD, stages, alternances) ; montants arrondis à l’euro ; tuile turnover calculée sur les CDI ; tuile Index sur la dernière année civile complète.
- **Effectifs** : filtre **Afficher en Personnes / ETP** propre à l’onglet (tous les graphiques et tableaux basculent ; en ETP, les prestataires valent 0) ; graphique temps plein / temps partiel ; effectifs par service (femmes, hommes) et par classification.
- **Mouvements & turnover** : contrat **CDI par défaut** sur cet onglet (sélection modifiable et mémorisée séparément des autres onglets) ; turnover = ((entrées + sorties) / 2) / **effectif moyen**, avec le taux ramené à 12 mois ; départs de moins d’un an d’ancienneté ; mois au format « janv. 2026 ». Sur Turnover et Absentéisme, la population « Salariés actifs » désigne les personnes présentes au moins un jour de la période (sorties comprises).
- **Absentéisme** : jours d’absence par salarié, coût estimé (jours × salaire brut mensuel ETP / 21,67, hors charges), durées exprimées en jours ouvrés.
- **Rémunérations** : moyenne et médiane en **équivalent temps plein**, tranches de salaire en ETP, tableau femmes / hommes par classification ; filtre Contrat **CDI + CDD par défaut** sur cet onglet (modifiable, mémorisé à part comme le CDI de l’onglet Turnover).
- **Égalité F/H** : année précédente complète par défaut ; l’année en cours est marquée « provisoire » ; la ligne promotions non applicable (50-249 salariés) est remplacée par une mention.
- **Qualité des données** : 30 contrôles regroupés par thème (contrats, dates et statut, organisation, rémunération, temps de travail et congés, identité), chacun classé « Erreur » ou « À vérifier » ; catalogue `QUALITY_CHECKS` dans `adp-rules.js`, partagé avec le PDF. Contrôles légaux : stage de plus de 6 mois, CDD de plus de 18 mois, alternant de plus de 29 ans, embauche avant 16 ans, salaire sous le SMIC en ETP (`SMIC_MENSUEL_BRUT`, à actualiser). Alerte de référentiel quand « Employé » et « ETAM » coexistent. Contrôles d’organisation : rattachement différent des autres titulaires du même poste (majorité des titulaires sous un autre manager, ou rattachement un niveau au-dessus), équipes de plus de 15 collaborateurs directs, managers avec un seul collaborateur direct, managers rattachés à un autre service que toute leur équipe. Catégorie « Positions » (`POSITION_CHECKS`, `positionQuality`) calculée sur tout le référentiel des positions : intitulé différent de celui d’un occupant, positions occupées sans capacité cible ; chaque position listée renvoie vers l’onglet Positions.

## Organigramme et Positions (révision)

- **Recherche de l’organigramme** : par nom, matricule, intitulé de poste ou service ; une suggestion « Afficher le service … » applique directement le filtre de service.
- **Lien personne → position** : la fiche d’une personne ouverte depuis l’organigramme propose « Voir sa position », uniquement pour les profils ayant accès à l’onglet Positions (RH, managers sur leur périmètre). Depuis une position, un clic sur un occupant ouvre déjà sa fiche.
- **Onglet Positions** : filtre par service (combinable avec la recherche), mode plein écran, export Excel (une ligne par occupant ou par poste à pourvoir, périmètre du profil connecté), totaux « Branche affichée » ou « Positions correspondant au filtre » et « Toutes les positions ». Le texte d’introduction est supprimé.

- **Capacité cible par défaut** : toute position occupée sans capacité reçoit la somme des quotités (ETP) de ses occupants (`defaultCapacities` dans `position-registry.mjs`, appliquée à chaque lecture du référentiel et enregistrée). Une capacité saisie n’est jamais écrasée ; laisser le champ vide revient aux ETP actuels.
- **Qualité des données** : sous chaque contrôle, les personnes (ou positions) trouvées sont listées avec le détail utile (taille de l’équipe, rattachement, services…), 5 premières puis « et N autres » ; le clic ouvre toujours la liste complète.

## Vérification complète des données

`npm run verifier:donnees` (lecture seule) produit un rapport : tous les contrôles de l’onglet Qualité des données, les contrôles des positions, puis des contrôles complémentaires sur le référentiel, les historiques (absences, index égalité) et les fichiers de démo des autres modules. Les consignes pour Claude figurent dans `CLAUDE.md`.

## Base collaborateurs commune

L’export `data/adp-demo/referentiel-collaborateurs.csv` est généré à partir de la feuille Google « Fichier collaborateurs SYNAPSE ». Pour le régénérer depuis les valeurs affichées de l’API Sheets, utiliser `node scripts/sync-collaborateurs-sheet.mjs export.json`. La procédure d’import Supabase se trouve dans [la documentation de raccordement](supabase/README.md).

## Journal des modifications

Widget **Administration → Journal des modifications** (`core-rh.html?view=parametrage#set-journal`, RH uniquement ; l'ancienne adresse du Tableau de bord y renvoie). Toute modification réussie est enregistrée par le serveur (`audit-log.mjs`, branché une seule fois dans `server.mjs`) : date, auteur et profil (proxy et démo signalés), personne concernée, résumé de l’action et, pour les dossiers, chaque champ modifié avec sa valeur avant et après. Les consultations ne sont pas journalisées, ni les secrets ou contenus de fichiers. Le journal est stocké dans `<runtime>/journal-modifications.jsonl` (jamais versionné) et se filtre par période, module, profil de l’auteur et texte ; export CSV. Le catalogue des modifications suivies et des profils autorisés (`CHANGE_TYPES`) est affiché sous le journal : toute nouvelle action d’écriture doit y être ajoutée.

## Cloche de notifications

Une seule cloche, dans l’en-tête de toutes les pages et pour tous les profils (`notification-bell.js`, données servies par `GET /api/notifications` dans `notifications-api.mjs`).

- **À faire** : actions attendues de la personne connectée. Elles disparaissent une fois l’action faite dans le module : congés à valider ou annulations à traiter (manager, RH), absences en attente RH, entretiens à mener ou en retard, entretien à signer (collaborateur), demandes de correction et documents à vérifier (RH), documents à remplacer, échéances de contrat urgentes (moins de 15 jours).
- **Pour information** : notifications des modules Temps & activités et Entretiens, demandes de correction traitées, échéances de 15 à 29 jours. Elles peuvent être marquées comme lues (`POST /api/notifications/read`, fichier `notifications-lues.json` du dossier d’exécution).
- **Exemples fictifs** : un module qui n’a aucune notification réelle pour le profil affiche un exemple marqué « Exemple fictif ». Ces exemples ne comptent pas dans le badge.
- Le badge additionne les tâches et les informations non lues (réelles uniquement) ; il baisse dès qu’une information est marquée comme lue et se recalcule après chaque action enregistrée dans la page (tâche validée, signée, déposée…), au retour sur l’onglet et toutes les minutes. Chaque ligne mène à l’écran du module concerné.
- **Présentation par thèmes** : un bloc par module (Temps & activités, Entretiens & performance, Administration du personnel, Dossier collaborateur), chacun avec sa couleur et son icône. **Blocs repliables** : le bloc du module de la page ouverte passe en premier et est déplié (« Ce module ») ; les autres tiennent sur une ligne résumée (« 1 urgent · 2 à faire ») et se déplient d'un clic. Sur une page sans module (Accueil), le bloc le plus urgent est déplié. Dans chaque bloc : d'abord les urgences, puis les actions à faire, puis les informations.
- Chaque tâche porte une échéance et une des trois priorités, identiques dans la cloche et dans la tuile **Mes tâches** de l'Accueil (`task-priority.js`) : **À faire** (il reste 5 jours ou plus ; en règle générale une tâche laisse 2 semaines), **Urgent** (moins de 5 jours), **En retard** (échéance dépassée). Échéances : premier jour d'absence pour un congé à valider, date prévue pour un entretien à mener, clôture de campagne, date limite de décision pour une échéance de contrat ; à défaut, 2 semaines après la demande, le dépôt ou l'entretien. Les tâches sont triées en retard, puis urgentes, puis à faire. Le badge est rouge s'il y a une tâche urgente ou en retard, bleu-gris sinon.
- **Relances (Entretiens & performance)** : le manager relance un collaborateur qui n’a pas signé (bouton « Relancer le collaborateur » sur l’entretien) ; le collaborateur reçoit une information et sa tâche « signer » devient urgente. La RH relance un manager pour ses entretiens non soumis après la date prévue (bouton « Relancer » dans la liste des retardataires, onglet Campagnes) ; le manager reçoit une information. Après une relance, la tâche « Relancer » disparaît 7 jours puis revient si rien n’a bougé ; une relance par jour au plus. Les signatures manquantes ne sont plus comptées comme un blocage du manager côté RH, et les campagnes clôturées ne génèrent plus de relance.

## Exports du Tableau de bord

Menu **Exporter** du Tableau de bord (profil RH) :

- **CSV** et **Excel** : liste des collaborateurs filtrés, avec choix des colonnes (Excel : feuille « Filtres » en plus).
- **PDF – rapport complet** (`GET /api/adp/analytics.pdf`) et **PDF – onglet affiché** (impression du navigateur).
- **Présentation PowerPoint** (`GET /api/adp/presentation.pptx`, `presentation-ppt.mjs`) : diapositives Codir (version complète, un chapitre par rubrique) ou Comex (version resserrée), avec les mêmes filtres et les mêmes calculs que le PDF. Graphiques PowerPoint natifs (données modifiables), bandeau « À retenir », sources dans les commentaires des diapositives. Avant la génération, une fenêtre permet de choisir le public, la période (celle de l’écran, mois, trimestre ou année en cours ou précédent, ou des dates libres), les rubriques, le titre, le sous-titre et la mention de confidentialité. Pour une période de moins de 3 mois, les courbes d’effectif et d’absentéisme montrent aussi les 12 derniers mois (choix mémorisés sur le navigateur).
- **Personnaliser l'apparence** : `modeles/presentation.json` (couleurs, police, nom de l'entreprise, textes par défaut, objectifs : part de non-CDI, turnover, absentéisme, index égalité). Une valeur absente ou invalide reprend la valeur par défaut, inspirée du modèle « Ardoise argile ».
- Dépendances : `pptxgenjs` et `jszip` (installées par `npm install`). Sans elles, l'export PowerPoint affiche « Lancez npm install puis redémarrez le serveur ».
- Les fichiers téléchargés ont des noms sans accents : un nom accentué est ignoré par Chrome, qui enregistre alors un fichier « download » sans extension, impossible à ouvrir.

## Recrutement sur une position vacante et lien de connexion

- **Recruter** (Organigramme › Positions, position vacante avec une capacité, profil RH) crée la fiche salarié par le circuit d'import, l'affecte à la position et la rattache au responsable du poste supérieur. Le serveur refuse le recrutement s'il manque un champ obligatoire : prénom, nom, e-mail valide, date de naissance (âge à l'embauche entre 15 et 75 ans), sexe, début de contrat, type de contrat, fin de contrat hors CDI, classification, salaire brut (au moins le SMIC en équivalent temps plein pour un CDI ou un CDD), quotité et dates d'affectation comprises dans le contrat.
- La fiche est créée avec un **compte inactif**. À la fin du recrutement, la RH peut envoyer le lien de connexion.
- **Lien de connexion** (icône clé en haut à droite de chaque fiche, administrateur RH) : lien à usage unique, valable 7 jours (`activation.html`), avec lequel la personne choisit elle-même son mot de passe (12 caractères au moins, une lettre et un chiffre). Le compte est alors activé. Un nouveau lien remplace le précédent et sert aussi à réinitialiser un mot de passe oublié. Le jeton n'est jamais conservé en clair (empreinte SHA-256 dans `liens-connexion.json`), et le mot de passe est enregistré haché (bcrypt).
- **Envoi** : par e-mail si `RESEND_API_KEY` et `SYNAPSE_EMAIL_FROM` sont configurés (hors démo). Sinon, le lien s'affiche avec « Copier le lien » et « Envoyer depuis ma messagerie ».
- La création du lien et l'activation sont tracées dans le Journal des modifications (module Accès).
