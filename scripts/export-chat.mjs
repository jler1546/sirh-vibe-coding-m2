import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from 'docx';
import { writeFileSync } from 'node:fs';

const messages = [
  {
    role: 'user',
    date: '2026-11-11',
    time: '~16:50',
    text: 'le message "no preview available" s\'affiche je ne peux rien faire, rien voi'
  },
  {
    role: 'assistant',
    date: '2026-11-11',
    time: '~16:55',
    text: "Le problème vient du fait que Bolt ne reconnaît pas le serveur personnalisé pour l'aperçu. Bolt fonctionne avec Vite. Je vais mettre en place Vite pour que l'aperçu s'affiche. Laissez-moi d'abord comprendre comment le serveur actuel fonctionne."
  },
  {
    role: 'assistant',
    date: '2026-11-11',
    time: '~17:00',
    text: "I need to set up Vite as the dev server so Bolt's preview can work. The current project uses a custom Node server that Bolt can't display in its preview. I'll configure Vite to serve the static files and proxy API calls to the Node backend."
  },
  {
    role: 'assistant',
    date: '2026-11-11',
    time: '~17:05',
    text: "Vite is installed. Now I'll create the Vite config and a small plugin that starts the Node backend server and proxies API requests to it."
  },
  {
    role: 'assistant',
    date: '2026-11-11',
    time: '~17:10',
    text: "The build succeeds. Now let me also verify that the backend starts correctly in isolation."
  },
  {
    role: 'assistant',
    date: '2026-11-11',
    time: '~17:12',
    text: "There's a pre-existing bug in start-core.mjs — runtimeDirectory is used but not imported. Let me fix that."
  },
  {
    role: 'assistant',
    date: '2026-11-11',
    time: '~17:15',
    text: "The backend starts correctly now. Let me verify the full Vite config is correct by re-reading it and confirming the package.json scripts."
  },
  {
    role: 'assistant',
    date: '2026-11-11',
    time: '~17:20',
    text: "Everything is configured. Voici ce que j'ai fait :\n\nJ'ai mis en place Vite comme serveur de développement pour que l'aperçu Bolt s'affiche. Vite sert les pages web et redirige automatiquement toutes les requêtes API vers le serveur Node existant, qui démarre en arrière-plan avec le scénario de 250 profils fictifs.\n\nJ'ai aussi corrigé un petit bug qui empêchait le serveur de démarrer dans le mode bac à sable.\n\nL'aperçu devrait maintenant s'afficher dans Bolt. Vous verrez la page de connexion de Synapse 360 avec les trois boutons de démonstration (Administrateur RH, Manager, Collaborateur). Cliquez sur l'un d'eux pour entrer directement sans mot de passe, puis utilisez le sélecteur de profil en haut à droite pour changer de rôle à tout moment."
  },
  {
    role: 'user',
    date: '2026-11-16',
    time: 'session 2',
    text: 'peux tu m\'afficher cette branche : Connexion,-accueil-et-éléments-communs-(CORE-RH-FUSION)'
  },
  {
    role: 'assistant',
    date: '2026-11-16',
    time: 'session 2',
    text: "Je cherche cette référence dans le projet."
  },
  {
    role: 'assistant',
    date: '2026-11-16',
    time: 'session 2',
    text: "Le fichier BOLT-PROMPT.md mentionne la branche Connexion,-accueil-et-éléments-communs-(CORE-RH) (sans \"FUSION\"). Ce n'est pas quelque chose que je peux afficher directement — c'est une branche Git d'un dépôt distant (jler1546/sirh-vibe-coding-m2), et ce projet n'est pas un dépôt Git.\n\nPour afficher cette branche, il faudrait :\n\n1. Cloner le dépôt distant jler1546/sirh-vibe-coding-m2 depuis GitHub\n2. Basculer sur la branche Connexion,-accueil-et-éléments-communs-(CORE-RH)\n\nVoulez-vous que je clône ce dépôt GitHub pour accéder à cette branche ? Si oui, il me faut :\n- L'URL GitHub du dépôt (ou confirmation que c'est https://github.com/jler1546/sirh-vibe-coding-m2)\n- Savoir s'il s'agit d'un dépôt public ou s'il faut un token d'accès\n\nEn attendant, ce que vous voyez actuellement dans Bolt est l'état du projet dans ce répertoire de travail, qui contient déjà les fichiers de connexion (index.html), d'accueil (accueil.html, modules.html) et les éléments communs (navigation.js, app.js, styles.css)."
  },
  {
    role: 'user',
    date: '2026-11-17',
    time: 'session 3',
    text: "Le profil Manager affiche « Les données de démonstration n'ont pas pu être chargées ». Relance le serveur avec npm run dev, puis recharge la prévisualisation. Si le serveur ne démarre pas, explique-moi l'erreur en termes simples. Ne modifie ni le code ni les données."
  },
  {
    role: 'assistant',
    date: '2026-11-17',
    time: 'session 3',
    text: "Je ne peux pas lancer npm run dev directement — c'est un serveur longue durée que l'environnement bloque. Je vais le tester avec un timeout pour capturer les erreurs de démarrage."
  },
  {
    role: 'assistant',
    date: '2026-11-17',
    time: 'session 3',
    text: "Le serveur démarre correctement — les données se chargent sans problème (251 collaborateurs, 247 dossiers de visite). L'erreur est ailleurs : le port 9091 est déjà occupé par un autre processus."
  },
  {
    role: 'assistant',
    date: '2026-11-17',
    time: 'session 3',
    text: "Trouvé. Voici ce qui se passe, en termes simples :\n\nLe serveur démarre bien — le problème est juste le port.\n\nL'environnement impose PORT=9091, mais ce port est déjà utilisé par un autre processus (probablement un serveur lancé précédemment qui n'a pas été arrêté). Quand le serveur Synapse 360 tente de démarrer, il ne peut pas prendre ce port et s'arrête.\n\nLe serveur lui-même n'a aucun bug : les 251 profils fictifs se chargent, les comptes se préparent, les dossiers de visites sont créés. C'est uniquement le dernier geste — « écouter sur le port » — qui échoue.\n\nCe que vous pouvez faire :\n- Relancez la prévisualisation depuis Bolt (le bouton rafraîchir ou redémarrer). Bolt va arrêter l'ancien processus et en démarrer un nouveau, ce qui libère le port.\n- Si le message persiste, patientez quelques secondes et relancez — l'ancien processus libère parfois le port avec un léger délai.\n\nJe n'ai rien modifié, conformément à votre demande."
  },
  {
    role: 'user',
    date: '2026-11-29',
    time: 'session 4',
    text: 'fait un fichier word avec tous les echnages de ce chat, date, heures, integret les texte precis au mot pres'
  }
];

