// Listes de choix avec recherche, au format de la recherche universelle (Ctrl K).
// Chaque liste déroulante d'une seule valeur (une personne, un service, un statut…) reçoit un
// champ où l'on tape pour filtrer. La liste d'origine reste en place, cachée : sa valeur et ses
// événements « change » sont ceux qu'attend le code des modules, qui n'a donc rien à changer.
// Exclusions : listes à choix multiples, listes de moins de 3 options, listes de nombres
// (« 10 / 20 / 50 »), et toute liste marquée data-no-search.
import { icon } from './ui-icons.js';

const MIN_OPTIONS = 3;
const enhanced = new Map();
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const normalize = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('fr-FR');
// « Prénom NOM » ou « Prénom NOM — Poste » : on affiche des initiales, comme pour une personne.
const PERSON = /^[A-ZÀ-ÖØ-Ý][\p{Ll}'’-]+(?:[ -][A-ZÀ-ÖØ-Ý][\p{Ll}'’-]+)*\s+[A-ZÀ-ÖØ-Ý'’ -]{2,}$/u;

function parts(option) {
  const text = option.textContent.trim();
  const [label, ...rest] = text.split(/\s+[—–]\s+/);
  return { label, hint: rest.join(' — '), text };
}
const isPlaceholder = (option, index) => index === 0 && (!option.value || /^(tous|toutes|—|-)/i.test(option.textContent.trim()));
const initialsOf = label => label.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();

function eligible(select) {
  if (!(select instanceof HTMLSelectElement) || select.multiple || select.dataset.noSearch !== undefined || enhanced.has(select)) return false;
  if (select.closest('[data-no-search], .palette, .ss-pop')) return false;
  const options = [...select.options];
  if (options.length < MIN_OPTIONS && select.dataset.search === undefined) return false;
  if (options.every(option => /^\s*\d+([,.]\d+)?\s*$/.test(option.textContent))) return false;
  return true;
}

let pop = null;
let current = null;

function buildPop() {
  pop = document.createElement('div');
  pop.className = 'ss-pop';
  pop.hidden = true;
  pop.innerHTML = `<div class="palette-search ss-search">${icon('search')}<input type="text" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="ss-results" autocomplete="off" aria-label="Rechercher dans la liste"></div><ul class="palette-results ss-results" id="ss-results" role="listbox"></ul>`;
  document.body.append(pop);
  const input = pop.querySelector('input');
  input.addEventListener('input', () => { current.active = 0; renderList(); });
  input.addEventListener('keydown', event => {
    if (!current) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); current.active = Math.min(current.active + 1, current.items.length - 1); renderList(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); current.active = Math.max(current.active - 1, 0); renderList(); }
    else if (event.key === 'Enter') { event.preventDefault(); choose(current.active); }
    else if (event.key === 'Escape') { event.preventDefault(); close(true); }
    else if (event.key === 'Tab') close(false);
  });
  pop.querySelector('.ss-results').addEventListener('mousedown', event => {
    const option = event.target.closest('[data-index]');
    if (option) { event.preventDefault(); choose(Number(option.dataset.index)); }
  });
  document.addEventListener('mousedown', event => { if (current && !pop.contains(event.target) && event.target !== current.trigger && !current.trigger.contains(event.target)) close(false); });
  window.addEventListener('resize', () => current && place());
  document.addEventListener('scroll', event => { if (current && !pop.contains(event.target)) place(); }, true);
}

function place() {
  const rect = current.trigger.getBoundingClientRect();
  const width = Math.max(rect.width, 320);
  const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
  const below = window.innerHeight - rect.bottom;
  pop.style.width = `${width}px`;
  pop.style.left = `${left}px`;
  if (below < 300 && rect.top > below) { pop.style.top = ''; pop.style.bottom = `${window.innerHeight - rect.top + 6}px`; }
  else { pop.style.bottom = ''; pop.style.top = `${rect.bottom + 6}px`; }
}

function renderList() {
  const { select } = current;
  const needle = normalize(pop.querySelector('input').value).trim();
  const items = [];
  [...select.options].forEach((option, index) => {
    if (option.hidden) return;
    const info = parts(option);
    if (needle && !normalize(info.text).includes(needle)) return;
    items.push({ index, option, ...info, group: option.parentElement instanceof HTMLOptGroupElement ? option.parentElement.label : '', placeholder: isPlaceholder(option, index) });
  });
  current.items = items;
  current.active = Math.min(current.active, Math.max(items.length - 1, 0));
  let group = null;
  const list = pop.querySelector('.ss-results');
  list.innerHTML = items.length ? items.map((item, position) => {
    const head = item.group !== group && item.group ? `<li class="palette-group" role="presentation">${esc(item.group)}</li>` : '';
    group = item.group;
    const person = PERSON.test(item.label);
    const visual = item.placeholder ? `<span class="palette-icon">${icon('close')}</span>` : person ? `<span class="palette-avatar">${esc(initialsOf(item.label))}</span>` : `<span class="palette-icon">${icon(current.kind)}</span>`;
    const selected = item.option.selected ? ' is-selected' : '';
    return `${head}<li role="option" id="ss-option-${position}" class="ss-option${selected}" aria-selected="${position === current.active}" aria-disabled="${item.option.disabled}" data-index="${position}">${visual}<span><strong>${esc(item.label)}</strong>${item.hint ? `<small>${esc(item.hint)}</small>` : ''}</span>${item.option.selected ? `<span class="ss-check">${icon('check')}</span>` : ''}</li>`;
  }).join('') : '<li class="palette-empty" role="presentation">Aucun résultat.</li>';
  pop.querySelector('input').setAttribute('aria-activedescendant', items.length ? `ss-option-${current.active}` : '');
  list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}

