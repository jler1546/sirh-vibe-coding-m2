// Mon espace : raccourcis personnalisables, widgets réorganisables sans trou, demandes RH,
// vie d'équipe, CV et avatar. Les parcours existants (congés, attestations, coordonnées) sont réutilisés.
import { icon, fillIcons } from './ui-icons.js';
import { escapeHtml as escape, tr, toast } from './ui-kit.js';

const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
};

/* ---------- Raccourcis selon le rôle ---------- */
// essential : ne peut pas être masqué (écrans indispensables de Mon espace).
export function shortcutCatalog(role, { proxy }) {
  const all = [
    { id: 'demande', icon: 'plus', label: tr('Faire une demande RH', 'Make an HR request'), hint: tr('Question, attestation, dossier, RIB, formation…', 'Question, certificate, file, bank details, training…'), action: 'request', essential: true, mod: 'espace' },
    { id: 'conge', icon: 'calendar', label: tr('Accéder aux absences et télétravail', 'Go to leave and remote work'), hint: tr('Poser un congé, un RTT, du télétravail', 'Request leave, RTT, remote work'), href: 'views/collaborateur.html?demande=conge', mod: 'temps', hidden: proxy },
    { id: 'documents', icon: 'document', label: tr('Mes documents', 'My documents'), hint: tr('Bulletins, contrats, attestations', 'Payslips, contracts, certificates'), action: 'documents', essential: true, mod: 'espace' },
    { id: 'entretiens', icon: 'clipboard', label: role === 'COLLABORATEUR' ? tr('Accéder à mes entretiens', 'Go to my reviews') : tr('Accéder aux entretiens', 'Go to reviews'), hint: role === 'COLLABORATEUR' ? tr('Objectifs et évaluations', 'Goals and assessments') : tr('Les miens et ceux à mener', 'Mine and those to run'), href: 'entretiens.html', mod: 'perf' },
    // Lot 4 : « Mon CV » est déjà un bouton de la carte de bienvenue ; le raccourci reste proposé dans « Personnaliser ».
    { id: 'cv', icon: 'user', label: tr('Mon CV', 'My CV'), hint: tr('Généré depuis mon dossier', 'Built from my file'), action: 'cv', mod: 'espace', optional: true },
    { id: 'equipe', icon: 'hierarchy', label: tr('Accéder à mon équipe', 'Go to my team'), hint: tr('Dans l’organigramme', 'In the org chart'), href: 'core-rh.html?view=organigramme&mine=1', mod: 'people' },
    { id: 'annuaire', icon: 'users', label: tr('Accéder à l’annuaire', 'Go to the directory'), hint: tr('Trouver un collègue, une compétence', 'Find a colleague or a skill'), href: 'core-rh.html?view=collaborateurs', mod: 'people' },
  ];
  if (role === 'MANAGER' || role === 'RH_ADMIN') all.push(
    { id: 'valider', icon: 'checkCircle', label: tr('Accéder aux demandes à valider', 'Go to requests to approve'), hint: tr('Congés et télétravail de l’équipe', 'Team leave and remote work'), href: role === 'RH_ADMIN' ? 'views/rh.html' : 'views/manager.html', mod: 'temps', role },
    { id: 'planning', icon: 'calendar', label: tr('Accéder au planning d’équipe', 'Go to team planning'), hint: tr('Qui est absent cette semaine', 'Who is away this week'), href: 'views/manager.html', mod: 'temps', role: 'MANAGER' },
  );
  if (role === 'RH_ADMIN') all.push(
    { id: 'dossiers', icon: 'folder', label: tr('Accéder aux dossiers collaborateurs', 'Go to employee files'), hint: tr('Fiches, contrats, documents', 'Files, contracts, documents'), href: 'core-rh.html?view=adp#dossiers', mod: 'admin', role },
    { id: 'alertes', icon: 'alert', label: tr('Accéder aux alertes et échéances', 'Go to alerts and deadlines'), hint: tr('Fins de contrat, périodes d’essai', 'Contract ends, probation'), href: 'core-rh.html?view=adp#alertes', mod: 'admin', role },
    { id: 'modeles', icon: 'clipboard', label: tr('Accéder à la génération de documents', 'Go to document generation'), hint: tr('Attestations, avenants', 'Certificates, amendments'), href: 'core-rh.html?view=adp#documents', mod: 'admin', role },
  );
  // Raccourcis proposés en plus (masqués par défaut, à ajouter depuis « Personnaliser »).
  all.push({ id: 'organigramme', icon: 'hierarchy', label: tr('Accéder à l’organigramme', 'Go to the org chart'), hint: tr('Toute l’entreprise', 'The whole company'), href: 'core-rh.html?view=organigramme', mod: 'people', optional: true });
  if (role !== 'COLLABORATEUR') all.push({ id: 'tableau', icon: 'chart', label: tr('Accéder au tableau de bord RH', 'Go to the HR dashboard'), hint: tr('Effectifs et indicateurs', 'Headcount and metrics'), href: 'core-rh.html?view=dashboard', mod: 'admin', optional: true, role });
  if (role === 'RH_ADMIN') all.push(
    { id: 'supervision', icon: 'calendar', label: tr('Accéder à la supervision des absences', 'Go to absence supervision'), hint: tr('Toutes les demandes et le registre', 'All requests and the register'), href: 'views/rh.html', mod: 'temps', optional: true, role },
    { id: 'parametres', icon: 'settings', label: tr('Accéder aux paramètres avancés', 'Go to advanced settings'), hint: tr('Référentiel, organisation, RGPD', 'Master data, organisation, GDPR'), href: 'core-rh.html?view=parametrage', mod: 'admin', optional: true, role },
  );
  return all.filter(item => !item.hidden && !(item.id === 'annuaire' && role === 'RH_ADMIN'));
}

