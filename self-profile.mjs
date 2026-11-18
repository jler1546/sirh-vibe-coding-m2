import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataFile } from './core-data.mjs';
import { canLogin } from './staff-policy.mjs';
import { parseCSV, rowsToCSV } from './import-api.mjs';

const reject = (status, message) => Object.assign(new Error(message), { status });
async function updateProfile(userId, targetId, fields, requireSelf) {
  if (!targetId || (requireSelf && targetId !== userId)) throw reject(403, 'Vous pouvez modifier uniquement vos propres informations.');
  const allowed = ['nom', 'prenom', 'email', 'date_naissance',
    'telephone_professionnel', 'email_personnel', 'telephone_personnel',
    'adresse_personnelle', 'code_postal_personnel', 'ville_personnelle', 'pays_personnel'];
  if (!fields || typeof fields !== 'object' || Array.isArray(fields) || Object.keys(fields).some(key => !allowed.includes(key))) throw reject(400, 'Champ personnel non autorisé.');
  const values = {};
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value !== 'string' || value.length > 200) throw reject(400, 'Valeur personnelle invalide.');
    values[key] = value.trim();
  }
  for (const key of ['nom', 'prenom']) if (key in values && !values[key]) throw reject(400, 'Le nom et le prénom sont obligatoires.');
  if ('email' in values) {
    values.email = values.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) throw reject(400, 'Adresse e-mail invalide.');
  }
  if (values.date_naissance) {
    const date = new Date(values.date_naissance + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date_naissance) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== values.date_naissance || values.date_naissance > new Date().toISOString().slice(0,10)) throw reject(400, 'Date de naissance invalide.');
  }
  if (values.email_personnel && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email_personnel)) throw reject(400, 'Adresse e-mail personnelle invalide.');
  if (values.telephone_professionnel && !/^[\d\s+().-]{4,20}$/.test(values.telephone_professionnel)) throw reject(400, 'Téléphone professionnel invalide.');
  if (values.telephone_personnel && !/^[\d\s+().-]{4,20}$/.test(values.telephone_personnel)) throw reject(400, 'Téléphone personnel invalide.');
  if (values.code_postal_personnel && !/^[\dA-Za-z\s-]{2,10}$/.test(values.code_postal_personnel)) throw reject(400, 'Code postal personnel invalide.');
  const lock = dataFile + '.profile.lock';
  try { await writeFile(lock, '', { flag: 'wx', mode: 0o600 }); }
  catch (error) { if (error.code === 'EEXIST') throw reject(409, 'Une modification est en cours. Réessayez.'); throw error; }
  const updates = [], temporaries = [], applied = [];
  try {
    const original = await readFile(dataFile, 'utf8');
    const data = JSON.parse(original);
    const actor = data.collaborateurs.find(person => person.id === userId);
    const user = data.collaborateurs.find(person => person.id === targetId);
    if (!canLogin(actor) || actor.role !== 'RH_ADMIN') throw reject(403, 'Modification réservée au service RH.');
    if (!canLogin(user)) throw reject(403, 'Compte collaborateur indisponible.');
    const emailChanged = values.email && values.email !== user.email?.toLowerCase();
    if (emailChanged && data.collaborateurs.some(person => person.id !== userId && person.email?.toLowerCase() === values.email)) throw reject(409, 'Cette adresse e-mail est déjà utilisée.');
    if (emailChanged) {
      const accountsFile = process.env.SYNAPSE_ACCOUNTS_FILE ? resolve(process.env.SYNAPSE_ACCOUNTS_FILE) : fileURLToPath(new URL('./.core-accounts.json', import.meta.url));
      let originalAccounts;
      try { originalAccounts = await readFile(accountsFile, 'utf8'); } catch { throw reject(503, 'Les comptes sont indisponibles ; adresse e-mail non modifiée.'); }
      const accounts = JSON.parse(originalAccounts);
      const account = accounts.find(item => item.id === userId);
      if (!account) throw reject(409, 'Compte de connexion introuvable.');
      if (accounts.some(item => item.id !== userId && item.email?.toLowerCase() === values.email)) throw reject(409, 'Cette adresse e-mail est déjà utilisée.');
      account.email = values.email;
      updates.push({ file: accountsFile, old: originalAccounts, content: JSON.stringify(accounts,null,2)+'\n' });
      const credentialsFile = resolve(dirname(accountsFile), '.core-credentials.csv');
      try {
        const content = await readFile(credentialsFile,'utf8');const [headers,...rows] = parseCSV(content);
        const id = headers.indexOf('id_collaborateur'), email = headers.indexOf('email');
        if (id>=0 && email>=0) {
          for (const row of rows) if (row[id] === userId) row[email] = values.email;
          updates.push({ file: credentialsFile, old: content, content: rowsToCSV(rows.map(row=>Object.fromEntries(headers.map((h,i)=>[h,row[i]]))), headers) });
        }
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    Object.assign(user, values, {
      adminUpdatedAt: new Date().toISOString(),
      adminUpdatedBy: { id: actor.id, name: [actor.prenom, actor.nom].filter(Boolean).join(' ') }
    });
    updates.push({ file: dataFile, old: original, content: JSON.stringify(data,null,2)+'\n' });
    // Préparer tous les fichiers avant de remplacer les originaux.
    for (const update of updates) { update.temp=update.file+'.'+randomUUID();temporaries.push(update.temp);await writeFile(update.temp,update.content,{flag:'wx',mode:0o600}); }
    try { for (const update of updates) { await rename(update.temp,update.file);applied.push(update); } }
    catch (error) { for (const update of applied.reverse()) await writeFile(update.file,update.old,'utf8'); throw error; }
    return { success: true, id: user.id, email: user.email };
  } finally {
    for (const temporary of temporaries) await unlink(temporary).catch(()=>{});
    await unlink(lock).catch(()=>{});
  }
}

export async function updateOwnProfile(userId, targetId, fields) {
  return updateProfile(userId, targetId || userId, fields, true);
}

export async function applyReviewedProfile(userId, targetId, fields) {
  return updateProfile(userId, targetId, fields, false);
}
