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

test('droits de lecture : brouillon préparable par le collaborateur, invisible à un autre manager', async () => {
  const { data, e, roster, manager, collab } = await pick();
  assert.equal(store.detail(data, manager, e.id, roster).role, 'manager');
  const vue = store.detail(data, collab, e.id, roster);
  assert.equal(vue.role, 'collaborateur');
  assert.equal(vue.editable.collaborateur, true, 'le collaborateur peut préparer ses sections');
  assert.equal(vue.entretien.bilan_manager, '', 'rien du manager n’est saisi au statut Brouillon');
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
  // Plus d'information « soumis » : l'alerte « à relire et signer » de la cloche suffit.
  assert.ok(!(await store.loadStore()).notifications.some(n => n.entretien_id === e.id && n.type === 'entretien_soumis'));
  await assert.rejects(store.managerSave(manager, roster, { id: e.id, bilan_manager: 'modif' }), /déjà été soumis/);
  const commente = await store.collaboratorSave(collab, roster, { id: e.id, bilan_collaborateur: 'Mon bilan', souhaits_evolution: 'Évoluer', competences: [{ id: competences[0].id, commentaire_collaborateur: 'Merci', note: 1 }] });
  assert.equal(commente.competences[0].note, 4, 'le collaborateur ne modifie pas la note du manager');
  const approuve = await store.collaboratorApprove(collab, roster, e.id);
  assert.equal(approuve.entretien.statut, 'Soumis');
  const signe = await store.managerFinalize(manager, roster, e.id);
  assert.equal(signe.entretien.statut, 'Signé');
  // Le manager a signé en dernier : le collaborateur est informé, avec le type et l'année de l'entretien.
  assert.match((await store.loadStore()).notifications.find(n => n.entretien_id === e.id && n.type === 'entretien_signe').message, /^Votre entretien .+ \d{4} est signé : le compte rendu PDF est dans Mes documents\.$/);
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

test('verrouillage après « Vu et approuvé » et réouverture par le manager (CDC §7.3)', async () => {
  const { e, roster, manager, collab } = await pick();
  const data = await store.loadStore();
  const competences = data.competences.filter(c => c.entretien_id === e.id).map(c => ({ id: c.id, note: 3, commentaire_manager: '' }));
  const objectifs = [40, 30, 30].map((poids, i) => ({ libelle: `O${i + 1}`, indicateur: 'I', echeance: '2027-12-31', poids }));
  const payload = { id: e.id, bilan_manager: 'Bilan', evaluation_globale: 'Atteint', competences, objectifs, soumettre: true };
  await store.managerSave(manager, roster, payload);
  await store.collaboratorApprove(collab, roster, e.id);
  assert.equal(store.detail(await store.loadStore(), collab, e.id, roster).editable.collaborateur, false);
  await assert.rejects(store.collaboratorSave(collab, roster, { id: e.id, bilan_collaborateur: 'changé' }), /verrouillées/);
  await assert.rejects(store.managerReopen(collab, roster, e.id), /évaluateur/);
  const rouvert = await store.managerReopen(manager, roster, e.id);
  assert.equal(rouvert.entretien.statut, 'En cours');
  assert.equal(rouvert.entretien.approuve_par_collaborateur, false);
  assert.ok((await store.loadStore()).notifications.some(n => n.destinataire_id === collab.id && n.type === 'entretien_rouvert'));
  assert.equal((await store.managerSave(manager, roster, payload)).entretien.statut, 'Soumis', 'resoumission possible');
});

test('cycle de vie des campagnes : calendrier automatique, démarrage et clôture (CDC §7.1)', async () => {
  const { roster, rh, manager } = await pick();
  const nom = `Campagne cycle ${Date.now()}`;
  const { campagne } = await store.createCampaign(rh, roster, { nom, type: 'Annuel', date_debut: '2099-01-02', date_cloture: '2099-02-28', population_type: 'tous' });
  assert.equal(campagne.statut, 'Brouillon');
  const data = structuredClone(await store.loadStore()); // copie : la simulation de dates ne touche pas les autres tests
  const c = data.campagnes.find(x => x.id === campagne.id);
  assert.equal(store.applyCampaignCalendar(data, '2099-01-02'), true);
  assert.equal(c.statut, 'En cours', 'démarre le jour de la date de début');
  store.applyCampaignCalendar(data, '2099-03-01');
  assert.equal(c.statut, 'Clôturée', 'clôturée le lendemain de la date de clôture');
  const { campagne: c2 } = await store.createCampaign(rh, roster, { nom: nom + ' bis', type: 'Annuel', date_debut: '2099-01-02', date_cloture: '2099-02-28', population_type: 'classification', population_valeurs: ['Inexistante'] }).catch(err => ({ campagne: null, err }));
  assert.equal(c2, null, 'population par classification vide refusée');
  await assert.rejects(store.changeCampaignStatus(manager, { id: campagne.id, action: 'close' }), /réservé aux RH/);
  const { campagne: c3 } = await store.createCampaign(rh, roster, { nom: nom + ' ter', type: 'Annuel', date_debut: '2099-01-02', date_cloture: '2099-02-28', population_type: 'tous' });
  assert.equal((await store.changeCampaignStatus(rh, { id: c3.id, action: 'start' })).statut, 'En cours');
  assert.equal((await store.changeCampaignStatus(rh, { id: c3.id, action: 'close' })).statut, 'Clôturée');
  const e3 = (await store.loadStore()).entretiens.find(x => x.campagne_id === c3.id);
  await assert.rejects(store.managerSave({ id: e3.evaluateur_id, role: 'MANAGER' }, roster, { id: e3.id, bilan_manager: 'x' }), /clôturée/);
});

test('PDF officiel : référence, confidentiel, classification et cadres de signature', async () => {
  const { roster, rh } = await pick();
  const data = await store.loadStore();
  const signe = data.entretiens.find(x => x.statut === 'Signé' && x.type === 'Annuel');
  const r2 = { ...roster, collaborateurs: [...roster.collaborateurs, { id: signe.collaborateur_id, prenom: 'Lou', nom: 'SIGNE', classification: 'Agent de maîtrise', intitule_poste: 'Analyste', code_service: 'FIN', id_manager: signe.evaluateur_id }] };
  const text = store.entretienPdf(data, rh, signe.id, r2).buffer.toString('latin1');
  for (const s of ['CONFIDENTIEL', `EA-${signe.annee}-${signe.collaborateur_id}`, 'Agent de ma', 'Validation et signatures', 'Signature :', 'Times-Italic', 'Paraphes']) assert.ok(text.includes(s), s);
});

test('signature : le manager d’abord, le collaborateur ensuite → statut Signé, aucune information pour sa propre action', async () => {
  const { e, roster, manager, collab } = await pick();
  const data = await store.loadStore();
  const competences = data.competences.filter(c => c.entretien_id === e.id).map(c => ({ id: c.id, note: 3, commentaire_manager: 'Bien' }));
  const objectifs = [40, 30, 30].map((poids, i) => ({ libelle: `Objectif ${i + 1}`, indicateur: 'Indicateur', echeance: '2027-12-31', poids }));
  await store.managerSave(manager, roster, { id: e.id, bilan_manager: 'Bilan', evaluation_globale: 'Dépasse les attentes', competences, objectifs, soumettre: true });
  assert.equal((await store.managerFinalize(manager, roster, e.id)).entretien.statut, 'Soumis', 'le manager signe d’abord');
  assert.equal((await store.collaboratorApprove(collab, roster, e.id)).entretien.statut, 'Signé');
  const notes = (await store.loadStore()).notifications.filter(n => n.entretien_id === e.id);
  assert.equal(notes.filter(n => n.type === 'entretien_signe').length, 0, 'pas d’information pour confirmer sa propre signature');
  assert.equal(notes.filter(n => n.destinataire_id === e.evaluateur_id).length, 0, 'aucune information pour le manager');
});
