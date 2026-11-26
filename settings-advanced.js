// Administration (Administrateur RH) : une seule page, cinq widgets dans l'ordre du travail RH.
//   1. Importer les données collaborateurs (assistant d'import existant)
//   2. Exporter les données collaborateurs (choix des colonnes, population, Excel ou CSV)
//   3. Valeurs des référentiels (structures juridiques et organisationnelles)
//   4. Rôles, droits et habilitations (travail de Marie, monté dans le widget)
//   5. RGPD : effacer un profil (avec e-mail d'information facultatif, envoyé avant l'effacement)
//   6. Journal des modifications (audit-view.js ; seul emplacement du journal)
// Au-dessus du sommaire : « Nouveautés à tester » (preview-features.mjs). Une nouveauté activée ajoute son widget
// (Analyses Synapse : analyses-view.js) en tête de liste.
import { icon, fillIcons } from './ui-icons.js';
import { escapeHtml as escape, toast } from './ui-kit.js';
import { openPeopleExport, logPeopleExport } from './people-export.js';
import { selectAnalyticsPeople, civilToday } from './adp-rules.js';
import { previewIllustration } from './preview-illustration.js';

const REASONS = [
  ['conservation', 'Fin de la durée de conservation'],
  ['effacement', 'Demande d’effacement de la personne (article 17 du RGPD)'],
  ['doublon', 'Doublon ou fiche créée par erreur'],
];
const POPULATIONS = [['courants', 'Collaborateurs actuels'], ['anciens', 'Anciens collaborateurs'], ['tous', 'Tous (actuels et anciens)']];
// Référentiels administrables. Les natures de contrat restent volontairement figées.
const REF_GROUPS = [
  ['Structures juridiques', [['juridique', 'Structures juridiques']]],
  ['Structures organisationnelles', [['direction', 'Directions'], ['service', 'Services'], ['etablissement', 'Établissements'], ['equipe', 'Équipes']]],
];
const SECTIONS = [
  ['set-analyses', 'sparkle', 'Analyses (bêta)'],
  ['set-import', 'upload', 'Importer'], ['set-export', 'download', 'Exporter'], ['set-referentiels', 'list', 'Référentiels'],
  ['set-roles', 'shield', 'Rôles et droits'], ['set-rgpd', 'lock', 'RGPD'], ['set-journal', 'clock', 'Journal'],
];
// Lien « Voir dans le journal » : ouvre le widget Journal filtré sur le module concerné.
const journalLink = module => ` <a class="settings-journal-link" href="#set-journal" data-journal-module="${module}">Voir dans le journal</a>`;
let journalHost = null, journalLoaded = false;
// Recharge le widget Journal (le serveur écrit la ligne juste après sa réponse, d'où le court délai).
// Ne déplie pas le widget, et ne fait rien tant que le journal n'a jamais été ouvert.
async function refreshJournal(filter = null) {
  if (!journalHost || !journalLoaded) return;
  await new Promise(resolve => setTimeout(resolve, 300));
  const { renderAuditJournal } = await import('./audit-view.js');
  await renderAuditJournal(journalHost, { embedded: true, filter });
}

const post = async (url, body) => {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  const json = await res?.json().catch(() => ({})) || {};
  return res?.ok ? { ok: true, json } : { ok: false, status: res?.status || 0, json, error: json.error || (res ? 'Action impossible pour le moment.' : 'Serveur injoignable : vérifiez qu’il est bien lancé.') };
};
const banner = (root, text, tone = 'is-error') => {
  root.className = `form-banner ${tone}`;
  root.hidden = !text; root.textContent = text || '';
};

