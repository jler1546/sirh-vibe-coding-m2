// entretiens-equipe.js — Entretiens de mon équipe (MANAGER), données réelles de entretiens-store.
import { renderNavigation } from './navigation.js';
import { STATUT_LABEL } from './entretiens-labels.js';
import { downloadCsv } from './objectifs-groupes.js';
import { pageOf, pagerHtml, bindPager } from './ep-pager.js';
import { withKpiLink, kpiPanelHtml, pagedTable, bindKpis } from './ep-kpi.js';

const STATUS_CLASS = { 'Brouillon': 'status-prepare', 'En cours': 'status-progress', 'Soumis': 'status-planned', 'Signé': 'status-done' };
const STATUS_LABEL = STATUT_LABEL;
let board = { entretiens: [], campagnes: [], notifications: [] };
const state = { chip: '', selected: null, page: 0 };
const kpiCtrl = { open: null, state: { page: 0 }, get: () => kpiCtrl.open, set: k => { kpiCtrl.open = k; renderKpis(); }, onExport: k => exportKpi(k) };
const CHIPS = [['', 'Tous'], ['Brouillon', 'À préparer'], ['En cours', 'En rédaction'], ['Soumis', 'En attente de signature'], ['a-finaliser', 'À finaliser'], ['Signé', 'Signés'], ['retard', 'En retard']];

const $ = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fullName = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : 'Collaborateur';
const initials = p => p ? `${p.prenom?.[0] || ''}${p.nom?.[0] || ''}`.toUpperCase() : '?';
const formatDate = date => date ? new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : 'À planifier';
const statusBadge = e => `<span class="interview-status ${STATUS_CLASS[e.statut] || ''}">${escape(STATUS_LABEL[e.statut] || e.statut)}</span>${e.retard ? ' <span class="interview-status status-late">En retard</span>' : ''}`;
const nextStep = e => e.statut === 'Signé' ? 'Consulter' : e.statut === 'Soumis' ? (e.approuve && !e.finalise ? 'Finaliser' : 'Suivre') : e.statut === 'En cours' ? 'Compléter' : 'Préparer';
const daysSince = d => Math.round((new Date(`${board.today}T12:00:00`) - new Date(`${String(d).slice(0, 10)}T12:00:00`)) / 864e5);
const matches = (e, k) => !k || (k === 'retard' ? e.retard : k === 'a-finaliser' ? (e.approuve && !e.finalise) : e.statut === k);
function since(e) {
  if (e.statut === 'Signé') return { text: e.date_signature ? `signé le ${formatDate(e.date_signature)}` : 'signé', tone: '' };
  if (e.statut === 'Soumis') { const n = e.date_soumission ? daysSince(e.date_soumission) : null; return { text: n === null ? 'soumis' : `soumis depuis ${n} j`, tone: n > 30 ? 'warn' : '' }; }
  if (!e.date_prevue) return { text: 'date à planifier', tone: '' };
  const n = daysSince(e.date_prevue);
  return e.retard ? { text: `prévu le ${formatDate(e.date_prevue)} · retard de ${n} j`, tone: 'late' } : { text: n < 0 ? `prévu dans ${-n} j` : `prévu le ${formatDate(e.date_prevue)}`, tone: '' };
}
// Qui doit agir maintenant : lecture directe de la prochaine étape, sans ouvrir l'entretien.
function step(e) {
  if (e.statut === 'Signé') return { text: 'Terminé', who: 'done' };
  if (e.statut === 'Soumis') return e.approuve && !e.finalise ? { text: 'À vous : finaliser pour signer', who: 'me' } : { text: 'En attente du collaborateur : relancer', who: 'other' };
  if (e.statut === 'En cours') return { text: 'À vous : terminer et soumettre', who: 'me' };
  return { text: 'À vous : préparer l’entretien', who: 'me' };
}
const link = e => `entretien-manager.html?id=${encodeURIComponent(e.id)}`;

