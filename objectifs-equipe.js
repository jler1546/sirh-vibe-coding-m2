// objectifs-equipe.js — Objectifs de l'année de l'équipe, regroupés par collaborateur (atteinte pondérée,
// alertes de suivi, mise à jour, historique, validation et ajout d'objectifs en cours d'année).
import { renderNavigation } from './navigation.js';

const $ = id => document.getElementById(id);
const STATUTS = ['Non démarré', 'En cours', 'Atteint', 'Non atteint'];
const CLASS = { 'Non démarré': 'objective-risk', 'En cours': 'objective-on-track', 'Atteint': 'objective-done', 'Non atteint': 'objective-late' };
const STALE_DAYS = 90;
let members = [], today = '', year = '';
const open = new Set();

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fullName = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '';
const initials = p => p ? `${p.prenom?.[0] || ''}${p.nom?.[0] || ''}`.toUpperCase() : '?';
const fmt = d => d ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const daysSince = d => d ? Math.floor((new Date(`${today}T12:00:00`) - new Date(d.length === 10 ? `${d}T12:00:00` : d)) / 864e5) : Infinity;
const author = h => h?.auteur_role === 'COLLABORATEUR' ? 'collaborateur' : h?.auteur_role === 'RH_ADMIN' ? 'RH' : 'manager';

/** Objectif sans suivi récent : pas encore terminé et pas mis à jour depuis plus de 3 mois. */
const isStale = o => ['Non démarré', 'En cours'].includes(o.statut_suivi) && daysSince(o.date_derniere_maj) > STALE_DAYS;
/** Atteint compté seulement s'il est validé (un « Atteint » déclaré par le collaborateur attend le manager). */
const isReached = o => o.statut_suivi === 'Atteint' && !o.a_valider;

function stats(m) {
  const objs = m.objectifs, total = objs.reduce((s, o) => s + Number(o.poids || 0), 0);
  const weight = pred => objs.filter(pred).reduce((s, o) => s + Number(o.poids || 0), 0);
  return {
    total, rate: total ? Math.round(100 * weight(isReached) / total) : 0,
    reached: weight(isReached), running: weight(o => !isReached(o) && o.statut_suivi !== 'Non atteint'), failed: weight(o => o.statut_suivi === 'Non atteint'),
    ko: objs.filter(o => o.statut_suivi === 'Non atteint').length, stale: objs.filter(isStale).length, toValidate: objs.filter(o => o.a_valider).length
  };
}

function renderKpis() {
  const withObj = members.filter(m => m.objectifs.length), all = withObj.flatMap(m => m.objectifs);
  const rates = withObj.map(m => stats(m).rate), teamRate = rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : 0;
  const ko = all.filter(o => o.statut_suivi === 'Non atteint'), stale = all.filter(isStale), missing = members.filter(m => !m.objectifs.length);
  const toValidate = all.filter(o => o.a_valider).length;
  $('objective-kpis').innerHTML = [
    ['Atteinte pondérée de l’équipe', `${teamRate} %`, `part des poids atteinte (objectifs validés) · ${withObj.length} collaborateurs`, 'rate', teamRate],
    ['Objectifs non atteints', ko.length, ko.length ? `chez ${new Set(ko.map(o => o.collaborateur_id)).size} collaborateur${new Set(ko.map(o => o.collaborateur_id)).size > 1 ? 's' : ''}` : 'aucun', 'danger'],
    ['Sans suivi depuis 3 mois', stale.length, `objectifs non terminés${toValidate ? ` · ${toValidate} à valider` : ''}`, 'warning'],
    ['Sans objectifs ' + year, missing.length, missing.length ? missing.map(m => fullName(m.collaborateur)).slice(0, 2).join(', ') + (missing.length > 2 ? '…' : '') : 'tout le monde a des objectifs', '']
  ].map(([label, value, note, tone, bar]) => `<article class="card interview-kpi ${tone}"><span>${label}</span><strong>${esc(value)}</strong>${tone === 'rate' ? `<i class="progress-track"><b style="width:${bar}%"></b></i>` : ''}<small>${esc(note)}</small></article>`).join('');
}

