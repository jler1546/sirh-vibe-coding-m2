# Recette de l'étape 12 (Supabase sur Vercel) — à faire à l'étape 13

Plan « Synapse 360 — Plan de finalisation Supabase ». Les recettes ci-dessous ont été
regroupées par thème pour être passées ensemble à la fin (décision de l'équipe).

## Avant de commencer

- **Adresse** : version de test de la branche `etape-12-supabase`
  (https://sirh-vibe-coding-m2-git-etape-12-e5f039-hugos-projects-97c25810.vercel.app).
  L'adresse principale n'aura ces changements qu'après la fusion dans `main` (étape 14).
- **Connexion** : e-mail et mot de passe du fichier « Fichier collaborateurs SYNAPSE ».
  Pas le bouton « Démo » : sur Vercel, la démo est en lecture seule (elle afficherait les vraies données).
- **Comptes** : RH = Clara MARTIN (1001) · Manager = Karim BENYAHIA (1046) ·
  Collaboratrice de son équipe = Anaïs GARNIER (1050).
- **Règle 3 du plan** : mettre « TEST » dans tout ce qui est créé ou commenté.
- **Ne pas signer d'entretien** : une signature ne peut plus être annulée (règle de la base).
- **En cas d'échec** : noter le numéro du test, faire une capture, indiquer le compte utilisé.

Colonne « Auto » : résultat de la recette automatique passée par Claude sur la version Vercel
(✅ réussi) ; la colonne « Équipe » est à remplir lors de la recette.

**Recette automatique complète du 30/11/2026 sur Vercel : tous les tests réussis** (thèmes 1 à 8), données de test remises
en état à la fin. Pour E4, l'Administration est refusée à Karim par un refus direct (403) plutôt qu'un renvoi : le résultat
attendu (pas d'accès) est atteint. Les captures sont dans les messages de la conversation de recette.

---

## 1. Fiches salariés et Administration (étape 12b)

| N° | Compte | Test | Résultat attendu | Auto | Équipe |
|---|---|---|---|---|---|
| A1 | Clara | Ouvrir une fiche → « Modifier la fiche » → changer le téléphone professionnel → recharger (F5) | Le nouveau numéro reste | ✅ | |
| A2 | Clara | Administration → Journal des modifications | La modification apparaît (avant → après) | ✅ | |
| A3 | Clara | Annuler cette modification depuis le journal | L'ancien numéro revient, même après F5 | ✅ | |
| A6 | Clara | Administration : créer un service « TEST », le renommer, recharger, le supprimer | Chaque changement reste après F5 ; le service a disparu à la fin | ✅ | |
| C1 | Clara | Tableau de bord → Qualité des données | Un espace sépare la phrase « … dossiers sans signalement … » des rubriques | ✅ | |

## 2. Échéances de contrat (Administration du personnel)

| N° | Compte | Test | Résultat attendu | Auto | Équipe |
|---|---|---|---|---|---|
| A4 | Clara | Alertes et échéances → fin de CDD d'un salarié → « Renouveler le contrat », nouvelle date, commentaire « TEST » → Enregistrer | Décision enregistrée sans erreur ; la fiche affiche la nouvelle date de fin | ✅ | |
| A4 bis | (salarié concerné) | Se connecter avec son compte | La connexion fonctionne | ✅ | |
| A5 | Clara | Journal des modifications → « Annuler cette décision » sur la décision de A4 | La date de fin revient ; l'échéance redevient « à décider » | ✅ | |
| F1 | Clara | Alertes et échéances : cliquer sur les en-têtes (Salarié, Date de fin, Jours…), puis recliquer | Les lignes se trient ; le second clic inverse l'ordre (3 tableaux) | ✅ | |
| D2 | Clara | Cliquer sur « Administration du personnel » | Arrivée directe sur « Dossier salarié et GED », sans voir « Centre de notification » avant | ✅ | |
| D3 | Karim | Cliquer sur « Administration du personnel » | Arrivée sur les échéances, « Chargement des échéances… » pendant l'attente | ✅ | |

À savoir : la décision d'Aïcha EL AMRANI du 29/11 à 22:35 (fin portée au 22/12) a été prise par l'équipe ;
deux autres décisions « TEST » de Claude sur elle refusent l'annulation (fiche modifiée depuis) : c'est voulu.

## 3. Temps & activités (étape 12d)

| N° | Compte | Test | Résultat attendu | Auto | Équipe |
|---|---|---|---|---|---|
| B1 | Anaïs | Poser un jour de télétravail, commentaire « TEST » | « En attente manager », pas de « Impossible de traiter la demande GTA » | ✅ | |
| B2 | Karim | Ouvrir Planning & validation d'équipe | Listes chargées ; la demande de B1 est « en attente de décision » | ✅ | |
| B3 | Karim | Valider la demande → F5 | Statut « Validée » conservé | ✅ | |
| B4 | Anaïs | Temps & activités + cloche | Statut « Validée » et notification | ✅ | |
| B5 | Anaïs puis Karim | Anaïs demande l'annulation (« TEST »), Karim l'accepte | « Annulée », conservé après F5 | ✅ | |
| B6 | Anaïs | Arrêt maladie « TEST » avec un PDF de moins de 3 Mo, puis l'ouvrir | Le PDF s'affiche | ✅ | |
| D4 | Clara | Ouvrir Temps & activités | Titre « Supervision GTA et historique des demandes » lisible, 3 boutons dessous | ✅ | |
| D5 | Clara | Bloc « Compteurs … à une date » → « Rapport Excel des compteurs » | Champ date et bouton au style de l'application ; l'Excel se télécharge | ✅ | |

## 4. Mon espace et affichage général

| N° | Compte | Test | Résultat attendu | Auto | Équipe |
|---|---|---|---|---|---|
| D1 | Clara puis Anaïs | Ouvrir Mon espace | Page chargée, sans « Impossible de charger vos informations » | ✅ | |

## 5. Proxy (« en tant que »)

| N° | Compte | Test | Résultat attendu | Auto | Équipe |
|---|---|---|---|---|---|
| E1 | Clara | Menu → Proxy (« Agir en tant que ») → Anaïs → « Utiliser ce profil » | Bandeau « Mode « en tant que » », boutons d'action visibles (« Poser un congé ») | ✅ | |
| E2 | Clara (en tant qu'Anaïs) | Poser un télétravail « TEST » puis l'annuler | Création puis annulation sans erreur | ✅ | |
| E3 | Clara | Revenir à son compte → Journal des modifications | Actions au nom de Clara, « en tant que Anaïs GARNIER » | ✅ | |
| E4 | Clara | Proxy → Karim | Son équipe visible, validation possible ; Administration et Tableau de bord RH refusés | ✅ | |
| E5 | Clara | Ouvrir la fenêtre Proxy | Plus aucune mention « lecture seule » ; note « avec ses droits » ; bouton « Utiliser ce profil » | ✅ | |

Restent personnels au compte RH : mot de passe, double authentification, appareils de confiance.

## 6. Entretiens & performance (étape 12c)

| N° | Compte | Test | Résultat attendu | Auto | Équipe |
|---|---|---|---|---|---|
| G1 | Un collaborateur à l'entretien « À préparer » | Écrire un bilan « TEST » → F5 | Le texte reste | ✅ | |
| G2 | Karim | Ouvrir cet entretien, noter les compétences → F5 | Les notes restent | ✅ | |
| G3 | Anaïs | Télécharger le PDF d'un entretien déjà signé | Le PDF s'ouvre | ✅ | |
| G4 | Karim | Objectifs de mon équipe : passer un objectif « En cours », commentaire « TEST » | Statut et historique enregistrés | ✅ | |
| G5 | Clara | Matrice 9-box : changer un potentiel → F5 | La valeur reste | ✅ | |
| G6 | Anaïs | Cloche | Les notifications d'entretien apparaissent | ✅ | |

À savoir : l'entretien annuel 2026 du collaborateur 1047 a été signé lors d'un essai (« TEST 12c ») ;
script de remise en état fourni (`docs/remise-en-etat-entretien-1047.sql`, à passer dans le SQL Editor de Supabase) ou à laisser marqué TEST.

## 7. Documents (GED) et photos (étape 12e)

| N° | Compte | Test | Résultat attendu | Auto | Équipe |
|---|---|---|---|---|---|
| H1 | Clara | Dossier d'un salarié → déposer un PDF « TEST » (< 3 Mo) → F5 | Le document est là ; l'aperçu s'ouvre | ✅ | |
| H2 | Clara | « Générer un document » → attestation d'emploi | Elle apparaît dans la GED | ✅ | |
| H3 | Clara | « Changer la photo » d'un salarié → F5 | La photo reste | ✅ | |
| H4 | Anaïs puis Clara | Anaïs demande une attestation de salaire ; Clara la valide | Anaïs la retrouve dans « Mes documents » | ✅ | |
| H5 | Clara | Déposer un fichier de plus de 3 Mo | Refusé avec le message « 3 Mo » | ✅ | |
| H6 | (automatique) | Un entretien signé à partir de maintenant | Son compte rendu apparaît dans la GED du salarié | ✅ | |

Fait le 30/11/2026 (décision de l'équipe) : les comptes rendus des 814 entretiens déjà signés sont rangés dans la GED
(catégorie « Entretiens et évaluations », auteur « Synapse 360 · entretien signé »). L'entretien 1047 signé pendant l'essai
« TEST 12c » en fait partie.

---

## 8. Accès, création de fiche, RGPD et autres enregistrements (étape 12f)

| N° | Compte | Test | Résultat attendu | Auto | Équipe |
|---|---|---|---|---|---|
| I1 | Clara | Fiche d'un salarié → bouton clé « Envoyer un lien de connexion » | Lien créé ; la fiche indique « lien en attente » | ✅ | |
| I2 | (la personne) | Ouvrir le lien, choisir un mot de passe (12 caractères, une lettre et un chiffre) | Compte activé | ✅ | |
| I3 | (la personne) | Se connecter avec ce nouveau mot de passe | Connexion réussie ; l'ancien mot de passe ne marche plus | ✅ | |
| I4 | (la personne) | Rouvrir le même lien | « Ce lien a déjà été utilisé » | ✅ | |
| J1 | Clara | Importer un CSV contenant une nouvelle personne « TEST » (ou recruter sur une position vacante) | La fiche est créée et reste après F5 | ✅ (écriture directe) | |
| J2 | Clara | Administration → RGPD → anonymiser la fiche « TEST » de J1 | La fiche devient « ANONYME » et disparaît des listes ; reste après F5 | ✅ (écriture directe) | |
| J3 | Anaïs | Mon espace → faire une demande RH « TEST » ; proposer une compétence « TEST » | Enregistrées sans erreur | ✅ | |
| J4 | Clara | Administration du personnel → Visites médicales : enregistrer une visite « TEST » | Enregistrée, reste après F5 | ✅ | |
| J5 | Clara | Organigramme → Positions | La page s'affiche sans erreur | ✅ | |

À savoir :
- Après un lien de connexion (I1 à I3), le mot de passe choisi remplace celui du fichier collaborateurs pour cette personne.
  Pour revenir au mot de passe du fichier, supprimer la ligne `comptes / <identifiant>` de la table `sirh_app_records`.
- Dans la base, une fiche anonymisée a le statut SORTI (seules valeurs acceptées : PRESENT, SORTI) ;
  la mention « Anonymisé », sa date et son motif sont gardés dans `sirh_app_records` (`rgpd / anonymises`).
- Édouard LEGRAND (1054) : remis à sa date d'origine (03/12/2026) le 30/11, à la demande de l'équipe, par une annulation tracée au journal.

## Vérification technique de l'étape 12 (faite par Claude)

Serveur simulant Vercel (disque du projet en lecture seule, deux copies, vraie base) : toutes les adresses de lecture
de l'application (RH, manager, collaboratrice) et toutes les actions des étapes 12b à 12f ont été rejouées ;
aucune écriture de fichier n'a été tentée.
