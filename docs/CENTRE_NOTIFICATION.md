# Centre de notification — trois tableaux

Évolution du 17/11/2026, remplaçant la matrice. Les nouvelles règles remplacent les décisions antérieures sur les retards et J-60. Aucun déploiement.

## Modèle existant réutilisé

| Champ du besoin | Référentiel existant | Usage |
|---|---|---|
| id_salarie | id_collaborateur CSV → id stocké | salarieId API |
| nom / prenom | nom / prenom | salarié |
| poste | intitule_poste | poste |
| equipe | rattachement id_manager ; libelle_equipe/code_equipe si présents, sinon libellé du service | périmètre des directs ; libellé d’affichage |
| categorie | niveau_classification CSV → classification | Employé/TAM/Cadre, niveaux et Agent de maîtrise acceptés |
| type_contrat | type_contrat | CDI, CDD, Stage |
| date_embauche | date_embauche | calcul essai/ancienneté |
| date_fin_contrat | date_fin_contrat | fin CDD/Stage |

Le CSV existant, l’importeur, les dossiers et les rôles sont conservés. Aucun champ source ni mot de passe n’est inventé. La réponse d’alerte est une liste blanche de champs professionnels, sans salaire ni secret. Une classification inconnue est signalée séparément ; elle ne crée pas une fausse date.

## Calculs

`finContratAlertService.js`, `periodeEssaiAlertService.js`, `ancienneteAlertService.js` exposent `computeAlerts(salaries,today)`. Dates civiles Europe/Paris et fin de mois bornée réutilisées via `alert-dates.js`. Configuration commune dans `alert-config.js`, urgence commune dans `alert-common.js`.

- CDD/Stage : une alerte par salarié et échéance, J-60 à J0. Alternance n’est plus assimilée à CDD/Stage.
- CDI : Employé 2 mois, TAM/Agent de maîtrise 3 mois, Cadre 4 mois calendaires.
- Ancienneté : uniquement le prochain anniversaire annuel (aujourd’hui inclus) s’il atteint 1, 5, 10, 15 ou 20 ans. Le 29 février devient le 28 février les années non bissextiles.
- Rouge 0–14 jours, orange 15–29, vert 30–60 inclus. Échéance passée ou au-delà de 60 jours : aucune alerte. Le jalon et la couleur sont deux informations différentes : J-15 reste orange.
- Aucun historique d’alertes ni tâche planifiée. Les anciennes clés `echeances_regularisees` sont ignorées, sans effacer les données historiques du salarié. Ancien endpoint de régularisation retiré (410), aucune écriture.

## API et sécurité

`GET /api/alertes?type=&urgence=` : types `finContrat`, `periodeEssai`, `anciennete` ; urgences `rouge`, `orange`, `vert`. Valeur vide = tous. Filtre inconnu : 400. Session absente : 401. Collaborateur : 403.

Les listes et les compteurs renvoyés correspondent aux filtres. `alertesRougesVisibles` indique le nombre de rouges dans tout le périmètre autorisé, pour la cloche. `dateCalcul`, `source`, `anomalies` complètent la réponse. Tri par jours restants, puis identifiant stable. `/api/core/alerts` reste un adaptateur pour l’accueil, utilisant les mêmes calculateurs et droits.

RH : tous les salariés courants. Manager : ses collaborateurs directs (`id_manager`), hors lui-même, conformément au périmètre validé précédemment. Les descendants, anciens et sorties déclarées sont exclus. Ni équipe, ni rôle, ni identifiant utilisateur d’URL ne peuvent élargir le périmètre. La comparaison de libellés de service ne constitue jamais une autorisation.

**Choix utilisateur : maintien du stockage JSON.** Il n’y a pas de base SQL dans le serveur de ce dépôt. Le fichier JSON est lu par l’authentification existante ; le périmètre est filtré côté serveur avant tout calcul. Les services écartent les contrats et dates non éligibles. La lecture partielle SQL et son optimisation ne sont donc pas réalisées ; la lecture du référentiel JSON entier demeure une limite de performance à grande échelle. Toute modification importée est lue au prochain appel API, sans cache métier.

## Interface

Style Synapse 360, navigation et compte utilisateur conservés. Trois tableaux distincts, compteurs cliquables, filtres de type et urgence combinables, remise à zéro, lien vers le dossier, cloche 44 × 44 avec badge rouge du périmètre complet, bandeau manager uniquement, état vide explicite. Les tableaux défilent horizontalement sur mobile. Les compteurs de l’interface restent globaux pour faciliter le changement de filtre ; les tableaux suivent les filtres API.

## Matrice de preuve

| Exigence | Correction / fichiers | Preuve | Limite |
|---|---|---|---|
| Trois calculs distincts | trois services + configuration / dates / urgence partagées | notification-services.test.mjs | pas de renouvellement d’essai demandé |
| Bornes et unicité | makeAlert + sortedUnique | J61/60/59/30/29/15/14/0/passé sur les trois services | pas de notification e-mail/SMS |
| Mois calendaires, bissextile, Paris | alert-dates.js | fins de mois, 29/02, changements d’heure, minuit Paris | horloge serveur utilisée pour aujourd’hui |
| Droits manager | server.mjs + alertPeople | adp-compliance.test.mjs : directs/hors équipe, falsification URL, 401/403 | équipe = directs, pas tous ceux du même service |
| Import immédiatement visible | référentiel relu à chaque appel | tests de conservation CSV + modification du référentiel entre deux appels | scénario complet d’import CSV depuis le navigateur non rejoué |
| Secrets exclus | liste blanche Alert | tests de clés et réponse API | données professionnelles autorisées seulement |
| Sans stockage d’alertes | suppression régularisation, 410 | test contenu du référentiel inchangé | anciens champs conservés mais ignorés |
| Trois tableaux, filtres, cloche, responsive | core-rh.html/js, styles.css, i18n.js | recette navigateur RH/manager/collaborateur, 1440/736/390 px, thèmes clair/sombre, aucune erreur JS | manager de démo sans alerte ; cas rempli testé via API |
| Documents et archivage préservés | aucun changement GED/PDF | suite existante quatre PDF et archivage après redémarrage | aucun déploiement ni vérification du projet Bolt privé |

## Intégration de la version Bolt concurrente

La branche a reçu `d21bdc8` (Add Contract Alerts Module) pendant ce travail. Son adresse `centre-notification.html` est conservée comme redirection authentifiée vers la vue ADP existante. Ses calculs et styles parallèles sont remplacés par les services partagés et les trois tableaux ci-dessus : pas de seconde interface ni de second calcul concurrent. Les autres fichiers du commit Bolt sont préservés.
