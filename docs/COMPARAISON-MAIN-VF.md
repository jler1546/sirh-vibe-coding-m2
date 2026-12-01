# Comparaison `main` ↔ VF d'Élodie (PR #114 + #115)

Faite le 1er décembre 2026 entre `main` (58147f3, PR #113 incluse) et `integration/elodie-vf` (= `main` + #114 + #115). Version illustrée, avec les écrans côte à côte : https://claude.ai/artifact/Auk8azyCv59UxSKLuwEv4y

## Verdict

On peut fusionner sans heurt.

- Aucun conflit.
- Aucun test de `main` retiré ni affaibli : 200 tests sur `main`, 228 après ; les 200 passent toujours.
- Aucune page en erreur : 108/108 vues propres, avant comme après (3 rôles, ordinateur et téléphone, clair et sombre).
- Dans les modules des collègues, les changements sont visuels, ou corrigent un affichage.

## Le code (82 fichiers, +5 821 / −783 lignes)

Chaque ligne retirée de `main` a été classée. Aucune fonction de `main` n'est supprimée.

| Nature | Où | Effet |
| --- | --- | --- |
| Fonctionnel nouveau ou corrigé | Connexion, Mon espace, Annuaire, ADP et GED, studio avatar | Voir `docs/PASSATION-ELODIE.md` |
| Arrondis harmonisés (~370 lignes) | `styles.css`, feuilles GTA, Entretiens, Performance, Accueil | Visuel : rayons 6, 9, 13 ou 21 px de la charte |
| Couleurs en variables (~100 lignes) | Mêmes feuilles | Visuel : même teinte, suit le thème |
| Libellés en minuscules | Petits titres de tableaux (GTA, Entretiens, Administration, Accueil) | Visuel |
| Mode sombre réparé | Feuilles des Entretiens : `[data-theme=dark]` devient `[data-theme="sombre-vif"]` | Correctif : ces règles ne s'appliquaient jamais |
| Textes | 12 fichiers JS des collègues | « & » devient « et », espace insécable avant « % » |
| Deux petits correctifs | `app.js` (« Bonsoir » après 18 h), `leave-api.mjs` (limite réelle des justificatifs GTA) | Correctif |
| Fichiers partagés | `ui-kit.js`, `board.js`, `core-auth.mjs`, `ged-api.mjs`, 3 lignes dans les Entretiens | Sans effet visible chez les autres ; à faire relire par Anaïs pour les Entretiens |

Tests existants modifiés :
- `tests/organization.test.mjs` : les champs publics de l'annuaire incluent le site de travail ;
- les tests avatar : les looks passent de 20 à 23, et des tests de sauvegarde partagée sont ajoutés.

Aucun n'est affaibli.

## Les écrans (72 captures identiques des deux côtés)

Pourcentage de pixels qui changent visiblement sur les 2 600 premiers pixels de hauteur, captures en 1440 px.

Les écarts les plus forts corrigent un défaut visible :
- **« Activer mon accès »** : sans mise en forme sur `main`.
- **Mode sombre des Entretiens, Objectifs et 9-box** : lignes blanches et puces illisibles sur `main`.
- **Tableau « Entretiens de mon équipe »** : coupé à droite sur `main`, sans la colonne « Action ».

Partout ailleurs, l'écart vient des arrondis, des couleurs et des espacements.

| Page | Rôle | Thème | Pixels changés | Hauteur |
| --- | --- | --- | --- | --- |
| Activer mon accès | RH | sombre | 97.0 % | 900 → 900 px |
| Objectifs de mon équipe | RH | sombre | 24.7 % | 1362 → 1413 px |
| Matrice 9-box | RH | sombre | 22.5 % | 1660 → 1697 px |
| Entretiens | RH | sombre | 14.7 % | 1637 → 1654 px |
| Entretiens RH | RH | sombre | 14.1 % | 2337 → 2376 px |
| Objectifs de mon équipe | Manager | clair | 12.3 % | 1524 → 1575 px |
| ADP · alertes | RH | sombre | 11.5 % | 2600 → 2600 px |
| Objectifs de mon équipe | RH | clair | 11.4 % | 1362 → 1413 px |
| ADP · alertes | RH | clair | 11.3 % | 2600 → 2600 px |
| Entretiens de mon équipe | RH | sombre | 9.9 % | 1227 → 1388 px |
| GTA RH | RH | sombre | 9.6 % | 1991 → 1960 px |
| Entretiens de mon équipe | Manager | clair | 9.5 % | 1386 → 1586 px |
| GTA RH | RH | clair | 9.4 % | 1991 → 1960 px |
| Mon espace | RH | sombre | 9.4 % | 2600 → 2600 px |
| GTA manager | RH | sombre | 9.0 % | 2019 → 2056 px |
| Entretiens RH | RH | clair | 8.9 % | 2337 → 2376 px |
| Entretiens de mon équipe | RH | clair | 8.8 % | 1227 → 1388 px |
| GTA manager | RH | clair | 8.8 % | 2019 → 2056 px |
| Compétences de mon équipe | RH | sombre | 8.7 % | 1205 → 1242 px |
| Entretiens | Manager | clair | 8.6 % | 1793 → 1854 px |
| Mon espace | RH | clair | 8.5 % | 2600 → 2600 px |
| Annuaire | RH | sombre | 8.4 % | 1735 → 1760 px |
| Mon espace | Manager | clair | 8.4 % | 2600 → 2600 px |
| Tableau de bord | Manager | clair | 8.4 % | 2600 → 2600 px |
| Administration du personnel | Manager | clair | 8.2 % | 1250 → 2142 px |
| Entretiens | Collaborateur | clair | 8.2 % | 1704 → 1770 px |
| Administration du personnel | RH | sombre | 8.1 % | 2484 → 2525 px |
| Compétences de mon équipe | Manager | clair | 8.1 % | 1603 → 1641 px |
| ADP · alertes | Collaborateur | clair | 8.0 % | 2600 → 2600 px |
| Administration du personnel | Collaborateur | clair | 8.0 % | 2600 → 2600 px |
| Entretiens | RH | clair | 8.0 % | 1637 → 1654 px |
| Mon espace | Collaborateur | clair | 8.0 % | 2600 → 2600 px |
| Tableau de bord | Collaborateur | clair | 8.0 % | 2600 → 2600 px |
| ADP · alertes | Manager | clair | 7.4 % | 1571 → 1655 px |
| Administration du personnel | RH | clair | 7.4 % | 2484 → 2525 px |
| GTA manager | Manager | clair | 7.4 % | 2531 → 2525 px |
| Annuaire | RH | clair | 7.2 % | 1735 → 1760 px |
| Compétences de mon équipe | RH | clair | 7.1 % | 1205 → 1242 px |
| Tableau de bord | RH | sombre | 7.1 % | 1435 → 1477 px |
| Accueil | RH | sombre | 7.0 % | 1130 → 1254 px |
| Annuaire | Manager | clair | 7.0 % | 1739 → 1880 px |
| Organigramme | RH | sombre | 6.9 % | 945 → 996 px |
| Annuaire | Collaborateur | clair | 6.7 % | 1739 → 1820 px |
| Matrice 9-box | Manager | clair | 6.4 % | 1884 → 1921 px |
| Tableau de bord | RH | clair | 6.4 % | 1435 → 1477 px |
| Accueil | RH | clair | 6.0 % | 1130 → 1254 px |
| Matrice 9-box | RH | clair | 6.0 % | 1660 → 1697 px |
| GTA collaborateur | Collaborateur | clair | 5.9 % | 1111 → 1140 px |
| Accueil | Manager | clair | 5.8 % | 1178 → 1204 px |
| GTA RH | Manager | clair | 5.8 % | 1178 → 1204 px |
| GTA collaborateur | Manager | clair | 5.7 % | 900 → 900 px |
| GTA collaborateur | RH | sombre | 5.5 % | 900 → 900 px |
| Organigramme | RH | clair | 5.4 % | 945 → 996 px |
| Activer mon accès | RH | clair | 5.2 % | 900 → 900 px |
| GTA collaborateur | RH | clair | 5.2 % | 900 → 900 px |
| Organigramme | Manager | clair | 5.2 % | 945 → 996 px |
| Organigramme | Collaborateur | clair | 5.0 % | 900 → 924 px |
| Accueil | Collaborateur | clair | 4.7 % | 1010 → 1038 px |
| GTA manager | Collaborateur | clair | 4.7 % | 1010 → 1038 px |
| GTA RH | Collaborateur | clair | 4.7 % | 1010 → 1038 px |
| Objectifs de mon équipe | Collaborateur | clair | 4.3 % | 900 → 900 px |
| Entretiens de mon équipe | Collaborateur | clair | 4.1 % | 900 → 900 px |
| Matrice 9-box | Collaborateur | clair | 3.1 % | 900 → 900 px |
| Compétences de mon équipe | Collaborateur | clair | 2.9 % | 900 → 900 px |
| Entretiens RH | Collaborateur | clair | 2.7 % | 900 → 900 px |
| Entretiens RH | Manager | clair | 2.7 % | 900 → 900 px |
| Modules | RH | sombre | 1.0 % | 900 → 900 px |
| Modules | Collaborateur | clair | 0.9 % | 900 → 900 px |
| Modules | Manager | clair | 0.9 % | 900 → 900 px |
| Modules | RH | clair | 0.9 % | 900 → 900 px |
| Connexion | RH | clair | 0.0 % | 900 → 900 px |
| Connexion | RH | sombre | 0.0 % | 900 → 900 px |

## Pour vérifier soi-même

- Écart complet : https://github.com/jler1546/sirh-vibe-coding-m2/compare/main...integration/elodie-vf
- En local : `git checkout integration/elodie-vf && npm test && npm run dev`, puis les scripts `scripts/recette-*.cjs`.