export function renderShortcuts(role, options) {
  const catalog = shortcutCatalog(role, options);
  const key = `synapse-me-shortcuts-${role}`;
  const saved = store.get(key, null);
  const order = saved?.order?.filter(id => catalog.some(item => item.id === id)) || [];
  catalog.forEach(item => { if (!order.includes(item.id)) order.push(item.id); });
  const known = new Set(saved?.known || saved?.order || []);
  const hidden = new Set([...(saved?.hidden || []), ...catalog.filter(item => item.optional && !known.has(item.id)).map(item => item.id)].filter(id => !catalog.find(item => item.id === id)?.essential));
  const roleClass = { MANAGER: 'is-role-manager', RH_ADMIN: 'is-role-admin' };
  const tile = item => {
    // Tuile réservée à un rôle : pictogramme de rôle avec libellé accessible (le sens ne repose plus sur une pastille de couleur).
    const roleLabel = item.role === 'RH_ADMIN' ? tr('Réservé aux RH', 'HR only') : item.role === 'MANAGER' ? tr('Réservé aux managers', 'Managers only') : '';
    const roleMark = roleLabel ? `<span class="me-shortcut-role" role="img" aria-label="${roleLabel}">${icon(item.role === 'RH_ADMIN' ? 'shield' : 'manager')}</span>` : '';
    const inner = `<span class="me-shortcut-icon">${icon(item.icon)}</span><span class="me-shortcut-text"><strong>${escape(item.label)}</strong><small>${escape(item.hint)}</small></span>${roleMark}`;
    const attrs = `class="me-shortcut ${item.role ? roleClass[item.role] || '' : ''}" data-shortcut="${item.id}" data-mod="${item.mod}" ${hidden.has(item.id) ? 'data-hidden' : ''} ${item.role ? `title="${item.role === 'RH_ADMIN' ? tr('Action d’administrateur RH', 'HR admin action') : tr('Action de manager', 'Manager action')}"` : ''}`;
    const tools = `<span class="me-shortcut-tools" hidden><button type="button" class="tile-tool" data-move="-1" aria-label="${tr('Avancer', 'Move earlier')} ${escape(item.label)}">${icon('arrowLeft')}</button><button type="button" class="tile-tool" data-move="1" aria-label="${tr('Reculer', 'Move later')} ${escape(item.label)}">${icon('arrowRight')}</button>${item.essential ? '' : `<button type="button" class="tile-tool" data-toggle-hide aria-pressed="${hidden.has(item.id)}" aria-label="${tr('Masquer ou afficher', 'Hide or show')} ${escape(item.label)}">${icon(hidden.has(item.id) ? 'eyeOff' : 'eye')}</button>`}</span>`;
    return item.href ? `<div ${attrs}><a href="${escape(item.href)}">${inner}</a>${tools}</div>` : `<div ${attrs}><button type="button" data-action="${item.action}">${inner}</button>${tools}</div>`;
  };
  const sorted = order.map(id => catalog.find(item => item.id === id));
  return `<section class="me-shortcuts" aria-labelledby="me-shortcuts-title" data-key="${key}">
    <header class="me-section-head"><h2 id="me-shortcuts-title">${tr('Mes raccourcis', 'My shortcuts')}</h2><button type="button" class="button-secondary" data-customize aria-pressed="false">${icon('edit')}<span>${tr('Personnaliser', 'Customise')}</span></button></header>
    <div class="me-shortcut-grid">${sorted.map(tile).join('')}</div>
    <p class="field-help me-customize-help" hidden>${tr('Déplacez vos raccourcis et vos blocs avec les flèches, masquez ceux dont vous ne vous servez pas, agrandissez un bloc. « Faire une demande RH » et « Mes documents » restent toujours visibles.', 'Move shortcuts and blocks with the arrows, hide the ones you don’t use, enlarge a block. “Make a request” and “My documents” always stay visible.')}</p>
  </section>`;
}

