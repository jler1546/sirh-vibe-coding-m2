// Lot 2 (recette import du 01/12/2026) : une sortie n'est comptée qu'à sa date réelle ; une fiche effacée
// comme doublon (ou anonymisée) n'entre dans aucun indicateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scopedEmployees } from '../core-auth.mjs';
import { computeTurnover } from '../hr-rates.js';
import { isExcludedFromIndicators } from '../staff-policy.mjs';

const rh = { id: '1', role: 'RH_ADMIN', prenom: 'Alice', nom: 'Admin', statut_collaborateur: 'Courant', compte_actif: 'Oui', date_embauche: '2015-01-01', type_contrat: 'CDI' };
const base = [
  rh,
  { id: '2', prenom: 'Bob', nom: 'Présent', statut_collaborateur: 'Courant', compte_actif: 'Oui', date_embauche: '2019-05-01', type_contrat: 'CDI' },
  // Archivé en décembre 2026, parti en juin 2026 : la sortie compte en juin, pas en décembre.
  { id: '3', prenom: 'Léa', nom: 'Partie', statut_collaborateur: 'Archivé', archive_le: '2026-12-01', date_embauche: '2018-03-12', date_sortie: '2026-06-30', motif_sortie: 'Démission', type_contrat: 'CDI' },
];
const turnover = (people, start, end) => { const r = computeTurnover(people, start, end); return { entrants: r.total?.entrants ?? r.entrants, leavers: r.total?.leavers ?? r.leavers }; };

test('Indicateurs : sortie à la date réelle, archivage sans effet', () => {
  const people = scopedEmployees(rh, { collaborateurs: base }, 'tous');
  assert.ok(people.some(p => p.id === '3'), 'la fiche archivée reste dans les indicateurs');
  assert.deepEqual(turnover(people, '2026-12-01', '2026-12-31'), { entrants: 0, leavers: 0 }, 'aucune sortie en décembre (mois d’archivage)');
  assert.equal(turnover(people, '2026-06-01', '2026-07-31').leavers, 1, 'sortie comptée à sa date réelle');
});

test('Indicateurs : une fiche créée puis effacée comme doublon ne change ni entrées ni sorties du mois', () => {
  const before = turnover(scopedEmployees(rh, { collaborateurs: base }, 'tous'), '2026-12-01', '2026-12-31');
  // Ancienne façon de faire (avant le lot 1) : fiche de test anonymisée, avec une sortie au jour de l'anonymisation.
  const legacy = { id: '9903', prenom: 'Profil 77F168', nom: 'ANONYME', statut_collaborateur: 'Anonymisé', anonymise_motif: 'Doublon ou fiche créée par erreur',
    date_embauche: '2026-12-01', date_sortie: '2026-12-01', motif_sortie: 'Anonymisation RGPD', type_contrat: 'CDD' };
  assert.equal(isExcludedFromIndicators(legacy), true);
  const after = turnover(scopedEmployees(rh, { collaborateurs: [...base, legacy] }, 'tous'), '2026-12-01', '2026-12-31');
  assert.deepEqual(after, before);
  // Nouvelle façon : la fiche est supprimée (motif doublon) ; elle n'existe plus du tout.
  assert.deepEqual(turnover(scopedEmployees(rh, { collaborateurs: base }, 'tous'), '2026-12-01', '2026-12-31'), before);
});
