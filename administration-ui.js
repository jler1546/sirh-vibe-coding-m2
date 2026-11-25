// Petits composants d'affichage du widget « Rôles, droits et habilitations » (travail de Marie).
export const escapeAdmin = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const adminStatus = (status, icon, label) =>
  `<span class="adm-status" data-status="${status}"><span class="adm-status-icon" aria-hidden="true">${escapeAdmin(icon)}</span>${escapeAdmin(label)}</span>`;
export const adminAlert = (tone, icon, label) =>
  `<div class="adm-alert" data-tone="${tone}"${tone === 'error' ? ' role="alert"' : ''}><span class="adm-status-icon" aria-hidden="true">${escapeAdmin(icon)}</span><strong>${escapeAdmin(label)}</strong></div>`;
export const adminChip = (scope, label) => `<span class="adm-chip" data-scope="${scope}">${escapeAdmin(label)}</span>`;
