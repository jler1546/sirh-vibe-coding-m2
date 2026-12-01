// Recette du périmètre d'Élodie : droits et cloisonnement (Mon espace, Annuaire, ADP), taux de complétion,
// fusion des 21 modèles de documents, filtres et confidentialité de l'Annuaire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, symlink, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { dossierCompletion, postalCodeValid, requiredDocuments } from '../adp-rules.js';
import { directoryMatches, siteLabel } from '../directory-filter.js';
import { directoryEmployees, scopedEmployees } from '../core-auth.mjs';
import { DOC_TEMPLATES } from '../ged-api.mjs';
import { TEMPLATES } from '../doc-templates.js';
import { parseCSV } from '../import-api.mjs';

const person = (id, extra = {}) => ({ id, prenom: 'Prénom' + id, nom: 'NOM' + id, email: `${id}@synapse360.test`, intitule_poste: 'Chargé de mission', code_service: 'RH', code_direction: 'DRH', code_etablissement: 'SIEGE', libelle_etablissement: 'Siège social - Nanterre', type_contrat: 'CDI', role: 'COLLABORATEUR', date_embauche: '2022-03-01', date_naissance: '1990-05-12', salaire_brut_mensuel: 3200, taux_temps_travail: 1, niveau_classification: 'Cadre', adresse_personnelle: '1 rue Privée', telephone_personnel: '0600000000', email_personnel: 'perso@example.com', ...extra });

// ---------- 2. Taux de complétion et pièces manquantes ----------
test('complétion : 100 % quand toutes les pièces obligatoires sont fournies', () => {
  const cdi = person('1');
  const docs = requiredDocuments(cdi).map(([category]) => ({ category, statut: 'accepte' }));
  const result = dossierCompletion(cdi, docs);
  assert.equal(result.percent, 100);
  assert.deepEqual(result.missing, []);
  assert.equal(result.required.length, 7);
});

test('complétion : une pièce « à remplacer » ou retirée ne compte pas comme fournie', () => {
  const cdi = person('1');
  const docs = requiredDocuments(cdi).map(([category]) => ({ category, statut: 'accepte' }));
  docs[0].statut = 'a_remplacer';
  docs[1].deleted = true;
  const result = dossierCompletion(cdi, docs);
  assert.equal(result.missing.length, 2);
  assert.equal(result.percent, Math.round(100 * 5 / 7));
  assert.deepEqual(result.missing.map(([, label]) => label), [requiredDocuments(cdi)[0][1], requiredDocuments(cdi)[1][1]]);
});

test('complétion : pièces selon le contrat et catégories visibles par la personne connectée', () => {
  assert.equal(requiredDocuments(person('2', { type_contrat: 'Stage' })).length, 5);
  assert.equal(dossierCompletion(person('2', { type_contrat: 'Stage' }), []).percent, 0);
  const visible = dossierCompletion(person('1'), [], { categories: ['Identité et droit au travail'] });
  assert.equal(visible.required.length, 1);
  assert.equal(dossierCompletion(person('1'), [], { categories: [] }).percent, 100);
});

test('coordonnées : code postal à 5 chiffres en France, format court à l’étranger', () => {
  assert.equal(postalCodeValid('92000'), true);
  assert.equal(postalCodeValid('92000', 'France'), true);
  assert.equal(postalCodeValid('12'), false);
  assert.equal(postalCodeValid('9200A', 'France'), false);
  assert.equal(postalCodeValid('SW1A 1AA', 'Royaume-Uni'), true);
  assert.equal(postalCodeValid(''), true);
});

// ---------- 3. Fusion des 21 modèles ----------
const POPULATION = [
  person('1'), person('2', { type_contrat: 'CDD', date_fin_contrat: '2027-01-31' }), person('3', { type_contrat: 'Stage', date_fin_contrat: '2027-02-28', niveau_classification: '' }),
  person('4', { type_contrat: 'Alternance', date_fin_contrat: '2027-07-31' }), person('5', { niveau_classification: 'Employé N2', taux_temps_travail: 0.8 }),
  person('6', { telephone_professionnel: '', intitule_poste: 'Développeur' }),
];
const BAD = /undefined|\bnull\b|NaN|\{\{|\}\}|\[object Object\]|Invalid Date/;
const texts = node => node == null ? [] : typeof node === 'string' || typeof node === 'number' ? [String(node)] : Array.isArray(node) ? node.flatMap(texts) : typeof node === 'object' ? Object.values(node).flatMap(texts) : [];

