// objectifs-equipe.js — Objectifs de l'année de l'équipe, regroupés par collaborateur (atteinte pondérée,
// alertes de suivi, mise à jour, historique, validation et ajout d'objectifs en cours d'année).
// Calculs et affichage partagés avec la vue RH : objectifs-groupes.js.
import { renderNavigation } from './navigation.js';
import { objectiveTools, bindToggles, downloadCsv, esc, statusBandHtml, statusCounts, STATUTS } from './objectifs-groupes.js';
import { pageOf, pagerHtml, bindPager } from './ep-pager.js';
import { withKpiLink, kpiPanelHtml, pagedTable, bindKpis, rateBar } from './ep-kpi.js';

const $ = id => document.getElementById(id);
let members = [], today = '', year = '', tools;
const open = new Set(), pages = { list: 0, missing: 0 };
let statusFilter = '';
const kpiCtrl = { open: null, state: { page: 0 }, get: () => kpiCtrl.open, set: k => { kpiCtrl.open = k; renderKpis(); }, onExport: k => exportKpi(k) };
const fullName = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '';

function renderKpis() {
  const s = tools.summary(members);
  const links = [
    s.withObj ? ['rate', 'Voir par collaborateur'] : [null, ''],
    s.ko ? ['ko', `Voir ${s.ko > 1 ? `les ${s.ko} objectifs` : 'l’objectif'}`] : [null, '✓ Aucun objectif non atteint'],
    s.stale ? ['stale', `Voir ${s.stale > 1 ? `les ${s.stale} objectifs` : 'l’objectif'}`] : [null, '✓ Tous les objectifs sont suivis'],
    s.missing.length ? ['missing', s.missing.length > 1 ? `Voir les ${s.missing.length} et fixer leurs objectifs` : 'Voir et fixer ses objectifs'] : [null, '✓ Tout le monde a des objectifs']
  ];
  $('objective-kpis').innerHTML = [
    ['Atteinte pondérée de l’équipe', `${s.teamRate}\u202F%`, `part des poids atteinte (objectifs validés) · ${s.withObj} collaborateurs`, 'rate', s.teamRate],
    ['Objectifs non atteints', s.ko, s.ko ? `chez ${s.koPeople} collaborateur${s.koPeople > 1 ? 's' : ''}` : 'aucun', 'danger'],
    ['Sans suivi depuis 3 mois', s.stale, `objectifs non terminés${s.toValidate ? ` · ${s.toValidate} à valider` : ''}`, 'warning'],
    ['Sans objectifs ' + year, s.missing.length, s.missing.length ? s.missing.map(m => fullName(m.collaborateur)).slice(0, 2).join(', ') + (s.missing.length > 2 ? '…' : '') : 'tout le monde a des objectifs', '']
  ].map(([label, value, note, tone, bar], i) => withKpiLink(`<article class="card interview-kpi ${tone}"><span>${label}</span><strong>${esc(value)}</strong>${tone === 'rate' ? `<i class="progress-track"><b style="width:${bar}%"></b></i>` : ''}<small>${esc(note)}</small></article>`, links[i][0], links[i][1], kpiCtrl.open, links[i][0] ? '' : esc(links[i][1]))).join('');
  $('objective-status-band').innerHTML = statusBandHtml(members, { active: statusFilter, open: kpiCtrl.open === 'statuts' });
  bindStatusChips($('objective-status-band'));
  renderKpiPanel();
}
function bindStatusChips(root) {
  root.querySelectorAll('[data-og-status]').forEach(b => b.onclick = () => { statusFilter = b.dataset.ogStatus; pages.list = 0; renderKpis(); renderList(); if (statusFilter) document.querySelector('.og-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
}

// ---- Panneaux des cadres du haut (même principe que Compétences clés).
const pName = m => fullName(m.collaborateur);
function kpiData(k) {
  const withObj = members.filter(m => m.objectifs.length);
  if (k === 'rate') return withObj.map(m => ({ m, s: tools.stats(m.objectifs) })).sort((x, y) => y.s.rate - x.s.rate || pName(x.m).localeCompare(pName(y.m), 'fr'));
  if (k === 'ko') return withObj.flatMap(m => m.objectifs.filter(o => o.statut_suivi === 'Non atteint').map(o => ({ m, o })));
  if (k === 'stale') return withObj.flatMap(m => m.objectifs.filter(tools.isStale).map(o => ({ m, o })))
    .sort((x, y) => pName(x.m).localeCompare(pName(y.m), 'fr') || (x.o.date_derniere_maj || '').localeCompare(y.o.date_derniere_maj || ''));
  if (k === 'missing') return members.filter(m => !m.objectifs.length);
  if (k === 'statuts') return withObj.map(m => ({ m, c: statusCounts(m.objectifs) })).sort((x, y) => pName(x.m).localeCompare(pName(y.m), 'fr'));
  return [];
}
const daysAgo = d => d ? Math.floor((new Date(`${today}T12:00:00`) - new Date(d)) / 864e5) : null;
const fmtD = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
function renderKpiPanel() {
  const box = $('objective-kpi-panel'), k = kpiCtrl.open;
  if (!k) { box.innerHTML = ''; bindKpis(document.querySelector('main'), kpiCtrl); return; }
  const data = kpiData(k), who = m => `<strong>${esc(pName(m))}</strong><small>${esc(m.collaborateur?.poste || '')}</small>`;
  let title, sub, headers, rows;
  if (k === 'rate') { title = `Atteinte par collaborateur (${data.length})`; sub = 'Part des poids des objectifs atteints et validés · de la plus forte à la plus faible';
    headers = ['Collaborateur', 'Atteinte pondérée', 'Objectifs', 'Non atteints', 'Sans suivi > 3 mois']; rows = data.map(({ m, s }) => `<tr><td>${who(m)}</td><td>${rateBar(s.rate)}</td><td>${m.objectifs.length}</td><td>${s.ko ? `<b class="ep-red">${s.ko}</b>` : '—'}</td><td>${s.stale || '—'}</td></tr>`); }
  if (k === 'ko') { title = `Objectifs non atteints (${data.length})`; sub = `Chez ${new Set(data.map(x => x.m.collaborateur_id)).size} collaborateur(s) · à reprendre au prochain entretien`;
    headers = ['Collaborateur', 'Objectif', 'Poids', 'Échéance', 'Commentaire de suivi']; rows = data.map(({ m, o }) => `<tr><td>${who(m)}</td><td><strong>${esc(o.libelle)}</strong><small>${esc(o.indicateur || '')}</small></td><td>${esc(o.poids)}\u202F%</td><td>${fmtD(o.echeance)}</td><td class="muted">${esc(o.commentaire_suivi || '—')}</td></tr>`); }
  if (k === 'stale') { title = `Objectifs sans suivi depuis 3 mois (${data.length})`; sub = 'Objectifs en cours ou non démarrés, non mis à jour depuis plus de 90 jours · regroupés par collaborateur';
    headers = ['Collaborateur', 'Objectif', 'Statut', 'Dernière mise à jour', 'Sans suivi', ''];
    rows = data.map(({ m, o }, i) => { const first = i === 0 || data[i - 1].m !== m, d = daysAgo(o.date_derniere_maj);
      return `<tr><td>${first ? who(m) : ''}</td><td><strong>${esc(o.libelle)}</strong></td><td><span class="ep-tag warn">${esc(o.statut_suivi)}</span></td><td>${fmtD(o.date_derniere_maj)}</td><td><b class="ep-red">${d === null ? 'jamais' : `${d} j`}</b></td><td>${first ? `<button type="button" class="secondary" data-kpi-goto="${esc(m.collaborateur_id)}">Mettre à jour</button>` : ''}</td></tr>`; }); }
  if (k === 'missing') { title = `Sans objectifs ${year} (${data.length})`; sub = 'Collaborateurs de l’équipe sans objectif pour l’année en cours';
    headers = ['Collaborateur', 'Raison', '']; rows = data.map(m => `<tr><td>${who(m)}</td><td class="muted">${esc(m.raison || '—')}</td><td><button type="button" class="primary" data-kpi-add="${esc(m.collaborateur_id)}">Fixer des objectifs</button></td></tr>`); }
  if (k === 'statuts') { title = 'Objectifs par statut et par collaborateur'; sub = 'Un clic sur un statut (dans la bande au-dessus) filtre la liste des objectifs plus bas';
    const tot = statusCounts(data.flatMap(x => x.m.objectifs)), cell = (n, cls) => n ? `<b class="${cls}">${n}</b>` : '<span class="muted">—</span>', CLS = { 'Non démarré': '', 'En cours': 'og-c-run', 'Atteint': 'og-c-ok', 'Non atteint': 'ep-red' };
    headers = ['Collaborateur', ...STATUTS, 'Total']; rows = [...data.map(({ m, c }) => `<tr><td>${who(m)}</td>${STATUTS.map(s => `<td>${cell(c[s], CLS[s])}</td>`).join('')}<td>${m.objectifs.length}</td></tr>`),
      `<tr class="ep-kpi-group"><td>Équipe</td>${STATUTS.map(s => `<td>${tot[s]}</td>`).join('')}<td>${Object.values(tot).reduce((a, b) => a + b, 0)}</td></tr>`]; }
  box.innerHTML = kpiPanelHtml({ title, sub, body: pagedTable(kpiCtrl.state, headers, rows, k === 'rate' || k === 'missing' || k === 'statuts' ? 'collaborateurs' : 'objectifs') });
  bindKpis(document.querySelector('main'), kpiCtrl);
  box.querySelectorAll('[data-kpi-add]').forEach(b => b.onclick = () => openDialog(b.dataset.kpiAdd));
  box.querySelectorAll('[data-kpi-goto]').forEach(b => b.onclick = () => { open.add(b.dataset.kpiGoto); kpiCtrl.set(null); renderList(); document.querySelector(`[data-person="${CSS.escape(b.dataset.kpiGoto)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
}
function exportKpi(k) {
  const data = kpiData(k);
  if (k === 'rate') return downloadCsv(`objectifs-atteinte-${year}.csv`, ['Collaborateur', 'Poste', 'Atteinte pondérée (%)', 'Objectifs', 'Non atteints', 'Sans suivi > 3 mois'], data.map(({ m, s }) => [pName(m), m.collaborateur?.poste || '', s.rate, m.objectifs.length, s.ko, s.stale]));
  if (k === 'statuts') return downloadCsv(`objectifs-par-statut-${year}.csv`, ['Collaborateur', ...STATUTS, 'Total'], data.map(({ m, c }) => [pName(m), ...STATUTS.map(s => c[s]), m.objectifs.length]));
  if (k === 'missing') return downloadCsv(`sans-objectifs-${year}.csv`, ['Collaborateur', 'Poste', 'Raison'], data.map(m => [pName(m), m.collaborateur?.poste || '', m.raison || '']));
  downloadCsv(`objectifs-${k === 'ko' ? 'non-atteints' : 'sans-suivi'}-${year}.csv`, ['Collaborateur', 'Objectif', 'Indicateur', 'Poids (%)', 'Échéance', 'Statut', 'Dernière mise à jour', 'Commentaire de suivi'],
    data.map(({ m, o }) => [pName(m), o.libelle, o.indicateur || '', o.poids, o.echeance, o.statut_suivi, (o.date_derniere_maj || '').slice(0, 10), o.commentaire_suivi || '']));
}

function renderList() {
  const q = $('objective-search').value.trim().toLocaleLowerCase('fr'), alert = $('objective-alert-filter').value;
  const list = tools.sortMembers(members.filter(m => m.objectifs.length && tools.matchesAlert(m, alert) && (!statusFilter || m.objectifs.some(o => o.statut_suivi === statusFilter))
    && (!q || `${fullName(m.collaborateur)} ${m.objectifs.map(o => o.libelle).join(' ')}`.toLocaleLowerCase('fr').includes(q))), m => fullName(m.collaborateur));
  $('objective-count').textContent = `${members.reduce((n, m) => n + m.objectifs.length, 0)} objectifs ${year} · ${members.filter(m => m.objectifs.length).length} collaborateurs`;
  const slice = pageOf(list, pages.list); pages.list = slice.page;
  $('og-list').innerHTML = (statusFilter ? `<p class="og-status-filter">Filtre : collaborateurs avec au moins un objectif « ${esc(statusFilter)} » (${list.length}) · <button type="button" class="text-button" data-og-status="">Tout afficher</button></p>` : '') + slice.items.map(m => tools.personHtml(m, {
    open: open.has(m.collaborateur_id), editable: true, subtitle: m.collaborateur?.poste || '',
    sourceHtml: m.entretien_id ? `<p class="muted small og-source">Objectifs fixés à l’entretien annuel ${year - 1} · <a href="entretien-manager.html?id=${encodeURIComponent(m.entretien_id)}">Ouvrir l’entretien</a></p>` : ''
  })).join('') + pagerHtml('list', slice, 'collaborateurs') || '<p class="muted og-empty">Aucun collaborateur ne correspond aux filtres.</p>';
  const missing = pageOf(members.filter(m => !m.objectifs.length), pages.missing); pages.missing = missing.page;
  $('og-missing').innerHTML = missing.items.map(m => `<div class="og-missing" data-person="${esc(m.collaborateur_id)}"><span><strong>${esc(fullName(m.collaborateur))}</strong> <span class="muted">· ${esc(m.collaborateur?.poste || '')} · aucun objectif ${year} (${esc(m.raison.toLocaleLowerCase('fr'))})</span></span><button type="button" class="primary" data-add>Fixer des objectifs</button></div>`).join('') + pagerHtml('missing', missing, 'collaborateurs sans objectifs');
  const root = document.querySelector('.og-card');
  for (const key of ['list', 'missing']) bindPager(root, key, d => { pages[key] += d; renderList(); });
  bindStatusChips($('og-list'));
  bindToggles(root, open, renderList);
  root.querySelectorAll('[data-add]').forEach(b => b.onclick = () => openDialog(b.closest('[data-person]').dataset.person));
  root.querySelectorAll('[data-save]').forEach(b => b.onclick = () => { const row = b.closest('.og-obj'); update(row.dataset.id, row.querySelector('select').value, row.querySelector('input').value, b); });
  root.querySelectorAll('[data-validate]').forEach(b => b.onclick = () => { const row = b.closest('.og-obj'); update(row.dataset.id, 'Atteint', row.querySelector('input').value || 'Atteinte validée par le manager.', b); });
}

async function update(id, statut, commentaire, button) {
  button.disabled = true;
  try {
    const res = await fetch('/api/ep/objectif', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, statut_suivi: statut, commentaire_suivi: commentaire }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Mise à jour impossible.');
    for (const m of members) { const o = m.objectifs.find(x => x.id === id); if (o) Object.assign(o, data); }
    renderKpis(); renderList();
  } catch (error) { alert(error.message); button.disabled = false; }
}

let dialogPerson = null;
function openDialog(personId) {
  dialogPerson = members.find(m => m.collaborateur_id === personId);
  const form = $('og-form'); form.reset();
  const used = dialogPerson.objectifs.reduce((s, o) => s + Number(o.poids || 0), 0);
  form.echeance.value = `${year}-12-31`; form.echeance.min = today;
  $('og-dialog-who').textContent = `${fullName(dialogPerson.collaborateur)} · objectifs ${year}`;
  $('og-weights').textContent = dialogPerson.objectifs.length ? `Poids actuels : ${used}\u202F%. Pensez à réviser les poids pour revenir à 100 % avec le collaborateur.` : 'Premier objectif de l’année : fixez 3 à 5 objectifs dont les poids totalisent 100 %.';
  $('og-error').hidden = true;
  $('og-dialog').showModal();
}

async function submitObjective(event) {
  event.preventDefault();
  const form = event.target, button = form.querySelector('[type=submit]');
  button.disabled = true;
  try {
    const res = await fetch('/api/ep/objectif/ajouter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      collaborateur_id: dialogPerson.collaborateur_id, libelle: form.libelle.value, indicateur: form.indicateur.value, echeance: form.echeance.value, poids: Number(form.poids.value) }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Ajout impossible.');
    dialogPerson.objectifs.push({ ...data, collaborateur_id: dialogPerson.collaborateur_id });
    open.add(dialogPerson.collaborateur_id);
    $('og-dialog').close();
    renderKpis(); renderList();
  } catch (error) { $('og-error').textContent = error.message; $('og-error').hidden = false; }
  finally { button.disabled = false; }
}

function exportCsv() {
  downloadCsv(`objectifs-equipe-${year}.csv`,
    ['Collaborateur', 'Poste', 'Objectif', 'Indicateur', 'Poids (%)', 'Échéance', 'Statut', 'À valider', 'Dernière mise à jour', 'Commentaire de suivi', 'Atteinte pondérée du collaborateur (%)'],
    members.flatMap(m => m.objectifs.length
      ? m.objectifs.map(o => [fullName(m.collaborateur), m.collaborateur?.poste || '', o.libelle, o.indicateur, o.poids, o.echeance, o.statut_suivi, o.a_valider ? 'oui' : 'non', (o.date_derniere_maj || '').slice(0, 10), o.commentaire_suivi || '', tools.stats(m.objectifs).rate])
      : [[fullName(m.collaborateur), m.collaborateur?.poste || '', `Aucun objectif ${year}`, m.raison, '', '', '', '', '', '', '']]));
}

async function init() {
  try {
    const contextResponse = await fetch('/api/core/context?scope=session');
    if (contextResponse.status === 401) { window.location.replace('index.html'); return; }
    if (!contextResponse.ok) throw new Error('Session indisponible');
    const context = await contextResponse.json();
    renderNavigation('performance', context.role, context);
    if (context.role !== 'MANAGER' && context.role !== 'RH_ADMIN') throw new Error('Cette rubrique est réservée aux managers et aux RH.');
    const response = await fetch('/api/ep/manager/objectifs');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Impossible de charger les objectifs de votre équipe.');
    members = data.membres || []; year = data.annee; today = data.today || new Date().toISOString().slice(0, 10);
    tools = objectiveTools(today);
    $('team-scope').textContent = `Objectifs ${year} · ${members.length} collaborateurs dans l’équipe`;
    renderKpis(); renderList();
    ['objective-search', 'objective-alert-filter'].forEach(id => $(id).addEventListener('input', () => { pages.list = 0; renderList(); }));
    $('objective-export').onclick = exportCsv;
    $('og-form').addEventListener('submit', submitObjective);
    $('og-close').onclick = $('og-cancel').onclick = () => $('og-dialog').close();
  } catch (error) { const element = $('objectives-error'); element.textContent = error.message; element.hidden = false; }
}
init();
