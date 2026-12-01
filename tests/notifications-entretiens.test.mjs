// Cloche « Entretiens et performance » : une alerte = un test (annuel, mi-année, professionnel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { entretienItems } from '../notifications-api.mjs';

const TODAY = '2026-12-01';
const person = (id, prenom, nom, id_manager = '', extra = {}) => ({ id, prenom, nom, id_manager, statut_collaborateur: 'Courant', compte_actif: 'Oui', ...extra });
const people = [
  person('1002', 'Adam', 'BERNARD', '', { role: 'RH_ADMIN' }),
  person('1086', 'Hawa', 'BA', '1002', { role: 'MANAGER' }),
  person('1143', 'Ha', 'TRUONG', '1086', { role: 'COLLABORATEUR' }),
  person('1164', 'Léo', 'MARCHAND', '1086', { role: 'COLLABORATEUR' }),
  person('1168', 'Inès', 'ROUX', '1086', { role: 'COLLABORATEUR' }),
  person('1200', 'Paul', 'DURAND', '1300', { role: 'COLLABORATEUR' }),
  person('1300', 'Marc', 'LEROY', '1002', { role: 'MANAGER' }),
];
const user = id => ({ ...people.find(p => p.id === id) });
const hawa = user('1086'), ha = user('1143'), adam = user('1002'), marc = user('1300');
const CAMPAGNES = [
  { id: 'cA', type: 'Annuel', annee: 2026, statut: 'En cours', date_debut: '2026-10-05', date_cloture: '2026-12-18' },
  { id: 'cP', type: 'Professionnel', annee: 2026, statut: 'En cours', date_debut: '2026-09-14', date_cloture: '2027-01-31' },
];
let seq = 0;
const entretien = (collaborateur_id, evaluateur_id, type, extra = {}) => ({ id: `e${++seq}`, campagne_id: type === 'Annuel' ? 'cA' : 'cP', collaborateur_id, evaluateur_id, type, annee: 2026,
  statut: 'Brouillon', date_prevue: '', date_entretien: '', date_soumission: '', approuve_par_collaborateur: false, finalise_par_manager: false, rouvert_le: '', ...extra });
const store = (entretiens, extra = {}) => ({ campagnes: CAMPAGNES, entretiens, notifications: [], objectifs: [], potentiels: [], ...extra });
const items = (u, ep, today = TODAY, extra) => entretienItems(u, people, ep, today, extra);
const ids = list => list.map(i => i.id);
const todos = list => list.filter(i => i.kind === 'todo');

// ---------------------------------------------------------------- Bloc 3 · Signer
test('Signer · collaboratrice : un entretien à signer par entretien, et l’alerte disparaît après sa signature', () => {
  const annuel = entretien('1143', '1086', 'Annuel', { statut: 'Soumis', date_soumission: '2026-11-20T10:00:00Z' });
  const pro = entretien('1143', '1086', 'Professionnel', { statut: 'Soumis', date_soumission: '2026-11-16T10:00:00Z' });
  let list = items(ha, store([annuel, pro]));
  assert.deepEqual(list.map(i => i.title), ['Votre entretien annuel 2026 est à relire et signer', 'Votre entretien professionnel 2026 est à relire et signer']);
  assert.equal(list[0].href, `/entretien.html?id=${annuel.id}`);
  // Bug corrigé : après la signature du collaborateur (statut toujours « Soumis »), l'alerte disparaît.
  annuel.approuve_par_collaborateur = true;
  list = items(ha, store([annuel, pro]));
  assert.deepEqual(ids(list), [`ep-signer-${pro.id}`]);
});

test('Signer · manager : entretiens signés par ses collaborateurs à finaliser, avec noms, type, année et liens', () => {
  const list = items(hawa, store([
    entretien('1164', '1086', 'Professionnel', { statut: 'Soumis', approuve_par_collaborateur: true, date_soumission: '2026-11-25' }),
    entretien('1168', '1086', 'Annuel', { statut: 'Soumis', approuve_par_collaborateur: true, date_soumission: '2026-11-25' }),
    entretien('1143', '1086', 'Annuel', { statut: 'Soumis', date_soumission: '2026-11-25' }),
    entretien('1200', '1300', 'Annuel', { statut: 'Soumis', approuve_par_collaborateur: true, date_soumission: '2026-11-25' }),
  ]));
  const item = list.find(i => i.id === 'ep-a-finaliser');
  assert.equal(item.kind, 'todo');
  assert.equal(item.title, '2 entretiens signés par vos collaborateurs à finaliser');
  assert.equal(item.detail, 'Léo MARCHAND · entretien professionnel 2026, Inès ROUX · entretien annuel 2026');
  assert.deepEqual(item.links.map(l => l.label), ['Léo MARCHAND · entretien professionnel 2026', 'Inès ROUX · entretien annuel 2026']);
  assert.ok(item.links.every(l => l.href.startsWith('/entretien-manager.html?id=')));
});