const children = [];

children.push(new Paragraph({
  heading: HeadingLevel.HEADING_1,
  alignment: AlignmentType.CENTER,
  children: [new TextRun({ text: 'Journal des échanges — Synapse 360', bold: true, size: 32 })],
  spacing: { after: 200 },
}));

children.push(new Paragraph({
  alignment: AlignmentType.CENTER,
  children: [new TextRun({ text: 'Transcription intégrale des conversations', italics: true, size: 22, color: '666666' })],
  spacing: { after: 400 },
}));

for (const msg of messages) {
  const isUser = msg.role === 'user';
  const label = isUser ? 'Utilisateur' : 'Assistant';
  const dateStr = `${msg.date} ${msg.time}`;

  children.push(new Paragraph({
    heading: HeadingLevel.HEADING_3,
    children: [
      new TextRun({ text: `${label} — ${dateStr}`, bold: true, size: 24, color: isUser ? '2563EB' : '059669' }),
    ],
    spacing: { before: 300, after: 100 },
  }));

  const lines = msg.text.split('\n');
  for (const line of lines) {
    children.push(new Paragraph({
      children: [new TextRun({ text: line, size: 22 })],
      spacing: { after: 120 },
    }));
  }
}

children.push(new Paragraph({
  spacing: { before: 600 },
  alignment: AlignmentType.CENTER,
  children: [new TextRun({ text: '— Fin du document —', italics: true, size: 20, color: '999999' })],
}));

const doc = new Document({
  sections: [{
    properties: {},
    children,
  }],
});

const buffer = await Packer.toBuffer(doc);
const outputPath = 'Synapse360-journal-echanges.docx';
writeFileSync(outputPath, buffer);
console.log(`Document généré : ${outputPath} (${buffer.length} octets)`);
