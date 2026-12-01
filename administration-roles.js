// Rôles, droits et habilitations (travail de Marie), affiché comme widget de la page Administration.
// Logique et données inchangées : seul le point de montage (mountRolesWidget) remplace l'ancienne page.
import { adminAlert, adminChip, adminStatus, escapeAdmin } from './administration-ui.js';
import { ROLES_MARKUP } from './administration-roles-markup.js';
import { demoPeople, rights, roleLabels, simulateRight } from './administration-roles-simulation.js';
import { matrix } from './administration-roles-matrix.js';

let scope = null;
const $ = selector => scope.querySelector(selector);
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
let technical = false;
let demo = false;
const stateKey = 'synapse:roles-demo';
const defaultState = { grants: {}, managerScope: 'Équipe', request: { role: 'COMEX', person: 'Alex Moreau', reason: 'Suivi des indicateurs trimestriels', status: 'En attente' }, review: { advice: '', decision: '' } };
function readState() {
  try { return JSON.parse(sessionStorage.getItem(stateKey)) || structuredClone(defaultState); }
  catch { return structuredClone(defaultState); }
}
let state = structuredClone(defaultState);
function saveState() {
  try { sessionStorage.setItem(stateKey, JSON.stringify(state)); } catch {}
}

function renderMatrix() {
  const module = $('#adm-role-module').value;
  const changed = managerScope !== 'Équipe';
  $('#adm-role-detail').textContent = roles[roleIndex][5];
  $('#adm-role-reset').hidden = !demo || !technical || !changed;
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
      const content = demo && technical && editable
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
      state.managerScope = managerScope;
      saveState();
      renderMatrix();
      renderTest();
      $('#adm-manager-scope').focus();
    };
  }
}

function renderTest() {
  const selected = demoPeople[$('#adm-test-person').value];
  const activeRoles = new Set(selected.roles);
  for (const role of state.grants?.[selected.name] || []) activeRoles.add(roleLabels.indexOf(role));
  if (selected.name === 'Léa Dubois' && state.review.decision === 'Révoquer') activeRoles.delete(3);
  const person = { ...selected, roles: [...activeRoles] };
  const right = rights[$('#adm-role-test').value];
  const result = simulateRight(person, right, managerScope);
  $('#adm-test-roles').textContent = person.roles.map(index => roleLabels[index]).join(' · ') || 'Compte à venir';
  const root = $('#adm-role-result');
  if (result.activation) {
    root.innerHTML = adminAlert('info', '–', 'Non · Aucun droit avant le ' + result.activation);
  } else if (!result.grants.length) {
    root.innerHTML = adminAlert('info', '–', 'Non · Aucun de ses rôles ne donne ce droit.') +
      (result.grantors.length ? '<p>Rôles qui donnent ce droit : ' + result.grantors.map(escapeAdmin).join(', ') + '.</p>' : '');
  } else {
    root.innerHTML = adminAlert('success', '✓', 'Oui · ' + right.name) + '<ul>' + result.grants.map(({ scope, role, team }) =>
      '<li>' + escapeAdmin(scope + ' · ' + role + (team.length ? ' · ' + team.join(', ') : '') +
        (scope === 'Agrégé' ? ' · anonymisé, à partir de cinq personnes' : '')) + '</li>').join('') + '</ul>';
  }
}

function renderRequests() {
  const root = $('#adm-request-state');
  const request = state.request;
  const outcome = request.status === 'Validée' ? 'imported' : request.status === 'Refusée' ? 'rejected' : 'neutral';
  root.innerHTML = `<div><strong>${escapeAdmin(request.person)} · ${escapeAdmin(request.role)}</strong>
    <p class="adm-help">${escapeAdmin(request.reason)}</p>
    ${adminStatus(outcome, { imported: '✓', rejected: '×', neutral: '–' }[outcome], request.status)}</div>`;
  if (!demo) return;
  if (technical) {
    if (request.status === 'En attente') root.insertAdjacentHTML('beforeend', `<form id="adm-demo-request" class="adm-stack">
      <label>Motif du refus <input name="refusal"></label>
      <div class="adm-row"><button class="adm-primary" type="submit" value="Validée">Simuler la validation</button>
      <button type="submit" value="Refusée">Simuler le refus</button></div></form>`);
  } else {
    root.insertAdjacentHTML('beforeend', `<form id="adm-demo-request" class="adm-stack">
      <h3>Demander un rôle sensible</h3><label>Bénéficiaire <select name="person"><option>Alex Moreau</option><option>Camille Martin</option></select></label>
      <label>Rôle <select name="role"><option>Administrateur RH</option><option>COMEX</option><option>Administrateur SIRH</option></select></label>
      <label>Motif <textarea required name="reason"></textarea></label><div><button class="adm-primary">Envoyer la demande de test</button></div></form>`);
  }
  const form = $('#adm-demo-request');
  form?.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(form);
    const person = technical ? request.person : fields.get('person');
    const role = technical ? request.role : fields.get('role');
    const incompatible = { 'Administrateur RH': 'Administrateur SIRH', 'Administrateur SIRH': 'Administrateur RH' }[role];
    const conflicting = (state.grants?.[person] || []).includes(incompatible);
    if (conflicting && (!technical || event.submitter.value === 'Validée')) {
      root.querySelector('[role=alert]')?.remove();
      root.insertAdjacentHTML('afterbegin', adminAlert('error', '×', 'Le cumul Administrateur RH et Administrateur SIRH est interdit.'));
      return;
    }
    if (technical) {
      const status = event.submitter.value;
      if (status === 'Refusée' && !fields.get('refusal').trim()) {
        form.elements.refusal.setCustomValidity('Renseignez le motif du refus.');
        form.elements.refusal.reportValidity();
        form.elements.refusal.oninput = () => form.elements.refusal.setCustomValidity('');
        return;
      }
      if (status === 'Validée') {
        state.grants ??= {};
        state.grants[person] = [...new Set([...(state.grants[person] || []), role])];
      }
      state.request = { ...request, status, reason: status === 'Refusée' ? fields.get('refusal').trim() : request.reason };
    } else {
      state.request = { person: fields.get('person'), role: fields.get('role'), reason: fields.get('reason').trim(), status: 'En attente' };
    }
    saveState();
    renderRequests();
    renderTest();
  });
}