test('Signer · collaboratrice : « votre manager a signé, il ne manque plus que votre signature »', () => {
  const e = entretien('1143', '1086', 'Annuel', { statut: 'Soumis', finalise_par_manager: true, date_soumission: '2026-11-20', date_finalisation_manager: '2026-11-22' });
  const [item] = items(ha, store([e]));
  assert.equal(item.title, 'Votre manager a signé votre entretien annuel 2026 : il ne manque plus que votre signature');
  assert.equal(item.kind, 'todo');
});

test('Signer · manager : collaborateur qui n’a pas signé depuis 15 jours, à relancer', () => {
  const late = entretien('1143', '1086', 'Annuel', { statut: 'Soumis', date_soumission: '2026-11-16T09:00:00Z' });
  const recent = entretien('1164', '1086', 'Annuel', { statut: 'Soumis', date_soumission: '2026-11-20T09:00:00Z' });
  const relances = items(hawa, store([late, recent])).filter(i => i.id.startsWith('ep-relancer-'));
  assert.deepEqual(relances.map(i => i.title), ['Ha TRUONG n’a pas signé son entretien annuel 2026 depuis 15 jours : le relancer']);
  assert.equal(relances[0].href, `/entretien-manager.html?id=${late.id}`);
});

test('Signer · collaborateur : info « signé, PDF dans Mes documents » seulement si le manager a signé en dernier ; jamais pour un manager', () => {
  const e = entretien('1143', '1086', 'Annuel', { statut: 'Signé' });
  const notifications = [
    { id: 'n1', type: 'entretien_signe', destinataire_id: '1143', entretien_id: e.id, message: 'x', created_at: '2026-11-30T10:00:00Z', lu_at: '' },
    { id: 'n2', type: 'entretien_soumis', destinataire_id: '1143', entretien_id: e.id, message: 'Votre manager a soumis votre entretien', created_at: '2026-11-20T10:00:00Z', lu_at: '' },
    { id: 'n3', type: 'finalisation_attendue', destinataire_id: '1086', entretien_id: e.id, message: 'y', created_at: '2026-11-21T10:00:00Z', lu_at: '' },
  ];
  const list = items(ha, store([e], { notifications }));
  assert.deepEqual(list.map(i => [i.kind, i.title, i.href]), [['info', 'Votre entretien annuel 2026 est signé : le compte rendu PDF est dans Mes documents', '/mon-espace.html#ss-docs']]);
  assert.equal(items(hawa, store([e], { notifications })).filter(i => i.kind === 'info').length, 0, 'manager : uniquement des « À faire »');
});

// ---------------------------------------------------------------- Bloc 2 · Soumettre
test('Soumettre · manager : entretien tenu, compte rendu à soumettre dans les 2 semaines (urgent à moins de 5 jours, puis en retard)', () => {
  const recent = entretien('1143', '1086', 'Annuel', { statut: 'En cours', date_prevue: '2026-11-27', date_entretien: '2026-11-27' });
  const old = entretien('1164', '1086', 'Professionnel', { statut: 'En cours', date_prevue: '2026-11-20', date_entretien: '2026-11-20' });
  const planned = entretien('1168', '1086', 'Annuel', { statut: 'Brouillon', date_prevue: '2026-12-10', date_entretien: '2026-12-10' });
  const list = items(hawa, store([recent, old, planned])).filter(i => i.id.startsWith('ep-a-soumettre-'));
  assert.deepEqual(list.map(i => [i.title, i.dueDate, i.priority]), [
    ['Entretien annuel 2026 de Ha TRUONG tenu le 27/11/2026 : compte rendu à soumettre', '2026-12-11', 'todo'],
    ['Entretien professionnel 2026 de Léo MARCHAND tenu le 20/11/2026 : compte rendu à soumettre', '2026-12-04', 'urgent'],
  ]);
  assert.equal(list[1].href, `/entretien-manager.html?id=${old.id}`);
  // Une fois soumis, l'alerte disparaît.
  old.statut = 'Soumis';
  assert.ok(!items(hawa, store([old])).some(i => i.id === `ep-a-soumettre-${old.id}`));
});

