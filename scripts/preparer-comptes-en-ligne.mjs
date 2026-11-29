// Comptes de connexion de la version en ligne (Vercel) : adresse professionnelle + mot de passe du
// fichier collaborateurs (Google Sheet « Fichier collaborateurs SYNAPSE », colonne mot_de_passe).
//
// Le fichier produit, data/comptes-connexion.json, ne contient que des EMPREINTES bcrypt (jamais les
// mots de passe). Il est joint au serveur sur Vercel et n'est jamais servi au navigateur (dossier data/).
// À relancer si les mots de passe du fichier collaborateurs changent :
//   node scripts/preparer-comptes-en-ligne.mjs [data/adp-demo/collaborateurs.csv]
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { parseCSV } from '../import-api.mjs';

const source = process.argv[2] || fileURLToPath(new URL('../data/adp-demo/collaborateurs.csv', import.meta.url));
const target = fileURLToPath(new URL('../data/comptes-connexion.json', import.meta.url));
const [headers, ...rows] = parseCSV((await readFile(source, 'utf8')).replace(/^﻿/, ''));
const column = name => headers.indexOf(name);
for (const name of ['id_collaborateur', 'email', 'mot_de_passe']) if (column(name) < 0) throw new Error('Colonne absente : ' + name);
const accounts = [];
for (const row of rows.filter(row => row.some(Boolean))) {
  const id = row[column('id_collaborateur')].trim(), email = row[column('email')].trim().toLowerCase(), password = row[column('mot_de_passe')];
  if (!id || !email.includes('@') || !password || password.length < 12) throw new Error(`Ligne ${id || '?'} : identifiant, e-mail ou mot de passe (12 caractères minimum) manquant.`);
  // Coût 8 : comptes fictifs de démonstration, vérification rapide à chaque connexion.
  accounts.push({ id, email, hash: await bcrypt.hash(password, 8) });
}
if (new Set(accounts.map(a => a.email)).size !== accounts.length) throw new Error('Adresses e-mail en double.');
await writeFile(target, JSON.stringify(accounts) + '\n', { mode: 0o644 });
console.log(`${accounts.length} comptes préparés dans data/comptes-connexion.json (empreintes seulement).`);
