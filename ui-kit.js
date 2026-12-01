// Composants d'interface communs de la charte « Ardoise et argile » :
// fenêtres modales, saisie de code à 6 cases, compte à rebours de renvoi,
// liste déroulante stylée et message de confirmation.
import { icon, fillIcons } from './ui-icons.js';

export const english = () => { try { return localStorage.getItem('synapse-menu-language') === 'en'; } catch { return false; } };
export const tr = (fr, en) => english() ? en : fr;
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---------- Pastille de format de fichier (charte V2 p. 17 et 44) ---------- */
// Pictogramme + extension en capitales, couleur propre au format : le sens ne repose jamais sur la couleur seule.
const FORMAT_TONES = { pdf: 'pdf', docx: 'docx', doc: 'docx', xlsx: 'xlsx', xls: 'xlsx', csv: 'csv', zip: 'zip', png: 'image', jpg: 'image', jpeg: 'image' };
export function fileFormat(filename) {
  const ext = String(filename ?? '').split('.').pop().toLowerCase();
  return FORMAT_TONES[ext] ? { ext: ext === 'jpeg' ? 'JPG' : ext.toUpperCase(), tone: FORMAT_TONES[ext] } : null;
}
export function formatPill(filename) {
  const format = fileFormat(filename);
  return format ? `<span class="format-pill is-${format.tone}" title="${tr('Format', 'Format')} ${format.ext}">${icon('file')}${format.ext}</span>` : '';
}

/* ---------- Fenêtre modale ---------- */
// <dialog class="modal"> : voile flouté, Échap, clic sur le voile et [data-close] ferment ;
// le focus reste dans la fenêtre et revient au déclencheur à la fermeture.
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
export function setupModal(dialog, { onClose } = {}) {
  if (!dialog || dialog.dataset.modalReady) return dialog;
  dialog.dataset.modalReady = 'true';
  fillIcons(dialog);
  let trigger = null;
  // Clic sur le voile : seulement si l'appui ET le relâchement ont lieu sur le voile. Sinon, choisir
  // une valeur dans une liste qui se referme sous le pointeur (liste avec recherche) fermait la fenêtre.
  let pressedOnBackdrop = false;
  dialog.addEventListener('pointerdown', event => { pressedOnBackdrop = event.target === dialog; });
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-close]')) { event.preventDefault(); close(); return; }
    if (event.target === dialog && pressedOnBackdrop) close(); // clic sur le voile
    pressedOnBackdrop = false;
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
    const finish = () => {
      // Message encore affiché dans cette fenêtre : il passe à la fenêtre ouverte suivante (ou à la page) au lieu de disparaître avec elle.
      const host = dialog.querySelector(':scope > #toast');
      if (host) (topDialog(dialog) || document.body).append(host);
      dialog.classList.remove('is-closing'); dialog.close(); onClose?.(); trigger?.focus?.();
    };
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
  // La liste flotte au-dessus de la page (position fixe) : elle n’est jamais rognée par une
  // fenêtre ou un tiroir qui défile ; elle s’ouvre vers le haut s’il manque de place dessous.
  const place = () => {
    const rect = trigger.getBoundingClientRect();
    list.classList.add('is-floating');
    list.style.left = rect.left + 'px'; list.style.width = rect.width + 'px';
    const height = Math.min(list.scrollHeight || 280, 280), below = window.innerHeight - rect.bottom - 12;
    list.style.top = (below < height && rect.top - 12 > below ? Math.max(8, rect.top - 6 - height) : rect.bottom + 6) + 'px';
  };
  const setOpen = open => {
    if (open && openSelect && openSelect !== api) openSelect.close();
    list.hidden = !open; trigger.setAttribute('aria-expanded', String(open)); holder.classList.toggle('is-open', open);
    if (open) { openSelect = api; active = Math.max(0, options.findIndex(o => o.value === selected)); render(); place(); trigger.setAttribute('aria-activedescendant', `${id}-opt-${active}`); list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }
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
  window.addEventListener('scroll', event => { if (!list.hidden && !list.contains(event.target)) place(); }, true);
  window.addEventListener('resize', () => { if (!list.hidden) setOpen(false); });
  const api = {
    get value() { return selected; },
    set value(v) { selected = v; render(); },
    close: () => setOpen(false),
    focus: () => trigger.focus(),
  };
  render();
  return api;
}

