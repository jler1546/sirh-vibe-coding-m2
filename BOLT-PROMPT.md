# Texte à copier dans Bolt après import du dépôt

Reprends ce projet Synapse 360, direction « Bleu brume & sable ».
Lis README.md, design/tokens.json et data/demo.json avant toute modification.
Compare l’interface à design/reference.png, qui représente la direction graphique validée.

Lance d’abord npm run dev et vérifie les pages index.html et accueil.html.
Ce projet utilise HTML/CSS/JavaScript et un petit serveur Node sans dépendances.
Conserve cette base pour cette étape. Ne change pas le framework sans me le proposer.

Préserve le style validé : fond blanc cassé chaud #FAF8F3, surfaces blanches,
bleu brume #E2ECED, boutons bleu ardoise #627F83 et touches de sable #EEE2CA.
Typographie sans empattement, cartes arrondies, bordures fines, ombres discrètes,
icônes linéaires, bandeau supérieur et navigation à gauche sur ordinateur.
Ne transforme pas le portail en page marketing.

Garde les deux écrans : connexion et accueil Responsable RH.
Garde les six accès : Accueil, Mon dossier, Collaborateurs, Socle GTA,
Entretiens et performance, ADP (Administration du personnel).
Le Socle GTA est obligatoire. Les modules Entretiens et ADP sont présentés
« À venir · Étape 2 », comme dans la référence ; ce sont des états de maquette.

Les données de data/demo.json sont toutes fictives. Les quatre lignes sont un aperçu,
pas les 128 dossiers du KPI. Les boutons de module sont des démonstrations.
N’ajoute aucune vraie donnée salarié à GitHub.
Ne configure pas de base, d’authentification réelle ou de connexion Microsoft à cette étape.
Ne traite pas le formulaire de démo comme une authentification sécurisée.

Vérifie le rendu ordinateur et mobile, le parcours de démo connexion → accueil,
la visibilité du mot de passe, la navigation Collaborateurs et les états verrouillés.
Corrige les éventuels débordements sans modifier la palette ni la structure.
Indique ensuite ce qui fonctionne et ce qui reste à développer.

## Navigation actuelle

Le menu validé est défini dans `navigation.js` : Accueil, Mon espace, Tableau de bord, Collaborateurs, Temps & activités, Entretiens & performance et Administration du personnel. Paramétrage est séparé. Réutilise ce catalogue pour toute évolution de navigation ; `data/demo.json` contient les données d’aperçu, pas les définitions du menu. Les vues Collaborateurs, Tableau de bord et ADP partagent `core-rh.html` avec le paramètre `view`. Les pages GTA et Entretiens présentent les rubriques dont les fonctions métier restent à construire.
