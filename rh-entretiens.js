// rh-entretiens.js — Entretiens et performance, vue RH_ADMIN (lecture seule).
import { renderNavigation } from './navigation.js';
import { statutLabel, NINE_BOX, bilanTitle } from './entretiens-labels.js';
import { objectiveTools, bindToggles, downloadCsv } from './objectifs-groupes.js';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = date => date ? new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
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
  $('campaign-kpis').innerHTML = kpi('Campagnes en cours', ongoing.length, `${D.campagnes.length} campagnes au total`)
    + kpi('Entretiens à réaliser', current.length, 'dans les campagnes en cours')
    + kpi('Entretiens complétés', `${pct(completed, current.length)} %`, `${completed} / ${current.length} soumis par le manager`, 'rate')
    + kpi('Entretiens signés', `${pct(signedCount, current.length)} %`, `${signedCount} / ${current.length} signés par les deux parties`, 'rate')
    + kpi('Retardataires', late.length, `chez ${new Set(late.map(e => e.evaluateur_id)).size} managers`, 'danger');
  renderCampaignList();
  renderLate();
}
const CAMPAIGN_GROUPS = [['En cours', 'En cours'], ['Brouillon', 'À venir'], ['Clôturée', 'Clôturées']];
const campaignFilter = { status: 'En cours' };
const dayDiff = (a, b) => Math.round((new Date(`${a.slice(0, 10)}T12:00:00`) - new Date(`${b.slice(0, 10)}T12:00:00`)) / 864e5);
function campaignPopulation(c) {
  return c.population_type === 'tous' ? 'Tous les collaborateurs'
    : `${{ service: 'Services', direction: 'Directions', type_contrat: 'Contrats' }[c.population_type] || ''} : ${(c.population_valeurs || '').split('|').join(', ')}`;
}
function campaignStats(c) {
  const es = D.entretiens.filter(e => e.campagne_id === c.id);
  const n = Object.fromEntries(['Brouillon', 'En cours', 'Soumis', 'Signé'].map(s => [s, es.filter(e => e.statut === s).length]));
  return { n, total: es.length };
}
/** Indicateur d'avancement d'une campagne : pourcentage, petite barre et effectif (mêmes libellés que les indicateurs du haut). */
function progressCell(count, total, cls) {
  const rate = pct(count, total);
  return `<div class="rh-progress-cell"><strong>${rate} %</strong><span class="rh-mini-bar" aria-hidden="true"><span class="${cls}" style="width:${rate}%"></span></span></div><span class="muted small">${count} / ${total}</span>`;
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
function renderCampaignList() {
  const q = $('c-search').value.trim().toLocaleLowerCase('fr'), type = $('c-type').value, year = $('c-year').value;
  const matching = D.campagnes.filter(c => (!q || c.nom.toLocaleLowerCase('fr').includes(q)) && (!type || c.type === type) && (!year || String(c.annee) === year));
  const count = s => matching.filter(c => c.statut === s).length;
  $('c-status').innerHTML = [...CAMPAIGN_GROUPS, ['', 'Toutes']].map(([s, label]) =>
    `<button type="button" data-status="${s}" aria-pressed="${campaignFilter.status === s}">${label} · ${s ? count(s) : matching.length}</button>`).join('');
  $('c-status').querySelectorAll('button').forEach(b => b.onclick = () => { campaignFilter.status = b.dataset.status; renderCampaignList(); });
  const groups = CAMPAIGN_GROUPS.filter(([s]) => !campaignFilter.status || campaignFilter.status === s).map(([s, label]) => {
    const list = matching.filter(c => c.statut === s);
    if (!list.length) return campaignFilter.status === s ? `<section class="card rh-group"><div class="rh-group-head"><h2>${label} <span>· aucune campagne</span></h2></div><p class="muted small" style="padding:16px 20px;margin:0">Aucune campagne ne correspond aux filtres.</p></section>` : '';
    if (s === 'Clôturée') {
      list.sort((a, b) => b.date_cloture.localeCompare(a.date_cloture));
      const rows = list.map(c => {
        const st = campaignStats(c);
        return `<tr><td><strong>${esc(c.nom)}</strong> <span class="muted small">· ${esc(c.type)}</span></td><td>${fmt(c.date_debut)} → ${fmt(c.date_cloture)}</td><td>${st.total}</td>
          <td>${progressCell(st.n['Soumis'] + st.n['Signé'], st.total, 'rh-seg-submitted')}</td><td>${progressCell(st.n['Signé'], st.total, 'rh-seg-signed')}</td>
          <td><button type="button" class="text-button" data-campaign="${esc(c.id)}">Voir les entretiens</button></td></tr>`;
      }).join('');
      const open = campaignFilter.status === s || q ? ' open' : '';
      return `<details class="card rh-group"${open}><summary class="rh-group-head"><h2>Clôturées <span>· ${list.length} campagne${list.length > 1 ? 's' : ''} · historique</span></h2><span class="rh-toggle"></span></summary>
        <div class="table-scroll"><table class="rh-table"><thead><tr><th>Campagne</th><th>Période</th><th>Entretiens</th><th>Entretiens complétés</th><th>Entretiens signés</th><th><span class="alert-sr-only">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
    }
    list.sort((a, b) => (s === 'En cours' ? a.date_cloture.localeCompare(b.date_cloture) : a.date_debut.localeCompare(b.date_debut)));
    const totalEs = list.reduce((sum, c) => sum + campaignStats(c).total, 0);
    const rows = list.map(c => {
      const st = campaignStats(c);
      const left = dayDiff(c.date_cloture, D.today), span = Math.max(1, dayDiff(c.date_cloture, c.date_debut));
      const elapsed = Math.min(100, Math.max(0, Math.round(100 * dayDiff(D.today, c.date_debut) / span)));
      const days = s === 'En cours'
        ? `<span class="rh-days ${left < 0 ? 'over' : left <= 30 ? 'soon' : ''}" title="${left < 0 ? 'Date de clôture dépassée' : `Clôture dans ${left} jours${left <= 30 ? ' (moins d’un mois)' : ''}`}">${left < 0 ? `dépassée de ${-left} j` : `J-${left}`}</span><div class="rh-time" aria-hidden="true"><span style="width:${elapsed}%"></span></div><span class="muted small">${elapsed} % du temps écoulé</span>`
        : `<span class="rh-days">débute dans ${Math.max(0, dayDiff(c.date_debut, D.today))} j</span>`;
      return `<tr><td><strong>${esc(c.nom)}</strong><br><span class="muted small">${esc(c.type)} · ${s === 'En cours' ? 'lancée' : 'lancement'} le ${fmt(c.date_debut)}</span></td>
        <td class="rh-wrap">${esc(campaignPopulation(c))}</td><td>${fmt(c.date_cloture)}${days}</td>
        <td>${progressCell(st.n['Soumis'] + st.n['Signé'], st.total, 'rh-seg-submitted')}</td><td>${progressCell(st.n['Signé'], st.total, 'rh-seg-signed')}</td>
        <td><button type="button" class="secondary rh-inline-button" data-campaign="${esc(c.id)}">Voir les entretiens</button></td></tr>`;
    }).join('');
    return `<section class="card rh-group"><div class="rh-group-head"><h2>${label} <span>· ${list.length} campagne${list.length > 1 ? 's' : ''} · ${totalEs} entretiens</span></h2><span class="muted small">${s === 'En cours' ? 'Triées par échéance la plus proche' : 'Triées par date de lancement'}</span></div>
      <div class="table-scroll"><table class="rh-table"><thead><tr><th>Campagne</th><th>Population</th><th>Échéance</th><th>Entretiens complétés</th><th>Entretiens signés</th><th><span class="alert-sr-only">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }).join('');
  $('campaign-list').innerHTML = groups || '<p class="muted">Aucune campagne ne correspond aux filtres.</p>';
  document.querySelectorAll('#campaign-list [data-campaign]').forEach(b => b.onclick = () => { $('e-campaign').value = b.dataset.campaign; $('e-status').value = ''; location.hash = 'entretiens'; });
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
  const [from, to] = pager('l', ordered.length, renderLate, LATE_MANAGERS_PER_PAGE);
  const shown = ordered.slice(from, to);
  $('l-summary').textContent = ordered.length ? `Managers ${from + 1}–${Math.min(to, ordered.length)} sur ${ordered.length} · ${shown.reduce((n, g) => n + g.length, 0)} entretiens affichés` : '';
  $('late-rows').innerHTML = shown.map(items => {
    const m = items[0].evaluateur_id, max = Math.max(...items.map(lateDays));
    const head = `<tr class="rh-late-group"><td colspan="6"><span class="rh-late-group-head"><strong>${esc(name(m))}</strong><span class="muted small">${esc(people[m]?.poste || '')}</span>`
      + `<span class="rh-status rh-s-late">${items.length} en retard</span><span class="muted small">max. ${max} j</span></span></td></tr>`;
    return head + items.map(e => {
      const r = e.retard || { motif: '—', manquants: [] }, d = lateDays(e);
      const detail = r.manquants.length ? `Reste à faire : ${r.manquants.join(' · ')}` : '';
      return `<tr class="rh-late-row"><td>${esc(name(e.collaborateur_id))} <span class="muted small">· ${esc(serviceLabel(service(e.collaborateur_id)))}</span></td>
        <td class="muted">${esc(campaignById[e.campagne_id].nom)}</td><td class="muted">${fmt(e.date_prevue)}</td>
        <td><span class="rh-delay ${d > 30 ? 'high' : d > 7 ? 'mid' : 'low'}">${d} j</span></td><td>${statusBadge(e.statut)}</td>
        <td><span class="rh-motif" title="${esc(`${r.motif}${detail ? ` — ${detail}` : ''}`)}"><span class="rh-motif-chip">${esc(shortMotif(r.motif))}</span>${detail ? `<span class="muted small rh-motif-detail">${esc(r.manquants.join(' · '))}</span>` : ''}</span></td></tr>`;
    }).join('');
  }).join('') || '<tr><td colspan="6" class="muted">Aucun retard.</td></tr>';
}
const LATE_MANAGERS_PER_PAGE = 10;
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
function fillCampaignOptions() {
  const sel = $('e-campaign');
  sel.innerHTML = '<option value="">Toutes les campagnes</option>' + [...D.campagnes].sort((a, b) => b.date_debut.localeCompare(a.date_debut)).map(c => `<option value="${esc(c.id)}">${esc(c.nom)}</option>`).join('');
  sel.value = D.campagnes.find(c => c.statut === 'En cours' && c.type === 'Annuel')?.id || '';
}
function interviewFilters() {
  fillCampaignOptions();
  fillServices($('e-service'));
  for (const id of ['e-search', 'e-campaign', 'e-status', 'e-service']) $(id).addEventListener('input', () => { pages.e = 0; renderInterviews(); });
}
function renderInterviews() {
  const q = $('e-search').value.trim().toLocaleLowerCase('fr'), c = $('e-campaign').value, s = $('e-status').value, sv = $('e-service').value;
  const base = D.entretiens.filter(e => (!c || e.campagne_id === c) && (!sv || service(e.collaborateur_id) === sv));
  const rows = base.filter(e => (!s || (s === 'retard' ? isLate(e) : e.statut === s))
    && (!q || `${name(e.collaborateur_id)} ${name(e.evaluateur_id)}`.toLocaleLowerCase('fr').includes(q)))
    .sort((a, b) => b.annee - a.annee || a.date_prevue.localeCompare(b.date_prevue));
  const signed = base.filter(e => e.statut === 'Signé').length;
  $('interview-kpis').innerHTML = kpi('Entretiens', base.length, c ? campaignById[c].nom : 'toutes campagnes')
    + kpi('Signés', signed, `${pct(signed, base.length)} % du total`, 'rate')
    + kpi('Soumis, en attente de signature', base.filter(e => e.statut === 'Soumis').length, `dont ${base.filter(e => e.statut === 'Soumis' && e.approuve).length} déjà approuvés par le collaborateur`)
    + kpi('En retard', base.filter(isLate).length, 'date prévue dépassée', 'danger');
  const [from, to] = pager('e', rows.length, renderInterviews);
  $('e-summary').textContent = rows.length ? `${from + 1}–${Math.min(to, rows.length)} sur ${rows.length} entretiens` : 'Aucun entretien ne correspond aux filtres.';
  $('e-rows').innerHTML = rows.slice(from, to).map(e => `<tr>
      <td>${person(e.collaborateur_id, people[e.collaborateur_id]?.poste)}</td><td>${esc(serviceLabel(service(e.collaborateur_id)))}</td>
      <td>${esc(name(e.evaluateur_id))}</td><td>${esc(e.type)} ${esc(e.annee)}</td><td>${fmt(e.date_prevue)}</td>
      <td>${statusBadge(e.statut)}${isLate(e) ? ' ' + badge('En retard', 'rh-s-late') : ''}</td><td>${esc(e.evaluation_globale || '—')}</td>
      <td><button type="button" class="text-button" data-detail="${esc(e.id)}">Consulter</button></td></tr>`).join('');
  document.querySelectorAll('[data-detail]').forEach(b => b.onclick = () => openDetail(b.dataset.detail));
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
    <section><h3>1. ${bilanTitle(e.type)}</h3>${text('Manager', e.bilan_manager)}${text('Collaborateur', e.bilan_collaborateur)}</section>
    <section><h3>2. Évaluation des compétences</h3><table><thead><tr><th>Compétence</th><th>Note /5</th><th>Commentaire manager</th></tr></thead><tbody>${d.competences.map(c => `<tr><td>${esc(c.competence)}</td><td>${esc(c.note || '—')}</td><td class="rh-wrap">${esc(c.commentaire_manager || '')}</td></tr>`).join('')}</tbody></table></section>
    <section><h3>3. Objectifs N+1</h3>${objs.length ? `<table><thead><tr><th>Objectif</th><th>Indicateur</th><th>Poids</th><th>Échéance</th><th>Suivi</th></tr></thead><tbody>${objs.map(o => `<tr><td class="rh-wrap">${esc(o.libelle)}</td><td class="rh-wrap">${esc(o.indicateur)}</td><td>${esc(o.poids)} %</td><td>${fmt(o.echeance)}</td><td>${badge(o.statut_suivi)}<br><span class="muted small">${historyByObj(o.id)}</span></td></tr>`).join('')}</tbody></table><p class="muted small">Total des poids : ${objs.reduce((s, o) => s + Number(o.poids), 0)} %</p>` : '<p class="muted small">Pas d’objectifs pour ce type d’entretien ou ce statut.</p>'}</section>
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
  for (const id of ['o-search', 'o-year', 'o-service', 'o-manager', 'o-alert']) $(id).addEventListener('input', () => { pages.o = 0; renderObjectives(); });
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
  const year = Number($('o-year').value), q = $('o-search').value.trim().toLocaleLowerCase('fr'), sv = $('o-service').value, mgr = $('o-manager').value;
  return objectiveMembers(year).filter(m => (!sv || m.collaborateur.service === sv) && (!mgr || m.collaborateur.manager === mgr)
    && (!q || `${name(m.collaborateur_id)} ${name(m.collaborateur.manager)} ${m.objectifs.map(o => o.libelle).join(' ')}`.toLocaleLowerCase('fr').includes(q)));
}
function renderObjectives() {
  objTools ||= objectiveTools(D.today);
  const year = Number($('o-year').value), alert = $('o-alert').value;
  const scope = filteredObjectiveMembers(), s = objTools.summary(scope);
  $('objective-kpis').innerHTML = kpi('Atteinte pondérée', `${s.teamRate} %`, `moyenne de ${s.withObj} collaborateurs · objectifs validés`, 'rate')
    + kpi('Objectifs non atteints', s.ko, s.ko ? `chez ${s.koPeople} collaborateurs` : 'aucun', 'danger')
    + kpi('Sans suivi depuis 3 mois', s.stale, 'objectifs non terminés')
    + kpi('À valider par le manager', s.toValidate, '« Atteint » déclaré par le collaborateur')
    + kpi(`Sans objectifs ${year}`, s.missing.length, `sur ${scope.length} collaborateurs du périmètre`, s.missing.length ? 'danger' : '');
  const list = objTools.sortMembers(scope.filter(m => m.objectifs.length && objTools.matchesAlert(m, alert)), m => name(m.collaborateur_id));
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
  $('o-missing-rows').innerHTML = s.missing.sort((a, b) => name(a.collaborateur_id).localeCompare(name(b.collaborateur_id), 'fr'))
    .map(m => `<tr><td>${person(m.collaborateur_id, m.collaborateur.poste)}</td><td>${esc(serviceLabel(m.collaborateur.service))}</td><td>${esc(m.collaborateur.manager ? name(m.collaborateur.manager) : '—')}</td><td>${esc(m.raison)}</td></tr>`).join('');
}
function exportObjectives() {
  const year = Number($('o-year').value);
  downloadCsv(`objectifs-entreprise-${year}.csv`,
    ['Collaborateur', 'Service', 'Manager', 'Objectif', 'Indicateur', 'Poids (%)', 'Échéance', 'Statut', 'À valider', 'Dernière mise à jour', 'Commentaire de suivi', 'Atteinte pondérée du collaborateur (%)'],
    filteredObjectiveMembers().flatMap(m => m.objectifs.length
      ? m.objectifs.map(o => [name(m.collaborateur_id), serviceLabel(m.collaborateur.service), (m.collaborateur.manager ? name(m.collaborateur.manager) : ""), o.libelle, o.indicateur, o.poids, o.echeance, o.statut_suivi, o.a_valider ? 'oui' : 'non', (o.date_derniere_maj || '').slice(0, 10), o.commentaire_suivi || '', objTools.stats(m.objectifs).rate])
      : [[name(m.collaborateur_id), serviceLabel(m.collaborateur.service), (m.collaborateur.manager ? name(m.collaborateur.manager) : ""), `Aucun objectif ${year}`, m.raison, '', '', '', '', '', '', '']]));
}

// ---------------------------------------------------------------- Compétences (vue entreprise de la rubrique manager)
/** Diffusion d'une compétence dans le périmètre (remplace les colonnes Rareté + Statut, qui disaient la même chose). */
function competenceStatus(count) { return count >= 5 ? ['expert', 'Largement partagée'] : count >= 2 ? ['progress', 'Peu partagée'] : ['priority', 'Rare : 1 personne']; }
function renderCompetences() {
  const sv = $('k-service').value, q = $('k-search').value.trim().toLocaleLowerCase('fr'), st = $('k-status').value;
  const scope = (context.collaborateurs || []).filter(p => !p.date_sortie && p.statut_collaborateur !== 'SORTI' && (!sv || p.code_service === sv));
  const holders = new Map();
  for (const p of scope) for (const c of String(p.competences_cles || '').split('|').map(s => s.trim()).filter(Boolean)) {
    if (!holders.has(c)) holders.set(c, []);
    holders.get(c).push(p);
  }
  const all = [...holders.entries()].map(([nom, list]) => ({ nom, list, count: list.length, note: D.notesParCompetence?.[nom] }))
    .sort((a, b) => b.count - a.count || a.nom.localeCompare(b.nom, 'fr'));
  const share = n => scope.length ? Math.round(100 * n / scope.length) : 0;
  const rare = all.filter(r => r.count === 1);
  const filled = scope.filter(p => String(p.competences_cles || '').trim()).length;
  const notes = all.filter(r => r.note);
  const avg = notes.length ? (notes.reduce((s, r) => s + r.note.moyenne * r.note.nb, 0) / notes.reduce((s, r) => s + r.note.nb, 0)).toFixed(1).replace('.', ',') : '—';
  $('k-kpis').innerHTML = `<article class="card competency-kpi"><span>Compétences recensées</span><strong>${all.length}</strong><small>Réparties sur ${scope.length} collaborateurs</small></article>`
    + `<article class="card competency-kpi"><span>Niveau de couverture</span><strong>${share(filled)}%</strong><i class="progress-track"><b style="width:${share(filled)}%"></b></i><small>Profils avec des compétences clés renseignées</small></article>`
    + `<article class="card competency-kpi"><span>Compétences rares</span><strong>${rare.length}</strong><small>Détenues par une seule personne</small></article>`
    + `<article class="card competency-kpi"><span>Note moyenne des compétences</span><strong>${avg}<small style="display:inline;font-size:13px"> /5</small></strong><small>Dernier entretien annuel signé</small></article>`;
  const rows = all.filter(r => (!q || r.nom.toLocaleLowerCase('fr').includes(q))
    && (!st || (st === 'expertise' && r.count >= 5) || (st === 'progress' && r.count >= 2 && r.count < 5) || (st === 'rare' && r.count === 1)));
  const [from, to] = pager('k', rows.length, renderCompetences);
  $('k-count').textContent = `${rows.length} compétence${rows.length > 1 ? 's' : ''}`;
  $('k-summary').textContent = rows.length ? `${from + 1}–${Math.min(to, rows.length)} sur ${rows.length} compétences` : '';
  $('k-rows').innerHTML = rows.slice(from, to).map(r => {
    const [cls, label] = competenceStatus(r.count);
    const chips = r.list.slice(0, 5).map(p => `<span class="initials" title="${esc(p.prenom + ' ' + p.nom)} · ${esc(p.intitule_poste || '')}">${esc(initials(p.id))}</span>`).join('');
    const who = r.count === 1 ? `<div class="competency-person"><span class="initials">${esc(initials(r.list[0].id))}</span><span>${esc(name(r.list[0].id))}<small>${esc(r.list[0].intitule_poste || '')}</small></span></div>`
      : `<div class="rh-avatars">${chips}${r.count > 5 ? `<span class="rh-more">+${r.count - 5}</span>` : ''}</div>`;
    return `<tr><td><strong>${esc(r.nom)}</strong></td><td>${who}</td><td><div class="competency-meter"><i><b style="width:${Math.min(100, share(r.count) * 4)}%"></b></i><span>${r.count} pers. (${share(r.count)} %)</span></div></td>`
      + `<td>${r.note ? `<strong>${String(r.note.moyenne).replace('.', ',')}</strong><span class="muted small"> /5 · ${r.note.nb} note${r.note.nb > 1 ? 's' : ''}</span>` : '<span class="muted small">—</span>'}</td>`
      + `<td><span class="competency-status ${cls}">${label}</span></td></tr>`;
  }).join('') || '<tr><td colspan="5" class="muted">Aucune compétence ne correspond à votre recherche.</td></tr>';
  $('k-watch').innerHTML = rare.slice(0, 5).map((r, i) => `<article class="competency-watch-item"><span class="watch-number" aria-hidden="true">!</span><div><strong>${esc(r.nom)}</strong><small>Seul détenteur : ${esc(name(r.list[0].id))} · ${esc(serviceLabel(r.list[0].code_service))}</small></div></article>`).join('')
    + (rare.length > 5 ? `<p class="muted small">… et ${rare.length - 5} autres compétences rares (filtre « Compétence rare »).</p>` : '') || '<p class="muted small">Aucune compétence rare sur ce périmètre.</p>';
  $('k-coverage').innerHTML = all.slice(0, 8).map(r => `<div class="coverage-row"><span>${esc(r.nom)}</span><i><b style="width:${share(r.count)}%"></b></i><strong>${share(r.count)}%</strong></div>`).join('');
  const ids = new Set(scope.map(p => p.id));
  const experts = Object.entries(D.notesParPersonne || {}).filter(([id]) => ids.has(id)).sort((a, b) => b[1].moyenne - a[1].moyenne || name(a[0]).localeCompare(name(b[0]), 'fr')).slice(0, 5);
  $('k-experts').innerHTML = experts.map(([id, n]) => `<article class="expert-item"><span class="initials">${esc(initials(id))}</span><div><strong>${esc(name(id))}</strong><small>${esc(String(scope.find(p => p.id === id)?.competences_cles || '').split('|').slice(0, 3).join(' · '))}</small></div><b>${String(n.moyenne).replace('.', ',')}</b></article>`).join('');
  $('k-expert-note').textContent = experts.length ? `${Object.entries(D.notesParPersonne || {}).filter(([id, n]) => ids.has(id) && n.moyenne >= 4.5).length} collaborateurs ont une note moyenne d’au moins 4,5/5 et peuvent être mobilisés comme référents internes.` : 'Aucune note d’entretien signée sur ce périmètre.';
}

// ---------------------------------------------------------------- Historique
function historyRows() {
  const years = [...new Set(D.entretiens.filter(e => e.type === 'Annuel' && e.statut === 'Signé').map(e => e.annee))].sort((a, b) => b - a).slice(0, 3).reverse();
  return { years, rows: Object.entries(interviewsByPerson).map(([id, list]) => {
    const byYear = Object.fromEntries(list.filter(e => e.type === 'Annuel' && e.statut === 'Signé').map(e => [e.annee, e.evaluation_globale]));
    const values = years.map(y => byYear[y]).filter(Boolean);
    const last = values.at(-1), prev = values.at(-2);
    const trend = !prev ? '' : EVAL_ORDER.indexOf(last) > EVAL_ORDER.indexOf(prev) ? 'up' : EVAL_ORDER.indexOf(last) < EVAL_ORDER.indexOf(prev) ? 'down' : 'flat';
    return { id, byYear, trend, count: values.length };
  }).filter(r => r.count) };
}
function renderHistory() {
  const { years, rows: all } = historyRows();
  $('h-head').innerHTML = '<th>Collaborateur</th><th>Service</th>' + years.map(y => `<th>Annuel ${y}</th>`).join('') + '<th>Évolution</th><th>Potentiel</th>';
  const q = $('h-search').value.trim().toLocaleLowerCase('fr'), sv = $('h-service').value, tr = $('h-trend').value;
  const rows = all.filter(r => (!sv || service(r.id) === sv) && (!tr || r.trend === tr) && (!q || name(r.id).toLocaleLowerCase('fr').includes(q)))
    .sort((a, b) => name(a.id).localeCompare(name(b.id), 'fr'));
  const [from, to] = pager('h', rows.length, renderHistory);
  $('h-summary').textContent = rows.length ? `${from + 1}–${Math.min(to, rows.length)} sur ${rows.length} collaborateurs` : 'Aucun collaborateur ne correspond aux filtres.';
  const arrow = { up: '<span class="rh-trend up">▲ En progression</span>', down: '<span class="rh-trend down">▼ En baisse</span>', flat: '<span class="rh-trend">= Stable</span>', '': '<span class="muted small">—</span>' };
  $('h-rows').innerHTML = rows.slice(from, to).map(r => `<tr><td>${person(r.id, people[r.id]?.poste)}</td><td>${esc(serviceLabel(service(r.id)))}</td>${years.map(y => `<td>${r.byYear[y] ? `<span class="rh-eval rh-eval-${EVAL_ORDER.indexOf(r.byYear[y]) + 1}">${esc(r.byYear[y])}</span>` : '<span class="muted small">—</span>'}</td>`).join('')}<td>${arrow[r.trend]}</td><td>${D.potentiels[r.id] ? `${D.potentiels[r.id]}/3` : '—'}</td></tr>`).join('');
}

// ---------------------------------------------------------------- 9-box
const boxAt = (y, x) => NINE_BOX.find(b => b.potentiel === y && b.performance === x);
function renderNineBox() {
  const col = Object.fromEntries(D.echelle.map(s => [s.libelle, s.colonne_9box]));
  const sv = $('b-service').value;
  const placed = [], missing = [];
  for (const [id, list] of Object.entries(interviewsByPerson)) {
    if (id === D.selfId || people[id]?.sorti || (sv && service(id) !== sv)) continue;
    const last = list.filter(e => e.type === 'Annuel' && e.statut === 'Signé').sort((a, b) => b.annee - a.annee)[0];
    if (!last) continue;
    const pot = D.potentiels[id];
    if (!pot) { missing.push(id); continue; }
    placed.push({ id, x: col[last.evaluation_globale], y: pot, eval: last.evaluation_globale, annee: last.annee });
  }
  $('b-stats').textContent = `${placed.length} collaborateurs positionnés`;
  const cells = [];
  for (let y = 3; y >= 1; y--) for (let x = 1; x <= 3; x++) {
    const inside = placed.filter(p => p.x === x && p.y === y).sort((a, b) => name(a.id).localeCompare(name(b.id), 'fr'));
    const tone = x === 1 ? 'low' : x === 2 ? 'mid' : 'high';
    cells.push(`<div class="perf-cell nb-${tone} rh-cell" title="${esc(boxAt(y, x).aide)}"><div class="rh-cell-head"><strong>${esc(boxAt(y, x).nom)}</strong><span>${inside.length}</span></div><div class="rh-chips">${inside.slice(0, 24).map(p => `<span class="nb-initials" aria-label="${esc(name(p.id))}" title="${esc(name(p.id))} · ${esc(p.eval)} (${p.annee}) · potentiel ${p.y}/3">${esc(initials(p.id))}</span>`).join('')}${inside.length > 24 ? `<span class="nb-initials more">+${inside.length - 24}</span>` : ''}</div></div>`);
  }
  $('b-matrix').innerHTML = cells.join('');
  $('b-missing').textContent = missing.length ? `${missing.length} collaborateurs ont une évaluation signée mais pas encore de potentiel défini par les RH.` : '';
}

// ---------------------------------------------------------------- Nouvelle campagne (aperçu)
function campaignDialog() {
  const dialog = $('campaign-dialog'), form = $('campaign-form');
  const roster = context.collaborateurs || [];
  const values = { service: [...new Set(roster.map(p => p.code_service).filter(Boolean))].sort(), type_contrat: [...new Set(roster.map(p => p.type_contrat).filter(Boolean))].sort() };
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
  $('late-csv').onclick = downloadLateCsv;
  lateFilterOptions();
  for (const id of LATE_FILTERS) $(id).addEventListener('input', () => { pages.l = 0; renderLate(); });
  $('l-reset').onclick = () => { for (const id of LATE_FILTERS) $(id).value = ''; pages.l = 0; renderLate(); };
  campaignFilters();
  for (const id of ['c-search', 'c-type', 'c-year']) $(id).addEventListener('input', renderCampaignList);
  $('c-close').onclick = $('c-cancel').onclick = () => dialog.close();
}

// ---------------------------------------------------------------- Potentiels (saisie RH, CDC §7.5)
function renderPotentials() {
  const q = $('p-search').value.trim().toLocaleLowerCase('fr'), sv = $('p-service').value, st = $('p-state').value;
  const detailById = Object.fromEntries((D.potentielsDetail || []).map(p => [p.collaborateur_id, p]));
  const rows = Object.entries(interviewsByPerson).map(([id, list]) => ({ id, last: list.filter(e => e.type === 'Annuel' && e.statut === 'Signé').sort((a, b) => b.annee - a.annee)[0], pot: detailById[id] }))
    .filter(r => r.last && r.id !== D.selfId && !people[r.id]?.sorti && (!sv || service(r.id) === sv) && (!q || name(r.id).toLocaleLowerCase('fr').includes(q)) && (!st || (st === 'missing' ? !r.pot : Boolean(r.pot))))
    .sort((a, b) => Number(Boolean(a.pot)) - Number(Boolean(b.pot)) || name(a.id).localeCompare(name(b.id), 'fr'));
  const missing = Object.entries(interviewsByPerson).filter(([id, l]) => id !== D.selfId && !people[id]?.sorti && l.some(e => e.type === 'Annuel' && e.statut === 'Signé') && !detailById[id]).length;
  $('p-summary-head').textContent = missing ? `${missing} collaborateur(s) évalué(s) sans potentiel défini` : 'Tous les collaborateurs évalués ont un potentiel défini';
  const [from, to] = pager('p', rows.length, renderPotentials);
  $('p-summary').textContent = rows.length ? `${from + 1}–${Math.min(to, rows.length)} sur ${rows.length} collaborateurs` : 'Aucun collaborateur ne correspond aux filtres.';
  $('p-rows').innerHTML = rows.slice(from, to).map(r => `<tr data-id="${esc(r.id)}"><td>${person(r.id, people[r.id]?.poste)}</td><td>${esc(serviceLabel(service(r.id)))}</td>
    <td><span class="rh-eval rh-eval-${EVAL_ORDER.indexOf(r.last.evaluation_globale) + 1}">${esc(r.last.evaluation_globale)}</span> <span class="muted small">${r.last.annee}</span></td>
    <td><select aria-label="Potentiel de ${esc(name(r.id))}"><option value="">—</option>${[[1, '1 · Limité'], [2, '2 · Moyen'], [3, '3 · Élevé']].map(([v, l]) => `<option value="${v}" ${r.pot?.potentiel === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
    <td><input class="rh-pot-comment" maxlength="500" value="${esc(r.pot?.commentaire)}" placeholder="Commentaire" aria-label="Commentaire"></td>
    <td class="muted small">${r.pot ? `${esc(name(r.pot.defini_par))}<br>${fmt(r.pot.date_evaluation)}` : 'Non défini'}</td>
    <td><button type="button" class="secondary rh-inline-button">Enregistrer</button></td></tr>`).join('');
  document.querySelectorAll('#p-rows button').forEach(button => button.onclick = async () => {
    const row = button.closest('tr'), value = row.querySelector('select').value;
    if (!value) { alert('Choisissez un potentiel de 1 à 3.'); return; }
    button.disabled = true;
    const res = await fetch('/api/ep/rh/potentiel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ collaborateur_id: row.dataset.id, potentiel: Number(value), commentaire: row.querySelector('input').value }) });
    const r = await res.json();
    if (!res.ok) { alert(r.error || 'Enregistrement impossible.'); button.disabled = false; return; }
    D.potentielsDetail = (D.potentielsDetail || []).filter(p => p.collaborateur_id !== r.collaborateur_id).concat(r);
    D.potentiels[r.collaborateur_id] = r.potentiel;
    renderPotentials();
  });
}

// ---------------------------------------------------------------- Onglets
const renderers = { campagnes: renderCampaigns, entretiens: renderInterviews, objectifs: renderObjectives, competences: renderCompetences, historique: renderHistory, '9box': renderNineBox, potentiels: renderPotentials };
// Titre et sous-titre de la page selon la rubrique ouverte (comme les pages du profil manager).
const TAB_HEADINGS = {
  campagnes: ['Campagnes d’entretiens', 'Lancer les campagnes, suivre leur avancement et relancer les retardataires.'],
  entretiens: ['Entretiens de l’entreprise', 'Consulter tous les entretiens, leur statut et leur contenu.'],
  objectifs: ['Objectifs de l’entreprise', 'Suivre les objectifs fixés lors des entretiens annuels et leur progression.'],
  competences: ['Compétences clés de l’entreprise', 'Cartographier les compétences et repérer les expertises rares ou à partager.'],
  historique: ['Historique des entretiens', 'Comparer les trois derniers entretiens annuels de chaque collaborateur.'],
  '9box': ['Matrice 9-box de l’entreprise', 'Positionner les collaborateurs selon leur performance et leur potentiel.'],
  potentiels: ['Potentiels des collaborateurs', 'Définir le potentiel (1 à 3) de chaque collaborateur. Information confidentielle RH, jamais visible par le collaborateur.']
};
function showTab() {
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
    interviewFilters(); objectiveFilters(); fillServices($('h-service')); fillServices($('b-service')); fillServices($('k-service')); fillServices($('p-service'));
    for (const id of ['p-search', 'p-service', 'p-state']) $(id).addEventListener('input', () => { pages.p = 0; renderPotentials(); });
    for (const id of ['k-search', 'k-service', 'k-status']) $(id).addEventListener('input', () => { pages.k = 0; renderCompetences(); });
    for (const id of ['h-search', 'h-service', 'h-trend']) $(id).addEventListener('input', () => { pages.h = 0; renderHistory(); });
    $('b-service').addEventListener('input', renderNineBox);
    campaignDialog();
    $('d-close').onclick = () => $('detail-dialog').close();
    window.addEventListener('hashchange', showTab);
    showTab();
  } catch (error) { $('rh-error').textContent = error.message; $('rh-error').hidden = false; }
}
init();
