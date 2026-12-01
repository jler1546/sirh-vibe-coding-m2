// Lot 1 (recette import du 01/12/2026) : archivage intermédiaire, anonymisation par généralisation,
// suppression d'une fiche déjà archivée ou anonymisée, durées de conservation et journal pseudonymisé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const actor = { id: '1', prenom: 'Alice', nom: 'Admin', role: 'RH_ADMIN', email: 'alice@example.org' };
const base = { type_contrat: 'CDI', date_embauche: '2018-03-12', code_service: 'PAIE', statut_collaborateur: 'Ancien collaborateur', compte_actif: 'Non' };
const people = [
  { ...actor, statut_collaborateur: 'Courant', compte_actif: 'Oui', code_service: 'PAIE' },
  { ...base, id: '20', prenom: 'Léa', nom: 'Partie', intitule_poste: 'Gestionnaire paie', date_sortie: '2020-06-30', categorie_professionnelle: 'Employé', email: 'lea@example.org', salaire_brut_mensuel: '2500', id_manager: '1', sexe: 'Femme', date_naissance: '1990-04-02' },
  { ...base, id: '21', prenom: 'Marc', nom: 'Futur', intitule_poste: 'Comptable', date_sortie: '2999-01-01' },
  { ...base, id: '22', prenom: 'Zoé', nom: 'Doublon', intitule_poste: 'Assistante paie', statut_collaborateur: 'Courant', compte_actif: 'Oui' },
];

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'synapse-rgpd-archive-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const file of ['settings-admin.mjs', 'rgpd-policy.js', 'rgpd-pseudonym.mjs', 'roster-store.mjs', 'data-source.mjs', 'preview-features.mjs', 'core-data.mjs', 'audit-log.mjs', 'dossier-fields.js', 'server-env.mjs'])
    await copyFile(join(root, file), join(dir, file));
  await mkdir(join(dir, 'data'), { recursive: true });
  const file = join(dir, 'data/.core-roster.json');
  await writeFile(file, JSON.stringify({ services: { PAIE: 'Paie' }, serviceDirections: { PAIE: 'DRH' }, collaborateurs: structuredClone(people) }));
  const settings = await import(join(dir, 'settings-admin.mjs'));
  const audit = await import(join(dir, 'audit-log.mjs'));
  const read = async () => JSON.parse(await readFile(file, 'utf8'));
  return { settings, audit, read };
}