test('Soumettre · manager : entretien rouvert à corriger et soumettre à nouveau', () => {
  const e = entretien('1143', '1086', 'Annuel', { statut: 'En cours', rouvert_le: '2026-11-28T09:00:00Z', date_entretien: '2026-11-10' });
  const list = items(hawa, store([e])).filter(i => i.id.startsWith('ep-'));
  assert.deepEqual(list.map(i => i.title), ['Entretien annuel 2026 de Ha TRUONG rouvert : à corriger et soumettre à nouveau'], 'une seule alerte, pas aussi « tenu »');
});

test('Soumettre · collaborateur : plus d’information « votre manager a soumis », seulement « à signer »', () => {
  const e = entretien('1143', '1086', 'Annuel', { statut: 'Soumis', date_soumission: '2026-11-28' });
  const notifications = [{ id: 'n9', type: 'entretien_soumis', destinataire_id: '1143', entretien_id: e.id, message: 'Votre manager a soumis votre entretien.', created_at: '2026-11-28T10:00:00Z', lu_at: '' }];
  assert.deepEqual(items(ha, store([e], { notifications })).map(i => i.id), [`ep-signer-${e.id}`]);
});

// ---------------------------------------------------------------- Bloc 1 · Planifier
test('Planifier · manager : entretiens sans date prévue à planifier (avec noms, type, année)', () => {
  const sansDate = entretien('1143', '1086', 'Professionnel');
  const sansDate2 = entretien('1164', '1086', 'Annuel');
  const planifie = entretien('1168', '1086', 'Annuel', { date_prevue: '2026-12-10' });
  const list = items(hawa, store([sansDate, sansDate2, planifie]));
  const plan = list.find(i => i.id === 'ep-a-planifier');
  assert.equal(plan.title, '2 entretiens à planifier');
  assert.equal(plan.detail, 'Ha TRUONG · entretien professionnel 2026, Léo MARCHAND · entretien annuel 2026');
  assert.equal(list.find(i => i.id === 'ep-a-mener').title, '1 entretien à mener', 'l’entretien planifié reste à mener');
  sansDate.date_prevue = '2026-12-15'; sansDate2.date_prevue = '2026-12-16';
  assert.ok(!items(hawa, store([sansDate, sansDate2])).some(i => i.id === 'ep-a-planifier'), 'disparaît une fois planifié');
});

test('Planifier · collaborateur (info) : « votre entretien est prévu le … : préparez votre bilan »', () => {
  const e = entretien('1143', '1086', 'Professionnel', { date_prevue: '2026-12-10' });
  const [item] = items(ha, store([e]));
  assert.deepEqual([item.kind, item.title, item.href], ['info', 'Votre entretien professionnel 2026 est prévu le 10/12/2026 : préparez votre bilan', `/entretien.html?id=${e.id}`]);
  assert.equal(items(hawa, store([e])).filter(i => i.kind === 'info').length, 0, 'jamais d’information pour le manager');
});

// ---------------------------------------------------------------- Bloc 4 · Clôturer la campagne
test('Clôture · manager : « il vous reste N entretiens avant la clôture », à J-15 puis urgent à moins de 5 jours', () => {
  const es = [entretien('1143', '1086', 'Annuel', { date_prevue: '2026-12-10' }), entretien('1164', '1086', 'Annuel', { statut: 'En cours' }),
    entretien('1168', '1086', 'Annuel', { statut: 'Soumis', date_soumission: '2026-11-30' })];
  const at = day => items(hawa, store(es), day).find(i => i.id === 'ep-cloture-cA');
  assert.equal(at('2026-11-20'), undefined, 'J-28 : pas encore');
  const j15 = at('2026-12-03');
  assert.equal(j15.title, 'Il vous reste 2 entretiens avant la clôture du 18/12/2026 (campagne annuelle 2026)');
  assert.equal(j15.priority, 'todo');
  assert.match(j15.detail, /Après la clôture, un entretien non soumis est perdu/);
  assert.equal(at('2026-12-11').priority, 'todo', 'J-7 : encore « à faire »');
  assert.equal(at('2026-12-14').priority, 'urgent', 'J-4 : urgent');
  assert.equal(at('2026-12-19'), undefined, 'après la clôture : plus rien à faire');
});

