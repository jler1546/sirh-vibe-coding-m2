# Synapse 360 — référence écrite de l’interface

Cette fiche traduit la direction « Bleu brume & sable » et la structure actuelle en consignes lisibles par Bolt. Elle ne constitue pas une reproduction au pixel près de la maquette initiale.

## Références et accès à l’image

- Lire cette fiche, `design/tokens.json`, `navigation.js` et les styles existants.
- `design/reference.png` reste une illustration initiale facultative. Si l’outil ne peut pas l’ouvrir, poursuivre à partir de cette fiche et des tokens ; ne pas bloquer la tâche sur le PNG.
- L’image initiale ne remplace pas les sept menus actuels. Ne pas recréer une ancienne navigation.
- Une modification précise demandée par l’équipe complète cette fiche. Signaler une ambiguïté qui empêche de décider du rendu, sans inventer une nouvelle maquette validée.

## Palette et composants

| Usage | Valeur |
| --- | --- |
| Fond | `#FAF8F3` |
| Surfaces | `#FFFFFF` |
| Texte | `#302923` |
| Texte secondaire | `#716B65` |
| Bordures | `#E8E2D9` |
| Bleu brume | `#E2ECED` |
| Bouton principal | `#627F83` |
| Bouton au survol | `#4D686C` |
| Sable | `#EEE2CA` |
| Accent doré | `#A78038` |
| Vert doux | `#E8ECDD` |
| Pêche douce | `#F7E6DF` |

- Police : Segoe UI, system-ui, sans-serif ; corps de référence 16 px, titres de page 32 px, libellés 14 px.
- Rayons de référence : champs et boutons 10 px, cartes 18 px, cadre principal 26 px ; badges en pilule.
- Espacements : 4, 8, 12, 16, 24, 32 et 48 px.
- Ombre discrète : `0 4px 18px rgba(70, 57, 39, 0.045)`.
- Icônes linéaires cohérentes avec les composants existants.
- Conserver une interface RH épurée : titres courts, texte lisible et espaces réguliers. Vérifier le contraste des textes et les états de focus ; réserver les pastels aux surfaces et accents.

## Connexion — index.html

Sur ordinateur, conserver deux zones : identité Synapse 360 et texte d’accueil à gauche ; formulaire de démonstration dans une carte à droite. Le formulaire garde ses libellés, son bouton principal et le bouton d’affichage du mot de passe. Sur petit écran, empiler les zones sans débordement horizontal.

La connexion reste une démonstration. Ne pas ajouter de promesse d’authentification réelle ou de SSO fonctionnel.

## Structure commune des pages connectées

- Bandeau supérieur : identité Synapse 360, contexte du portail, profil de démonstration et actions déjà présentes.
- Navigation latérale à gauche sur ordinateur ; largeur de référence 248 px, bandeau de référence 84 px, largeur maximale du cadre 1600 px.
- Zone centrale : titre de page, description courte et contenu en cartes.
- Menu actif clairement visible, liens clavier accessibles et navigation adaptée à la largeur d’écran sans couper les libellés.
- Réutiliser `navigation.js` : **Accueil / Mon espace / Tableau de bord / Collaborateurs / Temps & activités / Entretiens & performance / Administration du personnel**.
- **Paramétrage** reste séparé et respecte le filtre de rôle de démonstration existant.

## Accueil — accueil.html

Conserver l’ordre et les fonctions existants :
1. Titre et description courte.
2. Trois indicateurs calculés depuis le référentiel : collaborateurs chargés, effectif actif, entrées du mois à ce jour.
3. Aperçu de quatre dossiers au maximum : collaborateur, poste, service, statut ; lien vers la liste complète. Prévoir le cas vide et le chargement impossible.
4. Carte « Suivi RH » avec liens vers les dossiers et les échéances.
5. Cartes d’accès aux autres rubriques, puis accès à l’espace personnel.

Sur ordinateur, l’aperçu principal et le suivi peuvent rester côte à côte. Sur mobile, empiler les cartes et contenir le défilement des tableaux dans leur zone. Ne pas réintroduire des chiffres fixes, de faux collaborateurs ou des alertes non calculées.

## Autres pages

Harmoniser les cartes, tableaux, filtres, boutons et en-têtes avec la même charte. Conserver les formulaires, onglets, imports, documents et dossiers existants. Les vues Collaborateurs, Tableau de bord et ADP partagent `core-rh.html?view=...`.

Les entrées GTA et Entretiens gardent leur statut « À construire » tant que les fonctions métier correspondantes ne sont pas implémentées.

## Vérification d’une évolution visuelle

Comparer l’avant et l’après sur le périmètre demandé ; corriger les écarts concrets et préserver les éléments déjà conformes. Vérifier au minimum les largeurs 1440 px et 390 px si un navigateur est disponible : lisibilité, débordements, focus et navigation. Vérifier aussi connexion de démonstration → accueil → collaborateurs, et lancer `npm test`.

Indiquer les fichiers réellement modifiés, les vérifications exécutées et les limites. Une validation de syntaxe ou un test automatisé seul ne prouve pas la qualité du rendu visuel.
