# Cahier de recette — périmètre d'Élodie (connexion, Mon espace, Annuaire, Administration du personnel et GED)

Branche : `recette/elodie-espace-annuaire-adp` (à partir de `main` a2ed325, 30/11/2026 ; complétée le 01/12/2026 : envois groupés, confirmations, page d'activation, harmonie graphique ; à jour de `main` avec la PR #110). À cocher sur la **Preview Vercel** de la Pull Request, puis sur la production après fusion.

## Environnements et précautions

| Environnement | Données | Écritures |
| --- | --- | --- |
| Bac à sable local (`npm run dev`) | 251 dossiers fictifs, copie isolée par version du code | Autorisées, effacées à la version suivante |
| Preview Vercel | Base Supabase et stockage `documents-rh` / `photos` de l'environnement Preview | **Si la Preview partage la base de production, chaque écriture est réelle** : ne tester les lignes marquées ✍️ que sur des dossiers de test, ou dans le bac à sable |

**Comptes.** Bac à sable : boutons Démo ou identifiants de `data/.sandbox-demo/<version>/.core-credentials.csv` — Adam BERNARD (1002, RH), Sophie ROUSSEAU (1035, manager), Laura FONTAINE (1034, collaboratrice de Sophie), Aya AIT ALI (1016, manager DSI), Aïcha EL AMRANI (1019, CDD). En ligne : comptes du README (Clara MARTIN 1001 RH, Karim BENYAHIA 1046 manager, Anaïs GARNIER 1050 collaboratrice).

**Architecture de sécurité.** Le navigateur n'appelle jamais Supabase : toutes les tables ont la RLS activée, aucune policy, et les droits `anon` / `authenticated` sont retirés (migrations `supabase/migrations/*`). Seul le serveur (clé secrète, jamais exposée) lit et écrit, en appliquant les droits par rôle (`scopedEmployees`, contrôles GED). Les tests ci-dessous vérifient donc les **contrôles serveur**.

## Résultat de la recette automatique (30/11 et 01/12/2026)

- `npm test` : **228 tests, 228 réussis** (dont 22 dans `tests/recette-perimetre-elodie.test.mjs` et ceux du studio avatar).
- Contrôle de syntaxe des 215 modules et chargement du point d'entrée Vercel (`api/index.mjs`, mode Vercel) : sans erreur. Pas d'étape de build (`vercel.json` : `buildCommand` vide).
- 21 modèles × 251 dossiers : aucun `undefined`, `null`, `NaN`, `{{…}}` ni libellé vide ; 21 PDF générés et relus.
- Recette navigateur finale (bac à sable, 3 rôles, version à jour de `main`) : connexion et droits 16/16 · activation 12/12 · Mon espace 27/27 · « Mes raccourcis » 31/31 · Annuaire 24/24 · recette groupée 38/38 · **Administration du personnel 18/18** · **envois groupés 33/33** · demande RH depuis l'Accueil OK. Rejouables : `npm run dev`, puis `node scripts/recette-adp.cjs` et `node scripts/recette-envois-groupes.cjs`.
- Exploration de chaque commande des pages (3 rôles) : aucune erreur ; les commandes signalées « sans effet » ont été vérifiées une à une (téléchargements, liens `mailto:`, onglet déjà ouvert).
- Débordement horizontal : **48/48 vues** sans débordement ni erreur (connexion, activation, Mon espace, Annuaire, ADP ; 1440 et 390 px ; clair et sombre).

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
| AUTH-08 ✍️ | Fiche → « Lien de connexion », ouvrir le lien, choisir un mot de passe (essayer d'abord deux mots de passe différents, puis un trop court) | Adam BERNARD sur une personne sans compte | Page « Activer mon accès » au graphisme de la connexion (clair, sombre, mobile) ; messages « pas identiques » et « au moins 12 caractères » ; puis « Votre accès est activé » ; le même lien rouvert : « déjà été utilisé » | `POST /api/core/access-link` → lien valable 7 jours ; connexion avec le nouveau mot de passe → 200 | Lien à usage unique | ☐ |
| ME-01 | Ouvrir Mon espace | Laura FONTAINE | Matricule 1034, poste, CDI, ancienneté, site « Siège social - Nanterre », ligne hiérarchique jusqu'à Sophie ROUSSEAU | Données de `sirh_employees` / `sirh_employment_details` | Valeurs identiques à la fiche RH | ☐ |
| ME-02 ✍️ | « Demander une mise à jour » : téléphone personnel valide | Laura FONTAINE puis Adam BERNARD | Message « Votre demande a été transmise » ; la RH voit la demande et l'approuve ; la fiche affiche le nouveau numéro | Demande dans `sirh_app_records` ; fiche mise à jour dans `sirh_employee_private_data` ; entrée au journal `sirh_audit_log` | Nouveau numéro visible des deux côtés | ☐ |
| ME-03 | Demande avec e-mail, téléphone ou code postal invalide (« 12 ») | Laura FONTAINE | Message d'erreur explicite | 400 « … invalide » ; rien n'est enregistré | Refus | ☐ |
| ME-04 ✍️ | Studio avatar : modifier, Enregistrer | Laura FONTAINE | Avatar mis à jour dans Mon espace et dans le bandeau supérieur ; visible des collègues (Annuaire, Organigramme) après rechargement, sur un autre navigateur | `POST /api/core/avatar` → 200 ; enregistrement `avatars.json` dans `sirh_app_records` | Même avatar chez Sophie ROUSSEAU | ☐ |
| ME-05 | Documents : filtrer, télécharger | Laura FONTAINE | PDF téléchargé ; aucun bouton de dépôt, de remplacement ni de suppression hors collecte | `ged/upload`, `ged/delete`, `ged/visibility` → 403 pour un collaborateur | Lecture seule | ☐ |
| ME-06 | « Mes données personnelles » | Laura FONTAINE | Bloc visible ; un PDF se télécharge | `POST /api/ged/my-data` → 200, PDF | Export RGPD disponible | ☐ |
| ME-08 | « Mes raccourcis » : cliquer chaque tuile, puis « Personnaliser », masquer une tuile, « Terminer », recharger | Laura FONTAINE, Sophie ROUSSEAU, Adam BERNARD | Chaque tuile ouvre sa page ou sa fenêtre (demande RH, absences, documents, entretiens, équipe, annuaire ; demandes à valider et planning pour manager et RH ; dossiers, alertes et génération pour la RH) ; la tuile masquée le reste ; le bouton « Faire une demande » de l'Accueil ouvre toujours la demande | — | Raccourcis utiles et mémorisés | ☐ |
| ME-07 ✍️ | Confirmations après une fenêtre : envoyer une demande de mise à jour, enregistrer un avatar | Laura FONTAINE | « Votre demande a été transmise au service RH. » puis « Votre avatar est enregistré. » restent lisibles 6 secondes après la fermeture de la fenêtre | — | Message visible | ☐ |
| ANN-01 | Ouvrir l'Annuaire | Laura FONTAINE | 239 collaborateurs, pagination, fiche à droite | Annuaire sans salaire, adresse, téléphone ou e-mail personnels, date de naissance | Aucune donnée sensible | ☐ |
| ANN-02 | Rechercher par prénom, nom, poste, service, compétence, « Paris » | Laura FONTAINE | Résultats correspondants ; recherche insensible aux accents | — | Résultats exacts | ☐ |
| ANN-03 | Filtres : Site = « Bureau commercial - Paris », puis Direction = Direction commerciale, puis une recherche | Laura FONTAINE | Seules les personnes de Paris **et** de la direction choisie ; « Réinitialiser » vide tout | — | Filtres combinés | ☐ |
| ANN-04 | Recherche sans résultat, puis « Tout afficher » | « zzzz » ; puis Site = Paris avec la puce « Mes collègues d'équipe » | « Aucun collaborateur ne correspond », avec la cause (sélection, filtres) ; « Tout afficher » vide recherche, filtres et puce | — | État vide explicite et réversible | ☐ |
| ANN-05 | Présence | Laura FONTAINE | Statut de présence, jamais le motif d'absence | `GET /api/core/presence` → `{ day, absent: [matricules] }` | Aucun motif transmis | ☐ |
| ANN-06 | Fiche → « Entretiens et performance » | Adam BERNARD puis Sophie ROUSSEAU, sur Laura FONTAINE | Les entretiens de la personne, toutes campagnes (5 pour Laura), recherche pré-remplie | — | Bonne personne, liste non vide | ☐ |
| ADP-01 | Dossier salarié : taux de complétion | Adam BERNARD sur Laura FONTAINE | Pourcentage et liste des pièces obligatoires manquantes ; une pièce « à remplacer » compte comme manquante | `POST /api/ged/completeness` : même pourcentage | Écran = API | ☐ |
| ADP-02 ✍️ | Générer un document (modèle au choix parmi 21) | Adam BERNARD sur Laura FONTAINE | PDF téléchargeable, sans champ vide ni `undefined` ; rangé dans le dossier ; visible dans Mon espace de Laura | Ligne dans `sirh_documents`, fichier dans le stockage `documents-rh/1034/…`, trace dans `sirh_document_audit` et `sirh_audit_log` | PDF complet et archivé | ☐ |
| ADP-03 ✍️ | Génération en lot : même modèle pour 3 salariés | Adam BERNARD | Récapitulatif nominatif : 3 réussites | 3 lignes `sirh_documents` + 3 fichiers | 3 PDF, un par dossier | ☐ |
| ADP-04 | Modèles réservés : « Avenant (modèle vierge) », « Convocation disciplinaire » pour un stagiaire | Adam BERNARD sur un stagiaire | Modèles non proposés | `POST /api/ged/generate` → 400 | Aucun document | ☐ |
| ADP-05 | Droits GED | Sophie ROUSSEAU / Laura FONTAINE | Le manager voit les dossiers de son équipe seulement ; le collaborateur seulement le sien | `ged/list` hors périmètre → 403 ; `ged/generate` et `ged/completeness` → 403 hors RH | Cloisonnement | ☐ |
| ADP-06 | Alertes et échéances | Adam BERNARD | Une échéance par CDD ou stage finissant dans les 60 jours (19 au 30/11/2026), périodes d'essai, anniversaires | `GET /api/alertes` : `finContrat` = nombre de CDD et stages finissant dans 60 jours | Aucun contrat oublié | ☐ |
| ADP-07 | Visites médicales | Adam BERNARD | Un statut par salarié ; export Excel | `GET /api/adp/visites` : 239 lignes | Liste complète | ☐ |
| ADP-08 | Panne réseau sur la GED (mode hors ligne de l'outil de développement) | Adam BERNARD | « Documents indisponibles pour le moment… Réessayer » au lieu d'un dossier vide à 0 % | — | Message affiché | ☐ |
| ADP-09 | Journal | Adam BERNARD | « Historique » de la fiche liste modifications et générations | `GET /api/core/journal?empId=…` | Traçabilité complète | ☐ |
| ADP-10 | Envois groupés : choisir « Attestation d'emploi », rechercher et cocher 3 personnes, « Vérifier le lot » | Adam BERNARD ; Laura FONTAINE, Sophie ROUSSEAU, Aïcha EL AMRANI | Sélection conservée d'une recherche à l'autre (« 3 destinataires sélectionnés dont 2 masqués par le filtre ») ; liste nominative avec les trois canaux : archivage, Mon espace, e-mail | Aucun appel `generate-batch` avant la confirmation | Rien n'est généré sans vérification | ☐ |
| ADP-11 | Double clic sur « Vérifier le lot », puis « Retirer » une personne et « Modifier la sélection » | Même lot | La fenêtre reste ouverte, la liste nominative s'affiche ; la personne retirée disparaît ; retour à la sélection sans perte | Aucun appel serveur | Pas de génération involontaire | ☐ |
| ADP-12 ✍️ | « Générer et archiver (2) » | Laura FONTAINE, Sophie ROUSSEAU | « 2 documents archivés sur 2 » ; par personne : Archivé · Publié dans Mon espace · E-mail indisponible (démo) ; boutons PDF et Dossier | Un seul appel avec `batchId` ; +1 document dans chacun des 2 dossiers, rien chez la personne retirée ; dépôt « RH » au journal | 2 PDF archivés et publiés | ☐ |
| ADP-13 ✍️ | Échec partiel puis « Reprendre 1 échec » | Lot de 2 avec une panne simulée | « 1 document archivé sur 2 · 1 échec » ; la reprise ne propose que la personne en échec ; la ligne en échec disparaît après la reprise | Le second appel ne contient que la personne en échec | Pas de doublon | ☐ |
| ADP-14 | Modèle non applicable, périmètre, « Sélectionner les résultats affichés » | Modèle « Avenant » ; un service | Stagiaires et prestataires grisés (« modèle non applicable à ce contrat ») et jamais sélectionnés ; filtre par service ou par équipe | — | Sélection conforme au contrat | ☐ |
| ADP-15 | E-mail du lot (environnement où la messagerie est active) | Lot archivé et publié | Premier clic : « À : Laura FONTAINE… Cliquez à nouveau pour confirmer » ; second clic : « E-mail envoyé » par personne ; indisponible en démo | `POST /api/ged/email` une fois par document, après confirmation | Double confirmation | ☐ |
| CHARTE-01 | Comparer la connexion, l'activation, Mon espace, l'Annuaire et l'ADP en clair et en sombre, en 1440 et 390 px | 3 rôles | Titres 38/45, sections 24/30, cartes 21/27, boutons et champs de 44 px, puces en pilule, pas de défilement horizontal | — | Même graphisme sur tout le périmètre | ☐ |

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
| Envois groupés : un double clic sur « Vérifier le lot » fermait la fenêtre (elle rétrécissait, le second clic tombait sur le voile) et la sélection était à refaire | Moyenne | Corrigé : hauteur conservée entre les étapes, clic sur le voile ignoré dans les 600 ms d'un changement d'étape |
| Envois groupés : la liste « À : … » des destinataires de l'e-mail était effacée aussitôt affichée, avant la confirmation | Moyenne | Corrigé : l'annonce est écrite après la mise à jour des boutons |
| Confirmations invisibles : « Votre demande a été transmise » et « Votre avatar est enregistré » disparaissaient en moins de 0,3 s, avec la fenêtre qui se fermait | Moyenne | Corrigé dans `ui-kit.js` (toutes les fenêtres en profitent) et dans le studio avatar |
| Page « Activer mon accès » sans mise en forme sur `main` (police Times, sans couleurs ni jetons) | Haute pour l'image du produit | Corrigé : reprise de la page de la branche design, mêmes feuilles que la connexion, mode sombre et mobile |
| En-tête de fiche (Modifier la fiche, Historique, Lien de connexion) à 36 px sur téléphone | Faible | Corrigé : 44 px sur écran tactile |
| Dossiers de démonstration incomplets au démarrage du bac à sable : l'archivage des comptes rendus d'entretien (813 PDF) enregistrait une liste lue au début et effaçait les pièces des profils de démo (Laura : 4 documents, 0 %) | Moyenne (démos) | Corrigé dans `archiveSystemDocuments` (`ged-api.mjs`) : la liste est relue juste avant l'enregistrement ; Laura : 23 documents, 100 % |
| Lien « Entretiens et performance » d'une fiche : seules les campagnes en cours s'affichaient, souvent une liste vide | Faible | Corrigé : toutes les campagnes quand on arrive depuis une fiche (`rh-entretiens.js`, Anaïs) |
| « Personnaliser » (blocs de l'Annuaire et de Mon espace) : le focus clavier retombait en haut de page | Faible | Corrigé : le focus passe au panneau de personnalisation, annonce pour les lecteurs d'écran |

## Graphisme : harmonie du périmètre

- **Feuille `harmonie-espace-annuaire-adp.css`** : reprise de la couche `harmonie.css` de la branche design, **limitée au périmètre** (chaque règle commence par `body.charte-perimetre`, posé par la connexion, l'activation, Mon espace, et par `core-rh.js` pour les seules vues Annuaire et Administration du personnel). Organigramme, Tableau de bord, Administration, GTA et Entretiens ne changent pas. Un test vérifie que plus aucune règle ne sort du périmètre.
- **Choix d'Élodie (1er décembre)** : le bloc « Mes raccourcis » revient dans Mon espace (il avait été retiré de `main` par la PR #102) et la fiche de l'Annuaire reprend le vert de la branche design (elle était passée en rose par la PR #104). La tuile « Faire une demande RH » porte le repère `data-request-open` qu'utilise l'Accueil en tuiles.
- **Design de toute l'application** (socle `styles.css`, `harmonie.css` sur toutes les pages, feuilles GTA, Entretiens, Accueil) : hors de cette PR, sur la branche `design/harmonie-globale-elodie` construite sur celle-ci, à valider avec l'équipe. L'Organigramme y garde le cadre fixe de la PR #107.