// Lot 4 : grille équilibrée, jamais de tuile seule sur sa rangée (6 → 6, 7 → 4 + 3, 8 → 4 + 4, 11 → 6 + 5).
export function balanceShortcutGrid(grid) {
  if (!grid) return;
  const count = [...grid.children].filter(el => !el.hasAttribute('data-hidden')).length;
  grid.style.setProperty('--shortcut-cols', String(Math.max(1, count <= 6 ? count : Math.ceil(count / Math.ceil(count / 6)))));
}

export function setupShortcuts(root, handlers) {
  const section = root.querySelector('.me-shortcuts');
  const grid = section.querySelector('.me-shortcut-grid');
  balanceShortcutGrid(grid);
  const save = () => store.set(section.dataset.key, {
    order: [...grid.children].map(el => el.dataset.shortcut),
    known: [...grid.children].map(el => el.dataset.shortcut),
    hidden: [...grid.children].filter(el => el.hasAttribute('data-hidden')).map(el => el.dataset.shortcut),
  });
  // Glisser-déposer en mode personnalisation.
  let dragged = null;
  grid.addEventListener('dragstart', event => { const tile = event.target.closest('.me-shortcut'); if (!root.classList.contains('is-customizing') || !tile) return; dragged = tile; tile.classList.add('is-dragging'); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', tile.dataset.shortcut); });
  grid.addEventListener('dragend', () => { dragged?.classList.remove('is-dragging'); dragged = null; });
  grid.addEventListener('dragover', event => { if (dragged) event.preventDefault(); });
  grid.addEventListener('drop', event => { const target = event.target.closest('.me-shortcut'); if (!dragged || !target || target === dragged) return; event.preventDefault(); const after = [...grid.children].indexOf(dragged) < [...grid.children].indexOf(target); target[after ? 'after' : 'before'](dragged); save(); });
  section.querySelector('[data-customize]').addEventListener('click', event => {
    const on = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', String(on));
    event.currentTarget.querySelector('span').textContent = on ? tr('Terminer', 'Done') : tr('Personnaliser', 'Customise');
    section.classList.toggle('is-customizing', on);
    root.classList.toggle('is-customizing', on);
    section.querySelector('.me-customize-help').hidden = !on;
    grid.querySelectorAll('.me-shortcut-tools').forEach(tools => { tools.hidden = !on; });
    grid.querySelectorAll('.me-shortcut').forEach(tile => { tile.draggable = on; });
    if (!on) save();
  });
  grid.addEventListener('click', event => {
    const move = event.target.closest('[data-move]');
    const hide = event.target.closest('[data-toggle-hide]');
    const action = event.target.closest('[data-action]');
    if (move) {
      const item = move.closest('.me-shortcut');
      if (Number(move.dataset.move) < 0 && item.previousElementSibling) item.previousElementSibling.before(item);
      else if (Number(move.dataset.move) > 0 && item.nextElementSibling) item.nextElementSibling.after(item);
      move.focus(); save();
    } else if (hide) {
      const item = hide.closest('.me-shortcut');
      const nowHidden = !item.hasAttribute('data-hidden');
      item.toggleAttribute('data-hidden', nowHidden);
      balanceShortcutGrid(grid);
      hide.setAttribute('aria-pressed', String(nowHidden));
      hide.innerHTML = icon(nowHidden ? 'eyeOff' : 'eye');
      save();
    } else if (action && !root.classList.contains('is-customizing')) handlers[action.dataset.action]?.(action);
  });
  grid.addEventListener('click', event => { if (root.classList.contains('is-customizing') && event.target.closest('a')) event.preventDefault(); }, true);
}

/* ---------- Widgets : ordre, masquage, taille, grille sans trou ---------- */
export function widget(id, html, { title = '', wide = false } = {}) {
  if (!html) return '';
  return `<div class="me-widget ${wide ? 'is-wide' : ''}" data-widget="${id}" data-title="${escape(title)}"><div class="me-widget-tools" hidden><button type="button" class="tile-tool" data-wmove="-1" aria-label="${tr('Monter', 'Move up')} ${escape(title)}">${icon('arrowUp')}</button><button type="button" class="tile-tool" data-wmove="1" aria-label="${tr('Descendre', 'Move down')} ${escape(title)}">${icon('chevronDown')}</button><button type="button" class="tile-tool" data-wsize aria-label="${tr('Agrandir ou réduire', 'Enlarge or reduce')} ${escape(title)}">${icon('layers')}</button><button type="button" class="tile-tool" data-whide aria-label="${tr('Masquer ou afficher', 'Hide or show')} ${escape(title)}">${icon('eye')}</button></div>${html}</div>`;
}

export function setupWidgets(root, role) {
  const grid = root.querySelector('.me-widgets');
  if (!grid) return;
  const key = `synapse-me-widgets-${role}`;
  const saved = store.get(key, { order: [], hidden: [], wide: [] });
  saved.order.forEach(id => { const el = grid.querySelector(`[data-widget="${id}"]`); if (el) grid.append(el); });
  grid.querySelectorAll('[data-widget]').forEach(el => {
    if (saved.hidden.includes(el.dataset.widget)) el.setAttribute('data-hidden', '');
    if (saved.wide.includes(el.dataset.widget)) el.classList.add('is-wide');
  });
  const save = () => store.set(key, {
    order: [...grid.children].map(el => el.dataset.widget),
    hidden: [...grid.children].filter(el => el.hasAttribute('data-hidden')).map(el => el.dataset.widget),
    wide: [...grid.children].filter(el => el.classList.contains('is-wide')).map(el => el.dataset.widget),
  });
  grid.addEventListener('click', event => {
    const el = event.target.closest('[data-widget]');
    if (!el) return;
    if (event.target.closest('[data-wmove]')) {
      const step = Number(event.target.closest('[data-wmove]').dataset.wmove);
      if (step < 0 && el.previousElementSibling) el.previousElementSibling.before(el);
      if (step > 0 && el.nextElementSibling) el.nextElementSibling.after(el);
    } else if (event.target.closest('[data-wsize]')) el.classList.toggle('is-wide');
    else if (event.target.closest('[data-whide]')) el.toggleAttribute('data-hidden');
    else return;
    save(); layoutWidgets(root);
  });
  const observer = new ResizeObserver(() => layoutWidgets(root));
  grid.querySelectorAll('[data-widget]').forEach(el => observer.observe(el.lastElementChild || el));
  window.addEventListener('resize', () => layoutWidgets(root));
  layoutWidgets(root);
}

// Grille « maçonnerie » : chaque bloc occupe le nombre de rangées de 8 px qu'il lui faut. Plus de trou.
export function layoutWidgets(root) {
  const grid = root.querySelector('.me-widgets');
  if (!grid) return;
  const row = 8, gap = parseFloat(getComputedStyle(grid).rowGap) || 20;
  grid.querySelectorAll('[data-widget]').forEach(el => {
    const content = el.querySelector(':scope > .card, :scope > section') || el;
    const height = el.hasAttribute('data-hidden') && !root.classList.contains('is-customizing') ? 0 : content.getBoundingClientRect().height + (el.querySelector('.me-widget-tools:not([hidden])')?.offsetHeight || 0);
    el.style.gridRowEnd = height ? `span ${Math.ceil((height + gap) / (row + gap))}` : '';
  });
}

/* ---------- Faire une demande ---------- */
export function openRequestDialog({ gtaBlocked, canRequestContact, openContact, attestations, requestAttestation, onSubmitted }) {
  document.getElementById('me-request-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'me-request-dialog';
  dialog.className = 'modal modal-wide';
  dialog.setAttribute('aria-labelledby', 'me-request-title');
  const choice = (key, iconName, title, hint, mod, attrs = '') => `<button type="button" class="me-request-choice" data-request="${key}" data-mod="${mod}" ${attrs}><span class="me-shortcut-icon">${icon(iconName)}</span><span><strong>${title}</strong><small>${hint}</small></span></button>`;
  dialog.innerHTML = `<div class="modal-box">
    <header class="modal-header"><span class="modal-icon">${icon('plus')}</span><div><h2 id="me-request-title">${tr('Faire une demande RH', 'Make an HR request')}</h2><p class="modal-subtitle">${tr('Choisissez votre demande : elle part au bon interlocuteur et vous suivez son avancement ici.', 'Pick your request: it goes to the right person and you follow it here.')}</p></div><button type="button" class="modal-close" data-close aria-label="${tr('Fermer', 'Close')}">${icon('close')}</button></header>
    <div class="modal-body">
      <div class="me-request-grid" data-step="choose">
        ${choice('question', 'help', tr('Poser une question RH', 'Ask HR a question'), tr('Paie, contrat, congés, mutuelle…', 'Pay, contract, leave, health plan…'), 'espace')}
        ${attestations.map(item => choice(`attestation:${item.modele}`, 'document', escape(item.label), item.pending ? tr('Demande déjà en attente', 'Request already pending') : tr('Générée par le service RH', 'Generated by HR'), 'admin', item.disabled ? 'disabled' : '')).join('')}
        ${choice('coordonnees', 'mail', tr('Mettre à jour mes coordonnées', 'Update my contact details'), tr('Adresse, téléphone, e-mail personnel', 'Address, phone, personal email'), 'espace', canRequestContact ? '' : 'disabled')}
        ${choice('dossier', 'edit', tr('Corriger mon dossier professionnel', 'Correct my professional file'), tr('Poste, contrat, temps de travail…', 'Position, contract, working time…'), 'admin')}
        ${choice('rib', 'key', tr('Changement de RIB', 'Change of bank details'), tr('Traité par le service paie', 'Handled by payroll'), 'admin')}
        ${choice('formation', 'graduation', tr('Demande de formation', 'Training request'), tr('Étudiée avec votre manager et les RH', 'Reviewed with your manager and HR'), 'perf')}
        ${choice('materiel', 'layers', tr('Matériel', 'Equipment'), tr('Ordinateur, écran, badge…', 'Computer, screen, badge…'), 'people')}
        ${choice('autre', 'plus', tr('Autre demande RH', 'Other HR request'), tr('Décrivez votre besoin', 'Describe your need'), 'espace')}
      </div>
      <form class="me-request-form" data-step="detail" hidden novalidate>
        <p class="me-request-type"></p>
        <div class="field"><label for="me-request-detail">${tr('Votre demande', 'Your request')}</label><textarea id="me-request-detail" rows="4" maxlength="1000" required></textarea><p class="field-help" id="me-request-help"></p></div>
        <p class="form-banner is-error" role="alert" hidden></p>
      </form>
    </div>
    <footer class="modal-footer"><button type="button" class="button-tertiary" data-back hidden>${icon('arrowLeft')}<span>${tr('Autre demande', 'Other request')}</span></button><span class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>${tr('Annuler', 'Cancel')}</button><button type="button" class="button-primary" data-send hidden>${icon('check')}<span class="button-label">${tr('Envoyer au service RH', 'Send to HR')}</span></button></span></footer>
  </div>`;
  document.body.append(dialog);
  fillIcons(dialog);
  const hints = {
    question: tr('Posez votre question : le service RH vous répond ici.', 'Ask your question: HR answers here.'),
    dossier: tr('Indiquez l’information à corriger et la bonne valeur (poste, contrat, temps de travail…). Le service RH vérifie avant la mise à jour.', 'Give the information to correct and the right value. HR checks before updating.'),
    rib: tr('Indiquez la date à partir de laquelle le nouveau compte doit être utilisé. Ne saisissez pas votre IBAN ici : le service paie vous enverra un lien sécurisé.', 'Give the date from which the new account should be used. Do not type your IBAN here: payroll will send you a secure link.'),
    formation: tr('Intitulé, organisme si vous le connaissez, et en quoi cette formation vous aiderait.', 'Title, provider if known, and how it would help you.'),
    materiel: tr('Le matériel souhaité et pourquoi.', 'The equipment you need and why.'),
    autre: tr('Décrivez votre besoin en quelques lignes.', 'Describe your need in a few lines.'),
  };
  const labels = { question: tr('Question RH', 'HR question'), dossier: tr('Correction du dossier professionnel', 'Professional file correction'), rib: tr('Changement de RIB', 'Change of bank details'), formation: tr('Demande de formation', 'Training request'), materiel: tr('Matériel', 'Equipment'), autre: tr('Autre demande RH', 'Other HR request') };
  let type = null;
  const show = step => {
    dialog.querySelector('[data-step="choose"]').hidden = step !== 'choose';
    dialog.querySelector('[data-step="detail"]').hidden = step !== 'detail';
    dialog.querySelector('[data-back]').hidden = step !== 'detail';
    dialog.querySelector('[data-send]').hidden = step !== 'detail';
  };
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.addEventListener('click', async event => {
    if (event.target.closest('[data-close]') || event.target === dialog) { close(); return; }
    if (event.target.closest('[data-back]')) { show('choose'); return; }
    const pick = event.target.closest('[data-request]:not([disabled])');
    if (pick) {
      const key = pick.dataset.request;
      if (key === 'coordonnees') { close(); openContact(); return; }
      if (key.startsWith('attestation:')) { close(); requestAttestation(key.split(':')[1]); return; }
      type = key;
      dialog.querySelector('.me-request-type').textContent = labels[key];
      dialog.querySelector('#me-request-help').textContent = hints[key];
      show('detail');
      dialog.querySelector('#me-request-detail').focus();
      return;
    }
    if (event.target.closest('[data-send]')) {
      const detail = dialog.querySelector('#me-request-detail').value.trim();
      const error = dialog.querySelector('.me-request-form .form-banner');
      if (detail.length < 3) { error.hidden = false; error.textContent = tr('Précisez votre demande en quelques mots.', 'Add a few words about your request.'); return; }
      const res = await fetch('/api/ged/hr-request-submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, detail }) }).catch(() => null);
      const data = await res?.json().catch(() => ({}));
      if (!res?.ok) { error.hidden = false; error.textContent = data?.error || tr('Impossible d’envoyer la demande pour le moment.', 'Unable to send the request right now.'); return; }
      close(); toast(tr('Votre demande a été envoyée au service RH.', 'Your request was sent to HR.'), { tone: 'success' }); onSubmitted?.();
    }
  });
  dialog.addEventListener('cancel', () => dialog.remove());
  dialog.showModal();
}

export async function myRequestsWidget() {
  const res = await fetch('/api/ged/hr-requests-list', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
  const data = res?.ok ? await res.json() : { mine: [], toReview: [] };
  const status = { pending: ['is-warning', 'clock', tr('Envoyée', 'Sent')], done: ['is-success', 'checkCircle', tr('Traitée', 'Done')], rejected: ['is-error', 'alertCircle', tr('Refusée', 'Declined')] };
  const date = iso => new Date(iso).toLocaleDateString(globalThis.SynapseI18n?.locale || 'fr-FR');
  const mine = data.mine || [];
  const queue = data.toReview || [];
  const mineCard = mine.length ? `<section class="card me-card"><header class="me-card-head"><span class="card-icon">${icon('plus')}</span><h2>${tr('Mes demandes RH', 'My HR requests')} <span class="count-pill">${mine.length}</span></h2></header>
    <ul class="me-attestations">${mine.slice(0, 5).map(item => { const [tone, ic, label] = status[item.status] || status.pending; return `<li class="${tone}">${icon(ic)}<span><strong>${escape(item.label)}</strong> · ${date(item.submittedDate)} · <span class="status-pill ${tone}">${label}</span>${item.reviewMessage ? ` <small data-i18n-ignore>${escape(item.reviewMessage)}</small>` : ''}</span></li>`; }).join('')}</ul></section>` : '';
  const queueCard = queue.length ? `<section class="card me-card is-role-admin"><header class="me-card-head"><span class="card-icon">${icon('bell')}</span><h2>${tr('Demandes RH à traiter', 'HR requests to handle')} <span class="count-pill">${queue.length}</span></h2></header>
    ${queue.map(item => `<article class="me-review"><h3 data-i18n-ignore>${escape(item.empName || item.empId)} <small>· ${escape(item.label)}</small></h3><p class="me-text" data-i18n-ignore>${escape(item.detail)}</p><p class="field-help">${tr('Reçue le', 'Received on')} ${date(item.submittedDate)}</p><div class="me-review-actions"><button type="button" class="button-primary" data-hr-review="${escape(item.id)}" data-decision="done">${tr('Marquer comme traitée', 'Mark as done')}</button><button type="button" class="button-secondary" data-hr-review="${escape(item.id)}" data-decision="rejected">${tr('Refuser', 'Decline')}</button></div></article>`).join('')}</section>` : '';
  return { mineCard, queueCard, pending: queue.length, mine, queue };
}

/* ---------- Vie d'équipe ---------- */
export function teamLifeWidget(context) {
  const me = context.connectedUserId;
  const people = context.organigramme || [];
  const directory = new Map((context.annuaire || []).map(person => [person.id, person]));
  const myManager = people.find(person => person.id === me)?.id_manager;
  const ids = new Set([...people.filter(p => p.id_manager === me), ...people.filter(p => myManager && (p.id_manager === myManager || p.id === myManager) && p.id !== me)].map(p => p.id));
  const team = [...ids].map(id => directory.get(id)).filter(Boolean);
  const today = new Date(); const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const day = iso => iso === todayIso ? tr('aujourd’hui', 'today') : new Date(`${iso}T00:00:00`).toLocaleDateString(globalThis.SynapseI18n?.locale || 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const items = [];
  team.filter(p => p.anniversaire).sort((a, b) => a.anniversaire.localeCompare(b.anniversaire)).forEach(p => items.push(
    `<li class="is-birthday"><span class="me-life-icon">${icon('star')}</span><span><strong data-i18n-ignore>${p.anniversaire === todayIso ? tr(`C’est l’anniversaire de ${escape(p.prenom)} aujourd’hui !`, `It’s ${escape(p.prenom)}’s birthday today!`) : tr(`Anniversaire de ${escape(p.prenom)} ${escape(p.nom)}`, `${escape(p.prenom)} ${escape(p.nom)}’s birthday`)}</strong><small>${escape(day(p.anniversaire))}</small></span><button type="button" class="button-secondary is-small" data-wish="${escape(p.prenom)}">${tr('Souhaiter', 'Send wishes')}</button></li>`));
  team.filter(p => p.jalon_anciennete).forEach(p => items.push(
    `<li><span class="me-life-icon is-ocre">${icon('star')}</span><span><strong data-i18n-ignore>${tr(`${escape(p.prenom)} ${escape(p.nom)} fête ses ${p.jalon_anciennete.annees} an${p.jalon_anciennete.annees > 1 ? 's' : ''} chez nous`, `${escape(p.prenom)} ${escape(p.nom)} celebrates ${p.jalon_anciennete.annees} year(s) with us`)}</strong><small>${escape(day(p.jalon_anciennete.date))}</small></span></li>`));
  team.filter(p => p.nouvel_arrivant).slice(0, 3).forEach(p => items.push(
    `<li><span class="me-life-icon is-green">${icon('user')}</span><span><strong data-i18n-ignore>${tr(`Bienvenue à ${escape(p.prenom)} ${escape(p.nom)}`, `Welcome to ${escape(p.prenom)} ${escape(p.nom)}`)}</strong><small>${escape(p.intitule_poste || '')}</small></span></li>`));
  return `<section class="card me-card me-life"><header class="me-card-head"><span class="card-icon">${icon('users')}</span><h2>${tr('Vie d’équipe', 'Team life')}</h2></header>
    ${items.length ? `<ul class="me-life-list">${items.join('')}</ul>` : `<p class="field-help">${tr('Rien de particulier cette semaine dans votre équipe. Belle semaine !', 'Nothing special this week in your team. Have a good week!')}</p>`}</section>`;
}

export function setupTeamLife(root) {
  root.addEventListener('click', async event => {
    const wish = event.target.closest('[data-wish]');
    if (!wish) return;
    const text = tr(`Joyeux anniversaire ${wish.dataset.wish} ! Belle journée à toi.`, `Happy birthday ${wish.dataset.wish}! Have a great day.`);
    try { await navigator.clipboard.writeText(text); toast(tr('Message copié : collez-le dans votre messagerie.', 'Message copied: paste it in your chat.'), { tone: 'success' }); }
    catch { toast(text, { tone: 'info' }); }
    wish.textContent = tr('Vœux prêts', 'Wishes ready'); wish.disabled = true;
  });
}

/* ---------- Mon CV ---------- */
export function openCv({ info, connected, service, direction, seniority, avatarHtml, skills }) {
  document.getElementById('me-cv-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'me-cv-dialog';
  dialog.className = 'modal modal-wide me-cv-dialog';
  dialog.setAttribute('aria-labelledby', 'me-cv-name');
  const start = connected.date_embauche ? new Date(`${connected.date_embauche}T00:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : '';
  const line = (label, text) => text ? `<li><span>${label}</span><strong>${escape(text)}</strong></li>` : '';
  dialog.innerHTML = `<div class="modal-box">
    <header class="modal-header no-print"><div><h2>${tr('Mon CV', 'My CV')}</h2><p class="modal-subtitle">${tr('Construit à partir de votre dossier. Téléchargez-le en PDF depuis la fenêtre d’impression.', 'Built from your file. Download it as PDF from the print window.')}</p></div><button type="button" class="modal-close" data-close aria-label="${tr('Fermer', 'Close')}">${icon('close')}</button></header>
    <div class="modal-body"><article class="me-cv" id="me-cv-sheet">
      <header class="me-cv-head"><span class="me-cv-avatar">${avatarHtml}</span><div><h1 id="me-cv-name">${escape(info.prenom)} ${escape(info.nom)}</h1><p class="me-cv-title">${escape(connected.intitule_poste || '')}</p><p class="me-cv-contact">${escape(info.email || '')}${info.telephone_professionnel ? ` · ${escape(String(info.telephone_professionnel).replace(/(\d{2})(?=\d)/g, '$1 '))}` : ''}</p></div><span class="me-cv-brand">Synapse 360</span></header>
      <div class="me-cv-body">
        <section><h2>${tr('Expérience', 'Experience')}</h2>
          <div class="me-cv-job"><p class="me-cv-when">${start ? tr(`Depuis ${start}`, `Since ${start}`) : ''}</p><div><h3>${escape(connected.intitule_poste || '')}</h3><p>Synapse Services SAS · ${escape([service, direction].filter(Boolean).join(' · '))}</p><p class="me-cv-muted">${escape(connected.type_contrat || '')}${seniority ? ` · ${escape(seniority)}` : ''}</p></div></div>
        </section>
        <section><h2>${tr('Compétences', 'Skills')}</h2>${skills.length ? `<ul class="me-cv-skills">${skills.map(skill => `<li>${escape(skill)}</li>`).join('')}</ul>` : `<p class="me-cv-muted">${tr('À compléter dans « Mes compétences ».', 'To complete in “My skills”.')}</p>`}</section>
        <section><h2>${tr('Formation', 'Education')}</h2><ul class="me-cv-facts">${line(tr('Niveau', 'Level'), connected.niveau_formation) || `<li class="me-cv-muted">${tr('Non renseignée dans le dossier.', 'Not recorded in the file.')}</li>`}</ul></section>
        <section><h2>${tr('En bref', 'At a glance')}</h2><ul class="me-cv-facts">${line(tr('Classification', 'Grade'), connected.classification)}${line(tr('Temps de travail', 'Working time'), connected.taux_temps_travail != null ? `${Math.round(connected.taux_temps_travail * 100)}\u202F%` : '')}${line(tr('Lieu', 'Location'), info.ville_personnelle ? '' : '')}</ul></section>
      </div>
      <footer class="me-cv-foot">${tr('Document généré par Synapse 360 le', 'Generated by Synapse 360 on')} ${new Date().toLocaleDateString('fr-FR')}</footer>
    </article></div>
    <footer class="modal-footer no-print"><span></span><span class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>${tr('Fermer', 'Close')}</button><button type="button" class="button-primary" data-print>${icon('download')}<span class="button-label">${tr('Télécharger en PDF', 'Download as PDF')}</span></button></span></footer>
  </div>`;
  document.body.append(dialog);
  fillIcons(dialog);
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-close]') || event.target === dialog) { dialog.close(); dialog.remove(); }
    if (event.target.closest('[data-print]')) { document.body.classList.add('is-printing-cv'); window.print(); document.body.classList.remove('is-printing-cv'); }
  });
  dialog.addEventListener('cancel', () => dialog.remove());
  dialog.showModal();
}

/* ---------- Mes mots de bienvenue (nouvel arrivant) ---------- */
// Messages laissés depuis l'Annuaire (« Souhaiter la bienvenue »). Carte vide = masquée par le tableau de bord.
export async function welcomeWidget() {
  try {
    const response = await fetch('/api/directory/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!response.ok) return '';
    const received = (await response.json()).bienvenues?.recues || [];
    if (!received.length) return '';
    const when = iso => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
    return `<section class="card me-card me-welcome"><header class="me-card-head"><span class="card-icon">${icon('heart')}</span><h2>${tr('Mes mots de bienvenue', 'My welcome messages')} <span class="count-pill">${received.length}</span></h2></header>
      <ul class="me-welcome-list">${received.slice(0, 6).map(item => `<li><p>« ${escape(item.message)} »</p><small><strong>${escape(item.fromName)}</strong>${item.fromPoste ? ` · ${escape(item.fromPoste)}` : ''} · ${escape(when(item.at))}</small></li>`).join('')}</ul>
      ${received.length > 6 ? `<p class="field-help">${tr(`Et ${received.length - 6} autres messages.`, `And ${received.length - 6} more messages.`)}</p>` : ''}</section>`;
  } catch { return ''; }
}