export function renderAdvancedSettings(data) {
  const host = document.querySelector('#settings-overview');
  if (!host || host.dataset.ready) return;
  host.dataset.ready = '1';
  const people = (data.collaborateurs || []).filter(p => p.statut_collaborateur !== 'Anonymisé');
  const sorted = [...people].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));
  // Carte réductible : l'en-tête (icône, titre, ligne grise) reste visible ; le titre est le bouton qui plie ou déplie.
  const section = (id, iconName, title, lead, body, tone = '') => `<section class="card settings-card is-collapsible ${tone}" id="${id}" data-open="false">
    <header class="settings-card-head" data-toggle-area><span class="card-icon">${icon(iconName)}</span><div class="settings-card-titles">
      <h2 id="${id}-title"><button type="button" class="settings-card-toggle" aria-expanded="false" aria-controls="${id}-body"><span>${title}</span>${icon('chevronDown')}</button></h2>
      <p>${lead}</p></div></header>
    <div class="settings-card-body" id="${id}-body" role="region" aria-labelledby="${id}-title" hidden>${body}</div></section>`;

  host.className = 'settings-advanced';
  host.innerHTML = `
    <header class="settings-head"><h1>Administration</h1><p>Données collaborateurs, référentiels, rôles et RGPD, réservés à l’administrateur RH.</p></header>
    ${section('set-nouveautes', 'sparkle', 'Nouveautés à tester', 'Fonctions en avant-première, activées pour vous seul. Donnez votre avis avant la livraison.', `
      <div class="preview-banner"><div class="preview-art">${previewIllustration()}</div><div class="preview-cards" data-preview-cards><p class="muted">Chargement des nouveautés…</p></div></div>`, 'is-preview')}
    <div class="settings-nav-bar">
      <nav class="settings-nav" aria-label="Sections de l’administration">
        ${SECTIONS.map(([id, iconName, label]) => `<a href="#${id}">${icon(iconName)}${label}</a>`).join('')}
      </nav>
      <div class="settings-fold-all" role="group" aria-label="Affichage des widgets">
        <button type="button" class="button-secondary" data-fold-all="false">${icon('collapse')}<span class="button-label">Tout réduire</span></button>
        <button type="button" class="button-secondary" data-fold-all="true">${icon('expand')}<span class="button-label">Tout agrandir</span></button>
      </div>
    </div>
    ${section('set-analyses', 'sparkle', 'Analyses Synapse <span class="preview-badge">Bêta</span>', 'Posez une question : l’agent croise toutes les données du SIRH et répond avec des graphiques. Résultats agrégés, groupes de moins de 5 personnes masqués.', `
      <div id="settings-analyses-host"><p class="muted">Chargement des analyses…</p></div>`, 'is-preview')}
    ${section('set-import', 'upload', 'Importer les données collaborateurs', `Créer ou mettre à jour les fiches à partir d’un fichier CSV, en trois étapes.${journalLink('Dossier collaborateur')}`, `
      <ol class="settings-steps">
        <li><strong>Choisir le fichier</strong><span>Le fichier collaborateurs au format CSV (séparateur virgule ou point-virgule, encodage UTF-8).</span></li>
        <li><strong>Vérifier</strong><span>Synapse 360 liste les lignes en erreur et les changements avant tout enregistrement.</span></li>
        <li><strong>Valider</strong><span>Les lignes valides sont enregistrées ; chaque import reste dans l’historique avec son rapport.</span></li>
      </ol>
      <div class="settings-actions" id="settings-import-actions"></div>`)}
    ${section('set-export', 'download', 'Exporter les données collaborateurs', `Toute l’entreprise, avec les colonnes de votre choix, en Excel ou en CSV. Chaque export est tracé dans le journal.${journalLink('Dossier collaborateur')}`, `
      <form class="settings-form" id="settings-export-form" novalidate>
        <div class="settings-form-grid">
          <fieldset class="settings-choice"><legend>Population</legend>${POPULATIONS.map(([value, label], index) => `<label><input type="radio" name="set-export-population" value="${value}"${index === 0 ? ' checked' : ''}><span><strong>${label}</strong></span></label>`).join('')}</fieldset>
          <fieldset class="settings-choice"><legend>Format</legend>
            <label><input type="radio" name="set-export-format" value="xlsx" checked><span><strong>Excel (.xlsx)</strong><small>Mise en forme, filtres et en-têtes figés.</small></span></label>
            <label><input type="radio" name="set-export-format" value="csv"><span><strong>CSV</strong><small>Pour un autre logiciel (paie, tableur).</small></span></label>
          </fieldset>
        </div>
        <p class="form-banner is-warning" role="note">${icon('alert')}<span>Ce fichier peut contenir des données personnelles et salariales. Ne le partagez qu’avec les personnes habilitées et supprimez-le quand il n’est plus utile.</span></p>
        <p class="form-banner is-error" role="alert" hidden></p>
        <button type="submit" class="button-primary">${icon('download')}<span class="button-label">Choisir les colonnes et exporter</span></button>
      </form>`)}
    ${section('set-referentiels', 'list', 'Valeurs des référentiels', `Les listes proposées dans les fiches et acceptées à l’import. Les natures de contrat (CDI, CDD, Stage, Alternance, Freelance) restent figées.${journalLink('Organisation et postes')}`, `
      <div class="settings-ref" id="settings-ref"><p class="muted">Chargement des référentiels…</p></div>`)}
    ${section('set-roles', 'shield', 'Rôles, droits et habilitations', 'Matrice des rôles, test des droits et revue des accès (données fictives).', `
      <div id="settings-roles-host"><p class="muted">Chargement de la matrice…</p></div>`)}
    ${section('set-rgpd', 'lock', 'RGPD : effacer un profil', `Anonymiser un ancien collaborateur ou supprimer un doublon, avec motif et trace dans le journal.${journalLink('Dossier collaborateur')}`, `
      <form class="settings-form" id="settings-gdpr-form" novalidate>
        <div class="settings-form-grid">
          <div class="field"><label for="set-gdpr-person">Profil concerné</label><select id="set-gdpr-person" required><option value="">— Choisir un profil —</option>${sorted.map(p => `<option value="${escape(p.id)}">${escape(p.nom)} ${escape(p.prenom)} · ${escape(p.intitule_poste || '')}</option>`).join('')}</select></div>
          <div class="field"><label for="set-gdpr-reason">Motif légal</label><select id="set-gdpr-reason" required><option value="">— Choisir un motif —</option>${REASONS.map(([value, label]) => `<option value="${value}">${escape(label)}</option>`).join('')}</select></div>
        </div>
        <fieldset class="settings-choice"><legend>Méthode</legend>
          <label><input type="radio" name="set-gdpr-method" value="anonymize" checked><span><strong>Anonymiser (recommandé)</strong><small>Le nom, les coordonnées, la date de naissance, la photo et les compétences sont effacés. Le contrat et la paie restent, sans nom, le temps des obligations légales (5 ans pour les bulletins).</small></span></label>
          <label><input type="radio" name="set-gdpr-method" value="delete"><span><strong>Supprimer définitivement</strong><small>Réservé aux doublons, et seulement si personne n’est rattaché à ce profil.</small></span></label>
        </fieldset>
        <fieldset class="settings-notice" id="set-gdpr-notice">
          <legend class="visually-hidden">Information du collaborateur</legend>
          <label class="settings-check"><input type="checkbox" id="set-gdpr-notify" checked><span><strong>Informer le collaborateur par e-mail</strong><small id="set-gdpr-notify-help">Choisissez un profil et un motif pour préparer l’e-mail.</small></span></label>
          <div class="settings-notice-body" id="set-gdpr-mail" hidden>
            <p class="muted small" id="set-gdpr-recipient"></p>
            <div class="field"><label for="set-gdpr-subject">Objet</label><input id="set-gdpr-subject" maxlength="200" autocomplete="off"></div>
            <div class="field"><label for="set-gdpr-message">Message (modifiable)</label><textarea id="set-gdpr-message" rows="12" maxlength="6000"></textarea></div>
          </div>
        </fieldset>
        <div class="field"><label for="set-gdpr-confirm">Pour confirmer, recopiez le prénom et le nom</label><input id="set-gdpr-confirm" autocomplete="off" required></div>
        <p class="form-banner is-error" role="alert" hidden></p>
        <div class="settings-confirm" id="set-gdpr-step" hidden></div>
        <button type="submit" class="button-danger" id="set-gdpr-submit">${icon('alertCircle')}<span class="button-label">Effacer ce profil</span></button>
      </form>`, 'is-danger-zone')}
    ${section('set-journal', 'clock', 'Journal des modifications', 'Qui a modifié quoi, quand et sur qui : filtres, détail avant → après, annulation d’une modification de fiche et export CSV.', `
      <div id="settings-journal-host" aria-live="polite"><p class="muted">Chargement du journal…</p></div>`)}
  `;
  // L'import existant s'affiche dans le premier widget.
  const toolbar = document.querySelector('#import-toolbar');
  if (toolbar) host.querySelector('#settings-import-actions').append(toolbar);
  fillIcons(host);

  setupExport(host, data);
  setupReferentials(host);
  setupGdpr(host, people);
  setupJournal(host);
  // Rôles et Journal : contenu chargé au premier dépliage (et tout de suite s'ils sont déjà dépliés).
  const lazy = { 'set-roles': () => setupRoles(host, data), 'set-journal': () => loadJournal(),
    'set-analyses': () => import('./analyses-view.js').then(({ mountAnalyses }) => mountAnalyses(host.querySelector('#settings-analyses-host'), { onRun: () => refreshJournal() })) };
  setPreviewWidget(host, false);
  setupFolding(host, lazy);
  setupPreview(host, data);
  // Le contenu arrive après le chargement : l'ancre demandée (#set-roles…) est dépliée puis rejointe.
  const target = location.hash && host.querySelector(location.hash.replace(/[^#\w-]/g, ''));
  if (target?.classList.contains('settings-card')) requestAnimationFrame(() => openSection(target, { scroll: true }));
}

// ---- Widgets réductibles ----
// État mémorisé par widget sur ce navigateur ; rien de mémorisé = réduit.
const FOLD_KEY = id => `synapse:administration:${id}`;
// Le bandeau des nouveautés est ouvert par défaut ; les autres widgets sont réduits.
const DEFAULT_OPEN = new Set(['set-nouveautes']);
const readOpen = id => { try { const value = localStorage.getItem(FOLD_KEY(id)); return value === null ? DEFAULT_OPEN.has(id) : value === '1'; } catch { return DEFAULT_OPEN.has(id); } };
const saveOpen = (id, open) => { try { localStorage.setItem(FOLD_KEY(id), open ? '1' : '0'); } catch {} };
let lazyLoaders = {};
const loadedSections = new Set();

function setSection(card, open, { remember = true } = {}) {
  const button = card.querySelector('.settings-card-toggle'), body = card.querySelector('.settings-card-body');
  card.dataset.open = String(open);
  button.setAttribute('aria-expanded', String(open));
  body.hidden = !open; // le contenu reste dans la page : une saisie en cours n'est pas perdue
  if (remember) saveOpen(card.id, open);
  if (open && lazyLoaders[card.id] && !loadedSections.has(card.id)) { loadedSections.add(card.id); lazyLoaders[card.id](); }
}
/** Déplie un widget (sommaire, ancre, lien « Voir dans le journal ») puis, au besoin, fait défiler jusqu'à lui. */
function openSection(card, { scroll = false } = {}) {
  if (!card) return;
  setSection(card, true);
  if (scroll) card.scrollIntoView({ block: 'start' });
}

function setupFolding(host, lazy) {
  lazyLoaders = lazy;
  const cards = [...host.querySelectorAll('.settings-card.is-collapsible')];
  for (const card of cards) setSection(card, readOpen(card.id), { remember: false });
  host.addEventListener('click', event => {
    // Un lien dans l'en-tête (« Voir dans le journal ») ne plie ni ne déplie la carte où il se trouve.
    if (event.target.closest('a')) return;
    const area = event.target.closest('[data-toggle-area]');
    if (!area) return;
    const card = area.closest('.settings-card');
    setSection(card, card.dataset.open !== 'true');
    if (!event.target.closest('.settings-card-toggle')) card.querySelector('.settings-card-toggle').focus();
  });
  host.querySelectorAll('[data-fold-all]').forEach(button => button.addEventListener('click', () => {
    const open = button.dataset.foldAll === 'true';
    cards.filter(card => !card.hidden).forEach(card => setSection(card, open));
  }));
  // Sommaire : déplie le widget visé avant d'y aller.
  host.querySelector('.settings-nav').addEventListener('click', event => {
    const link = event.target.closest('a[href^="#set-"]');
    if (!link) return;
    event.preventDefault();
    history.replaceState(null, '', `${location.pathname}${location.search}${link.getAttribute('href')}`);
    openSection(host.querySelector(link.getAttribute('href')), { scroll: true });
  });
}

// ---- 2. Export ----
function setupExport(host, data) {
  const form = host.querySelector('#settings-export-form'), error = form.querySelector('.form-banner.is-error');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const population = form.querySelector('[name="set-export-population"]:checked').value;
    const format = form.querySelector('[name="set-export-format"]:checked').value;
    const submit = form.querySelector('[type=submit]'); submit.disabled = true;
    try {
      const res = await fetch('/api/core/context?population=tous');
      if (!res.ok) throw new Error('Impossible de charger les fiches de l’entreprise.');
      const everyone = (await res.json()).collaborateurs || [];
      const today = civilToday();
      const selected = selectAnalyticsPeople(everyone, { population: [population] }, today);
      const label = POPULATIONS.find(([value]) => value === population)[1];
      banner(error, '');
      openPeopleExport({ people: selected, everyone, services: data.services || {}, date: today, format,
        // Chaque export est tracé au journal (sans les données exportées), puis le widget Journal se met à jour.
        onExport: async ({ keys, count }) => { const traced = await logPeopleExport({ source: 'administration', population, format, keys, count, demo: data.demo === true }); if (traced.logged) refreshJournal(); },
        filters: [['Périmètre', 'Toute l’entreprise'], ['Population', label], ['Date d’extraction', today.split('-').reverse().join('/')]],
        filename: `Synapse360-collaborateurs-${population}-${today}.xlsx` });
    } catch (err) { banner(error, err.message); }
    finally { submit.disabled = false; }
  });
}