function renderView() {
  $('#adm-role-access').innerHTML = adminStatus('imported', '✓', technical ? 'Valider les demandes et les revues dans la démo' : 'Consulter, demander un rôle et rendre un avis') +
    adminStatus('neutral', '–', technical ? 'Demande de rôle réservée au RRH' : 'Édition des périmètres réservée au SIRH');
  const title = technical ? 'Attributions' : 'Demande et test';
  $('#adm-assign-title').textContent = title;
  $('#adm-assign-anchor span').textContent = title;
  $('#adm-technical-rules').hidden = !technical;
  $('#adm-request-title').textContent = technical ? 'Demandes à valider' : 'Suivi de mes demandes';
  renderMatrix();
  renderTest();
  renderRequests();
}

let tabs = [];
function activateTab(tab) {
  tabs.forEach(item => {
    item.setAttribute('aria-selected', String(item === tab));
    item.tabIndex = item === tab ? 0 : -1;
  });
  const panel = $('#adm-review-panel');
  panel.setAttribute('aria-labelledby', tab.id);
  const period = tab.id.split('-').at(-1);
  if (period === 'current') {
    const { advice, decision, reason } = state.review;
    panel.innerHTML = adminAlert('warning', '!', 'Échéance le 30 novembre · Les accès sans validation restent actifs.') +
      `<div class="adm-grid" data-columns><label>① Avis RH · ${Number(Boolean(advice))} sur 1 <progress value="${Number(Boolean(advice))}" max="1"></progress></label>
      <label>② Validations SIRH · ${Number(Boolean(decision))} sur 1 <progress data-step="technical" value="${Number(Boolean(decision))}" max="1"></progress></label></div>
      <div class="adm-block adm-subcard"><h3>Léa Dubois · COMEX</h3><p>① Avis RH · ${escapeAdmin(advice || 'En attente')}</p>
      <p>② Validation SIRH · ${escapeAdmin(decision || (advice ? 'À valider' : 'En attente de l’avis RH'))}</p>
      ${reason ? '<p>Motif : ' + escapeAdmin(reason) + '</p>' : ''}
      ${demo && !decision && (!technical || advice) ? `<form id="adm-demo-review" class="adm-stack">
      ${technical ? '<label>Motif si la décision diffère de l’avis <input name="reason"></label>' : ''}
      <div class="adm-row"><button type="submit" value="Conserver">${technical ? 'Conserver le rôle' : 'Conserver'}</button>
      <button type="submit" value="Révoquer">${technical ? 'Retirer le rôle' : 'Révoquer'}</button></div></form>` : ''}</div>`;
    const form = panel.querySelector('#adm-demo-review');
    form?.addEventListener('submit', event => {
      event.preventDefault();
      const choice = event.submitter.value;
      if (technical) {
        const input = form.elements.reason;
        if (choice !== advice && !input.value.trim()) {
          input.setCustomValidity('Renseignez le motif de la décision.');
          input.reportValidity();
          input.oninput = () => input.setCustomValidity('');
          return;
        }
        state.review.decision = choice;
        state.review.reason = input.value.trim();
      } else state.review.advice = choice;
      saveState();
      activateTab(tab);
      renderTest();
      tab.focus();
    });
  } else if (period === 'past') {
    panel.innerHTML = adminStatus('warning', '!', '1 anomalie à traiter') + '<p>T3 2026 · 1 accès conservé</p>';
  } else {
    panel.textContent = 'Lancement le 16 février 2027 · Aperçu des accès sensibles actifs.';
  }
}
/** Monte le widget dans `host` ; `context` = contexte de session (/api/core/context). */
export function mountRolesWidget(host, context = {}) {
  host.innerHTML = ROLES_MARKUP;
  scope = host;
  tabs = [...host.querySelectorAll('[role=tab]')];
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
  $('#adm-test-person').replaceChildren(...demoPeople.map((person, index) => new Option(person.name, index)));
  $('#adm-test-person').onchange = renderTest;
  $('#adm-role-test').replaceChildren(...rights.map((right, index) => new Option(right.name, index)));
  $('#adm-role-test').value = String(rights.findIndex(right => right.name === 'Matrice 9-box'));
  $('#adm-role-test').onchange = renderTest;
  $('#adm-role-reset').onclick = () => {
    managerScope = 'Équipe';
    state.managerScope = managerScope;
    saveState();
    renderView();
    ($('#adm-manager-scope') || $('#adm-role-module')).focus();
  };
  try {
    technical = context.role === 'SIRH_ADMIN';
    demo = context.demo === true;
    if (demo) state = readState();
    managerScope = state.managerScope === 'Entreprise' ? 'Entreprise' : 'Équipe';
    renderView();
    activateTab(tabs[1]);
    $('#adm-roles-content').inert = false;
  } catch (error) {
    $('#adm-role-access').innerHTML = adminAlert('error', '×', error.message);
    $('#adm-roles-content').inert = false;
  }
}
