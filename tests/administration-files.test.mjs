import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultSchema, headersFor, makeCsv, readTable } from '../administration-csv.mjs';
import { visibleNavigationItems } from '../navigation.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const create = headersFor('create', defaultSchema);
const update = headersFor('update', defaultSchema);
const before = { id: '4812', matricule_paie: 'PAIE-4812', role: 'RH_ADMIN', nom: 'Gestion', prenom: 'Alice', date_naissance: '1990-01-01', email: 'alice@example.org' };
const member = { id: '4811', role: 'COLLABORATEUR', nom: 'Échantillon', prenom: 'Jules', date_naissance: '1994-02-24', email: 'jules@example.org' };
const make = (type, csv, options) => ({ type, filename: 'test.csv', schemaVersion: 1, content: Buffer.from(csv).toString('base64'), options });

test('Administration : visible en dernier uniquement pour les RH et compatible Windows-1252', () => {
  assert.equal(visibleNavigationItems('RH_ADMIN').at(-1).id, 'administration');
  assert.deepEqual(visibleNavigationItems('COMEX').map(item => item.id), ['home']);
  assert.equal(visibleNavigationItems('SIRH_ADMIN').at(-1).href, '/administration/roles-droits');
  assert.equal(visibleNavigationItems('MANAGER').some(item => item.id === 'administration'), false);
  assert.equal(visibleNavigationItems('RH_ADMIN', { proxy: {} }).some(item => item.id === 'administration'), false);
  const text = 'nom\tprenom\tdate_naissance\temail\r\nCafé\tÉloïse\t1990-01-02\te@example.org\r\n';
  const parsed = readTable(Buffer.from(text, 'latin1'), 'create', defaultSchema);
  assert.equal(parsed.encoding, 'Windows-1252');
  assert.equal(parsed.separator, '\t');
  assert.equal(parsed.rows[0].cells[1], 'Éloïse');
});

