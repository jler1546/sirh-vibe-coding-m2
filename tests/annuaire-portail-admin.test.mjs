// Annuaire · événements et actualités publiés par les RH depuis Administration, sur un référentiel fictif isolé.
// Les variables d'environnement sont posées AVANT tout import : aucune écriture dans data/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname } from 'node:path';

const sandboxId = `test-portail-admin-${process.pid}`;
process.env.SYNAPSE_SANDBOX_MODE = '1';
process.env.SYNAPSE_SANDBOX_ID = sandboxId;
process.env.SYNAPSE_SANDBOX_OUTSIDE_PROJECT = '1';

const { dataFile, storageDirectory } = await import('../core-data.mjs');
const portal = await import('../directory-portal.mjs');
const { changeTypeOf } = await import('../audit-log.mjs');
const RH = { id: '3', role: 'RH_ADMIN' }, COLLAB = { id: '1', role: 'COLLABORATEUR' };

test('Annuaire : les RH publient, modifient et suppriment ; chacun voit ce qui lui est destiné', async () => {
  assert.ok(!storageDirectory.includes('/data/'), 'le test doit écrire hors du projet');
  await mkdir(dirname(dataFile), { recursive: true });
  await writeFile(dataFile, JSON.stringify({ services: {}, collaborateurs: [
    { id: '1', prenom: 'Laura', nom: 'FONTAINE', role: 'COLLABORATEUR', date_embauche: '2019-01-01', statut_collaborateur: 'PRESENT' },
    { id: '3', prenom: 'Adam', nom: 'BERNARD', role: 'RH_ADMIN', date_embauche: '2019-01-01', statut_collaborateur: 'PRESENT' },
  ] }));
  try {
    // Au départ : les jeux de démonstration (6 événements, 6 actualités).
    const start = await portal.readPortalAdmin();
    assert.equal(start.evenements.length, 6);
    assert.equal(start.actualites.length, 6);

    // Droits et contrôles.
    assert.equal((await portal.savePortalItem({ actor: COLLAB, kind: 'evenement', item: { titre: 'Pot', date: '2026-12-18', type: 'VIE_EQUIPE' } })).code, 403);
    assert.equal((await portal.savePortalItem({ actor: RH, kind: 'evenement', item: { titre: 'Pot de fin d’année', date: '2026-02-30', type: 'VIE_EQUIPE' } })).code, 400);
    assert.equal((await portal.savePortalItem({ actor: RH, kind: 'evenement', item: { titre: 'Pot de fin d’année', date: '2026-12-18', heure: '25:00', type: 'VIE_EQUIPE' } })).code, 400);
    assert.equal((await portal.savePortalItem({ actor: RH, kind: 'evenement', item: { titre: 'Pot de fin d’année', date: '2026-12-18', type: 'INCONNU' } })).code, 400);
    assert.equal((await portal.savePortalItem({ actor: RH, kind: 'actualite', item: { titre: 'Guide', date: '2026-12-01' } })).code, 400);

    // Publication : un événement réservé aux RH et une actualité pour tous.
    const event = await portal.savePortalItem({ actor: RH, kind: 'evenement', item: { titre: 'Pot de fin d’année', date: '2026-12-18', heure: '17:30', lieu: 'Site de Nanterre', type: 'VIE_EQUIPE', audience: 'RH' } });
    assert.ok(event.ok && event.item.id.startsWith('EVT-'));
    assert.match(event.journalSummary, /Événement publié : « Pot de fin d’année »/);
    const news = await portal.savePortalItem({ actor: RH, kind: 'actualite', item: { titre: 'Calendrier des congés 2027', date: '2026-12-01', categorie: 'Documents', resume: 'Le calendrier est en ligne.' } });
    assert.ok(news.ok);

    const forRh = await portal.readDirectoryPortal({ userId: '3', today: new Date('2026-12-01') });
    const forCollab = await portal.readDirectoryPortal({ userId: '1', today: new Date('2026-12-01') });
    assert.ok(forRh.evenements.some(e => e.titre === 'Pot de fin d’année'));
    assert.ok(!forCollab.evenements.some(e => e.titre === 'Pot de fin d’année'), 'audience RH : invisible du collaborateur');
    assert.equal(forCollab.actualites[0].titre, 'Calendrier des congés 2027', 'la plus récente en tête');

    // Modification puis suppression.
    const edited = await portal.savePortalItem({ actor: RH, kind: 'evenement', id: event.item.id, item: { titre: 'Pot de fin d’année', date: '2026-12-18', heure: '17:30', type: 'VIE_EQUIPE', audience: 'TOUS' } });
    assert.ok(edited.ok);
    assert.ok((await portal.readDirectoryPortal({ userId: '1' })).evenements.some(e => e.id === event.item.id));
    const removed = await portal.savePortalItem({ actor: RH, action: 'delete', kind: 'actualite', id: news.item.id });
    assert.equal(removed.titre, 'Calendrier des congés 2027');
    assert.equal((await portal.savePortalItem({ actor: RH, action: 'delete', kind: 'actualite', id: news.item.id })).code, 404);
    const end = await portal.readPortalAdmin();
    assert.equal(end.evenements.length, 7);
    assert.equal(end.actualites.length, 6);

    // Chaque action est rangée dans le journal.
    assert.equal(changeTypeOf('POST', '/api/adp/settings/portail', {}, { action: 'save' })?.key, 'portal-save');
    assert.equal(changeTypeOf('POST', '/api/adp/settings/portail', {}, { action: 'delete' })?.key, 'portal-delete');
  } finally {
    await rm(storageDirectory, { recursive: true, force: true });
  }
});