// ---- 3. Valeurs des référentiels ----
function setupReferentials(host) {
  const root = host.querySelector('#settings-ref');
  let lists = {}, active = 'juridique', editing = null, deleting = null;
  const load = async () => {
    const res = await fetch('/api/adp/settings/referentiels').catch(() => null);
    if (!res?.ok) { root.innerHTML = `<p class="form-banner is-error" role="alert">Référentiels indisponibles${res ? '' : ' : serveur injoignable'}.</p>`; return; }
    lists = (await res.json()).lists || {};
    render();
  };
  const option = (values, selected, empty) => `<option value="">${empty}</option>${values.map(v => `<option value="${escape(v.code)}"${v.code === selected ? ' selected' : ''}>${escape(v.label)} (${escape(v.code)})</option>`).join('')}`;
  const extraHead = { service: '<th>Direction</th>', etablissement: '<th>Adresse</th>', equipe: '<th>Service</th>' };
  const labelOf = (kind, code) => lists[kind]?.find(v => v.code === code)?.label || code || '—';
  const extraCell = (kind, v) => kind === 'service' ? `<td>${escape(labelOf('direction', v.direction))}</td>`
    : kind === 'etablissement' ? `<td>${escape([v.adresse, [v.code_postal, v.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '—')}</td>`
    : kind === 'equipe' ? `<td>${escape(labelOf('service', v.service))}</td>` : '';
  const extraFields = (kind, v = {}, prefix) => kind === 'service'
    ? `<div class="field"><label for="${prefix}-direction">Direction</label><select id="${prefix}-direction" name="direction">${option(lists.direction || [], v.direction, 'Aucune')}</select></div>`
    : kind === 'etablissement'
      ? `<div class="field"><label for="${prefix}-adresse">Adresse</label><input id="${prefix}-adresse" name="adresse" maxlength="120" value="${escape(v.adresse || '')}"></div>
         <div class="field"><label for="${prefix}-cp">Code postal</label><input id="${prefix}-cp" name="code_postal" maxlength="5" inputmode="numeric" value="${escape(v.code_postal || '')}"></div>
         <div class="field"><label for="${prefix}-ville">Ville</label><input id="${prefix}-ville" name="ville" maxlength="80" value="${escape(v.ville || '')}"></div>`
      : kind === 'equipe'
        ? `<div class="field"><label for="${prefix}-service">Service de rattachement</label><select id="${prefix}-service" name="service" required>${option(lists.service || [], v.service, '— Choisir —')}</select></div>` : '';
  const usage = (kind, v) => {
    const parts = [`${v.count} fiche${v.count > 1 ? 's' : ''}`];
    if (kind === 'direction' && v.services) parts.push(`${v.services} service${v.services > 1 ? 's' : ''}`);
    if (kind === 'service' && v.equipes) parts.push(`${v.equipes} équipe${v.equipes > 1 ? 's' : ''}`);
    return parts.join(' · ');
  };
  const blocked = (kind, v) => v.count || (kind === 'direction' && v.services) || (kind === 'service' && v.equipes);
  function render() {
    const kindLabel = REF_GROUPS.flatMap(([, kinds]) => kinds).find(([kind]) => kind === active)[1];
    const values = lists[active] || [];
    root.innerHTML = `
      <div class="settings-ref-tabs" role="tablist" aria-label="Référentiels">${REF_GROUPS.map(([group, kinds]) => `<div class="settings-ref-group"><span class="settings-ref-group-label">${group}</span><div class="settings-ref-group-tabs">${kinds.map(([kind, label]) => `<button type="button" role="tab" id="ref-tab-${kind}" aria-controls="ref-panel" aria-selected="${kind === active}" tabindex="${kind === active ? 0 : -1}" data-kind="${kind}">${label}<span class="settings-ref-count">${(lists[kind] || []).length}</span></button>`).join('')}</div></div>`).join('')}</div>
      <div id="ref-panel" role="tabpanel" aria-labelledby="ref-tab-${active}">
        <div class="table-scroll"><table class="data-table settings-table"><caption class="visually-hidden">${kindLabel}</caption><thead><tr><th>Libellé</th><th>Code</th>${extraHead[active] || ''}<th class="num">Rattachements</th><th><span class="visually-hidden">Actions</span></th></tr></thead><tbody>
          ${values.length ? values.map(v => editing === v.code ? `<tr class="is-editing"><td colspan="${extraHead[active] ? 5 : 4}"><form class="settings-form settings-ref-edit" data-edit="${escape(v.code)}"><div class="settings-form-grid"><div class="field"><label for="ref-edit-label">Libellé de ${escape(v.code)}</label><input id="ref-edit-label" name="label" required maxlength="80" value="${escape(v.label)}"></div>${extraFields(active, v, 'ref-edit')}</div><p class="muted small">Le nouveau libellé est recopié dans les ${v.count} fiche(s) rattachée(s).</p><p class="form-banner is-error" role="alert" hidden></p><div class="settings-actions"><button type="submit" class="button-primary">Enregistrer</button><button type="button" class="button-secondary" data-cancel>Annuler</button></div></form></td></tr>`
            : `<tr><td>${escape(v.label)}</td><td><code>${escape(v.code)}</code></td>${extraCell(active, v)}<td class="num">${usage(active, v)}</td><td class="settings-ref-actions">
              ${deleting === v.code ? `<span class="settings-inline-confirm" role="group" aria-label="Confirmer la suppression">Supprimer « ${escape(v.label)} » ? <button type="button" class="button-danger" data-delete-confirm="${escape(v.code)}">Supprimer</button><button type="button" class="button-secondary" data-cancel>Annuler</button></span>`
                : `<button type="button" class="button-secondary" data-edit-start="${escape(v.code)}" aria-label="Modifier ${escape(v.label)}">${icon('edit')}</button><button type="button" class="button-secondary" data-delete="${escape(v.code)}" aria-label="Supprimer ${escape(v.label)}"${blocked(active, v) ? ` disabled title="Utilisé : suppression impossible"` : ''}>${icon('trash')}</button>`}</td></tr>`).join('')
            : `<tr><td colspan="${extraHead[active] ? 5 : 4}" class="muted">Aucune valeur pour l’instant.</td></tr>`}
        </tbody></table></div>
        <p class="form-banner is-error" role="alert" data-list-error hidden></p>
        <form class="settings-form" id="settings-ref-add" novalidate>
          <h3>Ajouter : ${kindLabel.toLocaleLowerCase('fr')}</h3>
          <div class="settings-form-grid">
            <div class="field"><label for="ref-add-label">Libellé</label><input id="ref-add-label" name="label" required maxlength="80" autocomplete="off"></div>
            <div class="field"><label for="ref-add-code">Code (2 à 10 lettres ou chiffres)</label><input id="ref-add-code" name="code" required maxlength="10" autocomplete="off" pattern="[A-Za-z0-9]{2,10}"></div>
            ${extraFields(active, {}, 'ref-add')}
          </div>
          <p class="form-banner is-error" role="alert" hidden></p>
          <button type="submit" class="button-secondary">${icon('plus')}<span class="button-label">Ajouter</span></button>
        </form>
      </div>`;
    fillIcons(root);
  }
  const fieldsOf = form => Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, String(value)]));
  const tabs = () => [...root.querySelectorAll('[role=tab]')];
  root.addEventListener('click', async event => {
    const tab = event.target.closest('[role=tab]');
    if (tab) { active = tab.dataset.kind; editing = deleting = null; render(); root.querySelector(`#ref-tab-${active}`).focus(); return; }
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.editStart) { editing = button.dataset.editStart; deleting = null; render(); root.querySelector('#ref-edit-label')?.focus(); }
    else if (button.dataset.delete) { deleting = button.dataset.delete; editing = null; render(); root.querySelector('[data-delete-confirm]')?.focus(); }
    else if (Object.hasOwn(button.dataset, 'cancel')) { editing = deleting = null; render(); }
    else if (button.dataset.deleteConfirm) {
      const result = await post('/api/adp/settings/referentiel', { action: 'delete', kind: active, code: button.dataset.deleteConfirm });
      if (!result.ok) { deleting = null; render(); banner(root.querySelector('[data-list-error]'), result.error); return; }
      deleting = null; toast(`« ${result.json.label} » supprimé. L’action est tracée dans le journal.`, { tone: 'success' }); await load(); refreshJournal();
    }
  });
  root.addEventListener('keydown', event => {
    const list = tabs(), index = list.indexOf(event.target);
    if (index < 0) return;
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: list.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    list[(next + list.length) % list.length].click();
  });
  root.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target, error = form.querySelector('.form-banner');
    const isEdit = Boolean(form.dataset.edit);
    const payload = { action: isEdit ? 'update' : 'add', kind: active, ...fieldsOf(form), ...(isEdit ? { code: form.dataset.edit } : {}) };
    // Ajout d'un service : même route qu'avant (createService) ; les autres listes passent par la route des référentiels.
    const serviceAdd = !isEdit && active === 'service';
    const result = await post(serviceAdd ? '/api/adp/settings/service' : '/api/adp/settings/referentiel', payload);
    if (!result.ok) { banner(error, result.error); return; }
    if (serviceAdd) Object.assign(result.json, result.json.service);
    editing = null;
    toast(isEdit ? `Libellé enregistré${result.json.updatedPeople ? ` et recopié dans ${result.json.updatedPeople} fiche(s)` : ''}.` : `« ${result.json.label} » ajouté (${result.json.code}).`, { tone: 'success' });
    await load();
    refreshJournal();
    if (!isEdit) root.querySelector('#ref-add-label')?.focus();
  });
  load();
}

