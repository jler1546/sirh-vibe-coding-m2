// Illustrations des « Nouveautés à tester » et de l'agent d'Analyses Synapse,
// dans le style des avatars de l'application (avatar.js) : mêmes personnages, mêmes couleurs.
import { avatarSvg } from './avatar.js';

// Personnages fixes (jamais ceux d'un vrai collaborateur).
export const AGENT_AVATAR = { fond: '#E1E9F8', teint: '#EBC1A0', cheveux: 'chignon', couleurCheveux: '#5A3A24', lunettes: 'rondes', barbe: 'aucune', tenue: '#36579A', col: 'veste', accessoire: 'casque' };
const TESTERS = [
  { fond: '#F8E2D8', teint: '#D9A27B', cheveux: 'boucles', couleurCheveux: '#2B2420', lunettes: 'aucune', barbe: 'aucune', tenue: '#B84E30', col: 'pull', accessoire: 'boucles' },
  { fond: '#E2F0ED', teint: '#F6D7C3', cheveux: 'court', couleurCheveux: '#8C5A33', lunettes: 'carrees', barbe: 'courte', tenue: '#2F7A70', col: 'chemise', accessoire: 'badge' },
  { fond: '#FAEDCF', teint: '#8E5737', cheveux: 'long', couleurCheveux: '#2B2420', lunettes: 'aucune', barbe: 'aucune', tenue: '#B08A22', col: 'veste', accessoire: 'aucun' },
];

/** Avatar de l'agent (affiché à côté de sa lecture des résultats). */
export const agentAvatar = (size = 40) => avatarSvg(AGENT_AVATAR, { size, title: 'Agent Synapse' });

// Un avatar placé dans l'illustration : cercle découpé, liseré clair.
const placed = (config, x, y, size, id) => `<g transform="translate(${x} ${y})">
  <clipPath id="${id}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></clipPath>
  <g clip-path="url(#${id})">${avatarSvg(config, { size }).replace('<svg ', `<svg x="0" y="0" `)}</g>
  <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 1}" fill="none" stroke="var(--color-bg-card, #fff)" stroke-width="3"/></g>`;

/**
 * Illustration du bandeau : l'agent au centre, trois testeurs autour, un graphique et des étincelles.
 * Décorative (aria-hidden) : le texte du bandeau porte le sens.
 */
export function previewIllustration() {
  return `<svg class="preview-illustration" viewBox="0 0 260 150" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <rect x="8" y="14" width="244" height="122" rx="22" fill="var(--color-bg-selection, #E7F0FA)"/>
    <g class="preview-illustration-chart" transform="translate(150 34)">
      <rect width="84" height="58" rx="10" fill="var(--color-bg-card, #fff)" stroke="var(--color-border-divider, #E4E7EC)"/>
      <rect x="12" y="34" width="10" height="14" rx="2" fill="var(--color-data-seq-2, #9FB6E8)"/>
      <rect x="28" y="24" width="10" height="24" rx="2" fill="var(--color-data-seq-3, #6E8FD6)"/>
      <rect x="44" y="30" width="10" height="18" rx="2" fill="var(--color-data-seq-2, #9FB6E8)"/>
      <rect x="60" y="12" width="10" height="36" rx="2" fill="var(--color-role-admin, #8E4129)"/>
      <path d="M12 20 32 14 48 18 66 6" fill="none" stroke="var(--color-accent-ocre, #B08A22)" stroke-width="2" stroke-linecap="round"/>
    </g>
    ${placed(TESTERS[0], 22, 28, 46, 'pi-a')}
    ${placed(TESTERS[1], 30, 82, 42, 'pi-b')}
    ${placed(TESTERS[2], 196, 92, 40, 'pi-c')}
    ${placed(AGENT_AVATAR, 84, 40, 72, 'pi-agent')}
    <g class="preview-illustration-sparkles" fill="var(--color-accent-ocre, #B08A22)">
      <path d="M150 112l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="M78 24l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M238 30l2 4 4 2-4 2-2 4-2-4-4-2 4-2z"/>
    </g>
  </svg>`;
}
