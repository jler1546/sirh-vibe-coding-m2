# Synapse 360 — charte « Ardoise et argile », nuancier Vivant

Référence écrite de l’interface, lisible par Bolt. Elle remplace la direction « Bleu brume & sable ».
Sources : charte V2 « Ardoise et argile » et maquettes détaillées des lots 1 à 7 (Drive du projet,
19 novembre 2026). Une ardoise bleutée pour agir, un papier chaud pour respirer, l’argile et l’ocre
pour signer les espaces et les documents.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `tokens.css` | Jetons CSS des deux thèmes, polices, focus, logos selon le thème. Chargé avant `styles.css` sur toutes les pages. |
| `design/tokens.json` | Mêmes jetons au format JSON (143 variables). |
| `design/palette.csv` | Couleurs par rôle, clair et sombre. |
| `fonts/` | Instrument Sans 400, 500, 600, 700 en WOFF2 (licence SIL OFL, `fonts/OFL.txt`). |
| `assets/logos/` | Logos SVG officiels (nuancier Vivant + versions monochromes), favicon. Ne jamais redessiner le logo. |
| `theme.js` | Thème appliqué avant le rendu, bascule et mémorisation (`synapse-theme`). |

## Thèmes

- `clair-vif` : thème par défaut, posé sur `:root`.
- `sombre-vif` : `<html data-theme="sombre-vif">`. Conçu pour le sombre (surfaces étagées, élévation par la
  teinte), pas une inversion.
- Bascule : bouton de la connexion et menu du compte (Paramètres › Mode nuit). API JS : `window.SynapseTheme`
  (`get()`, `isDark()`, `set()`, `toggle()`), événement `synapse-theme-change`.
- Les anciennes variables (`--surface`, `--primary`, `--muted`…) sont des alias des jetons : elles suivent le thème.
  Écrire les nouveaux styles directement avec les jetons `--color-*`.

## Règles

- **Aucune couleur en dur** : toujours un jeton (`var(--color-…)`). Les règles `[data-theme="sombre-vif"]` ne
  servent qu’aux rares cas où le rôle change entre les thèmes.
- Police : `var(--font-sans)` (Instrument Sans), chiffres tabulaires sur tout le corps de page.
- Rayons : 13 px (champ, bouton), 21 px (carte, menu), 28 px (bloc, fenêtre) ; pastilles en 999 px.
- Espacements multiples de 4 (`--space-1` à `--space-12`).
- Cibles interactives d’au moins 44 × 44 px ; focus clavier : anneau 3 px `--color-border-focus`, décalé de 3 px.
- Ombres : `--shadow-1` (cartes), `--shadow-2` (survol, menus), `--shadow-3` (fenêtres, tiroirs).
- Couleur jamais seule : statuts et séries portent un libellé, un pictogramme ou une légende.
- Français : « et » au lieu de « & », casse de phrase (pas de titres en capitales), vrai signe moins « − »,
  espaces insécables avant « % », « : », « ? ».

## Couleurs par rôle (clair-vif / sombre-vif)

| Rôle | Jeton | Clair | Sombre |
| --- | --- | --- | --- |
| Fond de page | `--color-bg-page` | #FBF7F1 | #212631 |
| Carte | `--color-bg-card` | #FFFEFB | #2B3240 |
| Surface secondaire, en-têtes de tableau | `--color-bg-surface-secondary` | #F5EEE6 | #363D4B |
| Zone en creux, pistes de barres | `--color-bg-sunken` | #F2EBE2 | #1B1F28 |
| Menu, modale, tiroir | `--color-bg-overlay` | #FFFEFB | #3A4252 |
| Bandeau | `--color-bg-header` | #FFFCF7 | #252D3C |
| Fond dense de marque | `--color-bg-brand-dense` | #1B2B4E | #161C2A |
| Argile claire | `--color-bg-brand-soft` | #F8E2D8 | #4A3B3A |
| Ocre clair | `--color-bg-accent-soft` | #F8EBCF | #45391F |
| Sélection | `--color-bg-selection` | #E1E9F8 | #34436A |
| Texte principal | `--color-text-primary` | #252D3B | #F5F3EF |
| Texte secondaire | `--color-text-secondary` | #595F6A | #CFD1DD |
| Métadonnée | `--color-text-meta` | #6B6660 | #AEB4C2 |
| Lien | `--color-text-link` | #36579A | #B3C8F7 |
| Action principale | `--color-action-primary` | #36579A | #A9C0F5 |
| Texte sur action | `--color-text-on-action` | #FFFFFF | #1E2C4A |
| Séparateur | `--color-border-divider` | #E8DDD3 | #454F61 |
| Bord de champ | `--color-border-field` | #80766D | #8E9AAE |
| Focus | `--color-border-focus` | #4A6CB4 | #9FB8FB |
| Argile | `--color-accent-clay` | #E08A6D | #EC9C80 |
| Séries de données 1 à 4 | `--color-data-1…4` | #36579A · #D0643F · #2F7A70 · #B08A22 | #7F9BE0 · #F2A68C · #6FC0AE · #EBD38E |