test('modèles : 21 modèles au catalogue, chacun connu du serveur', () => {
  assert.equal(TEMPLATES.length, 21);
  for (const template of TEMPLATES) assert.ok(DOC_TEMPLATES[template.id], template.id);
});

test('modèles : aucune variable vide ni mal formée, nom du salarié présent', () => {
  const services = { RH: 'Ressources humaines' };
  for (const template of TEMPLATES) {
    for (const employee of POPULATION) {
      const built = DOC_TEMPLATES[template.id].build({ ...employee, managerName: 'Anne MANAGER' }, services, '30/11/2026');
      if (!built) continue;
      const lines = texts(built.blocks).concat(built.title || DOC_TEMPLATES[template.id].title || '');
      for (const line of lines) assert.doesNotMatch(line, BAD, `${template.id} / ${employee.type_contrat} : « ${line} »`);
      assert.ok(lines.join(' ').includes(employee.nom), `${template.id} : nom absent`);
    }
  }
});

test('modèles : l’interface propose exactement ce que le serveur accepte de générer', () => {
  for (const template of TEMPLATES) {
    for (const employee of POPULATION) {
      const proposed = Boolean(template.applies(employee));
      const generated = Boolean(DOC_TEMPLATES[template.id].build({ ...employee, managerName: '' }, {}, '30/11/2026'));
      assert.equal(generated, proposed, `${template.id} / ${employee.type_contrat}`);
    }
  }
});

// ---------- 4. Annuaire : filtres et confidentialité ----------
const DIRECTORY = [
  person('10', { code_direction: 'DSI', code_service: 'DEV', code_etablissement: 'BUREAU_PARIS', libelle_etablissement: 'Bureau commercial', ville_professionnelle: 'Paris', intitule_poste: 'Développeur', competences_cles: 'SQL|Python' }),
  person('11', { code_direction: 'DSI', code_service: 'SUP', code_etablissement: 'SIEGE' }),
  person('12', { code_direction: 'DCOM', code_service: 'VENTE', code_etablissement: 'BUREAU_PARIS', libelle_etablissement: 'Bureau commercial', ville_professionnelle: 'Paris', prenom: 'Élise', nom: 'MEYER' }),
];
const services = { DEV: 'Développement', SUP: 'Support', VENTE: 'Ventes', RH: 'Ressources humaines' };
const directions = { DSI: 'Direction des systèmes d’information', DCOM: 'Direction commerciale' };
const ids = filters => DIRECTORY.filter(entry => directoryMatches(entry, filters, { services, directions })).map(entry => entry.id);

test('annuaire : recherche par nom, prénom sans accent, poste, service, direction et site', () => {
  assert.deepEqual(ids({ q: 'meyer' }), ['12']);
  assert.deepEqual(ids({ q: 'elise' }), ['12']);
  assert.deepEqual(ids({ q: 'développeur' }), ['10']);
  assert.deepEqual(ids({ q: 'support' }), ['11']);
  assert.deepEqual(ids({ q: 'commerciale' }), ['12']);
  assert.deepEqual(ids({ q: 'paris' }), ['10', '12']);
  assert.deepEqual(ids({ q: 'introuvable' }), []);
});

test('annuaire : filtres Site et Direction combinables entre eux et avec la recherche', () => {
  assert.deepEqual(ids({ site: 'BUREAU_PARIS' }), ['10', '12']);
  assert.deepEqual(ids({ direction: 'DSI' }), ['10', '11']);
  assert.deepEqual(ids({ site: 'BUREAU_PARIS', direction: 'DSI' }), ['10']);
  assert.deepEqual(ids({ site: 'BUREAU_PARIS', direction: 'DSI', service: 'SUP' }), []);
  assert.deepEqual(ids({ site: 'BUREAU_PARIS', q: 'meyer' }), ['12']);
});

