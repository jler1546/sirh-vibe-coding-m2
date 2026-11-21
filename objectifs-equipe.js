// objectifs-equipe.js — Objectifs de l'année de l'équipe, regroupés par collaborateur (atteinte pondérée,
// alertes de suivi, mise à jour, historique, validation et ajout d'objectifs en cours d'année).
// Calculs et affichage partagés avec la vue RH : objectifs-groupes.js.
import { renderNavigation } from './navigation.js';
import { objectiveTools, bindToggles, downloadCsv, esc } from './objectifs-groupes.js';
import { pageOf, pagerHtml, bindPager } from './ep-pager.js';

const $ = id => document.getElementById(id);
let members = [], today = '', year = '', tools;
const open = new Set(), pages = { list: 0, missing: 0 };
const fullName = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '';

function renderKpis() {
  const s = tools.summary(members);
  $('objective-kpis').innerHTML = [
    ['Atteinte pondérée de l’équipe', `${s.teamRate} %`, `part des poids atteinte (objectifs validés) · ${s.withObj} collaborateurs`, 'rate', s.teamRate],
    ['Objectifs non atteints', s.ko, s.ko ? `chez ${s.koPeople} collaborateur${s.koPeople > 1 ? 's' : ''}` : 'aucun', 'danger'],
    ['Sans suivi depuis 3 mois', s.stale, `objectifs non terminés${s.toValidate ? ` · ${s.toValidate} à valider` : ''}`, 'warning'],
    ['Sans objectifs ' + year, s.missing.length, s.missing.length ? s.missing.map(m => fullName(m.collaborateur)).slice(0, 2).join(', ') + (s.missing.length > 2 ? '…' : '') : 'tout le monde a des objectifs', '']
  ].map(([label, value, note, tone, bar]) => `<article class="card interview-kpi ${tone}"><span>${label}</span><strong>${esc(value)}</strong>${tone === 'rate' ? `<i class="progress-track"><b style="width:${bar}%"></b></i>` : ''}<small>${esc(note)}</small></article>`).join('');
}

function renderList() {
  const q = $('objective-search').value.trim().toLocaleLowerCase('fr'), alert = $('objective-alert-filter').value;
  const list = tools.sortMembers(members.filter(m => m.objectifs.length && tools.matchesAlert(m, alert)
    && (!q || `${fullName(m.collaborateur)} ${m.objectifs.map(o => o.libelle).join(' ')}`.toLocaleLowerCase('fr').includes(q))), m => fullName(m.collaborateur));
  $('objective-count').textContent = `${members.reduce((n, m) => n + m.objectifs.length, 0)} objectifs ${year} · ${members.filter(m => m.objectifs.length).length} collaborateurs`;
  const slice = pageOf(list, pages.list); pages.list = slice.page;
  $('og-list').innerHTML = slice.items.map(m => tools.personHtml(m, {
    open: open.has(m.collaborateur_id), editable: true, subtitle: m.collaborateur?.poste || '',
    sourceHtml: m.entretien_id ? `<p class="muted small og-source">Objectifs fixés à l’entretien annuel ${year - 1} · <a href="entretien-manager.html?id=${encodeURIComponent(m.entretien_id)}">Ouvrir l’entretien</a></p>` : ''
  })).join('') + pagerHtml('list', slice, 'collaborateurs') || '<p class="muted og-empty">Aucun collaborateur ne correspond aux filtres.</p>';
  const missing = pageOf(members.filter(m => !m.objectifs.length), pages.missing); pages.missing = missing.page;
  $('og-missing').innerHTML = missing.items.map(m => `<div class="og-missing" data-person="${esc(m.collaborateur_id)}"><span><strong>${esc(fullName(m.collaborateur))}</strong> <span class="muted">· ${esc(m.collaborateur?.poste || '')} · aucun objectif ${year} (${esc(m.raison.toLocaleLowerCase('fr'))})</span></span><button type="button" class="primary" data-add>Fixer des objectifs</button></div>`).join('') + pagerHtml('missing', missing, 'collaborateurs sans objectifs');
  const root = document.querySelector('.og-card');
  for (const key of ['list', 'missing']) bindPager(root, key, d => { pages[key] += d; renderList(); });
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
  $('og-weights').textContent = dialogPerson.objectifs.length ? `Poids actuels : ${used} %. Pensez à réviser les poids pour revenir à 100 % avec le collaborateur.` : 'Premier objectif de l’année : fixez 3 à 5 objectifs dont les poids totalisent 100 %.';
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
    const contextResponse = await fetch('/api/core/context');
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
