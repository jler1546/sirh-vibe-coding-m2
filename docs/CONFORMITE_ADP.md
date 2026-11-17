# Corrections ADP — sections 8.1, 8.2 et 8.3

Référence auditée : `f6e401e9190c4cefc8c2c635cf077af037a170c8`.
Branche : `Connexion,-accueil-et-éléments-communs-(CORE-RH-FUSION)`.

## Règles validées par l’utilisateur le 17 novembre 2026

Alertes calculées à l’ouverture, sans historique de notifications ; échéances dépassées conservées en rouge jusqu’à régularisation ; manager limité aux directs et excluant ses propres alertes ; anciens exclus des alertes actives et conservés dans les archives RH. Aucun e-mail/SMS et aucun déploiement.

Une fin de contrat dépassée n’est pas, à elle seule, une déclaration de sortie pour les alertes : l’exclusion repose sur le statut explicite d’ancien ou une date de sortie atteinte. Les règles historiques de connexion et d’archivage des dossiers restent conservées. Le gestionnaire RH peut ouvrir un dossier ancien dans le périmètre archives.

Les identifiants d’échéances régularisées constituent un état métier minimal dans le dossier, pas un historique de notifications. Une modification de la date produit une nouvelle échéance et donc une nouvelle alerte. Le bouton RH « Marquer régularisée » confirme le traitement de l’échéance ; il ne modifie ni le contrat, ni la date de sortie, ni le document PDF. Les jalons atteints restent calculés sans trois cartes dupliquées. Aucune relance en tâche de fond.

À J-60, la carte est neutre : le jalon reste visible sans enfreindre l’intervalle strict vert `[30,60[`. À J-30, vert ; J-15, orange ; J-14 et retard, rouge. Une classification absente ou inconnue produit une carte de qualité de données neutre, sans fausse date.

## Matrice de conformité et preuves

