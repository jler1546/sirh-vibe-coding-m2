// Page Administration (fusion de « Paramètres avancés » et de l'ancien menu Administration) :
// accès, anciennes adresses, valeurs des référentiels, rôles et droits, RGPD avec e-mail d'information.
// La page Import / export de Marie et son moteur (administration-api.mjs, administration-csv.mjs) sont retirés.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn, execFile } from 'node:child_process';
import { createServer } from 'node:net';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { visibleNavigationItems } from '../navigation.js';
import { CHANGE_TYPES } from '../audit-log.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const base = { date_embauche: '2020-01-01', statut_collaborateur: 'Courant', compte_actif: 'Oui', type_contrat: 'CDI', code_service: 'COMPTA', code_direction: 'DAF', libelle_direction: 'Direction financière',
  code_etablissement: 'SIEGE', libelle_etablissement: 'Siège', code_entite_juridique: 'SYNSAS', entite_juridique: 'Synapse SAS', code_equipe: 'EQFIN', libelle_equipe: 'Finance' };
const people = [
  { ...base, id: '4812', role: 'RH_ADMIN', nom: 'Gestion', prenom: 'Alice', email: 'alice@example.org' },
  { ...base, id: '4813', role: 'RH_ADMIN', nom: 'Second', prenom: 'Bruno', email: 'bruno@example.org' },
  { ...base, id: '4820', role: 'MANAGER', nom: 'Chef', prenom: 'Carla', email: 'carla@example.org' },
  { ...base, id: '4811', role: 'COLLABORATEUR', nom: 'Échantillon', prenom: 'Jules', email: 'jules@example.org', email_personnel: 'jules.perso@example.net' },
  { ...base, id: '4830', role: 'COLLABORATEUR', nom: 'Ancien', prenom: 'Paul', email: 'paul@example.org', statut_collaborateur: 'Ancien collaborateur', date_sortie: '2019-12-31', compte_actif: 'Non' },
  { ...base, id: '4831', role: 'COLLABORATEUR', nom: 'Doublon', prenom: 'Zoé', email: '', compte_actif: 'Non' },
];

