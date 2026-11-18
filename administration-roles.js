import { adminAlert, adminChip, adminContext, adminStatus, escapeAdmin, mountAdminChrome } from './administration-ui.js';
import { matrix } from './administration-roles-matrix.js';

const $ = selector => document.querySelector(selector);
const roles = [
  ['collaborator', 'Collaborateur', 'Auto · contrat', 'Standard', 251, 'Accès à ses propres données selon le contrat.'],
  ['manager', 'Manager', 'Auto · id_manager', 'Standard', 39, 'Accès aux collaborateurs directement rattachés.'],
  ['rh', 'Administrateur RH', 'Sur demande RRH', 'Sensible', 4, 'Données RH de l’entreprise.'],
  ['comex', 'COMEX', 'Sur demande RRH', 'Sensible', 3, 'Indicateurs agrégés et anonymisés. Tout groupe de moins de cinq personnes est masqué.'],
  ['sirh', 'Administrateur SIRH', 'Sur demande RRH', 'Critique', 2, 'Paramétrage technique, accès et audit.']
];
const scopes = { Entreprise: 'company', Équipe: 'team', Soi: 'self', Agrégé: 'aggregate', Demande: 'request', Valide: 'approve', Auto: 'auto' };
let roleIndex = 1;
let managerScope = 'Équipe';

function renderMatrix() {
  const technical = $('#adm-role-view').value === 'sirh';
  const module = $('#adm-role-module').value;
  const changed = managerScope !== 'Équipe';
  $('#adm-role-detail').textContent = roles[roleIndex][5];
  $('#adm-role-reset').hidden = !technical || !changed;
  $('#adm-role-cards').querySelectorAll('button').forEach((button, index) => button.setAttribute('aria-pressed', String(index === roleIndex)));
  $('#adm-role-warning').innerHTML = changed ? adminAlert('warning', '!', 'Élargissement sur une donnée sensible · Manager · Matrice 9-box · Équipe → Entreprise') : '';
  const highlight = index => index === roleIndex ? 'adm-role-selected' : '';
  $('#adm-role-head').innerHTML = '<tr><th scope="col">Droit</th>' + roles.map((role, index) => `<th scope="col" class="${highlight(index)}">${escapeAdmin(role[1])}</th>`).join('') + '</tr>';
  $('#adm-role-body').innerHTML = matrix[module].map(([name, ...values]) => {
    const label = name.replace(' **[sensible]**', '');
    const sensitive = label !== name ? '<br>' + adminChip('aggregate', 'Donnée sensible') : '';
    const cells = values.map((value, index) => {
      const editable = index === 1 && label === 'Matrice 9-box';
      const selected = editable ? managerScope : value;
      const content = technical && editable
        ? `<select id="adm-manager-scope" aria-label="Périmètre Manager pour la matrice 9-box"><option>Équipe</option><option>Entreprise</option></select>`
        : adminChip(scopes[selected] || 'none', selected === 'Auto' ? 'Automatique' : selected);
      return `<td class="${highlight(index)} ${editable && changed ? 'adm-changed' : ''}">${content}${editable && changed ? '<br><small>! défaut : Équipe</small>' : ''}</td>`;
    });
    return `<tr><th scope="row">${escapeAdmin(label)}${sensitive}</th>${cells.join('')}</tr>`;
  }).join('');
  const manager = $('#adm-manager-scope');
  if (manager) {
    manager.value = managerScope;
    manager.onchange = () => {
      managerScope = manager.value;
      renderMatrix();
      renderTest();
      $('#adm-manager-scope').focus();
    };
  }
}

function renderTest() {
  const scope = $('#adm-role-test').selectedIndex === 0 ? managerScope : 'Équipe';
  $('#adm-role-result').innerHTML = adminAlert('success', '✓', 'Oui · ' + scope + ' · Manager par rattachement.');
}

function renderView() {
  const technical = $('#adm-role-view').value === 'sirh';
  $('#adm-role-access').innerHTML = adminStatus('imported', '✓', technical ? 'Valider les demandes et les revues' : 'Demander un rôle et rendre un avis') +
    adminStatus('neutral', '—', technical ? 'Demande de rôle réservée au RRH' : 'Édition des périmètres réservée au SIRH');
  $('#adm-assign-title').textContent = technical ? 'Attributions' : 'Demande & test';
  $('#adm-request-title').textContent = technical ? 'Demandes à valider' : 'Suivi de mes demandes';
  $('#adm-request-state').innerHTML = adminStatus('neutral', '–', 'En attente');
  renderMatrix();
  renderTest();
}

const tabs = [...document.querySelectorAll('.admin-scope [role=tab]')];
function activateTab(tab) {
  tabs.forEach(item => {
    item.setAttribute('aria-selected', String(item === tab));
    item.tabIndex = item === tab ? 0 : -1;
  });
  const panel = $('#adm-review-panel');
  panel.setAttribute('aria-labelledby', tab.id);
  const period = tab.id.split('-').at(-1);
  if (period === 'current') {
    panel.innerHTML = adminAlert('warning', '!', 'Échéance le 30 novembre · 2 accès sans validation') +
      '<div class="adm-grid" data-columns><label>① Avis RH · 1 sur 2 <progress value="1" max="2"></progress></label><label>② Validations SIRH · 0 sur 2 <progress data-step="technical" value="0" max="2"></progress></label></div>' +
      '<div class="adm-block adm-subcard"><h3>Léa Dubois · COMEX</h3><p>① Avis RH · Conserver</p><p>② Validation SIRH · En attente</p></div>';
  } else if (period === 'past') {
    panel.innerHTML = adminStatus('warning', '!', '1 anomalie à traiter') + '<p>T3 2026 · 1 accès conservé</p>';
  } else {
    panel.textContent = 'Lancement le 16 février 2027 · Aperçu des accès sensibles actifs.';
  }
}
tabs.forEach((tab, index) => {
  tab.onclick = () => activateTab(tab);
  tab.onkeydown = event => {
    const next = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    activateTab(tabs[next]);
    tabs[next].focus();
  };
});
$('#adm-role-cards').innerHTML = roles.map(([id, name, origin, sensitivity, count], index) =>
  `<button type="button" class="adm-role-choice" data-role="${id}" data-index="${index}"><i class="adm-role-dot" aria-hidden="true"></i><span><strong>${name}</strong><small>${origin} · ${sensitivity}</small><small>${count} comptes</small></span></button>`
).join('');
$('#adm-role-cards').onclick = event => {
  const button = event.target.closest('[data-index]');
  if (!button) return;
  roleIndex = Number(button.dataset.index);
  renderMatrix();
};
$('#adm-role-module').replaceChildren(...Object.keys(matrix).map(module => new Option(module)));
$('#adm-role-module').value = 'C · Entretiens';
$('#adm-role-module').onchange = renderMatrix;
$('#adm-role-view').onchange = renderView;
$('#adm-role-test').onchange = renderTest;
$('#adm-role-reset').onclick = () => {
  managerScope = 'Équipe';
  renderView();
  ($('#adm-manager-scope') || $('#adm-role-module')).focus();
};
mountAdminChrome();
renderView();
activateTab(tabs[1]);
try {
  const context = await adminContext();
  $('#adm-import-link').hidden = context.role !== 'RH_ADMIN';
  if (context.role === 'SIRH_ADMIN') {
    $('#adm-role-view').value = 'sirh';
    $('#adm-role-view').closest('label').hidden = true;
    renderView();
  }
} catch (error) {
  $('#adm-role-access').innerHTML = adminAlert('error', '×', error.message);
}