// ---- 4. Rôles, droits et habilitations (feuilles de style de Marie limitées au widget) ----
async function setupRoles(host, data) {
  const target = host.querySelector('#settings-roles-host');
  for (const href of ['administration.css', 'administration-charte.css']) {
    if (document.querySelector(`link[data-admin-style="${href}"]`)) continue;
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
    link.dataset.adminStyle = href;
    document.head.append(link);
  }
  try {
    const { mountRolesWidget } = await import('./administration-roles.js');
    mountRolesWidget(target, { role: data.role, demo: data.demo === true });
  } catch { target.innerHTML = '<p class="form-banner is-error" role="alert">La matrice des rôles n’a pas pu être chargée.</p>'; }
}

// ---- 5. RGPD ----
function setupGdpr(host, people) {
  const form = host.querySelector('#settings-gdpr-form'), error = form.querySelector('.form-banner.is-error');
  const $ = selector => form.querySelector(selector);
  const step = $('#set-gdpr-step'), submit = $('#set-gdpr-submit');
  let notice = null, pending = 0;
  const values = () => ({ empId: $('#set-gdpr-person').value, reason: $('#set-gdpr-reason').value, method: form.querySelector('[name="set-gdpr-method"]:checked').value });
  const closeStep = () => { step.hidden = true; step.innerHTML = ''; submit.hidden = false; };
  // Prépare l'e-mail : destinataire (personnel, sinon professionnel) et modèle modifiable.
  async function refreshNotice() {
    closeStep();
    const { empId, reason, method } = values();
    const notify = $('#set-gdpr-notify'), help = $('#set-gdpr-notify-help'), mail = $('#set-gdpr-mail');
    const duplicate = reason === 'doublon';
    notify.disabled = duplicate || !empId || !reason;
    if (duplicate) { notify.checked = false; help.textContent = 'Pas d’e-mail pour un doublon : la fiche a été créée par erreur.'; mail.hidden = true; notice = null; return; }
    if (!empId || !reason) { help.textContent = 'Choisissez un profil et un motif pour préparer l’e-mail.'; mail.hidden = true; notice = null; return; }
    const ticket = ++pending;
    const res = await fetch(`/api/adp/settings/erase-notice?${new URLSearchParams({ empId, reason, method })}`).catch(() => null);
    if (ticket !== pending) return;
    notice = res?.ok ? await res.json() : null;
    if (!notice?.to) {
      notify.checked = false; notify.disabled = true; mail.hidden = true;
      help.textContent = notice ? 'Aucune adresse e-mail sur ce profil : le collaborateur ne pourra pas être informé.' : 'Modèle d’e-mail indisponible.';
      return;
    }
    if (!notify.dataset.touched) notify.checked = true;
    help.textContent = notice.simulated ? 'Envoi simulé (démonstration ou envoi d’e-mails non configuré) : aucun e-mail réel ne partira.' : 'L’e-mail part avant l’effacement ; s’il échoue, rien n’est effacé.';
    $('#set-gdpr-recipient').textContent = `Destinataire : ${notice.to} (e-mail ${notice.source})${notice.simulated ? ' · envoi simulé' : ''}.`;
    $('#set-gdpr-subject').value = notice.subject;
    $('#set-gdpr-message').value = notice.message;
    mail.hidden = !notify.checked;
  }
  ['#set-gdpr-person', '#set-gdpr-reason'].forEach(sel => $(sel).addEventListener('change', refreshNotice));
  form.querySelectorAll('[name="set-gdpr-method"]').forEach(input => input.addEventListener('change', refreshNotice));
  $('#set-gdpr-notify').addEventListener('change', event => { event.target.dataset.touched = '1'; $('#set-gdpr-mail').hidden = !event.target.checked || !notice?.to; closeStep(); });

  const erase = async ({ notify }) => {
    const { empId, reason, method } = values();
    const body = { empId, reason, method, confirmName: $('#set-gdpr-confirm').value, notify, ...(notify ? { subject: $('#set-gdpr-subject').value, message: $('#set-gdpr-message').value } : {}) };
    step.querySelectorAll('button').forEach(b => { b.disabled = true; });
    const result = await post('/api/adp/settings/erase', body);
    if (result.ok) {
      closeStep(); banner(error, '');
      const email = result.json.email || {};
      const mailText = email.status === 'sent' ? ' Le collaborateur a été informé par e-mail.' : email.status === 'simulated' ? ' E-mail d’information simulé (aucun envoi réel).' : '';
      toast(`${method === 'delete' ? 'Profil supprimé.' : 'Profil anonymisé.'}${mailText} L’action est tracée dans le journal.`, { tone: 'success' });
      // Pas de rechargement : le profil quitte la liste, le formulaire est remis à zéro et le journal se met à jour.
      const select = $('#set-gdpr-person');
      select.querySelector(`option[value="${CSS.escape(empId)}"]`)?.remove();
      const index = people.findIndex(p => String(p.id) === empId);
      if (index >= 0) people.splice(index, 1);
      form.reset(); select.value = ''; select.dispatchEvent(new Event('change', { bubbles: true }));
      refreshJournal();
      return;
    }
    if (result.json.emailFailed) {
      // Échec de l'e-mail : rien n'a été effacé ; la RH choisit de réessayer ou d'effacer sans informer.
      step.innerHTML = `<p class="form-banner is-error" role="alert">${escape(result.error)}</p>
        <div class="settings-actions"><button type="button" class="button-secondary" data-retry>${icon('refresh')}<span class="button-label">Réessayer l’envoi</span></button><button type="button" class="button-danger" data-skip>Effacer sans informer</button><button type="button" class="button-secondary" data-abort>Annuler</button></div>`;
      fillIcons(step);
      step.querySelector('[data-retry]').onclick = () => erase({ notify: true });
      step.querySelector('[data-skip]').onclick = () => erase({ notify: false });
      step.querySelector('[data-abort]').onclick = closeStep;
      step.querySelector('[data-retry]').focus();
      return;
    }
    closeStep(); banner(error, result.error);
  };

  // Confirmation dans la page (plus de fenêtre du navigateur) : récapitulatif puis bouton explicite.
  form.addEventListener('submit', event => {
    event.preventDefault();
    const { empId, reason, method } = values();
    if (!empId || !reason) { banner(error, 'Choisissez un profil et un motif.'); return; }
    if (!$('#set-gdpr-confirm').value.trim()) { banner(error, 'Recopiez le prénom et le nom pour confirmer.'); $('#set-gdpr-confirm').focus(); return; }
    banner(error, '');
    const person = people.find(p => String(p.id) === empId);
    const notify = $('#set-gdpr-notify').checked && !$('#set-gdpr-notify').disabled && Boolean(notice?.to);
    const action = method === 'delete' ? 'Supprimer définitivement' : 'Anonymiser';
    step.innerHTML = `<div class="settings-confirm-box" role="group" aria-labelledby="set-gdpr-step-title">
        <h3 id="set-gdpr-step-title">${action} le profil de ${escape(person?.prenom)} ${escape(person?.nom)} ?</h3>
        <ul><li>Motif : ${escape(REASONS.find(([value]) => value === reason)[1])}.</li>
          <li>${notify ? `Un e-mail d’information ${notice.simulated ? '(simulé) ' : ''}part d’abord vers ${escape(notice.to)} ; s’il échoue, rien n’est effacé.` : 'Le collaborateur ne sera pas informé par e-mail.'}</li>
          <li>Cette action ne peut pas être annulée. Elle est tracée dans le journal (sans adresse ni message).</li></ul>
        <div class="settings-actions"><button type="button" class="button-danger" data-go>${icon('alertCircle')}<span class="button-label">Confirmer : ${action.toLocaleLowerCase('fr')}</span></button><button type="button" class="button-secondary" data-abort>Annuler</button></div>
      </div>`;
    fillIcons(step);
    step.hidden = false; submit.hidden = true;
    step.querySelector('[data-go]').onclick = () => erase({ notify });
    step.querySelector('[data-abort]').onclick = () => { closeStep(); submit.focus(); };
    step.querySelector('[data-go]').focus();
  });
}

