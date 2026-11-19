import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  afterCollaboratorSignature, canSign, cleanOwnPayload, isEditable, isVisibleToCollaborateur, EntretienError
} from '../entretiens-rules.mjs';

const base = { collaborateur_id: '1001', statut: 'Soumis', approuve_par_collaborateur: false, finalise_par_manager: false };

test('un collaborateur ne voit que ses entretiens hors brouillon', () => {
  assert.equal(isVisibleToCollaborateur(base, '1001'), true);
  assert.equal(isVisibleToCollaborateur(base, '1003'), false);
  assert.equal(isVisibleToCollaborateur({ ...base, statut: 'Brouillon' }, '1001'), false);
});

test('un entretien signé n est plus modifiable', () => {
  assert.equal(isEditable({ ...base, statut: 'Signé' }), false);
  assert.equal(isEditable({ ...base, statut: 'En cours' }), true);
});

test('la signature du collaborateur n est possible qu après soumission', () => {
  assert.equal(canSign(base), true);
  assert.equal(canSign({ ...base, statut: 'En cours' }), false);
  assert.equal(canSign({ ...base, approuve_par_collaborateur: true }), false);
});

test('la signature passe en Signé seulement si le manager a finalisé', () => {
  const now = '2026-11-08T10:00:00Z';
  assert.deepEqual(afterCollaboratorSignature(base, now), {
    approuve_par_collaborateur: true, statut: 'Soumis', date_signature: undefined
  });
  assert.deepEqual(afterCollaboratorSignature({ ...base, finalise_par_manager: true }, now), {
    approuve_par_collaborateur: true, statut: 'Signé', date_signature: now
  });
});

test('le nettoyage des saisies rejette les textes trop longs et les compétences sans identifiant', () => {
  assert.throws(() => cleanOwnPayload({ bilan_collaborateur: 'x'.repeat(5001), competences: [] }), EntretienError);
  assert.throws(() => cleanOwnPayload({ competences: [{ commentaire_collaborateur: 'ok' }] }), EntretienError);
  assert.deepEqual(cleanOwnPayload({ bilan_collaborateur: '  texte  ', competences: [{ id: 'a', commentaire_collaborateur: '' }] }), {
    fields: { bilan_collaborateur: 'texte', souhaits_evolution: undefined },
    competences: [{ id: 'a', commentaire_collaborateur: '' }]
  });
});
