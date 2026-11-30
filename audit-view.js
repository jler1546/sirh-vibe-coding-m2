// Journal des modifications (RH) : qui a modifié quoi, quand, et sur qui.
// Affiché dans le widget « Journal des modifications » de l'Administration (seul emplacement).
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dateTime = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
const PERIODS = [['1', 'Aujourd’hui'], ['7', '7 derniers jours'], ['30', '30 derniers jours'], ['all', 'Tout le journal']];
const PAGE = 50;
const TECHNICAL = new Set(['adminUpdatedAt', 'adminUpdatedBy', 'updatedAt', 'updatedBy', 'updated_at', 'created_at']);
const WORDS = { approve: 'validée', approved: 'validée', refuse: 'refusée', reject: 'refusée', rejected: 'refusée', acknowledge: 'prise en compte', cancel: 'annulée', accept: 'acceptée' };
const french = text => String(text || '').replace(/\b(approved|approve|refuse|rejected|reject|acknowledge|cancel|accept)\b/g, w => WORDS[w] || w);
const REVERTIBLE = ['profile-hr-edit', 'profile-update', 'profile-revert', 'alert-decision-reviewed'];
const canRevert = entry => REVERTIBLE.includes(entry.type) && entry.targetId && !entry.revertedBy && (entry.changes || []).some(c => !TECHNICAL.has(c.field));
const ROLE_COLUMNS = [['COLLABORATEUR', 'Collaborateur'], ['MANAGER', 'Manager'], ['RH_ADMIN', 'Administrateur RH']];

// Chaque affichage (onglet du Tableau de bord, widget de l'Administration) garde ses propres filtres et données.
const DEFAULT_STATE = { period: '30', module: '', role: '', search: '', demo: true, page: 0 };
const views = new WeakMap();
const viewOf = container => {
  if (!views.has(container)) views.set(container, { state: { ...DEFAULT_STATE }, journal: null, options: {} });
  return views.get(container);
};

async function load(view) {
  const res = await fetch('/api/core/journal', { cache: 'no-store' });
  if (!res.ok) throw new Error(res.status === 403 ? 'Journal réservé aux RH.' : 'Journal indisponible.');
  view.journal = await res.json();
}

function filtered({ state, journal }) {
  const since = state.period === 'all' ? null : Date.now() - Number(state.period) * 86400000;
  const term = state.search.trim().toLocaleLowerCase('fr');
  return journal.entries.filter(e => (!since || Date.parse(e.at) >= since)
    && (!state.module || e.module === state.module)
    && (!state.role || e.actorRole === state.role)
    && (state.demo || !e.demo)
    && (!term || [e.actorName, e.targetName, e.label, e.summary, ...(e.changes || []).flatMap(c => [c.label, c.before, c.after, c.personName])]
      .some(v => String(v || '').toLocaleLowerCase('fr').includes(term))));
}

function changesHtml(entry) {
  const all = (entry.changes || []).filter(c => !TECHNICAL.has(c.field));
  const list = all.slice(0, 12).map(c => `<li>${c.personName ? `<b>${esc(c.personName)}</b> · ` : ''}${esc(c.label)} : <span class="audit-before">${esc(c.before)}</span> → <span class="audit-after">${esc(c.after)}</span></li>`).join('');
  const more = all.length > 12 ? `<li class="muted">… et ${all.length - 12} autre(s) champ(s)</li>` : '';
  const count = entry.affectedCount > 1 ? `<p class="muted small">${entry.affectedCount} dossiers concernés</p>` : '';
  const reverted = entry.revertedBy ? `<p class="fiche-history-reverted">Annulée le ${esc(dateTime(entry.revertedBy.at))} par ${esc(entry.revertedBy.actorName || '—')}</p>` : '';
  const revert = canRevert(entry) ? `<button type="button" class="revert-button" data-audit-revert="${esc(entry.id || entry.at)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>${entry.type === 'profile-revert' ? 'Rétablir cette modification' : entry.type === 'alert-decision-reviewed' ? 'Annuler cette décision' : 'Annuler cette modification'}</button>` : '';
  return `${entry.summary ? `<p>${esc(french(entry.summary))}</p>` : ''}${list || more ? `<ul class="audit-changes">${list}${more}</ul>` : ''}${count}${reverted}${revert}`;
}

