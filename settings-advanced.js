// Paramètres avancés (Administrateur RH) : tout le paramétrage au même endroit, en cartes claires.
// Réutilise l'import existant (boutons de la barre d'import) et ajoute organisation, comptes et RGPD.
import { icon, fillIcons } from './ui-icons.js';
import { escapeHtml as escape, toast } from './ui-kit.js';
import { DISPLAY_CHOICES, displayChoice, setDisplayChoice } from './display-options.js';

const REASONS = [
  ['conservation', 'Fin de la durée de conservation'],
  ['effacement', 'Demande d’effacement de la personne (article 17 du RGPD)'],
  ['doublon', 'Doublon ou fiche créée par erreur'],
];
const ROLE_NAMES = { RH_ADMIN: 'Administrateur RH', MANAGER: 'Manager', COLLABORATEUR: 'Collaborateur' };

export function renderAdvancedSettings(data) {
  const host = document.querySelector('#settings-overview');
  if (!host || host.dataset.ready) return;
  host.dataset.ready = '1';
  const people = (data.collaborateurs || []).filter(p => p.statut_collaborateur !== 'Anonymisé');
  const services = data.services || {};
  const directions = data.directions || {};
  const byService = new Map();
  people.forEach(p => byService.set(p.code_service, (byService.get(p.code_service) || 0) + 1));
  const roles = Object.entries(people.reduce((acc, p) => { acc[p.role] = (acc[p.role] || 0) + 1; return acc; }, {}));
  const sorted = [...people].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));
  const section = (id, iconName, title, lead, body, tone = '') => `<section class="card settings-card ${tone}" id="${id}"><header class="settings-card-head"><span class="card-icon">${icon(iconName)}</span><div><h2>${title}</h2><p>${lead}</p></div></header>${body}</section>`;

  host.className = 'settings-advanced';
  host.innerHTML = `
    <header class="settings-head"><h1>Paramètres avancés</h1><p>Tout le paramétrage de Synapse 360, réservé à l’administrateur RH.</p></header>
    <nav class="settings-nav" aria-label="Sections des paramètres">
      <a href="#set-referentiel">${icon('upload')}Référentiel</a><a href="#set-collaborateurs">${icon('users')}Collaborateurs</a><a href="#set-organisation">${icon('hierarchy')}Organisation</a><a href="#set-administration">${icon('settings')}Administration</a><a href="#set-affichage">${icon('layers')}Affichages</a><a href="#set-comptes">${icon('shield')}Comptes et rôles</a><a href="#set-rgpd">${icon('lock')}RGPD</a>
    </nav>
    ${section('set-referentiel', 'upload', 'Référentiel collaborateurs', 'Mettre à jour les fiches à partir d’un fichier CSV, en trois étapes.', `
      <ol class="settings-steps">
        <li><strong>Choisir le fichier</strong><span>Le fichier collaborateurs au format CSV (séparateur virgule, encodage UTF-8).</span></li>
        <li><strong>Vérifier</strong><span>Synapse 360 liste les lignes en erreur et les changements avant tout enregistrement.</span></li>
        <li><strong>Valider</strong><span>Les fiches sont créées ou mises à jour ; chaque import reste dans l’historique.</span></li>
      </ol>
      <div class="settings-actions" id="settings-import-actions"></div>`)}
    ${section('set-collaborateurs', 'users', 'Collaborateurs', `${people.length} fiches actives. Créer, modifier ou compléter une fiche.`, `
      <div class="settings-actions"><a class="button-primary" href="core-rh.html?view=adp#dossiers">${icon('folder')}<span class="button-label">Ouvrir les dossiers pour modifier une fiche</span></a><button type="button" class="button-secondary" data-open-import>${icon('plus')}<span class="button-label">Créer des fiches par import</span></button></div>`)}
    ${section('set-organisation', 'hierarchy', 'Organisation', `${Object.keys(directions).length} directions et ${Object.keys(services).length} services.`, `
      <div class="table-scroll"><table class="data-table settings-table"><thead><tr><th>Service</th><th>Code</th><th class="num">Effectif</th></tr></thead><tbody>
        ${Object.entries(services).sort((a, b) => a[1].localeCompare(b[1], 'fr')).map(([code, label]) => `<tr><td>${escape(label)}</td><td><code>${escape(code)}</code></td><td class="num">${byService.get(code) || 0}</td></tr>`).join('')}
      </tbody></table></div>
      <form class="settings-form" id="settings-service-form" novalidate>
        <h3>Ajouter un service</h3>
        <div class="settings-form-grid">
          <div class="field"><label for="set-service-label">Libellé</label><input id="set-service-label" required maxlength="80" autocomplete="off"></div>
          <div class="field"><label for="set-service-code">Code</label><input id="set-service-code" required maxlength="10" autocomplete="off" pattern="[A-Za-z0-9]{2,10}"></div>
          <div class="field"><label for="set-service-direction">Direction</label><select id="set-service-direction"><option value="">Aucune</option>${Object.entries(directions).sort((a, b) => a[1].localeCompare(b[1], 'fr')).map(([code, label]) => `<option value="${escape(code)}">${escape(label)}</option>`).join('')}</select></div>
        </div>
        <p class="form-banner is-error" role="alert" hidden></p>
        <button type="submit" class="button-secondary">${icon('plus')}<span class="button-label">Ajouter le service</span></button>
      </form>`)}
    ${section('set-comptes', 'shield', 'Comptes et rôles', 'Qui a accès à quoi. Le rôle vient du référentiel ; chaque modification est tracée dans le journal.', `
      <ul class="settings-roles">${roles.sort((a, b) => b[1] - a[1]).map(([role, count]) => `<li data-role="${escape(role)}"><span class="role-dot"></span><strong>${escape(ROLE_NAMES[role] || role)}</strong><span>${count} compte${count > 1 ? 's' : ''}</span></li>`).join('')}</ul>
      <div class="settings-actions"><a class="button-secondary" href="core-rh.html?view=dashboard#journal">${icon('clock')}<span class="button-label">Voir le journal des modifications</span></a></div>`)}
    ${section('set-administration', 'settings', 'Administration (import, export, rôles et habilitations)', 'Espace conçu par Marie : import et export des fichiers RH avec leur journal, matrice des rôles, droits et habilitations.', `
      <div class="settings-actions"><a class="button-secondary" href="/administration/import-export">${icon('upload')}<span class="button-label">Import / export de fichiers</span></a><a class="button-secondary" href="/administration/roles-droits">${icon('shield')}<span class="button-label">Rôles, droits et habilitations</span></a></div>`)}
    ${section('set-affichage', 'layers', 'Affichages à choisir en réunion', 'Quand deux membres de l’équipe ont conçu deux affichages pour la même chose, les deux restent disponibles : on bascule en un clic pour comparer. Le choix est mémorisé sur cet ordinateur.', `
      <div class="settings-display-choices">${Object.entries(DISPLAY_CHOICES).map(([key, choice]) => `<fieldset class="settings-display-choice"><legend>${escape(choice.label)}</legend><p class="muted small">${escape(choice.help)}</p>${Object.entries(choice.options).map(([value, [label, help]]) => `<label class="settings-display-option"><input type="radio" name="display-${key}" value="${value}" data-display-key="${key}"${displayChoice(key) === value ? ' checked' : ''}><span><strong>${escape(label)}</strong><small>${escape(help)}</small></span></label>`).join('')}</fieldset>`).join('')}</div>`)}
    ${section('set-rgpd', 'lock', 'RGPD : effacer un profil', 'Anonymiser un ancien collaborateur ou supprimer un doublon, avec motif et trace dans le journal.', `
      <form class="settings-form" id="settings-gdpr-form" novalidate>
        <div class="settings-form-grid">
          <div class="field"><label for="set-gdpr-person">Profil concerné</label><select id="set-gdpr-person" required><option value="">— Choisir un profil —</option>${sorted.map(p => `<option value="${escape(p.id)}">${escape(p.nom)} ${escape(p.prenom)} · ${escape(p.intitule_poste || '')}</option>`).join('')}</select></div>
          <div class="field"><label for="set-gdpr-reason">Motif légal</label><select id="set-gdpr-reason" required><option value="">— Choisir un motif —</option>${REASONS.map(([value, label]) => `<option value="${value}">${escape(label)}</option>`).join('')}</select></div>
        </div>
        <fieldset class="settings-choice"><legend>Méthode</legend>
          <label><input type="radio" name="set-gdpr-method" value="anonymize" checked><span><strong>Anonymiser (recommandé)</strong><small>Le nom, les coordonnées, la date de naissance, la photo et les compétences sont effacés. Le contrat et la paie restent, sans nom, le temps des obligations légales (5 ans pour les bulletins).</small></span></label>
          <label><input type="radio" name="set-gdpr-method" value="delete"><span><strong>Supprimer définitivement</strong><small>Réservé aux doublons, et seulement si personne n’est rattaché à ce profil.</small></span></label>
        </fieldset>
        <div class="field"><label for="set-gdpr-confirm">Pour confirmer, recopiez le prénom et le nom</label><input id="set-gdpr-confirm" autocomplete="off" required></div>
        <p class="form-banner is-error" role="alert" hidden></p>
        <button type="submit" class="button-danger">${icon('alertCircle')}<span class="button-label">Effacer ce profil</span></button>
      </form>`, 'is-danger-zone')}
  `;
  // L'import existant s'affiche dans la carte Référentiel.
  const toolbar = document.querySelector('#import-toolbar');
  if (toolbar) host.querySelector('#settings-import-actions').append(toolbar);
  host.querySelector('[data-open-import]')?.addEventListener('click', () => document.querySelector('#btn-import-csv')?.click());
  fillIcons(host);

  const post = async (url, body) => {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    return res?.ok ? { ok: true, json } : { ok: false, error: json?.error || 'Action impossible pour le moment.' };
  };
  host.querySelector('#settings-service-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget, banner = form.querySelector('.form-banner');
    const result = await post('/api/adp/settings/service', { label: form.querySelector('#set-service-label').value, code: form.querySelector('#set-service-code').value, direction: form.querySelector('#set-service-direction').value });
    if (!result.ok) { banner.hidden = false; banner.textContent = result.error; return; }
    banner.hidden = true; toast(`Service « ${result.json.service.label} » ajouté.`, { tone: 'success' });
    setTimeout(() => location.reload(), 900);
  });
  host.querySelectorAll('[data-display-key]').forEach(input => input.addEventListener('change', () => {
    setDisplayChoice(input.dataset.displayKey, input.value);
    toast('Affichage enregistré sur cet ordinateur.');
    location.reload();
  }));
  host.querySelector('#settings-gdpr-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget, banner = form.querySelector('.form-banner');
    const empId = form.querySelector('#set-gdpr-person').value, reason = form.querySelector('#set-gdpr-reason').value;
    const method = form.querySelector('input[name="set-gdpr-method"]:checked').value;
    if (!empId || !reason) { banner.hidden = false; banner.textContent = 'Choisissez un profil et un motif.'; return; }
    const person = people.find(p => String(p.id) === empId);
    if (!window.confirm(`${method === 'delete' ? 'Supprimer définitivement' : 'Anonymiser'} le profil de ${person.prenom} ${person.nom} ? Cette action ne peut pas être annulée.`)) return;
    const result = await post('/api/adp/settings/erase', { empId, reason, method, confirmName: form.querySelector('#set-gdpr-confirm').value });
    if (!result.ok) { banner.hidden = false; banner.textContent = result.error; return; }
    banner.hidden = true; toast(method === 'delete' ? 'Profil supprimé. L’action est tracée dans le journal.' : 'Profil anonymisé. L’action est tracée dans le journal.', { tone: 'success' });
    setTimeout(() => location.reload(), 1200);
  });
}