/* ---------- Liste stylée branchée sur une liste native ---------- */
// La liste native reste dans la page (identifiant, valeur et écouteurs conservés) mais n’est plus
// affichée ; le choix fait dans la liste stylée est recopié dessus avec un événement « change ».
export function enhanceSelect(select, { labelledBy, icon: iconName } = {}) {
  if (!select || select.multiple) return null;
  if (select._styledMenu) return select._styledMenu;
  const holder = document.createElement('div');
  holder.id = (select.id || 'select-' + Math.random().toString(36).slice(2)) + '-menu';
  select.after(holder);
  select.classList.add('select-native-hidden');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  const options = [];
  const readOptions = () => options.splice(0, options.length, ...[...select.options].map(o => ({ value: o.value, label: o.textContent.trim() })));
  readOptions();
  const menu = createSelectMenu(holder, {
    options, value: select.value, labelledBy, icon: iconName,
    onChange: value => { if (select.value !== value) { select.value = value; select.dispatchEvent(new Event('change', { bubbles: true })); select.dispatchEvent(new Event('input', { bubbles: true })); } },
  });
  const trigger = holder.querySelector('.select-trigger');
  const refresh = () => {
    readOptions(); menu.value = select.value;
    trigger.disabled = select.disabled;
    holder.hidden = select.hidden;
  };
  new MutationObserver(refresh).observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'hidden'] });
  select.addEventListener('change', refresh);
  refresh();
  select._styledMenu = { refresh, focus: () => trigger.focus(), holder };
  return select._styledMenu;
}

