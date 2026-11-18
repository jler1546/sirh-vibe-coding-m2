import { navigationIcon, renderNavigation } from './navigation.js';

export const escapeAdmin = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const adminStatus = (status, icon, label) =>
  `<span class="adm-status" data-status="${status}"><span class="adm-status-icon" aria-hidden="true">${escapeAdmin(icon)}</span>${escapeAdmin(label)}</span>`;
export const adminAlert = (tone, icon, label) =>
  `<div class="adm-alert" data-tone="${tone}"${tone === 'error' ? ' role="alert"' : ''}><span class="adm-status-icon" aria-hidden="true">${escapeAdmin(icon)}</span><strong>${escapeAdmin(label)}</strong></div>`;
export const adminChip = (scope, label) => `<span class="adm-chip" data-scope="${scope}">${escapeAdmin(label)}</span>`;

export async function adminContext() {
  const response = await fetch('/api/core/context');
  if (!response.ok) throw Error('La session est indisponible.');
  const context = await response.json();
  renderNavigation('administration', context.role, context);
  const user = context.collaborateurs.find(person => person.id === context.connectedUserId);
  const name = [user?.prenom, user?.nom].filter(Boolean).join(' ');
  const role = context.role === 'SIRH_ADMIN' ? 'Administrateur SIRH' : 'Administrateur RH';
  const initials = [user?.prenom, user?.nom].filter(Boolean).map(value => value[0]).join('');
  const identity = document.querySelector('.adm-identity');
  identity.dataset.role = context.role === 'SIRH_ADMIN' ? 'sirh' : 'rh';
  identity.innerHTML = `<span class="adm-avatar" aria-hidden="true">${escapeAdmin(initials)}</span><span>${escapeAdmin(name)} · ${role}</span>`;
  const demoSelector = document.querySelector('#demo-role-switcher');
  if (demoSelector) {
    const label = document.createElement('label');
    label.textContent = 'Démo';
    const select = demoSelector.cloneNode(true);
    select.removeAttribute('id');
    select.value = demoSelector.value;
    select.onchange = () => {
      demoSelector.value = select.value;
      demoSelector.dispatchEvent(new Event('change', { bubbles: true }));
    };
    label.append(select);
    identity.prepend(label);
  }
  return context;
}

export function mountAdminChrome() {
  const scope = document.querySelector('.admin-scope');
  const hero = scope.querySelector('.adm-hero');
  const heading = hero.querySelector('h1');
  const anchors = [...hero.querySelectorAll('nav a')];
  for (const anchor of anchors) {
    const match = /^(\d+) · (.+)$/.exec(anchor.textContent.trim());
    if (match) anchor.innerHTML = `<code aria-hidden="true">${match[1]}</code><span>${escapeAdmin(match[2])}</span>`;
  }
  hero.querySelector('[data-adm-page]').textContent = heading.textContent;
  for (const target of scope.querySelectorAll('[data-adm-icon]')) target.innerHTML = navigationIcon(target.dataset.admIcon);
}
