import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { teamIds } from './staff-policy.mjs';

const reviewsFile = fileURLToPath(new URL('./data/.performance-reviews.json', import.meta.url));
const runtimeDir = fileURLToPath(new URL('./data/.core-runtime/', import.meta.url));

async function ensureFile() {
  try { await readFile(reviewsFile, 'utf8'); }
  catch (error) {
    if (error.code === 'ENOENT') {
      await mkdir(path.dirname(reviewsFile), { recursive: true });
      await writeFile(reviewsFile, JSON.stringify({ reviews: [] }, null, 2), 'utf8');
    } else throw error;
  }
}

async function loadReviews() {
  await ensureFile();
  try { return JSON.parse(await readFile(reviewsFile, 'utf8')); }
  catch { return { reviews: [] }; }
}

export async function getTeamReviews(manager, data) {
  if (manager.role !== 'MANAGER' && manager.role !== 'RH_ADMIN') return { error: 'Accès réservé aux managers.', code: 403 };
  const store = await loadReviews();
  const scoped = teamIds(manager.id, data.collaborateurs);
  const byEmployee = {};
  for (const review of store.reviews) {
    if (!scoped.has(review.empId)) continue;
    if (!byEmployee[review.empId]) byEmployee[review.empId] = [];
    byEmployee[review.empId].push(review);
  }
  const result = data.collaborateurs
    .filter(emp => scoped.has(emp.id) && emp.id !== manager.id && !review_isFormer(emp))
    .map(emp => ({
      id: emp.id,
      nom: emp.nom,
      prenom: emp.prenom,
      intitule_poste: emp.intitule_poste,
      code_service: emp.code_service,
      reviews: (byEmployee[emp.id] || [])
        .sort((a, b) => (b.date_entretien || '').localeCompare(a.date_entretien || ''))
        .slice(0, 3)
    }));
  return { team: result };
}

function review_isFormer(person, today = new Date().toISOString().slice(0, 10)) {
  return person?.statut_collaborateur === 'Ancien collaborateur' ||
    Boolean(person?.date_fin_contrat && person.date_fin_contrat < today);
}
