// Circuit complet du module Entretiens & performance (CDC §7) sur une copie de travail temporaire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = await mkdtemp(path.join(tmpdir(), 'ep-store-'));
process.env.SYNAPSE_ENTRETIENS_STORE = path.join(dir, 'store.json');
const store = await import('../entretiens-store.mjs');

test.after(() => rm(dir, { recursive: true, force: true }));

async function pick() {
  const data = await store.loadStore();
  const campagne = data.campagnes.find(c => c.statut === 'En cours' && c.type === 'Annuel');
  const e = data.entretiens.find(x => x.campagne_id === campagne.id && x.statut === 'Brouillon');
  const roster = { services: {}, collaborateurs: [
    { id: e.collaborateur_id, prenom: 'Camille', nom: 'TEST', role: 'COLLABORATEUR', id_manager: e.evaluateur_id, intitule_poste: 'Chargée', code_service: 'RH', type_contrat: 'CDI', date_embauche: '2020-01-01', competences_cles: 'Excel|Paie' },
    { id: e.evaluateur_id, prenom: 'Alex', nom: 'MANAGER', role: 'MANAGER', id_manager: '1094', code_service: 'RH', type_contrat: 'CDI', date_embauche: '2015-01-01' },
    { id: '9999', prenom: 'Autre', nom: 'PERSONNE', role: 'MANAGER', id_manager: '1094', code_service: 'IT', type_contrat: 'CDI', date_embauche: '2015-01-01' }
  ] };
  return { data, e, roster, manager: { id: e.evaluateur_id, role: 'MANAGER' }, collab: { id: e.collaborateur_id, role: 'COLLABORATEUR' }, rh: { id: '1002', role: 'RH_ADMIN' } };
}

test('droits de lecture : brouillon invisible au collaborateur, invisible à un autre manager', async () => {
  const { data, e, roster, manager, collab } = await pick();
  assert.equal(store.detail(data, manager, e.id, roster).role, 'manager');
  assert.throws(() => store.detail(data, collab, e.id, roster), /introuvable/);
  assert.throws(() => store.detail(data, { id: '9999', role: 'MANAGER' }, e.id, roster), /introuvable/);
});

test('soumission refusée tant que le formulaire est incomplet (3 à 5 objectifs, 100 %)', async () => {
  const { e, roster, manager } = await pick();
  await assert.rejects(store.managerSave(manager, roster, { id: e.id, soumettre: true }), err => err.status === 422 && /bilan/.test(err.message));
  assert.equal((await store.loadStore()).entretiens.find(x => x.id === e.id).statut, 'En cours', 'le brouillon est enregistré malgré la soumission refusée');
  store.resetMemory();
  assert.equal((await store.loadStore()).entretiens.find(x => x.id === e.id).statut, 'En cours', 'et persisté sur disque');
  const data = await store.loadStore();
  const competences = data.competences.filter(c => c.entretien_id === e.id).map(c => ({ id: c.id, note: 4, commentaire_manager: 'Bien' }));
  const deux = [{ libelle: 'A', indicateur: 'a', echeance: '2027-12-31', poids: 50 }, { libelle: 'B', indicateur: 'b', echeance: '2027-12-31', poids: 50 }];
  await assert.rejects(store.managerSave(manager, roster, { id: e.id, bilan_manager: 'Bilan', evaluation_globale: 'Atteint', competences, objectifs: deux, soumettre: true }), /3 à 5 objectifs/);
  const troisMauvais = [...deux, { libelle: 'C', indicateur: 'c', echeance: '2027-12-31', poids: 10 }];
  await assert.rejects(store.managerSave(manager, roster, { id: e.id, objectifs: troisMauvais, soumettre: true }), /100 %/);
  await assert.rejects(store.managerSave(manager, roster, { id: e.id, competences: [{ id: competences[0].id, note: 7 }] }), /1 à 5/);
});

