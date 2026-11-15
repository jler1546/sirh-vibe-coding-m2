import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { teamIds, isFormer } from './staff-policy.mjs';

const reviewsFile = fileURLToPath(new URL('./data/.performance-reviews.json', import.meta.url));
const potentielFile = fileURLToPath(new URL('./data/.performance-potentiels.json', import.meta.url));

async function ensureFile(filePath, initial) {
  try { await readFile(filePath, 'utf8'); }
  catch (error) {
    if (error.code === 'ENOENT') {
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, JSON.stringify(initial, null, 2), 'utf8');
    } else throw error;
  }
}

async function loadReviews() {
  await ensureFile(reviewsFile, { reviews: [] });
  try { return JSON.parse(await readFile(reviewsFile, 'utf8')); }
  catch { return { reviews: [] }; }
}

async function loadPotentiels() {
  await ensureFile(potentielFile, { potentiels: {} });
  try { return JSON.parse(await readFile(potentielFile, 'utf8')); }
  catch { return { potentiels: {} }; }
}

function latestReview(reviews) {
  return reviews.sort((a, b) => (b.date_entretien || '').localeCompare(a.date_entretien || ''))[0] || null;
}

function performanceBucket(noteGlobale) {
  if (noteGlobale === null || noteGlobale === undefined) return null;
  if (noteGlobale >= 16) return 2;
  if (noteGlobale >= 11) return 1;
  return 0;
}

export async function getTeamReviews(manager, data) {
  if (manager.role !== 'MANAGER' && manager.role !== 'RH_ADMIN') {
    return { error: 'Accès réservé aux managers et aux RH.', code: 403 };
  }

  const reviewStore = await loadReviews();
  const potentielStore = await loadPotentiels();

  const scopedIds = teamIds(manager.id, data.collaborateurs);
  const byEmployee = {};
  for (const review of reviewStore.reviews) {
    if (!scopedIds.has(review.empId)) continue;
    if (!byEmployee[review.empId]) byEmployee[review.empId] = [];
    byEmployee[review.empId].push(review);
  }

  const employees = data.collaborateurs
    .filter(emp => scopedIds.has(emp.id) && emp.id !== manager.id && !isFormer(emp))
    .map(emp => {
      const reviews = (byEmployee[emp.id] || [])
        .sort((a, b) => (b.date_entretien || '').localeCompare(a.date_entretien || ''))
        .slice(0, 3);
      const latest = latestReview(reviews);
      const potentiel = potentielStore.potentiels[emp.id] ?? null;
      const perfBucket = latest ? performanceBucket(latest.note_globale) : null;
      return {
        id: emp.id,
        nom: emp.nom,
        prenom: emp.prenom,
        intitule_poste: emp.intitule_poste,
        code_service: emp.code_service,
        competences_cles: emp.competences_cles || '',
        potentiel,
        performance: latest ? latest.note_globale : null,
        perfBucket,
        box: potentiel !== null && perfBucket !== null ? { row: 2 - (potentiel - 1), col: perfBucket } : null,
        reviews
      };
    });

  const services = {};
  for (const emp of employees) {
    if (emp.code_service && !services[emp.code_service]) {
      services[emp.code_service] = data.services?.[emp.code_service] || emp.code_service;
    }
  }

  return { team: employees, services };
}