// ---- 6. Journal des modifications ----
async function loadJournal(filter = null) {
  journalLoaded = true;
  try {
    const { renderAuditJournal } = await import('./audit-view.js');
    await renderAuditJournal(journalHost, { embedded: true, filter });
  } catch { journalHost.innerHTML = '<p class="form-banner is-error" role="alert">Le journal n’a pas pu être chargé.</p>'; }
}
function setupJournal(host) {
  journalHost = host.querySelector('#settings-journal-host');
  host.addEventListener('click', async event => {
    const link = event.target.closest('[data-journal-module]');
    if (!link) return;
    event.preventDefault();
    history.replaceState(null, '', `${location.pathname}${location.search}#set-journal`);
    // Déplie le journal (sans le charger deux fois) puis applique le filtre du module.
    loadedSections.add('set-journal');
    openSection(host.querySelector('#set-journal'), { scroll: true });
    await loadJournal({ module: link.dataset.journalModule });
  });
}

// ---- Nouveautés à tester ----
// Widget d'une nouveauté : visible (avec son entrée de sommaire) seulement si elle est activée pour ce compte.
function setPreviewWidget(host, enabled) {
  const card = host.querySelector('#set-analyses'), link = host.querySelector('.settings-nav a[href="#set-analyses"]');
  if (card) card.hidden = !enabled;
  if (link) link.hidden = !enabled;
}
const STATUS = { beta: 'Bêta', bientot: 'Bientôt' };
async function setupPreview(host, data) {
  const box = host.querySelector('[data-preview-cards]');
  const load = async () => {
    const res = await fetch('/api/adp/preview').catch(() => null);
    if (!res?.ok) { box.innerHTML = `<p class="form-banner is-error" role="alert">Nouveautés indisponibles${res ? '' : ' : serveur injoignable'}.</p>`; return null; }
    return res.json();
  };
  const render = ({ features }) => {
    const count = features.filter(f => f.status === 'beta').length;
    host.querySelector('#set-nouveautes-title .settings-card-toggle > span').innerHTML = `Nouveautés à tester <span class="preview-count">${features.length} nouveauté${features.length > 1 ? 's' : ''}${count ? ` · ${count} à tester` : ''}</span>`;
    box.innerHTML = features.map(f => `<article class="preview-card" data-feature="${escape(f.id)}">
        <header><h3>${escape(f.name)}</h3><span class="preview-badge${f.status === 'beta' ? '' : ' is-soon'}">${STATUS[f.status] || f.status}</span>${f.seen ? '' : '<span class="preview-new">Nouveau</span>'}</header>
        <p>${escape(f.description)}</p>
        ${f.endDate ? `<p class="muted small">Test jusqu’au ${escape(f.endDate.split('-').reverse().join('/'))} · ${escape(f.owner)}</p>` : `<p class="muted small">${escape(f.owner)}</p>`}
        <div class="preview-actions">
          ${f.status === 'beta' ? `<button type="button" class="${f.enabled ? 'button-secondary' : 'button-primary'}" data-preview-action="${f.enabled ? 'disable' : 'enable'}">${f.enabled ? 'Désactiver' : 'Activer'}</button>${f.enabled ? `<span class="preview-on">${icon('check')}Activée</span>` : ''}`
            : f.notify ? `<span class="preview-on">${icon('bell')}Vous serez prévenu</span>` : `<button type="button" class="button-secondary" data-preview-action="notify">${icon('bell')}<span class="button-label">Me prévenir</span></button>`}
          <button type="button" class="preview-feedback-open" data-feedback-open aria-expanded="false">Donner mon avis</button>
        </div>
        <form class="preview-feedback" data-feedback hidden novalidate>
          <fieldset><legend>Votre note</legend><div class="preview-stars">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="note-${escape(f.id)}" value="${n}"><span aria-hidden="true">★</span><span class="visually-hidden">${n} sur 5</span></label>`).join('')}</div></fieldset>
          <label>Commentaire (facultatif)<textarea name="comment" rows="3" maxlength="1000" placeholder="Ce qui vous a plu, ce qui manque…"></textarea></label>
          <p class="form-banner is-error" role="alert" hidden></p>
          <div class="settings-actions"><button type="submit" class="button-primary">Envoyer mon avis</button><button type="button" class="button-secondary" data-feedback-cancel>Annuler</button></div>
        </form>
      </article>`).join('');
    fillIcons(box);
    setPreviewWidget(host, features.some(f => f.id === 'analyses' && f.enabled));
  };
  const state = await load();
  if (!state) return;
  render(state);
  // Lien partagé ou ancre vers les analyses : le widget n'apparaît qu'une fois la nouveauté confirmée.
  if (location.hash === '#set-analyses' && !host.querySelector('#set-analyses').hidden) openSection(host.querySelector('#set-analyses'), { scroll: true });
  // Bandeau affiché et ouvert : les nouveautés sont vues (le badge « Nouveau » du menu disparaît).
  if (state.unseen && host.querySelector('#set-nouveautes').dataset.open === 'true') {
    post('/api/adp/preview', { action: 'seen' });
    document.querySelectorAll('.nav-new-badge').forEach(badge => badge.remove());
  }
  box.addEventListener('click', async event => {
    const card = event.target.closest('[data-feature]');
    if (!card) return;
    const id = card.dataset.feature, form = card.querySelector('[data-feedback]');
    const action = event.target.closest('[data-preview-action]')?.dataset.previewAction;
    if (action) {
      const result = await post('/api/adp/preview', { action, id });
      if (!result.ok) { toast(result.error, { tone: 'error' }); return; }
      const next = await load(); if (next) render(next);
      if (action === 'enable' && id === 'analyses') {
        toast('Analyses Synapse activée pour votre compte.', { tone: 'success' });
        openSection(host.querySelector('#set-analyses'), { scroll: true });
      } else if (action === 'enable') toast(id === 'accueil-tuiles' ? 'Accueil en tuiles activé : ouvrez l’Accueil pour l’essayer.' : 'Nouveauté activée.', { tone: 'success' });
      else toast(action === 'disable' ? 'Nouveauté désactivée.' : 'Vous serez prévenu dès que la nouveauté sera disponible.', { tone: 'success' });
      // Accueil en tuiles : le choix fait ici remplace celui fait depuis l'Accueil (« Revenir à l'accueil actuel »).
      if (id === 'accueil-tuiles') { try { localStorage.removeItem(`synapse-home-tiles:${data.demo ? 'demo' : 'accounts'}:${data.connectedUserId}`); } catch {} }
      refreshJournal();
      return;
    }
    if (event.target.closest('[data-feedback-open]')) {
      form.hidden = !form.hidden;
      event.target.closest('[data-feedback-open]').setAttribute('aria-expanded', String(!form.hidden));
      if (!form.hidden) form.querySelector('input[type=radio]')?.focus();
      return;
    }
    if (event.target.closest('[data-feedback-cancel]')) { form.hidden = true; form.reset(); card.querySelector('[data-feedback-open]').setAttribute('aria-expanded', 'false'); }
  });
  box.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target, card = form.closest('[data-feature]'), error = form.querySelector('.form-banner');
    const note = form.querySelector('input[type=radio]:checked')?.value;
    if (!note) { banner(error, 'Choisissez une note de 1 à 5.'); return; }
    const result = await post('/api/adp/preview/feedback', { id: card.dataset.feature, note: Number(note), comment: form.elements.comment.value });
    if (!result.ok) { banner(error, result.error); return; }
    banner(error, ''); form.reset(); form.hidden = true; card.querySelector('[data-feedback-open]').setAttribute('aria-expanded', 'false');
    toast('Merci : votre avis est enregistré.', { tone: 'success' });
    refreshJournal();
  });
}