test('annuaire : libellé de site avec sa ville, sans doublon', () => {
  assert.equal(siteLabel({ libelle_etablissement: 'Bureau commercial', ville_professionnelle: 'Paris' }), 'Bureau commercial - Paris');
  assert.equal(siteLabel({ libelle_etablissement: 'Siège social - Nanterre', ville_professionnelle: 'Nanterre' }), 'Siège social - Nanterre');
  assert.equal(siteLabel({ code_etablissement: 'SIEGE' }), 'SIEGE');
});

test('annuaire : seules les données professionnelles sont publiées (RGPD)', () => {
  const published = directoryEmployees({ collaborateurs: DIRECTORY });
  const forbidden = ['salaire_brut_mensuel', 'adresse_personnelle', 'telephone_personnel', 'email_personnel', 'date_naissance', 'type_contrat', 'niveau_classification', 'documents'];
  for (const entry of published) for (const key of forbidden) assert.equal(Object.hasOwn(entry, key), false, key);
  assert.equal(published[0].code_etablissement, 'BUREAU_PARIS');
});

// ---------- 1. Droits et cloisonnement ----------
test('droits : le collaborateur voit sa fiche, le manager son équipe, le RH toute l’entreprise', () => {
  const people = [person('100', { role: 'RH_ADMIN' }), person('200', { role: 'MANAGER' }), person('201', { id_manager: '200' }), person('202', { id_manager: '201' }), person('300')];
  const data = { collaborateurs: people };
  assert.deepEqual(scopedEmployees(people[2], data).map(e => e.id), ['201']);
  assert.deepEqual(scopedEmployees(people[1], data).map(e => e.id).sort(), ['200', '201', '202']);
  assert.equal(scopedEmployees(people[0], data).length, people.length);
});

