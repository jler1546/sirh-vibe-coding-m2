// Recette de l'import CSV du 01/12/2026 : contrôles (lot 3) et messages (lot 4) du moteur d'import.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const FILES = ['import-api.mjs', 'roster-store.mjs', 'data-source.mjs', 'dossier-fields.js', 'staff-policy.mjs', 'rgpd-policy.js', 'rgpd-pseudonym.mjs', 'core-data.mjs', 'settings-admin.mjs', 'preview-features.mjs'];
const HEAD = 'id_collaborateur;nom;prenom;date_embauche;type_contrat;code_service;intitule_poste;id_manager';
const person = (id, nom, prenom, service, extra = {}) => ({ id, nom, prenom, code_service: service, type_contrat: 'CDI', date_embauche: '2020-01-01', statut_collaborateur: 'Courant', compte_actif: 'Oui', role: 'COLLABORATEUR', intitule_poste: 'Poste', ...extra });

async function sandbox(t) {
  const dir = await mkdtemp(join(tmpdir(), 'synapse-import-recette-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const file of FILES) await copyFile(new URL('../' + file, import.meta.url), join(dir, file));
  await mkdir(join(dir, 'data'), { recursive: true });
  const roster = {
    services: { PAIE: 'Paie', ADP: 'Administration du personnel', KAM: 'Grands comptes' },
    directions: { DRH: 'Direction des ressources humaines', DCO: 'Direction commerciale' },
    serviceDirections: { PAIE: 'DRH', ADP: 'DRH', KAM: 'DCO' },
    collaborateurs: [
      person('1002', 'BERNARD', 'Adam', 'ADP', { role: 'RH_ADMIN' }),
      person('1006', 'HADDAD', 'Amina', 'PAIE', { role: 'MANAGER' }),
      person('1046', 'BENYAHIA', 'Karim', 'KAM', { role: 'MANAGER' }),
      person('1100', 'MARTIN', 'Lucie', 'PAIE', { id_manager: '1006' }),
      person('9903', 'ANONYME', 'Profil 77F168', '', { statut_collaborateur: 'Anonymisé', compte_actif: 'Non' }),
      person('9904', 'ARCHIVE', 'Jean', 'PAIE', { statut_collaborateur: 'Archivé', compte_actif: 'Non', date_sortie: '2025-06-30' }),
    ],
  };
  await writeFile(join(dir, 'data/.core-roster.json'), JSON.stringify(roster));
  const api = await import(pathToFileURL(join(dir, 'import-api.mjs')) + '?t=' + Date.now());
  const analyze = (lines, { mode = 'create_modify', head = HEAD } = {}) => api.analyzeImport({ csvContent: [head, ...lines].join('\n'), filename: 'test.csv', mode, userId: '1002', dossierOnly: true });
  return { api, analyze };
}
const problems = row => [...row.errors, ...row.warnings].map(issue => issue.problem);

test('3.2 Vigilance « Manager rattaché à une autre direction » (pas pour un autre service de la même direction)', async t => {
  const { analyze } = await sandbox(t);
  const result = await analyze(['2001;NOUVEAU;Paul;2026-12-01;CDI;PAIE;Gestionnaire paie;1046', '2002;NOUVEAU;Anne;2026-12-01;CDI;ADP;Assistante RH;1006']);
  const [other, same] = result.rows;
  assert.equal(other.state, 'warning');
  assert.deepEqual(problems(other), ['Manager rattaché à une autre direction.']);
  assert.equal(same.state, 'valid', 'même direction (DRH), autre service : aucune alerte');
});

test('3.3 Identifiant d’une fiche anonymisée ou archivée : un seul motif « Identifiant réservé »', async t => {
  const { analyze } = await sandbox(t);
  for (const mode of ['create_modify', 'create', 'modify']) {
    const result = await analyze(['9903;DUPONT;Marie;2026-12-01;CDI;PAIE;Assistante paie;1006', '9904;DURAND;Jean;2026-12-01;CDI;PAIE;Assistante paie;1006'], { mode });
    for (const row of result.rows) {
      assert.equal(row.state, 'error', mode);
      assert.deepEqual(problems(row), ['Identifiant réservé : ce profil a été anonymisé ou archivé et ne peut pas être réutilisé.'], mode);
    }
  }
});

test('3.4 Colonne obligatoire absente : une seule erreur au niveau du fichier', async t => {
  const { analyze } = await sandbox(t);
  const head = 'id_collaborateur;nom;prenom;type_contrat;code_service;intitule_poste';
  const result = await analyze(['2003;NOUVEAU;Léo;CDI;PAIE;Comptable', '2004;NOUVEAU;Zoé;CDI;PAIE;Comptable'], { head });
  assert.equal(result.status, 'rejected');
  assert.equal(result.fileErrors.length, 1);
  assert.match(result.fileError, /^Colonne obligatoire absente du fichier : date_embauche\./);
  assert.equal(result.rows.length, 0, 'pas d’erreur répétée sur chaque ligne');
  // Modification seule d'une fiche existante : la colonne n'est pas nécessaire.
  const update = await analyze(['1100;MARTIN;Lucie;CDI;PAIE;Gestionnaire paie senior'], { head });
  assert.equal(update.rows[0].state, 'valid');
  assert.equal(update.rows[0].action, 'modify');
});

test('Non-régression : doublon d’identifiant et « Création uniquement » → « Déjà présent » en vigilance', async t => {
  const { analyze } = await sandbox(t);
  const duplicate = await analyze(['2005;UN;A;2026-12-01;CDI;PAIE;Poste;1006', '2005;DEUX;B;2026-12-01;CDI;PAIE;Poste;1006']);
  assert.ok(duplicate.rows.every(row => row.state === 'error'));
  const exists = await analyze(['1100;MARTIN;Lucie;2020-01-01;CDI;PAIE;Poste;1006'], { mode: 'create' });
  assert.equal(exists.rows[0].action, 'exists');
  assert.equal(exists.rows[0].state, 'warning');
});

test('4.1 Erreurs de référentiel : valeur reçue et valeurs acceptées', async t => {
  const { analyze } = await sandbox(t);
  const result = await analyze(['2010;A;Un;2026-12-01;CDI;XYZ;Poste;1006', '2011;B;Deux;2026-12-01;Interim;PAIE;Poste;1006', '2012;C;Trois;2026-12-01;CDI;PAIE;Poste;99999']);
  const [service, contract, manager] = result.rows.map(problems);
  assert.deepEqual(service, ['Service inconnu. Reçu : « XYZ ». Services acceptés : PAIE, ADP, KAM.']);
  assert.deepEqual(contract, ['Valeur non autorisée. Reçu : « Interim ». Valeurs autorisées : CDI, CDD, Stage, Alternance, Freelance.']);
  assert.deepEqual(manager, ['Manager inexistant. Reçu : « 99999 ».']);
});

test('4.2 Cycle hiérarchique : boucle complète affichée une fois, à 2 et 3 personnes, maillon en base signalé', async t => {
  const { analyze } = await sandbox(t);
  const three = await analyze(['9953;CycleA;Test;2026-12-01;CDI;PAIE;Poste;9954', '9954;CycleB;Test;2026-12-01;CDI;PAIE;Poste;9955', '9955;CycleC;Test;2026-12-01;CDI;PAIE;Poste;9953']);
  assert.ok(three.rows.every(row => row.state === 'error'));
  assert.deepEqual(problems(three.rows[0]), ['Cycle hiérarchique : 9953 Test CycleA (ligne 2) → 9954 Test CycleB (ligne 3) → 9955 Test CycleC (ligne 4) → 9953.']);
  assert.equal(three.rows[0].errors[0].fix, 'Corrigez le manager de l’une de ces lignes.');
  assert.deepEqual(problems(three.rows[1]), ['Fait partie du cycle hiérarchique signalé ligne 2.']);
  assert.equal(three.rows.flatMap(problems).filter(text => text.startsWith('Cycle hiérarchique')).length, 1, 'une seule fois');
  const two = await analyze(['9961;CycleA;Test;2026-12-01;CDI;PAIE;Poste;9962', '9962;CycleB;Test;2026-12-01;CDI;PAIE;Poste;9961']);
  assert.deepEqual(problems(two.rows[0]), ['Cycle hiérarchique : 9961 Test CycleA (ligne 2) → 9962 Test CycleB (ligne 3) → 9961.']);
  // Le manager 1006 (en base) devient subordonné de la nouvelle ligne : maillon « en base ».
  const withDb = await analyze(['2020;NOUVEAU;Chef;2026-12-01;CDI;PAIE;Poste;1006', '1006;HADDAD;Amina;2020-01-01;CDI;PAIE;Responsable paie;2020']);
  assert.match(problems(withDb.rows[0])[0], /^Cycle hiérarchique : 2020 Chef NOUVEAU \(ligne 2\) → 1006 Amina HADDAD \(ligne 3\) → 2020\.$/);
  const enBase = await analyze(['2040;NOUVEAU;Chef;2026-12-01;CDI;PAIE;Poste;1100', '1006;HADDAD;Amina;2020-01-01;CDI;PAIE;Responsable paie;2040']);
  assert.deepEqual(problems(enBase.rows[0]), ['Cycle hiérarchique : 2040 Chef NOUVEAU (ligne 2) → 1100 Lucie MARTIN (en base) → 1006 Amina HADDAD (ligne 3) → 2040.']);
  const viaDb = await analyze(['1100;MARTIN;Lucie;2020-01-01;CDI;PAIE;Poste;1006', '1006;HADDAD;Amina;2020-01-01;CDI;PAIE;Responsable paie;9990', '9990;NOUVEAU;Boss;2026-12-01;CDI;PAIE;Poste;1046']);
  assert.ok(viaDb.rows.every(row => !problems(row).some(text => /Cycle/.test(text))), 'pas de boucle');
});

test('4.3 Manager visible : matricule, nom et service, avant → après', async t => {
  const { analyze } = await sandbox(t);
  const result = await analyze(['1100;MARTIN;Lucie;2020-01-01;CDI;PAIE;Poste;1046']);
  const [row] = result.rows;
  assert.equal(row.managerLabel, '1046 — Karim BENYAHIA (Grands comptes)');
  const change = row.changes.find(c => c.field === 'id_manager');
  assert.equal(change.oldLabel, '1006 — Amina HADDAD (Paie)');
  assert.equal(change.newLabel, '1046 — Karim BENYAHIA (Grands comptes)');
});

test('4.5 Erreur de structure : colonne « structure »', async t => {
  const { analyze } = await sandbox(t);
  const result = await analyze(['2030;A;Un;2026-12-01;CDI;PAIE']);
  assert.equal(result.rows[0].errors[0].column, 'structure');
  assert.equal(result.rows[0].errors[0].problem, 'Nombre de cellules incohérent (6 au lieu de 8).');
});
