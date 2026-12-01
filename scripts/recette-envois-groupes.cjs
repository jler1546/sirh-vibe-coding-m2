// Recette navigateur des « Envois groupés » (Administration du personnel), de bout en bout.
// À lancer pendant `npm run dev` (bac à sable local, données fictives) : node scripts/recette-envois-groupes.cjs
// Écrit uniquement dans le bac à sable (PDF générés et archivés) ; aucun e-mail réel : l'envoi est simulé
// par le navigateur. Refuse toute adresse qui n'est pas locale (jamais sur la Preview ni la production).
// Prérequis : Playwright et Chromium (npx playwright install chromium).
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Playwright est requis : npm i -D playwright && npx playwright install chromium'); process.exit(2); }
const B = (process.env.RECETTE_URL || 'http://localhost:5173/').replace(/\/?$/, '/');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/$/.test(B)) { console.error('Recette réservée au bac à sable local (npm run dev).'); process.exit(2); }
// Identifiants de démonstration du bac à sable le plus récent (data/.sandbox-demo/<révision>/.core-credentials.csv).
const SANDBOX = path.join(__dirname, '..', 'data', '.sandbox-demo');
const CRED = (fs.existsSync(SANDBOX) ? fs.readdirSync(SANDBOX) : []).map(dir => path.join(SANDBOX, dir, '.core-credentials.csv'))
  .filter(file => fs.existsSync(file)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
if (!CRED) { console.error('Aucun bac à sable : lancez d’abord npm run dev.'); process.exit(2); }
const creds = Object.fromEntries(fs.readFileSync(CRED, 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(([id, email, , pw]) => [id, { email, pw }]));
const results = [];
const check = (id, ok, detail = '') => { results.push([id, ok, detail]); console.log(`${ok ? 'OK ' : 'KO '} ${id}${detail ? ' — ' + detail : ''}`); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const batchCalls = []; p.on('request', r => { if (r.url().includes('/api/ged/generate-batch')) batchCalls.push(JSON.parse(r.postData() || '{}')); });
  await p.goto(B + 'index.html');
  const login = await p.request.post(B + 'api/auth/login', { data: { email: creds['1002'].email, password: creds['1002'].pw } });
  check('BATCH-00 connexion RH réelle (Adam BERNARD)', login.status() === 200, 'statut ' + login.status());
  await p.goto(B + 'core-rh.html?view=adp'); await p.waitForTimeout(3500);

  const before = {};
  for (const id of ['1034', '1035', '1019']) before[id] = (await (await p.request.post(B + 'api/ged/list', { data: { empId: id } })).json()).documents?.length ?? -1;

  await p.locator('main button, main a', { hasText: 'Envois groupés' }).first().click();
  const d = p.locator('dialog[open]').last();
  await d.waitFor();
  const setModel = id => d.evaluate((x, v) => { const s = x.querySelector('#adp-batch-model'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, id);
  const models = await d.evaluate(x => [...x.querySelectorAll('#adp-batch-model option')].map(o => o.value).filter(Boolean));
  check('BATCH-01 catalogue des modèles dans le dialogue', models.length === 21, `${models.length} modèles`);
  await setModel('attestation-emploi');
  const desc = await d.locator('#adp-batch-description').innerText();
  check('BATCH-02 description du modèle affichée', desc.length > 10, desc.slice(0, 60));
  check('BATCH-03 bouton désactivé sans destinataire', await d.locator('[data-batch="generate"]').isDisabled());

  // Recherche puis cases à cocher, la sélection survit à la recherche suivante.
  for (const [q, id] of [['FONTAINE', '1034'], ['ROUSSEAU', '1035'], ['EL AMRANI', '1019']]) {
    await d.locator('#adp-batch-search').fill(q); await p.waitForTimeout(150);
    await d.locator(`.adp-recipients input[value="${id}"]`).check();
  }
  const count = await d.locator('#adp-batch-count').innerText();
  check('BATCH-04 sélection conservée malgré la recherche', /3 destinataires sélectionnés dont 2 masqués/.test(count), count);
  await d.locator('#adp-batch-search').fill('');

  // Garde double clic : deux clics rapprochés n'envoient rien au serveur.
  await d.locator('[data-batch="generate"]').dblclick(); await p.waitForTimeout(400);
  check('BATCH-05 double clic sur « Vérifier le lot » : aucune génération', batchCalls.length === 0, `${batchCalls.length} appel(s)`);
  const recap = await d.locator('.adp-batch-recap').innerText();
  check('BATCH-06 liste nominative avant génération', /3 destinataires/.test(recap) && /FONTAINE/i.test(recap) && /ROUSSEAU/i.test(recap) && /EL AMRANI/i.test(recap), recap.replace(/\s+/g, ' ').slice(0, 120));
  check('BATCH-07 canaux annoncés (archivage, Mon espace, e-mail indisponible en démo)', /Générer et archiver/.test(recap) && /Mon espace/.test(recap) && /Indisponible dans cet environnement/.test(recap));
  // Retirer une personne depuis le récapitulatif.
  await d.locator('[data-batch-remove="1019"]').click();
  const recap2 = await d.locator('.adp-batch-recap-count').innerText();
  check('BATCH-08 « Retirer » enlève la personne du lot', /^2 destinataires/.test(recap2), recap2);
  // « Modifier la sélection » revient à l'étape 1 sans rien perdre.
  await d.locator('[data-batch="edit"]').click();
  check('BATCH-09 retour à la sélection', await d.locator('.adp-recipients').isVisible() && /2 destinataires sélectionnés/.test(await d.locator('#adp-batch-count').innerText()));
  await d.locator('[data-batch="generate"]').click(); await p.waitForTimeout(700);
  await d.locator('[data-batch="generate"]').click();
  await d.locator('.adp-batch-status', { hasText: /archivés? sur/ }).waitFor({ timeout: 20000 });
  const status = await d.locator('.adp-batch-status').innerText();
  check('BATCH-10 génération et archivage du lot', /^2 documents archivés sur 2$/.test(status), status);
  check('BATCH-11 un seul appel serveur, identifiant de lot fourni', batchCalls.length === 1 && batchCalls[0].empIds.join() === '1034,1035' && Boolean(batchCalls[0].batchId), JSON.stringify(batchCalls[0]).slice(0, 120));
  const rows = await d.locator('.adp-results li').allInnerTexts();
  check('BATCH-12 résultat par canal pour chaque personne', rows.length === 2 && rows.every(r => /Archivé/.test(r) && /Publié dans Mon espace/.test(r) && /E-mail indisponible/.test(r)), rows.map(r => r.replace(/\s+/g, ' ').slice(0, 80)).join(' | '));
  check('BATCH-13 aucun « undefined » ni {{…}} affiché', !/undefined|\{\{/.test(await d.innerText()));
  // Téléchargement du PDF depuis le résultat.
  const [download] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), d.locator('.adp-results [data-ged-download]').first().click()]);
  const pdf = fs.readFileSync(await download.path());
  check('BATCH-14 PDF téléchargeable depuis le résultat', pdf.slice(0, 5).toString() === '%PDF-' && pdf.length > 1000, `${download.suggestedFilename()} · ${pdf.length} o`);
  // Archivage réel dans le dossier.
  const after = {};
  for (const id of ['1034', '1035', '1019']) after[id] = (await (await p.request.post(B + 'api/ged/list', { data: { empId: id } })).json()).documents?.length ?? -1;
  check('BATCH-15 PDF archivé dans le dossier des 2 destinataires, pas dans celui de la personne retirée', after['1034'] === before['1034'] + 1 && after['1035'] === before['1035'] + 1 && after['1019'] === before['1019'], JSON.stringify({ before, after }));
  const emailBtn = d.locator('[data-batch="email"]');
  check('BATCH-16 e-mail : bouton visible mais désactivé en démo (aucun envoi réel)', await emailBtn.isVisible() && await emailBtn.isDisabled() && /indisponible/i.test(await emailBtn.innerText()), await emailBtn.innerText());

  // Lien « Dossier » : ouvre la fiche de la personne.
  await d.locator('.adp-results [data-adp-person]').first().click(); await p.waitForTimeout(1500);
  check('BATCH-17 lien « Dossier » ouvre la fiche', !(await p.locator('dialog.adp-batch-dialog[open]').count()) && /employee=|FONTAINE|ROUSSEAU/i.test(p.url() + (await p.locator('main').innerText()).slice(0, 2000)), p.url());

  // Échec partiel simulé → « Reprendre 1 échec » ne relance que la personne en échec.
  await p.goto(B + 'core-rh.html?view=adp'); await p.waitForTimeout(3000);
  let firstFail = true;
  await p.route('**/api/ged/generate-batch', async route => {
    if (!firstFail) return route.continue();
    firstFail = false;
    const body = JSON.parse(route.request().postData());
    const real = await (await route.fetch({ postData: JSON.stringify({ ...body, empIds: [body.empIds[0]] }) })).json();
    real.results.push({ empId: body.empIds[1], success: false, error: 'Panne simulée pendant l’archivage.' });
    real.total = body.empIds.length;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(real) });
  });
  batchCalls.length = 0;
  await p.locator('main button, main a', { hasText: 'Envois groupés' }).first().click();
  const d2 = p.locator('dialog[open]').last(); await d2.waitFor();
  await d2.evaluate(x => { const s = x.querySelector('#adp-batch-model'); s.value = 'attestation-emploi'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await d2.locator('.adp-recipients input[value="1034"]').check(); await d2.locator('.adp-recipients input[value="1035"]').check();
  await d2.locator('[data-batch="generate"]').click(); await p.waitForTimeout(700); await d2.locator('[data-batch="generate"]').click();
  await d2.locator('.adp-batch-status', { hasText: /archivé.* sur/ }).waitFor({ timeout: 20000 });
  const st2 = await d2.locator('.adp-batch-status').innerText();
  const retry = d2.locator('[data-batch="retry"]');
  check('BATCH-18 échec partiel expliqué et « Reprendre » proposé', /1 document archivé sur 2 · 1 échec/.test(st2) && await retry.isVisible() && /Reprendre 1 échec/.test(await retry.innerText()), st2);
  await retry.click();
  const recap3 = await d2.locator('.adp-batch-recap').innerText();
  check('BATCH-19 la reprise ne repropose que l’échec', /^.*1 destinataire/m.test(recap3) && /ROUSSEAU/i.test(recap3) && !/FONTAINE/i.test(recap3), recap3.replace(/\s+/g, ' ').slice(0, 120));
  await p.waitForTimeout(700); await d2.locator('[data-batch="generate"]').click();
  await d2.locator('.adp-batch-status', { hasText: /^1 document archivé sur 1$/ }).waitFor({ timeout: 20000 });
  const rows2 = await d2.locator('.adp-results li').allInnerTexts();
  check('BATCH-20 après reprise : plus de ligne en échec, 2 PDF archivés', rows2.length === 2 && rows2.every(r => /Archivé/.test(r)) && await retry.isHidden(), rows2.length + ' lignes');
  check('BATCH-21 la reprise n’a renvoyé que la personne en échec', batchCalls.length === 2 && batchCalls[1].empIds.join() === '1035', JSON.stringify(batchCalls.map(c => c.empIds)));
  await p.unroute('**/api/ged/generate-batch');
  await d2.locator('[data-close]').first().click();

  // Modèle non applicable : stage/freelance grisés pour l'avenant.
  await p.locator('main button, main a', { hasText: 'Envois groupés' }).first().click();
  const d3 = p.locator('dialog[open]').last(); await d3.waitFor();
  const avenant = models.find(m => /avenant/.test(m));
  await d3.evaluate((x, v) => { const s = x.querySelector('#adp-batch-model'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, avenant);
  const disabled = await d3.locator('.adp-recipient.is-disabled').count();
  const disabledText = disabled ? await d3.locator('.adp-recipient.is-disabled').first().innerText() : '';
  check('BATCH-22 modèle non applicable : stagiaires/freelances non cochables', disabled > 0 && /non applicable/.test(disabledText), `${disabled} personnes grisées (${avenant})`);
  await d3.locator('[data-batch="select"]').click();
  const sel = await d3.locator('#adp-batch-count').innerText();
  const total = await d3.locator('.adp-recipient').count();
  check('BATCH-23 « Sélectionner les résultats affichés » ignore les non applicables', new RegExp(`^${total - disabled} destinataires`).test(sel), `${sel} / ${total}`);
  await d3.locator('[data-batch="clear"]').click();
  check('BATCH-24 « Tout désélectionner »', /^0 destinataire/.test(await d3.locator('#adp-batch-count').innerText()));
  // Périmètre par service.
  const groupOpt = await d3.evaluate(x => [...x.querySelectorAll('#adp-batch-group option')].find(o => o.value.startsWith('s:'))?.value);
  await d3.locator('#adp-batch-group').selectOption(groupOpt);
  const inGroup = await d3.locator('.adp-recipient').count();
  check('BATCH-25 filtre de périmètre (service)', inGroup > 0 && inGroup < total, `${inGroup} sur ${total}`);
  // Document réservé aux RH : non publié.
  await d3.locator('[data-batch="close"], [data-close]').first().click();

  // E-mail (serveur simulé par le navigateur, aucun message réel) : double confirmation.
  const mails = [];
  await p.route('**/api/ged/email-status', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"available":true}' }));
  await p.route('**/api/ged/email', r => { mails.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' }); });
  await p.route('**/api/ged/generate-batch', async route => { const res = await route.fetch(); const j = await res.json(); j.emailAvailable = true; route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j) }); });
  await p.goto(B + 'core-rh.html?view=adp'); await p.waitForTimeout(3000);
  await p.locator('main button, main a', { hasText: 'Envois groupés' }).first().click();
  const d4 = p.locator('dialog[open]').last(); await d4.waitFor();
  await d4.evaluate(x => { const s = x.querySelector('#adp-batch-model'); s.value = 'attestation-emploi'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await d4.locator('.adp-recipients input[value="1034"]').check();
  await d4.locator('[data-batch="generate"]').click();
  check('BATCH-26 récap : e-mail envoyé seulement après archivage, par un bouton distinct', /bouton distinct après l’archivage/.test(await d4.locator('.adp-batch-recap').innerText()));
  await p.waitForTimeout(700); await d4.locator('[data-batch="generate"]').click();
  await d4.locator('.adp-batch-status', { hasText: /archivé.* sur/ }).waitFor({ timeout: 20000 });
  const mailBtn = d4.locator('[data-batch="email"]');
  await mailBtn.click();
  const hintTxt = await d4.locator('.adp-batch-hint').innerText();
  check('BATCH-27 premier clic : destinataires annoncés, rien n’est envoyé', mails.length === 0 && /FONTAINE/i.test(hintTxt) && /Confirmer l’envoi \(1\)/.test(await mailBtn.innerText()), hintTxt.replace(/\s+/g, ' '));
  await p.waitForTimeout(700); await mailBtn.click(); await d4.locator('.adp-batch-status', { hasText: /e-mail accepté/ }).waitFor();
  const rowMail = await d4.locator('.adp-results li').first().innerText();
  check('BATCH-28 confirmation : 1 envoi, statut « E-mail envoyé »', mails.length === 1 && /E-mail envoyé/.test(rowMail), JSON.stringify(mails));
  await p.unrouteAll({ behavior: 'ignoreErrors' });

  // Côté collaboratrice : le PDF publié est visible dans Mon espace.
  const c2 = await b.newContext({ viewport: { width: 1440, height: 900 } }); const q = await c2.newPage();
  await q.goto(B + 'index.html');
  await q.request.post(B + 'api/auth/login', { data: { email: creds['1034'].email, password: creds['1034'].pw } });
  const own = (await (await q.request.post(B + 'api/ged/list', { data: { empId: '1034' } })).json()).documents || [];
  const att = own.filter(doc => /Attestation_d.emploi/.test(doc.filename || ''));
  const other = await q.request.post(B + 'api/ged/list', { data: { empId: '1035' } });
  check('BATCH-29 collaboratrice : ses attestations publiées sont visibles, pas celles des autres', att.length >= 1 && other.status() === 403, `${att.length} attestation(s) · dossier d’une collègue → ${other.status()}`);
  await q.goto(B + 'mon-espace.html'); await q.waitForTimeout(3500);
  const meText = await q.locator('main').innerText();
  check('BATCH-30 Mon espace affiche le document', /Attestation d.emploi/i.test(meText));

  // Journal : le lot est tracé.
  const audit = (await (await p.request.post(B + 'api/ged/audit', { data: {} })).json()).audit || [];
  const dep = audit.filter(e => e.action === 'deposit' && e.empId === '1035' && /Attestation/.test(e.filename || '') && e.origine === 'RH');
  check('BATCH-31 traçabilité : chaque PDF du lot est journalisé (dépôt RH, auteur, fichier)', dep.length >= 2 && dep.every(e => e.userId === '1002'), JSON.stringify(dep[0] || audit[0]).slice(0, 180));
  check('BATCH-32 aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  const passed = results.filter(r => r[1]).length;
  console.log(`\n${passed}/${results.length} contrôles réussis`);
  process.exitCode = passed === results.length ? 0 : 1;
  await b.close();
})().catch(e => { console.error('ARRÊT :', e.message); process.exit(1); });