test('Menu : une seule entrée « Administration », réservée au RH', async () => {
  for (const role of ['RH_ADMIN', 'MANAGER', 'COLLABORATEUR', 'COMEX', 'SIRH_ADMIN'])
    assert.equal(visibleNavigationItems(role).some(item => item.id === 'administration'), false, role);
  const source = await readFile(join(root, 'navigation.js'), 'utf8');
  assert.doesNotMatch(source, /\/administration\/import-export/);
  assert.match(source, /SETTINGS_ITEM = Object\.freeze\(\{ id: 'settings', label: 'Administration'/);
  assert.match(source, /role === 'RH_ADMIN' && context && \(/);
  for (const file of ['administration-api.mjs', 'administration-csv.mjs', 'administration-import-export.html', 'administration-import-export.js', 'administration-roles.html'])
    assert.equal(existsSync(join(root, file)), false, file);
  // Plus aucune entrée du journal pour l'ancien moteur /api/administration/*.
  assert.equal(CHANGE_TYPES.some(type => [type.route].flat().filter(Boolean).some(route => route.includes('/api/administration/'))), false);
  for (const key of ['referential-add', 'referential-update', 'referential-delete', 'gdpr-erase', 'service-create', 'people-export']) assert.ok(CHANGE_TYPES.some(type => type.key === key), key);
  // Rôles et droits : types prêts mais inactifs tant que le widget reste une simulation (aucune route reconnue).
  const planned = CHANGE_TYPES.filter(type => type.planned).map(type => type.key);
  assert.deepEqual(planned, ['role-request', 'role-decision', 'role-revoke', 'role-scope']);
  const { changeTypeOf, changeCatalogue } = await import('../audit-log.mjs');
  assert.equal(changeTypeOf('POST', '/api/adp/export-log')?.key, 'people-export');
  assert.ok(changeCatalogue().filter(type => type.planned).length === 4);
});

test('Journal : widget en dernier dans l’Administration, onglet du Tableau de bord conservé avec un bandeau de transition', async () => {
  const settings = await readFile(join(root, 'settings-advanced.js'), 'utf8');
  const order = [...settings.matchAll(/\$\{section\('(set-[a-z]+)'/g)].map(match => match[1]);
  assert.deepEqual(order, ['set-nouveautes', 'set-analyses', 'set-import', 'set-export', 'set-referentiels', 'set-portail', 'set-roles', 'set-rgpd', 'set-journal']);
  assert.match(settings, /\['set-journal', 'clock', 'Journal'\]/);
  assert.match(settings, /renderAuditJournal\(journalHost, \{ embedded: true, filter \}\)/);
  const html = await readFile(join(root, 'core-rh.html'), 'utf8'), core = await readFile(join(root, 'core-rh.js'), 'utf8');
  // Le journal n'est plus dans le Tableau de bord : uniquement dans l'Administration (l'ancienne adresse y renvoie).
  assert.doesNotMatch(html, /id="tab-journal"|data-tab="journal"/);
  assert.doesNotMatch(core, /tabs: \[[^\]]*'journal'\]/);
  assert.match(core, /location\.hash==='#journal'\)location\.replace\('core-rh\.html\?view=parametrage#set-journal'\)/);
  // Deux affichages indépendants : plus d'état global partagé dans audit-view.js.
  const view = await readFile(join(root, 'audit-view.js'), 'utf8');
  assert.doesNotMatch(view, /^let (state|journal)\b/m);
  assert.match(view, /const views = new WeakMap\(\)/);
});

test('Widgets réductibles : en-tête bouton, tout réduire / tout agrandir, mémorisation, chargement à la demande', async () => {
  const settings = await readFile(join(root, 'settings-advanced.js'), 'utf8');
  // Chaque carte : un vrai bouton dans le titre, relié au contenu, réduit par défaut.
  assert.match(settings, /<h2 id="\$\{id\}-title"><button type="button" class="settings-card-toggle" aria-expanded="false" aria-controls="\$\{id\}-body">/);
  assert.match(settings, /<div class="settings-card-body" id="\$\{id\}-body" role="region" aria-labelledby="\$\{id\}-title" hidden>/);
  assert.match(settings, /data-fold-all="false">[\s\S]*Tout réduire[\s\S]*data-fold-all="true">[\s\S]*Tout agrandir/);
  // Mémorisation par widget, protégée, et « rien de mémorisé = réduit ».
  assert.match(settings, /const FOLD_KEY = id => `synapse:administration:\$\{id\}`/);
  assert.match(settings, /try \{ const value = localStorage\.getItem\(FOLD_KEY\(id\)\); return value === null \? DEFAULT_OPEN\.has\(id\) : value === '1'; \} catch \{ return DEFAULT_OPEN\.has\(id\); \}/);
  // Seul le bandeau des nouveautés est ouvert par défaut.
  assert.match(settings, /const DEFAULT_OPEN = new Set\(\['set-nouveautes'\]\);/);
  assert.match(settings, /try \{ localStorage\.setItem\(FOLD_KEY\(id\), open \? '1' : '0'\); \} catch \{\}/);
  // aria-expanded suit l'état ; le contenu est masqué (pas retiré) : la saisie en cours est conservée.
  assert.match(settings, /button\.setAttribute\('aria-expanded', String\(open\)\);\s*body\.hidden = !open;/);
  assert.doesNotMatch(settings, /body\.innerHTML = ''|body\.remove\(\)/);
  // Rôles et Journal chargés au premier dépliage ; le journal n'est rechargé automatiquement que s'il a déjà été ouvert.
  assert.match(settings, /const lazy = \{ 'set-roles': \(\) => setupRoles\(host, data\), 'set-journal': \(\) => loadJournal\(\),\s*'set-analyses': \(\) => import\('\.\/analyses-view\.js'\)/);
  assert.match(settings, /if \(!journalHost \|\| !journalLoaded\) return;/);
  // Lien dans l'en-tête : ne plie pas la carte ; sommaire et ancres déplient le widget visé.
  assert.match(settings, /if \(event\.target\.closest\('a'\)\) return;/);
  assert.match(settings, /openSection\(host\.querySelector\(link\.getAttribute\('href'\)\), \{ scroll: true \}\)/);
  assert.match(settings, /requestAnimationFrame\(\(\) => openSection\(target, \{ scroll: true \}\)\)/);
  const css = await readFile(join(root, 'components.css'), 'utf8');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.settings-card-toggle > \.ui-icon \{ transition: none; \} \}/);
  assert.match(css, /\.settings-card-toggle:focus-visible/);
});

test('Rôles et droits : le widget monte les 5 rôles et la matrice (logique de Marie inchangée)', async () => {
  const script = `
    const nodes = new Map();
    const make = id => ({ id, innerHTML: '', textContent: '', hidden: false, inert: true, value: '', dataset: {}, style: {},
      setAttribute() {}, getAttribute() { return null; }, addEventListener() {}, focus() {}, insertAdjacentHTML() {},
      querySelector: () => null, querySelectorAll: () => [], replaceChildren(...options) { this.options = options; if (!this.value && options[0]) this.value = options[0].value; } });
    const host = { innerHTML: '', querySelectorAll: () => [], querySelector(selector) { const id = selector.split(' ')[0]; if (!nodes.has(id)) nodes.set(id, make(id)); return nodes.get(id); } };
    globalThis.Option = class { constructor(text, value) { this.text = text; this.value = String(value ?? text); } };
    globalThis.sessionStorage = { getItem: () => null, setItem() {} };
    const { mountRolesWidget } = await import('./administration-roles.js');
    const { ROLES_MARKUP } = await import('./administration-roles-markup.js');
    mountRolesWidget(host, { role: 'RH_ADMIN', demo: true });
    const cards = nodes.get('#adm-role-cards').innerHTML;
    console.log(JSON.stringify({ cards: (cards.match(/data-role=/g) || []).length, head: nodes.get('#adm-role-head').innerHTML,
      rows: (nodes.get('#adm-role-body').innerHTML.match(/<tr>/g) || []).length, inert: nodes.get('#adm-roles-content').inert,
      markup: ROLES_MARKUP.includes('class="admin-scope adm-widget"'), hero: ROLES_MARKUP.includes('adm-hero') || ROLES_MARKUP.includes('/administration/') }));`;
  const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', script], { cwd: root });
  const result = JSON.parse(stdout.trim().split('\n').at(-1));
  assert.equal(result.cards, 5);
  for (const role of ['Collaborateur', 'Manager', 'Administrateur RH', 'COMEX', 'Administrateur SIRH']) assert.match(result.head, new RegExp(role));
  assert.ok(result.rows > 0);
  assert.equal(result.inert, false);
  assert.equal(result.markup, true);
  assert.equal(result.hero, false, 'ni bandeau ni liens vers les anciennes pages');
});

test('RGPD : e-mail envoyé avant l’effacement, rien d’effacé si l’envoi échoue', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'synapse-rgpd-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const file of ['settings-admin.mjs', 'rgpd-policy.js','rgpd-pseudonym.mjs','roster-store.mjs', 'data-source.mjs', 'preview-features.mjs', 'core-data.mjs']) await copyFile(join(root, file), join(dir, file));
  await mkdir(join(dir, 'data'), { recursive: true });
  const roster = join(dir, 'data/.core-roster.json');
  await writeFile(roster, JSON.stringify({ services: { COMPTA: 'Finance' }, collaborateurs: people }));
  const settings = await import(join(dir, 'settings-admin.mjs'));
  const actor = people[0];
  const notice = settings.erasureNotice({ person: people[3], reason: 'effacement', actor, date: '2026-11-23' });
  assert.equal(notice.subject, 'Suppression de vos données personnelles — Synapse 360');
  for (const part of ['23/11/2026', 'article 17', 'Ce qui est effacé', 'Ce qui est conservé', 'paie', 'alice@example.org']) assert.ok(notice.message.includes(part), part);
  assert.deepEqual(settings.noticeRecipient(people[3]), { to: 'jules.perso@example.net', source: 'personnel' });
  assert.deepEqual(settings.noticeRecipient(people[4]), { to: 'paul@example.org', source: 'professionnel' });
  assert.deepEqual(settings.noticeRecipient(people[5]), { to: '', source: null });

  const request = { actor, empId: '4830', reason: 'conservation', method: 'anonymize', confirmName: 'Paul Ancien', notify: true, ...notice };
  // Échec d'envoi : le profil reste intact.
  const failed = await settings.eraseProfile({ ...request, notifier: async () => ({ ok: false, reason: 'provider_error' }) });
  assert.equal(failed.code, 502);
  assert.equal(failed.emailFailed, true);
  assert.equal(JSON.parse(await readFile(roster, 'utf8')).collaborateurs.find(p => p.id === '4830').nom, 'Ancien');
  // Envoi réussi : au moment de l'envoi, rien n'est encore effacé ; destinataire = e-mail professionnel (pas d'adresse personnelle).
  const sent = [];
  const ok = await settings.eraseProfile({ ...request, notifier: async mail => {
    sent.push({ ...mail, nameAtSend: JSON.parse(await readFile(roster, 'utf8')).collaborateurs.find(p => p.id === '4830').nom });
    return { ok: true, simulated: true };
  } });
  assert.equal(ok.ok, true);
  assert.equal(ok.email.status, 'simulated');
  assert.equal(sent[0].to, 'paul@example.org');
  assert.equal(sent[0].nameAtSend, 'Ancien');
  assert.equal(JSON.parse(await readFile(roster, 'utf8')).collaborateurs.find(p => p.id === '4830').nom, 'ANONYME');
  // Doublon : pas d'e-mail ; sans adresse : refusé.
  assert.equal((await settings.eraseProfile({ actor, empId: '4831', reason: 'doublon', method: 'delete', confirmName: 'Zoé Doublon', notify: true, ...notice })).code, 400);
  assert.match((await settings.eraseProfile({ actor, empId: '4831', reason: 'effacement', method: 'anonymize', confirmName: 'Zoé Doublon', notify: true, ...notice })).error, /Aucune adresse/);
});

test('Administration : accès, redirections, référentiels, import, fiche, journal et RGPD', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'synapse-administration-'));
  let server;
  t.after(async () => {
    if (server && server.exitCode === null) {
      const closed = new Promise(resolve => server.once('exit', resolve));
      server.kill();
      await closed;
    }
    await rm(dir, { recursive: true, force: true });
  });
  for (const name of await readdir(root)) if (/\.(mjs|js|html)$/.test(name)) await copyFile(join(root, name), join(dir, name));
  await symlink(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir');
  const storage = join(dir, 'data/.sandbox-demo/administration');
  await mkdir(storage, { recursive: true });
  await writeFile(join(storage, '.core-roster.json'), JSON.stringify({ services: { COMPTA: 'Finance' }, directions: { DAF: 'Direction financière' }, collaborateurs: people }));
  const portSocket = createServer();
  await new Promise(resolve => portSocket.listen(0, '127.0.0.1', resolve));
  const { port } = portSocket.address();
  await new Promise(resolve => portSocket.close(resolve));
  server = spawn(process.execPath, ['server.mjs'], {
    cwd: dir, env: { ...process.env, SYNAPSE_PORT: String(port), SYNAPSE_SANDBOX_MODE: '1', SYNAPSE_SANDBOX_ID: 'administration', SYNAPSE_GTA_SEED: '0', SYNAPSE_OTP_EMAIL_API_KEY: '', SYNAPSE_OTP_EMAIL_FROM: '' }
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Le serveur ne démarre pas.')), 10000);
    server.once('exit', code => { clearTimeout(timer); reject(Error('Serveur arrêté : ' + code)); });
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.stdout.once('data', () => { clearTimeout(timer); resolve(); });
  });
  const origin = 'http://127.0.0.1:' + port;
  const call = (path, cookie, body) => fetch(origin + path, {
    redirect: 'manual', headers: { ...(cookie && { cookie }), 'Content-Type': 'application/json' },
    ...(body && { method: 'POST', body: JSON.stringify(body) })
  });
  const login = async role => {
    const response = await call('/api/auth/demo', undefined, { role });
    assert.equal(response.status, 200);
    return response.headers.get('set-cookie').split(';')[0];
  };
  const rh = await login('RH_ADMIN'), manager = await login('MANAGER'), collaborator = await login('COLLABORATEUR');
  const json = async (path, cookie, body, status = 200) => {
    const response = await call(path, cookie, body);
    const data = await response.json();
    assert.equal(response.status, status, path + ' ' + JSON.stringify(data));
    return data;
  };
  const roster = async () => JSON.parse(await readFile(join(storage, '.core-roster.json'), 'utf8'));
  const journal = async () => (await readFile(join(storage, '.core-runtime/journal-modifications.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line));

  // Accès : page et API refusées au manager, au collaborateur et en consultation « en tant que ».
  assert.equal((await call('/core-rh.html?view=parametrage', rh)).status, 200);
  for (const cookie of [manager, collaborator]) {
    const page = await call('/core-rh.html?view=parametrage', cookie);
    assert.equal(page.status, 403);
    assert.match(await page.text(), /Accès réservé/);
    assert.equal((await call('/administration/roles-droits', cookie)).status, 403);
    for (const path of ['/api/adp/settings/referentiels', '/api/adp/settings/erase-notice?empId=4811&reason=effacement']) assert.equal((await call(path, cookie)).status, 403, path);
    for (const path of ['/api/adp/settings/referentiel', '/api/adp/settings/service', '/api/adp/settings/erase', '/api/adp/export-log']) assert.equal((await call(path, cookie, { action: 'add', kind: 'direction', code: 'XX', label: 'Test' })).status, 403, path);
    // Journal des modifications : réservé au RH.
    assert.equal((await call('/api/core/journal', cookie)).status, 403);
  }
  // Les autres vues de core-rh restent ouvertes au manager.
  assert.equal((await call('/core-rh.html?view=collaborateurs', manager)).status, 200);
  // Anciennes adresses → bon widget.
  for (const [path, anchor] of [['/administration', '#set-import'], ['/administration/import-export', '#set-import'], ['/administration-import-export.html', '#set-import'], ['/administration/roles-droits', '#set-roles'], ['/administration-roles.html', '#set-roles']]) {
    const response = await call(path, rh);
    assert.equal(response.status, 303, path);
    assert.equal(response.headers.get('location'), '/core-rh.html?view=parametrage' + anchor, path);
  }
  // L'ancien moteur Import / export n'existe plus.
  assert.notEqual((await call('/api/administration/journal', rh)).status, 200);

  // Valeurs des référentiels : initialisées depuis les fiches.
  let { lists } = await json('/api/adp/settings/referentiels', rh);
  assert.deepEqual(lists.juridique.map(v => [v.code, v.label, v.count]), [['SYNSAS', 'Synapse SAS', 6]]);
  assert.deepEqual(lists.etablissement.map(v => v.code), ['SIEGE']);
  assert.deepEqual(lists.equipe.map(v => [v.code, v.service]), [['EQFIN', 'COMPTA']]);
  assert.equal(lists.direction.find(v => v.code === 'DAF').services, 1, 'service COMPTA rattaché à DAF via les fiches');
  // Ajouts : service (route existante), direction, établissement, équipe, structure juridique.
  const ref = (body, status) => json('/api/adp/settings/referentiel', rh, body, status);
  assert.equal((await json('/api/adp/settings/service', rh, { label: 'Paie', code: 'PAIE', direction: 'DAF' })).service.code, 'PAIE');
  await ref({ action: 'add', kind: 'direction', code: 'DRH', label: 'Direction des ressources humaines' });
  await ref({ action: 'add', kind: 'etablissement', code: 'LYON', label: 'Agence de Lyon', adresse: '1 rue de la République', code_postal: '69001', ville: 'Lyon' });
  await ref({ action: 'add', kind: 'equipe', code: 'EQPAIE', label: 'Équipe paie', service: 'PAIE' });
  await ref({ action: 'add', kind: 'juridique', code: 'SYNLAB', label: 'Synapse Lab SAS' });
  // Contrôles : code en double, format, nature de contrat non modifiable, suppressions refusées si utilisées.
  assert.match((await ref({ action: 'add', kind: 'direction', code: 'drh', label: 'Doublon' }, 409)).error, /existe déjà/);
  assert.match((await ref({ action: 'add', kind: 'direction', code: 'D-1', label: 'Tiret' }, 400)).error, /2 à 10/);
  assert.match((await ref({ action: 'add', kind: 'equipe', code: 'EQX', label: 'Sans service' }, 400)).error, /service/);
  assert.match((await ref({ action: 'add', kind: 'contrat', code: 'CDI2', label: 'CDI bis' }, 400)).error, /natures de contrat/);
  assert.match((await ref({ action: 'delete', kind: 'juridique', code: 'SYNSAS' }, 409)).error, /6 fiche/);
  assert.match((await ref({ action: 'delete', kind: 'direction', code: 'DAF' }, 409)).error, /Suppression impossible/);
  assert.match((await ref({ action: 'delete', kind: 'service', code: 'PAIE' }, 409)).error, /équipe/);
  // Libellé modifiable, recopié dans les fiches rattachées.
  const renamed = await ref({ action: 'update', kind: 'etablissement', code: 'SIEGE', label: 'Siège social - Nanterre', adresse: '18 avenue des Bureaux', code_postal: '92000', ville: 'Nanterre' });
  assert.equal(renamed.updatedPeople, 6);
  assert.ok((await roster()).collaborateurs.every(p => p.libelle_etablissement === 'Siège social - Nanterre'));
  // Fiche collaborateur : la nouvelle valeur est acceptée et son libellé recopié ; valeur inconnue refusée.
  const edited = await json('/api/core/person', rh, { empId: '4811', fields: { code_direction: 'DRH', code_etablissement: 'LYON' } });
  assert.equal(edited.fields.libelle_direction, 'Direction des ressources humaines');
  assert.equal(edited.fields.libelle_etablissement, 'Agence de Lyon');
  assert.match((await json('/api/core/person', rh, { empId: '4811', fields: { code_direction: 'INCONNUE' } }, 400)).error, /référentiel/);
  // La valeur n'est plus libre : direction DRH utilisée → suppression refusée ; juridique SYNLAB libre → supprimée.
  await ref({ action: 'delete', kind: 'direction', code: 'DRH' }, 409);
  await ref({ action: 'delete', kind: 'juridique', code: 'SYNLAB' });
  // Import : la nouvelle valeur est acceptée, une valeur absente du référentiel est rejetée.
  const csv = rows => ['id_collaborateur;nom;prenom;date_embauche;type_contrat;code_service;intitule_poste;code_direction;code_etablissement', ...rows].join('\n');
  const analysis = await json('/api/import/analyze?type=dossier', rh, { csvContent: csv(['5001;Neuf;Nina;2026-12-01;CDI;PAIE;Gestionnaire paie;DRH;LYON', '5002;Faux;Fred;2026-12-01;CDI;PAIE;Gestionnaire paie;ZZZ;LYON']), mode: 'create' });
  const byId = Object.fromEntries(analysis.rows.map(row => [row.id, row]));
  assert.equal(byId['5001'].errors.length, 0, JSON.stringify(byId['5001'].errors));
  assert.ok(byId['5002'].errors.some(error => error.column === 'code_direction' && /référentiel/.test(error.problem)));
  ({ lists } = await json('/api/adp/settings/referentiels', rh));
  assert.equal(lists.direction.find(v => v.code === 'DRH').count, 1);

  // « En tant que » un autre RH : mêmes droits que lui ; la modification est tracée à l'auteur réel, avec le profil utilisé.
  assert.equal((await call('/api/auth/proxy/start', rh, { targetId: '4813' })).status, 200);
  assert.equal((await call('/core-rh.html?view=parametrage', rh)).status, 200);
  assert.equal((await call('/api/adp/settings/referentiels', rh)).status, 200);
  assert.equal((await call('/api/adp/settings/referentiel', rh, { action: 'add', kind: 'direction', code: 'PROXY', label: 'En tant que' })).status, 200);
  // Le journal est écrit à la fin de la réponse : quelques essais courts.
  let proxied = null;
  for (let i = 0; i < 20 && !proxied; i++) {
    proxied = (await json('/api/core/journal', rh)).entries.find(entry => entry.proxyFor && entry.type === 'referential-add');
    if (!proxied) await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.ok(proxied, 'action « en tant que » tracée');
  assert.equal(proxied.proxyFor.id, '4813');
  assert.notEqual(proxied.actorId, '4813');
  assert.equal((await call('/api/adp/settings/referentiel', rh, { action: 'delete', kind: 'direction', code: 'PROXY' })).status, 200);
  assert.equal((await call('/api/auth/proxy/stop', rh, {})).status, 200);

  // RGPD : modèle d'e-mail, destinataire personnel, envoi simulé, journal sans adresse ni message.
  const notice = await json('/api/adp/settings/erase-notice?empId=4811&reason=effacement&method=anonymize', rh);
  assert.equal(notice.to, 'jules.perso@example.net');
  assert.equal(notice.simulated, true);
  assert.equal(notice.subject, 'Suppression de vos données personnelles — Synapse 360');
  const message = notice.message + '\nMessage personnalisé : merci pour ces années.';
  const erased = await json('/api/adp/settings/erase', rh, { empId: '4811', reason: 'effacement', method: 'anonymize', confirmName: 'Jules Échantillon', notify: true, subject: notice.subject, message });
  assert.equal(erased.email.status, 'simulated');
  assert.equal((await roster()).collaborateurs.find(p => p.id === '4811').nom, 'ANONYME');
  await json('/api/adp/settings/erase', rh, { empId: '4831', reason: 'doublon', method: 'delete', confirmName: 'Zoé Doublon', notify: true, subject: 'x', message: 'x'.repeat(30) }, 400);

  // Export : tracé au journal (origine, population, format, nombre de personnes et colonnes), sans aucune donnée exportée.
  const exportLog = await json('/api/adp/export-log', rh, { source: 'administration', population: 'tous', format: 'xlsx', people: 5, columns: ['id', 'nom', 'prenom', 'salaire', 'naissance'] });
  assert.match(exportLog.summary, /Administration · Excel · 5 personnes \(actuels et anciens\) · 5 colonnes · dont données salariales : Salaire brut mensuel/);
  await json('/api/adp/export-log', rh, { source: 'tableau-de-bord', population: ['courants'], format: 'csv', people: 4, columns: ['id'] });
  await json('/api/adp/export-log', rh, { source: 'administration', population: 'tous', format: 'xlsx', people: 5, columns: ['inconnue'] }, 400);
  await json('/api/adp/export-log', rh, { source: 'ailleurs', population: 'tous', format: 'xlsx', people: 5, columns: ['id'] }, 400);

  // Le journal est écrit à la fin de chaque réponse : quelques essais courts.
  let exports = [];
  for (let i = 0; i < 20 && exports.length < 2; i++) {
    exports = (await journal()).filter(entry => entry.type === 'people-export');
    if (exports.length < 2) await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(exports.length, 2);
  const entries = await journal();
  assert.match(exports[1].summary, /Tableau de bord · CSV · 4 personnes \(collaborateurs actuels\) · 1 colonne · sans donnée salariale/);
  assert.equal(exports[0].changes.length, 0);
  // L'auteur figure (c'est lui qui exporte) ; aucune personne exportée n'apparaît.
  assert.ok(exports.every(entry => entry.targetId === null && entry.affectedCount === 0));
  assert.doesNotMatch(JSON.stringify(exports.map(entry => [entry.summary, entry.changes])), /Second|Chef|Échantillon|Ancien|4813|4811/);
  for (const key of ['service-create', 'referential-add', 'referential-update', 'referential-delete', 'profile-hr-edit', 'gdpr-erase']) assert.ok(entries.some(entry => entry.type === key), key);
  assert.ok(entries.some(entry => entry.type === 'referential-add' && /Établissement LYON/.test(entry.summary)));
  const gdpr = entries.find(entry => entry.type === 'gdpr-erase');
  // Synthèse homogène (méthode · motif · champs par catégorie · e-mail) et code pseudonyme à la place du nom.
  assert.match(gdpr.summary, /^Anonymisation définitive · motif : Demande d’effacement de la personne \(article 17 du RGPD\) · \d+ champs : identité, coordonnées.* · e-mail envoyé : simulé \(aucun envoi réel\)$/);
  assert.match(gdpr.targetName, /^Profil [0-9A-F]{6}$/);
  assert.equal(gdpr.changes.length, 0);
  assert.doesNotMatch(gdpr.summary, /avatar_initiales|anonymise_le|\(effacé\)/);
  const raw = JSON.stringify(gdpr);
  assert.doesNotMatch(raw, /jules\.perso@example\.net|merci pour ces années|Échantillon/);
});
