// Lot 4 · Cloche du collaborateur : pièces demandées (et relance), documents récents mis à disposition,
// mots de bienvenue, document à remplacer. Fichiers fictifs isolés hors du projet, posés avant les imports.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

process.env.SYNAPSE_SANDBOX_MODE = '1';
process.env.SYNAPSE_SANDBOX_ID = `test-notif-${process.pid}`;
process.env.SYNAPSE_SANDBOX_OUTSIDE_PROJECT = '1';
const { runtimeDirectory, storageDirectory } = await import('../core-data.mjs');
const { buildNotifications } = await import('../notifications-api.mjs');
const iso = days => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

test('Cloche collaborateur : Mon dossier', async () => {
  assert.ok(!storageDirectory.includes('/data/'));
  await mkdir(runtimeDirectory, { recursive: true });
  const write = (name, value) => writeFile(path.join(runtimeDirectory, name), JSON.stringify(value));
  await write('ged-metadata.json', { documents: [
    { docId: 'D1', collaborateurId: '20', filename: 'Attestation_emploi.pdf', category: 'Attestations et courriers', visible: true, auteur: '10', dateDocument: iso(2), dateDepot: iso(2), statut: 'accepte' },
    { docId: 'D2', collaborateurId: '20', filename: 'RIB_ancien.pdf', category: 'Coordonnées bancaires (RIB)', visible: true, auteur: '10', dateDocument: iso(400), dateDepot: iso(0), statut: 'a_remplacer' },
    { docId: 'D3', collaborateurId: '20', filename: 'Note_RH.pdf', category: 'Divers', visible: false, auteur: '10', dateDocument: iso(1), dateDepot: iso(1), statut: 'accepte' },
    { docId: 'D4', collaborateurId: '30', filename: 'Autre.pdf', category: 'Divers', visible: true, auteur: '10', dateDocument: iso(1), dateDepot: iso(1), statut: 'accepte' },
  ] });
  await write('ged-collectes.json', [{ id: 'COL-1', empId: '20', status: 'open', openedDate: new Date().toISOString(), piecesDemandees: ['Coordonnées bancaires (RIB)', 'Diplômes et qualifications'], relances: [{ at: new Date().toISOString(), by: '10' }] }]);
  await write('bienvenues.json', [{ from: '30', to: '20', message: 'Bienvenue Sarah !', at: new Date().toISOString() }]);
  try {
    const people = [{ id: '10', prenom: 'Adam', nom: 'BERNARD', role: 'RH_ADMIN' }, { id: '20', prenom: 'Sarah', nom: 'LAMBERT', role: 'COLLABORATEUR', id_manager: '30' }, { id: '30', prenom: 'Laura', nom: 'FONTAINE', role: 'COLLABORATEUR' }];
    const { items } = await buildNotifications({ user: people[1], data: { collaborateurs: people } });
    const real = items.filter(item => !item.fictif && item.module === 'Dossier collaborateur');
    const collecte = real.find(item => item.id.startsWith('ged-collecte-'));
    assert.ok(collecte, 'pièces demandées');
    assert.equal(collecte.kind, 'todo');
    assert.equal(collecte.priority, 'urgent', 'relance → urgent');
    assert.match(collecte.title, /2 pièces demandées/, 'le RIB à remplacer reste à déposer');
    assert.ok(real.some(item => item.id === 'ged-dispo-D1'), 'document récent visible');
    assert.ok(!real.some(item => ['ged-dispo-D2', 'ged-dispo-D3', 'ged-dispo-D4'].includes(item.id)), 'ni ancien, ni masqué, ni d’un autre');
    assert.ok(real.some(item => item.id === 'ged-a-remplacer'), 'document à remplacer (collaborateurId)');
    assert.ok(real.some(item => item.title === 'Laura FONTAINE vous souhaite la bienvenue'));
  } finally {
    await rm(storageDirectory, { recursive: true, force: true });
  }
});
