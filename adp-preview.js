// Administration du personnel · poste de travail RH en une page (lot 3).
// Raccourcis au format de Mon espace (masquables) à la place des onglets, tiroir latéral pour
// « À traiter », « Ma journée RH » et la génération unitaire, fenêtre « Envois groupés ».
// Les traitements restent ceux du serveur (GED, alertes, visites) : rien n'est simulé ici.
import { TEMPLATE_GROUPS, TEMPLATES, templateLabel } from './doc-templates.js';
import { icon, fillIcons } from './ui-icons.js';
import { enhanceSelect, escapeHtml as escape, setupModal, toast } from './ui-kit.js';
import { alertUrgency } from './adp-rules.js';
import { acceptPiece, requestReplacement } from './ged-review.js';

const PREF_KEY = 'synapse-adp-raccourcis';
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const readPref = () => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } };
const writePref = value => { try { localStorage.setItem(PREF_KEY, JSON.stringify(value)); } catch {} };
const ALERT_TYPES = { finContrat: 'Fin de CDD ou de stage', periodeEssai: 'Fin de période d’essai', anciennete: 'Anniversaire d’ancienneté' };
const plural = (n, one, many = one + 's') => `${n} ${n > 1 ? many : one}`;
// /api/core/alerts : la personne est dans alert.emp, le type dans alert.alertType.
const alertPerson = alert => String(alert.emp?.id ?? alert.salarieId ?? '');
const alertKind = alert => alert.alertType || alert.type;
const dayLabel = iso => iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '';

async function gedRequest(path, body = {}) {
  const response = await fetch('/api/ged/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false || data.error) throw new Error(data.error || 'La GED n’a pas confirmé l’opération.');
  return data;
}
async function getJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error('Données indisponibles.');
  return response.json();
}

const SHORTCUTS = [
  { id: 'dossiers', glyph: 'folder', label: 'Dossiers collaborateurs', hint: 'Fiches, contrats et documents', mod: 'people', fixed: true },
  { id: 'queue', glyph: 'clipboard', label: 'À traiter', hint: 'Pièces et demandes', mod: 'admin' },
  { id: 'day', glyph: 'calendar', label: 'Ma journée RH', hint: 'Priorités du jour', mod: 'espace' },
  { id: 'generate', glyph: 'file', label: 'Générer un document', hint: `${TEMPLATES.length} modèles PDF`, mod: 'admin', write: true },
  { id: 'batch', glyph: 'send', label: 'Envois groupés', hint: 'Plusieurs personnes', mod: 'admin', write: true },
  { id: 'alerts', glyph: 'alert', label: 'Alertes et échéances', hint: 'Contrats et essais', mod: 'temps' },
  { id: 'medical', glyph: 'medical', label: 'Visites médicales', hint: 'Suivi et retards', mod: 'people' },
];

