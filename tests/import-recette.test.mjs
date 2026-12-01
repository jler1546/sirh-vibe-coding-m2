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