/* ---------- Calendrier stylé (date unique) ---------- */
// Le champ date natif garde la valeur (AAAA-MM-JJ) et ses écouteurs ; il est remplacé à l’écran
// par un bouton et un calendrier de 320 px. Les jours après `max` sont indisponibles.
const isoOf = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const parseIso = value => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || ''); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; };
export function createDatePicker(input, { max = input.max || '', today = isoOf(new Date()), placeholder } = {}) {
  if (!input || input._datePicker) return input?._datePicker || null;
  const locale = english() ? 'en-GB' : 'fr-FR';
  const holder = document.createElement('div');
  holder.className = 'date-picker';
  const triggerId = (input.id || 'date') + '-trigger';
  holder.innerHTML = `<button type="button" class="date-trigger" id="${triggerId}" aria-haspopup="dialog" aria-expanded="false"><span class="date-value"></span>${icon('calendar')}</button><div class="date-popover" role="dialog" aria-label="${tr('Choisir une date', 'Choose a date')}" hidden></div>`;
  input.after(holder);
  input.classList.add('select-native-hidden');
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  document.querySelectorAll(`label[for="${CSS.escape(input.id)}"]`).forEach(label => { label.htmlFor = triggerId; });
  const trigger = holder.querySelector('.date-trigger'), valueEl = holder.querySelector('.date-value'), pop = holder.querySelector('.date-popover');
  let view = parseIso(input.value) || parseIso(today) || new Date();
  view = new Date(view.getFullYear(), view.getMonth(), 1);
  let focusIso = input.value || today;
  const showValue = () => {
    const date = parseIso(input.value);
    valueEl.textContent = date ? date.toLocaleDateString(locale) : (placeholder || tr('jj/mm/aaaa', 'dd/mm/yyyy'));
    valueEl.classList.toggle('is-placeholder', !date);
  };
  const setValue = iso => {
    input.value = iso;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    showValue();
  };
  const render = () => {
    const year = view.getFullYear(), month = view.getMonth();
    const first = new Date(year, month, 1);
    const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
    const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' }).slice(0, 2));
    const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
    const nextMonth = new Date(year, month + 1, 1);
    const nextDisabled = max && isoOf(nextMonth) > max;
    pop.innerHTML = `<div class="date-head"><strong>${escapeHtml(first.toLocaleDateString(locale, { month: 'long', year: 'numeric' }))}</strong><span class="date-nav"><button type="button" data-month="-1" aria-label="${tr('Mois précédent', 'Previous month')}">${icon('chevronLeft')}</button><button type="button" data-month="1" aria-label="${tr('Mois suivant', 'Next month')}"${nextDisabled ? ' disabled' : ''}>${icon('chevronRight')}</button></span></div>
      <table class="date-grid" role="grid"><thead><tr>${weekdays.map(d => `<th scope="col">${escapeHtml(d)}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: 6 }, (_, w) => `<tr>${days.slice(w * 7, w * 7 + 7).map(day => {
        const iso = isoOf(day), out = day.getMonth() !== month, disabled = max && iso > max;
        return `<td><button type="button" data-day="${iso}" class="${out ? 'is-outside' : ''}${iso === today ? ' is-today' : ''}" aria-pressed="${iso === input.value}" tabindex="${iso === focusIso ? 0 : -1}"${disabled ? ' disabled' : ''} aria-label="${escapeHtml(day.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}">${day.getDate()}</button></td>`;
      }).join('')}</tr>`).join('')}</tbody></table>
      <div class="date-foot"><button type="button" class="link-button" data-clear>${tr('Effacer', 'Clear')}</button><button type="button" class="link-button" data-today>${tr('Aujourd’hui', 'Today')}</button></div>`;
  };
  const place = () => {
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 16);
    pop.style.width = width + 'px';
    pop.style.left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)) + 'px';
    const below = rect.bottom + 8, height = pop.offsetHeight || 380;
    pop.style.top = (below + height > window.innerHeight && rect.top - height - 8 > 0 ? rect.top - height - 8 : below) + 'px';
  };
  const focusDay = () => pop.querySelector(`[data-day="${focusIso}"]`)?.focus();
  const setOpen = open => {
    pop.hidden = !open; trigger.setAttribute('aria-expanded', String(open)); holder.classList.toggle('is-open', open);
    if (open) {
      focusIso = input.value || (max && today > max ? max : today);
      const date = parseIso(focusIso); view = new Date(date.getFullYear(), date.getMonth(), 1);
      render(); place(); focusDay();
    }
  };
  const close = (refocus = true) => { if (!pop.hidden) { setOpen(false); if (refocus) trigger.focus(); } };
  trigger.addEventListener('click', () => setOpen(pop.hidden));
  pop.addEventListener('click', event => {
    const nav = event.target.closest('[data-month]');
    if (nav) { view = new Date(view.getFullYear(), view.getMonth() + Number(nav.dataset.month), 1); focusIso = isoOf(view); render(); pop.querySelector(`[data-month="${nav.dataset.month}"]`)?.focus(); return; }
    const day = event.target.closest('[data-day]');
    if (day && !day.disabled) { setValue(day.dataset.day); close(); return; }
    if (event.target.closest('[data-clear]')) { setValue(''); close(); return; }
    if (event.target.closest('[data-today]')) { setValue(max && today > max ? max : today); close(); }
  });
  pop.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; }
    const day = event.target.closest('[data-day]');
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (day && moves[event.key]) {
      event.preventDefault();
      const date = parseIso(day.dataset.day); date.setDate(date.getDate() + moves[event.key]);
      const iso = isoOf(date); if (max && iso > max) return;
      focusIso = iso;
      if (date.getMonth() !== view.getMonth() || !pop.querySelector(`[data-day="${iso}"]:not(.is-outside)`)) view = new Date(date.getFullYear(), date.getMonth(), 1);
      render(); focusDay();
    }
  });
  document.addEventListener('mousedown', event => { if (!holder.contains(event.target)) close(false); });
  window.addEventListener('resize', () => close(false));
  window.addEventListener('scroll', () => { if (!pop.hidden) place(); }, true);
  input.addEventListener('change', showValue);
  showValue();
  input._datePicker = { focus: () => trigger.focus(), close, refresh: showValue, trigger };
  return input._datePicker;
}

/* ---------- Message de confirmation ---------- */
// Bas de page, centré, fond dense de marque, coche verte et croix ; disparaît après 6 s.
let toastTimer = null;
/** Dernière fenêtre ouverte qui ne se ferme pas (hors `except`). */
function topDialog(except = null) {
  return [...document.querySelectorAll('dialog[open]:not(.is-closing)')].filter(dialog => dialog !== except).pop() || null;
}
export function toast(message, { tone = 'success', duration = 6000 } = {}) {
  let host = document.querySelector('#toast');
  if (!host) { host = document.createElement('div'); host.id = 'toast'; host.className = 'toast'; host.setAttribute('role', 'status'); document.body.append(host); }
  // Au-dessus d'une fenêtre ou d'un tiroir ouvert (couche supérieure) : sinon le message passe sous le voile.
  // Une fenêtre en train de se fermer (confirmation juste après « Enregistrer ») est ignorée : le message disparaissait avec elle.
  const openDialog = topDialog();
  if (host.parentElement !== (openDialog || document.body)) (openDialog || document.body).append(host);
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
