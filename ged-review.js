// ged-review.js — Revue d'une pièce déposée (RH) : « Accepter » ou « Demander un remplacement ».
// Utilisé depuis la file « À traiter » (adp-preview.js) et depuis la fiche GED (core-rh.js).
// Le motif est obligatoire pour un remplacement : le salarié le lit dans Mon espace et dans sa cloche.
// L'acceptation ne change jamais la visibilité du document (règles de visibilité inchangées).
import { icon, fillIcons } from './ui-icons.js';
import { setupModal, toast, escapeHtml as escape } from './ui-kit.js';

async function setStatut(docId, statut, motif = '') {
  const response = await fetch('/api/ged/statut', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docId, statut, motif }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(data.error || 'La GED n’a pas confirmé l’opération.');
  return data.doc;
}

/** Accepte la pièce. Renvoie le document mis à jour, ou null en cas d'échec (message affiché). */
export async function acceptPiece({ docId, filename = '', button = null }) {
  if (button?.disabled) return null;
  if (button) button.disabled = true;
  try {
    const doc = await setStatut(docId, 'accepte');
    toast(`Pièce acceptée${filename ? ` : ${filename}` : ''}. Le salarié voit « Acceptée » dans Mon espace.`);
    return doc;
  } catch (error) {
    toast(error.message, { tone: 'error' });
    if (button) button.disabled = false;
    return null;
  }
}

let dialog = null;
/** Ouvre la fenêtre de demande de remplacement. Résout avec le document mis à jour, ou null si annulé. */
export function requestReplacement({ docId, filename = '', category = '', personName = '', trigger = document.activeElement }) {
  dialog?.remove();
  dialog = document.createElement('dialog');
  dialog.className = 'modal';
  dialog.setAttribute('aria-labelledby', 'ged-replace-title');
  dialog.innerHTML = `<form class="modal-box" method="dialog" novalidate>
      <header class="modal-header"><span class="modal-icon">${icon('upload')}</span><div><h2 id="ged-replace-title">Demander un remplacement</h2>
        <p class="modal-subtitle">${escape([category, personName].filter(Boolean).join(' · '))}</p></div>
        <button type="button" class="modal-close" data-close aria-label="Fermer">${icon('close')}</button></header>
      <div class="modal-body">
        ${filename ? `<p class="ged-review-file">${icon('file')}<span>${escape(filename)}</span></p>` : ''}
        <div class="field"><label for="ged-replace-motif">Motif <span aria-hidden="true">*</span></label>
          <textarea id="ged-replace-motif" name="motif" rows="4" maxlength="500" required aria-describedby="ged-replace-help ged-replace-error"></textarea>
          <p class="field-help" id="ged-replace-help">Obligatoire. Le salarié le lit dans Mon espace, avec le bouton « Remplacer ». La version actuelle reste dans l’historique.</p>
          <p class="field-error" id="ged-replace-error" role="alert" hidden></p></div>
      </div>
      <footer class="modal-footer"><div class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>Annuler</button>
        <button type="submit" class="button-primary">${icon('send')}<span>Envoyer la demande</span></button></div></footer>
    </form>`;
  document.body.append(dialog);
  fillIcons(dialog);
  return new Promise(resolve => {
    let result = null;
    setupModal(dialog, { onClose: () => { resolve(result); dialog?.remove(); dialog = null; } });
    const form = dialog.querySelector('form');
    const field = form.elements.motif;
    const error = dialog.querySelector('#ged-replace-error');
    const submit = form.querySelector('[type="submit"]');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const motif = field.value.trim();
      if (motif.length < 3) { error.textContent = 'Indiquez le motif de la demande de remplacement.'; error.hidden = false; field.setAttribute('aria-invalid', 'true'); field.focus(); return; }
      submit.disabled = true; error.hidden = true; field.removeAttribute('aria-invalid');
      try {
        result = await setStatut(docId, 'a_remplacer', motif);
        toast('Demande de remplacement envoyée : le salarié voit le motif dans Mon espace.');
        dialog.querySelector('[data-close]').click();
      } catch (failure) {
        error.textContent = failure.message; error.hidden = false; submit.disabled = false;
      }
    });
    dialog.openModal(trigger);
    setTimeout(() => field.focus(), 50);
  });
}

/** Retire un document de la consultation (RH) après confirmation. Le fichier, ses versions et le journal sont conservés. */
export function confirmRemoval({ docId, filename = '', personName = '', trigger = document.activeElement }) {
  dialog?.remove();
  dialog = document.createElement('dialog');
  dialog.className = 'modal';
  dialog.setAttribute('aria-labelledby', 'ged-remove-title');
  dialog.innerHTML = `<div class="modal-box modal-confirm">
      <button type="button" class="modal-close" data-close aria-label="Fermer">${icon('close')}</button>
      <span class="modal-icon is-danger">${icon('trash')}</span>
      <h2 id="ged-remove-title" tabindex="-1">Retirer ce document de la consultation ?</h2>
      <p><strong>${escape(filename)}</strong>${personName ? ` · ${escape(personName)}` : ''}<br>Il disparaît du dossier et de Mon espace, et ne peut plus être téléchargé. Le fichier, ses versions et l’historique sont conservés et l’action est tracée à votre nom.</p>
      <p class="field-error" role="alert" hidden></p>
      <footer class="modal-footer"><div class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>Annuler</button>
        <button type="button" class="button-danger" data-remove>${icon('trash')}<span>Retirer le document</span></button></div></footer>
    </div>`;
  document.body.append(dialog);
  fillIcons(dialog);
  return new Promise(resolve => {
    let removed = false;
    setupModal(dialog, { onClose: () => { resolve(removed); dialog?.remove(); dialog = null; } });
    const button = dialog.querySelector('[data-remove]');
    const error = dialog.querySelector('.field-error');
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true; error.hidden = true;
      try {
        const response = await fetch('/api/ged/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docId }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.error) throw new Error(data.error || 'Le retrait n’a pas été confirmé.');
        removed = true;
        toast(`Document retiré de la consultation : ${filename}.`);
        dialog.querySelector('[data-close]').click();
      } catch (failure) { error.textContent = failure.message; error.hidden = false; button.disabled = false; }
    });
    dialog.openModal(trigger);
    setTimeout(() => dialog?.querySelector('#ged-remove-title')?.focus(), 50);
  });
}
