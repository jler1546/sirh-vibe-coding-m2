// Recette navigateur de l'Administration du personnel (GED, fiche, génération, visites, poste de travail RH).
// À lancer pendant `npm run dev` (bac à sable local, données fictives) : node scripts/recette-adp.cjs
// Chaque action est exécutée dans l'interface puis vérifiée côté serveur. Écrit uniquement dans le bac à sable.
// Prérequis : Playwright et Chromium (npx playwright install chromium).
const fs = require('fs');
const path = require('path');
const os = require('os');
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Playwright est requis : npm i -D playwright && npx playwright install chromium'); process.exit(2); }
const B = (process.env.RECETTE_URL || 'http://localhost:5173/').replace(/\/?$/, '/');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/$/.test(B)) { console.error('Recette réservée au bac à sable local (npm run dev).'); process.exit(2); }
const SANDBOX = path.join(__dirname, '..', 'data', '.sandbox-demo');
const C = (fs.existsSync(SANDBOX) ? fs.readdirSync(SANDBOX) : []).map(dir => path.join(SANDBOX, dir, '.core-credentials.csv'))
  .filter(file => fs.existsSync(file)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
if (!C) { console.error('Aucun bac à sable : lancez d’abord npm run dev.'); process.exit(2); }
const creds = Object.fromEntries(fs.readFileSync(C, 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(([id, e, , pw]) => [id, { e, pw }]));
const EMP = '1034';
const PDF = path.join(os.tmpdir(), 'synapse-recette-test.pdf');
fs.writeFileSync(PDF, '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
const res = []; const ok = (id, pass, d = '') => { res.push(pass); console.log(`${pass ? 'OK ' : 'KO '} ${id}${d ? ' — ' + d : ''}`); };
const step = async (name, fn) => { try { await Promise.race([fn(), new Promise((_, r) => setTimeout(() => r(new Error('délai dépassé (60 s)')), 60000))]); } catch (e) { ok(name + ' (interrompu)', false, e.message.split('\n')[0]); } };

(async () => {
  const b = await chromium.launch();
  const login = async id => { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => { if (!/Transition was aborted/.test(e.message)) errs.push(e.message); }); p.on('dialog', d => d.accept().catch(() => {})); await p.goto(B + 'index.html'); await p.request.post(B + 'api/auth/login', { data: { email: creds[id].e, password: creds[id].pw } }); return { ctx, p, errs }; };
  const rh = await login('1002');
  const p = rh.p;
  const docs = async () => (await (await p.request.post(B + 'api/ged/list', { data: { empId: EMP } })).json()).documents || [];
  const openFiche = async () => { await p.goto('about:blank'); await p.goto(B + `core-rh.html?view=adp&employee=${EMP}&section=documents#dossiers`); await p.waitForSelector('#fiche-edit-btn', { timeout: 15000 }); await p.waitForTimeout(1500); };
  const reveal = async loc => loc.evaluate(e => { let d = e.closest('details'); while (d) { d.open = true; d = d.parentElement?.closest('details'); } e.scrollIntoView({ block: 'center' }); });
  const modal = () => p.locator('dialog[open], .modal-overlay:visible').last();
  const toast = () => p.evaluate(() => document.querySelector('#toast:not([hidden])')?.textContent.trim() || '');

  // 1. Déposer un document interne.
  let added;
  await step('1 Dépôt', async () => {
    await openFiche(); const before = await docs();
    await p.click('#ged-upload-internes'); await p.waitForSelector('#ged-file-input', { state: 'attached' });
    await p.setInputFiles('#ged-file-input', PDF); await p.waitForTimeout(600);
    await p.$eval('#ged-cat-select', s => { const o = [...s.options].find(x => /Attestations et courriers/.test(x.textContent)); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.click('#ged-upload-validate');
    await p.waitForTimeout(2500);
    const after = await docs(); added = after.find(d => !before.some(x => x.docId === d.docId));
    ok('1 Déposer un document (RH)', Boolean(added), added ? `${added.filename} · ${added.category}` : await toast());
  });

  // 2. Remplacer : nouvelle version, ancienne conservée.
  await step('2 Remplacer', async () => {
    if (!added) return ok('2 Remplacer', false, 'pas de document déposé');
    await openFiche(); const btn = p.locator(`[data-ged-replace="${added.docId}"]`); await reveal(btn);
    const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null), btn.click()]);
    if (chooser) await chooser.setFiles(PDF);
    await p.waitForTimeout(800);
    const dlg = modal();
    if (!chooser && await dlg.count()) { const input = dlg.locator('input[type="file"]'); if (await input.count()) await input.setInputFiles(PDF); const motif = dlg.locator('textarea, input[type="text"]').first(); if (await motif.count()) await motif.fill('Version corrigée (recette)'); await dlg.locator('button[type="submit"], button.button-primary').last().click(); }
    await p.waitForTimeout(2500);
    const d = (await docs()).find(x => x.docId === added.docId) || {};
    ok('2 Remplacer : nouvelle version, ancienne conservée', (d.versions || []).length >= 1, `${(d.versions || []).length} version(s) archivée(s) · ${await toast()}`);
  });

  // 3. Changer le type.
  await step('3 Changer le type', async () => {
    if (!added) return ok('3 Changer le type', false, 'pas de document');
    await openFiche(); const btn = p.locator(`[data-ged-recat="${added.docId}"]`); await reveal(btn); await btn.click(); await p.waitForTimeout(700);
    const dlg = modal();
    await dlg.locator('select').first().evaluate(s => { const o = [...s.options].find(x => /Formation et habilitations/.test(x.textContent)); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await dlg.locator('button[type="submit"], button.button-primary').last().click(); await p.waitForTimeout(2000);
    const d = (await docs()).find(x => x.docId === added.docId) || {};
    ok('3 Changer le type de document', d.category === 'Formation et habilitations', d.category);
  });

  // 4. Visibilité pour le salarié (aller-retour).
  await step('4 Visibilité', async () => {
    if (!added) return ok('4 Visibilité', false, 'pas de document');
    await openFiche(); const btn = p.locator(`[data-ged-visibility="${added.docId}"]`); await reveal(btn);
    const before = ((await docs()).find(x => x.docId === added.docId) || {}).visible;
    await btn.click(); await p.waitForTimeout(800); const dlg = modal(); if (await dlg.count()) await dlg.locator('button.button-primary, button[type="submit"]').last().click().catch(() => {});
    await p.waitForTimeout(1800);
    const after = ((await docs()).find(x => x.docId === added.docId) || {}).visible;
    const collab = await login(EMP); const seen = ((await (await collab.p.request.post(B + 'api/ged/list', { data: { empId: EMP } })).json()).documents || []).some(x => x.docId === added.docId); await collab.ctx.close();
    ok('4 « Visible du salarié » : la RH masque, le salarié ne le voit plus', before === true && after === false && !seen, `visible ${before} → ${after} · vu par le salarié : ${seen}`);
  });

  // 5. Retirer de la consultation (avec confirmation).
  await step('5 Retirer', async () => {
    if (!added) return ok('5 Retirer', false, 'pas de document');
    await openFiche(); const btn = p.locator(`[data-ged-remove="${added.docId}"]`); await reveal(btn); await btn.click(); await p.waitForTimeout(800);
    const dlg = modal(); const txt = (await dlg.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 90);
    const motif = dlg.locator('textarea, input[type="text"]').first(); if (await motif.count()) await motif.fill('Doublon (recette)');
    await dlg.locator('button.button-danger, button.button-primary, button[type="submit"]').last().click(); await p.waitForTimeout(2000);
    const gone = !(await docs()).some(x => x.docId === added.docId);
    ok('5 Retirer un document (confirmation demandée)', gone && /Retirer|retir|confirm/i.test(txt), `confirmation : « ${txt} »`);
  });

  // 6. Modifier la fiche puis Historique.
  await step('6 Fiche', async () => {
    await openFiche(); await p.click('#fiche-edit-btn'); await p.waitForTimeout(1200);
    const form = modal();
    const tel = form.locator('input[name*="telephone_professionnel"], input[id*="telephone_professionnel"]').first();
    const newTel = '01 00 00 ' + String(Date.now()).slice(-4, -2) + ' ' + String(Date.now()).slice(-2);
    await tel.fill(newTel); await form.locator('button[type="submit"]').last().click(); await p.waitForTimeout(2500);
    const person = (await (await p.request.get(B + 'api/core/context')).json()).collaborateurs.find(c => c.id === EMP) || {};
    ok('6a « Modifier la fiche » enregistre la valeur', String(person.telephone_professionnel).replace(/\D/g, '') === newTel.replace(/\D/g, ''), person.telephone_professionnel);
    await openFiche(); await p.click('#fiche-history-btn'); await p.waitForTimeout(2000);
    const hist = (await modal().innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok('6b « Historique » trace la modification (avant → après)', hist.replace(/\D/g, '').includes(newTel.replace(/\D/g, '').slice(-6)), hist.slice(0, 160));
    await p.keyboard.press('Escape');
  });

  // 7. Lien de connexion.
  await step('7 Lien', async () => {
    await openFiche(); await p.click('#fiche-access-btn'); await p.waitForTimeout(1200);
    const dlg = modal(); const txt = (await dlg.innerText()).replace(/\s+/g, ' ');
    const create = dlg.locator('button', { hasText: /Créer|Générer|Envoyer|Nouveau lien/ }).first();
    if (await create.count()) { await create.click(); await p.waitForTimeout(1800); }
    const after = (await dlg.innerText()).replace(/\s+/g, ' ');
    const link = await dlg.evaluate(d => [...d.querySelectorAll('input, code, a, textarea')].map(e => e.value || e.textContent || e.href).find(v => /activation\.html#/.test(v || '')) || '');
    ok('7 « Lien de connexion » crée un lien d\'activation utilisable', /activation\.html#/.test(link), link ? link.replace(/#.{8}.*/, '#…') : after.slice(0, 160));
    await p.keyboard.press('Escape');
  });

  // 8. Générer un document depuis la fiche (tiroir).
  await step('8 Générer', async () => {
    await openFiche(); const before = (await docs()).length;
    await p.locator('#dossier-detail button', { hasText: 'Générer un document' }).first().click(); await p.waitForTimeout(1200);
    const drawer = modal();
    const who = await p.$eval('#doc-collab', s => s.value);
    const sel = p.locator('#doc-modele');
    await sel.evaluate(s => { const o = [...s.options].find(x => /Attestation de salaire/.test(x.textContent)) || s.options[1]; s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForTimeout(500);
    const go = drawer.locator('button', { hasText: /Générer/ }).last(); await go.click(); await p.waitForTimeout(3500);
    const after = await docs(); const gen = after.find(d => /Attestation_de_salaire/.test(d.filename) && !d.deleted && !before.some?.(x => x === d));
    const txt = (await drawer.innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok('8a Générer un document depuis la fiche : bonne personne présélectionnée, PDF archivé', who === EMP && after.length === before + 1 && Boolean(gen), `présélection ${who} · ${before} → ${after.length} · ${txt.slice(-110)}`);
    const dl = drawer.locator('[data-ged-download]').first();
    if (await dl.count()) { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), dl.click()]); const buf = fs.readFileSync(await d.path()); ok('8b Le PDF généré se télécharge', buf.slice(0, 5).toString() === '%PDF-', `${d.suggestedFilename()} · ${buf.length} o`); }
    else ok('8b Téléchargement proposé après génération', false, txt.slice(-160));
  });

  // 9. Visites médicales : saisir une visite.
  await step('9 Visites', async () => {
    await p.goto(B + 'core-rh.html?view=adp'); await p.waitForTimeout(3500);
    await p.locator('[data-adp-action="medical"]').click(); await p.waitForTimeout(2500);
    const row = p.locator('#tab-medicales tbody tr:visible, dialog[open] tbody tr').first();
    const who = (await row.innerText()).split('\n')[0].trim();
    await row.locator('button').first().click(); await p.waitForTimeout(900);
    const today = new Date().toISOString().slice(0, 10);
    const date = p.locator('#med-date'); await date.fill(today);
    const type = p.locator('#med-type'); if (await type.count()) await type.evaluate(s => { const o = [...s.options].find(x => /périod/i.test(x.textContent)) || s.options[1]; s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); });
    const respP = p.waitForResponse(r => r.url().includes('/api/adp/visites') && r.request().method() === 'POST', { timeout: 8000 }).catch(() => null);
    await p.locator('#med-form button[type="submit"]').click(); const resp = await respP; await p.waitForTimeout(1500);
    const rows = (await (await p.request.get(B + 'api/adp/visites')).json()).rows || [];
    const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
    const saved = rows.find(r => norm(`${r.prenom} ${r.nom}`) === norm(who) || norm(`${r.nom} ${r.prenom}`) === norm(who));
    ok('9 Visites médicales : une visite saisie est enregistrée', resp?.ok() && JSON.stringify(saved || {}).includes(today), `${who} · ${resp ? resp.status() : 'aucun envoi'} · ${JSON.stringify(saved || {}).slice(0, 140)}`);
  });

  // 10. Tuiles du poste de travail RH.
  await step('10 Poste', async () => {
    for (const action of ['queue', 'day', 'generate', 'batch', 'alerts', 'medical']) {
      await p.goto(B + 'core-rh.html?view=adp'); await p.waitForTimeout(3000);
      const url0 = p.url(); await p.locator(`[data-adp-action="${action}"]`).click(); await p.waitForTimeout(1500);
      const open = await p.locator('dialog[open]').count(); const title = open ? (await p.locator('dialog[open] h2').last().innerText().catch(() => '')).trim() : '';
      ok(`10 Tuile « ${action} » du poste RH`, open > 0 || p.url() !== url0, title || p.url().replace(B, '/'));
    }
  });
  ok('Aucune erreur JavaScript', rh.errs.length === 0, rh.errs.slice(0, 2).join(' | '));
  console.log(`${res.filter(Boolean).length}/${res.length} contrôles réussis`);
  process.exitCode = res.every(Boolean) ? 0 : 1;
  await b.close();
})();