function base() {
  const q = $('employee-search').value.trim().toLocaleLowerCase('fr'), type = $('type-filter').value, campaign = $('campaign-filter').value;
  return board.entretiens.filter(e => (!q || fullName(e.collaborateur).toLocaleLowerCase('fr').includes(q)) && (!type || e.type === type) && (!campaign || e.campagne_id === campaign));
}
function filtered() {
  return base().filter(e => matches(e, state.chip))
    .sort(state.chip === 'Soumis' ? (a, b) => (a.date_soumission || '').localeCompare(b.date_soumission || '') : (a, b) => Number(b.retard) - Number(a.retard) || (a.date_prevue || '9999').localeCompare(b.date_prevue || '9999'));
}
function exportRows() {
  const yn = v => v ? 'oui' : 'non';
  downloadCsv(`entretiens-equipe-${board.today}.csv`,
    ['Collaborateur', 'Poste', 'Campagne', 'Type', 'Statut', 'En retard', 'Date prévue', 'Date de soumission', 'Date de signature', 'Depuis', 'Prochaine étape', 'Approuvé par le collaborateur', 'Finalisé par le manager', 'Évaluation globale'],
    filtered().map(e => [fullName(e.collaborateur), e.collaborateur?.poste || '', e.campagne, e.type, STATUS_LABEL[e.statut] || e.statut, yn(e.retard), e.date_prevue || '', (e.date_soumission || '').slice(0, 10), (e.date_signature || '').slice(0, 10), since(e).text, step(e).text, yn(e.approuve), yn(e.finalise), e.evaluation_globale || '']));
}
function setChip(k) { state.chip = k; state.page = 0; renderRows(); }

function scope() { const c = $('campaign-filter').value; return c ? board.entretiens.filter(e => e.campagne_id === c) : board.entretiens; }

function renderKpis() {
  const list = scope(), total = list.length, signed = list.filter(e => e.statut === 'Signé').length, late = list.filter(e => e.retard).length;
  const todo = list.filter(e => ['Brouillon', 'En cours'].includes(e.statut)).length;
  const next = list.filter(e => e.date_prevue && e.date_prevue >= board.today && e.statut !== 'Signé').sort((a, b) => a.date_prevue.localeCompare(b.date_prevue))[0];
  const completed = total - todo, pctOf = n => total ? Math.round(100 * n / total) : 0;
  // Mêmes indicateurs et mêmes libellés que la vue RH (onglet Campagnes).
  const kpis = [
    ['Entretiens complétés', `${pctOf(completed)}\u202F%`, `${completed} / ${total} soumis · ${todo} à réaliser`, 'rate', pctOf(completed)],
    ['Entretiens signés', `${pctOf(signed)}\u202F%`, `${signed} / ${total} signés par les deux parties`, 'rate', pctOf(signed)],
    ['Entretiens en retard', late, 'Date prévue dépassée, non soumis', 'danger'],
    ['Prochain entretien', next ? formatDate(next.date_prevue) : '—', next ? fullName(next.collaborateur) : 'Aucun entretien planifié', '']
  ];
  const links = [
    todo ? ['done', `Voir les ${todo} à réaliser`] : [null, '✓ Tous les entretiens sont soumis'],
    completed ? ['sig', 'Voir les signatures'] : [null, 'Aucun entretien soumis pour l’instant'],
    late ? ['late', `Voir ${late > 1 ? `les ${late} retards` : 'le retard'}`] : [null, '✓ Aucun retard'],
    next ? ['next', 'Voir les prochains'] : [null, '']
  ];
  $('interview-kpis').innerHTML = kpis.map(([label, value, note, tone, bar], i) => withKpiLink(`<article class="card interview-kpi ${tone}"><span>${label}</span><strong>${escape(value)}</strong>${tone === 'rate' ? `<i class="progress-track"><b style="width:${bar}%"></b></i>` : ''}<small>${escape(note)}</small></article>`, links[i][0], links[i][1], kpiCtrl.open, links[i][0] ? '' : escape(links[i][1]))).join('');
  renderKpiPanel();
}

// ---- Panneaux des cadres du haut (même principe que Compétences clés).
function kpiRows(k) {
  const list = scope();
  if (k === 'done') return list.filter(e => ['Brouillon', 'En cours'].includes(e.statut)).sort((a, b) => Number(b.retard) - Number(a.retard) || (a.date_prevue || '9999').localeCompare(b.date_prevue || '9999'));
  if (k === 'sig') return list.filter(e => ['Soumis', 'Signé'].includes(e.statut)).sort((a, b) => (a.statut === 'Signé') - (b.statut === 'Signé') || (a.date_soumission || '').localeCompare(b.date_soumission || ''));
  if (k === 'late') return list.filter(e => e.retard).sort((a, b) => (a.date_prevue || '').localeCompare(b.date_prevue || ''));
  if (k === 'next') return list.filter(e => e.date_prevue && e.date_prevue >= board.today && e.statut !== 'Signé').sort((a, b) => a.date_prevue.localeCompare(b.date_prevue));
  return [];
}
const KPI_TITLES = { done: ['Entretiens à réaliser', 'Pas encore soumis par vous · les retards d’abord, puis par date prévue'], sig: ['Signatures', 'Entretiens soumis : signés, ou en attente de signature avec la personne qui doit agir'],
  late: ['Entretiens en retard', 'Date prévue dépassée et entretien pas encore soumis'], next: ['Prochains entretiens', 'Entretiens à venir, du plus proche au plus lointain'] };
