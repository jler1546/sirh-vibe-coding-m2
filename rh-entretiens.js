// rh-entretiens.js — Entretiens et performance, vue RH_ADMIN (lecture seule).
import { renderNavigation } from './navigation.js';
import { statutLabel, NINE_BOX, bilanTitle } from './entretiens-labels.js';
import { objectiveTools, bindToggles, downloadCsv, statusBandHtml, statusCounts, STATUTS } from './objectifs-groupes.js';
import { renderCompetencesPage } from './competences-pilotage.js';
import { renderNineBoxPage } from './nine-box-page.js';
import { pageOf, pagerHtml, bindPager } from './ep-pager.js';
import { withKpiLink, kpiPanelHtml, pagedTable, bindKpis, kpiChips, rateBar } from './ep-kpi.js';
import { simulatedRelance, rememberSimulatedRelance } from './relance-demo.js';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = date => date ? new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const CLASSIFICATIONS = ['Employé', 'Agent de maîtrise', 'Cadre', 'Cadre dirigeant'];
const classOf = id => people[id]?.classification || '';
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const PAGE = 15;
const STATUS_CLASS = { 'Brouillon': 'rh-s-draft', 'En cours': 'rh-s-progress', 'Soumis': 'rh-s-submitted', 'Signé': 'rh-s-signed', 'Clôturée': 'rh-s-signed',
  'Non démarré': 'rh-s-draft', 'Atteint': 'rh-s-signed', 'Non atteint': 'rh-s-late', 'retard': 'rh-s-late' };
const badge = (label, cls = STATUS_CLASS[label]) => `<span class="rh-status ${cls || ''}">${esc(label)}</span>`;
/** Statut d'un entretien : libellé commun aux trois profils (entretiens-labels.js). */
const statusBadge = statut => badge(statutLabel(statut), STATUS_CLASS[statut]);
const EVAL_ORDER = ['Insuffisant', 'À améliorer', 'Atteint', 'Dépasse les attentes', 'Exceptionnel'];

let D, context, people, campaignById, interviewsByPerson;
const pages = { e: 0, o: 0, h: 0, k: 0, p: 0, l: 0 };

function name(id) { const p = people[id]; return p ? `${p.prenom} ${p.nom}` : `Collaborateur ${id}`; }
function initials(id) { const p = people[id]; return p ? `${p.prenom?.[0] || ''}${p.nom?.[0] || ''}`.toUpperCase() : '?'; }
function service(id) { return people[id]?.service || ''; }
function serviceLabel(code) { return D.services?.[code] || code || '—'; }
function isLate(e) { return campaignById[e.campagne_id]?.statut === 'En cours' && ['Brouillon', 'En cours'].includes(e.statut) && e.date_prevue < D.today; }
/** Indicateur en pourcentage avec barre de progression (même présentation que la vue manager). */
function kpiBar(label, rate, note) { return `<article class="card rh-kpi rate"><span>${esc(label)}</span><span class="rh-kpi-bar"><strong>${rate}\u202F%</strong><i aria-hidden="true"><b style="width:${rate}%"></b></i></span><small class="muted">${esc(note)}</small></article>`; }
function kpi(label, value, note = '', tone = '') { return `<article class="card rh-kpi ${tone}"><span>${esc(label)}</span><strong>${esc(value)}</strong><small class="muted">${esc(note)}</small></article>`; }
function person(id, sub) { return `<span class="person"><span class="initials">${esc(initials(id))}</span><span><strong>${esc(name(id))}</strong>${sub ? `<br><span class="muted small">${esc(sub)}</span>` : ''}</span></span>`; }
function fillServices(select) {
  const codes = [...new Set(Object.values(people).map(p => p.service).filter(Boolean))].sort((a, b) => serviceLabel(a).localeCompare(serviceLabel(b), 'fr'));
  select.innerHTML = '<option value="">Tous les services</option>' + codes.map(c => `<option value="${esc(c)}">${esc(serviceLabel(c))}</option>`).join('');
}
function pager(key, total, render, size = PAGE) {
  const pagesCount = Math.max(1, Math.ceil(total / size));
  pages[key] = Math.min(pages[key], pagesCount - 1);
  $(`${key}-page`).textContent = `Page ${pages[key] + 1} / ${pagesCount}`;
  $(`${key}-prev`).disabled = pages[key] === 0;
  $(`${key}-next`).disabled = pages[key] >= pagesCount - 1;
  $(`${key}-prev`).onclick = () => { pages[key]--; render(); };
  $(`${key}-next`).onclick = () => { pages[key]++; render(); };
  return [pages[key] * size, pages[key] * size + size];
}

