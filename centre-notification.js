import { renderNavigation } from './navigation.js';

const iconPaths = {
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 4v3"/>',
  document: '<path d="M14 2H5v20h14V7zM14 2v5h5M8 11h8m-8 4h8m-8 4h4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  users: '<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M19 13a6 6 0 0 1 3 5v3"/>',
};
function icon(name) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.document}</svg>`; }
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });

const escape = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let ALL_ALERTS = null;
let FILTERS = { type: 'all', urgence: 'all' };

const TABLE_DEFS = [
  { key: 'finContrat', id: 'table-fin-contrat' },
  { key: 'periodeEssai', id: 'table-periode-essai' },
  { key: 'anciennete', id: 'table-anciennete' },
];

function detailsLabel(alert) {
  const d = alert.details;
  if (!d) return '';
  if (d.jalonFranchi) return `${escape(d.typeContrat || '')} · ${escape(d.jalonFranchi)}`;
  if (d.dureeMois) return `${escape(d.categorie || '')} · ${d.dureeMois} mois`;
  if (d.palierAnnees) return `${d.palierAnnees} an${d.palierAnnees > 1 ? 's' : ''}`;
  return '';
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function filterAlerts(alerts) {
  return alerts.filter(a => FILTERS.urgence === 'all' || a.urgence === FILTERS.urgence);
}

function renderTables() {
  for (const { key, id } of TABLE_DEFS) {
    const section = document.getElementById(id);
    const visible = FILTERS.type === 'all' || FILTERS.type === key;
    section.hidden = !visible;
    if (!visible) continue;
    const alerts = filterAlerts(ALL_ALERTS[key] || []);
    section.querySelector('.count').textContent = `${alerts.length} alerte${alerts.length > 1 ? 's' : ''}`;
    const tbody = section.querySelector('tbody');
    if (!alerts.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="notification-empty">Aucune alerte active dans cette catégorie.</td></tr>';
      continue;
    }
    tbody.innerHTML = alerts.map(a => {
      const initials = ((a.prenom[0] || '') + (a.nom[0] || '')).toUpperCase();
      const dotClass = a.urgence === 'rouge' ? 'red' : a.urgence === 'orange' ? 'orange' : 'green';
      return `<tr>
        <td><span class="person"><span class="initials">${escape(initials)}</span>${escape(a.prenom)} ${escape(a.nom)}</span></td>
        <td>${escape(a.poste)}</td>
        <td>${escape(a.equipe)}</td>
        <td>${escape(formatDate(a.dateEcheance))}</td>
        <td><span class="urg-badge ${a.urgence}"><span class="urg-dot ${dotClass}"></span>${a.joursRestants} j</span></td>
        <td>${detailsLabel(a)}</td>
      </tr>`;
    }).join('');
  }
}

async function init() {
  try {
    const ctxRes = await fetch('/api/core/context', { cache: 'no-store' });
    if (ctxRes.status === 401) { window.location.replace('index.html'); return; }
    if (!ctxRes.ok) throw new Error('Contexte indisponible');
    const ctx = await ctxRes.json();
    if (!['RH_ADMIN', 'MANAGER'].includes(ctx.role)) { window.location.replace('accueil.html'); return; }

    const connected = ctx.collaborateurs.find(p => p.id === ctx.connectedUserId);
    renderNavigation('notifications', connected?.role, ctx);

    const roleEl = document.getElementById('user-role');
    if (ctx.role === 'RH_ADMIN') roleEl.textContent = 'RH_ADMIN · toutes les équipes';
    else roleEl.textContent = `MANAGER · ${connected?.libelle_service || connected?.code_service || 'mon équipe'}`;

    const banner = document.getElementById('manager-banner');
    if (ctx.role === 'MANAGER') {
      banner.hidden = false;
      const team = connected?.libelle_service || connected?.code_service || 'votre équipe';
      banner.querySelector('.banner-text').textContent = `Vue MANAGER — seules les alertes de votre équipe (${team}) sont affichées.`;
    }

    const alertRes = await fetch('/api/alertes', { cache: 'no-store' });
    if (!alertRes.ok) throw new Error('Alertes indisponibles');
    ALL_ALERTS = await alertRes.json();

    const redCount = ALL_ALERTS.compteurs?.rouge || 0;
    const badge = document.getElementById('bell-badge');
    if (redCount > 0) {
      badge.textContent = redCount;
      badge.hidden = false;
      document.getElementById('bell-button').setAttribute('aria-label', `${redCount} alerte${redCount > 1 ? 's' : ''} rouge${redCount > 1 ? 's' : ''}`);
    }

    const dateStr = ALL_ALERTS.dateCalcul || new Date().toISOString().slice(0, 10);
    const [y, m, d] = dateStr.split('-');
    document.getElementById('subtitle-date').textContent = `${d}/${m}/${y}`;

    renderTables();

    document.getElementById('filter-type').addEventListener('change', e => { FILTERS.type = e.target.value; renderTables(); });
    document.getElementById('filter-urgence').addEventListener('change', e => { FILTERS.urgence = e.target.value; renderTables(); });
    document.getElementById('reset-filters').addEventListener('click', () => {
      FILTERS = { type: 'all', urgence: 'all' };
      document.getElementById('filter-type').value = 'all';
      document.getElementById('filter-urgence').value = 'all';
      renderTables();
    });
  } catch (err) {
    console.error(err);
    document.getElementById('load-error').hidden = false;
  }
}

init();