function renderKpiPanel() {
  const box = $('interview-kpi-panel'), k = kpiCtrl.open;
  if (!k) { box.innerHTML = ''; bindKpis(document.querySelector('.interview-dashboard'), kpiCtrl); return; }
  const rows = kpiRows(k), who = e => `<strong>${escape(fullName(e.collaborateur))}</strong><small>${escape(e.collaborateur?.poste || '')} · ${escape(e.campagne)}</small>`;
  const act = e => `<a class="table-action" href="${link(e)}">${nextStep(e)}</a>`;
  const signed = rows.filter(e => e.statut === 'Signé').length;
  const title = k === 'sig' ? `Signatures (${signed} signé${signed > 1 ? 's' : ''} · ${rows.length - signed} en attente)` : `${KPI_TITLES[k][0]} (${rows.length})`;
  const headers = k === 'next' ? ['Date prévue', 'Collaborateur', 'Statut', 'Prochaine étape', ''] : ['Collaborateur', 'Statut', 'Depuis', k === 'sig' ? 'Qui doit agir' : 'Prochaine étape', ''];
  const html = rows.map(e => { const s = since(e), n = step(e);
    return k === 'next' ? `<tr><td><strong>${formatDate(e.date_prevue)}</strong></td><td>${who(e)}</td><td>${statusBadge(e)}</td><td class="ce-step ${n.who}">${escape(n.text)}</td><td>${act(e)}</td></tr>`
      : `<tr><td>${who(e)}</td><td>${statusBadge(e)}</td><td class="ce-since ${s.tone}">${escape(s.text)}</td><td class="ce-step ${n.who}">${escape(n.text)}</td><td>${act(e)}</td></tr>`; });
  const foot = k === 'sig' && scope().length > rows.length ? `<p class="ep-kpi-note">Les ${scope().length - rows.length} autres entretiens ne sont pas encore soumis → cadre « Entretiens complétés ».</p>` : '';
  box.innerHTML = kpiPanelHtml({ title, sub: KPI_TITLES[k][1], body: pagedTable(kpiCtrl.state, headers, html, 'entretiens') + foot });
  bindKpis(document.querySelector('.interview-dashboard'), kpiCtrl);
}
function exportKpi(k) {
  const yn = v => v ? 'oui' : 'non';
  downloadCsv(`entretiens-equipe-${k}-${board.today}.csv`, ['Collaborateur', 'Poste', 'Campagne', 'Statut', 'En retard', 'Date prévue', 'Date de soumission', 'Date de signature', 'Depuis', 'Prochaine étape', 'Approuvé par le collaborateur', 'Finalisé par le manager'],
    kpiRows(k).map(e => [fullName(e.collaborateur), e.collaborateur?.poste || '', e.campagne, STATUS_LABEL[e.statut] || e.statut, yn(e.retard), e.date_prevue || '', (e.date_soumission || '').slice(0, 10), (e.date_signature || '').slice(0, 10), since(e).text, step(e).text, yn(e.approuve), yn(e.finalise)]));

}