// ---------------------------------------------------------------- Campagnes
function renderCampaigns() {
  const ongoing = D.campagnes.filter(c => c.statut === 'En cours');
  const ongoingIds = new Set(ongoing.map(c => c.id));
  const current = D.entretiens.filter(e => ongoingIds.has(e.campagne_id));
  const late = current.filter(isLate);
  const completed = current.filter(e => ['Soumis', 'Signé'].includes(e.statut)).length;
  const signedCount = current.filter(e => e.statut === 'Signé').length;
  const k = campKpi.open, nLate = late.length, waiting = current.filter(e => e.statut === 'Soumis').length;
  $('campaign-kpis').innerHTML = withKpiLink(kpi('Campagnes en cours', ongoing.length, `${D.campagnes.length} campagnes au total`), ongoing.length ? 'camp' : null, `Voir ${ongoing.length > 1 ? `les ${ongoing.length} campagnes` : 'la campagne'}`, k, 'Aucune campagne en cours')
    + withKpiLink(kpi('Entretiens à réaliser', current.length, 'dans les campagnes en cours'), current.length ? 'todo' : null, 'Voir par statut', k)
    + withKpiLink(kpi('Entretiens complétés', `${pct(completed, current.length)}\u202F%`, `${completed} / ${current.length} soumis par le manager`, 'rate'), current.length ? 'done' : null, 'Voir par manager', k)
    + withKpiLink(kpi('Entretiens signés', `${pct(signedCount, current.length)}\u202F%`, `${signedCount} / ${current.length} signés par les deux parties`, 'rate'), waiting ? 'sig' : null, `Voir les ${waiting} en attente`, k, current.length ? '✓ Aucune signature en attente' : '')
    + withKpiLink(kpi('Retardataires', nLate, `chez ${new Set(late.map(e => e.evaluateur_id)).size} managers`, 'danger'), nLate ? 'late' : null, `Voir les ${nLate} retardataires`, k, '✓ Aucun retard');
  renderCampaignKpiPanel(current);
  renderCampaignList();
  renderLate();
}
// ---- Panneaux des cadres du haut (Campagnes) : même principe que Compétences clés.
const campKpi = { open: null, state: { page: 0 }, chip: '', view: 'manager', get: () => campKpi.open, set: k => { if (k !== campKpi.open) campKpi.chip = ''; campKpi.open = k; renderCampaigns(); }, onExport: k => exportCampaignKpi(k) };
const STATUT_ORDER = ['Brouillon', 'En cours', 'Soumis', 'Signé'];
function campaignKpiRows(current, k) {
  if (k === 'camp') return D.campagnes.filter(c => c.statut === 'En cours').sort((a, b) => a.date_cloture.localeCompare(b.date_cloture));
  if (k === 'todo') return current.filter(e => !campKpi.chip || e.statut === campKpi.chip).sort((a, b) => STATUT_ORDER.indexOf(a.statut) - STATUT_ORDER.indexOf(b.statut) || (a.date_prevue || '').localeCompare(b.date_prevue || ''));
  if (k === 'done' && campKpi.view === 'classif') {
    const by = new Map();
    for (const e of current) { const key = classOf(e.collaborateur_id) || 'Non renseignée', m = by.get(key) || { label: key, n: 0, done: 0, signed: 0, late: 0 }; m.n++; if (['Soumis', 'Signé'].includes(e.statut)) m.done++; if (e.statut === 'Signé') m.signed++; if (isLate(e)) m.late++; by.set(key, m); }
    return [...by.values()].map(m => ({ ...m, rate: pct(m.done, m.n) })).sort((a, b) => (CLASSIFICATIONS.indexOf(a.label) + 1 || 99) - (CLASSIFICATIONS.indexOf(b.label) + 1 || 99));
  }
  if (k === 'done') {
    const by = new Map();
    for (const e of current) { const m = by.get(e.evaluateur_id) || { id: e.evaluateur_id, n: 0, done: 0, signed: 0, late: 0 }; m.n++; if (['Soumis', 'Signé'].includes(e.statut)) m.done++; if (e.statut === 'Signé') m.signed++; if (isLate(e)) m.late++; by.set(e.evaluateur_id, m); }
    return [...by.values()].map(m => ({ ...m, rate: pct(m.done, m.n) })).sort((a, b) => a.rate - b.rate || b.n - a.n || name(a.id).localeCompare(name(b.id), 'fr'));
  }
  if (k === 'sig') return current.filter(e => e.statut === 'Soumis').sort((a, b) => (a.date_soumission || '').localeCompare(b.date_soumission || ''));
  return [];
}
const whoActs = e => e.approuve ? 'Le manager : finaliser pour signer' : 'Le collaborateur : relire et approuver';
function renderCampaignKpiPanel(current) {
  const box = $('campaign-kpi-panel'), k = campKpi.open;
  // Retardataires : le tableau existant est remonté sous les cadres (pas de doublon), puis remis à sa place.
  if (k !== 'late' && $('late-card').parentElement !== $('panel-campagnes')) $('late-home').after($('late-card'));
  $('late-card').classList.toggle('ep-moved', k === 'late');
  if (!k) { box.innerHTML = ''; bindKpis($('panel-campagnes'), campKpi); return; }
  const rows = campaignKpiRows(current, k);
  let html;
  if (k === 'camp') html = kpiPanelHtml({ title: `Campagnes en cours (${rows.length})`, sub: 'Avancement des campagnes ouvertes, de l’échéance la plus proche à la plus lointaine', body: pagedTable(campKpi.state, ['Campagne', 'Clôture', 'Entretiens', 'Complétés', 'Signés', 'En retard', ''],
    rows.map(c => { const es = current.filter(e => e.campagne_id === c.id), done = es.filter(e => ['Soumis', 'Signé'].includes(e.statut)).length, sg = es.filter(e => e.statut === 'Signé').length, lt = es.filter(isLate).length;
      return `<tr><td><strong>${esc(c.nom)}</strong><small>${esc(campaignPopulation(c))}</small></td><td>${fmt(c.date_cloture)}</td><td>${es.length}</td><td>${rateBar(pct(done, es.length))}</td><td>${rateBar(pct(sg, es.length))}</td><td>${lt ? `<b class="ep-red">${lt}</b>` : '—'}</td><td><button type="button" class="secondary rh-inline-button" data-campaign="${esc(c.id)}">Voir les entretiens</button></td></tr>`; }), 'campagnes') });
  if (k === 'todo') { const count = s => current.filter(e => !s || e.statut === s).length;
    html = kpiPanelHtml({ title: `Entretiens des campagnes en cours (${current.length})`, sub: 'Répartition par statut · un clic sur un statut filtre la liste', body: kpiChips([['', `Tous · ${count('')}`], ...STATUT_ORDER.map(s => [s, `${statutLabel(s)} · ${count(s)}`])], campKpi.chip, 'data-camp-chip')
      + pagedTable(campKpi.state, ['Collaborateur', 'Évaluateur', 'Campagne', 'Statut', 'Date prévue'], rows.map(e => `<tr><td>${person(e.collaborateur_id, serviceLabel(service(e.collaborateur_id)))}</td><td>${esc(name(e.evaluateur_id))}</td><td>${esc(campaignById[e.campagne_id]?.nom || '')}</td><td>${statusBadge(e.statut)}${isLate(e) ? ' <span class="ep-tag bad">En retard</span>' : ''}</td><td>${fmt(e.date_prevue)}</td></tr>`), 'entretiens')
      + '<p class="ep-kpi-note"><button type="button" class="text-button" data-camp-consult>Ouvrir dans « Consulter les entretiens » →</button></p>' }); }
  const viewChips = kpiChips([['manager', 'Par manager'], ['classif', 'Par classification']], campKpi.view, 'data-camp-view');
  if (k === 'done' && campKpi.view === 'classif') html = kpiPanelHtml({ title: `Avancement par classification (${rows.length})`, sub: 'Campagnes en cours · niveau de classification du collaborateur (niveau_classification)',
    body: viewChips + pagedTable(campKpi.state, ['Classification', 'Entretiens', 'Complétés (soumis ou signés)', 'Signés', 'En retard'], rows.map(r => `<tr><td><strong>${esc(r.label)}</strong></td><td>${r.n}</td><td>${rateBar(r.rate)} <small>${r.done}/${r.n}</small></td><td>${rateBar(pct(r.signed, r.n))} <small>${r.signed}/${r.n}</small></td><td>${r.late ? `<b class="ep-red">${r.late}</b>` : '—'}</td></tr>`), 'classifications') });
  else if (k === 'done') html = kpiPanelHtml({ title: `Avancement par manager (${rows.length})`, sub: `Campagnes en cours · du taux de complétion le plus faible au plus fort${rows.filter(r => !r.done).length ? ` · ${rows.filter(r => !r.done).length} manager(s) n’ont encore soumis aucun entretien` : ''}`,
    body: viewChips + pagedTable(campKpi.state, ['Manager', 'Service', 'Entretiens', 'Complétés (soumis ou signés)', 'Signés', 'En retard'], rows.map(r => `<tr><td>${person(r.id, people[r.id]?.poste || '')}</td><td>${esc(serviceLabel(service(r.id)))}</td><td>${r.n}</td><td>${rateBar(r.rate)} <small>${r.done}/${r.n}</small></td><td>${r.signed}</td><td>${r.late ? `<b class="ep-red">${r.late}</b>` : '—'}</td></tr>`), 'managers') });
  if (k === 'sig') { const coll = rows.filter(e => !e.approuve).length;
    html = kpiPanelHtml({ title: `Soumis, en attente de signature (${rows.length})`, sub: `${coll} attendent l’approbation du collaborateur · ${rows.length - coll} attendent la finalisation du manager · les plus anciens d’abord`,
      body: pagedTable(campKpi.state, ['Collaborateur', 'Évaluateur', 'Campagne', 'Soumis depuis', 'Qui doit agir', ''], rows.map(e => `<tr><td>${person(e.collaborateur_id, serviceLabel(service(e.collaborateur_id)))}</td><td>${esc(name(e.evaluateur_id))}</td><td>${esc(campaignById[e.campagne_id]?.nom || '')}</td><td>${e.date_soumission ? `${daysSince(e.date_soumission)} j` : '—'}</td><td><span class="ep-tag ${e.approuve ? 'info' : 'warn'}">${whoActs(e)}</span></td><td><button type="button" class="text-button" data-late="${esc(e.id)}">Voir le formulaire</button></td></tr>`), 'entretiens') }); }
  if (k === 'late') html = kpiPanelHtml({ title: `Retardataires des campagnes en cours (${allLate().length})`, sub: 'Entretiens dont la date prévue est dépassée et pas encore soumis, regroupés par manager · un clic sur un entretien montre l’état du formulaire', body: '<div id="late-slot"></div>', exportable: false });
  box.innerHTML = html;
  if (k === 'late') $('late-slot').append($('late-card'));
  bindKpis($('panel-campagnes'), campKpi);
  box.querySelectorAll('[data-camp-view]').forEach(b => b.onclick = () => { campKpi.view = b.dataset.campView; campKpi.state.page = 0; renderCampaigns(); });
  box.querySelectorAll('[data-camp-chip]').forEach(b => b.onclick = () => { campKpi.chip = b.dataset.campChip; campKpi.state.page = 0; renderCampaigns(); });
  box.querySelectorAll('[data-campaign]').forEach(b => b.onclick = () => { $('e-campaign').value = b.dataset.campaign; interviewState.chip = ''; interviewState.selected = null; location.hash = 'entretiens'; });
  box.querySelector('[data-camp-consult]')?.addEventListener('click', () => { $('e-campaign').value = ''; interviewState.chip = ({ Brouillon: 'Brouillon', 'En cours': 'En cours', Soumis: 'Soumis', 'Signé': 'Signé' })[campKpi.chip] || ''; location.hash = 'entretiens'; });
  box.querySelectorAll('[data-late]').forEach(b => b.onclick = () => openDetail(b.dataset.late));
}
function exportCampaignKpi(k) {
  const ongoingIds = new Set(D.campagnes.filter(c => c.statut === 'En cours').map(c => c.id)), current = D.entretiens.filter(e => ongoingIds.has(e.campagne_id)), rows = campaignKpiRows(current, k);
  if (k === 'camp') return exportCampaigns();
  if (k === 'done' && campKpi.view === 'classif') return downloadCsv(`avancement-par-classification-${D.today}.csv`, ['Classification', 'Entretiens', 'Complétés', 'Complétés (%)', 'Signés', 'En retard'], rows.map(r => [r.label, r.n, r.done, r.rate, r.signed, r.late]));
  if (k === 'done') return downloadCsv(`avancement-par-manager-${D.today}.csv`, ['Manager', 'Service', 'Entretiens', 'Complétés', 'Complétés (%)', 'Signés', 'En retard'], rows.map(r => [name(r.id), serviceLabel(service(r.id)), r.n, r.done, r.rate, r.signed, r.late]));
  downloadCsv(`entretiens-${k === 'sig' ? 'en-attente-signature' : 'campagnes-en-cours'}-${D.today}.csv`, ['Collaborateur', 'Service', 'Évaluateur', 'Campagne', 'Statut', 'Date prévue', 'Date de soumission', 'Qui doit agir'],
    rows.map(e => [name(e.collaborateur_id), serviceLabel(service(e.collaborateur_id)), name(e.evaluateur_id), campaignById[e.campagne_id]?.nom || '', statutLabel(e.statut), e.date_prevue || '', (e.date_soumission || '').slice(0, 10), e.statut === 'Soumis' ? whoActs(e) : '']));
}
// ---- Cycle de vie : démarrage et clôture (automatiques selon les dates, ou anticipés par les RH avec confirmation).
function confirmCampaign(id, action) {
  const c = campaignById[id], st = campaignStats(c), notDone = st.n['Brouillon'] + st.n['En cours'];
  const stat = (v, l, cls) => `<div class="rh-cc-stat ${cls}"><strong>${v}</strong><small>${l}</small></div>`;
  $('cc-title').textContent = action === 'close' ? `Clôturer « ${c.nom} » ?` : `Démarrer « ${c.nom} » maintenant ?`;
  const early = action === 'close' ? dayDiff(c.date_cloture, D.today) : dayDiff(c.date_debut, D.today);
  $('cc-body').innerHTML = action === 'close'
    ? `<p class="muted small">Clôture prévue le ${fmt(c.date_cloture)}${early > 0 ? ` · vous la clôturez ${early} jour${early > 1 ? 's' : ''} plus tôt` : ''}</p>
      <div class="rh-cc-stats">${stat(st.n['Signé'], 'signés', 'good')}${stat(st.n['Soumis'], 'soumis, non signés', 'warn')}${stat(notDone, 'pas encore soumis', 'bad')}</div>
      <p>À la clôture :</p><ul class="rh-cc-list"><li>la campagne passe en <b>Clôturée</b> et son bilan est figé ;</li><li>les relances s’arrêtent et elle sort des « Entretiens de mon équipe » des managers ;</li>
      <li>les <b>${st.n['Soumis']} entretiens soumis</b> peuvent encore être signés (collaborateur et manager gardent leurs cases) ;</li><li>les <b>${notDone} non soumis</b> sont comptés « Non réalisés » dans le bilan, toujours consultables par les RH.</li></ul>`
    : `<p class="muted small">Démarrage prévu le ${fmt(c.date_debut)}${early > 0 ? ` (dans ${early} j)` : ''}</p><p>La campagne passe <b>En cours</b> dès maintenant et les <b>${new Set(D.entretiens.filter(e => e.campagne_id === id).map(e => e.evaluateur_id)).size} managers</b> concernés sont notifiés (${st.total} entretiens à réaliser).</p>`;
  $('cc-ok').textContent = action === 'close' ? 'Clôturer la campagne' : 'Démarrer la campagne';
  $('cc-error').hidden = true;
  $('cc-ok').onclick = async () => {
    $('cc-ok').disabled = true;
    try {
      const res = await fetch('/api/ep/rh/campagne/statut', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action }) });
      const r = await res.json();
      if (!res.ok) throw new Error(r.error || 'Action impossible.');
      $('campaign-close-dialog').close();
      await loadData();
      fillCampaignOptions(); campaignFilters(); lateFilterOptions();
      $('rh-notice').className = 'alert-banner orange';
      $('rh-notice').textContent = action === 'close' ? `Campagne « ${c.nom} » clôturée.` : `Campagne « ${c.nom} » démarrée : les managers ont été notifiés.`;
      $('rh-notice').hidden = false;
      showTab();
    } catch (error) { $('cc-error').textContent = error.message; $('cc-error').hidden = false; }
    finally { $('cc-ok').disabled = false; }
  };
  $('campaign-close-dialog').showModal();
}
const CAMPAIGN_GROUPS = [['En cours', 'En cours'], ['Brouillon', 'À venir'], ['Clôturée', 'Clôturées']];
const campaignFilter = { status: 'En cours' };
const dayDiff = (a, b) => Math.round((new Date(`${a.slice(0, 10)}T12:00:00`) - new Date(`${b.slice(0, 10)}T12:00:00`)) / 864e5);
function campaignPopulation(c) {
  return c.population_type === 'tous' ? 'Tous les collaborateurs'
    : `${{ service: 'Services', direction: 'Directions', type_contrat: 'Contrats', classification: 'Classifications' }[c.population_type] || ''} : ${(c.population_valeurs || '').split('|').join(', ')}`;
}
function campaignStats(c) {
  const es = D.entretiens.filter(e => e.campagne_id === c.id);
  const n = Object.fromEntries(['Brouillon', 'En cours', 'Soumis', 'Signé'].map(s => [s, es.filter(e => e.statut === s).length]));
  return { n, total: es.length };
}
/** Indicateur d'avancement d'une campagne : pourcentage, petite barre et effectif (mêmes libellés que les indicateurs du haut). */
function progressCell(count, total, cls) {
  const rate = pct(count, total);
  return `<div class="rh-progress-cell"><strong>${rate}\u202F%</strong><span class="rh-mini-bar" aria-hidden="true"><span class="${cls}" style="width:${rate}%"></span></span></div><span class="muted small">${count} / ${total}</span>`;
}
function campaignFilters() {
  const types = [...new Set(D.campagnes.map(c => c.type))].sort((a, b) => a.localeCompare(b, 'fr'));
  const years = [...new Set(D.campagnes.map(c => String(c.annee)))].sort().reverse();
  for (const [id, values, all] of [['c-type', types, 'Tous les types'], ['c-year', years, 'Toutes les années']]) {
    const current = $(id).value;
    $(id).innerHTML = `<option value="">${all}</option>` + values.map(v => `<option>${esc(v)}</option>`).join('');
    $(id).value = values.includes(current) ? current : '';
  }
}
let shownCampaigns = [];
const campaignPages = {}, missingPage = { p: 0 };
/** Export des campagnes affichées (mêmes filtres que la liste). */
function exportCampaigns() {
  const rate = (n, t) => t ? Math.round(100 * n / t) : 0;
  downloadCsv(`campagnes-entretiens-${D.today}.csv`,
    ['Campagne', 'Type', 'Statut', 'Population', 'Début', 'Clôture', 'Entretiens', 'Complétés (soumis ou signés)', '% complétés', 'Signés', '% signés', 'En retard'],
    shownCampaigns.map(c => { const st = campaignStats(c), done = st.n['Soumis'] + st.n['Signé'];
      return [c.nom, c.type, c.statut, campaignPopulation(c), c.date_debut, c.date_cloture, st.total, done, rate(done, st.total), st.n['Signé'], rate(st.n['Signé'], st.total), D.entretiens.filter(e => e.campagne_id === c.id && isLate(e)).length]; }));
}
function renderCampaignList() {
  const q = $('c-search').value.trim().toLocaleLowerCase('fr'), type = $('c-type').value, year = $('c-year').value;
  const matching = D.campagnes.filter(c => (!q || c.nom.toLocaleLowerCase('fr').includes(q)) && (!type || c.type === type) && (!year || String(c.annee) === year));
  shownCampaigns = matching.filter(c => !campaignFilter.status || c.statut === campaignFilter.status);
  const count = s => matching.filter(c => c.statut === s).length;
  $('c-status').innerHTML = [...CAMPAIGN_GROUPS, ['', 'Toutes']].map(([s, label]) =>
    `<button type="button" data-status="${s}" aria-pressed="${campaignFilter.status === s}">${label} · ${s ? count(s) : matching.length}</button>`).join('');
  $('c-status').querySelectorAll('button').forEach(b => b.onclick = () => { campaignFilter.status = b.dataset.status; renderCampaignList(); });
  const groups = CAMPAIGN_GROUPS.filter(([s]) => !campaignFilter.status || campaignFilter.status === s).map(([s, label]) => {
    const list = matching.filter(c => c.statut === s);
    if (!list.length) return campaignFilter.status === s ? `<section class="card rh-group"><div class="rh-group-head"><h2>${label} <span>· aucune campagne</span></h2></div><p class="muted small" style="padding:16px 20px;margin:0">Aucune campagne ne correspond aux filtres.</p></section>` : '';
    if (s === 'Clôturée') {
      list.sort((a, b) => b.date_cloture.localeCompare(a.date_cloture));
      const slice = pageOf(list, campaignPages[s]); campaignPages[s] = slice.page;
      const rows = slice.items.map(c => {
        const st = campaignStats(c);
        return `<tr><td><strong>${esc(c.nom)}</strong> <span class="muted small">· ${esc(c.type)}</span></td><td>${fmt(c.date_debut)} → ${fmt(c.date_cloture)}</td><td>${st.total}</td>
          <td>${progressCell(st.n['Soumis'] + st.n['Signé'], st.total, 'rh-seg-submitted')}${st.n['Brouillon'] + st.n['En cours'] ? `<small class="rh-not-done">${st.n['Brouillon'] + st.n['En cours']} non réalisé${st.n['Brouillon'] + st.n['En cours'] > 1 ? 's' : ''}</small>` : ''}</td><td>${progressCell(st.n['Signé'], st.total, 'rh-seg-signed')}</td>
          <td><button type="button" class="text-button" data-campaign="${esc(c.id)}">Voir les entretiens</button></td></tr>`;
      }).join('');
      const open = campaignFilter.status === s || q ? ' open' : '';
      return `<details class="card rh-group"${open}><summary class="rh-group-head"><h2>Clôturées <span>· ${list.length} campagne${list.length > 1 ? 's' : ''} · historique</span></h2><span class="rh-toggle"></span></summary>
        <div class="table-scroll"><table class="rh-table"><thead><tr><th>Campagne</th><th>Période</th><th>Entretiens</th><th>Entretiens complétés</th><th>Entretiens signés</th><th><span class="alert-sr-only">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div>${pagerHtml('camp-' + s, slice, 'campagnes')}</details>`;
    }
    list.sort((a, b) => (s === 'En cours' ? a.date_cloture.localeCompare(b.date_cloture) : a.date_debut.localeCompare(b.date_debut)));
    const totalEs = list.reduce((sum, c) => sum + campaignStats(c).total, 0);
    const slice = pageOf(list, campaignPages[s]); campaignPages[s] = slice.page;
    const rows = slice.items.map(c => {
      const st = campaignStats(c);
      const left = dayDiff(c.date_cloture, D.today), span = Math.max(1, dayDiff(c.date_cloture, c.date_debut));
      const elapsed = Math.min(100, Math.max(0, Math.round(100 * dayDiff(D.today, c.date_debut) / span)));
      const days = s === 'En cours'
        ? `<span class="rh-days ${left < 0 ? 'over' : left <= 30 ? 'soon' : ''}" title="${left < 0 ? 'Date de clôture dépassée' : `Clôture dans ${left} jours${left <= 30 ? ' (moins d’un mois)' : ''}`}">${left < 0 ? `dépassée de ${-left} j` : `J-${left}`}</span><div class="rh-time" aria-hidden="true"><span style="width:${elapsed}%"></span></div><span class="muted small">${elapsed}\u202F% du temps écoulé</span>`
        : `<span class="rh-days" title="La campagne démarre automatiquement à cette date ; les managers sont alors notifiés.">démarre auto. dans ${Math.max(0, dayDiff(c.date_debut, D.today))} j</span>`;
      return `<tr><td><strong>${esc(c.nom)}</strong><br><span class="muted small">${esc(c.type)} · ${s === 'En cours' ? 'lancée' : 'lancement'} le ${fmt(c.date_debut)}</span></td>
        <td class="rh-wrap">${esc(campaignPopulation(c))}</td><td>${fmt(c.date_cloture)}${days}</td>
        <td>${progressCell(st.n['Soumis'] + st.n['Signé'], st.total, 'rh-seg-submitted')}</td><td>${progressCell(st.n['Signé'], st.total, 'rh-seg-signed')}</td>
        <td class="rh-campaign-actions"><button type="button" class="secondary rh-inline-button" data-campaign="${esc(c.id)}">Voir les entretiens</button>${s === 'En cours' ? `<button type="button" class="text-button" data-close-campaign="${esc(c.id)}" title="Clôture automatique le ${fmt(c.date_cloture)} ; vous pouvez la clôturer plus tôt.">Clôturer</button>` : `<button type="button" class="text-button" data-start-campaign="${esc(c.id)}">Démarrer maintenant</button>`}</td></tr>`;
    }).join('');
    return `<section class="card rh-group"><div class="rh-group-head"><h2>${label} <span>· ${list.length} campagne${list.length > 1 ? 's' : ''} · ${totalEs} entretiens</span></h2><span class="muted small">${s === 'En cours' ? 'Triées par échéance la plus proche' : 'Triées par date de lancement'}</span></div>
      <div class="table-scroll"><table class="rh-table"><thead><tr><th>Campagne</th><th>Population</th><th>Échéance</th><th>Entretiens complétés</th><th>Entretiens signés</th><th><span class="alert-sr-only">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div>${pagerHtml('camp-' + s, slice, 'campagnes')}</section>`;
  }).join('');
  $('campaign-list').innerHTML = groups || '<p class="muted">Aucune campagne ne correspond aux filtres.</p>';
  document.querySelectorAll('#campaign-list [data-close-campaign]').forEach(b => b.onclick = () => confirmCampaign(b.dataset.closeCampaign, 'close'));
  document.querySelectorAll('#campaign-list [data-start-campaign]').forEach(b => b.onclick = () => confirmCampaign(b.dataset.startCampaign, 'start'));
  for (const [s] of CAMPAIGN_GROUPS) bindPager($('campaign-list'), 'camp-' + s, d => { campaignPages[s] = (campaignPages[s] || 0) + d; renderCampaignList(); });
  document.querySelectorAll('#campaign-list [data-campaign]').forEach(b => b.onclick = () => { $('e-campaign').value = b.dataset.campaign; interviewState.chip = ''; interviewState.selected = null; location.hash = 'entretiens'; });
}
const lateDays = e => Math.round((new Date(D.today) - new Date(e.date_prevue)) / 864e5);
const LATE_FILTERS = ['l-search', 'l-manager', 'l-campaign', 'l-service', 'l-status', 'l-motif', 'l-delay'];
function allLate() {
  return D.entretiens.filter(isLate).sort((a, b) => name(a.evaluateur_id).localeCompare(name(b.evaluateur_id), 'fr') || lateDays(b) - lateDays(a));
}
/** Remplit les listes des filtres retardataires à partir des retards existants (conserve la sélection). */
function lateFilterOptions() {
  const late = allLate();
  const fill = (id, all, pairs) => {
    const current = $(id).value;
    $(id).innerHTML = `<option value="">${all}</option>` + pairs.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
    $(id).value = pairs.some(([v]) => v === current) ? current : '';
  };
  const uniq = (list, key, label) => [...new Map(list.map(e => [key(e), label(e)])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  fill('l-manager', 'Tous les managers', uniq(late, e => e.evaluateur_id, e => name(e.evaluateur_id)));
  fill('l-campaign', 'Toutes les campagnes', uniq(late, e => e.campagne_id, e => campaignById[e.campagne_id].nom));
  fill('l-service', 'Tous les services', uniq(late, e => service(e.collaborateur_id), e => serviceLabel(service(e.collaborateur_id))));
  fill('l-motif', 'Tous les motifs', uniq(late, e => e.retard?.motif || '', e => e.retard?.motif || '—'));
}
function lateList() {
  const q = $('l-search').value.trim().toLocaleLowerCase('fr'), mgr = $('l-manager').value, camp = $('l-campaign').value, sv = $('l-service').value,
    st = $('l-status').value, motif = $('l-motif').value, delay = Number($('l-delay').value) || 0;
  return allLate().filter(e => (!q || `${name(e.evaluateur_id)} ${name(e.collaborateur_id)}`.toLocaleLowerCase('fr').includes(q))
    && (!mgr || e.evaluateur_id === mgr) && (!camp || e.campagne_id === camp) && (!sv || service(e.collaborateur_id) === sv)
    && (!st || e.statut === st) && (!motif || (e.retard?.motif || '') === motif) && lateDays(e) > delay);
}
function renderLate() {
  const late = lateList();
  const total = D.entretiens.filter(isLate).length, filtered = LATE_FILTERS.some(id => $(id).value);
  const managers = new Set(late.map(e => e.evaluateur_id)).size, plural = n => n > 1 ? 's' : '';
  $('late-count').textContent = `${late.length}${filtered ? ` sur ${total}` : ''} entretien${plural(late.length)} · ${managers} manager${plural(managers)} à relancer`;
  $('l-reset').hidden = !filtered;
  $('late-csv').disabled = !late.length;
  const groups = new Map();
  for (const e of late) (groups.get(e.evaluateur_id) || groups.set(e.evaluateur_id, []).get(e.evaluateur_id)).push(e);
  const ordered = [...groups.values()].sort((x, y) => y.length - x.length || Math.max(...y.map(lateDays)) - Math.max(...x.map(lateDays)) || name(x[0].evaluateur_id).localeCompare(name(y[0].evaluateur_id), 'fr'));
  // 15 entretiens par page ; l'en-tête du manager est répété (« suite ») quand son groupe continue sur la page suivante.
  const flat = ordered.flatMap(items => items.map((e, i) => ({ e, items, first: i === 0 })));
  const [from, to] = pager('l', flat.length, renderLate);
  const shown = flat.slice(from, to);
  $('l-summary').textContent = flat.length ? `Entretiens ${from + 1}–${Math.min(to, flat.length)} sur ${flat.length} · ${ordered.length} manager${ordered.length > 1 ? 's' : ''}` : '';
  $('late-rows').innerHTML = shown.map((row, idx) => {
    const { e, items } = row;
    let head = '';
    if (row.first || idx === 0) {
      const m = items[0].evaluateur_id, max = Math.max(...items.map(lateDays));
      head = `<tr class="rh-late-group"><td colspan="6"><span class="rh-late-group-head"><strong>${esc(name(m))}</strong><span class="muted small">${esc(people[m]?.poste || '')}${row.first ? '' : ' · suite'}</span>`
        + `<span class="rh-status rh-s-late">${items.length} en retard</span><span class="muted small">max. ${max} j</span>${relanceControl(m)}</span></td></tr>`;
    }
    {
      const r = e.retard || { motif: '—', manquants: [] }, d = lateDays(e);
      const detail = r.manquants.length ? `Reste à faire : ${r.manquants.join(' · ')}` : '';
      return head + `<tr class="rh-late-row" data-late="${esc(e.id)}" tabindex="0" title="Voir l’état du formulaire"><td>${esc(name(e.collaborateur_id))} <span class="muted small">· ${esc(serviceLabel(service(e.collaborateur_id)))}</span></td>
        <td class="muted">${esc(campaignById[e.campagne_id].nom)}</td><td class="muted">${fmt(e.date_prevue)}</td>
        <td><span class="rh-delay ${d > 30 ? 'high' : d > 7 ? 'mid' : 'low'}">${d} j</span></td><td>${statusBadge(e.statut)}</td>
        <td><span class="rh-motif" title="${esc(`${r.motif}${detail ? ` — ${detail}` : ''}`)}"><span class="rh-motif-chip">${esc(shortMotif(r.motif))}</span>${detail ? `<span class="muted small rh-motif-detail">${esc(r.manquants.join(' · '))}</span>` : ''}</span></td></tr>`;
    }
  }).join('') || '<tr><td colspan="6" class="muted">Aucun retard.</td></tr>';
  document.querySelectorAll('#late-rows [data-relance-manager]').forEach(b => b.onclick = () => relanceManager(b));
  document.querySelectorAll('#late-rows tr[data-late]').forEach(tr => {
    tr.onclick = () => openDetail(tr.dataset.late);
    tr.onkeydown = ev => { if (ev.key === 'Enter') openDetail(tr.dataset.late); };
  });
}
// Relance d'un manager pour ses entretiens en retard : il reçoit une notification ; la tâche RH « Relancer »
// de la cloche est mise en pause 7 jours. Une relance par jour au plus.
const relanceDate = m => [(D.relancesManagers || {})[m] || '', simulatedRelance(`mgr:${m}`)].sort().at(-1);
function relanceControl(m) {
  const last = relanceDate(m), todayDone = last.slice(0, 10) === D.today;
  return `<span class="muted small">${last ? `relancé le ${fmt(last)}` : 'jamais relancé'}</span>`
    + `<button type="button" class="secondary rh-inline-button" data-relance-manager="${esc(m)}" ${todayDone ? 'disabled title="Déjà relancé aujourd’hui"' : ''}>Relancer</button>`;
}
async function relanceManager(button) {
  const m = button.dataset.relanceManager;
  button.disabled = true;
  try {
    const res = await fetch('/api/ep/rh/relance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ manager_id: m }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'Relance impossible pour le moment.');
    (D.relancesManagers ||= {})[m] = body.relance || new Date().toISOString();
    if (body.simulated) rememberSimulatedRelance(`mgr:${m}`, body.relance);
    renderLate();
    $('late-count').textContent += body.simulated ? ` · ${name(m)} : relance simulée (démonstration, rien n’est envoyé)` : ` · ${name(m)} relancé`;
  } catch (error) { button.disabled = false; $('rh-error').textContent = error.message; $('rh-error').hidden = false; }
}
function shortMotif(motif) {
  if (/réaffecter/.test(motif)) return 'À réaffecter';
  if (/non démarré/.test(motif)) return 'Non démarré';
  if (/pas encore tenu/.test(motif)) return 'Pas encore tenu';
  if (/incomplet/.test(motif)) return 'Incomplet';
  if (/attente de soumission/.test(motif)) return 'À soumettre';
  return motif || '—';
}
function downloadLateCsv() {
  const cell = v => { const t = String(v ?? ''); return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const head = ['Manager', 'Poste du manager', 'Collaborateur', 'Service', 'Campagne', 'Type', 'Date prévue', 'Jours de retard', 'Statut', 'Motif du retard', 'Reste à faire'];
  const lines = lateList().map(e => [name(e.evaluateur_id), people[e.evaluateur_id]?.poste || '', name(e.collaborateur_id), serviceLabel(service(e.collaborateur_id)),
    campaignById[e.campagne_id].nom, e.type, e.date_prevue, lateDays(e), statutLabel(e.statut), e.retard?.motif || '', (e.retard?.manquants || []).join(' | ')]);
  const csv = '\ufeff' + [head, ...lines].map(l => l.map(cell).join(';')).join('\r\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `retardataires-entretiens-${D.today}.csv` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------------------------------------------------------- Entretiens
// Valeur du filtre « Toutes les campagnes en cours », présélectionnée à l'ouverture de la page.
const OPEN_CAMPAIGNS = 'en-cours';
let campaignFilterReady = false;
function fillCampaignOptions() {
  const sel = $('e-campaign'), current = campaignFilterReady ? sel.value : OPEN_CAMPAIGNS;
  campaignFilterReady = true;
  sel.innerHTML = `<option value="${OPEN_CAMPAIGNS}">Toutes les campagnes en cours</option><option value="">Toutes les campagnes</option>` + [...D.campagnes].sort((a, b) => b.date_debut.localeCompare(a.date_debut)).map(c => `<option value="${esc(c.id)}">${esc(c.nom)}</option>`).join('');
  sel.value = current;
}
// Consulter les entretiens : recherche transversale (toutes campagnes), filtres de statut avec compteurs,
// colonne « Depuis » et fiche à droite. Le pilotage (avancement, relances) reste dans l'onglet Campagnes.
const interviewState = { chip: '', selected: null };
const CHIPS = [['', 'Tous'], ['Brouillon', 'À préparer'], ['En cours', 'En rédaction'], ['Soumis', 'En attente de signature'], ['Signé', 'Signés'], ['retard', 'En retard']];
const daysSince = d => Math.round((new Date(`${D.today}T12:00:00`) - new Date(`${String(d).slice(0, 10)}T12:00:00`)) / 864e5);
function sinceOf(e) {
  if (e.statut === 'Signé') return { text: e.date_signature ? `signé le ${fmt(e.date_signature)}` : 'signé', tone: '' };
  if (e.statut === 'Soumis') { const n = e.date_soumission ? daysSince(e.date_soumission) : null; return { text: n === null ? 'soumis' : `soumis depuis ${n} j`, tone: n > 30 ? 'warn' : '' }; }
  if (!e.date_prevue) return { text: 'date à planifier', tone: '' };
  const n = daysSince(e.date_prevue);
  return isLate(e) ? { text: `prévu le ${fmt(e.date_prevue)} · en retard de ${n} j`, tone: 'late' } : { text: n > 0 ? `prévu le ${fmt(e.date_prevue)}` : `prévu le ${fmt(e.date_prevue)} · dans ${-n} j`, tone: '' };
}
function interviewFilters() {
  fillCampaignOptions();
  fillServices($('e-service'));
  const evaluators = [...new Set(D.entretiens.map(e => e.evaluateur_id))].filter(id => people[id]).sort((a, b) => name(a).localeCompare(name(b), 'fr'));
  $('e-manager').innerHTML = '<option value="">Tous les évaluateurs</option>' + evaluators.map(id => `<option value="${esc(id)}">${esc(name(id))}</option>`).join('');
  $('e-classif').innerHTML = '<option value="">Toutes les classifications</option>' + CLASSIFICATIONS.map(c => `<option>${esc(c)}</option>`).join('');
  for (const id of ['e-search', 'e-campaign', 'e-service', 'e-manager', 'e-classif']) $(id).addEventListener('input', () => { pages.e = 0; renderInterviews(); });
}
let shownInterviews = [];
/** Export de tous les entretiens filtrés (toutes les pages). */
function exportInterviews() {
  const yn = v => v ? 'oui' : 'non';
  downloadCsv(`entretiens-${D.today}.csv`,
    ['Collaborateur', 'Poste', 'Service', 'Évaluateur', 'Campagne', 'Type', 'Année', 'Statut', 'En retard', 'Date prévue', 'Date de soumission', 'Date de signature', 'Depuis', 'Approuvé par le collaborateur', 'Finalisé par le manager', 'Évaluation globale'],
    shownInterviews.map(e => [name(e.collaborateur_id), people[e.collaborateur_id]?.poste || '', serviceLabel(service(e.collaborateur_id)), name(e.evaluateur_id), campaignById[e.campagne_id]?.nom || '', e.type, e.annee, statutLabel(e.statut), yn(isLate(e)),
      e.date_prevue || '', (e.date_soumission || '').slice(0, 10), (e.date_signature || '').slice(0, 10), sinceOf(e).text, yn(e.approuve), yn(e.finalise), e.evaluation_globale || '']));
}
const openCampaign = id => D.campagnes.find(x => x.id === id)?.statut === 'En cours';
function renderInterviews() {
  const q = $('e-search').value.trim().toLocaleLowerCase('fr'), c = $('e-campaign').value, sv = $('e-service').value, mg = $('e-manager').value, cl = $('e-classif').value;
  const base = D.entretiens.filter(e => (!c || (c === OPEN_CAMPAIGNS ? openCampaign(e.campagne_id) : e.campagne_id === c)) && (!sv || service(e.collaborateur_id) === sv) && (!mg || e.evaluateur_id === mg) && (!cl || classOf(e.collaborateur_id) === cl)
    && (!q || `${name(e.collaborateur_id)} ${name(e.evaluateur_id)}`.toLocaleLowerCase('fr').includes(q)));
  const count = k => !k ? base.length : k === 'retard' ? base.filter(isLate).length : base.filter(e => e.statut === k).length;
  const chip = interviewState.chip;
  $('e-chips').innerHTML = '<span class="muted small">Filtrer :</span>' + CHIPS.map(([k, label]) => `<button type="button" data-echip="${k}" aria-pressed="${chip === k}" class="${k === 'retard' ? 'late' : ''}">${label} <strong>${count(k).toLocaleString('fr-FR')}</strong></button>`).join('');
  document.querySelectorAll('[data-echip]').forEach(b => b.onclick = () => { interviewState.chip = b.dataset.echip; pages.e = 0; renderInterviews(); });
  const waitingOld = base.filter(e => e.statut === 'Soumis' && e.date_soumission && daysSince(e.date_soumission) > 30).length;
  $('e-alert').hidden = !waitingOld;
  $('e-alert').innerHTML = waitingOld ? `<strong>${waitingOld} entretien${waitingOld > 1 ? 's attendent' : ' attend'} une signature depuis plus de 30 jours.</strong> <button type="button" class="text-button" id="e-alert-show">Les afficher</button>` : '';
  if ($('e-alert-show')) $('e-alert-show').onclick = () => { interviewState.chip = 'Soumis'; pages.e = 0; renderInterviews(); };
  const rows = base.filter(e => !chip || (chip === 'retard' ? isLate(e) : e.statut === chip))
    .sort(chip === 'Soumis' ? (a, b) => (a.date_soumission || '').localeCompare(b.date_soumission || '') : (a, b) => b.annee - a.annee || (a.date_prevue || '').localeCompare(b.date_prevue || ''));
  shownInterviews = rows;
  const [from, to] = pager('e', rows.length, renderInterviews);
  $('e-summary').textContent = rows.length ? `${from + 1}–${Math.min(to, rows.length)} sur ${rows.length.toLocaleString('fr-FR')} entretiens${c ? '' : ' · toutes campagnes'}` : 'Aucun entretien ne correspond aux filtres.';
  $('e-rows').innerHTML = rows.slice(from, to).map(e => { const s = sinceOf(e);
    return `<tr data-eid="${esc(e.id)}" tabindex="0" class="${interviewState.selected === e.id ? 'selected' : ''}">
      <td>${person(e.collaborateur_id, `${people[e.collaborateur_id]?.poste || ''} · ${serviceLabel(service(e.collaborateur_id))}`)}</td><td>${esc(name(e.evaluateur_id))}</td>
      <td>${esc(campaignById[e.campagne_id]?.nom || `${e.type} ${e.annee}`)}</td><td>${statusBadge(e.statut)}</td>
      <td class="ce-since ${s.tone}">${esc(s.text)}</td><td>${esc(e.evaluation_globale || '—')}</td></tr>`; }).join('');
  document.querySelectorAll('#e-rows tr[data-eid]').forEach(tr => {
    tr.onclick = () => { interviewState.selected = tr.dataset.eid; renderInterviews(); };
    tr.onkeydown = ev => { if (ev.key === 'Enter') tr.onclick(); };
  });
  renderInterviewFiche();
}
function renderInterviewFiche() {
  const e = D.entretiens.find(x => x.id === interviewState.selected);
  if (!e) { $('e-fiche').innerHTML = '<p class="muted small ce-empty">Cliquez sur un entretien pour afficher sa fiche : statut, signatures et accès au contenu complet.</p>'; return; }
  const dates = [e.date_prevue && `Prévu le ${fmt(e.date_prevue)}`, e.date_soumission && `soumis le ${fmt(e.date_soumission)}`, e.date_signature && `signé le ${fmt(e.date_signature)}`].filter(Boolean).join(' · ');
  const blocked = e.statut !== 'Soumis' ? '' : e.approuve ? 'Le collaborateur a approuvé : il manque la validation finale du manager.' : 'Le collaborateur n’a pas encore approuvé son entretien.';
  $('e-fiche').innerHTML = `<div class="ce-fiche-head"><span><small class="muted">${esc(campaignById[e.campagne_id]?.nom || '')}</small><strong>${esc(name(e.collaborateur_id))}</strong><small class="muted">${esc(people[e.collaborateur_id]?.poste || '')} · évalué(e) par ${esc(name(e.evaluateur_id))}</small></span><button type="button" class="icon-button" id="e-fiche-close" aria-label="Fermer la fiche">✕</button></div>
    <p class="ce-fiche-status">${statusBadge(e.statut)} <span class="muted small">${esc(dates)}</span></p>
    <div class="ce-signs"><span class="${e.approuve ? 'ok' : ''}">Approuvé par le collaborateur<strong>${e.approuve ? 'Oui' : 'Non'}</strong></span><span class="${e.finalise ? 'ok' : ''}">Finalisé par le manager<strong>${e.finalise ? 'Oui' : 'Non'}</strong></span></div>
    ${blocked ? `<p class="ce-blocked">Bloqué à la signature : ${esc(blocked)}</p>` : ''}
    <p class="small">Évaluation globale : <strong>${esc(e.evaluation_globale || '—')}</strong></p>
    <div class="ce-fiche-actions"><button type="button" class="primary" id="e-fiche-open">Lire l’entretien complet</button>${e.statut === 'Signé' ? `<a class="secondary" href="/api/ep/pdf?id=${encodeURIComponent(e.id)}">Télécharger le PDF</a>` : ''}</div>`;
  $('e-fiche-close').onclick = () => { interviewState.selected = null; renderInterviews(); };
  $('e-fiche-open').onclick = () => openDetail(e.id);
}
/** État du formulaire (entretien pas encore soumis) : mêmes règles que la soumission manager (submissionProblems). */
function formState(e, d) {
  if (!['Brouillon', 'En cours'].includes(e.statut)) return '';
  const objs = d.objectifs, poids = objs.reduce((s, o) => s + Number(o.poids || 0), 0), notees = d.competences.filter(c => c.note).length;
  const sections = [
    [`1. ${bilanTitle(e.type)}`, e.bilan_manager ? 'ok' : 'todo', e.bilan_manager ? 'Bilan du manager rédigé' : 'Bilan du manager à rédiger'],
    ['2. Évaluation des compétences', d.competences.length && notees === d.competences.length ? 'ok' : 'todo', `${notees} / ${d.competences.length} compétences notées`],
    ['3. Objectifs N+1', e.type !== 'Annuel' ? 'na' : objs.length >= 3 && objs.length <= 5 && poids === 100 && objs.every(o => o.libelle && o.indicateur && o.echeance) ? 'ok' : 'todo',
      e.type !== 'Annuel' ? 'Non concerné pour ce type d’entretien' : `${objs.length} objectif${objs.length > 1 ? 's' : ''} (3 à 5 attendus) · poids ${poids}\u202F% / 100 %`],
    ['4. Souhaits d’évolution', e.souhaits_evolution ? 'ok' : 'info', e.souhaits_evolution ? 'Renseignés par le collaborateur' : 'Facultatif, saisi par le collaborateur'],
    ['5. Évaluation globale', e.type === 'Professionnel' ? 'na' : e.evaluation_globale ? 'ok' : 'todo', e.type === 'Professionnel' ? 'Non concerné pour ce type d’entretien' : e.evaluation_globale ? `Choisie : ${e.evaluation_globale}` : 'À choisir par le manager']
  ];
  const done = sections.filter((s, i) => i !== 3 && s[1] === 'ok').length, total = sections.filter((s, i) => i !== 3 && s[1] !== 'na').length;
  const icon = { ok: '✓', todo: '!', na: '–', info: '·' };
  const lead = e.statut === 'Brouillon' ? 'Formulaire pas encore ouvert par le manager.' : e.date_entretien ? `Entretien tenu le ${fmt(e.date_entretien)}.` : 'Entretien pas encore tenu (aucune date d’entretien saisie).';
  return `<section class="rh-form-state"><h3>État du formulaire <span class="muted small">· ${done} / ${total} sections obligatoires complètes</span></h3>
    <p class="muted small">${esc(lead)} ${done === total ? 'Tout est rempli : il ne reste qu’à soumettre.' : 'Le manager ne peut soumettre que lorsque les sections marquées « ! » sont complètes.'}</p>
    <ul>${sections.map(([t, s, note]) => `<li class="${s}"><span aria-hidden="true">${icon[s]}</span><strong>${esc(t)}</strong><small>${esc(note)}</small></li>`).join('')}</ul></section>`;
}
async function openDetail(id) {
  const dialog = $('detail-dialog');
  $('d-body').innerHTML = '<p class="muted">Chargement…</p>';
  dialog.showModal();
  const res = await fetch(`/api/rh/entretiens/detail?id=${encodeURIComponent(id)}`);
  const d = await res.json();
  if (!res.ok) { $('d-body').innerHTML = `<p class="alert-banner red">${esc(d.error)}</p>`; return; }
  const e = d.entretien, objs = d.objectifs;
  $('d-title').textContent = `${name(e.collaborateur_id)} — ${d.campagne?.nom || e.type + ' ' + e.annee}`;
  $('d-sub').textContent = `${people[e.collaborateur_id]?.poste || 'Collaborateur'} · ${serviceLabel(service(e.collaborateur_id))} — évalué(e) par ${name(e.evaluateur_id)}`;
  const text = (label, value) => `<div class="rh-field"><span class="muted small">${label}</span><p>${esc(value || '—')}</p></div>`;
  const historyByObj = id => d.suivis.filter(s => s.objectif_id === id).map(s => `${fmt(s.date_maj)} : ${esc(s.ancien_statut)} → ${esc(s.nouveau_statut)} (${esc(s.auteur_role === 'COLLABORATEUR' ? 'collaborateur' : 'manager')})`).join('<br>');
  $('d-body').innerHTML = `
    <div class="rh-detail-status">${statusBadge(e.statut)} <span class="muted small">Date prévue ${fmt(e.date_prevue)}${e.date_soumission ? ` · soumis le ${fmt(e.date_soumission)}` : ''}${e.date_signature ? ` · signé le ${fmt(e.date_signature)}` : ''}</span></div>
    ${formState(e, d)}
    <section><h3>1. ${bilanTitle(e.type)}</h3>${text('Manager', e.bilan_manager)}${text('Collaborateur', e.bilan_collaborateur)}</section>
    <section><h3>2. Évaluation des compétences</h3><table><thead><tr><th>Compétence</th><th>Note /5</th><th>Commentaire manager</th></tr></thead><tbody>${d.competences.map(c => `<tr><td>${esc(c.competence)}</td><td>${esc(c.note || '—')}</td><td class="rh-wrap">${esc(c.commentaire_manager || '')}</td></tr>`).join('')}</tbody></table></section>
    <section><h3>3. Objectifs N+1</h3>${objs.length ? `<table><thead><tr><th>Objectif</th><th>Indicateur</th><th>Poids</th><th>Échéance</th><th>Suivi</th></tr></thead><tbody>${objs.map(o => `<tr><td class="rh-wrap">${esc(o.libelle)}</td><td class="rh-wrap">${esc(o.indicateur)}</td><td>${esc(o.poids)}\u202F%</td><td>${fmt(o.echeance)}</td><td>${badge(o.statut_suivi)}<br><span class="muted small">${historyByObj(o.id)}</span></td></tr>`).join('')}</tbody></table><p class="muted small">Total des poids : ${objs.reduce((s, o) => s + Number(o.poids), 0)}\u202F%</p>` : '<p class="muted small">Pas d’objectifs pour ce type d’entretien ou ce statut.</p>'}</section>
    <section><h3>4. Souhaits d’évolution</h3>${text('Collaborateur', e.souhaits_evolution)}</section>
    <section><h3>5. Évaluation globale</h3><p><strong>${esc(e.evaluation_globale || '—')}</strong>${d.potentiel ? ` · Potentiel RH : ${d.potentiel}/3` : ''}</p>${text('Commentaire du collaborateur', e.commentaire_collaborateur)}</section>
    ${d.pdf ? `<p><a class="secondary rh-inline-button" href="/api/ep/pdf?id=${encodeURIComponent(e.id)}">Télécharger le compte rendu PDF signé</a></p>` : ''}
    <section class="rh-signatures"><span>${e.approuve_par_collaborateur ? '☑' : '☐'} Vu et approuvé par le collaborateur</span><span>${e.finalise_par_manager ? '☑' : '☐'} Finalisé par le manager</span></section>`;
}

// ---------------------------------------------------------------- Objectifs
// Même vue que le manager (objectifs-groupes.js), à l'échelle de l'entreprise et en lecture seule.
const openObjectives = new Set();
let objTools;
function objectiveFilters() {
  const years = [...new Set(D.entretiens.filter(e => e.type === 'Annuel').map(e => e.annee + 1))].sort((a, b) => b - a);
  $('o-year').innerHTML = years.map(y => `<option value="${y}">Objectifs ${y}</option>`).join('');
  $('o-year').value = String(Number(D.today.slice(0, 4)));
  fillServices($('o-service'));
  const managers = [...new Set(Object.values(people).filter(p => !p.sorti).map(p => p.manager).filter(id => id && people[id]))].sort((a, b) => name(a).localeCompare(name(b), 'fr'));
  $('o-manager').innerHTML = '<option value="">Tous les managers</option>' + managers.map(id => `<option value="${esc(id)}">${esc(name(id))}</option>`).join('');
  $('o-classif').innerHTML = '<option value="">Toutes les classifications</option>' + CLASSIFICATIONS.map(c => `<option>${esc(c)}</option>`).join('');
  for (const id of ['o-search', 'o-year', 'o-service', 'o-manager', 'o-classif', 'o-alert']) $(id).addEventListener('input', () => { pages.o = 0; renderObjectives(); });
  $('o-export').onclick = exportObjectives;
}
/** Collaborateurs actifs et leurs objectifs de l'année (entretien annuel N-1 signé + objectifs ajoutés en cours d'année). */
function objectiveMembers(year) {
  const sources = new Map(D.entretiens.filter(e => e.type === 'Annuel' && e.annee + 1 === year && e.statut === 'Signé').map(e => [e.collaborateur_id, e]));
  const histo = new Map();
  for (const h of D.suivis || []) (histo.get(h.objectif_id) || histo.set(h.objectif_id, []).get(h.objectif_id)).push(h);
  return Object.entries(people).filter(([, p]) => !p.sorti).map(([id, p]) => {
    const source = sources.get(id);
    const objectifs = D.objectifs.filter(o => (source && o.entretien_id === source.id) || (!o.entretien_id && o.collaborateur_id === id && Number(o.annee) === year))
      .map(o => ({ ...o, collaborateur_id: id, historique: (histo.get(o.id) || []).sort((x, y) => x.date_maj.localeCompare(y.date_maj)) }));
    const annuels = (interviewsByPerson[id] || []).filter(e => e.type === 'Annuel');
    const raison = objectifs.length ? '' : !annuels.length ? 'Aucun entretien annuel' : annuels.some(e => e.annee === year - 1) ? `Entretien annuel ${year - 1} pas encore signé` : `Pas d’entretien annuel ${year - 1}`;
    return { collaborateur_id: id, collaborateur: p, entretien_id: source?.id || null, raison, objectifs };
  });
}
function filteredObjectiveMembers() {
  const year = Number($('o-year').value), q = $('o-search').value.trim().toLocaleLowerCase('fr'), sv = $('o-service').value, mgr = $('o-manager').value, cl = $('o-classif').value;
  return objectiveMembers(year).filter(m => (!sv || m.collaborateur.service === sv) && (!mgr || m.collaborateur.manager === mgr) && (!cl || classOf(m.collaborateur_id) === cl)
    && (!q || `${name(m.collaborateur_id)} ${name(m.collaborateur.manager)} ${m.objectifs.map(o => o.libelle).join(' ')}`.toLocaleLowerCase('fr').includes(q)));
}
// ---- Panneaux des cadres du haut (Objectifs) : même principe que Compétences clés.
let objStatus = '';
const objKpi = { open: null, state: { page: 0 }, get: () => objKpi.open, set: k => { objKpi.open = k; renderObjectives(); }, onExport: k => exportObjectiveKpi(k) };
function objectiveKpiRows(scope, k) {
  const withObj = scope.filter(m => m.objectifs.length), mgr = m => m.collaborateur.manager ? name(m.collaborateur.manager) : '—';
  if (k === 'rate') {
    const by = new Map();
    for (const m of withObj) { const sv = serviceLabel(m.collaborateur.service), st = objTools.stats(m.objectifs), g = by.get(sv) || { sv, rates: [], ko: 0, stale: 0 }; g.rates.push(st.rate); g.ko += st.ko; g.stale += st.stale; by.set(sv, g); }
    return [...by.values()].map(g => ({ ...g, n: g.rates.length, rate: Math.round(g.rates.reduce((x, y) => x + y, 0) / g.rates.length) })).sort((a, b) => a.rate - b.rate || b.n - a.n);
  }
  if (k === 'statuts') {
    const by = new Map();
    for (const m of withObj) { const sv = serviceLabel(m.collaborateur.service), c = statusCounts(m.objectifs), g = by.get(sv) || { sv, n: 0, c: Object.fromEntries(STATUTS.map(s => [s, 0])) }; g.n++; for (const s of STATUTS) g.c[s] += c[s]; by.set(sv, g); }
    return [...by.values()].sort((a, b) => a.sv.localeCompare(b.sv, 'fr'));
  }
  if (k === 'stale') {
    const by = new Map();
    for (const m of withObj) { const n = m.objectifs.filter(objTools.isStale).length; if (!n) continue; const key = mgr(m), g = by.get(key) || { mgr: key, n: 0, people: [] }; g.n += n; g.people.push(name(m.collaborateur_id)); by.set(key, g); }
    return [...by.values()].sort((a, b) => b.n - a.n || a.mgr.localeCompare(b.mgr, 'fr'));
  }
  const pick = k === 'ko' ? o => o.statut_suivi === 'Non atteint' : o => o.a_valider;
  if (k === 'ko' || k === 'valider') return withObj.flatMap(m => m.objectifs.filter(pick).map(o => ({ m, o, mgr: mgr(m) }))).sort((a, b) => name(a.m.collaborateur_id).localeCompare(name(b.m.collaborateur_id), 'fr'));
  return [];
}
function renderObjectiveKpiPanel(scope, year) {
  const box = $('objective-kpi-panel'), k = objKpi.open;
  if (k !== 'missing' && $('o-missing-group').classList.contains('ep-moved')) { $('o-missing-home').after($('o-missing-group')); $('o-missing-group').classList.remove('ep-moved'); }
  if (!k) { box.innerHTML = ''; bindKpis($('panel-objectifs'), objKpi); return; }
  const rows = objectiveKpiRows(scope, k), who = m => person(m.collaborateur_id, `${serviceLabel(m.collaborateur.service)} · manager : ${m.collaborateur.manager ? name(m.collaborateur.manager) : '—'}`);
  let html;
  if (k === 'rate') html = kpiPanelHtml({ title: `Atteinte par service (${rows.length})`, sub: 'Moyenne des atteintes pondérées des collaborateurs du service · du plus faible au plus fort', body: pagedTable(objKpi.state, ['Service', 'Collaborateurs', 'Atteinte pondérée', 'Non atteints', 'Sans suivi > 3 mois'],
    rows.map(g => `<tr><td><strong>${esc(g.sv)}</strong></td><td>${g.n}</td><td>${rateBar(g.rate)}</td><td>${g.ko ? `<b class="ep-red">${g.ko}</b>` : '—'}</td><td>${g.stale || '—'}</td></tr>`), 'services') });
  if (k === 'stale') html = kpiPanelHtml({ title: `Qui relancer : objectifs sans suivi depuis 3 mois (${rows.reduce((x, g) => x + g.n, 0)})`, sub: 'Par manager · objectifs non terminés et non mis à jour depuis plus de 90 jours', body: pagedTable(objKpi.state, ['Manager', 'Objectifs sans suivi', 'Collaborateurs concernés'],
    rows.map(g => `<tr><td><strong>${esc(g.mgr)}</strong></td><td><b class="ep-red">${g.n}</b></td><td>${esc(g.people.slice(0, 4).join(', '))}${g.people.length > 4 ? ` et ${g.people.length - 4} autre(s)` : ''}</td></tr>`), 'managers') });
  if (k === 'ko' || k === 'valider') html = kpiPanelHtml({ title: `${k === 'ko' ? 'Objectifs non atteints' : 'Objectifs à valider par le manager'} ${year} (${rows.length})`, sub: k === 'ko' ? `Chez ${new Set(rows.map(r => r.m.collaborateur_id)).size} collaborateurs · « Voir l’entretien » ouvre l’entretien où l’objectif a été fixé` : '« Atteint » déclaré par le collaborateur, en attente de validation par son manager',
    body: pagedTable(objKpi.state, ['Collaborateur', 'Objectif', 'Poids', 'Échéance', 'Commentaire de suivi', ''], rows.map(({ m, o }) => `<tr><td>${who(m)}</td><td><strong>${esc(o.libelle)}</strong><small>${esc(o.indicateur || '')}</small></td><td>${esc(o.poids)}\u202F%</td><td>${fmt(o.echeance)}</td><td class="muted">${esc(o.commentaire_suivi || '—')}</td><td>${o.entretien_id ? `<button type="button" class="text-button" data-open-entretien="${esc(o.entretien_id)}">Voir l’entretien</button>` : ''}</td></tr>`), 'objectifs') });
  if (k === 'statuts') { const tot = Object.fromEntries(STATUTS.map(s => [s, rows.reduce((t, g) => t + g.c[s], 0)])), CLS = { 'En cours': 'og-c-run', 'Atteint': 'og-c-ok', 'Non atteint': 'ep-red' }, cell = (n, s) => n ? `<b class="${CLS[s] || ''}">${n}</b>` : '<span class="muted">—</span>';
    html = kpiPanelHtml({ title: `Objectifs ${year} par statut et par service`, sub: 'Un clic sur un statut (dans la bande au-dessus) filtre la liste des collaborateurs plus bas', body: pagedTable(objKpi.state, ['Service', 'Collaborateurs', ...STATUTS, 'Total'],
      [...rows.map(g => `<tr><td><strong>${esc(g.sv)}</strong></td><td>${g.n}</td>${STATUTS.map(s => `<td>${cell(g.c[s], s)}</td>`).join('')}<td>${Object.values(g.c).reduce((a, b) => a + b, 0)}</td></tr>`),
        `<tr class="ep-kpi-group"><td>Entreprise</td><td>${rows.reduce((t, g) => t + g.n, 0)}</td>${STATUTS.map(s => `<td>${tot[s]}</td>`).join('')}<td>${Object.values(tot).reduce((a, b) => a + b, 0)}</td></tr>`], 'services') }); }
  if (k === 'missing') html = kpiPanelHtml({ title: `Collaborateurs sans objectifs ${year} (${objTools.summary(scope).missing.length})`, sub: 'Personne ne les suit aujourd’hui : à traiter avec leur manager', body: '<div id="o-missing-slot"></div>', exportable: false });
  box.innerHTML = html;
  if (k === 'missing') { $('o-missing-slot').append($('o-missing-group')); $('o-missing-group').classList.add('ep-moved'); $('o-missing-group').open = true; }
  bindKpis($('panel-objectifs'), objKpi);
  box.querySelectorAll('[data-open-entretien]').forEach(b => b.onclick = () => openDetail(b.dataset.openEntretien));
}
function exportObjectiveKpi(k) {
  const year = Number($('o-year').value), rows = objectiveKpiRows(filteredObjectiveMembers(), k);
  if (k === 'rate') return downloadCsv(`objectifs-atteinte-par-service-${year}.csv`, ['Service', 'Collaborateurs', 'Atteinte pondérée (%)', 'Non atteints', 'Sans suivi > 3 mois'], rows.map(g => [g.sv, g.n, g.rate, g.ko, g.stale]));
  if (k === 'statuts') return downloadCsv(`objectifs-par-statut-${year}.csv`, ['Service', 'Collaborateurs', ...STATUTS], rows.map(g => [g.sv, g.n, ...STATUTS.map(s => g.c[s])]));
  if (k === 'stale') return downloadCsv(`objectifs-sans-suivi-par-manager-${year}.csv`, ['Manager', 'Objectifs sans suivi', 'Collaborateurs concernés'], rows.map(g => [g.mgr, g.n, g.people.join(', ')]));
  downloadCsv(`objectifs-${k === 'ko' ? 'non-atteints' : 'a-valider'}-${year}.csv`, ['Collaborateur', 'Service', 'Manager', 'Objectif', 'Indicateur', 'Poids (%)', 'Échéance', 'Statut', 'Commentaire de suivi'],
    rows.map(({ m, o, mgr }) => [name(m.collaborateur_id), serviceLabel(m.collaborateur.service), mgr, o.libelle, o.indicateur || '', o.poids, o.echeance, o.statut_suivi, o.commentaire_suivi || '']));
}
function renderObjectives() {
  objTools ||= objectiveTools(D.today);
  const year = Number($('o-year').value), alert = $('o-alert').value;
  const scope = filteredObjectiveMembers(), s = objTools.summary(scope);
  const k = objKpi.open;
  $('objective-kpis').innerHTML = withKpiLink(kpi('Atteinte pondérée', `${s.teamRate}\u202F%`, `moyenne de ${s.withObj} collaborateurs · objectifs validés`, 'rate'), s.withObj ? 'rate' : null, 'Voir par service', k)
    + withKpiLink(kpi('Objectifs non atteints', s.ko, s.ko ? `chez ${s.koPeople} collaborateurs` : 'aucun', 'danger'), s.ko ? 'ko' : null, `Voir les ${s.ko} objectifs`, k, '✓ Aucun objectif non atteint')
    + withKpiLink(kpi('Sans suivi depuis 3 mois', s.stale, 'objectifs non terminés'), s.stale ? 'stale' : null, 'Voir qui relancer', k, '✓ Tous les objectifs sont suivis')
    + withKpiLink(kpi('À valider par le manager', s.toValidate, '« Atteint » déclaré par le collaborateur'), s.toValidate ? 'valider' : null, `Voir les ${s.toValidate}`, k, '✓ Rien à valider')
    + withKpiLink(kpi(`Sans objectifs ${year}`, s.missing.length, `sur ${scope.length} collaborateurs du périmètre`, s.missing.length ? 'danger' : ''), s.missing.length ? 'missing' : null, `Voir les ${s.missing.length} collaborateurs`, k, '✓ Tout le monde a des objectifs');
  $('objective-status-band').innerHTML = statusBandHtml(scope, { active: objStatus, open: objKpi.open === 'statuts', scope: 'de l’entreprise' });
  $('objective-status-band').querySelectorAll('[data-og-status]').forEach(b => b.onclick = () => { objStatus = b.dataset.ogStatus; pages.o = 0; renderObjectives(); });
  renderObjectiveKpiPanel(scope, year);
  const list = objTools.sortMembers(scope.filter(m => m.objectifs.length && objTools.matchesAlert(m, alert) && (!objStatus || m.objectifs.some(o => o.statut_suivi === objStatus))), m => name(m.collaborateur_id));
  $('o-count').textContent = `${scope.reduce((n, m) => n + m.objectifs.length, 0)} objectifs ${year} · ${s.withObj} collaborateurs`;
  const [from, to] = pager('o', list.length, renderObjectives);
  $('o-summary').textContent = list.length ? `${from + 1}–${Math.min(to, list.length)} sur ${list.length} collaborateurs` : '';
  $('o-list').innerHTML = list.slice(from, to).map(m => objTools.personHtml(m, {
    open: openObjectives.has(m.collaborateur_id), editable: false,
    subtitle: `${serviceLabel(m.collaborateur.service)} · manager : ${m.collaborateur.manager ? name(m.collaborateur.manager) : '—'}`,
    sourceHtml: m.entretien_id ? `<p class="muted small og-source">Objectifs fixés à l’entretien annuel ${year - 1} · <button type="button" class="text-button" data-open-entretien="${esc(m.entretien_id)}">Voir l’entretien</button> · mises à jour par le manager et le collaborateur</p>` : ''
  })).join('') || '<p class="muted og-empty">Aucun collaborateur ne correspond aux filtres.</p>';
  const root = $('panel-objectifs');
  bindToggles(root, openObjectives, renderObjectives);
  root.querySelectorAll('[data-open-entretien]').forEach(b => b.onclick = () => openDetail(b.dataset.openEntretien));
  $('o-missing-title').textContent = `Collaborateurs sans objectifs ${year} (${s.missing.length})`;
  $('o-missing-group').hidden = !s.missing.length;
  missingObjectives = s.missing;
  const missSlice = pageOf(s.missing.sort((a, b) => name(a.collaborateur_id).localeCompare(name(b.collaborateur_id), 'fr')), missingPage.p); missingPage.p = missSlice.page;
  $('o-missing-pager').innerHTML = pagerHtml('omiss', missSlice, 'collaborateurs');
  bindPager($('o-missing-pager'), 'omiss', d => { missingPage.p += d; renderObjectives(); });
  $('o-missing-rows').innerHTML = missSlice.items
    .map(m => `<tr><td>${person(m.collaborateur_id, m.collaborateur.poste)}</td><td>${esc(serviceLabel(m.collaborateur.service))}</td><td>${esc(m.collaborateur.manager ? name(m.collaborateur.manager) : '—')}</td><td>${esc(m.raison)}</td></tr>`).join('');
}
let missingObjectives = [];
function exportMissingObjectives() {
  downloadCsv(`collaborateurs-sans-objectifs-${$('o-year').value}.csv`, ['Collaborateur', 'Poste', 'Service', 'Manager', 'Raison'],
    missingObjectives.map(m => [name(m.collaborateur_id), m.collaborateur.poste || '', serviceLabel(m.collaborateur.service), m.collaborateur.manager ? name(m.collaborateur.manager) : '', m.raison]));
}
function exportObjectives() {
  const year = Number($('o-year').value);
  downloadCsv(`objectifs-entreprise-${year}.csv`,
    ['Collaborateur', 'Service', 'Manager', 'Objectif', 'Indicateur', 'Poids (%)', 'Échéance', 'Statut', 'À valider', 'Dernière mise à jour', 'Commentaire de suivi', 'Atteinte pondérée du collaborateur (%)'],
    filteredObjectiveMembers().flatMap(m => m.objectifs.length
      ? m.objectifs.map(o => [name(m.collaborateur_id), serviceLabel(m.collaborateur.service), (m.collaborateur.manager ? name(m.collaborateur.manager) : ""), o.libelle, o.indicateur, o.poids, o.echeance, o.statut_suivi, o.a_valider ? 'oui' : 'non', (o.date_derniere_maj || '').slice(0, 10), o.commentaire_suivi || '', objTools.stats(m.objectifs).rate])
      : [[name(m.collaborateur_id), serviceLabel(m.collaborateur.service), (m.collaborateur.manager ? name(m.collaborateur.manager) : ""), `Aucun objectif ${year}`, m.raison, '', '', '', '', '', '', '']]));
}

// ---------------------------------------------------------------- Compétences (même page que le manager, à l'échelle de l'entreprise)
let competencesRendered = false;
function renderCompetences() {
  if (competencesRendered) return;
  competencesRendered = true;
  renderCompetencesPage($('k-root'), D.competencesPeople || [], { mode: 'entreprise', exportName: `competences-entreprise-${D.today}.csv`, openEntretien: openDetail });
}

// ---------------------------------------------------------------- 9-box (matrice + fiche + saisie des potentiels, nine-box-page.js)
let nineBoxRendered = false;
function nineBoxPeople() {
  const pots = Object.fromEntries((D.potentielsDetail || []).map(p => [p.collaborateur_id, p]));
  return Object.entries(people).filter(([id, p]) => !p.sorti && id !== D.selfId).map(([id, p]) => {
    const pot = pots[id];
    return { id, prenom: p.prenom, nom: p.nom, poste: p.poste || '', classification: p.classification || '', serviceLabel: serviceLabel(p.service), managerName: p.manager && people[p.manager] ? name(p.manager) : '',
      evaluations: (interviewsByPerson[id] || []).filter(e => e.type === 'Annuel' && e.statut === 'Signé').sort((x, y) => y.annee - x.annee).map(e => ({ annee: e.annee, evaluation: e.evaluation_globale, entretien_id: e.id })),
      potentiel: pot ? Number(pot.potentiel) : null, potComment: pot?.commentaire || '', potBy: pot ? name(pot.defini_par) : '', potDate: pot?.date_evaluation || '' };
  });
}
async function savePotential(p, potentiel, commentaire) {
  const res = await fetch('/api/ep/rh/potentiel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ collaborateur_id: p.id, potentiel, commentaire }) });
  const r = await res.json();
  if (!res.ok) throw new Error(r.error || 'Enregistrement impossible.');
  D.potentielsDetail = (D.potentielsDetail || []).filter(x => x.collaborateur_id !== r.collaborateur_id).concat(r);
  D.potentiels[r.collaborateur_id] = r.potentiel;
  return { potentiel: Number(r.potentiel), commentaire: r.commentaire, potBy: name(r.defini_par), potDate: r.date_evaluation };
}
function renderNineBox() {
  if (nineBoxRendered) return;
  nineBoxRendered = true;
  renderNineBoxPage($('b-root'), nineBoxPeople(), { editable: true, onSave: savePotential, openEntretien: openDetail, exportName: `matrice-9-box-${D.today}.csv` });
}

// ---------------------------------------------------------------- Nouvelle campagne (aperçu)
function campaignDialog() {
  const dialog = $('campaign-dialog'), form = $('campaign-form');
  const roster = context.collaborateurs || [];
  const values = { service: [...new Set(roster.map(p => p.code_service).filter(Boolean))].sort(), type_contrat: [...new Set(roster.map(p => p.type_contrat).filter(Boolean))].sort(),
    classification: CLASSIFICATIONS.filter(c => roster.some(p => p.classification === c)).concat([...new Set(roster.map(p => p.classification).filter(c => c && !CLASSIFICATIONS.includes(c)))].sort()) };
  const submit = form.querySelector('button[type=submit]');
  const preview = async () => {
    const f = new FormData(form), type = f.get('population');
    $('c-values-wrap').hidden = type === 'tous';
    const params = new URLSearchParams({ population: type, debut: f.get('debut') || D.today });
    for (const v of f.getAll('valeurs')) params.append('valeur', v);
    const res = await fetch(`/api/ep/rh/population?${params}`);
    const r = await res.json().catch(() => ({}));
    $('c-preview').innerHTML = res.ok ? `<strong>${r.entretiens}</strong> entretiens seront générés (un par collaborateur, au statut « Brouillon »), répartis entre <strong>${r.managers}</strong> managers évaluateurs.` : esc(r.error || '');
  };
  form.population.onchange = () => {
    const type = form.population.value;
    form.valeurs.innerHTML = (values[type] || []).map(v => `<option value="${esc(v)}">${esc(type === 'service' ? serviceLabel(v) : v)}</option>`).join('');
    preview();
  };
  form.oninput = preview;
  form.onsubmit = async event => {
    event.preventDefault();
    const f = new FormData(form);
    submit.disabled = true;
    try {
      const res = await fetch('/api/ep/rh/campagne', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        nom: f.get('nom'), type: f.get('type'), date_debut: f.get('debut'), date_cloture: f.get('cloture'), population_type: f.get('population'), population_valeurs: f.getAll('valeurs') }) });
      const r = await res.json();
      if (!res.ok) throw new Error(r.error || 'Création impossible.');
      dialog.close();
      await loadData();
      fillCampaignOptions(); campaignFilters(); lateFilterOptions();
      $('rh-notice').className = 'alert-banner orange'; $('rh-notice').textContent = `Campagne « ${r.campagne.nom} » créée : ${r.entretiens} entretiens générés pour ${r.managers} managers, qui ont été notifiés.`; $('rh-notice').hidden = false;
      showTab();
    } catch (error) { $('c-preview').innerHTML = `<span class="rh-late-text">${esc(error.message)}</span>`; }
    finally { submit.disabled = false; }
  };
  $('new-campaign').onclick = () => { form.reset(); form.population.onchange(); dialog.showModal(); };
  for (const id of ['cc-x', 'cc-cancel']) $(id).onclick = () => $('campaign-close-dialog').close();
  $('late-csv').onclick = downloadLateCsv;
  $('c-export').onclick = exportCampaigns;
  $('e-export').onclick = exportInterviews;
  $('o-missing-export').onclick = exportMissingObjectives;
  lateFilterOptions();
  for (const id of LATE_FILTERS) $(id).addEventListener('input', () => { pages.l = 0; renderLate(); });
  $('l-reset').onclick = () => { for (const id of LATE_FILTERS) $(id).value = ''; pages.l = 0; renderLate(); };
  campaignFilters();
  for (const id of ['c-search', 'c-type', 'c-year']) $(id).addEventListener('input', () => { for (const k in campaignPages) campaignPages[k] = 0; renderCampaignList(); });
  $('c-close').onclick = $('c-cancel').onclick = () => dialog.close();
}

// ---------------------------------------------------------------- Onglets
const renderers = { campagnes: renderCampaigns, entretiens: renderInterviews, objectifs: renderObjectives, competences: renderCompetences, '9box': renderNineBox };
// Titre et sous-titre de la page selon la rubrique ouverte (comme les pages du profil manager).
const TAB_HEADINGS = {
  campagnes: ['Campagnes d’entretiens', 'Lancer les campagnes, suivre leur avancement et relancer les retardataires.'],
  entretiens: ['Consulter les entretiens', 'Retrouver n’importe quel entretien, toutes campagnes confondues, et lire son contenu. Le suivi d’avancement et les relances restent dans « Campagnes d’entretiens ».'],
  objectifs: ['Objectifs de l’entreprise', 'Suivre les objectifs fixés lors des entretiens annuels et leur progression.'],
  competences: ['Compétences clés de l’entreprise', 'Où agir sur les compétences : qui former, qui peut transmettre, quels savoir-faire sécuriser.'],
  '9box': ['Matrice 9-box de l’entreprise', 'Positionner les collaborateurs (performance × potentiel), définir les potentiels et comparer les 3 derniers entretiens annuels. Confidentiel RH et management.']
};
function showTab() {
  if (['#potentiels', '#historique'].includes(location.hash)) history.replaceState(null, '', '#9box'); // ancienne rubrique fusionnée dans la 9-box
  const tab = Object.hasOwn(renderers, location.hash.slice(1)) ? location.hash.slice(1) : 'campagnes';
  document.querySelectorAll('.rh-tabs a').forEach(a => { a.classList.toggle('active', a.dataset.tab === tab); a.setAttribute('aria-selected', a.dataset.tab === tab); });
  document.querySelectorAll('.rh-panel').forEach(p => { p.hidden = p.id !== `panel-${tab}`; });
  const [title, subtitle] = TAB_HEADINGS[tab];
  $('rh-title').textContent = title;
  $('rh-subtitle').textContent = subtitle;
  document.title = `${title} — Synapse 360`;
  renderers[tab]();
}

async function loadData() {
  const res = await fetch('/api/ep/rh/overview');
  D = await res.json();
  if (!res.ok) throw new Error(D.error || 'Données indisponibles.');
  people = D.people;
  D.entretiens = D.entretiens.filter(e => people[e.collaborateur_id]);
  campaignById = Object.fromEntries(D.campagnes.map(c => [c.id, c]));
  interviewsByPerson = {};
  for (const e of D.entretiens) (interviewsByPerson[e.collaborateur_id] ||= []).push(e);
}

async function init() {
  try {
    const ctx = await fetch('/api/core/context');
    if (ctx.status === 401) { location.replace('index.html'); return; }
    if (!ctx.ok) throw new Error('Session indisponible.');
    context = await ctx.json();
    renderNavigation('performance', context.role, context);
    if (context.role !== 'RH_ADMIN') throw new Error('Cette rubrique est réservée au profil RH_ADMIN.');
    await loadData();
    $('rh-scope').textContent = `Toute l’entreprise · ${Object.keys(interviewsByPerson).length} collaborateurs évalués`;
    if (!D.entretiens.length) {
      $('rh-notice').textContent = 'Aucun entretien ne correspond aux collaborateurs de ce jeu de démonstration. Lancez l’application avec « npm run dev » (250 profils) pour voir les données.';
      $('rh-notice').hidden = false;
    } else if (D.collaborateursHorsReferentiel) {
      $('rh-notice').textContent = `${D.collaborateursHorsReferentiel} collaborateur(s) présent(s) dans les données d’entretien (Sheet SYNAPSE) mais absent(s) de la base collaborateurs de l’application : non affiché(s).`;
      $('rh-notice').hidden = false;
    }
    interviewFilters(); objectiveFilters();
    campaignDialog();
    $('d-close').onclick = () => $('detail-dialog').close();
    // Lien depuis une fiche de l'Annuaire : rh-entretiens.html?q=Prénom Nom#entretiens pré-remplit la recherche.
    const linkedQuery = new URLSearchParams(location.search).get('q');
    // Toutes les campagnes : sinon une personne sans entretien en cours donnait une liste vide.
    if (linkedQuery) { $('e-search').value = linkedQuery.slice(0, 80); $('e-campaign').value = ''; }
    window.addEventListener('hashchange', showTab);
    showTab();
    // Liens de la cloche : ?manager=… filtre les retardataires sur ce manager ; ?entretien=… ouvre la fiche de suivi RH.
    const params = new URLSearchParams(location.search);
    if (params.get('manager') && $('l-manager')) {
      $('l-manager').value = params.get('manager'); renderLate();
      $('late-rows')?.closest('section, .card')?.scrollIntoView({ block: 'start' });
    }
    if (params.get('entretien')) openDetail(params.get('entretien'));
  } catch (error) { $('rh-error').textContent = error.message; $('rh-error').hidden = false; }
}
init();