function csv({ journal }, entries) {
  const cell = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [['Date', 'Auteur', 'Profil', 'En tant que (proxy)', 'Démo', 'Module', 'Modification', 'Personne concernée', 'Détail', 'Champs modifiés']];
  for (const e of entries) rows.push([dateTime(e.at), e.actorName, journal.roles[e.actorRole] || e.actorRole || '', e.proxyFor?.name || '', e.demo ? 'Oui' : 'Non', e.module, e.label, e.targetName || (e.affectedCount > 1 ? `${e.affectedCount} dossiers` : ''), french(e.summary),
    (e.changes || []).filter(c => !TECHNICAL.has(c.field)).map(c => `${c.personName ? c.personName + ' · ' : ''}${c.label} : ${c.before} → ${c.after}`).join(' | ')]);
  return '﻿' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}

function render(container) {
  const view = viewOf(container), { journal, state } = view;
  const entries = filtered(view);
  const pages = Math.max(1, Math.ceil(entries.length / PAGE));
  state.page = Math.min(state.page, pages - 1);
  const shown = entries.slice(state.page * PAGE, state.page * PAGE + PAGE);
  const modules = [...new Set(journal.catalogue.map(t => t.module))];
  const authors = new Set(entries.map(e => e.actorId)).size;
  const people = new Set(entries.flatMap(e => e.targetId ? [e.targetId] : (e.changes || []).map(c => c.personId)).filter(Boolean)).size;
  const fields = entries.reduce((s, e) => s + (e.changes || []).filter(c => !TECHNICAL.has(c.field)).length, 0);
  const option = (value, label, current) => `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;
  container.innerHTML = `
    <section class="card chart-card audit-card">
      <div class="audit-head">${view.options.embedded ? '<span></span>' : '<h3>Journal des modifications</h3>'}
        <div class="audit-actions"><button type="button" class="secondary" data-audit="refresh">Actualiser</button><button type="button" class="secondary" data-audit="export">Exporter (CSV)</button></div></div>
      <p class="muted small">Chaque modification réussie est enregistrée : auteur, date, personne concernée et, pour les dossiers, la valeur avant et après. Les consultations ne sont pas journalisées. Une modification de fiche peut être annulée : elle reste visible, marquée « Annulée », et l’annulation est elle-même tracée.</p>
      <div class="audit-filters">
        <label>Période<select data-audit-filter="period">${PERIODS.map(([v, l]) => option(v, l, state.period)).join('')}</select></label>
        <label>Module<select data-audit-filter="module">${option('', 'Tous les modules', state.module)}${modules.map(m => option(m, m, state.module)).join('')}</select></label>
        <label>Profil de l’auteur<select data-audit-filter="role">${option('', 'Tous les profils', state.role)}${Object.entries(journal.roles).map(([v, l]) => option(v, l, state.role)).join('')}</select></label>
        <label class="audit-search">Rechercher<input type="search" data-audit-filter="search" value="${esc(state.search)}" placeholder="Nom, action, champ…"></label>
        <label class="audit-check"><input type="checkbox" data-audit-filter="demo"${state.demo ? ' checked' : ''}> Inclure les actions de démo</label>
      </div>
      <div class="analytics-grid audit-kpis">
        <article class="card stat-block"><h3>Modifications</h3><strong>${entries.length}</strong><p>sur la période filtrée</p></article>
        <article class="card stat-block"><h3>Auteurs</h3><strong>${authors}</strong><p>personnes ayant modifié</p></article>
        <article class="card stat-block"><h3>Personnes concernées</h3><strong>${people}</strong><p>dossiers touchés</p></article>
        <article class="card stat-block"><h3>Champs de dossier modifiés</h3><strong>${fields}</strong><p>valeurs avant → après</p></article>
      </div>
      ${entries.length ? `<div class="table-scroll"><table class="audit-table"><thead><tr><th>Date</th><th>Auteur</th><th>Modification</th><th>Personne concernée</th><th>Détail</th></tr></thead><tbody>
        ${shown.map(e => `<tr><td>${esc(dateTime(e.at))}</td>
          <td><b>${esc(e.actorName || '—')}</b><br><span class="muted small">${esc(journal.roles[e.actorRole] || e.actorRole || '')}${e.proxyFor ? ` · en tant que ${esc(e.proxyFor.name)}` : ''}</span>${e.demo ? ' <span class="status status-planned">Démo</span>' : ''}</td>
          <td>${esc(e.label)}<br><span class="muted small">${esc(e.module)}</span></td>
          <td>${esc(e.targetName || (e.affectedCount > 1 ? `${e.affectedCount} dossiers` : '—'))}</td>
          <td class="audit-detail">${changesHtml(e) || '<span class="muted">—</span>'}</td></tr>`).join('')}
      </tbody></table></div>
      ${pages > 1 ? `<div class="audit-pager"><button type="button" class="secondary" data-audit="prev"${state.page ? '' : ' disabled'}>Précédent</button><span>Page ${state.page + 1} / ${pages}</span><button type="button" class="secondary" data-audit="next"${state.page < pages - 1 ? '' : ' disabled'}>Suivant</button></div>` : ''}`
      : '<p class="bi-empty" role="status">Aucune modification sur cette période. Les modifications apparaîtront ici dès qu’un utilisateur enregistrera un changement.</p>'}
    </section>
    <details class="card chart-card audit-catalogue">
      <summary><h3>Modifications suivies et droits par profil</h3></summary>
      <p class="muted small">Liste de toutes les modifications possibles dans Synapse 360 et des profils autorisés à les faire (droits vérifiés par le serveur). Un manager agit sur son équipe, un collaborateur sur ses propres données.</p>
      <div class="table-scroll"><table class="audit-table"><thead><tr><th>Module</th><th>Modification</th>${ROLE_COLUMNS.map(([, l]) => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>
        ${journal.catalogue.map(t => `<tr><td>${esc(t.module)}</td><td>${esc(t.label)}${t.planned ? ' <span class="status status-planned" title="Sera tracé quand les attributions de rôles seront réelles">À venir</span>' : ''}</td>${ROLE_COLUMNS.map(([r]) => `<td class="audit-right">${t.roles.includes(r) ? '<span class="status status-done">Oui</span>' : '<span class="muted">—</span>'}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
    </details>`;
  container.querySelectorAll('[data-audit-filter]').forEach(input => {
    const key = input.dataset.auditFilter;
    input.addEventListener(key === 'search' ? 'input' : 'change', () => {
      view.state = { ...view.state, [key]: input.type === 'checkbox' ? input.checked : input.value, page: 0 };
      render(container);
      if (key === 'search') { const box = container.querySelector('[data-audit-filter="search"]'); box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
    });
  });
  container.querySelector('[data-audit="refresh"]').onclick = () => renderAuditJournal(container, view.options);
  container.querySelector('[data-audit="export"]').onclick = () => {
    const url = URL.createObjectURL(new Blob([csv(view, filtered(view))], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `journal-modifications-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  container.querySelectorAll('[data-audit-revert]').forEach(button => button.addEventListener('click', async () => {
    const entry = journal.entries.find(e => (e.id || e.at) === button.dataset.auditRevert);
    if (!entry) return;
    const detail = (entry.changes || []).filter(c => !TECHNICAL.has(c.field)).map(c => `• ${c.label} : ${c.after} → ${c.before}`).join('\n');
    const question = entry.type === 'alert-decision-reviewed'
      ? `Annuler cette décision pour ${entry.targetName || entry.targetId} ? La fiche revient aux valeurs précédentes et l’échéance redevient « à décider ».`
      : `Annuler cette modification de la fiche de ${entry.targetName || entry.targetId} et revenir aux valeurs précédentes ?`;
    if (!confirm(`${question}\n\n${detail}\n\nL’annulation sera tracée dans le journal.`)) return;
    button.disabled = true;
    try {
      const res = await fetch('/api/core/person/revert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ empId: entry.targetId, entryId: entry.id || entry.at }) });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || `Annulation impossible (réponse du serveur : ${res.status}).`);
      await new Promise(resolve => setTimeout(resolve, 300)); // le journal s'écrit juste après la réponse
      await renderAuditJournal(container, view.options);
    } catch (error) { button.disabled = false; alert(error.message); }
  }));
  container.querySelector('[data-audit="prev"]')?.addEventListener('click', () => { state.page--; render(container); });
  container.querySelector('[data-audit="next"]')?.addEventListener('click', () => { state.page++; render(container); });
}

/**
 * Charge et affiche le journal dans `container` (onglet du Tableau de bord ou widget de l'Administration).
 * `embedded` : le titre est déjà porté par la carte qui l'accueille.
 */
export async function renderAuditJournal(container, { embedded = false, filter = null } = {}) {
  if (!container) return;
  const view = viewOf(container);
  view.options = { embedded };
  // `filter` : préréglage des filtres (ex. { module: 'Organisation et postes' } depuis un lien « Voir dans le journal »).
  if (filter) view.state = { ...view.state, ...filter, page: 0 };
  if (!view.journal) container.innerHTML = '<p class="card bi-empty" role="status">Chargement du journal…</p>';
  try { await load(view); render(container); }
  catch (error) { container.innerHTML = `<p class="card bi-empty" role="status">${esc(error.message)}</p>`; }
}
