// Espace collaborateur : explication affichée quand il n'y a ni entretien en cours ni entretien à venir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = await mkdtemp(path.join(tmpdir(), 'ep-situation-'));
process.env.SYNAPSE_ENTRETIENS_STORE = path.join(dir, 'store.json');
const { situationOf } = await import('../ep-api.mjs');
test.after(() => rm(dir, { recursive: true, force: true }));

const campagne = { id: 'c1', nom: 'Entretien annuel 2026', statut: 'En cours', date_debut: '2026-10-05', population_type: 'type_contrat', population_valeurs: 'CDI|CDD|Alternance' };
const data = { campagnes: [campagne, { id: 'c0', nom: 'Annuel 2025', statut: 'Clôturée', date_debut: '2025-10-05', population_type: 'tous', population_valeurs: '' }], entretiens: [] };
const manager = { id: '2', prenom: 'Alex', nom: 'MANAGER', id_manager: '', type_contrat: 'CDI', date_embauche: '2015-01-01' };
const roster = person => ({ collaborateurs: [manager, { id: '1', prenom: 'Camille', nom: 'TEST', id_manager: '2', sexe: 'FEMME', ...person }] });
const user = { id: '1' };

test('stagiaire : pas concerné par les campagnes, suivi avec le tuteur', () => {
  const s = situationOf(data, user, roster({ type_contrat: 'Stage', date_embauche: '2026-09-23' }), []);
  assert.equal(s.type, 'stage');
  assert.equal(s.manager, 'Alex MANAGER');
  assert.equal(s.femme, true);
});

test('arrivée après le lancement d’une campagne qui vise sa population', () => {
  const s = situationOf(data, user, roster({ type_contrat: 'CDI', date_embauche: '2026-11-02' }), []);
  assert.equal(s.type, 'arrivee');
  assert.equal(s.campagne, 'Entretien annuel 2026');
  assert.equal(s.campagne_debut, '2026-10-05');
});

test('sans manager rattaché : aucun évaluateur', () => {
  assert.equal(situationOf(data, { id: '2' }, roster({}), []).type, 'sans_manager');
});

test('présent avant la campagne mais hors population visée', () => {
  const s = situationOf(data, user, roster({ type_contrat: 'Intérim', date_embauche: '2020-01-01' }), []);
  assert.equal(s.type, 'hors_campagne');
});