test('droits (serveur réel) : Mon espace, Annuaire et ADP cloisonnés par rôle', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'synapse-recette-'));
  let server;
  try {
    const root = fileURLToPath(new URL('../', import.meta.url));
    await mkdir(join(dir, 'scripts')); await mkdir(join(dir, 'data'));
    for (const file of await readdir(root)) if (/\.(mjs|js)$/.test(file)) await copyFile(join(root, file), join(dir, file));
    for (const file of await readdir(join(root, 'scripts'))) if (file.endsWith('.mjs')) await copyFile(join(root, 'scripts', file), join(dir, 'scripts', file));
    await copyFile(join(root, 'data', 'collaborateurs-test.csv'), join(dir, 'data', 'collaborateurs-test.csv'));
    await symlink(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir');
    execFileSync(process.execPath, ['scripts/start-core.mjs', '--initialize-only'], { cwd: dir, stdio: 'pipe', env: { ...process.env, SYNAPSE_ROSTER_SOURCE: 'data/collaborateurs-test.csv' } });
    const roster = JSON.parse(await readFile(join(dir, 'data/.core-roster.json'), 'utf8'));
    const [headers, ...rows] = parseCSV(await readFile(join(dir, 'data/collaborateurs-test.csv'), 'utf8'));
    const password = rows[0][headers.indexOf('mot_de_passe')];
    const active = roster.collaborateurs.filter(p => !p.date_sortie && String(p.compte_actif || 'Oui').toLowerCase() !== 'non');
    const rh = active.find(p => p.role === 'RH_ADMIN');
    const manager = active.find(p => p.role === 'MANAGER' && active.some(x => x.id_manager === p.id));
    const employee = active.find(p => p.role === 'COLLABORATEUR' && p.id_manager !== manager.id && p.id !== rh.id);
    const outsider = active.find(p => p.id !== employee.id && p.id_manager !== manager.id && p.id !== manager.id && p.role === 'COLLABORATEUR');
    const socket = createServer(); await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve)); const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
    const base = 'http://127.0.0.1:' + port;
    server = spawn(process.execPath, ['server.mjs'], { cwd: dir, env: { ...process.env, SYNAPSE_ALLOW_LOCAL_FALLBACK: '1', SYNAPSE_PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error('Serveur non démarré')), 10000); server.once('exit', code => { clearTimeout(timer); reject(Error('Serveur arrêté ' + code)); }); server.stdout.once('data', () => { clearTimeout(timer); resolve(); }); });
    const call = (route, cookie, body) => fetch(base + route, body === undefined ? { headers: cookie ? { cookie } : {} } : { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
    const login = async who => { const res = await call('/api/auth/login', null, { email: who.email, password }); assert.equal(res.status, 200, who.id); return res.headers.get('set-cookie').split(';')[0]; };
    const [asEmployee, asManager, asRh] = [await login(employee), await login(manager), await login(rh)];

    // Mon espace : le collaborateur ne reçoit que sa fiche ; l'annuaire ne contient aucune donnée privée.
    const context = await (await call('/api/core/context', asEmployee)).json();
    assert.deepEqual(context.collaborateurs.map(p => p.id), [employee.id]);
    assert.ok(context.annuaire.length > 10);
    for (const entry of context.annuaire) for (const key of ['salaire_brut_mensuel', 'adresse_personnelle', 'telephone_personnel', 'email_personnel', 'date_naissance']) assert.equal(entry[key], undefined, key);
    assert.deepEqual(Object.keys(await (await call('/api/core/presence', asEmployee)).json()).sort(), ['absent', 'day']);
    // Mon espace : écritures du collaborateur limitées à une demande validée par les RH.
    assert.equal((await call('/api/core/self', asEmployee, { empId: employee.id, fields: { nom: 'X' } })).status, 403);
    assert.equal((await call('/api/ged/demande-submit', asEmployee, { empId: employee.id, fields: { code_postal_personnel: '12' } })).status, 400);
    assert.equal((await call('/api/ged/demande-submit', asEmployee, { empId: outsider.id, fields: { ville_personnelle: 'Lyon' } })).status, 403);
    // ADP / GED : dossier d'autrui refusé au collaborateur ; manager limité à son équipe ; génération réservée aux RH.
    assert.equal((await call('/api/ged/list', asEmployee, { empId: outsider.id })).status, 403);
    assert.equal((await call('/api/ged/list', asManager, { empId: outsider.id })).status, 403);
    const team = active.find(p => p.id_manager === manager.id);
    assert.equal((await call('/api/ged/list', asManager, { empId: team.id })).status, 200);
    for (const cookie of [asEmployee, asManager]) {
      assert.equal((await call('/api/ged/generate', cookie, { empId: employee.id, modele: 'attestation-emploi' })).status, 403);
      assert.equal((await call('/api/ged/completeness', cookie, {})).status, 403);
    }
    // RH : complétion de tous les dossiers, génération unitaire et en lot archivées.
    const completeness = await (await call('/api/ged/completeness', asRh, {})).json();
    assert.ok(Object.keys(completeness.byId).length >= active.length - 1);
    for (const value of Object.values(completeness.byId)) assert.ok(value.percent >= 0 && value.percent <= 100);
    const single = await call('/api/ged/generate', asRh, { empId: employee.id, modele: 'certificat-travail' });
    assert.equal(single.status, 200);
    const three = active.filter(p => p.type_contrat === 'CDI').slice(0, 3).map(p => p.id);
    const batch = await (await call('/api/ged/generate-batch', asRh, { empIds: three, modele: 'attestation-emploi', batchId: 'recette-test' })).json();
    assert.equal(batch.saved, 3);
    for (const empId of three) {
      const docs = (await (await call('/api/ged/list', asRh, { empId })).json()).documents;
      assert.ok(docs.some(doc => doc.generatedModele === 'attestation-emploi'), empId);
    }
    // Traçabilité : la génération est au journal du dossier.
    const journal = await (await call('/api/core/journal?empId=' + employee.id, asRh)).json();
    assert.ok(JSON.stringify(journal).includes('certificat') || JSON.stringify(journal).toLowerCase().includes('document'));
    // Hors session : tout est refusé.
    assert.equal((await call('/api/core/context', null)).status, 401);
    assert.equal((await call('/api/ged/list', null, { empId: employee.id })).status, 401);
  } finally {
    if (server) { server.kill(); await new Promise(resolve => server.exitCode === null ? server.once('exit', resolve) : resolve()); }
    await rm(dir, { recursive: true, force: true });
  }
});

