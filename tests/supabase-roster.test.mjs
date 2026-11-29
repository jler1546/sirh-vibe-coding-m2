import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseCSV } from '../import-api.mjs';
import { buildRoster } from '../roster-build.mjs';
import { supabaseRowsToRoster } from '../supabase-roster.mjs';

// Étape 12a : le référentiel lu dans Supabase doit être identique à celui construit depuis le fichier collaborateurs.
// Les tables Supabase sont simulées comme les remplit scripts/import-supabase-core.mjs.
test('référentiel Supabase : même résultat que le fichier collaborateurs', async () => {
  const [headers, ...csvRows] = parseCSV(await readFile(new URL('../data/adp-demo/referentiel-collaborateurs.csv', import.meta.url), 'utf8'));
  const records = csvRows.filter(row => row.some(Boolean)).map(row => Object.fromEntries(headers.map((h, i) => [h, (row[i] || '').trim()])));
  const v = value => value === '' ? null : value;
  const n = value => value === '' ? null : Number(String(value).replace('%', '').replace(',', '.'));
  const byCode = (field, label) => [...new Map(records.map(r => [r[field], r[label]])).entries()];
  const tables = {
    employees: records.map(r => ({ id_collaborateur: r.id_collaborateur, nom: r.nom, prenom: r.prenom, email_professionnel: v(r.email),
      telephone_professionnel: v(r.telephone_professionnel), intitule_poste: r.intitule_poste, code_service: r.code_service, id_manager: v(r.id_manager),
      profil_acces: r.profil_acces, statut_collaborateur: r.statut_collaborateur, compte_actif: null, code_direction: v(r.code_direction) })),
    private: records.map(r => ({ id_collaborateur: r.id_collaborateur, date_naissance: v(r.date_naissance), sexe: v(r.sexe), email_personnel: v(r.email_personnel),
      telephone_personnel: v(r.telephone_personnel), adresse_personnelle: v(r.adresse_personnelle), code_postal_personnel: v(r.code_postal_personnel),
      ville_personnelle: v(r.ville_personnelle), pays_personnel: v(r.pays_personnel) })),
    employment: records.map(r => ({ id_collaborateur: r.id_collaborateur, type_contrat: r.type_contrat, date_embauche: v(r.date_embauche), date_entree: v(r.date_entree),
      date_sortie: v(r.date_sortie), motif_sortie: v(r.motif_sortie), date_fin_contrat: v(r.date_fin_contrat), date_fin_alternance: v(r.date_fin_alternance),
      niveau_classification: v(r.niveau_classification), categorie_personnel: null, categorie_professionnelle: v(r.categorie_professionnelle),
      niveau_formation: v(r.niveau_formation), niveau_formation_complet: v(r.diplome), competences_cles: v(r.competences_cles),
      code_etablissement: r.code_etablissement, date_fin_periode_essai_simulee: v(r.date_fin_periode_essai_simulee) })),
    compensation: records.map(r => ({ id_collaborateur: r.id_collaborateur, matricule_paie: v(r.matricule_paie), salaire_brut_mensuel: n(r.salaire_brut_mensuel),
      reference_base_remuneration: v(r.salaire_base_reference), honoraires_mensuels: null, coefficient_interne_simule: n(r.coefficient_interne_simule) })),
    work: records.map(r => ({ id_collaborateur: r.id_collaborateur, taux_temps_travail: n(r.taux_temps_travail),
      quotite_activite: r.quotite_activite ? n(r.quotite_activite) / 100 : null, regime_temps_travail: v(r.regime_temps_travail),
      jours_travailles: v(r.jours_travailles), heures_hebdomadaires_contractuelles: n(r.heures_hebdomadaires_contractuelles),
      forfait_jours_annuel: n(r.forfait_jours_annuel), eligible_rtt: r.eligible_rtt === 'OUI' ? true : r.eligible_rtt === 'NON' ? false : null,
      niveau_grille_interne: v(r.niveau_grille_interne) })),
    balances: records.map(r => ({ id_collaborateur: r.id_collaborateur, date_reference_soldes: r.date_reference_soldes, solde_cp: n(r.solde_cp),
      solde_rtt: n(r.solde_rtt), debut_periode_cp: v(r.debut_periode_cp), fin_periode_cp: v(r.fin_periode_cp) })),
    services: byCode('code_service', 'libelle_service').map(([code, label]) => ({ service_code: code, service_label: label })),
    directions: byCode('code_direction', 'libelle_direction').map(([code, label]) => ({ direction_code: code, direction_label: label })),
    establishments: [...new Map(records.map(r => [r.code_etablissement, r])).values()].map(r => ({ establishment_code: r.code_etablissement,
      establishment_label: r.libelle_etablissement, address: v(r.adresse_professionnelle), postal_code: v(r.code_postal_professionnel),
      city: v(r.ville_professionnelle), country: v(r.pays_professionnel) })),
    entities: [], teams: []
  };
  const fromFile = buildRoster({ headers, rows: csvRows });
  const rebuilt = supabaseRowsToRoster(tables);
  const fromSupabase = buildRoster({ headers: rebuilt.headers, rows: rebuilt.rows, visualById: rebuilt.visualById, tolerant: true });
  assert.equal(fromSupabase.collaborateurs.length, fromFile.collaborateurs.length);
  assert.deepEqual(fromSupabase.services, fromFile.services);
  const sorted = roster => roster.collaborateurs.map(person => JSON.stringify(Object.fromEntries(Object.entries(person).sort(([a], [b]) => a.localeCompare(b)))));
  assert.deepEqual(sorted(fromSupabase), sorted(fromFile));
});

test('référentiel Supabase : une fiche incomplète (compte de test) ne bloque pas les autres', () => {
  const tables = { employees: [
    { id_collaborateur: '1', nom: 'A', prenom: 'Rh', intitule_poste: 'RRH', code_service: 'RH', profil_acces: 'RH_ADMIN', statut_collaborateur: 'PRESENT', compte_actif: true },
    { id_collaborateur: '2', nom: 'B', prenom: 'Test', intitule_poste: 'Alternante', code_service: 'RH', id_manager: '1', profil_acces: 'COLLABORATEUR', statut_collaborateur: 'PRESENT', compte_actif: true }
  ], private: [{ id_collaborateur: '1', sexe: 'FEMME' }, { id_collaborateur: '2', sexe: 'FEMME' }],
  employment: [{ id_collaborateur: '1', type_contrat: 'CDI', date_embauche: '2020-01-01' }, { id_collaborateur: '2', type_contrat: 'Alternance', date_embauche: '2026-09-01' }],
  compensation: [{ id_collaborateur: '1', salaire_brut_mensuel: 4000 }], work: [], balances: [],
  services: [{ service_code: 'RH', service_label: 'Ressources humaines' }], directions: [], establishments: [], entities: [], teams: [] };
  const warnings = [];
  const rebuilt = supabaseRowsToRoster(tables, { warn: m => warnings.push(m) });
  const roster = buildRoster({ headers: rebuilt.headers, rows: rebuilt.rows, tolerant: true, warn: m => warnings.push(m) });
  assert.deepEqual(roster.collaborateurs.map(p => [p.id, p.salaire_brut_mensuel, p.solde_cp, p.compte_actif]), [['1', 4000, null, 'Oui'], ['2', null, null, 'Oui']]);
  assert.equal(roster.services.RH, 'Ressources humaines');
});
