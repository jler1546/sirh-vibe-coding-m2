// Composants d'interface communs de la charte « Ardoise et argile » :
// fenêtres modales, saisie de code à 6 cases, compte à rebours de renvoi,
// liste déroulante stylée et message de confirmation.
import { icon, fillIcons } from './ui-icons.js';

export const english = () => { try { return localStorage.getItem('synapse-menu-language') === 'en'; } catch { return false; } };
export const tr = (fr, en) => english() ? en : fr;
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---------- Fenêtre modale ---------- */
// <dialog class="modal"> : voile flouté, Échap, clic sur le voile et [data-close] ferment ;
// le focus reste dans la fenêtre et revient au déclencheur à la fermeture.
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
export function setupModal(dialog, { onClose } = {}) {
  if (!dialog || dialog.dataset.modalReady) return dialog;
  dialog.dataset.modalReady = 'true';
  fillIcons(dialog);
  let trigger = null;
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-close]')) { event.preventDefault(); close(); return; }
    if (event.target === dialog) close(); // clic sur le voile
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const items = [...dialog.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null || el === document.activeElement);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  function close() {
    if (!dialog.open) return;
    const finish = () => { dialog.classList.remove('is-closing'); dialog.close(); onClose?.(); trigger?.focus?.(); };
    if (reducedMotion()) { finish(); return; }
    dialog.classList.add('is-closing');
    setTimeout(finish, 160);
  }
  dialog.openModal = (fromElement = document.activeElement) => {
    trigger = fromElement;
    dialog.showModal();
    const target = dialog.querySelector('[autofocus]') || [...dialog.querySelectorAll('.modal-step:not([hidden]) input, .modal-step:not([hidden]) textarea, .modal-step:not([hidden]) [role="combobox"], input, textarea')].find(el => el.offsetParent !== null);
    (target || dialog.querySelector('.modal-close'))?.focus();
  };
  dialog.closeModal = close;
  return dialog;
}
export function showStep(dialog, name) {
  dialog.querySelectorAll('.modal-step').forEach(step => { step.hidden = step.dataset.step !== name; });
  const heading = dialog.querySelector(`.modal-step[data-step="${name}"] h2`);
  heading?.focus?.();
}

/* ---------- Bouton en cours de chargement ---------- */
export function setBusy(button, busy, busyLabel) {
  if (!button) return;
  const label = button.querySelector('.button-label');
  if (busy) {
    if (label && busyLabel) { button.dataset.label = label.textContent; label.textContent = busyLabel; }
    button.classList.add('is-loading'); button.disabled = true; button.setAttribute('aria-busy', 'true');
  } else {
    if (label && button.dataset.label) { label.textContent = button.dataset.label; delete button.dataset.label; }
    button.classList.remove('is-loading'); button.removeAttribute('aria-busy');
  }
}

/* ---------- Code à 6 cases ---------- */
// Collage d'un code : remplit les 6 cases ; validation automatique à la 6e case ;
// flèches gauche/droite, effacement arrière vers la case précédente.
export function createOtpInput(container, { length = 6, onComplete, label = 'Chiffre' } = {}) {
  container.innerHTML = Array.from({ length }, (_, i) => `<input class="otp-box" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="${i === 0 ? 'one-time-code' : 'off'}" aria-label="${label} ${i + 1} ${tr('sur', 'of')} ${length}">`).join('');
  const boxes = [...container.querySelectorAll('input')];
  const value = () => boxes.map(b => b.value).join('');
  const fill = (digits, start = 0) => {
    const clean = String(digits).replace(/\D/g, '').slice(0, length - start);
    [...clean].forEach((d, i) => { boxes[start + i].value = d; });
    const next = Math.min(start + clean.length, length - 1);
    boxes[next].focus();
    refresh();
    if (value().length === length) onComplete?.(value());
  };
  const refresh = () => boxes.forEach(b => b.classList.toggle('is-filled', Boolean(b.value)));
  boxes.forEach((box, index) => {
    box.addEventListener('input', () => {
      const digits = box.value.replace(/\D/g, '');
      if (digits.length > 1) { box.value = ''; fill(digits, index); return; }
      box.value = digits;
      refresh();
      container.classList.remove('is-invalid');
      if (digits && index < length - 1) boxes[index + 1].focus();
      if (value().length === length) onComplete?.(value());
    });
    box.addEventListener('keydown', event => {
      if (event.key === 'Backspace' && !box.value && index > 0) { boxes[index - 1].value = ''; boxes[index - 1].focus(); refresh(); event.preventDefault(); }
      else if (event.key === 'ArrowLeft' && index > 0) { boxes[index - 1].focus(); event.preventDefault(); }
      else if (event.key === 'ArrowRight' && index < length - 1) { boxes[index + 1].focus(); event.preventDefault(); }
    });
    box.addEventListener('paste', event => {
      const text = event.clipboardData?.getData('text') || '';
      if (!/\d/.test(text)) return;
      event.preventDefault();
      fill(text, 0);
    });
    box.addEventListener('focus', () => box.select());
  });
  return {
    value,
    focus: () => (boxes.find(b => !b.value) || boxes[length - 1]).focus(),
    clear: () => { boxes.forEach(b => { b.value = ''; }); refresh(); boxes[0].focus(); },
    setInvalid: invalid => container.classList.toggle('is-invalid', invalid),
    setDisabled: disabled => boxes.forEach(b => { b.disabled = disabled; }),
  };
}