function objectiveRow(o, m) {
  const last = o.historique?.at(-1), stale = isStale(o);
  const history = (o.historique || []).slice().reverse().map(h => `<li><strong>${fmt(h.date_maj)}</strong> · ${esc(author(h))} · ${esc(h.ancien_statut ? `${h.ancien_statut} → ${h.nouveau_statut}` : h.nouveau_statut)}${h.commentaire ? ` — ${esc(h.commentaire)}` : ''}</li>`).join('');
  return `<div class="og-obj" data-id="${esc(o.id)}">
    <strong class="og-weight">${esc(o.poids)} %</strong>
    <span><strong>${esc(o.libelle)}</strong><small>${esc(o.indicateur)} · échéance ${fmt(o.echeance)}${o.entretien_id ? '' : ' · ajouté en cours d’année'}</small></span>
    <span><span class="objective-status ${CLASS[o.statut_suivi] || ''}">${esc(o.statut_suivi)}</span>${o.a_valider ? '<span class="og-flag og-flag-validate">À valider</span>' : ''}</span>
    <small class="${stale ? 'og-stale' : 'muted'}">${stale ? 'Sans suivi récent · ' : ''}MAJ ${fmt(o.date_derniere_maj)} · ${esc(author(last))}</small>
    <span class="og-comment">${esc(o.commentaire_suivi || '—')}</span>
    <span class="og-actions">${o.a_valider ? '<button type="button" class="primary" data-validate>Valider</button>' : ''}<button type="button" class="secondary" data-edit>Mettre à jour</button><button type="button" class="text-button" data-history aria-expanded="false">Historique (${(o.historique || []).length})</button></span>
    <div class="ep-objective-edit og-edit" hidden><select aria-label="Nouveau statut">${STATUTS.map(s => `<option ${s === o.statut_suivi ? 'selected' : ''}>${s}</option>`).join('')}</select><input maxlength="1000" placeholder="Commentaire de suivi" aria-label="Commentaire de suivi" value="${esc(o.commentaire_suivi)}"><button type="button" class="secondary" data-save>Enregistrer</button></div>
    <ol class="og-history" hidden>${history || '<li class="muted">Aucune mise à jour.</li>'}</ol>
  </div>`;
}

function filteredMembers() {
  const q = $('objective-search').value.trim().toLocaleLowerCase('fr'), alert = $('objective-alert-filter').value;
  return members.filter(m => m.objectifs.length).filter(m => {
    const s = stats(m);
    if (alert === 'ko' && !s.ko) return false;
    if (alert === 'stale' && !s.stale) return false;
    if (alert === 'valider' && !s.toValidate) return false;
    return !q || `${fullName(m.collaborateur)} ${m.objectifs.map(o => o.libelle).join(' ')}`.toLocaleLowerCase('fr').includes(q);
  }).sort((a, b) => stats(b).ko - stats(a).ko || stats(b).stale - stats(a).stale || fullName(a.collaborateur).localeCompare(fullName(b.collaborateur), 'fr'));
}

