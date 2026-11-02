# Synapse 360 — Bleu brume & sable

Kit de reprise de la proposition 4 : une page de connexion et un accueil Responsable RH.
Les interfaces sont reconstruites en code à partir de l’image ; ce n’est pas une extraction
de fichiers sources existants, ni une reproduction pixel pour pixel.

## Contenu et rôle des fichiers

| Fichier | Utilité |
| --- | --- |
| `design/reference.png` | Visuel original validé, connexion + accueil |
| `design/tokens.json` | Couleurs, typographie, espacements, arrondis et ombres |
| `design/palette.csv` | Palette ouvrable dans un tableur |
| `design/logo.svg` | Symbole à quatre carrés, reconstruit en vectoriel |
| `index.html` | Page de connexion de démonstration |
| `accueil.html` | Structure de l’accueil Responsable RH |
| `styles.css` | Styles réutilisables et adaptations mobile |
| `app.js` | Icônes et interactions de démonstration |
| `data/demo.json` | Source des KPI, collaborateurs et accès |
| `data/collaborateurs.csv` | Export des quatre collaborateurs fictifs |
| `data/modules.csv` | Export de la liste des accès et de leurs états |
| `BOLT-PROMPT.md` | Texte à copier dans Bolt après import |
| `server.mjs`, `package.json` | Démarrage local ou dans Bolt |

Les valeurs de couleurs et dimensions sont des choix de conception reconstruits.
La police proposée est Segoe UI avec repli system-ui, sans fichier de police externe.
Pour modifier la palette, mettre à jour les variables au début de `styles.css`
et les mêmes valeurs dans `design/tokens.json`. Les CSV sont des exports ponctuels :
modifier `data/demo.json` pour changer le contenu affiché par le prototype.

## Prévisualiser sur son ordinateur

Avec Node.js 20 ou plus récent installé, ouvrir un terminal dans ce dossier :

```sh
npm run dev
```

Ouvrir `http://localhost:5173`. Aucun paquet à installer.
Cliquer sur « Se connecter · Démo » sans remplir les champs pour voir l’accueil.
Ne pas ouvrir directement les HTML en double-cliquant : l’accueil charge un JSON
et doit être servi par le serveur local. Arrêter avec Ctrl+C.

## Stocker sur GitHub, sans terminal

1. Extraire l’archive ZIP sur son ordinateur.
2. Sur https://github.com/new, créer un dépôt nommé `synapse360-sirh`.
   Choisir **Private** pour garder ce travail dans son espace.
   Ajouter un README initial pour pouvoir utiliser le bouton Add file.
3. Dans le dépôt, cliquer **Add file → Upload files**.
4. Depuis l’Explorateur Windows, ouvrir le dossier extrait `synapse360-bleu-brume`.
   Glisser **son contenu** (fichiers et sous-dossiers `design` et `data`) dans GitHub.
   Ne pas glisser seulement le ZIP ou le dossier parent : `package.json` doit être
   directement visible à la racine du dépôt.
5. Valider avec le message « Ajout du prototype Synapse 360 — Bleu brume & sable »
   et le bouton de validation proposé par GitHub.
6. Vérifier la présence de `package.json`, `index.html`, `accueil.html`, `styles.css`,
   `app.js`, `server.mjs`, `README.md`, `BOLT-PROMPT.md`, `design/` et `data/`.

GitHub conserve ici les fichiers et leur historique. Cette opération n’héberge pas
automatiquement une application consultable par les salariés.

## Importer le même projet dans Bolt

1. Sur https://bolt.new, depuis l’accueil, cliquer **GitHub** sous la zone de conversation.
2. Connecter son compte GitHub si nécessaire. Si une installation de l’application
   Bolt/StackBlitz est proposée, autoriser uniquement le dépôt souhaité.
3. Choisir `synapse360-sirh` dans la liste, ou **Import from URL** et coller
   `https://github.com/TON-COMPTE/synapse360-sirh` (remplacer TON-COMPTE).
4. Cliquer **Choose this repository**. Bolt crée un projet à partir du dépôt.
5. Copier le contenu de `BOLT-PROMPT.md` dans la conversation Bolt.
6. Vérifier l’aperçu de la connexion, puis de l’accueil. La commande est `npm run dev`.
7. Après modification, vérifier dans l’icône GitHub en haut à droite que l’état est
   **Synced to GitHub**. Le dépôt reste la copie versionnée du code du projet Bolt.

Parcours conseillé : fichiers locaux → GitHub → import dans Bolt → modifications synchronisées.
Il n’est pas nécessaire de créer deux copies manuelles indépendantes.
L’import dans Bolt crée un nouveau projet ; pour un projet Bolt déjà existant,
ce kit doit être intégré en tenant compte de sa structure actuelle.

## Périmètre du prototype

- La connexion mène à l’accueil sans vérifier de compte. Aucun identifiant n’est lu,
  stocké ou envoyé par le code de démonstration. Le bouton Microsoft est illustratif.
- Les KPI sont des exemples ; les quatre collaborateurs ne constituent qu’un aperçu fictif.
- Le Socle GTA est requis dans le périmètre produit, mais son traitement métier reste à construire.
- Entretiens et performance et ADP portent l’état « À venir · Étape 2 » repris du visuel.
- Aucune base de données, gestion de rôles réelle, API RH ou authentification n’est fournie.
- GitHub doit recevoir le code, les références et les données fictives du kit.
  Les futures données réelles des salariés iront dans une base dédiée, avec des accès adaptés.

## Vérification de cette livraison

La syntaxe JavaScript et le format des JSON ont été vérifiés. Le démarrage Node a été
vérifié. La prévisualisation HTTP/navigateur n’a pas pu être validée dans l’environnement
de création, qui bloque les connexions locales ; le rendu et les interactions doivent
donc être contrôlés dans l’aperçu Bolt avant utilisation. Cette livraison n’a pas été
publiée sur GitHub ou Bolt.

## Documentation officielle consultée le 2 novembre 2026

- Créer un dépôt : https://docs.github.com/en/get-started/start-your-journey/creating-a-repository-for-your-project-on-github
- Envoyer les fichiers : https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository
- Import et synchronisation Bolt/GitHub : https://support.bolt.new/integrations/git