/* ---------- Renvoi après compte à rebours ---------- */
// Affiche « Renvoyer le code dans 0:42 », puis un bouton « Renvoyer le code ».
export function createResendTimer(holder, { seconds = 60, label, waitingLabel, onResend }) {
  let timer = null, remaining = 0;
  const render = () => {
    if (remaining > 0) {
      const mm = Math.floor(remaining / 60), ss = String(remaining % 60).padStart(2, '0');
      holder.innerHTML = `<span class="resend-wait">${escapeHtml(waitingLabel)} <span class="num">${mm}:${ss}</span></span>`;
    } else {
      holder.innerHTML = `<button type="button" class="link-button">${escapeHtml(label)}</button>`;
      holder.querySelector('button').onclick = async event => {
        const button = event.currentTarget; button.disabled = true;
        try { const next = await onResend(); start(next || seconds); }
        catch { button.disabled = false; }
      };
    }
  };
  function start(duration = seconds) {
    clearInterval(timer); remaining = duration; render();
    timer = setInterval(() => { remaining -= 1; render(); if (remaining <= 0) clearInterval(timer); }, 1000);
  }
  return { start, stop: () => { clearInterval(timer); holder.innerHTML = ''; } };
}

/* ---------- Liste déroulante stylée (une seule valeur) ---------- */
// Remplace la liste native : bouton 46 px, panneau rayon 16, choix courant coché.
let openSelect = null;
export function createSelectMenu(holder, { options, value = '', placeholder = '', labelledBy, icon: iconName, onChange }) {
  const id = holder.id || ('select-' + Math.random().toString(36).slice(2));
  holder.classList.add('select-menu');
  holder.innerHTML = `<button type="button" class="select-trigger" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}-list"${labelledBy ? ` aria-labelledby="${labelledBy} ${id}-value"` : ''}>${iconName ? icon(iconName) : ''}<span class="select-value" id="${id}-value"></span>${icon('chevronDown')}</button><ul class="select-list" id="${id}-list" role="listbox" tabindex="-1" hidden></ul>`;
  const trigger = holder.querySelector('.select-trigger'), list = holder.querySelector('.select-list'), current = holder.querySelector('.select-value');
  let selected = value, active = -1;
  const render = () => {
    const option = options.find(o => o.value === selected);
    current.textContent = option ? option.label : placeholder;
    current.classList.toggle('is-placeholder', !option);
    list.innerHTML = options.map((o, i) => `<li role="option" id="${id}-opt-${i}" data-value="${escapeHtml(o.value)}" aria-selected="${o.value === selected}"${i === active ? ' class="is-active"' : ''}><span>${escapeHtml(o.label)}</span>${o.value === selected ? icon('check') : ''}</li>`).join('');
  };
  const setOpen = open => {
    if (open && openSelect && openSelect !== api) openSelect.close();
    list.hidden = !open; trigger.setAttribute('aria-expanded', String(open)); holder.classList.toggle('is-open', open);
    if (open) { openSelect = api; active = Math.max(0, options.findIndex(o => o.value === selected)); render(); trigger.setAttribute('aria-activedescendant', `${id}-opt-${active}`); }
    else { if (openSelect === api) openSelect = null; trigger.removeAttribute('aria-activedescendant'); }
  };
  const choose = index => {
    const option = options[index]; if (!option) return;
    selected = option.value; setOpen(false); render(); trigger.focus(); onChange?.(selected);
  };
  trigger.addEventListener('click', () => setOpen(list.hidden));
  trigger.addEventListener('keydown', event => {
    const open = !list.hidden;
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      if (!open) { setOpen(true); return; }
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      render(); trigger.setAttribute('aria-activedescendant', `${id}-opt-${active}`);
      list.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
    } else if ((event.key === 'Enter' || event.key === ' ') && open) { event.preventDefault(); choose(active); }
    else if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
    else if (event.key === 'Tab' && open) setOpen(false);
  });
  list.addEventListener('mousedown', event => event.preventDefault());
  list.addEventListener('click', event => { const item = event.target.closest('[role="option"]'); if (item) choose(options.findIndex(o => o.value === item.dataset.value)); });
  document.addEventListener('click', event => { if (!holder.contains(event.target) && !list.hidden) setOpen(false); });
  const api = {
    get value() { return selected; },
    set value(v) { selected = v; render(); },
    close: () => setOpen(false),
    focus: () => trigger.focus(),
  };
  render();
  return api;
}

/* ---------- Message de confirmation ---------- */
// Bas de page, centré, fond dense de marque, coche verte et croix ; disparaît après 6 s.
let toastTimer = null;
export function toast(message, { tone = 'success', duration = 6000 } = {}) {
  let host = document.querySelector('#toast');
  if (!host) { host = document.createElement('div'); host.id = 'toast'; host.className = 'toast'; host.setAttribute('role', 'status'); document.body.append(host); }
  host.className = 'toast is-' + tone;
  host.innerHTML = `${icon(tone === 'error' ? 'alertCircle' : tone === 'info' ? 'info' : 'checkCircle')}<span>${escapeHtml(message)}</span><button type="button" class="toast-close" aria-label="${tr('Fermer', 'Close')}">${icon('close')}</button>`;
  host.hidden = false;
  host.querySelector('.toast-close').onclick = () => { host.hidden = true; };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { host.hidden = true; }, duration);
}

/* ---------- Requête JSON ---------- */
export async function postJson(url, body) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  let data = {};
  try { data = await response.json(); } catch {}
  return { ok: response.ok && data.ok !== false, status: response.status, data };
}
