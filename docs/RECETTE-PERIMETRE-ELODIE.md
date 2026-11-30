# Cahier de recette — périmètre d'Élodie (connexion, Mon espace, Annuaire, Administration du personnel et GED)

Branche : `recette/elodie-espace-annuaire-adp` (à partir de `main` a2ed325, 30/11/2026). À cocher sur la **Preview Vercel** de la Pull Request, puis sur la production après fusion.

## Environnements et précautions

| Environnement | Données | Écritures |
| --- | --- | --- |
| Bac à sable local (`npm run dev`) | 251 dossiers fictifs, copie isolée par version du code | Autorisées, effacées à la version suivante |
| Preview Vercel | Base Supabase et stockage `documents-rh` / `photos` de l'environnement Preview | **Si la Preview partage la base de production, chaque écriture est réelle** : ne tester les lignes marquées ✍️ que sur des dossiers de test, ou dans le bac à sable |

**Comptes.** Bac à sable : boutons Démo ou identifiants de `data/.sandbox-demo/<version>/.core-credentials.csv` — Adam BERNARD (1002, RH), Sophie ROUSSEAU (1035, manager), Laura FONTAINE (1034, collaboratrice de Sophie), Aya AIT ALI (1016, manager DSI), Aïcha EL AMRANI (1019, CDD). En ligne : comptes du README (Clara MARTIN 1001 RH, Karim BENYAHIA 1046 manager, Anaïs GARNIER 1050 collaboratrice).

**Architecture de sécurité.** Le navigateur n'appelle jamais Supabase : toutes les tables ont la RLS activée, aucune policy, et les droits `anon` / `authenticated` sont retirés (migrations `supabase/migrations/*`). Seul le serveur (clé secrète, jamais exposée) lit et écrit, en appliquant les droits par rôle (`scopedEmployees`, contrôles GED). Les tests ci-dessous vérifient donc les **contrôles serveur**.

## Résultat de la recette automatique (30/11/2026)

- `npm test` : **213 tests, 213 réussis** (dont 13 nouveaux : `tests/recette-perimetre-elodie.test.mjs`).
- Contrôle de syntaxe des 158 modules et chargement du point d'entrée Vercel (`api/index.mjs`) : sans erreur. Le projet n'a pas d'étape de build (`vercel.json` : `buildCommand` vide, une fonction Node qui sert tout).
- 21 modèles × 251 dossiers : aucun `undefined`, `null`, `NaN`, `{{…}}` ni libellé vide ; 21 PDF générés, téléchargés et relus (`pdftotext`).
- Débordement horizontal : aucune page en 1440 et 390 px, thèmes clair et sombre.

## Cahier de recette