test('Clôture · RH : entretiens non soumis après la date prévue et non signés depuis plus de 15 jours, regroupés par manager', () => {
  const es = [
    entretien('1143', '1086', 'Annuel', { date_prevue: '2026-11-20' }),
    entretien('1164', '1086', 'Professionnel', { statut: 'Soumis', date_soumission: '2026-11-10', approuve_par_collaborateur: true }),
    entretien('1168', '1086', 'Annuel', { statut: 'Soumis', date_soumission: '2026-11-25' }),
    entretien('1200', '1300', 'Annuel', { statut: 'En cours', date_prevue: '2026-11-25' }),
  ];
  const list = items(adam, store(es)).filter(i => i.id.startsWith('ep-bloques-'));
  assert.deepEqual(list.map(i => i.title), [
    'Hawa BA : 1 entretien non soumis après la date prévue et 1 entretien en attente de signature depuis plus de 15 jours',
    'Marc LEROY : 1 entretien non soumis après la date prévue',
  ]);
  assert.equal(list[0].detail, 'Ha TRUONG · entretien annuel 2026, Léo MARCHAND · entretien professionnel 2026');
  assert.equal(items(hawa, store(es)).filter(i => i.id.startsWith('ep-bloques-')).length, 0, 'réservé au RH');
  // Le RH qui évalue lui-même des entretiens ne les retrouve pas en double dans les entretiens bloqués.
  const own = items(adam, store([entretien('1086', '1002', 'Annuel', { date_prevue: '2026-11-20' })]));
  assert.ok(!own.some(i => i.id === 'ep-bloques-1002') && own.some(i => i.id === 'ep-a-mener'));
});

// ---------------------------------------------------------------- Bloc 5 · Suivre après la signature
test('Suivi · manager : objectifs déclarés atteints et propositions de compétences de son équipe à valider', () => {
  const signe = entretien('1143', '1086', 'Annuel', { statut: 'Signé', annee: 2025 });
  const autre = entretien('1200', '1300', 'Annuel', { statut: 'Signé', annee: 2025 });
  const objectifs = [{ id: 'o1', entretien_id: signe.id, a_valider: true }, { id: 'o2', entretien_id: signe.id, a_valider: true },
    { id: 'o3', entretien_id: signe.id, a_valider: false }, { id: 'o4', entretien_id: autre.id, a_valider: true }];
  const skills = [{ empId: '1164', status: 'pending' }, { empId: '1200', status: 'pending' }, { empId: '1168', status: 'approved' }];
  const list = entretienItems(hawa, people, store([signe, autre], { objectifs }), TODAY, { skills });
  const obj = list.find(i => i.id === 'ep-objectifs-a-valider'), comp = list.find(i => i.id === 'ep-competences-a-valider');
  assert.deepEqual([obj.title, obj.detail, obj.href], ['2 objectifs déclarés atteints à valider', 'Ha TRUONG · entretien annuel 2025', '/objectifs-equipe.html']);
  assert.deepEqual([comp.title, comp.detail], ['1 proposition de compétence à valider', 'Léo MARCHAND']);
});

test('Suivi · RH : collaborateurs évalués sans potentiel défini pour la 9-box', () => {
  const echelle = [{ libelle: 'Conforme', colonne_9box: 2 }];
  const es = [entretien('1143', '1086', 'Annuel', { statut: 'Signé', annee: 2025, evaluation_globale: 'Conforme' }),
    entretien('1164', '1086', 'Annuel', { statut: 'Signé', annee: 2025, evaluation_globale: 'Conforme' }),
    entretien('1168', '1086', 'Annuel', { statut: 'En cours' })];
  const item = items(adam, store(es, { echelle, potentiels: [{ collaborateur_id: '1164', potentiel: 2 }] })).find(i => i.id === 'ep-potentiels');
  assert.deepEqual([item.title, item.detail, item.href], ['1 collaborateur sans potentiel défini pour la 9-box', 'Ha TRUONG · entretien annuel 2025', '/rh-entretiens.html#9box']);
  assert.ok(!items(hawa, store(es, { echelle })).some(i => i.id === 'ep-potentiels'), 'réservé au RH');
});

// ---------------------------------------------------------------- Règles communes
test('Règles : manager et RH ne reçoivent que des « À faire », et chaque alerte a un lien direct', () => {
  const es = [entretien('1143', '1086', 'Annuel', { statut: 'Soumis', approuve_par_collaborateur: true, date_soumission: '2026-11-25' }),
    entretien('1164', '1086', 'Professionnel', { date_prevue: '2026-12-20' })];
  for (const u of [hawa, adam, marc]) assert.ok(items(u, store(es)).every(i => i.kind === 'todo' && i.href), u.nom);
  assert.ok(items(ha, store(es)).every(i => i.href));
});
