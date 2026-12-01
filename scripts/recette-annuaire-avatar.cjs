// Recette navigateur : Annuaire (vue Cartes, onglets Profil / Équipe / Intégration, parcours d'arrivée)
// et studio avatar (rubriques, nouvelles options, enregistrement partagé entre appareils).
// À lancer pendant `npm run dev` (bac à sable local, données fictives) : node scripts/recette-annuaire-avatar.cjs
// Prérequis : Playwright et Chromium (npx playwright install chromium).
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Playwright est requis : npm i -D playwright && npx playwright install chromium'); process.exit(2); }
const B = (process.env.RECETTE_URL || 'http://localhost:5173/').replace(/\/?$/, '/');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/$/.test(B)) { console.error('Recette réservée au bac à sable local (npm run dev).'); process.exit(2); }
const SANDBOX = path.join(__dirname, '..', 'data', '.sandbox-demo');
const C = (fs.existsSync(SANDBOX) ? fs.readdirSync(SANDBOX) : []).map(dir => path.join(SANDBOX, dir, '.core-credentials.csv'))
  .filter(file => fs.existsSync(file)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
if (!C) { console.error('Aucun bac à sable : lancez d’abord npm run dev.'); process.exit(2); }
const creds = Object.fromEntries(fs.readFileSync(C, 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(([id, e, , pw]) => [id, { e, pw }]));
const res = []; const ok = (id, pass, d = '') => { res.push(pass); console.log(`${pass ? 'OK ' : 'KO '} ${id}${d ? ' — ' + d : ''}`); };

(async () => {
  const b = await chromium.launch();
  const login = async id => { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => { if (!/Transition was aborted/.test(e.message)) errs.push(e.message); }); await p.goto(B + 'index.html'); await p.request.post(B + 'api/auth/login', { data: { email: creds[id].e, password: creds[id].pw } }); return { ctx, p, errs }; };

  // ---------- Annuaire (Adam BERNARD, RH : ses collègues d'équipe, dont Nadia GUILLOT, nouvelle arrivante) ----------
  const rh = await login('1002'); const p = rh.p;
  await p.evaluate(() => localStorage.setItem('synapse-annuaire-filtre', 'team'));
  await p.goto(B + 'core-rh.html');
  await p.waitForSelector('#dossier-rows tr[data-id]');
  const { annuaire } = await (await p.request.get(B + 'api/core/context?population=courants')).json();
  const pageSize = Number(await p.locator('#dossier-page-size').inputValue());
  const fullPagination = `1 / ${Math.ceil(annuaire.length / pageSize)}`;
  const pagination = p.locator('#dossier-page');
  const toolbar = p.locator('#tab-dossiers');
  const summary = toolbar.locator('.bi-filter-bar-summary');
  const team = p.locator('[data-quick-filter="team"]');
  ok('Annuaire · liste complète à l’ouverture malgré l’ancien filtre mémorisé', await pagination.innerText() === fullPagination && await team.getAttribute('aria-pressed') === 'false');
  await team.click();
  ok('Annuaire · le récapitulatif indique le filtre Mon équipe', await summary.innerText() === 'Mon équipe' && await team.getAttribute('aria-pressed') === 'true');
  await toolbar.getByRole('button', { name: /Filtres/ }).click();
  const filters = p.getByRole('dialog', { name: 'Filtres de l’annuaire' });
  await filters.getByRole('button', { name: 'Réinitialiser' }).click();
  await filters.getByRole('button', { name: 'Voir les résultats' }).click();
  ok('Annuaire · réinitialisation du filtre rapide depuis le panneau', await summary.innerText() === 'Aucun filtre' && await pagination.innerText() === fullPagination && await team.getAttribute('aria-pressed') === 'false');
  await team.click();
  await p.reload();
  await p.waitForSelector('#dossier-rows tr[data-id]');
  ok('Annuaire · retour à la liste complète au rechargement', await pagination.innerText() === fullPagination && await team.getAttribute('aria-pressed') === 'false');

  await p.goto(B + 'core-rh.html?view=collaborateurs'); await p.waitForTimeout(4000);
  await p.locator('[data-directory-view="cards"]').click(); await p.waitForTimeout(800);
  const cards = await p.locator('#tab-dossiers .directory-card, #tab-dossiers [data-id].dir-card, #tab-dossiers .core-list [data-id]').count();
  ok('Annuaire · vue « Cartes »', cards > 0 && await p.locator('[data-directory-view="cards"][aria-pressed="true"]').count() === 1, `${cards} cartes`);
  await p.locator('[data-directory-view="list"]').click(); await p.waitForTimeout(500);
  ok('Annuaire · retour à la vue « Liste »', await p.locator('[data-directory-view="list"][aria-pressed="true"]').count() === 1);
  // Fiche de Nadia GUILLOT.
  await p.fill('#dossier-search', 'GUILLOT'); await p.waitForTimeout(700);
  await p.locator('#tab-dossiers tbody tr', { hasText: 'GUILLOT' }).first().click(); await p.waitForTimeout(1500);
  for (const [section, expect] of [['profil', /Coordonnées professionnelles/], ['equipe', /Ligne hiérarchique/], ['integration', /Parcours d.arrivée/]]) {
    const tab = p.locator(`[data-detail-section="${section}"]`).first();
    if (!await tab.count()) { ok(`Fiche · onglet « ${section} »`, false, 'absent'); continue; }
    await tab.click(); await p.waitForTimeout(900);
    const txt = await p.locator('#dossier-detail').innerText();
    ok(`Fiche · onglet « ${section} »`, expect.test(txt), txt.replace(/\s+/g, ' ').slice(0, 90));
  }
  // Parcours d'arrivée : cocher une étape, recharger, elle reste cochée ; puis la décocher.
  const box = p.locator('#dossier-detail input[type="checkbox"]:not(:checked)').first();
  if (await box.count()) {
    const label = (await box.evaluate(e => e.closest('label, li, div')?.innerText || '')).split('\n')[0].trim();
    const counter0 = (await p.locator('#dossier-detail').innerText()).match(/(\d+) ?\/ ?(\d+)/)?.[0] || '';
    await box.check(); await p.waitForTimeout(1500);
    await p.reload(); await p.waitForTimeout(3500);
    await p.fill('#dossier-search', 'GUILLOT'); await p.waitForTimeout(700);
    await p.locator('#tab-dossiers tbody tr', { hasText: 'GUILLOT' }).first().click(); await p.waitForTimeout(1200);
    await p.locator('[data-detail-section="integration"]').first().click(); await p.waitForTimeout(900);
    const kept = await p.locator('#dossier-detail label, #dossier-detail li', { hasText: label }).first().locator('input[type="checkbox"]').isChecked().catch(() => false);
    const counter1 = (await p.locator('#dossier-detail').innerText()).match(/(\d+) ?\/ ?(\d+)/)?.[0] || '';
    ok('Parcours d’arrivée · une étape cochée reste cochée après rechargement', kept, `« ${label} » · ${counter0} → ${counter1}`);
    const again = p.locator('#dossier-detail label, #dossier-detail li', { hasText: label }).first().locator('input[type="checkbox"]');
    if (kept) { await again.uncheck(); await p.waitForTimeout(1200); }
  } else ok('Parcours d’arrivée · étape à cocher', false, 'aucune case libre');
  ok('Annuaire · aucune erreur JavaScript', rh.errs.length === 0, rh.errs.slice(0, 2).join(' | '));
  await rh.ctx.close();

  // ---------- Studio avatar (Laura FONTAINE) ----------
  const me = await login('1034'); const q = me.p;
  await q.goto(B + 'mon-espace.html'); await q.waitForSelector('#ss-content:not([hidden])'); await q.waitForTimeout(1500);
  await q.click('[data-avatar-studio]'); await q.waitForTimeout(800);
  const studio = q.locator('#avatar-studio');
  const cats = await studio.locator('[data-cat]').evaluateAll(els => [...new Set(els.map(e => e.dataset.cat))]);
  let browsed = 0, empty = [];
  for (const cat of cats) {
    await studio.locator(`[data-cat="${cat}"]`).first().click(); await q.waitForTimeout(250);
    const n = await studio.locator('button[aria-pressed], [role="radio"]').count();
    if (n > 1) browsed++; else empty.push(cat);
  }
  ok('Studio avatar · chaque rubrique propose des choix', cats.length > 0 && !empty.length, `${browsed}/${cats.length} rubriques${empty.length ? ' · vides : ' + empty.join(', ') : ''}`);
  // Choisir une option dans une rubrique, enregistrer.
  const opt = studio.locator('button[aria-pressed="false"], [role="radio"][aria-checked="false"]').nth(2);
  await opt.click(); await q.waitForTimeout(300);
  const respP = q.waitForResponse(r => r.url().includes('/api/core/avatar') && r.request().method() === 'POST', { timeout: 10000 }).catch(() => null);
  await studio.locator('button', { hasText: /Enregistrer/ }).first().click();
  const resp = await respP; await q.waitForTimeout(1200);
  const toast = await q.evaluate(() => document.querySelector('#toast:not([hidden])')?.textContent.trim() || '');
  ok('Studio avatar · enregistrement confirmé par le serveur', Boolean(resp?.ok()) && /enregistré/.test(toast), `${resp ? resp.status() : 'aucun envoi'} · « ${toast} »`);
  const mine = (await (await q.request.get(B + 'api/core/context')).json()).avatars?.['1034'];
  // Un autre appareil (autre navigateur, sans mémoire locale) voit le même avatar.
  const other = await login('1035');
  const seen = (await (await other.p.request.get(B + 'api/core/context')).json()).avatars?.['1034'];
  ok('Studio avatar · le même avatar est visible depuis un autre appareil', Boolean(mine) && JSON.stringify(mine) === JSON.stringify(seen), mine ? `mis à jour ${mine.updatedAt}` : 'non enregistré');
  ok('Studio avatar · aucune erreur JavaScript', me.errs.length === 0, me.errs.slice(0, 2).join(' | '));
  console.log(`${res.filter(Boolean).length}/${res.length} contrôles réussis`);
  process.exitCode = res.every(Boolean) ? 0 : 1;
  await b.close();
})();
