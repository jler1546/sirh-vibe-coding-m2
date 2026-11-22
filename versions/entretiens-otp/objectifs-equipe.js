// objectifs-equipe.js — Objectifs de l'année de l'équipe (CDC §7.4), données réelles et mise à jour.
import { renderNavigation } from './navigation.js';

const $ = id => document.getElementById(id);
const STATUTS = ['Non démarré', 'En cours', 'Atteint', 'Non atteint'];
const CLASS = { 'Non démarré': 'objective-risk', 'En cours': 'objective-on-track', 'Atteint': 'objective-done', 'Non atteint': 'objective-late' };
let objectives = [], today = '', year = '';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fullName = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '';
const initials = p => p ? `${p.prenom?.[0] || ''}${p.nom?.[0] || ''}`.toUpperCase() : '?';
const fmt = d => d ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const overdue = o => o.echeance && o.echeance < today && !['Atteint', 'Non atteint'].includes(o.statut_suivi);

function filtered() {
  const q = $('objective-search').value.trim().toLocaleLowerCase('fr'), who = $('employee-filter').value, st = $('objective-status-filter').value;
  return objectives.filter(o => (!q || `${o.libelle} ${fullName(o.collaborateur)}`.toLocaleLowerCase('fr').includes(q)) && (!who || o.collaborateur_id === who)
    && (!st || (st === 'echeance' ? overdue(o) : o.statut_suivi === st)));
}

function renderKpis() {
  const count = s => objectives.filter(o => o.statut_suivi === s).length;
  const done = count('Atteint'), total = objectives.length, rate = total ? Math.round(100 * done / total) : 0;
  $('objective-kpis').innerHTML = [
    ['Objectifs de l’année', total, `Répartis entre ${new Set(objectives.map(o => o.collaborateur_id)).size} collaborateurs`, ''],
    ['En cours', count('En cours'), `${count('Non démarré')} non démarrés`, 'progress'],
    ['Échéance dépassée', objectives.filter(overdue).length, 'Sans statut final à l’échéance', 'danger'],
    ['Objectifs atteints', `${rate} %`, `${done} sur ${total} · ${count('Non atteint')} non atteints`, 'rate']
  ].map(([label, value, note, tone]) => `<article class="card interview-kpi ${tone}"><span>${label}</span><strong>${esc(value)}</strong>${tone === 'rate' ? `<i class="progress-track"><b style="width:${rate}%"></b></i>` : ''}<small>${esc(note)}</small></article>`).join('');
}

function renderRows() {
  const rows = filtered();
  $('objective-count').textContent = `${objectives.length} objectifs ${year}`;
  $('objective-summary').textContent = rows.length ? `${rows.length} objectif${rows.length > 1 ? 's' : ''} affiché${rows.length > 1 ? 's' : ''}` : 'Aucun objectif trouvé';
  $('objective-rows').innerHTML = rows.map(o => {
    const last = o.historique?.at(-1);
    return `<tr data-id="${esc(o.id)}"><td><strong>${esc(o.libelle)}</strong><small>${esc(o.indicateur)}</small></td>
      <td><div class="person"><span class="initials">${esc(initials(o.collaborateur))}</span>${esc(fullName(o.collaborateur))}</div></td>
      <td>${o.poids} %</td><td>${fmt(o.echeance)}${overdue(o) ? '<br><small class="ep-ko">Échéance dépassée</small>' : ''}</td>
      <td><span class="objective-status ${CLASS[o.statut_suivi] || ''}">${esc(o.statut_suivi)}</span>
        <div class="ep-objective-edit"><select aria-label="Nouveau statut">${STATUTS.map(s => `<option ${s === o.statut_suivi ? 'selected' : ''}>${s}</option>`).join('')}</select><input maxlength="1000" placeholder="Commentaire de suivi" aria-label="Commentaire de suivi" value="${esc(o.commentaire_suivi)}"><button type="button" class="secondary">Mettre à jour</button></div>
        <div class="ep-history">${last ? `Dernière mise à jour le ${fmt(o.date_derniere_maj)} (${last.auteur_role === 'COLLABORATEUR' ? 'collaborateur' : 'manager'}) · ${o.historique.length} mise${o.historique.length > 1 ? 's' : ''} à jour` : 'Aucune mise à jour'}</div></td></tr>`;
  }).join('') || '<tr><td colspan="5" class="muted">Aucun objectif ne correspond aux filtres.</td></tr>';
  document.querySelectorAll('#objective-rows tr[data-id] button').forEach(button => button.onclick = () => update(button.closest('tr')));
}

async function update(row) {
  const button = row.querySelector('button');
  button.disabled = true;
  try {
    const res = await fetch('/api/ep/objectif', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: row.dataset.id, statut_suivi: row.querySelector('select').value, commentaire_suivi: row.querySelector('input').value }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Mise à jour impossible.');
    Object.assign(objectives.find(o => o.id === row.dataset.id), data);
    renderKpis(); renderRows(); renderPriorities();
  } catch (error) { alert(error.message); button.disabled = false; }
}

function renderPriorities() {
  const groups = [['echeance', 'Échéances dépassées', 'Statuer sur l’objectif avec le collaborateur', objectives.filter(overdue).length],
    ['Non démarré', 'Objectifs non démarrés', 'Identifier les freins et les besoins', objectives.filter(o => o.statut_suivi === 'Non démarré').length],
    ['Non atteint', 'Objectifs non atteints', 'Préparer le prochain entretien', objectives.filter(o => o.statut_suivi === 'Non atteint').length]];
  $('objective-priorities').innerHTML = groups.map(([status, title, note, count]) => `<button type="button" class="priority-item" data-objective-priority="${esc(status)}"><span class="priority-count">${String(count).padStart(2, '0')}</span><span><strong>${title}</strong><small>${note}</small><em>Voir les objectifs →</em></span></button>`).join('');
  document.querySelectorAll('[data-objective-priority]').forEach(button => button.addEventListener('click', () => { $('objective-status-filter').value = button.dataset.objectivePriority; renderRows(); document.querySelector('.objective-list-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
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
    // Compatibilité avec l'API de la branche d'Anaïs : objectifs regroupés par membre de l'équipe (« membres »).
    objectives = data.objectifs ?? (data.membres || []).flatMap(m => (m.objectifs || []).map(o => ({ ...o, collaborateur_id: m.collaborateur_id, collaborateur: o.collaborateur || m.collaborateur }))); year = data.annee; today = new Date().toISOString().slice(0, 10);
    $('team-scope').textContent = `Objectifs ${year} · fixés à l’entretien annuel ${year - 1}`;
    const people = [...new Map(objectives.map(o => [o.collaborateur_id, o.collaborateur])).entries()].sort((a, b) => fullName(a[1]).localeCompare(fullName(b[1]), 'fr'));
    for (const [id, p] of people) $('employee-filter').add(new Option(fullName(p), id));
    renderKpis(); renderRows(); renderPriorities();
    ['objective-search', 'employee-filter', 'objective-status-filter'].forEach(id => $(id).addEventListener('input', renderRows));
  } catch (error) { const element = $('objectives-error'); element.textContent = error.message; element.hidden = false; }
}

init();