test('circuit complet : soumission, commentaire, approbation, finalisation, signature, PDF', async () => {
  const { e, roster, manager, collab, rh } = await pick();
  const data = await store.loadStore();
  const competences = data.competences.filter(c => c.entretien_id === e.id).map(c => ({ id: c.id, note: 4, commentaire_manager: 'Bien' }));
  const objectifs = [30, 30, 40].map((poids, i) => ({ libelle: `Objectif ${i + 1}`, indicateur: 'Indicateur', echeance: '2027-12-31', poids }));
  const soumis = await store.managerSave(manager, roster, { id: e.id, bilan_manager: 'Très bonne année', evaluation_globale: 'Dépasse les attentes', competences, objectifs, soumettre: true });
  assert.equal(soumis.entretien.statut, 'Soumis');
  assert.ok((await store.loadStore()).notifications.some(n => n.destinataire_id === collab.id && n.entretien_id === e.id && n.type === 'entretien_soumis'));
  await assert.rejects(store.managerSave(manager, roster, { id: e.id, bilan_manager: 'modif' }), /déjà été soumis/);
  const commente = await store.collaboratorSave(collab, roster, { id: e.id, bilan_collaborateur: 'Mon bilan', souhaits_evolution: 'Évoluer', competences: [{ id: competences[0].id, commentaire_collaborateur: 'Merci', note: 1 }] });
  assert.equal(commente.competences[0].note, 4, 'le collaborateur ne modifie pas la note du manager');
  const approuve = await store.collaboratorApprove(collab, roster, e.id);
  assert.equal(approuve.entretien.statut, 'Soumis');
  const signe = await store.managerFinalize(manager, roster, e.id);
  assert.equal(signe.entretien.statut, 'Signé');
  await assert.rejects(store.collaboratorSave(collab, roster, { id: e.id, bilan_collaborateur: 'après' }), /ne peut plus/);
  const pdf = store.entretienPdf(await store.loadStore(), rh, e.id, roster);
  assert.equal(pdf.buffer.subarray(0, 5).toString(), '%PDF-');
});

test('suivi d’objectif historisé, potentiel RH et création de campagne', async () => {
  const { roster, manager, rh } = await pick();
  const data = await store.loadStore();
  const signe = data.entretiens.find(x => x.type === 'Annuel' && x.statut === 'Signé' && data.objectifs.some(o => o.entretien_id === x.id));
  const objectif = data.objectifs.find(o => o.entretien_id === signe.id);
  const before = data.suivis.filter(s => s.objectif_id === objectif.id).length;
  const updated = await store.updateObjective({ id: signe.collaborateur_id, role: 'COLLABORATEUR' }, { id: objectif.id, statut_suivi: 'Atteint', commentaire_suivi: 'Fait' });
  assert.equal(updated.statut_suivi, 'Atteint');
  assert.equal(updated.historique.length, before + 1);
  await assert.rejects(store.updateObjective({ id: '9999', role: 'MANAGER' }, { id: objectif.id, statut_suivi: 'Atteint' }), /Seuls/);
  await assert.rejects(store.setPotential(manager, roster, { collaborateur_id: roster.collaborateurs[0].id, potentiel: 3 }), /RH/);
  assert.equal((await store.setPotential(rh, roster, { collaborateur_id: roster.collaborateurs[0].id, potentiel: 3 })).potentiel, 3);
  const created = await store.createCampaign(rh, roster, { nom: 'Campagne test', type: 'Annuel', date_debut: '2026-12-01', date_cloture: '2027-01-31', population_type: 'service', population_valeurs: ['RH'] });
  assert.equal(created.entretiens, 2);
  assert.equal((await store.loadStore()).entretiens.filter(x => x.campagne_id === created.campagne.id).length, 2);
});

test('les saisies survivent au rechargement (fichier de travail)', async () => {
  const before = (await store.loadStore()).campagnes.length;
  store.resetMemory();
  assert.equal((await store.loadStore()).campagnes.length, before);
});

test('objectifs en cours d’année : ajout par le manager hiérarchique, « Atteint » du collaborateur à valider', async () => {
  const { e, roster, manager, collab } = await pick();
  const year = Number(store.today().slice(0, 4));
  const payload = { collaborateur_id: e.collaborateur_id, libelle: 'Former un binôme', indicateur: '2 sessions réalisées', echeance: `${year}-12-31`, poids: 20 };
  await assert.rejects(store.addObjective({ id: '9999', role: 'MANAGER' }, roster, payload), err => err.status === 403, 'un autre manager ne peut pas fixer d’objectif');
  await assert.rejects(store.addObjective(manager, roster, { ...payload, poids: 0 }), err => err.status === 400);
  const added = await store.addObjective(manager, roster, payload);
  assert.equal(added.entretien_id, '', 'rattaché au collaborateur et à l’année, hors entretien');
  assert.ok(store.objectifsAnnee(await store.loadStore(), e.collaborateur_id, year).objectifs.some(o => o.id === added.id), 'visible dans les objectifs de l’année');
  const declared = await store.updateObjective(collab, { id: added.id, statut_suivi: 'Atteint', commentaire_suivi: 'Fait' }, roster);
  assert.equal(declared.a_valider, true, 'atteint déclaré par le collaborateur : à valider');
  const validated = await store.updateObjective(manager, { id: added.id, statut_suivi: 'Atteint', commentaire_suivi: 'Validé' }, roster);
  assert.equal(validated.a_valider, false, 'validé par le manager');
});
