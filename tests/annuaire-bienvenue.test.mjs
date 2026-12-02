// Lot 2 · Annuaire : règles serveur du message de bienvenue, sur un référentiel fictif isolé.
// Les variables d'environnement sont posées AVANT tout import : aucune écriture dans data/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname } from 'node:path';

const sandboxId = `test-bienvenue-${process.pid}`;
process.env.SYNAPSE_SANDBOX_MODE = '1';
process.env.SYNAPSE_SANDBOX_ID = sandboxId;
process.env.SYNAPSE_SANDBOX_OUTSIDE_PROJECT = '1';

const { dataFile, storageDirectory } = await import('../core-data.mjs');
const portal = await import('../directory-portal.mjs');
const iso = days => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

test('Message de bienvenue : règles côté serveur et minimisation', async () => {
  assert.ok(!storageDirectory.includes('/data/'), 'le test doit écrire hors du projet');
  await mkdir(dirname(dataFile), { recursive: true });
  await writeFile(dataFile, JSON.stringify({ services: {}, collaborateurs: [
    { id: '1', prenom: 'Laura', nom: 'FONTAINE', intitule_poste: 'Chargée de contrôle de gestion', role: 'COLLABORATEUR', date_embauche: iso(900), statut_collaborateur: 'PRESENT' },
    { id: '2', prenom: 'Sarah', nom: 'LAMBERT', role: 'COLLABORATEUR', date_embauche: iso(20), statut_collaborateur: 'PRESENT' },
    { id: '3', prenom: 'Hugo', nom: 'ARNAUD', role: 'MANAGER', date_embauche: iso(4000), statut_collaborateur: 'PRESENT' },
  ] }));
  try {
    assert.equal((await portal.sendWelcome({ userId: '1', toId: '2', message: '  ' })).code, 400);
    assert.equal((await portal.sendWelcome({ userId: '1', toId: '2', message: 'x'.repeat(281) })).code, 400);
    assert.equal((await portal.sendWelcome({ userId: '2', toId: '2', message: 'Salut' })).code, 400);
    assert.equal((await portal.sendWelcome({ userId: '1', toId: '3', message: 'Bienvenue' })).code, 409);
    assert.equal((await portal.sendWelcome({ userId: '1', toId: '99', message: 'Bienvenue' })).code, 404);
    assert.equal((await portal.sendWelcome({ userId: '1', toId: '2', message: 'Bienvenue Sarah !' })).success, true);
    // Un second message de la même personne remplace le premier (pas de doublon).
    await portal.sendWelcome({ userId: '1', toId: '2', message: 'Bienvenue dans l’équipe !' });
    const sarah = await portal.readDirectoryPortal({ userId: '2' });
    assert.equal(sarah.bienvenues.recues.length, 1);
    assert.equal(sarah.bienvenues.recues[0].message, 'Bienvenue dans l’équipe !');
    assert.equal(sarah.bienvenues.recues[0].fromName, 'Laura FONTAINE');
    const laura = await portal.readDirectoryPortal({ userId: '1' });
    assert.deepEqual(laura.bienvenues.envoyees, ['2']);
    assert.deepEqual(laura.arrivees, ['2']);
    assert.equal(JSON.stringify(laura).includes('"date_embauche"'), false, 'le champ date d’embauche ne sort jamais');
    assert.ok(laura.actualites.every(item => item.titre) && !laura.actualites.some(item => item.id === 'ACTU01'), 'actualité réservée aux RH masquée');
  } finally {
    await rm(storageDirectory, { recursive: true, force: true });
  }
});
