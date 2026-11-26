# Prompt — Accueil en tuiles : service et manager visibles dans la tuile « Moi »

Branche : `fusion-espace-accueil` (Accueil en tuiles, proposition D).

## Prompt

Reprends Synapse 360 dans le dépôt jler1546/sirh-vibe-coding-m2, sur la branche
`fusion-espace-accueil`. Vérifie que cette branche est sélectionnée avant toute modification.
Ne crée pas de nouvelle branche.

Lis `accueil-tuiles.js`, `accueil-tuiles.css`, `design/CHARTE-UI.md` et `tokens.css`.
Applique la charte « Ardoise et argile » : couleurs par jetons `--color-*` uniquement,
police Instrument Sans, vérification en thème clair et en thème sombre.

### Objectif

Dans l'Accueil en tuiles, la tuile « Moi » (vue réduite) affiche, pour les trois rôles
(collaborateur, manager, administrateur RH), le **service** de la personne connectée et le
**nom de son manager direct**, sans avoir à ouvrir le dossier.

### Contenu attendu

- Un bloc placé sous le nom et le poste, avant la barre « Mon dossier », sur un fond
  légèrement teinté (`--color-bg-surface-secondary`), avec deux lignes :
  - **Service** (icône `briefcase`) : libellé du service (`context.services[code_service]`,
    à défaut `libelle_service` ou `code_service`) ;
  - **Manager** (icône `user`) : petit avatar (22 px) et prénom NOM du manager direct
    (`id_manager`, recherché dans `collaborateurs` puis dans `annuaire`). Le nom est un lien vers
    sa fiche (`core-rh.html?view=collaborateurs&person=<id>`). Sans manager : « Aucun ».
- Balisage en liste de définitions (`<dl>`, `<dt>`, `<dd>`) pour les lecteurs d'écran ;
  noms de personnes marqués `data-i18n-ignore` ; libellés traduits avec `tr()`.
- Aucune donnée codée en dur : uniquement `/api/core/context` (droits vérifiés côté serveur).

### Affichage

- Ordinateur : libellé et valeur sur la même ligne ; un nom trop long est tronqué avec « … ».
- Téléphone (≤ 720 px, tuile en demi-largeur) : la valeur passe sous son libellé et peut
  aller à la ligne, pour que le nom du manager reste lisible.
- La tuile garde sa structure (titre, bouton agrandir, chiffre clé, une action en bas).

### Critères de réussite

- Le service et le manager s'affichent pour un collaborateur, un manager et un administrateur RH.
- Le lien du manager ouvre sa fiche dans l'annuaire ; il est atteignable au clavier, focus visible.
- Rendu vérifié en thèmes clair et sombre, sur ordinateur et sur téléphone.
- `npm test` passe.

Réalise cette tâche, teste les trois rôles, puis indique les fichiers modifiés, les tests
réellement exécutés et les limites restantes.

## Résultat

- Fichiers modifiés : `accueil-tuiles.js` (fonction `moiFacts`, appelée dans le rendu de la
  tuile « Moi »), `accueil-tuiles.css` (styles `.moi-facts`, `.moi-fact`, adaptation téléphone).
- Vérifié dans le navigateur avec les comptes de démonstration :
  collaborateur (service Finance, manager Sophie ROUSSEAU), manager (Finance, Ilyes RAHMANI),
  administrateur RH (Développement RH, Antoine MOREAU) ; thème sombre et largeur 390 px.
