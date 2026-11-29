import test from 'node:test';
import assert from 'node:assert/strict';

// Étape 12b : seules les colonnes modifiées sont écrites, dans la bonne table Supabase.
test('enregistrement Supabase : champs modifiés, nouvelle fiche, service renommé, suppression', async () => {
  process.env.SYNAPSE_SUPABASE_URL = 'https://exemple.supabase.co';
  process.env.SYNAPSE_SUPABASE_SECRET_KEY = 'sb_secret_test';
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ method: init.method, url: new URL(url), body: init.body ? JSON.parse(init.body) : null }); return new Response('', { status: 201 }); };
  try {
    const { saveRosterToSupabase } = await import('../supabase-roster-write.mjs');
    const before = {
      services: { RH: 'Ressources humaines' }, serviceDirections: { RH: 'DRH' }, directions: { DRH: 'Direction RH' },
      collaborateurs: [
        { id: '1', nom: 'A', telephone_professionnel: '01', date_fin_contrat: '2026-01-01', compte_actif: 'Non', statut_collaborateur: 'Courant', code_service: 'RH' },
        { id: '9', nom: 'Z', code_service: 'RH' }
      ]
    };
    const after = structuredClone(before);
    Object.assign(after.collaborateurs[0], { telephone_professionnel: '02', date_fin_contrat: '2027-01-31', compte_actif: 'Oui', adminUpdatedAt: 'x' });
    after.collaborateurs.splice(1, 1, { id: '5', nom: 'Nouvelle', prenom: 'Personne', role: 'COLLABORATEUR', sexe: 'Femme', type_contrat: 'CDI', code_service: 'RH', statut_collaborateur: 'Courant' });
    after.services.RH = 'RH (TEST)';
    const result = await saveRosterToSupabase(before, after);
    assert.deepEqual(result, { created: 1, updated: 1, removed: 1 });
    const patch = table => calls.find(c => c.method === 'PATCH' && c.url.pathname.endsWith('/' + table));
    assert.deepEqual(patch('sirh_employees').body, { telephone_professionnel: '02', compte_actif: true });
    assert.equal(patch('sirh_employees').url.searchParams.get('id_collaborateur'), 'eq.1');
    assert.deepEqual(patch('sirh_employment_details').body, { date_fin_contrat: '2027-01-31' });
    const created = calls.find(c => c.method === 'POST' && c.url.pathname.endsWith('/sirh_employees'));
    assert.equal(created.body[0].id_collaborateur, '5');
    assert.equal(created.body[0].organization_id, undefined); // colonne absente de sirh_employees
    assert.equal(created.body[0].statut_collaborateur, 'PRESENT');
    assert.equal(calls.find(c => c.method === 'POST' && c.url.pathname.endsWith('/sirh_employee_private_data')).body[0].sexe, 'FEMME');
    const service = calls.find(c => c.method === 'POST' && c.url.pathname.endsWith('/sirh_services'));
    assert.deepEqual(service.body, [{ service_code: 'RH', organization_id: 'SYNAPSE', service_label: 'RH (TEST)', code_direction: 'DRH' }]);
    const deletions = calls.filter(c => c.method === 'DELETE').map(c => [c.url.pathname.split('/').pop(), c.url.searchParams.get('id_collaborateur')]);
    assert.deepEqual(deletions.at(-1), ['sirh_employees', 'eq.9']);
    assert.ok(deletions.findIndex(d => d[0] === 'sirh_employee_private_data') < deletions.findIndex(d => d[0] === 'sirh_employees'));
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.SYNAPSE_SUPABASE_URL; delete process.env.SYNAPSE_SUPABASE_SECRET_KEY;
  }
});
