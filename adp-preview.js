import { TEMPLATE_GROUPS, TEMPLATES, templateLabel } from './doc-templates.js';
import { icon } from './ui-icons.js';
import { enhanceSelect, escapeHtml as escape } from './ui-kit.js';

const button = (label, action, glyph, primary = false) =>
  `<button type="button" class="${primary ? 'button-primary' : 'button-secondary'}" data-adp-action="${action}">${icon(glyph)}<span>${label}</span></button>`;
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

async function gedRequest(path, body = {}) {
  const response = await fetch('/api/ged/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok || data.success === false || data.error) {
    throw new Error(data.error || 'La GED n’a pas confirmé l’opération.');
  }
  return data;
}

export function mountAdpWorkspace({ people, services, canWrite, openDossier, bindDownloads, refreshDossier }) {
  const panel = document.querySelector('#tab-dossiers');
  if (panel.querySelector('.adp-workbar')) return;
  const orderedPeople = [...people].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));
  const byId = new Map(orderedPeople.map(person => [String(person.id), person]));
  const name = id => {
    const p = byId.get(String(id));
    return p ? `${p.prenom} ${p.nom}` : 'Collaborateur';
  };
  panel.classList.add('ap-dossiers');
  panel.querySelector('.core-list').append(panel.querySelector('.directory-pagination-footer'));
  panel.insertAdjacentHTML('afterbegin', `<div class="adp-workbar">
    ${button('Envoi groupé de documents', 'batch', 'send', true)}
  </div>`);

  const dialog = document.createElement('dialog');
  dialog.className = 'adp-dialog';
  dialog.setAttribute('aria-labelledby','adp-dialog-title');
  panel.append(dialog);
  let busy = false;
  let opener;
  let batch;

  function openDialog(title, body, action) {
    if (!dialog.open) opener = document.activeElement;
    dialog.dataset.view = action;
    dialog.classList.toggle('adp-dialog-wide', action === 'batch');
    dialog.innerHTML = `<header><h2 id="adp-dialog-title">${title}</h2>${button('Fermer','close','close')}</header>${body}`;
    if (!dialog.open) dialog.showModal();
    else dialog.querySelector('[data-adp-action="close"]').focus();
  }

  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => opener?.focus());

  function openBatch() {
    if (!canWrite) {
      openDialog('Envois groupés', '<p>La génération est indisponible en démonstration en lecture seule.</p>', 'batch');
      return;
    }
    if (batch) { openDialog('Envois groupés', '', 'batch'); dialog.append(batch); return; }
    const models = TEMPLATE_GROUPS.map(([group, items]) => `<optgroup label="${escape(group)}">${items.map(([id, label]) =>
      `<option value="${escape(id)}">${escape(label)}</option>`).join('')}</optgroup>`).join('');
    const serviceOptions = [...new Set(orderedPeople.map(p => p.code_service).filter(Boolean))]
      .map(id => [id, services?.[id] || id]).sort((a,b) => a[1].localeCompare(b[1], 'fr'));
    const teams = [...new Set(orderedPeople.map(p => String(p.id_manager || '')).filter(id => byId.has(id)))]
      .map(id => [id, name(id)]).sort((a,b) => a[1].localeCompare(b[1], 'fr'));
    openDialog('Envois groupés', `<form id="adp-batch-form" class="adp-batch-form">
      <div class="adp-batch-setup">
        <label for="adp-batch-model" id="adp-batch-model-label">Modèle de document · ${TEMPLATES.length} disponibles</label>
        <select id="adp-batch-model" name="modele" required>${models}</select>
        <p id="adp-batch-description" class="muted small"></p>
        <label for="adp-batch-group">Périmètre</label>
        <select id="adp-batch-group" name="group">
          <option value="">Tous les collaborateurs du périmètre</option>
          <optgroup label="Services">${serviceOptions.map(([id,label])=>`<option value="s:${escape(id)}">${escape(label)}</option>`).join('')}</optgroup>
          <optgroup label="Équipes directes">${teams.map(([id,label])=>`<option value="m:${escape(id)}">${escape(label)}</option>`).join('')}</optgroup>
        </select>
        <label class="adp-check"><input type="checkbox" name="visible" checked> Visible dans Mon espace</label>
        <button type="submit" class="button-primary" data-adp-generate disabled>${icon('file')} Générer et archiver</button>
      </div>
      <fieldset class="adp-batch-targets"><legend>Destinataires</legend>
        <label for="adp-batch-search">Rechercher par nom, poste ou service</label>
        <input type="search" id="adp-batch-search" name="search">
        <div class="adp-actions">${button('Sélectionner les résultats','select-results','check')}${button('Effacer la sélection','clear-selection','close')}</div>
        <p id="adp-batch-count" role="status"></p><div class="adp-recipients"></div>
      </fieldset>
      <section class="adp-batch-results" aria-label="Résultats du lot"><p role="status" class="adp-batch-status"></p><button type="button" class="button-secondary" data-adp-email-lot hidden>Envoyer les PDF archivés par e-mail</button><ul class="adp-queue adp-results"></ul></section>
    </form>`, 'batch');
    const form = dialog.querySelector('form');
    batch = form;
    const chosen = new Set();
    const results = [];
    const controls = form.elements;
    const list = form.querySelector('.adp-recipients');
    const status = form.querySelector('.adp-batch-status');
    const generate = form.querySelector('[data-adp-generate]');
    const template = () => TEMPLATES.find(item => item.id === controls.modele.value);
    const eligible = person => template()?.applies(person);
    const matches = () => {
      const group = controls.group.value;
      const query = normalize(controls.search.value.trim());
      return orderedPeople.filter(person =>
        (!group || group === 's:' + person.code_service || group === 'm:' + person.id_manager)
        && normalize(`${name(person.id)} ${person.intitule_poste || ''} ${services?.[person.code_service] || ''}`).includes(query));
    };
    function counts() {
      const count = [...chosen].filter(id => eligible(byId.get(id))).length;
      form.querySelector('#adp-batch-count').textContent = `${count} destinataire${count === 1 ? '' : 's'} sélectionné${count === 1 ? '' : 's'}`;
      generate.disabled = !count || busy;
    }
    function renderRecipients() {
      const shown = matches();
      list.innerHTML = shown.map(person => {
        const id = String(person.id);
        const allowed = eligible(person);
        return `<label class="adp-check adp-recipient"><input type="checkbox" value="${escape(id)}" ${allowed && chosen.has(id) ? 'checked' : ''} ${allowed ? '' : 'disabled'}>
          <span><strong>${escape(name(id))}</strong><small>${escape(person.intitule_poste || '')}${allowed ? '' : ' · Modèle non applicable'}</small></span></label>`;
      }).join('') || '<p>Aucun résultat.</p>';
      counts();
    }
    function lock(value) {
      busy = value;
      form.inert = value;
      dialog.querySelector('[data-adp-action="close"]').disabled = value;
      counts();
    }
    const emailLot = form.querySelector('[data-adp-email-lot]');
    async function sendDocuments(items) {
      if (busy || !items.length || !window.confirm(items.length === 1 ? `Envoyer « ${items[0].label} » à ${name(items[0].id)} ?` : `Envoyer ${items.length} PDF aux adresses de leurs destinataires ?`)) return;
      lock(true);
      let sent = 0;
      for (const item of items) {
        try {
          await gedRequest('email', { docId: item.doc.docId });
          item.sent = true;
          item.note = 'PDF archivé · envoi accepté par le service de messagerie.';
          sent++;
        } catch (error) { item.note = error.message; }
      }
      lock(false);
      status.textContent = `${sent} envoi${sent === 1 ? '' : 's'} confirmé${sent === 1 ? '' : 's'} sur ${items.length}.`;
      renderResults();
    }
    emailLot.onclick = () => sendDocuments(results.filter(item => item.emailAvailable && !item.sent));
    function renderResults() {
      emailLot.hidden = results.filter(item => item.emailAvailable && !item.sent).length === 0;
      const list = form.querySelector('.adp-results');
      list.innerHTML = results.map((item, index) => `<li><div><strong>${escape(name(item.id))} · ${escape(item.label)}</strong><small>${escape(item.note)}</small></div>
        ${item.doc ? `<div class="adp-actions"><button type="button" class="button-secondary" data-ged-download="${escape(item.doc.docId)}" data-filename="${escape(item.doc.filename)}">Télécharger le PDF</button>
          <button type="button" class="button-secondary" data-adp-person="${escape(item.id)}">Voir dans le dossier</button>
          ${item.emailAvailable && !item.sent ? `<button type="button" class="button-secondary" data-adp-email="${index}">Envoyer par e-mail</button>` : ''}</div>` : ''}</li>`).join('');
      bindDownloads(list);
      list.querySelectorAll('[data-adp-email]').forEach(control => {
        control.onclick = () => sendDocuments([results[Number(control.dataset.adpEmail)]]);
      });
    }
    controls.search.oninput = renderRecipients;
    controls.group.onchange = renderRecipients;
    controls.modele.onchange = () => {
      form.querySelector('#adp-batch-description').textContent = template()?.description || '';
      renderRecipients();
    };
    list.onchange = event => {
      const field = event.target;
      if (field.type !== 'checkbox') return;
      if (field.checked) chosen.add(field.value); else chosen.delete(field.value);
      counts();
    };
    form.querySelector('[data-adp-action="select-results"]').onclick = () => {
      matches().filter(eligible).forEach(person => chosen.add(String(person.id)));
      renderRecipients();
    };
    form.querySelector('[data-adp-action="clear-selection"]').onclick = () => { chosen.clear(); renderRecipients(); };

    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      const model = template();
      const ids = [...chosen].filter(id => eligible(byId.get(id)));
      if (!model || !ids.length) return;
      const visible = controls.visible.checked;
      lock(true);
      status.textContent = `Génération et archivage de ${ids.length} document${ids.length > 1 ? 's' : ''}…`;
      try {
        const result = await gedRequest('generate-batch', { empIds: ids, modele: model.id, visible });
        for (const entry of result.results) {
          const item = { id: entry.empId, label: model.label };
          if (entry.success && entry.doc?.docId) {
            item.doc = entry.doc;
            item.emailAvailable = result.emailAvailable && visible && Boolean(byId.get(entry.empId)?.email);
            item.note = visible ? 'Archivé et disponible dans Mon espace.' : 'Archivé dans le dossier RH.';
            if (visible && !item.emailAvailable) item.note += ' Envoi par e-mail indisponible.';
            chosen.delete(entry.empId);
          } else item.note = entry.error || 'Archivage non confirmé. Vérifiez le dossier avant de relancer.';
          results.push(item);
        }
        status.textContent = `${result.saved} document${result.saved > 1 ? 's' : ''} archivé${result.saved > 1 ? 's' : ''} sur ${result.total}.`;
        if (result.saved < result.total) status.textContent += ' Les destinataires en échec restent sélectionnés.';
        await refreshDossier().catch(() => { status.textContent += ' Actualisez la fiche pour voir la complétion.'; });
      } catch (error) {
        status.textContent = `${error.message} Vérifiez les dossiers avant de relancer : une partie du lot peut déjà être archivée.`;
      } finally {
        lock(false);
        renderRecipients();
        renderResults();
      }
    };
    enhanceSelect(controls.modele, { labelledBy:'adp-batch-model-label' });
    controls.modele.onchange();
  }

  panel.addEventListener('click', event => {
    const action = event.target.closest('[data-adp-action]')?.dataset.adpAction;
    const id = event.target.closest('[data-adp-person]')?.dataset.adpPerson;
    if (busy) return;
    if (id) { dialog.close(); openDossier(id); }
    if (action === 'close') dialog.close();
    if (action === 'batch') openBatch();
  });
}