test('RGPD : archivage nominatif, échéance, anonymisation par généralisation puis suppression d’un doublon', async t => {
  const { settings, read } = await setup(t);
  // Méthode et motif doivent correspondre ; archivage refusé avant la sortie réelle.
  assert.equal((await settings.eraseProfile({ actor, empId: '20', reason: 'conservation', method: 'archive', confirmName: 'Léa Partie' })).code, 400);
  assert.equal((await settings.eraseProfile({ actor, empId: '21', reason: 'depart', method: 'archive', confirmName: 'Marc Futur' })).code, 409);
  assert.equal((await settings.eraseProfile({ actor, empId: '22', reason: 'doublon', method: 'anonymize', confirmName: 'Zoé Doublon' })).code, 400);

  // Archivage : données nominatives conservées, statut « Archivé », pas de nouvelle date de sortie.
  const archived = await settings.eraseProfile({ actor, empId: '20', reason: 'depart', method: 'archive', confirmName: 'Léa Partie', notify: false });
  assert.equal(archived.ok, true);
  assert.match(archived.journalSummary, /^Archivage · motif : Départ du collaborateur \(archivage intermédiaire\) · \d+ champs : identité, coordonnées, poste et organisation, contrat, rémunération.* · e-mail envoyé : non$/);
  let lea = (await read()).collaborateurs.find(p => p.id === '20');
  assert.equal(lea.statut_collaborateur, 'Archivé');
  assert.equal(lea.nom, 'Partie');
  assert.equal(lea.salaire_brut_mensuel, '2500');
  assert.equal(lea.date_sortie, '2020-06-30');

  // Échéance : sortie 2020 + 5 ans → arrivée à échéance ; durées paramétrables.
  let overview = settings.gdprOverview(await read(), '2026-12-01');
  assert.deepEqual(overview.due.map(p => [p.id, p.echeance]), [['20', '2025-06-30']]);
  assert.equal((await settings.saveConservation({ actor, values: { paie: 10, contrat: 5 } })).ok, true);
  overview = settings.gdprOverview(await read(), '2026-12-01');
  assert.equal(overview.due.length, 0, 'paie conservée 10 ans : pas encore à échéance');
  assert.equal(overview.profiles.find(p => p.id === '20').echeance, '2030-06-30');
  assert.equal((await settings.saveConservation({ actor, values: { paie: 0, contrat: 5 } })).code, 400);

  // Anonymisation définitive : généralisation (poste → catégorie, service → direction, dates → année), identifiants retirés.
  const anonymized = await settings.eraseProfile({ actor, empId: '20', reason: 'conservation', method: 'anonymize', confirmName: 'Léa Partie' });
  assert.equal(anonymized.ok, true);
  lea = (await read()).collaborateurs.find(p => p.id === '20');
  assert.equal(lea.statut_collaborateur, 'Anonymisé');
  assert.equal(lea.nom, 'ANONYME');
  assert.equal(lea.prenom, anonymized.pseudonym);
  assert.equal(lea.intitule_poste, 'Catégorie : Employé');
  assert.equal(lea.code_service, '');
  assert.equal(lea.code_direction, 'DRH');
  assert.equal(lea.date_sortie, '2020-01-01');
  assert.equal(lea.date_embauche, '2018-01-01');
  for (const field of ['email', 'salaire_brut_mensuel', 'id_manager', 'sexe', 'date_naissance']) assert.equal(lea[field], '', field);

  // Fiche anonymisée : suppression seulement pour un doublon, confirmation par son code.
  assert.equal((await settings.eraseProfile({ actor, empId: '20', reason: 'effacement', method: 'anonymize', confirmName: lea.prenom })).code, 409);
  const deleted = await settings.eraseProfile({ actor, empId: '20', reason: 'doublon', method: 'delete', confirmName: lea.prenom });
  assert.equal(deleted.ok, true);
  const after = await read();
  assert.equal(after.collaborateurs.some(p => p.id === '20'), false);
  assert.equal(after.rgpd.suppressions['20'].code, deleted.pseudonym);
});

test('Journal : code pseudonyme et synthèse lisible, y compris pour les anciennes lignes', async t => {
  const { audit } = await setup(t);
  const data = { collaborateurs: [{ id: '1', prenom: 'Alice', nom: 'Admin' }, { id: '30', prenom: 'Profil ABC123', nom: 'ANONYME', statut_collaborateur: 'Anonymisé' }] };
  const legacy = [
    { id: 'a', type: 'gdpr-erase', targetId: '9903', targetName: null, summary: 'motif : Fin de la durée de conservation · collaborateur non informé par e-mail',
      changes: [{ field: 'nom', before: '(effacé)', after: '(effacé)' }, { field: 'avatar_initiales', before: '(effacé)', after: '(effacé)' }, { field: 'anonymise_le', before: '(effacé)', after: '(effacé)' }, { field: 'email', before: '(effacé)', after: '(effacé)' }] },
    { id: 'b', type: 'profile-hr-edit', targetId: '30', targetName: 'Profil anonymisé', summary: '', changes: [{ field: 'telephone_personnel', label: 'Téléphone personnel', before: '(effacé)', after: '(effacé)' }] },
    { id: 'c', type: 'profile-hr-edit', targetId: '1', targetName: 'Alice Admin', summary: '', changes: [{ field: 'ville_personnelle', label: 'Ville', before: 'Lyon', after: 'Paris' }] },
  ];
  const [erase, edit, kept] = audit.presentJournal(legacy, data);
  assert.match(erase.targetName, /^Profil [0-9A-F]{6}$/, 'fiche supprimée : code pseudonyme');
  assert.equal(erase.summary, 'Anonymisation définitive · motif : Fin de la durée de conservation · 3 champs : identité, coordonnées · e-mail envoyé : non');
  assert.equal(erase.changes.length, 0);
  assert.match(edit.targetName, /^Profil [0-9A-F]{6}$/);
  assert.equal(edit.changes.length, 0);
  assert.equal(edit.summary, 'Détail effacé (RGPD) : 1 champ : coordonnées');
  assert.equal(kept.targetName, 'Alice Admin');
  assert.equal(kept.changes.length, 1);
});