test('Administration : droits, validation, séquence concurrente, export, journal et annulation', async t => {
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
  await writeFile(join(storage, '.core-roster.json'), JSON.stringify({ services: {}, collaborateurs: [before, member] }));
  const portSocket = createServer();
  await new Promise(resolve => portSocket.listen(0, '127.0.0.1', resolve));
  const { port } = portSocket.address();
  await new Promise(resolve => portSocket.close(resolve));
  server = spawn(process.execPath, ['server.mjs'], {
    cwd: dir, env: { ...process.env, SYNAPSE_PORT: String(port), SYNAPSE_SANDBOX_MODE: '1', SYNAPSE_SANDBOX_ID: 'administration', SYNAPSE_GTA_SEED: '0' }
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
  const rh = await login('RH_ADMIN');
  const collaborator = await login('COLLABORATEUR');
  const api = async (path, data) => {
    const response = await call('/api/administration/' + path, rh, data);
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    return body;
  };
  const comex = await login('COMEX');
  const sirh = await login('SIRH_ADMIN');
  for (const [role, cookie] of [['COMEX', comex], ['SIRH_ADMIN', sirh]]) {
    const response = await call('/api/core/context', cookie);
    assert.equal(response.status, 200);
    const context = await response.json();
    assert.equal(context.role, role);
    assert.deepEqual(context.annuaire, []);
    assert.deepEqual(context.organigramme, []);
    assert.deepEqual(context.collaborateurs.map(person => person.id), [context.connectedUserId]);
    assert.equal((await call('/api/core/person?id=4812', cookie)).status, 403);
    assert.equal((await call('/api/administration/journal', cookie)).status, 403);
    assert.equal((await call('/administration/import-export', cookie)).status, 403);
  }
  assert.equal((await call('/administration/roles-droits', comex)).status, 403);
  assert.equal((await call('/administration/roles-droits', sirh)).status, 200);
  assert.equal((await call('/administration', sirh)).headers.get('location'), '/administration/roles-droits');
  const loginPage = await (await call('/index.html')).text();
  assert.match(loginPage, /data-demo-role="COMEX"/);
  assert.match(loginPage, /data-demo-role="SIRH_ADMIN"/);
  const direct = await call('/administration/import-export', collaborator);
  assert.equal(direct.status, 403);
  assert.match(await direct.text(), /Accès réservé/);
  assert.equal((await call('/api/administration/journal', collaborator)).status, 403);
  assert.equal((await call('/administration', rh)).headers.get('location'), '/administration/import-export');
  assert.match(await (await call('/administration/import-export', rh)).text(), /03 · Journal/);
  const rolesPage = await call('/administration/roles-droits', rh);
  assert.equal(rolesPage.status, 200);
  assert.match(await rolesPage.text(), /class="admin-scope"/);
  assert.equal((await call('/administration/roles-droits', collaborator)).status, 403);

  const wrongHeader = await api('analyze', make('create', makeCsv(['matricule', ...create], [])));
  assert.match(wrongHeader.error, /Retirez la colonne matricule/);
  const source = make('create', makeCsv(create, [
    ['Exemple', 'Amélie', '1980-02-01', 'amelie@example.org'],
    ['Exemple', 'Benoît', '1980-02-02', 'benoit@example.org'],
    ['Exemple', 'Corinne', '1980-02-03', 'corinne@example.org'],
    ['Exemple', '', '2026-02-31', 'invalide']
  ]));
  const control = await api('analyze', source);
  assert.equal(control.rejected, 1);
  assert.equal(control.rows[3].issues.length, 3);
  assert.equal(control.previous, 4812);
  const initial = await api('import', source);
  assert.equal(initial.imported, 3);
  assert.deepEqual(initial.rows.slice(0, 3).map(row => row.matricule), ['004813', '004814', '004815']);

  const addOne = suffix => api('import', make('create', makeCsv(create, [['Concurrent', suffix, '1991-11-11', suffix + '@example.org']])));
  const parallel = await Promise.all([addOne('Alpha'), addOne('Beta')]);
  assert.deepEqual(parallel.map(value => value.rows[0].matricule).sort(), ['004816', '004817']);

  const sparse = fields => update.map(column => fields[column] ?? '');
  const updateCsv = fields => makeCsv(update, fields.map(sparse));
  const invalid = make('update', updateCsv([
    { matricule: '004813', prenom: 'Modifiée' },
    { matricule: '4811', nom: member.nom, prenom: member.prenom, date_naissance: member.date_naissance }
  ]));
  const refused = await api('import', invalid);
  assert.equal(refused.refused, true);
  assert.equal(refused.rows[1].issues[0].suggestion, '004811');

  const patch = make('update', updateCsv([{ matricule: '004813', prenom: 'Amélie corrigée' }]));
  const modification = await api('import', patch);
  assert.equal(modification.changesCount, 1);
  const impact = await api('undo-impact?reference=' + modification.reference);
  assert.equal(impact.impact[0].group, 'unchanged');
  await api('undo', { reference: modification.reference, scope: 'unchanged', signature: impact.signature });
  const base = await readFile(join(storage, '.core-roster.json'), 'utf8');
  assert.equal(JSON.parse(base).collaborateurs.find(person => person.id === '004813').prenom, 'Amélie');
  const exported = await call('/api/administration/export', rh, { type: 'update', format: 'csv', scope: 'all' });
  assert.equal(exported.status, 200);
  assert.match(await exported.text(), /^matricule;/);
  const journal = await api('journal');
  assert.ok(journal.operations.some(row => row.direction === 'undo'));
  const exportEntry = journal.operations.find(row => row.direction === 'export');
  assert.equal(exportEntry.actor.id, before.id);
  assert.equal((await call('/api/administration/redownload?reference=' + exportEntry.reference, rh)).status, 200);
  const template = await call('/api/administration/template?type=update', rh);
  assert.equal(Buffer.from(await template.arrayBuffer()).subarray(0, 2).toString(), 'PK');
  const afterUndo = await api('undo-impact?reference=' + parallel[0].reference);
  await api('undo', { reference: parallel[0].reference, scope: 'unchanged', signature: afterUndo.signature });
  assert.equal((await addOne('Gamma')).rows[0].matricule, '004818');
  const us = make('create', makeCsv(create, [['Date', 'Correction', '12/24/1989', 'regle@example.org']]));
  const invalidDate = await api('analyze', us);
  assert.equal(invalidDate.rows[0].issues[0].suggestion, '1989-12-24');
  const edit = { line: 2, column: 'date_naissance', value: '1989-12-24', remember: true };
  await api('fix', { ...us, edits: [edit], operationEdits: [edit] });
  assert.equal((await api('analyze', us)).rows[0].issues[0].code, 'regle');
  assert.ok((await api('journal')).operations.some(row => row.direction === 'fix'));

  const schema = { ...defaultSchema, creationEmailRequired: false };
  const schemaPreview = await api('schema-preview', { schema });
  assert.deepEqual(schemaPreview.changed, ['E-mail obligatoire en création']);
  await api('schema-save', { schema, version: 1 });
  const optional = await api('analyze', make('create', makeCsv(create, [['Sans', 'Adresse', '1999-03-01', '']])));
  assert.equal(optional.rejected, 0);
});