// ---------- 5. Recette du 1er décembre : envois groupés, confirmations, charte limitée au périmètre ----------
const source = file => readFile(fileURLToPath(new URL('../' + file, import.meta.url)), 'utf8');

test('envois groupés : un double clic ne ferme pas la fenêtre et ne génère rien', async () => {
  const js = await source('adp-preview.js');
  // La fenêtre garde sa hauteur en passant au récapitulatif (le bouton reste sous le pointeur)…
  assert.match(js, /form\.style\.minHeight = next === 'recap' && batchDialog\.open \? `\$\{form\.offsetHeight\}px` : ''/);
  // … et un clic sur le voile dans les 600 ms d'un changement d'étape est ignoré.
  assert.match(js, /batchDialog\.addEventListener\('click', event => \{ if \(event\.target === batchDialog && \(busy \|\| !settled\(\)\)\) event\.stopImmediatePropagation\(\); \}, true\)/);
  assert.match(js, /if \(!settled\(\)\) return; \/\/ double clic sur « Vérifier le lot »/);
  assert.match(await source('adp-preview.css'), /\.adp-batch-form > \.modal-body \{ flex: 1 1 auto; \}/);
});

test('envois groupés : les destinataires de l’e-mail restent affichés avant la confirmation', async () => {
  const js = await source('adp-preview.js');
  const step = js.slice(js.indexOf('if (!emailConfirm) {'), js.indexOf('if (!settled()) return;', js.indexOf('if (!emailConfirm) {')));
  assert.ok(step.indexOf('sync();') >= 0 && step.indexOf('sync();') < step.indexOf('hint.textContent = `À : '), 'sync() réécrit l’aide : il doit passer avant l’annonce des destinataires');
});

test('confirmations : le message ne disparaît pas avec une fenêtre qui se ferme', async () => {
  const kit = await source('ui-kit.js');
  assert.match(kit, /dialog\[open\]:not\(\.is-closing\)/, 'une fenêtre en cours de fermeture ne reçoit pas le message');
  assert.match(kit, /const host = dialog\.querySelector\(':scope > #toast'\);\s*if \(host\) \(topDialog\(dialog\) \|\| document\.body\)\.append\(host\);/);
  const avatar = await source('avatar.js');
  const start = avatar.search(/const save = (async )?\(\) => \{/);
  assert.ok(start >= 0, 'fonction d’enregistrement du studio introuvable');
  const save = avatar.slice(start, avatar.indexOf('\n  };', start));
  assert.ok(save.indexOf('close();') < save.indexOf('onSave?.(saved);'), 'le studio se ferme avant d’afficher « Votre avatar est enregistré »');
});

test('tableaux de blocs : « Personnaliser » garde le focus clavier dans la zone éditée', async () => {
  const board = await source('board.js');
  const editing = board.slice(board.indexOf('function setEditing(on) {'), board.indexOf('customize.addEventListener('));
  assert.match(editing, /customize\.hidden = on;/);
  assert.match(editing, /panel\.tabIndex = -1; panel\.focus\(\{ preventScroll: true \}\);/, 'le bouton masqué ne doit pas renvoyer le focus en haut de page');
  assert.match(editing, /if \(!on\) \{ save\(\); customize\.focus\(\); return; \}/);
});

test('charte : la couche d’harmonie ne touche que Mon espace, l’Annuaire, l’ADP et la connexion', async () => {
  const css = (await source('harmonie-espace-annuaire-adp.css')).replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...css.matchAll(/(^|[{}])\s*([^{}@][^{}]*)\{/g)].map(match => match[2].trim()).filter(group => group && !group.startsWith('@'));
  assert.ok(selectors.length > 30);
  for (const group of selectors) for (const selector of group.split(/,(?![^(]*\))/)) {
    assert.match(selector.trim(), /^body\.charte-perimetre\b/, `règle hors périmètre : ${selector.trim()}`);
  }
  for (const page of ['index.html', 'activation.html', 'mon-espace.html', 'core-rh.html']) {
    assert.match(await source(page), /<link rel="stylesheet" href="harmonie-espace-annuaire-adp\.css">/, page);
  }
  for (const page of ['index.html', 'activation.html', 'mon-espace.html']) assert.match(await source(page), /<body class="[^"]*\bcharte-perimetre\b/, page);
  // core-rh.html sert aussi l'organigramme et le tableau de bord : la classe n'est posée que pour l'Annuaire et l'ADP.
  assert.doesNotMatch(await source('core-rh.html'), /<body class="[^"]*\bcharte-perimetre\b/);
  assert.match(await source('core-rh.js'), /document\.body\.classList\.toggle\('charte-perimetre',\['collaborateurs','adp'\]\.includes\(currentView\)\)/);
});