Statuts (`--color-status-{info,success,warning,error,archived}-{bg,text,icon}`) et paliers séquentiels
(`--color-data-seq-1…5`) : voir `design/tokens.json`.

## Composants (fiche technique de la charte)

- **Bouton principal** : 44 px (46 px dans les formulaires de connexion), rayon 13, fond `--color-action-primary`,
  libellé 14–15 px 600 `--color-text-on-action` ; survol `-hover` en 120 ms ; pressé `-pressed` ;
  désactivé `--color-bg-disabled` / `--color-text-disabled`.
- **Champ** : libellé 14 px 600 au-dessus, champ 46 px, contour 1 px `--color-border-field`, fond carte, rayon 13 ;
  erreur : contour 2 px `--color-status-error-icon` et message 12 px avec pictogramme.
- **Carte** : fond carte, contour 1 px séparateur, rayon 21, ombre 1 ; cliquable : ombre 2 et contour fort au survol.
- **Onglets segmentés** : conteneur surface secondaire, marge 4 px, rayon 13–16, onglet 40 px, actif sur carte + ombre 1.
- **Tableau** : en-tête sur surface secondaire, 12 px 600 ; lignes 44–56 px ; nombres alignés à droite.
- **Modale** : 560 px (880 large), rayon 28, fond overlay, ombre 3, voile `--color-bg-scrim` flouté 8 px ;
  pied sur surface secondaire, actions à droite ; Échap, voile et croix ferment ; focus piégé.
- **Bandeau** : 72 px, fond `--color-bg-header`, filet bas ; logo horizontal 30 px ; sélecteur de module 44 px.
- **Pastille de statut** : 25–26 px, rayon 999, pictogramme 14 px, libellé 12 px 600, couleurs de statut.

## Fiche collaborateur dans l’Annuaire (maquette validée le 22/11/2026)

- **Annuaire — « profil »** (`renderDirectoryProfile`, `core-rh.js`) : trouver et situer une personne.
  Liste et fiche en 50/50 ; en vue Liste, la colonne E-mail est retirée (l’e-mail reste dans la fiche et en vue
  Cartes). Bouton « Agrandir » en option. Bandeau vert bleuté ; onglets Profil (coordonnées professionnelles,
  compétences, formation pour le RH et le manager direct, vie d’équipe), Équipe (ligne hiérarchique, équipe directe,
  collègues) et Suivi (parcours d’arrivée, objectifs : manager direct et RH). Aucun bouton qui dépende d’une
  messagerie ou d’un téléphone : seule la carte de contact (.vcf) se télécharge.
- **Administration du personnel** : la fiche habituelle (Identité, Contrat et rattachement, Objectifs, Documents,
  Historique, « Modifier la fiche ») reste le dossier administratif. Depuis l’annuaire, « Ouvrir le dossier
  administratif » y mène (RH et manager direct) ; les anciens liens vers les rubriques administratives de l’annuaire
  (`section=identity|contract|documents`) y sont redirigés.

## Studio avatar (Mon espace, maquette validée le 24/11/2026)

- **Dessin** : `avatar-art.js` dessine le personnage en buste (grille 200 × 200, aplats au trait naïf).
  `avatar.js` garde les fonctions publiques (`avatarSvg`, `loadAvatar`, `saveAvatar`, `defaultAvatar`,
  `openAvatarStudio`) utilisées par le bandeau, Mon espace, l’annuaire, l’organigramme et la recherche.
- **Choix 100 % graphiques** : aucun libellé dans les options (ni noms de looks, ni traits, ni phrase) ;
  les noms restent pour les lecteurs d’écran et en infobulle sur les icônes. Studio en trois zones :
  scène (dé, annuler, rétablir, avatar par défaut, comparaison côte à côte), menu de 12 icônes,
  vignettes zoomées et palettes.
- **Stockage**. Un compte connecté attend la confirmation du serveur, qui conserve les choix par
  collaborateur. La démo hors bac à sable et le mode « en tant que » conservent les choix sur
  l’appareil sous `synapse-avatar-<id>` (format v2). L’ancien format reste lisible et les valeurs
  inconnues reprennent le défaut stable du matricule.
- [Maquette de référence](../docs/maquettes/studio-avatar-vf.html) et [maquette des ajouts](../docs/maquettes/studio-avatar-ajouts.html).

## Vérification d’une évolution visuelle

Vérifier chaque écran dans les deux thèmes (aucun fond blanc résiduel ni texte illisible en sombre), aux largeurs
1440 px et 390 px, au clavier (focus visible), puis lancer `npm test`.