export function mountAdpWorkspace({ people, services, canWrite, openDossier, bindDownloads, refreshDossier, selectedId = () => null }) {
  const panel = document.querySelector('#tab-dossiers');
  if (document.querySelector('#adp-shortcuts')) return null;
  const orderedPeople = [...people].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));
  const byId = new Map(orderedPeople.map(person => [String(person.id), person]));
  const name = id => { const p = byId.get(String(id)); return p ? `${p.prenom} ${p.nom}` : 'Collaborateur'; };
  document.body.classList.add('adp-onepage');
  panel.classList.add('ap-dossiers');
  panel.querySelector('.core-list').append(panel.querySelector('.directory-pagination-footer'));

  // ---------- Barre d'onglets (même rendu que Entretiens et performance), onglets masquables ----------
  // Au-dessus des sections Dossiers, Alertes et Visites : l'onglet de la section ouverte est actif ;
  // « À traiter », « Ma journée RH », « Générer » et « Envois groupés » ouvrent un tiroir ou une fenêtre.
  const pref = readPref();
  const hidden = new Set(pref.hidden || []);
  const tile = item => `<span class="adp-tab" data-shortcut="${item.id}" ${!item.fixed && hidden.has(item.id) ? 'data-hidden' : ''}>
      <button type="button" data-adp-action="${item.id}" title="${item.hint}" ${item.write && !canWrite ? 'aria-disabled="true"' : ''}><span>${item.label}</span><span class="adp-count" data-count="${item.id}" hidden></span></button>
      ${item.fixed ? '' : `<span class="me-shortcut-tools" hidden><button type="button" class="tile-tool" data-toggle-hide aria-pressed="${hidden.has(item.id)}" aria-label="Masquer ou afficher ${item.label}">${icon(hidden.has(item.id) ? 'eyeOff' : 'eye')}</button></span>`}
    </span>`;
  panel.insertAdjacentHTML('beforebegin', `<section class="adp-shortcuts" id="adp-shortcuts" aria-label="Poste de travail RH">
      <nav class="adp-tabs" aria-label="Rubriques administration du personnel">${SHORTCUTS.map(tile).join('')}
        <button type="button" class="button-secondary adp-tabs-customize" data-adp-customize aria-pressed="false">${icon('edit')}<span>Personnaliser</span></button></nav>
      <p class="field-help adp-customize-help" hidden>Masquez les onglets dont vous ne vous servez pas. Vos choix restent sur cet appareil.</p>
    </section>`);
  const bar = document.querySelector('#adp-shortcuts');
  const syncActive = () => {
    const active = { '#alertes': 'alerts', '#medicales': 'medical' }[location.hash] || 'dossiers';
    bar.querySelectorAll('[data-shortcut]').forEach(item => {
      const on = item.dataset.shortcut === active;
      item.classList.toggle('active', on);
      const button = item.querySelector('[data-adp-action]');
      if (on) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
    });
  };
  syncActive();
  window.addEventListener('hashchange', syncActive);
  const customize = bar.querySelector('[data-adp-customize]');
  customize.addEventListener('click', () => {
    const on = customize.getAttribute('aria-pressed') !== 'true';
    customize.setAttribute('aria-pressed', String(on));
    customize.querySelector('span').textContent = on ? 'Terminer' : 'Personnaliser';
    bar.classList.toggle('is-customizing', on);
    bar.querySelector('.adp-customize-help').hidden = !on;
    bar.querySelectorAll('.me-shortcut-tools').forEach(tools => { tools.hidden = !on; });
  });
  bar.addEventListener('click', event => {
    const toggle = event.target.closest('[data-toggle-hide]');
    if (!toggle) return;
    const card = toggle.closest('[data-shortcut]');
    const id = card.dataset.shortcut;
    if (hidden.has(id)) hidden.delete(id); else hidden.add(id);
    card.toggleAttribute('data-hidden', hidden.has(id));
    toggle.setAttribute('aria-pressed', String(hidden.has(id)));
    toggle.innerHTML = icon(hidden.has(id) ? 'eyeOff' : 'eye');
    writePref({ hidden: [...hidden] });
  });
  const setCount = (id, count, tone = '') => {
    const el = bar.querySelector(`[data-count="${id}"]`);
    if (!el) return;
    el.hidden = !count;
    el.textContent = count > 99 ? '99+' : String(count);
    el.className = `adp-count${tone ? ' is-' + tone : ''}`;
    el.setAttribute('aria-label', `${count} élément${count > 1 ? 's' : ''}`);
  };


  // ---------- Tiroir latéral (charte : 28 px, à droite) ----------
  const drawer = document.createElement('dialog');
  drawer.className = 'modal adp-drawer';
  drawer.setAttribute('aria-labelledby', 'adp-drawer-title');
  drawer.innerHTML = `<div class="modal-box"><header class="modal-header"><span class="modal-icon" data-drawer-icon></span><div><h2 id="adp-drawer-title"></h2><p class="modal-subtitle" data-drawer-subtitle></p></div>
      <button type="button" class="modal-close" data-close aria-label="Fermer">${icon('close')}</button></header><div class="modal-body adp-drawer-body"></div></div>`;
  document.body.append(drawer);
  setupModal(drawer, { onClose: () => { drawer.dataset.view = ''; parkGenerator(); } });
  const drawerBody = drawer.querySelector('.adp-drawer-body');
  let busy = false;
  function openDrawer({ view, title, subtitle = '', glyph = 'clipboard', html = '', node = null }, trigger) {
    drawer.dataset.view = view;
    drawer.querySelector('#adp-drawer-title').textContent = title;
    drawer.querySelector('[data-drawer-subtitle]').textContent = subtitle;
    drawer.querySelector('[data-drawer-icon]').innerHTML = icon(glyph);
    drawer.classList.toggle('is-wide', view === 'generate');
    if (view !== 'generate') parkGenerator();
    drawerBody.innerHTML = html;
    if (node) drawerBody.append(node);
    fillIcons(drawerBody);
    if (!drawer.open) drawer.openModal(trigger || document.activeElement);
  }

  // ---------- À traiter et Ma journée RH ----------
  let queueRows = [];
  async function loadQueue() {
    const content = await Promise.allSettled([gedRequest('completeness'), gedRequest('attestations-list'), gedRequest('demandes-list'), gedRequest('hr-requests-list')]);
    const value = index => content[index].status === 'fulfilled' ? content[index].value : null;
    queueRows = [
      ...(value(0)?.pending || []).map(doc => ({ ...doc, title: doc.filename, detail: doc.category, type: doc.origine === 'collaborateur' ? (doc.versions ? 'Nouvelle version déposée par le salarié' : 'Pièce déposée par le salarié') : 'Pièce à vérifier', kind: 'doc', date: doc.date })),
      ...(value(1)?.requests || []).filter(row => row.status === 'pending').map(row => ({ ...row, title: templateLabel(row.modele), detail: row.message, type: 'Attestation demandée', kind: 'attestation', endpoint: 'attestation-review', date: row.submittedDate })),
      ...(value(2)?.demandes || []).filter(row => row.status === 'pending').map(row => ({ ...row, title: 'Correction du dossier', detail: Object.values(row.fields || {}).join(' · '), type: 'Demande de correction', kind: 'demande', endpoint: 'demande-review', date: row.submittedDate })),
      ...(value(3)?.toReview || []).map(row => ({ ...row, title: row.label, type: 'Demande RH', kind: 'hr', endpoint: 'hr-request-review', date: row.submittedDate })),
    ].filter(row => byId.has(String(row.empId))).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    setCount('queue', queueRows.length, queueRows.length ? 'warning' : '');
    return { rows: queueRows, partial: content.some(item => item.status === 'rejected') };
  }
  const queueItem = (row, index) => `<li class="adp-queue-item"><div class="adp-queue-text"><strong>${escape(row.title)}</strong>
      <small>${escape(name(row.empId))} · ${escape(row.type)}${row.date ? ` · ${escape(dayLabel(row.date))}` : ''}</small>${row.detail ? `<small class="adp-queue-detail">${escape(row.detail)}</small>` : ''}</div>
      <div class="adp-queue-actions"><button class="button-tertiary" type="button" data-adp-person="${escape(row.empId)}">${icon('folder')}<span>Dossier</span></button>
      ${canWrite && row.endpoint ? `<button class="button-secondary" type="button" data-adp-review="${index}">${row.kind === 'attestation' ? 'Générer ou refuser' : 'Traiter'}</button>` : ''}
      ${canWrite && row.kind === 'doc' ? `<button class="button-secondary" type="button" data-adp-piece="replace" data-index="${index}">${icon('upload')}<span>Demander un remplacement</span></button><button class="button-primary" type="button" data-adp-piece="accept" data-index="${index}">${icon('check')}<span>Accepter</span></button>` : ''}</div></li>`;
  // Revue d'une pièce précise : acceptation en un clic, remplacement avec motif obligatoire.
  async function reviewPiece(row, decision, button) {
    if (!row) return;
    const done = decision === 'accept' ? await acceptPiece({ docId: row.docId, filename: row.filename, button })
      : await requestReplacement({ docId: row.docId, filename: row.filename, category: row.category, personName: name(row.empId), trigger: button });
    if (!done) return;
    await (drawer.dataset.view === 'day' ? openDay() : openQueue());
    refreshDossier().catch(() => {});
  }
  async function openQueue(trigger) {
    openDrawer({ view: 'queue', title: 'À traiter', subtitle: 'Chargement des pièces et des demandes…', glyph: 'clipboard', html: '<p class="field-help" role="status">Chargement…</p>' }, trigger);
    const { rows, partial } = await loadQueue();
    if (drawer.dataset.view !== 'queue') return;
    drawer.querySelector('[data-drawer-subtitle]').textContent = rows.length ? `${plural(rows.length, 'élément')} en attente, du plus ancien au plus récent` : 'Rien en attente';
    drawerBody.innerHTML = `${partial ? '<p class="form-banner is-error" role="alert">Une partie des données GED est indisponible.</p>' : ''}
      ${rows.length ? `<ul class="adp-queue">${rows.map(queueItem).join('')}</ul>` : `<div class="adp-empty">${icon('checkCircle')}<p><strong>Tout est traité.</strong><br>Aucune pièce ni demande en attente.</p></div>`}`;
    fillIcons(drawerBody);
  }
  async function openDay(trigger) {
    openDrawer({ view: 'day', title: 'Ma journée RH', subtitle: new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), glyph: 'calendar', html: '<p class="field-help" role="status">Chargement…</p>' }, trigger);
    const [queue, alerts, visits] = await Promise.all([loadQueue(), getJson('/api/core/alerts').catch(() => null), getJson('/api/adp/visites').catch(() => null)]);
    if (drawer.dataset.view !== 'day') return;
    const urgent = (alerts?.alerts || []).filter(alert => alertUrgency(alert.days) === 'red' && byId.has(alertPerson(alert))).sort((a, b) => a.days - b.days);
    const late = (visits?.rows || []).filter(row => row.status === 'overdue');
    const priorities = queue.rows.slice(0, 5);
    drawerBody.innerHTML = `<div class="adp-day-stats">
        <button type="button" data-adp-action="queue"><strong>${queue.rows.length}</strong><span>à traiter</span></button>
        <a href="#alertes"><strong>${urgent.length}</strong><span>échéance${urgent.length > 1 ? 's' : ''} sous 15 jours</span></a>
        <a href="#medicales"><strong>${late.length}</strong><span>visite${late.length > 1 ? 's' : ''} en retard</span></a></div>
      <h3 class="adp-drawer-h3">${icon('clipboard')}Priorités</h3>
      ${priorities.length ? `<ul class="adp-queue">${priorities.map((row, index) => queueItem(row, index)).join('')}</ul>${queue.rows.length > 5 ? `<button type="button" class="link-button" data-adp-action="queue">Voir les ${queue.rows.length} éléments</button>` : ''}` : '<p class="field-help">Aucune pièce ni demande en attente.</p>'}
      <h3 class="adp-drawer-h3">${icon('alert')}Échéances urgentes</h3>
      ${urgent.length ? `<ul class="adp-queue">${urgent.slice(0, 5).map(alert => `<li class="adp-queue-item"><div class="adp-queue-text"><strong>${escape(name(alertPerson(alert)))}</strong><small>${escape(ALERT_TYPES[alertKind(alert)] || 'Échéance')} · ${alert.days === 0 ? 'aujourd’hui' : `dans ${plural(alert.days, 'jour')}`}</small></div>
        <div class="adp-queue-actions"><button class="button-tertiary" type="button" data-adp-person="${escape(alertPerson(alert))}" data-section="contract">${icon('folder')}<span>Dossier</span></button></div></li>`).join('')}</ul>` : '<p class="field-help">Aucune échéance dans les 15 prochains jours.</p>'}`;
    fillIcons(drawerBody);
  }
  function review(row) {
    const attestation = row.kind === 'attestation';
    openDrawer({ view: 'review', title: row.title, subtitle: `${name(row.empId)} · ${row.type}`, glyph: attestation ? 'file' : 'clipboard', html: `<form class="adp-review-form">
        ${row.detail ? `<p class="adp-review-detail">${escape(row.detail)}</p>` : ''}
        <div class="field"><label for="adp-review-note">Message au collaborateur</label><textarea id="adp-review-note" name="message" maxlength="500" rows="4" aria-describedby="adp-review-help"></textarea>
        <p class="field-help" id="adp-review-help">Obligatoire en cas de refus. Il apparaît dans Mon espace.</p></div>
        <p class="form-error" role="alert" hidden></p>
        <div class="adp-review-actions"><button type="button" class="button-tertiary" data-adp-action="queue">${icon('arrowLeft')}<span>Retour</span></button><span><button type="submit" name="decision" value="rejected" class="button-secondary">Refuser</button>
        <button type="submit" name="decision" value="approved" class="button-primary">${attestation ? 'Générer et archiver' : 'Approuver'}</button></span></div></form>` });
    const form = drawerBody.querySelector('form');
    const error = form.querySelector('.form-error');
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      const decision = event.submitter?.value || 'approved';
      const message = form.elements.message.value.trim();
      if (decision === 'rejected' && !message) { error.textContent = 'Indiquez le motif du refus.'; error.hidden = false; form.elements.message.focus(); return; }
      busy = true; form.inert = true; error.hidden = true;
      try {
        await gedRequest(row.endpoint, { id: row.id, decision, message });
        toast(decision === 'approved' ? (attestation ? 'Attestation générée et archivée.' : 'Demande approuvée.') : 'Refus enregistré et transmis au collaborateur.');
        busy = false; form.inert = false;
        await openQueue();
        refreshDossier().catch(() => {});
      } catch (failure) { error.textContent = failure.message; error.hidden = false; }
      finally { busy = false; form.inert = false; }
    };
  }

  // ---------- Génération unitaire : le module existant, déplacé dans le tiroir ----------
  const generator = document.querySelector('#tab-documents .core-docs');
  const home = generator?.parentElement;
  function parkGenerator() { if (generator && home && generator.parentElement !== home) home.append(generator); }
  function openGenerate(empId, trigger) {
    if (!generator) return;
    if (!canWrite) { openDrawer({ view: 'info', title: 'Générer un document', glyph: 'file', html: '<p class="field-help">La génération est réservée au service RH, hors démonstration en lecture seule.</p>' }, trigger); return; }
    openDrawer({ view: 'generate', title: 'Générer un document', subtitle: `${TEMPLATES.length} modèles · PDF A4 sur papier blanc, archivé dans le dossier`, glyph: 'file', node: generator }, trigger);
    const select = generator.querySelector('#doc-collab');
    const id = empId || selectedId();
    if (id && select.value !== id) { select.value = id; select.dispatchEvent(new Event('change')); }
    generator.querySelector('#doc-preview').hidden = true;
    (id ? generator.querySelector('#doc-modele-menu .select-trigger, #doc-modele') : select)?.focus();
  }

  // ---------- Envois groupés ----------
  const batchDialog = document.createElement('dialog');
  batchDialog.className = 'modal modal-wide adp-batch-dialog';
  batchDialog.setAttribute('aria-labelledby', 'adp-batch-title');
  document.body.append(batchDialog);
  let batchReady = false;
  function openBatch(trigger) {
    if (!canWrite) { openDrawer({ view: 'info', title: 'Envois groupés', glyph: 'send', html: '<p class="field-help">Les envois groupés sont réservés au service RH, hors démonstration en lecture seule.</p>' }, trigger); return; }
    if (!batchReady) buildBatch();
    batchDialog.openModal(trigger);
  }
  function buildBatch() {
    batchReady = true;
    const models = TEMPLATE_GROUPS.map(([group, items]) => `<optgroup label="${escape(group)}">${items.map(([id, label]) => `<option value="${escape(id)}">${escape(label)}</option>`).join('')}</optgroup>`).join('');
    const serviceOptions = [...new Set(orderedPeople.map(p => p.code_service).filter(Boolean))].map(id => [id, services?.[id] || id]).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
    const teams = [...new Set(orderedPeople.map(p => String(p.id_manager || '')).filter(id => byId.has(id)))].map(id => [id, name(id)]).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
    // Trois canaux distincts : 1) générer et archiver (toujours), 2) publier dans Mon espace (option),
    // 3) envoyer par e-mail (action séparée, après l'archivage, seulement si la messagerie est active).
    batchDialog.innerHTML = `<form class="modal-box adp-batch-form" novalidate>
      <header class="modal-header"><span class="modal-icon">${icon('send')}</span><div><h2 id="adp-batch-title">Envois groupés</h2><p class="modal-subtitle">Un modèle, plusieurs destinataires. Vous vérifiez la liste nominative avant toute génération.</p></div>
        <button type="button" class="modal-close" data-close aria-label="Fermer">${icon('close')}</button></header>
      <div class="modal-body adp-batch-body">
        <div class="adp-batch-setup" data-stage="select">
          <div class="field"><label id="adp-batch-model-label" for="adp-batch-model">1. Modèle de document</label><select id="adp-batch-model" name="modele" required>${models}</select><p id="adp-batch-description" class="field-help"></p></div>
          <div class="field"><label for="adp-batch-group">2. Périmètre</label><select id="adp-batch-group" name="group"><option value="">Tout le périmètre</option>
            <optgroup label="Services">${serviceOptions.map(([id, label]) => `<option value="s:${escape(id)}">${escape(label)}</option>`).join('')}</optgroup>
            <optgroup label="Équipes directes">${teams.map(([id, label]) => `<option value="m:${escape(id)}">Équipe de ${escape(label)}</option>`).join('')}</optgroup></select></div>
          <label class="adp-check adp-visible"><input type="checkbox" name="visible" checked><span><strong>Publier dans Mon espace</strong><small>Décoché : le PDF reste réservé aux RH dans le dossier.</small></span></label>
        </div>
        <fieldset class="adp-batch-targets" data-stage="select"><legend>3. Destinataires</legend>
          <div class="input-wrap adp-batch-search">${icon('search')}<input type="search" id="adp-batch-search" name="search" placeholder="Nom, poste ou service" aria-label="Rechercher un destinataire"></div>
          <div class="adp-batch-tools"><p id="adp-batch-count" role="status"></p><span><button type="button" class="link-button" data-batch="select">Sélectionner les résultats affichés</button><button type="button" class="link-button" data-batch="clear">Tout désélectionner</button></span></div>
          <div class="adp-recipients"></div>
        </fieldset>
        <section class="adp-batch-recap" data-stage="recap" aria-labelledby="adp-batch-recap-title" hidden></section>
        <section class="adp-batch-results" aria-label="Résultats du lot" hidden><h3 class="adp-drawer-h3">${icon('checkCircle')}<span class="adp-batch-status" role="status"></span></h3><ul class="adp-queue adp-results"></ul></section>
      </div>
      <footer class="modal-footer"><p class="modal-footer-note adp-batch-hint">${icon('info')}<span>Sélectionnez au moins un destinataire.</span></p>
        <span class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>Fermer</button><button type="button" class="button-tertiary" data-batch="edit" hidden>${icon('arrowLeft')}<span>Modifier la sélection</span></button><button type="button" class="button-secondary" data-batch="retry" hidden>${icon('refresh')}<span></span></button><button type="button" class="button-secondary" data-batch="email" hidden>${icon('mail')}<span></span></button><button type="submit" class="button-primary" data-batch="generate" disabled>${icon('file')}<span class="button-label">Vérifier le lot</span></button></span></footer>
    </form>`;
    setupModal(batchDialog);
    batchDialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); }, true);
    // Clic sur le voile juste après un changement d'étape (double clic) : ignoré, la sélection n'est pas perdue.
    batchDialog.addEventListener('click', event => { if (event.target === batchDialog && (busy || !settled())) event.stopImmediatePropagation(); }, true);
    const form = batchDialog.querySelector('form');
    const controls = form.elements;
    const list = form.querySelector('.adp-recipients');
    const recap = form.querySelector('.adp-batch-recap');
    const hint = form.querySelector('.adp-batch-hint span');
    const generate = form.querySelector('[data-batch="generate"]');
    const emailButton = form.querySelector('[data-batch="email"]');
    const retryButton = form.querySelector('[data-batch="retry"]');
    const editButton = form.querySelector('[data-batch="edit"]');
    const results = [];
    const chosen = new Set();
    let stage = 'select'; // 'select' → 'recap' (liste nominative) → génération
    let stageAt = 0; // garde contre le double clic : une confirmation n'est prise qu'après 600 ms
    let emailConfirm = false;
    let emailAvailable = null; // inconnu tant que le serveur n'a pas répondu
    gedRequest('email-status').then(data => { emailAvailable = Boolean(data.available); sync(); }).catch(() => { emailAvailable = false; sync(); });
    const template = () => TEMPLATES.find(item => item.id === controls.modele.value);
    const eligible = person => Boolean(person && template()?.applies(person));
    const matches = () => {
      const group = controls.group.value;
      const query = normalize(controls.search.value.trim());
      return orderedPeople.filter(person => (!group || group === 's:' + person.code_service || group === 'm:' + person.id_manager)
        && normalize(`${name(person.id)} ${person.intitule_poste || ''} ${services?.[person.code_service] || ''}`).includes(query));
    };
    const selectedIds = () => [...chosen].filter(id => eligible(byId.get(id)));
    const hiddenIds = () => { const shown = new Set(matches().map(p => String(p.id))); return selectedIds().filter(id => !shown.has(id)); };
    const settled = () => Date.now() - stageAt > 600;
    const pendingEmail = () => results.filter(item => item.doc && item.published && !item.sent);
    const failures = () => results.filter(item => !item.doc);
    function setStage(next) {
      // La fenêtre garde sa hauteur en passant au récapitulatif : le bouton ne se dérobe pas sous le pointeur,
      // et le second clic d'un double clic ne tombe pas sur le voile (ce qui fermait la fenêtre).
      form.style.minHeight = next === 'recap' && batchDialog.open ? `${form.offsetHeight}px` : '';
      stage = next; stageAt = Date.now(); emailConfirm = false;
      form.querySelectorAll('[data-stage="select"]').forEach(node => { node.hidden = next !== 'select'; });
      recap.hidden = next !== 'recap';
      if (next === 'recap') renderRecap();
      sync();
    }
    function sync() {
      const count = selectedIds().length, masked = hiddenIds().length;
      form.querySelector('#adp-batch-count').textContent = `${plural(count, 'destinataire sélectionné', 'destinataires sélectionnés')}${masked ? ` dont ${masked} masqué${masked > 1 ? 's' : ''} par le filtre` : ''}`;
      const label = generate.querySelector('.button-label');
      editButton.hidden = stage !== 'recap' || busy;
      if (stage === 'recap') {
        label.textContent = `Générer et archiver (${count})`;
        hint.textContent = count ? `« ${template()?.label} » · ${controls.visible.checked ? 'publié dans Mon espace' : 'réservé aux RH'} · aucun e-mail à cette étape.` : 'Aucun destinataire : modifiez la sélection.';
      } else {
        label.textContent = count ? `Vérifier le lot (${count})` : 'Vérifier le lot';
        hint.textContent = count ? 'Étape suivante : la liste nominative, avant toute génération.' : 'Sélectionnez au moins un destinataire.';
      }
      generate.disabled = !count || busy;
      const failed = failures();
      retryButton.hidden = !failed.length || stage === 'recap';
      retryButton.querySelector('span').textContent = `Reprendre ${plural(failed.length, 'échec')}`;
      retryButton.disabled = busy;
      const pending = pendingEmail();
      emailButton.hidden = !pending.length || stage === 'recap';
      emailButton.disabled = busy || emailAvailable !== true;
      emailButton.title = emailAvailable === true ? '' : 'Envoi par e-mail désactivé dans cet environnement';
      emailButton.querySelector('span').textContent = emailAvailable !== true ? 'E-mail indisponible ici' : emailConfirm ? `Confirmer l’envoi (${pending.length})` : `Envoyer par e-mail (${pending.length})`;
    }
    function renderRecipients() {
      const shown = matches();
      list.innerHTML = shown.map(person => {
        const id = String(person.id);
        const allowed = eligible(person);
        return `<label class="adp-check adp-recipient${allowed ? '' : ' is-disabled'}"><input type="checkbox" value="${escape(id)}" ${allowed && chosen.has(id) ? 'checked' : ''} ${allowed ? '' : 'disabled'}>
          <span><strong>${escape(name(id))}</strong><small>${escape(person.intitule_poste || '')}${allowed ? '' : ' · modèle non applicable à ce contrat'}</small></span></label>`;
      }).join('') || '<p class="field-help">Aucun collaborateur ne correspond.</p>';
      sync();
    }
    // Récapitulatif nominatif : toutes les personnes réellement sélectionnées, y compris celles masquées par la recherche ou le filtre.
    function renderRecap() {
      const ids = selectedIds(), masked = new Set(hiddenIds());
      const visible = controls.visible.checked;
      recap.innerHTML = `<h3 class="adp-drawer-h3" id="adp-batch-recap-title">${icon('clipboard')}Vérifier avant de générer</h3>
        <dl class="adp-batch-channels">
          <div><dt>${icon('file')}Générer et archiver</dt><dd>« ${escape(template()?.label || '')} » · ${plural(ids.length, 'PDF', 'PDF')} dans le dossier RH</dd></div>
          <div><dt>${icon(visible ? 'eye' : 'lock')}Mon espace</dt><dd>${visible ? 'Publié : chaque destinataire retrouve son PDF dans Mon espace.' : 'Non publié : réservé aux RH.'}</dd></div>
          <div><dt>${icon('mail')}E-mail</dt><dd>${emailAvailable === true ? (visible ? 'Non envoyé à cette étape : bouton distinct après l’archivage.' : 'Impossible : un document réservé aux RH ne part pas par e-mail.') : 'Indisponible dans cet environnement.'}</dd></div>
        </dl>
        <h4 class="adp-batch-recap-count">${plural(ids.length, 'destinataire')}${masked.size ? ` · dont ${masked.size} masqué${masked.size > 1 ? 's' : ''} par le filtre` : ''}</h4>
        <ul class="adp-batch-recap-list">${ids.map(id => { const person = byId.get(id); return `<li><span><strong>${escape(name(id))}</strong><small>${escape(person?.intitule_poste || '')}${services?.[person?.code_service] ? ` · ${escape(services[person.code_service])}` : ''}</small></span>${masked.has(id) ? '<span class="status-pill is-warning">Masqué par le filtre</span>' : ''}<button type="button" class="button-tertiary" data-batch-remove="${escape(id)}" aria-label="Retirer ${escape(name(id))} du lot">${icon('close')}<span>Retirer</span></button></li>`; }).join('')}</ul>`;
      fillIcons(recap);
    }
    function lock(value) { busy = value; form.querySelector('.modal-body').inert = value; batchDialog.querySelectorAll('[data-close]').forEach(b => { b.disabled = value; }); sync(); }
    const channel = (ok, text, tone) => `<span class="status-pill ${ok === true ? 'is-success' : ok === false ? 'is-error' : tone || 'is-archived'}">${escape(text)}</span>`;
    function renderResults() {
      const section = form.querySelector('.adp-batch-results');
      section.hidden = !results.length;
      form.querySelector('.adp-results').innerHTML = results.map((item, index) => `<li class="adp-queue-item adp-result${item.doc ? '' : ' is-error'}"><div class="adp-queue-text"><strong>${escape(name(item.id))}</strong><small>${escape(item.label)}</small>
          <span class="adp-result-channels">${item.doc ? channel(true, 'Archivé') : channel(false, 'Échec de l’archivage')}${item.doc ? (item.published ? channel(true, 'Publié dans Mon espace') : channel(null, 'Réservé aux RH')) : ''}${item.doc ? (item.sent ? channel(true, 'E-mail envoyé') : item.mailError ? channel(false, 'E-mail en échec') : item.published ? channel(null, emailAvailable === true ? 'E-mail non envoyé' : 'E-mail indisponible') : '') : ''}</span>
          ${item.error ? `<small class="adp-result-error">${escape(item.error)}</small>` : ''}${item.mailError ? `<small class="adp-result-error">${escape(item.mailError)}</small>` : ''}</div>
        ${item.doc ? `<div class="adp-queue-actions"><button type="button" class="button-tertiary" data-ged-download="${escape(item.doc.docId)}" data-filename="${escape(item.doc.filename)}">${icon('download')}<span>PDF</span></button><button type="button" class="button-tertiary" data-adp-person="${escape(item.id)}">${icon('folder')}<span>Dossier</span></button>${emailAvailable === true && item.published && !item.sent ? `<button type="button" class="button-tertiary" data-email-one="${index}">${icon('mail')}<span>E-mail</span></button>` : ''}</div>` : ''}</li>`).join('');
      fillIcons(section);
      bindDownloads(section);
      sync();
    }
    async function sendDocuments(items) {
      if (busy || !items.length || emailAvailable !== true) return;
      lock(true);
      let sent = 0;
      for (const item of items) {
        try { await gedRequest('email', { docId: item.doc.docId }); item.sent = true; item.mailError = ''; sent++; }
        catch (error) { item.mailError = error.message; }
      }
      emailConfirm = false; lock(false);
      form.querySelector('.adp-batch-status').textContent = `${plural(sent, 'e-mail accepté', 'e-mails acceptés')} par la messagerie sur ${items.length}`;
      renderResults();
    }
    controls.search.oninput = renderRecipients;
    controls.group.onchange = renderRecipients;
    controls.visible.onchange = sync;
    controls.modele.onchange = () => { form.querySelector('#adp-batch-description').textContent = template()?.description || ''; renderRecipients(); };
    list.onchange = event => { const field = event.target; if (field.type !== 'checkbox') return; if (field.checked) chosen.add(field.value); else chosen.delete(field.value); sync(); };
    form.addEventListener('click', event => {
      const action = event.target.closest('[data-batch]')?.dataset.batch;
      const person = event.target.closest('[data-adp-person]')?.dataset.adpPerson;
      const one = event.target.closest('[data-email-one]')?.dataset.emailOne;
      const remove = event.target.closest('[data-batch-remove]')?.dataset.batchRemove;
      if (busy) return;
      if (person) { batchDialog.closeModal(); openDossier(person); return; }
      if (remove) { chosen.delete(remove); renderRecap(); renderRecipients(); if (!selectedIds().length) setStage('select'); return; }
      if (one != null) { sendDocuments([results[Number(one)]]); return; }
      if (action === 'select') { matches().filter(eligible).forEach(p => chosen.add(String(p.id))); renderRecipients(); }
      if (action === 'clear') { chosen.clear(); renderRecipients(); }
      if (action === 'edit') setStage('select');
      if (action === 'retry') {
        // Seuls les échecs sont relancés : les PDF déjà archivés ne sont pas régénérés.
        chosen.clear(); failures().forEach(item => chosen.add(item.id));
        renderRecipients(); setStage('recap');
      }
      if (action === 'email') {
        // sync() réécrit l'aide : les destinataires de l'e-mail sont annoncés APRÈS, pour rester lisibles avant la confirmation.
        if (!emailConfirm) { emailConfirm = true; stageAt = Date.now(); sync(); hint.textContent = `À : ${pendingEmail().map(item => name(item.id)).join(', ')}. Cliquez à nouveau pour confirmer.`; return; }
        if (!settled()) return;
        sendDocuments(pendingEmail());
      }
    });
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      const model = template();
      const ids = selectedIds();
      if (!model || !ids.length) return;
      if (stage !== 'recap') { setStage('recap'); generate.focus(); return; }
      if (!settled()) return; // double clic sur « Vérifier le lot » : pas de génération involontaire
      const visible = controls.visible.checked;
      lock(true);
      form.querySelector('.adp-batch-results').hidden = false;
      form.querySelector('.adp-batch-status').textContent = `Génération et archivage de ${plural(ids.length, 'document')}…`;
      try {
        const result = await gedRequest('generate-batch', { empIds: ids, modele: model.id, visible, batchId: `${Date.now()}-${Math.random().toString(36).slice(2)}` });
        if (typeof result.emailAvailable === 'boolean') emailAvailable = result.emailAvailable;
        for (const entry of result.results) {
          // Une reprise remplace la ligne en échec de la même personne pour le même modèle.
          const previous = results.findIndex(item => item.id === entry.empId && item.model === model.id && !item.doc);
          if (previous >= 0) results.splice(previous, 1);
          const item = { id: entry.empId, label: model.label, model: model.id };
          if (entry.success && entry.doc?.docId) {
            Object.assign(item, { doc: entry.doc, published: Boolean(entry.doc.visible) });
            chosen.delete(entry.empId);
          } else item.error = entry.error || 'Archivage non confirmé : vérifiez le dossier avant de relancer.';
          results.unshift(item);
        }
        const failed = result.total - result.saved;
        form.querySelector('.adp-batch-status').textContent = `${plural(result.saved, 'document archivé', 'documents archivés')} sur ${result.total}${failed ? ` · ${plural(failed, 'échec')} : « Reprendre » ne relance que ${failed > 1 ? 'ceux-ci' : 'celui-ci'}` : ''}`;
        refreshDossier().catch(() => {});
        toast(`${plural(result.saved, 'document archivé', 'documents archivés')}${failed ? `, ${plural(failed, 'échec')}` : ''}.`, failed ? { tone: 'error' } : undefined);
      } catch (error) {
        form.querySelector('.adp-batch-status').textContent = `${error.message} Vérifiez les dossiers avant de relancer : une partie du lot peut déjà être archivée.`;
      } finally { lock(false); setStage('select'); renderRecipients(); renderResults(); }
    };
    enhanceSelect(controls.modele, { labelledBy: 'adp-batch-model-label' });
    fillIcons(batchDialog);
    controls.modele.onchange();
  }

  // ---------- Actions ----------
  function run(action, trigger) {
    if (action === 'queue') openQueue(trigger);
    else if (action === 'day') openDay(trigger);
    else if (action === 'generate') openGenerate(null, trigger);
    else if (action === 'batch') openBatch(trigger);
    else if (action === 'dossiers') location.hash = '#dossiers';
    else if (action === 'alerts') location.hash = '#alertes';
    else if (action === 'medical') location.hash = '#medicales';
  }
  bar.addEventListener('click', event => {
    const button = event.target.closest('[data-adp-action]');
    if (!button || bar.classList.contains('is-customizing')) return;
    run(button.dataset.adpAction, button);
  });
  drawer.addEventListener('click', event => {
    const action = event.target.closest('[data-adp-action]')?.dataset.adpAction;
    const person = event.target.closest('[data-adp-person]');
    const reviewButton = event.target.closest('[data-adp-review]');
    const pieceButton = event.target.closest('[data-adp-piece]');
    if (busy) return;
    if (pieceButton) { reviewPiece(queueRows[Number(pieceButton.dataset.index)], pieceButton.dataset.adpPiece, pieceButton); return; }
    if (person) { drawer.closeModal(); openDossier(person.dataset.adpPerson, person.dataset.section || 'documents'); return; }
    if (reviewButton) { review(queueRows[Number(reviewButton.dataset.adpReview)]); return; }
    if (action) { run(action); return; }
    if (event.target.closest('a[href^="#"]')) drawer.closeModal();
  });

  // Compteurs des raccourcis (sans ouvrir le tiroir).
  loadQueue().catch(() => {});
  getJson('/api/core/alerts').then(data => { const urgent = (data.alerts || []).filter(alert => alertUrgency(alert.days) === 'red').length; setCount('alerts', urgent, urgent ? 'error' : ''); }).catch(() => {});
  getJson('/api/adp/visites').then(data => { const late = (data.rows || []).filter(row => row.status === 'overdue').length; setCount('medical', late, late ? 'warning' : ''); }).catch(() => {});
  fillIcons(bar);

  return { openGenerate, openQueue, openDay, openBatch, refreshCounts: () => loadQueue().catch(() => {}) };
}