| Exigence | Correction / comportement | Fichiers | Preuve | Limite résiduelle |
|---|---|---|---|---|
| Dossier numérique | Dossier existant conservé, rubriques métier supplémentaires | core-rh.js | Parcours Chromium RH/manager ; tests API | Vérification locale sur données fictives |
| Couverture CSV | Schéma explicite, conservation à l’import, types normalisés, affichage groupé | dossier-fields.js, import-api.mjs, scripts/import-core-roster.mjs, core-rh.js | Test de toutes les colonnes et de toutes les lignes du CSV enrichi ; réimport interactif sans modification | Le fichier de correspondance décrit chaque exclusion |
| Valeurs manquantes | Pas de salaire, de classification, de taux ou d’e-mail métier inventés ; « Non renseigné » dans les nouvelles rubriques | import-api.mjs, scripts/import-core-roster.mjs, core-rh.js | Import exhaustif ; contrôle de la projection | Un compte sans e-mail ne peut pas être préparé pour la connexion |
| Secrets et confidentialité | Projection serveur par liste explicite ; privé pour RH/titulaire ; champs médicaux exclus du contexte général | dossier-fields.js, server.mjs, ged-api.mjs | Injection de secrets dans le jeu de test, contrôles API contexte/personne | Le CSV source fictif et les comptes techniques restent des ressources privées, hors API métier |
| Upload type/date | Catégories, date valide non future, signature et limite 10 Mo conservées | ged-api.mjs, core-rh.js | Upload manager accepté ; date future refusée | PDF/JPG/PNG uniquement, comme l’existant |
| Liste documentaire | Catégorie, nom, date d’ajout et date du document conservés | core-rh.js, ged-api.mjs | Tests GED et parcours de dossier | Règles de visibilité explicites ci-dessous |
| Ajout RH/manager | Suppression de l’exception collecte collaborateur ; remplacement collaborateur interdit | ged-api.mjs, mon-espace.js | API 403 même avec collecte ouverte et userId falsifié ; écran sans zone de dépôt | Remplacement RH uniquement, comme pour le manager auparavant |
| Consultation personnelle | Lecture/téléchargement des propres pièces autorisées préservés | ged-api.mjs | Téléchargements PDF du titulaire et refus pour autrui | Une pièce masquée ne devient pas visible automatiquement |
| Jalons contractuels | Clé salarié/type/date, jalons atteints, une seule carte, retards conservés | adp-rules.js | Bornes J-61, -60, -59, -30, -29, -15, -14, J0 et retards ; déduplication | Calcul à la lecture, pas de notification programmée |
| Période d’essai | 2/3/4 mois ; Employé/TAM/Agent de maîtrise/Cadre et niveaux | adp-rules.js | Tests de classifications et fins de mois, février bissextile | Date simulée CSV affichée séparément ; pas de substitution à la règle calculée |
| Ancienneté | Jalons 1/5/10/15/20 ans conservés jusqu’à traitement | adp-rules.js | Tests des cinq anniversaires | Les anciennes échéances non traitées restent présentes conformément au choix validé |
| Centre et filtres | Source serveur, filtre type/urgence, J-60 neutre, régularisation RH | server.mjs, core-rh.js, core-rh.html, app.js, styles.css | Tests API et parcours Chromium des filtres | Pas de compteur persistant de lecture |
| Périmètre | Équipe directe uniquement, manager exclu ; RH tous les actifs | adp-rules.js, server.mjs | Direct/indirect/hors équipe/manager lui-même/anciens/retards | Le périmètre historique des autres modules n’est pas redéfini |
| Quatre modèles PDF | Préremplissage existant conservé | ged-api.mjs, pdf-generator.mjs | Les quatre PDF sont générés, téléchargés, noms et salaire vérifiés | Modèles pédagogiques ; champs à compléter pour avenant et convocation |
| Archivage durable | Stockage GED privé et métadonnées conservés | ged-api.mjs | Quatre documents listés et téléchargés après redémarrage serveur | Ne vaut pas validation d’un stockage de production distant |
| Démarrage et jeux de test | Casse Homme/Femme acceptée sans accepter une valeur inconnue ; dépendances de fixtures complétées | scripts/import-core-roster.mjs, tests/*.mjs | Suite npm test | L’audit initial avait attribué à tort l’échec à un champ absent ; il s’agissait de la casse |

## Visibilité GED

- RH_ADMIN : toutes les catégories, y compris justificatifs médicaux ; génération des modèles et régularisation des échéances.
- MANAGER : dépôt pour l’équipe directe courante ; aucun bulletin de paie ni justificatif médical ; documents visibles ou déposés par lui, avec exclusion des attestations de salaire générées.
- COLLABORATEUR : aucun dépôt ni remplacement, même en collecte ouverte ; ses pièces d’embauche visibles et confirmées ; ses bulletins, contrats/avenants et attestations/courriers internes visibles. Aucun accès aux pièces d’autrui.

## Référentiel existant et mise en service

Le schéma de correspondance est dans [correspondance-csv.csv](correspondance-csv.csv).
La mise à jour du code ne recrée pas les valeurs que l’ancienne version avait perdues : il faut réimporter le CSV enrichi d’origine. Le marqueur de format du lanceur est actualisé pour les démarrages avec `SYNAPSE_ROSTER_SOURCE`. Sans source configurée, utiliser l’import RH avec le CSV autorisé. La réimportation conserve l’état documentaire, les photos et les régularisations déjà présentes, ainsi que leurs droits. Aucun fichier de données de production n’a été modifié pendant la correction.

Les règles portent sur le serveur Node de cette branche, ses imports CSV et sa GED locale. Le script d’export vers Supabase n’a pas été exécuté ; aucun service distant ou déploiement n’est certifié par ces essais.

## Validation

- `npm test` : 87 tests réussis, aucun échec.
- `node --test tests/adp-compliance.test.mjs` : couverture CSV exhaustive, règles des alertes, confidentialité serveur, GED, PDF et persistance.
- Contrôles Chromium locaux : accueil, filtres, ouverture de dossier, rubriques CSV et absence de dépôt collaborateur (résultat détaillé consigné dans le cahier de prompts).
- Aucun déploiement, envoi de messages ou modification des données distantes.