test('activation du compte : mêmes feuilles et même mise en page que la connexion', async () => {
  const html = await source('activation.html');
  for (const sheet of ['tokens.css', 'styles.css', 'components.css']) assert.match(html, new RegExp(`<link rel="stylesheet" href="${sheet.replace('.', '\\.')}">`), sheet);
  for (const id of ['activation-intro', 'activation-form', 'activation-done', 'password', 'password-confirm']) assert.match(html, new RegExp(`id="${id}"`), id);
  assert.match(html, /class="form-error" role="alert"/);
  assert.match(html, /class="login-theme-icon"/);
  assert.match(html, /<a class="link-button" href="index\.html">Retour à la connexion<\/a>/);
});

// ---------- 6. Choix d'Élodie du 1er décembre : raccourcis de Mon espace, fiche de l'Annuaire, GED de démonstration ----------
test('Mon espace : le bloc « Mes raccourcis » est de retour, sans bouton de demande en double', async () => {
  const js = await source('mon-espace.js');
  assert.match(js, /import \{ renderShortcuts, setupShortcuts,/);
  assert.match(js, /\$\{newcomerBanner\(connected, collData, collecte\)\}\s*\$\{renderShortcuts\(collData\.role, \{ proxy: gtaBlocked \}\)\}/);
  assert.match(js, /setupShortcuts\(container, \{ request: openRequest, documents: jumpToDocuments, cv: showCv \}\);/);
  assert.doesNotMatch(js, /<button[^>]*data-request-open/, '« Faire une demande RH » est une tuile des raccourcis, pas un bouton en double');
  // L'Accueil ouvre la demande via [data-request-open] : la tuile garde ce repère.
  assert.match(await source('accueil-tuiles.js'), /#ss-content \[data-request-open\]/);
  assert.match(js, /\.me-shortcut\[data-shortcut="demande"\] button'\)\?\.setAttribute\('data-request-open', ''\)/);
  // L'Accueil en tuiles reste l'accueil de tous : Mon espace ne redirige pas vers la tuile « Moi ».
  assert.doesNotMatch(js, /homeTilesEnabled/);
});

test('Annuaire : fiche au graphisme de la branche design (pas le bandeau rosé de Mon espace)', async () => {
  const css = await source('core-rh-charte.css');
  assert.doesNotMatch(css, /\.core-detail\.is-profile \.fiche-band \{[^}]*--color-bg-brand-soft/);
  assert.doesNotMatch(css, /Annuaire : graphisme aligné sur Mon espace/);
});

test('GED : un archivage long n’efface pas les documents déposés pendant qu’il tourne', async () => {
  const ged = await source('ged-api.mjs');
  const fn = ged.slice(ged.indexOf('export async function archiveSystemDocuments'), ged.indexOf('// ---- Liste des documents'));
  assert.match(fn, /const fresh = await loadGEDMeta\(\);/, 'la liste est relue juste avant l’enregistrement');
  assert.match(fn, /await saveGEDMeta\(fresh\);/);
  assert.doesNotMatch(fn, /saveGEDMeta\(meta\)/, 'la liste lue au début (périmée) n’est jamais enregistrée');
});