| ID | Parcours / action | Jeu de données | Résultat attendu à l'écran | Résultat attendu en base / API | Critère de validation | ☐ |
| --- | --- | --- | --- | --- | --- | --- |
| AUTH-01 | Connexion e-mail + mot de passe corrects | Adam BERNARD | Arrivée sur l'Accueil RH | Session ouverte ; `GET /api/core/context` → 200, `role = RH_ADMIN` | Accès sans erreur | ☐ |
| AUTH-02 | Mot de passe faux, puis adresse inconnue | Adam BERNARD / adresse inventée | Même message : « Adresse e-mail ou mot de passe incorrect. » | 401 dans les deux cas (pas d'énumération des comptes) | Messages identiques | ☐ |
| AUTH-03 | 13 essais faux en moins d'une minute | Toute adresse | « Trop de tentatives. Réessayez dans une minute. » | 429 | Blocage temporaire | ☐ |
| AUTH-04 | Connexion par code : saisir l'adresse, recevoir le code, le coller | Compte en ligne avec adresse réelle | 6 cases ; le collage remplit les 6 ; renvoi possible ; 5 erreurs verrouillent | Supabase Auth envoie le code ; session ouverte au bon code | Session valide | ☐ |
| AUTH-05 | Mode Démo : changer de rôle (Collaborateur, Manager, RH) | Boutons Démo | Menus et pages différents par rôle | Collaborateur : 1 fiche détaillée ; manager : lui + son équipe ; RH : 239 fiches courantes (251 avec les anciens) | Périmètres exacts | ☐ |
| AUTH-06 | F5 sur `mon-espace.html`, `core-rh.html?view=collaborateurs`, `core-rh.html?view=adp#dossiers` | Toute session | La page se recharge, pas de 404 | La réécriture `vercel.json` sert la page | Aucune erreur | ☐ |
| AUTH-07 | Se déconnecter puis recharger une page protégée | Toute session | Retour à la page de connexion | `GET /api/core/context` → 401 | Pas d'accès sans session | ☐ |
| ME-01 | Ouvrir Mon espace | Laura FONTAINE | Matricule 1034, poste, CDI, ancienneté, site « Siège social - Nanterre », ligne hiérarchique jusqu'à Sophie ROUSSEAU | Données de `sirh_employees` / `sirh_employment_details` | Valeurs identiques à la fiche RH | ☐ |
| ME-02 ✍️ | « Demander une mise à jour » : téléphone personnel valide | Laura FONTAINE puis Adam BERNARD | Message « Votre demande a été transmise » ; la RH voit la demande et l'approuve ; la fiche affiche le nouveau numéro | Demande dans `sirh_app_records` ; fiche mise à jour dans `sirh_employee_private_data` ; entrée au journal `sirh_audit_log` | Nouveau numéro visible des deux côtés | ☐ |
| ME-03 | Demande avec e-mail, téléphone ou code postal invalide (« 12 ») | Laura FONTAINE | Message d'erreur explicite | 400 « … invalide » ; rien n'est enregistré | Refus | ☐ |
| ME-04 ✍️ | Studio avatar : modifier, Enregistrer | Laura FONTAINE | Avatar mis à jour dans Mon espace et dans le bandeau supérieur ; visible des collègues (Annuaire, Organigramme) après rechargement, sur un autre navigateur | `POST /api/core/avatar` → 200 ; enregistrement `avatars.json` dans `sirh_app_records` | Même avatar chez Sophie ROUSSEAU | ☐ |
| ME-05 | Documents : filtrer, télécharger | Laura FONTAINE | PDF téléchargé ; aucun bouton de dépôt, de remplacement ni de suppression hors collecte | `ged/upload`, `ged/delete`, `ged/visibility` → 403 pour un collaborateur | Lecture seule | ☐ |
| ME-06 | « Mes données personnelles » | Laura FONTAINE | Bloc visible ; un PDF se télécharge | `POST /api/ged/my-data` → 200, PDF | Export RGPD disponible | ☐ |
| ANN-01 | Ouvrir l'Annuaire | Laura FONTAINE | 239 collaborateurs, pagination, fiche à droite | Annuaire sans salaire, adresse, téléphone ou e-mail personnels, date de naissance | Aucune donnée sensible | ☐ |
| ANN-02 | Rechercher par prénom, nom, poste, service, compétence, « Paris » | Laura FONTAINE | Résultats correspondants ; recherche insensible aux accents | — | Résultats exacts | ☐ |
| ANN-03 | Filtres : Site = « Bureau commercial - Paris », puis Direction = Direction commerciale, puis une recherche | Laura FONTAINE | Seules les personnes de Paris **et** de la direction choisie ; « Réinitialiser » vide tout | — | Filtres combinés | ☐ |
| ANN-04 | Recherche sans résultat, puis « Tout afficher » | « zzzz » ; puis Site = Paris avec la puce « Mes collègues d'équipe » | « Aucun collaborateur ne correspond », avec la cause (sélection, filtres) ; « Tout afficher » vide recherche, filtres et puce | — | État vide explicite et réversible | ☐ |
| ANN-05 | Présence | Laura FONTAINE | Statut de présence, jamais le motif d'absence | `GET /api/core/presence` → `{ day, absent: [matricules] }` | Aucun motif transmis | ☐ |
| ANN-06 | Fiche → « Entretiens et performance » | Adam BERNARD puis Sophie ROUSSEAU | Les entretiens de la personne s'affichent (recherche pré-remplie) | — | Bonne personne | ☐ |
| ADP-01 | Dossier salarié : taux de complétion | Adam BERNARD sur Laura FONTAINE | Pourcentage et liste des pièces obligatoires manquantes ; une pièce « à remplacer » compte comme manquante | `POST /api/ged/completeness` : même pourcentage | Écran = API | ☐ |
| ADP-02 ✍️ | Générer un document (modèle au choix parmi 21) | Adam BERNARD sur Laura FONTAINE | PDF téléchargeable, sans champ vide ni `undefined` ; rangé dans le dossier ; visible dans Mon espace de Laura | Ligne dans `sirh_documents`, fichier dans le stockage `documents-rh/1034/…`, trace dans `sirh_document_audit` et `sirh_audit_log` | PDF complet et archivé | ☐ |
| ADP-03 ✍️ | Génération en lot : même modèle pour 3 salariés | Adam BERNARD | Récapitulatif nominatif : 3 réussites | 3 lignes `sirh_documents` + 3 fichiers | 3 PDF, un par dossier | ☐ |
| ADP-04 | Modèles réservés : « Avenant (modèle vierge) », « Convocation disciplinaire » pour un stagiaire | Adam BERNARD sur un stagiaire | Modèles non proposés | `POST /api/ged/generate` → 400 | Aucun document | ☐ |
| ADP-05 | Droits GED | Sophie ROUSSEAU / Laura FONTAINE | Le manager voit les dossiers de son équipe seulement ; le collaborateur seulement le sien | `ged/list` hors périmètre → 403 ; `ged/generate` et `ged/completeness` → 403 hors RH | Cloisonnement | ☐ |
| ADP-06 | Alertes et échéances | Adam BERNARD | Une échéance par CDD ou stage finissant dans les 60 jours (19 au 30/11/2026), périodes d'essai, anniversaires | `GET /api/alertes` : `finContrat` = nombre de CDD et stages finissant dans 60 jours | Aucun contrat oublié | ☐ |
| ADP-07 | Visites médicales | Adam BERNARD | Un statut par salarié ; export Excel | `GET /api/adp/visites` : 239 lignes | Liste complète | ☐ |
| ADP-08 | Panne réseau sur la GED (mode hors ligne de l'outil de développement) | Adam BERNARD | « Documents indisponibles pour le moment… Réessayer » au lieu d'un dossier vide à 0 % | — | Message affiché | ☐ |
| ADP-09 | Journal | Adam BERNARD | « Historique » de la fiche liste modifications et générations | `GET /api/core/journal?empId=…` | Traçabilité complète | ☐ |

## Anomalies trouvées et traitement

| Anomalie | Gravité | Traitement |
| --- | --- | --- |
| « Avenant (modèle vierge) » et « Convocation disciplinaire » générables pour un stagiaire en appelant l'API directement (l'écran ne les proposait pas) | Moyenne | Corrigé : refus serveur, aligné sur le catalogue |
| Taux de complétion : une pièce « à remplacer » comptait comme fournie ; calcul en double (serveur et écran) | Moyenne | Corrigé : règle unique `dossierCompletion` (adp-rules.js) |
| Code postal « 12 » accepté | Faible | Corrigé : 5 chiffres en France, format libre à l'étranger, pour le salarié comme pour la RH |
| Annuaire : pas de filtre Site ni Direction | Moyenne | Ajoutés, combinables ; le site et la ville de travail rejoignent les champs publics |
| Annuaire : un filtre combiné à la puce par défaut (« Mes collègues d'équipe ») donnait une liste vide sans explication | Faible | Corrigé : l'état vide nomme la sélection et les filtres actifs ; « Tout afficher » remet tout à zéro |
| GED : panne serveur → dossier vide à 0 % sans message | Moyenne | Corrigé : message et bouton Réessayer, pas de taux trompeur |
| Lien « Entretiens et performance » de la fiche ignoré par les pages Entretiens | Faible | Corrigé (2 lignes dans `rh-entretiens.js` et `entretiens-equipe.js`, à valider par Anaïs) |
| Cibles tactiles de 32 à 36 px, chiffres non tabulaires | Faible | Corrigé : zone cliquable ≥ 44 px sans changer le dessin ; chiffres tabulaires |
| Fins d'alternance jamais alertées (seuls CDD et stages) | Faible aujourd'hui (aucune avant juillet 2027) | **Non modifié** : règle du module d'alertes, à décider avec sa propriétaire |
| État réel de la RLS en production non vérifiable depuis la session de recette | — | Requête de contrôle à lancer par Hugo (message de PR) |