function renderRows() {
  const all = base(), rows = filtered();
  $('status-chips').innerHTML = '<span class="muted small">Filtrer :</span>' + CHIPS.map(([k, label]) => `<button type="button" data-chip="${k}" aria-pressed="${state.chip === k}" class="${k === 'retard' ? 'late' : ''}">${label} <strong>${all.filter(e => matches(e, k)).length}</strong></button>`).join('');
  document.querySelectorAll('[data-chip]').forEach(b => b.onclick = () => setChip(b.dataset.chip));
  $('result-count').textContent = `${rows.length} entretien${rows.length > 1 ? 's' : ''}`;
  $('table-summary').textContent = rows.length ? `${rows.length} sur ${board.entretiens.length} entretiens` : 'Aucun entretien trouvé';
  const slice = pageOf(rows, state.page); state.page = slice.page;
  $('interview-rows').innerHTML = slice.items.map(e => { const s = since(e), n = step(e);
    return `<tr data-eid="${escape(e.id)}" tabindex="0" class="${state.selected === e.id ? 'selected' : ''}"><td><div class="person"><span class="initials">${escape(initials(e.collaborateur))}</span><span><strong>${escape(fullName(e.collaborateur))}</strong><small>${escape(e.collaborateur?.poste || 'Collaborateur')} · ${escape(e.campagne)}</small></span></div></td><td>${statusBadge(e)}</td><td class="ce-since ${s.tone}">${escape(s.text)}</td><td class="ce-step ${n.who}">${escape(n.text)}</td><td><a class="table-action" href="${link(e)}">${nextStep(e)}</a></td></tr>`; }).join('')
    || '<tr><td colspan="5" class="muted">Aucun entretien ne correspond aux filtres.</td></tr>';
  $('interview-pager').innerHTML = pagerHtml('rows', slice, 'entretiens');
  bindPager($('interview-pager'), 'rows', d => { state.page += d; renderRows(); });
  document.querySelectorAll('#interview-rows tr[data-eid]').forEach(tr => {
    tr.onclick = ev => { if (ev.target.closest('a')) return; state.selected = tr.dataset.eid; renderRows(); };
    tr.onkeydown = ev => { if (ev.key === 'Enter' && !ev.target.closest('a')) tr.onclick(ev); };
  });
  renderFiche();
}

// La fiche remplace le panneau « Actions prioritaires » ; « Retour » ou ✕ le réaffiche.
function renderFiche() {
  const e = board.entretiens.find(x => x.id === state.selected), fiche = $('interview-fiche');
  $('priority-view').hidden = Boolean(e); fiche.hidden = !e; fiche.closest('.priority-panel').classList.toggle('has-fiche', Boolean(e));
  if (!e) return;
  const n = step(e);
  const dates = [e.date_prevue && `Prévu le ${formatDate(e.date_prevue)}`, e.date_soumission && `soumis le ${formatDate(e.date_soumission)}`, e.date_signature && `signé le ${formatDate(e.date_signature)}`].filter(Boolean).join(' · ');
  fiche.innerHTML = `<div class="ce-fiche-top"><button type="button" class="text-button" data-fiche-close>← Retour aux actions prioritaires</button><button type="button" class="icon-button" data-fiche-close aria-label="Fermer la fiche">✕</button></div>
    <div class="ce-fiche-head"><span><small class="muted">${escape(e.campagne)}</small><strong>${escape(fullName(e.collaborateur))}</strong><small class="muted">${escape(e.collaborateur?.poste || 'Collaborateur')}</small></span></div>
    <p class="ce-fiche-status">${statusBadge(e)} <span class="muted small">${escape(dates)}</span></p>
    <div class="ce-signs"><span class="${e.approuve ? 'ok' : ''}">Approuvé par le collaborateur<strong>${e.approuve ? 'Oui' : 'Non'}</strong></span><span class="${e.finalise ? 'ok' : ''}">Finalisé par vous<strong>${e.finalise ? 'Oui' : 'Non'}</strong></span></div>
    <p class="ce-next ${n.who}"><small class="muted">Prochaine étape</small><strong>${escape(n.text)}</strong></p>
    ${e.evaluation_globale ? `<p class="small">Évaluation globale : <strong>${escape(e.evaluation_globale)}</strong></p>` : ''}
    <div class="ce-fiche-actions"><a class="primary" href="${link(e)}">Ouvrir l’entretien</a>${e.statut === 'Signé' ? `<a class="secondary" href="/api/ep/pdf?id=${encodeURIComponent(e.id)}">Télécharger le PDF</a>` : ''}</div>`;
  fiche.querySelectorAll('[data-fiche-close]').forEach(b => b.onclick = () => { state.selected = null; renderRows(); });
}

