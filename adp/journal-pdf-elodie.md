# Journal de prompts — ADP — Élodie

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

**Parcours :** connexion classique avec un compte RH → Administration du personnel → Documents types → choisir un salarié → Attestation d’emploi → Générer & archiver → Télécharger le PDF. Après actualisation, sélectionner à nouveau le salarié pour retrouver son archive, ou passer par Gestion documentaire et son dossier.

**Apprentissage :** distinguer la tâche de suivi, le code enregistré sur une branche et le serveur réellement lancé. Vérifier un téléchargement effectif et l’archive après rechargement, plutôt que le seul message de réussite.