function renderList() {
  const list = filteredMembers(), count = members.reduce((n, m) => n + m.objectifs.length, 0);
  $('objective-count').textContent = `${count} objectifs ${year} · ${members.filter(m => m.objectifs.length).length} collaborateurs`;
  $('og-list').innerHTML = list.map(m => {
    const s = stats(m), id = m.collaborateur_id, isOpen = open.has(id);
    const flags = [s.ko && `<span class="og-flag og-flag-ko">${s.ko} non atteint${s.ko > 1 ? 's' : ''}</span>`, s.stale && `<span class="og-flag og-flag-stale">${s.stale} sans suivi &gt; 3 mois</span>`,
      s.toValidate && `<span class="og-flag og-flag-validate">${s.toValidate} à valider</span>`].filter(Boolean).join('') || '<span class="og-flag og-flag-ok">À jour</span>';
    const pctOf = w => s.total ? (100 * w / s.total).toFixed(1) : 0;
    return `<article class="og-person${isOpen ? ' open' : ''}" data-person="${esc(id)}">
      <div class="og-row">
        <span class="person"><span class="initials">${esc(initials(m.collaborateur))}</span><span><strong>${esc(fullName(m.collaborateur))}</strong><small>${m.objectifs.length} objectifs · ${esc(m.collaborateur?.poste || '')}</small></span></span>
        <span class="og-bar" role="img" aria-label="${s.rate} % atteint, ${pctOf(s.failed)} % non atteint"><span class="og-ok" style="width:${pctOf(s.reached)}%"></span><span class="og-run" style="width:${pctOf(s.running)}%"></span><span class="og-ko" style="width:${pctOf(s.failed)}%"></span></span>
        <span class="og-rate"><strong>${s.rate} %</strong><small>atteinte pondérée${s.total !== 100 ? ` · poids ${s.total} %` : ''}</small></span>
        <span class="og-flags">${flags}</span>
        <span class="og-row-actions"><button type="button" class="secondary" data-add>+ Objectif</button><button type="button" class="secondary" data-toggle aria-expanded="${isOpen}">${isOpen ? 'Masquer ▴' : 'Détail ▾'}</button></span>
      </div>
      <div class="og-detail" ${isOpen ? '' : 'hidden'}>${m.objectifs.map(o => objectiveRow(o, m)).join('')}
        ${m.entretien_id ? `<p class="muted small og-source">Objectifs fixés à l’entretien annuel ${year - 1} · <a href="entretien-manager.html?id=${encodeURIComponent(m.entretien_id)}">Ouvrir l’entretien</a></p>` : ''}</div>
    </article>`;
  }).join('') || '<p class="muted og-empty">Aucun collaborateur ne correspond aux filtres.</p>';
  const missing = members.filter(m => !m.objectifs.length);
  $('og-missing').innerHTML = missing.map(m => `<div class="og-missing" data-person="${esc(m.collaborateur_id)}"><span><strong>${esc(fullName(m.collaborateur))}</strong> <span class="muted">· ${esc(m.collaborateur?.poste || '')} · aucun objectif ${year} (${esc(m.raison.toLocaleLowerCase('fr'))})</span></span><button type="button" class="primary" data-add>Fixer des objectifs</button></div>`).join('');
  bindList();
}

function bindList() {
  document.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => { const id = b.closest('[data-person]').dataset.person; open.has(id) ? open.delete(id) : open.add(id); renderList(); });
  document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => openDialog(b.closest('[data-person]').dataset.person));
  document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { const edit = b.closest('.og-obj').querySelector('.og-edit'); edit.hidden = !edit.hidden; if (!edit.hidden) edit.querySelector('select').focus(); });
  document.querySelectorAll('[data-history]').forEach(b => b.onclick = () => { const h = b.closest('.og-obj').querySelector('.og-history'); h.hidden = !h.hidden; b.setAttribute('aria-expanded', String(!h.hidden)); });
  document.querySelectorAll('[data-save]').forEach(b => b.onclick = () => { const row = b.closest('.og-obj'); update(row.dataset.id, row.querySelector('select').value, row.querySelector('input').value, b); });
  document.querySelectorAll('[data-validate]').forEach(b => b.onclick = () => { const row = b.closest('.og-obj'); update(row.dataset.id, 'Atteint', row.querySelector('input').value || 'Atteinte validée par le manager.', b); });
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
  const cell = v => { const t = String(v ?? ''); return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const head = ['Collaborateur', 'Poste', 'Objectif', 'Indicateur', 'Poids (%)', 'Échéance', 'Statut', 'À valider', 'Dernière mise à jour', 'Commentaire de suivi', 'Atteinte pondérée du collaborateur (%)'];
  const lines = members.flatMap(m => m.objectifs.length
    ? m.objectifs.map(o => [fullName(m.collaborateur), m.collaborateur?.poste || '', o.libelle, o.indicateur, o.poids, o.echeance, o.statut_suivi, o.a_valider ? 'oui' : 'non', (o.date_derniere_maj || '').slice(0, 10), o.commentaire_suivi || '', stats(m).rate])
    : [[fullName(m.collaborateur), m.collaborateur?.poste || '', `Aucun objectif ${year}`, m.raison, '', '', '', '', '', '', '']]);
  const csv = '﻿' + [head, ...lines].map(l => l.map(cell).join(';')).join('\r\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `objectifs-equipe-${year}.csv` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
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
    $('team-scope').textContent = `Objectifs ${year} · ${members.length} collaborateurs dans l’équipe`;
    renderKpis(); renderList();
    ['objective-search', 'objective-alert-filter'].forEach(id => $(id).addEventListener('input', renderList));
    $('objective-export').onclick = exportCsv;
    $('og-form').addEventListener('submit', submitObjective);
    $('og-close').onclick = $('og-cancel').onclick = () => $('og-dialog').close();
  } catch (error) { const element = $('objectives-error'); element.textContent = error.message; element.hidden = false; }
}
init();
