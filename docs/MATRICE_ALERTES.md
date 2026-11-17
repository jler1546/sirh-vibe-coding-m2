> Historique : cette matrice a été remplacée le 17/11/2026 par trois tableaux distincts. Les règles actuelles figurent dans [CENTRE_NOTIFICATION.md](CENTRE_NOTIFICATION.md). Le texte ci-dessous décrit l’ancienne version.

# Matrice « type × urgence » intégrée

La vue « Alertes & échéances » reprend la maquette approuvée : compteurs d’urgence, matrice des familles d’échéances et liste des dossiers sélectionnés. Les chiffres proviennent exclusivement de `/api/core/alerts`, avec les autorisations serveur existantes.

## Fonctionnement

- À l’ouverture, la liste détaillée est masquée. Une consigne demande de cliquer sur un type d’échéance ou sur un nombre du tableau pour afficher le détail.
- Quatre compteurs indiquent les totaux du périmètre autorisé : toutes les alertes, urgentes, à anticiper et à prévoir. La tuile « À examiner » et la colonne « Neutre » sont retirées de la présentation.
- Un clic sur un compteur d’urgence ne révèle pas la liste encore masquée. Si un clic dans le tableau a déjà ouvert la liste, le compteur peut la filtrer. « Toutes les alertes » réinitialise les critères ; « Réinitialiser » réinitialise les critères et masque à nouveau le détail.
- Un clic sur un type du tableau révèle toutes les alertes de cette famille, y compris celles à J-60 et les données à vérifier, sans colonne dédiée à celles-ci.
- Un clic sur un nombre dans la matrice applique simultanément la famille et l’urgence. Les cases sans alerte sont désactivées.
- La mention de périmètre « Vue RH · Salariés courants » est supprimée. Les droits restent inchangés.
- Les familles sont Fins de contrat (CDD, stage, alternance), Périodes d’essai, Ancienneté et Données à vérifier. Un type futur non reconnu reste accessible dans Autres échéances : aucune alerte n’est silencieusement perdue.
- La liste conserve le libellé précis de l’alerte, le salarié, le service, la date, le jalon et le retard ou délai restant. Elle affiche 20 lignes par page ; un nouveau filtre revient à la première page.
- « Voir le dossier » ouvre la vraie fiche du salarié. Les RH autorisés conservent « Marquer régularisée » ; les managers n’obtiennent pas ce droit.
- Après régularisation, les compteurs sont rechargés depuis le serveur et le filtre courant est conservé.

## Règles conservées

Aucun changement des calculs de dates, seuils d’urgence, population des anciens ou autorisations. Les managers restent limités à leurs directs, hors eux-mêmes ; les RH gardent leur périmètre. Les retards restent visibles jusqu’au traitement prévu par les règles précédemment validées. J-60 et les anomalies de classification restent neutres.

La pagination ne limite pas les totaux : les compteurs et cellules représentent toutes les alertes du périmètre, pas seulement la page courante. Aucun jeu de données de la maquette n’a été intégré au produit.

## Avant / après pour les RH et la MOA

| Nature | Avant | Après | Effet métier |
|---|---|---|---|
| Ajout | Pas de compteurs interactifs par urgence | Quatre compteurs cliquables | Choisir rapidement le niveau de priorité |
| Ajout | Pas de lecture croisée des types et urgences | Matrice avec totaux et cases cliquables | Identifier une catégorie précise sans ouvrir un panneau de filtres |
| Modification | Une carte complète par alerte, parfois plusieurs centaines sur la même page | Liste compacte de 20 lignes par page | Réduire la longueur de l’écran sans retirer d’alertes |
| Suppression | Deux listes déroulantes dans un panneau latéral propre aux alertes | Le filtrage se fait directement par les compteurs, les types et les cases | Éviter deux modes de sélection concurrents ; la fonction de filtrage est conservée |
| Modification | Pas de repère visible commun type/urgence pour la liste | Critères actifs, nombre de résultats et pagination affichés | Comprendre immédiatement quels dossiers sont affichés |
| Conservation | Calculs et accès contrôlés par le serveur | Mêmes règles et mêmes données | La refonte de présentation ne modifie pas les responsabilités RH/manager |

## Validation

Pour la simplification de présentation : 13 tests ciblés réussis ; parcours Chromium RH/manager vérifiant le masquage initial, le clic sur compteur sans ouverture, le clic dans le tableau, la réinitialisation, le clavier et l’absence de partie Neutre.

Recette de l’intégration initiale :

- `npm test` : 92 tests réussis, aucun échec.
- Cinq tests du modèle de matrice : familles, sommes des lignes/colonnes, filtres croisés, périmètre fourni, état vide, bornes et type inconnu.
- Chromium local, profils RH et manager : chaque compteur et cellule comparés aux réponses serveur ; sélection au clavier ; pagination et retour à la première page ; état vide ; ouverture du dossier ; absence de régularisation manager.
- Profil collaborateur : API refusée et page Administration du personnel redirigée, comme auparavant.
- Mise en page vérifiée à 1440, 736 et 390 px ; captures en mode clair et sombre ; aucune erreur JavaScript détectée.
- Les tests d’intégration existants ont été adaptés à la variable de port désormais utilisée sur la branche (`SYNAPSE_PORT`). Le réglage du serveur lui-même n’est pas modifié par cette livraison.

## Mise en service et limites

Aucun réimport CSV n’est nécessaire pour cette refonte d’affichage. La prévisualisation locale est ouverte sur la nouvelle matrice et son serveur reste actif pendant cette session. La disponibilité durable du serveur local n’est pas une mise en production.

Les essais sont locaux sur des données fictives. Aucun déploiement ni synchronisation du projet privé Bolt n’a été effectué ; Bolt doit utiliser cette version de la branche pour présenter la nouvelle vue. L’historique de la maquette reste dans le cahier de prompts, avec « application modifiée : non » pour la proposition, puis « oui » pour son intégration.
