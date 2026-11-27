import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCampaign } from '../entretiens-labels.js';

const c2025 = { id: 'a25', type: 'Annuel', annee: '2025', date_debut: '2025-11-03', statut: 'Clôturée' };
const c2026 = { id: 'a26', type: 'Annuel', annee: '2026', date_debut: '2026-10-05', statut: 'En cours' };
const pro = { id: 'p26', type: 'Professionnel', annee: '2026', date_debut: '2026-09-14', statut: 'En cours' };

test('la campagne annuelle en cours est présélectionnée, même après une campagne clôturée', () => {
  assert.equal(defaultCampaign([c2025, pro, c2026]).id, 'a26');
});

test('à défaut de campagne annuelle en cours, la plus récente est retenue', () => {
  assert.equal(defaultCampaign([{ ...c2025, annee: '2024', id: 'a24' }, c2025]).id, 'a25');
});

test('sans campagne annuelle, aucun filtre n’est imposé', () => {
  assert.equal(defaultCampaign([pro]), null);
  assert.equal(defaultCampaign([]), null);
});