function choose(position) {
  const item = current?.items[position];
  if (!item || item.option.disabled) return;
  const { select } = current;
  if (select.selectedIndex !== item.index) {
    select.selectedIndex = item.index;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  close(true);
}

function open(entry, initial = '') {
  if (!pop) buildPop();
  if (current && current !== entry) close(false);
  current = entry;
  current.active = Math.max(0, entry.select.selectedIndex);
  entry.trigger.setAttribute('aria-expanded', 'true');
  const input = pop.querySelector('input');
  input.value = initial;
  input.setAttribute('aria-label', entry.trigger.getAttribute('aria-label') || 'Rechercher');
  // Une fenêtre modale (<dialog> ouverte avec showModal) passe au premier plan : la liste doit y être
  // rattachée, sinon elle s'ouvre derrière la fenêtre et reste invisible.
  const host = entry.trigger.closest('dialog[open]') || document.body;
  if (pop.parentElement !== host) host.append(pop);
  pop.hidden = false;
  renderList();
  if (initial) { current.active = 0; renderList(); }
  place();
  input.focus();
}

function close(focusTrigger) {
  if (!current) return;
  const { trigger } = current;
  trigger.setAttribute('aria-expanded', 'false');
  pop.hidden = true;
  current = null;
  if (focusTrigger) trigger.focus();
}

function labelOf(select) {
  if (select.getAttribute('aria-label')) return select.getAttribute('aria-label');
  const label = select.id && document.querySelector(`label[for="${CSS.escape(select.id)}"]`);
  return (label?.textContent || select.name || 'Choisir une valeur').trim();
}

function kindOf(select) {
  const key = normalize(`${select.id} ${select.name} ${labelOf(select)} ${select.options[0]?.textContent}`);
  if (/collab|personne|employe|salarie|manager|interlocut/.test(key)) return 'user';
  if (/service|direction|equipe|etablissement|site/.test(key)) return 'layers';
  if (/statut|status|etat|state/.test(key)) return 'checkCircle';
  if (/periode|annee|year|date|echeance|campagne/.test(key)) return 'calendar';
  return 'arrowRight';
}

function sync(entry) {
  const { select, trigger } = entry;
  const option = select.options[select.selectedIndex];
  const text = option ? parts(option).label : '';
  const value = trigger.querySelector('.ss-value');
  if (value.textContent !== text) value.textContent = text;
  trigger.disabled = select.disabled;
  trigger.hidden = select.hidden;
  // Une liste déjà habillée par ui-kit (enhanceSelect) : on garde la version avec recherche, on masque l'autre.
  select._styledMenu?.holder?.classList.add('ss-replaced');
  if (eligibleAgain(select) === false) unenhance(entry);
}
const eligibleAgain = select => select.isConnected ? true : false;

function unenhance(entry) {
  entry.trigger.remove();
  entry.select.classList.remove('ss-native');
  enhanced.delete(entry.select);
}

function enhance(select) {
  if (!eligible(select)) return;
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = `ss-trigger ${select.className.replace(/\bselect-native-hidden\b/g, '')}`.replace(/\s+/g, ' ').trim();
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-label', labelOf(select));
  trigger.innerHTML = `<span class="ss-value"></span>${icon('chevronDown')}`;
  const width = select.getBoundingClientRect().width;
  if (width) trigger.style.minWidth = `${Math.round(width)}px`;
  if (select.style.width) trigger.style.width = select.style.width;
  const entry = { select, trigger, kind: kindOf(select), items: [], active: 0 };
  select.after(trigger);
  select.classList.add('ss-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  enhanced.set(select, entry);
  sync(entry);
  trigger.addEventListener('click', () => (current === entry ? close(true) : open(entry)));
  trigger.addEventListener('keydown', event => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) { event.preventDefault(); open(entry); }
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); open(entry, event.key); }
  });
  select.addEventListener('change', () => sync(entry));
  if (select.id) document.querySelectorAll(`label[for="${CSS.escape(select.id)}"]`).forEach(label => label.addEventListener('click', event => { event.preventDefault(); trigger.focus(); }));
}

function scan(root = document) {
  (root.matches?.('select') ? [root] : [...(root.querySelectorAll?.('select') || [])]).forEach(enhance);
}

export function setupSearchableSelects() {
  if (setupSearchableSelects.done || document.body.classList.contains('login-page')) return;
  setupSearchableSelects.done = true;
  scan();
  new MutationObserver(records => {
    for (const record of records) {
      record.addedNodes.forEach(node => node.nodeType === 1 && scan(node));
      if (record.target instanceof HTMLSelectElement) {
        const entry = enhanced.get(record.target);
        if (entry) sync(entry); else enhance(record.target);
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
  // Une valeur posée par le code (filtres réinitialisés…) sans événement : on recale l'affichage.
  setInterval(() => enhanced.forEach(sync), 400);
}
