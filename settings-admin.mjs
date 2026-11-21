// Paramètres avancés (Administrateur RH) : effacement RGPD d'un profil et création de services.
// Écrit dans le référentiel de travail (.core-roster.json), jamais dans le CSV source versionné.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { dataFile, runtimeDirectory } from './core-data.mjs';

// Données personnelles effacées lors d'une anonymisation (identité, coordonnées, vie privée).
export const PERSONAL_FIELDS = ['nom', 'prenom', 'email', 'email_personnel', 'telephone_professionnel', 'telephone_personnel',
  'adresse_personnelle', 'code_postal_personnel', 'ville_personnelle', 'pays_personnel', 'date_naissance', 'sexe',
  'photo', 'photoMime', 'avatar_initiales', 'diplome', 'competences_cles', 'documents'];
export const GDPR_REASONS = {
  conservation: 'Fin de la durée de conservation',
  effacement: 'Demande d’effacement de la personne (article 17 du RGPD)',
  doublon: 'Doublon ou fiche créée par erreur',
};
const today = () => new Date().toISOString().slice(0, 10);

async function saveRoster(data) {
  const temp = `${dataFile}.${randomUUID()}`;
  await writeFile(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  await rename(temp, dataFile);
}

// Retire les noms et valeurs de la personne des entrées passées du journal des modifications.
async function scrubJournal(id) {
  const file = path.resolve(runtimeDirectory, 'journal-modifications.jsonl');
  const candidates = existsSync(file) ? [file] : [];
  for (const target of candidates) {
    const lines = (await readFile(target, 'utf8')).split('\n').filter(Boolean);
    const cleaned = lines.map(line => {
      try {
        const entry = JSON.parse(line);
        if (String(entry.targetId) === String(id)) { entry.targetName = 'Profil anonymisé'; entry.changes = (entry.changes || []).map(c => ({ field: c.field, label: c.label, before: '(effacé)', after: '(effacé)' })); entry.summary = ''; }
        if (Array.isArray(entry.changes)) entry.changes = entry.changes.map(c => String(c.personId) === String(id) ? { ...c, personName: 'Profil anonymisé', before: '(effacé)', after: '(effacé)' } : c);
        return JSON.stringify(entry);
      } catch { return line; }
    });
    await writeFile(target, cleaned.join('\n') + '\n', { mode: 0o600 });
  }
}

export async function eraseProfile({ actor, empId, reason, method, confirmName }) {
  if (actor?.role !== 'RH_ADMIN') return { error: 'Réservé à l’administrateur RH.', code: 403 };
  if (!GDPR_REASONS[reason]) return { error: 'Choisissez un motif.', code: 400 };
  if (!['anonymize', 'delete'].includes(method)) return { error: 'Choisissez anonymiser ou supprimer.', code: 400 };
  const data = JSON.parse(await readFile(dataFile, 'utf8'));
  const person = data.collaborateurs.find(p => String(p.id) === String(empId));
  if (!person) return { error: 'Profil introuvable.', code: 404 };
  if (String(person.id) === String(actor.id)) return { error: 'Vous ne pouvez pas effacer votre propre profil.', code: 400 };
  const expected = `${person.prenom} ${person.nom}`.trim().toLocaleLowerCase('fr-FR');
  if (String(confirmName || '').trim().toLocaleLowerCase('fr-FR') !== expected) return { error: 'Recopiez exactement le prénom et le nom pour confirmer.', code: 400 };
  const reports = data.collaborateurs.filter(p => String(p.id_manager) === String(person.id));
  if (method === 'delete' && reports.length) return { error: `Suppression impossible : ${reports.length} personne(s) sont rattachées à ce profil. Changez d’abord leur manager, ou anonymisez.`, code: 409 };
  if (method === 'delete' && !['doublon'].includes(reason)) return { error: 'La suppression définitive est réservée aux doublons : pour les autres motifs, la loi impose de conserver les éléments de paie, donc on anonymise.', code: 400 };
  if (method === 'delete') {
    data.collaborateurs = data.collaborateurs.filter(p => p !== person);
  } else {
    const code = createHash('sha256').update(String(person.id)).digest('hex').slice(0, 6).toUpperCase();
    for (const field of PERSONAL_FIELDS) if (Object.hasOwn(person, field)) person[field] = field === 'documents' ? [] : '';
    Object.assign(person, {
      nom: 'ANONYME', prenom: `Profil ${code}`, statut_collaborateur: 'Anonymisé', compte_actif: 'Non',
      date_sortie: person.date_sortie || today(), motif_sortie: person.motif_sortie || 'Anonymisation RGPD',
      anonymise_le: today(), anonymise_motif: GDPR_REASONS[reason],
    });
  }
  await saveRoster(data);
  await scrubJournal(person.id);
  return { ok: true, method, empId: String(empId), reason: GDPR_REASONS[reason] };
}

export async function createService({ actor, code, label, direction }) {
  if (actor?.role !== 'RH_ADMIN') return { error: 'Réservé à l’administrateur RH.', code: 403 };
  const cleanCode = String(code || '').trim().toUpperCase();
  const cleanLabel = String(label || '').trim();
  if (!/^[A-Z0-9]{2,10}$/.test(cleanCode)) return { error: 'Le code doit faire 2 à 10 lettres ou chiffres, sans espace.', code: 400 };
  if (cleanLabel.length < 3 || cleanLabel.length > 80) return { error: 'Le libellé doit faire entre 3 et 80 caractères.', code: 400 };
  const data = JSON.parse(await readFile(dataFile, 'utf8'));
  data.services ||= {};
  if (data.services[cleanCode]) return { error: 'Ce code de service existe déjà.', code: 409 };
  if (direction && !data.directions?.[direction]) return { error: 'Direction inconnue.', code: 400 };
  data.services[cleanCode] = cleanLabel;
  data.serviceDirections ||= {};
  if (direction) data.serviceDirections[cleanCode] = direction;
  await saveRoster(data);
  return { ok: true, service: { code: cleanCode, label: cleanLabel, direction: direction || null } };
}
