// F2 · Proposer une compétence.
// Le salarié propose une compétence acquise ; son manager direct (ou le service RH s'il n'a pas
// de manager) la valide ; elle rejoint alors ses « compétences clés » (annuaire, entretien).
import { readFile, writeFile, rename, unlink, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { dataFile, runtimeDirectory } from './core-data.mjs';
import { canLogin, isFormer } from './staff-policy.mjs';

const FILE = path.resolve(runtimeDirectory, 'competences-propositions.json');
export const SKILL_MAX_LENGTH = 60;

const fail = (code, error) => ({ code, error });
const normalize = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLocaleLowerCase('fr-FR');
const skillsOf = person => String(person?.competences_cles || '').split('|').map(item => item.trim()).filter(Boolean);
const fullName = person => [person?.prenom, person?.nom].filter(Boolean).join(' ');

// Référentiel et propositions : fichiers en local, Supabase sur Vercel (roster-store.mjs).
const store = () => import('./roster-store.mjs');
const loadData = async () => (await store()).readRoster();
const loadProposals = async () => (await store()).loadJsonStore(FILE, []);
const saveProposals = async items => (await store()).saveJsonStore(FILE, items);

/** Qui valide : le manager direct actif, sinon le service RH. */
function reviewerOf(person, data) {
  const manager = data.collaborateurs.find(item => item.id === person.id_manager);
  return manager && canLogin(manager) && !isFormer(manager) ? manager : null;
}

function canReview(user, proposal, data) {
  if (user.role === 'RH_ADMIN') return true;
  const person = data.collaborateurs.find(item => item.id === proposal.empId);
  return Boolean(person) && person.id_manager === user.id && user.id !== proposal.empId;
}

export function cleanSkill(value) {
  const skill = String(value || '').replace(/[|\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim();
  if (skill.length < 2 || skill.length > SKILL_MAX_LENGTH) return null;
  return skill;
}

export async function proposeSkill({ userId, skill, comment }) {
  const data = await loadData();
  const user = data.collaborateurs.find(item => item.id === userId);
  if (!user || !canLogin(user) || isFormer(user)) return fail(403, 'Compte indisponible.');
  const value = cleanSkill(skill);
  if (!value) return fail(400, `Indiquez une compétence de 2 à ${SKILL_MAX_LENGTH} caractères.`);
  if (skillsOf(user).some(item => normalize(item) === normalize(value))) return fail(409, 'Cette compétence figure déjà dans votre profil.');
  const proposals = await loadProposals();
  if (proposals.some(item => item.empId === user.id && item.status === 'pending' && normalize(item.skill) === normalize(value))) {
    return fail(409, 'Cette compétence est déjà en attente de validation.');
  }
  const reviewer = reviewerOf(user, data);
  const proposal = {
    id: `CMP-${Date.now()}-${randomUUID().slice(0, 6)}`,
    empId: user.id,
    empName: fullName(user),
    skill: value,
    comment: typeof comment === 'string' ? comment.trim().slice(0, 300) : '',
    reviewerId: reviewer?.id || null,
    reviewerName: reviewer ? fullName(reviewer) : 'Service RH',
    status: 'pending',
    submittedDate: new Date().toISOString(),
  };
  proposals.unshift(proposal);
  if (proposals.length > 500) proposals.length = 500;
  await saveProposals(proposals);
  return { success: true, proposal };
}

/** Mes propositions, celles de mon équipe directe à valider ; tout pour le service RH. */
export async function listSkillProposals({ userId }) {
  const data = await loadData();
  const user = data.collaborateurs.find(item => item.id === userId);
  if (!user) return fail(403, 'Compte indisponible.');
  const proposals = await loadProposals();
  return {
    mine: proposals.filter(item => item.empId === user.id),
    toReview: proposals.filter(item => item.status === 'pending' && item.empId !== user.id && canReview(user, item, data)),
  };
}

export async function reviewSkillProposal({ userId, id, decision, message }) {
  if (!['approved', 'rejected'].includes(decision)) return fail(400, 'Décision invalide.');
  const note = typeof message === 'string' ? message.trim().slice(0, 300) : '';
  if (decision === 'rejected' && !note) return fail(400, 'Indiquez le motif du refus.');
  const { rosterFromSupabase, readRosterForWrite, writeRoster } = await store();
  const inSupabase = rosterFromSupabase();
  // Supabase (Vercel) : pas de fichier verrou (disque en lecture seule).
  const lock = inSupabase ? null : `${dataFile}.profile.lock`;
  if (lock) {
    try { await writeFile(lock, '', { flag: 'wx', mode: 0o600 }); }
    catch (error) { if (error.code === 'EEXIST') return fail(409, 'Une modification est en cours. Réessayez.'); throw error; }
  }
  let temporary = null;
  try {
    const data = inSupabase ? await readRosterForWrite() : JSON.parse(await readFile(dataFile, 'utf8'));
    const user = data.collaborateurs.find(item => item.id === userId);
    if (!user || !canLogin(user)) return fail(403, 'Compte indisponible.');
    const proposals = await loadProposals();
    const proposal = proposals.find(item => item.id === id);
    if (!proposal) return fail(404, 'Proposition introuvable.');
    if (proposal.status !== 'pending') return fail(409, 'Cette proposition a déjà été traitée.');
    if (proposal.empId === user.id || !canReview(user, proposal, data)) return fail(403, 'Validation réservée au manager direct ou au service RH.');
    if (decision === 'approved') {
      const person = data.collaborateurs.find(item => item.id === proposal.empId);
      if (!person) return fail(404, 'Collaborateur introuvable.');
      const skills = skillsOf(person);
      if (!skills.some(item => normalize(item) === normalize(proposal.skill))) {
        person.competences_cles = [...skills, proposal.skill].join('|');
        if (inSupabase) await writeRoster(data);
        else {
          temporary = `${dataFile}.${randomUUID()}`;
          await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
          await rename(temporary, dataFile);
          temporary = null;
        }
      }
    }
    Object.assign(proposal, { status: decision, reviewedBy: user.id, reviewedByName: fullName(user), reviewedDate: new Date().toISOString(), reviewMessage: note });
    await saveProposals(proposals);
    return { success: true, proposal };
  } finally {
    if (temporary) await unlink(temporary).catch(() => {});
    if (lock) await unlink(lock).catch(() => {});
  }
}