function renderPriorities() {
  const list = scope();
  const groups = [
    ['retard', 'Entretiens en retard', 'Date prévue dépassée : à réaliser en priorité', list.filter(e => e.retard).length],
    ['Brouillon', 'Entretiens à préparer', 'Formulaires pas encore commencés', list.filter(e => e.statut === 'Brouillon').length],
    ['En cours', 'Formulaires à terminer et soumettre', 'Compléter les 5 sections puis soumettre', list.filter(e => e.statut === 'En cours').length],
    ['a-finaliser', 'Approuvés, à finaliser', 'Cocher « Finalisé par le manager » pour signer', list.filter(e => e.approuve && !e.finalise).length],
    ['Soumis', 'En attente de signature', 'Soumis, en attente d’approbation du collaborateur', list.filter(e => e.statut === 'Soumis' && !e.approuve).length]
  ].filter(g => g[3] > 0);
  // Pas de doublon avec le bandeau « Relance RH » : les relances de retard n'y sont pas répétées.
  const notes = board.notifications.filter(n => !(n.type === 'relance_campagne' && /dépassent la date prévue/.test(n.message)));
  $('priority-items').innerHTML = (groups.length ? '' : '<p class="muted small">Aucune action en attente pour votre équipe.</p>')
    + groups.map(([status, title, note, count]) => `<button type="button" class="priority-item" data-priority="${status}"><span class="priority-count" aria-label="${count} entretien${count > 1 ? 's' : ''}">${count}</span><span><strong>${title}</strong><small>${note}</small><em>Voir les entretiens →</em></span></button>`).join('')
    + (notes.length ? `<h3 class="ep-notif-title">Notifications</h3>${notes.slice(0, 5).map(n => `<p class="ep-notif">${escape(n.message)}${n.entretien_id ? ` <a href="entretien-manager.html?id=${encodeURIComponent(n.entretien_id)}">Ouvrir</a>` : ''}</p>`).join('')}` : '');
  document.querySelectorAll('[data-priority]').forEach(button => button.addEventListener('click', () => { setChip(button.dataset.priority); document.querySelector('.interview-list-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
}

function renderRelance() {
  const late = board.entretiens.filter(e => e.retard);
  const box = $('interview-relance');
  if (!late.length) { box.hidden = true; return; }
  const byCampaign = Object.entries(late.reduce((acc, e) => ({ ...acc, [e.campagne]: (acc[e.campagne] || 0) + 1 }), {}));
  box.innerHTML = `<strong>Relance RH :</strong> ${byCampaign.map(([c, n]) => `${n} entretien${n > 1 ? 's' : ''} en retard dans « ${escape(c)} »`).join(' · ')}. <button type="button" class="text-button" id="relance-filter">Afficher les entretiens en retard</button>`;
  box.hidden = false;
  $('relance-filter').onclick = () => setChip('retard');
}

async function init() {
  try {
    const contextResponse = await fetch('/api/core/context?scope=session');
    if (contextResponse.status === 401) { window.location.replace('index.html'); return; }
    if (!contextResponse.ok) throw new Error('Session indisponible');
    const context = await contextResponse.json();
    renderNavigation('performance', context.role, context);
    if (context.role !== 'MANAGER' && context.role !== 'RH_ADMIN') throw new Error('Cette rubrique est réservée aux managers et aux RH.');
    const response = await fetch('/api/ep/manager/board');
    board = await response.json();
    if (!response.ok) throw new Error(board.error || 'Impossible de charger les entretiens de votre équipe.');
    $('campaign-filter').innerHTML = '<option value="">Toutes les campagnes en cours</option>' + board.campagnes.map(c => `<option value="${escape(c.id)}">${escape(c.nom)}</option>`).join('');
    // Présélection : « Toutes les campagnes en cours » (valeur vide).
    $('campaign-filter').value = '';
    $('team-scope').textContent = `Équipe de ${context.collaborateurs.find(p => p.id === context.connectedUserId)?.prenom || ''} · ${new Set(board.entretiens.map(e => e.collaborateur_id)).size} collaborateurs évalués`;
    const refresh = () => { renderKpis(); renderRows(); renderPriorities(); };
    // Lien depuis une fiche de l'Annuaire : entretiens-equipe.html?q=Prénom Nom pré-remplit la recherche.
    const linkedQuery = new URLSearchParams(location.search).get('q');
    if (linkedQuery) $('employee-search').value = linkedQuery.slice(0, 80);
    renderRelance(); refresh();
    ['employee-search', 'type-filter'].forEach(id => $(id).addEventListener('input', () => { state.page = 0; renderRows(); }));
    $('campaign-filter').addEventListener('input', () => { state.page = 0; refresh(); });
    $('interview-export').onclick = exportRows;
    if (!board.entretiens.length) { $('interview-error').textContent = 'Aucun entretien à conduire dans les campagnes en cours.'; $('interview-error').className = 'alert-banner orange'; $('interview-error').hidden = false; }
  } catch (error) { const element = $('interview-error'); element.textContent = error.message; element.hidden = false; }
}

init();
