# Journal de prompts — ADP — Élodie

Le dossier 04_Journal_IA du Drive contient le [journal ADP au format PDF](https://drive.google.com/file/d/1BzoPAvReW5Dya-68xuPPUi_M36pvBMfP/view?usp=drivesdk) et le [classeur de suivi d’Élodie](https://docs.google.com/spreadsheets/d/144Ob805RKFFuDkYq6A0GP0bQukSbjtq_x-zvSAGHo3g/edit). Le PDF reprend les trois séances documentées des 8 et 9 novembre, avec les huit rubriques du CDC. Il pourra servir à la consolidation du livrable L4 de l’équipe. Les nouvelles séances liées à Bolt sont consignées au fil du travail dans le classeur.

## 8 novembre 2026 — Attestation d’emploi en PDF

**Date et outil :** 08/11/2026. Intervention dans ChatGPT/Codex avec accès GitHub et Google Drive. Les vérifications de cette entrée ont été exécutées par l’assistant sur une copie de la branche ADP, puis enregistrées dans le projet. Cette entrée ne prétend pas retracer les échanges antérieurs dans Bolt.

**Objectif :** obtenir une attestation d’emploi préremplie, ouvrable, téléchargeable et retrouvée dans le dossier après actualisation. Tâche existante : [#53](https://github.com/jler1546/sirh-vibe-coding-m2/issues/53), attribuée à Élodie, date cible du 09/11/2026.

**Consigne ciblée fournie par Élodie dans sa demande, reproduite intégralement :**

> Je reprends le module Administration du personnel de Synapse 360, sur la branche Administration-du-personnel-(ADP---Solcle-3).
>
> Objectif de cette séance : rendre fonctionnelle la génération d’une attestation d’emploi en PDF à partir de l’écran Documents types existant.
>
> Le RH sélectionne un salarié et génère une attestation préremplie avec son nom, son prénom, son poste, son service, son type de contrat et sa date d’embauche.
>
> Critères de réussite :
>
> - Le fichier généré est un véritable PDF, lisible et téléchargeable.
> - Il est archivé dans le dossier du salarié.
> - Il reste consultable après actualisation de la page.
> - Les informations correspondent au salarié sélectionné.
> - Les droits existants de la GED sont respectés.
> - Le message de réussite apparaît uniquement si l’enregistrement a réellement réussi. En cas d’échec, un message compréhensible s’affiche.
>
> Réutilise l’écran, les données et la GED existants. À la fin, indique les changements réalisés et le parcours précis à tester.

**Résultat brut observé :** le commit ADP `a17675e09a5b1db0c6462e8b74f1e5f3057ec110`, ajouté depuis l’audit précédent, contient déjà `pdf-generator.mjs` et la route `/api/ged/generate`. Avant cette intervention, la génération et le téléchargement de deux attestations fonctionnent sur la copie locale. Les fichiers sont de vrais PDF 1.4 d’une page, lisibles avec un lecteur PDF indépendant. L’archive est retrouvée après actualisation. La création de l’Issue sert au suivi et ne lance pas un développement.

**Problèmes identifiés :** l’écran ne montre qu’une petite icône pour télécharger. Le mode Démo et le Proxy désactivent le bouton sans explication à cet endroit. Une ancienne instance du serveur ne connaît pas la nouvelle route de génération. Le test d’intégration personnel omet de copier le nouveau générateur PDF dans son environnement temporaire et échoue au démarrage. La cause exacte dans la session Bolt d’Élodie n’a pas été observée directement.

**Affinage :** aucun second prompt n’a été envoyé à Bolt pendant cette intervention. Le travail a été ciblé sur l’accès au PDF déjà généré, les messages d’accès et d’échec, et des tests de génération, de persistance et de droits.

**Résultat final :** un bouton explicite « Télécharger le PDF » et un accès « Voir dans le dossier » apparaissent après l’archivage confirmé. Le fichier garde son vrai nom. Changer de salarié masque le résultat précédent. Les modes Démo et Proxy ainsi que le profil manager affichent la raison du blocage. Une ancienne route serveur et une panne réseau produisent un message adapté. Les droits serveur existants restent appliqués.

**Validation :** 21 tests du dépôt réussis. Vérifications navigateur/API : génération pour deux salariés, vrai PDF, téléchargement, archivage après actualisation, absence de mélange d’identité, refus hors périmètre, refus de génération manager/collaborateur/Démo/Proxy, message d’échec sans fausse confirmation et indication d’un serveur à redémarrer. La persistance après redémarrage est couverte par le test d’intégration ADP. L’hébergement Bolt d’Élodie doit charger cette version de la branche ADP pour afficher le même résultat.

**Retour d’Élodie le 8 novembre 2026.** Elle a confirmé avoir généré un PDF dans son espace Bolt (« ça marche j'ai pu générer un PDF »). L’ouverture, les données du salarié et la disponibilité du fichier après actualisation restent à vérifier dans son espace. [Cahier de recette, ligne 51](https://docs.google.com/spreadsheets/d/1rD4ay-qaOsptVowPCE8utDtfTC1yNbYcEOm_nFJNVE4/edit#gid=579199595&range=A51:K51).

**Parcours :** connexion classique avec un compte RH → Administration du personnel → Documents types → choisir un salarié → Attestation d’emploi → Générer & archiver → Télécharger le PDF. Après actualisation, sélectionner à nouveau le salarié pour retrouver son archive, ou passer par Gestion documentaire et son dossier.

**Apprentissage :** distinguer la tâche de suivi, le code enregistré sur une branche et le serveur réellement lancé. Vérifier un téléchargement effectif et l’archive après rechargement, plutôt que le seul message de réussite.

## 9 novembre 2026 — Suite de la recette ADP

**Date et outil** · 09/11/2026, heure de Paris · ChatGPT/Codex.

**Demande de reprise d’Élodie, reproduite mot pour mot**

> On a pas fini de developper les fiches et ladp, je trouve que lappli est pas super

Les corrections ci-dessous découlent des anomalies observées pendant la recette. Le texte d’un prompt distinct ou d’une relance pour chacune de ces corrections reste à retrouver dans l’historique des échanges.

### Attestation de salaire

**Objectif et problème observé.** Vérifier que le PDF reprend le salaire brut mensuel du salarié sélectionné dans un format lisible. À l’ouverture du PDF de test, le symbole € était remplacé par « ? ».

**Correction et résultat final.** Le PDF affiche les montants au format français et conserve le symbole €. Les montants de deux salariés fictifs ont été comparés au référentiel avec un lecteur PDF indépendant. L’attestation de salaire, le modèle d’avenant et la convocation disciplinaire ont chacun été téléchargés pour les deux salariés, puis retrouvés dans leurs dossiers après actualisation. [Modification sur GitHub](https://github.com/jler1546/sirh-vibe-coding-m2/commit/8e60ad191a183d33377c8f8673737d682b551f8c) · [Cahier de recette, lignes 52 à 54](https://docs.google.com/spreadsheets/d/1rD4ay-qaOsptVowPCE8utDtfTC1yNbYcEOm_nFJNVE4/edit#gid=579199595&range=A52:K54).

**Apprentissage.** Dans les critères d’une attestation de salaire, donner un exemple de montant attendu et demander de le contrôler dans le fichier effectivement téléchargé.

### Alertes de fin de contrat

**Objectif et problème observé.** Afficher une seule alerte par fin de contrat. À 14 jours de la fin de son CDD, une salariée fictive avait trois cartes rouges pour la même échéance.

**Correction et résultat final.** Une seule carte affiche l’échéance. Le filtre indique les plages vertes de 30 à 60 jours, orange de 15 à 29 jours et rouges sous 15 jours. Seize cas fictifs ont été rejoués dans le navigateur. Les tests couvrent les seuils, les filtres, l’ouverture du bon dossier et la limitation de la vue du manager à son équipe. [Modification sur GitHub](https://github.com/jler1546/sirh-vibe-coding-m2/commit/538da997a7197b621c44a2407878ff5bf36fadb2) · [Cahier de recette, lignes 47 à 50](https://docs.google.com/spreadsheets/d/1rD4ay-qaOsptVowPCE8utDtfTC1yNbYcEOm_nFJNVE4/edit#gid=579199595&range=A47:K50).

**Apprentissage.** Préciser qu’un changement de seuil met à jour l’urgence d’une même alerte et vérifier les jours situés de part et d’autre de chaque seuil.

## Suivi de coordination — 9 novembre 2026

### Préparation de la reprise du projet

**Date et outil** · 09/11/2026, heure de Paris · ChatGPT/Codex.

**Objectif.** Rassembler l’état de Synapse 360, les liens, les points à reprendre en ADP et la méthode de travail pour une nouvelle conversation de suivi.

**Prompt exact.**

> Tu me crées une conversation ou tu résume tout.

**Consignes de suivi confirmées par Élodie.** Renseigner le journal de prompts au fil de chaque intervention liée à Bolt, puis mettre à jour les tickets GitHub et les supports du projet concernés. Distinguer les changements enregistrés, les tests exécutés et les vérifications restantes dans Bolt.

**Résultat.** État de l’ADP, points de coordination avec le Core RH et données de démonstration vérifiés à partir des sources du projet. Message de reprise préparé avec les liens et les priorités. [Répartition des lots](https://docs.google.com/spreadsheets/d/1vNZoZUHOHN9nyXHkjSp39a5PDUlBK_1U5ubBQWiQ-kI/edit) · [Cahier de recette](https://docs.google.com/spreadsheets/d/1rD4ay-qaOsptVowPCE8utDtfTC1yNbYcEOm_nFJNVE4/edit).

**Apprentissage.** Dans un récapitulatif de reprise, préciser la version utilisée pour chaque test et distinguer un jeu de données préparé du référentiel effectivement chargé.

## 9 novembre 2026 — Reprise du module ADP

**Date et outil** · 09/11/2026, heure de Paris · ChatGPT/Codex, GitHub et Drive. Tests dans le navigateur et avec les comptes fictifs du projet.

**Objectif.** Développer et tester les six parties du chapitre 8 sur la branche ADP, à partir du référentiel et de la matrice de l’équipe. Préparer un jeu reproductible et renseigner le suivi.

**Prompt initial exact**

> On sy met, accompagne moi pas a pas, sois attentif de respecter les attentes de mes collègues, je continue la partie administration du personnel, developper toutes les parties de facon a ce que ce soit fonctionnel, instruitif et complet, tu as acces aux fichiers gouvernance it dans le drive avec tous les elements, ainsi que tous les fichiers a alimenter du projet. J’aimerai que tu alimentes les jeux de données et que tu complete les fonctions nécessaires. Je souhaite que tu m’expliques ce que tu fais pour apprendre la logique

**Résultat brut.** La fiche et la génération de documents existaient déjà. La fiche demandait une nouvelle sélection du salarié pour générer un document. Les fonctions médicales et les exports affichaient des confirmations de démonstration. Les premiers tests de reprise ont reproduit le défaut de classification et le décalage des dates d’essai.

**Problèmes identifiés.** Le CSV conservateur des 250 fiches ne porte pas le statut des dix personnes sorties. Les 48 métadonnées documentaires du Drive indiquent des fichiers non joints. Lors d’une première initialisation, le caractère de protection CSV a modifié un mot de passe généré commençant par un tiret.

**Critères ajoutés à la recette.** Distinguer 250 fiches et 240 personnes courantes. Rattacher les données ADP par matricule. Ouvrir les PDF réellement téléchargés. Rejouer les cas fin de mois, changement d’heure et limites J+90/J+91. Comparer le CSV exporté à la liste affichée et vérifier les refus des autres profils.

**Résultat final.** Fiche en rubriques avec accès direct aux modèles, GED datée par catégorie, alertes au login, indicateurs et PDF, saisie médicale et CSV filtré. Le jeu lancé avec `npm run demo:adp` utilise les statuts du fichier enrichi, prépare les visites et archive de vrais PDF. Résultats par scénario dans le [cahier de recette, lignes 44 à 61](https://docs.google.com/spreadsheets/d/1rD4ay-qaOsptVowPCE8utDtfTC1yNbYcEOm_nFJNVE4/edit#gid=579199595&range=A44:K61).

**Apprentissage.** Une fiche a un matricule et peut porter plusieurs documents et échéances. L’interface aide à trouver les actions. Le serveur vérifie à chaque demande qui peut les utiliser. Un test fonctionnel contrôle le résultat durable, par exemple le même PDF retrouvé après actualisation ou la date de visite conservée après redémarrage.

## 18 novembre 2026 — Charte et signature des documents générés

**Date et outil** · 18/11/2026, heure de Paris · ChatGPT/Codex et GitHub.

**Prompt saisi**

> ok modifie l'application avec cette commande : et contine d'alimenter le cahier de prompt : Harmonise la structure et la mise en page des documents générés par l’application. Limite les modifications aux documents téléchargeables ou consultables dans le dossier du collaborateur.
>
> 1. **Recense les documents concernés.** Identifie leurs formats et les modèles utilisés pour la consultation et le téléchargement.
> 2. **Applique la charte graphique existante.** Reprends le logo, les couleurs et les polices prévus. Si aucune charte documentaire n’est définie, appuie-toi sur l’identité visuelle de l’application. Harmonise les titres, les marges, les espacements, les tableaux et les sauts de page.
> 3. **Ajoute un pied de page à chaque document.** Sur les formats paginés, affiche-le sur chaque page et indique la pagination, par exemple « Page 1 sur 3 ».
> 4. **Ajoute un bloc de signature nominatif en fin de document.** Affiche le prénom, le nom et la fonction du responsable RH ou du DRH rattaché au collaborateur concerné par le document. Utilise les données et les rattachements RH existants pour identifier le signataire. Si le rattachement est absent ou ambigu, affiche « Signature RH à renseigner ». Si aucune signature manuscrite ou électronique n’est disponible, présente le bloc sous forme de texte.
> 5. **Limite les changements aux modèles et aux styles documentaires.** Conserve les contenus, les données, les calculs, les formats et les noms de fichiers existants. Préserve l’interface, la navigation, les droits d’accès et le fonctionnement des dossiers et des téléchargements.
> 6. **Vérifie les deux rendus.** Pour chaque type de document modifié, contrôle la version consultable dans le dossier et la version téléchargée, selon les options disponibles. Vérifie la lisibilité du pied de page, la pagination, l’identification du signataire et l’intégrité du contenu, y compris sur les documents de plusieurs pages.
>
> À la fin, indique les types de documents traités, les fichiers modifiés et les vérifications effectuées.

**Résultat.** Les nouvelles attestations d’emploi et de salaire, les avenants et les convocations PDF reprennent la charte Bleu brume & sable et comportent un pied de page paginé. Le signataire est le premier responsable RH ou DRH en poste identifié dans la chaîne hiérarchique du collaborateur. En l’absence de rattachement exploitable, le bloc indique « Signature RH à renseigner ». La mise en page s’applique à la génération. Les exemplaires archivés gardent le rendu de leur version d’origine.

**Vérifications.** Contrôle visuel des quatre modèles après rendu en image. Les trois tests ADP ciblés passent. Ils couvrent les quatre modèles, l’identité du fichier servi en aperçu et en téléchargement, le cas sans signataire, la pagination, les accents et les droits existants. La suite complète compte 83 réussites sur 85. Les deux échecs de démarrage de scénarios d’intégration se reproduisent sur la branche de référence.

**Apprentissage.** La GED sert le PDF archivé pour les deux usages. Une modification à la génération suffit pour obtenir le même rendu en aperçu et en téléchargement.

## 18 novembre 2026 — Envoi d’un PDF généré au collaborateur

**Date et outil** · 18/11/2026, heure de Paris · ChatGPT/Codex et GitHub.

**Prompt saisi**

> rajoute un bouton pour envoyer le document généré par email au collaborateur

**Résultat.** Le bouton « Envoyer par e-mail » apparaît après la génération du PDF. Le serveur réserve l’action aux administrateurs RH hors démo, récupère l’adresse depuis le dossier et joint le PDF archivé. L’envoi est journalisé après acceptation par le service de messagerie. Le bouton est désactivé si la configuration Resend est absente.

**Vérifications.** Le test HTTP avec un service de messagerie simulé vérifie les droits, le destinataire, le PDF joint, l’échec puis la reprise de l’envoi, et le refus d’un envoi sans configuration. Aucun e-mail réel n’a été envoyé.
