// gta-shell.js — Branche les vues GTA sur la navigation commune de Synapse 360.
// Les pages views/*.html déclarent <base href="../"> : tous les liens relatifs
// (navigation, styles, scripts) se résolvent donc depuis la racine du site.
import { renderNavigation } from '../navigation.js';

export async function initGtaShell(activeId) {
  try {
    const response = await fetch('/api/core/context');
    if (response.status === 401) { window.location.replace('index.html'); return null; }
    if (!response.ok) return null;
    const context = await response.json();
    const connected = context.collaborateurs?.find(person => person.id === context.connectedUserId);
    renderNavigation(activeId, connected?.role, context);
    return { context, connected };
  } catch {
    // Page ouverte hors serveur (aperçu Bolt, fichier local) : la maquette reste consultable.
    return null;
  }
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
