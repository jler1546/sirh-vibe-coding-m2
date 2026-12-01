// Annuaire · trois widgets masquables sous les résultats (maquettes One Page, lot 2) :
// Nouveaux arrivants (avec « Souhaiter la bienvenue »), Événements RH et Actualités RH.
// Même moteur que l'Accueil et Mon espace (board.js : Personnaliser, masquer, réordonner, tailles),
// préférences mémorisées par profil dans ce navigateur. Aucun objectif ni donnée privée ici.
import { icon, fillIcons } from './ui-icons.js';
import { escapeHtml as escape, tr, toast, setupModal } from './ui-kit.js';
import { mountBoard } from './board.js';

const WELCOME_MAX_CLIENT = 280; // même limite que le serveur (directory-portal.mjs)

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const parseDay = iso => new Date(`${String(iso).slice(0, 10)}T12:00:00`);
const shortDay = iso => { const d = parseDay(iso); return Number.isNaN(d.getTime()) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const longDay = iso => { const d = parseDay(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); };
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// « 09:30 » → « 9 h 30 », « 14:00 » → « 14 h » (micro-typographie française).
const hourLabel = value => { const [h, m] = String(value || '').split(':'); if (!h) return ''; return `${Number(h)}\u00a0h${m && m !== '00' ? `\u00a0${m}` : ''}`; };
const EVENT_TYPES = { VIE_EQUIPE: 'Vie d’équipe', FORMATION: 'Formation', RSE: 'Engagement', INFORMATION: 'Information', INTEGRATION: 'Intégration' };

async function post(path, body = {}) {
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || tr('Le service ne répond pas.', 'The service is not responding.'));
  return data;
}

/** Fichier .ics d'un événement, à importer dans n'importe quel agenda (aucun envoi, aucune donnée personnelle). */
function downloadIcs(event) {
  const day = String(event.date).replaceAll('-', '');
  const [h = '09', m = '00'] = String(event.heure || '09:00').split(':');
  const start = `${day}T${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
  const endHour = String(Math.min(23, Number(h) + 1)).padStart(2, '0');
  const esc = value => String(value || '').replace(/[\\;,]/g, char => `\\${char}`).replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Synapse 360//Annuaire//FR', 'BEGIN:VEVENT',
    `UID:${event.id}@synapse360.demo`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;TZID=Europe/Paris:${start}`, `DTEND;TZID=Europe/Paris:${day}T${endHour}${m.padStart(2, '0')}00`,
    `SUMMARY:${esc(event.titre)}`, `LOCATION:${esc(event.lieu)}`, `DESCRIPTION:${esc(event.description)}`,
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `${event.titre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_')}.ics` });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * host : élément qui accueille les widgets.
 * ctx : { data (contexte /api/core/context), scope (annuaire visible), teamIds (Set), openProfile(id), showNewcomers() }
 */
export async function mountDirectoryWidgets(host, ctx) {
  const { data, scope, teamIds } = ctx;
  const me = data.connectedUserId;
  const byId = new Map(scope.map(person => [person.id, person]));
  const loading = `<p class="field-help">${tr('Chargement…', 'Loading…')}</p>`;
  const card = (id, iconName, tone, title) => `<article class="card home-life-card directory-widget is-${tone}" id="${id}"><h3>${icon(iconName)}${title}</h3><div class="home-card-body">${loading}</div></article>`;
  const items = [
    { id: 'arrivants', title: tr('Nouveaux arrivants', 'Newcomers'), size: 'm', html: card('dw-arrivants', 'sparkle', 'clay', tr('Nouveaux arrivants', 'Newcomers')) },
    { id: 'evenements', title: tr('Événements RH', 'HR events'), size: 'm', html: card('dw-evenements', 'calendar', 'ocre', tr('Événements RH', 'HR events')) },
    { id: 'actualites', title: tr('Actualités RH', 'HR news'), size: 'l', html: card('dw-actualites', 'bell', 'slate', tr('Actualités RH', 'HR news')) },
  ];
  // tiles: false : pas de tuiles (Annuaire), seulement la fenêtre « Souhaiter la bienvenue » de la fiche.
  const tiles = ctx.tiles !== false;
  host.hidden = !tiles;
  const board = !tiles ? { relayout() {} } : mountBoard(host, {
    key: `synapse-board-annuaire-${data.demo ? 'demo' : 'accounts'}-${me}`,
    title: tr('Raccourcis de l’annuaire', 'Directory shortcuts'),
    help: tr('Masquez les blocs dont vous n’avez pas besoin, changez leur ordre ou leur taille. Vos choix restent sur cet appareil.', 'Hide the blocks you don’t need, change their order or size. Your choices stay on this device.'),
    items,
  });
  const body = id => host.querySelector(`#${id} .home-card-body`);
  let portal;
  try { portal = await post('/api/directory/portal'); }
  catch (error) {
    for (const id of ['dw-arrivants', 'dw-evenements', 'dw-actualites']) { const el = body(id); if (el) el.innerHTML = `<p class="field-help">${escape(error.message)}</p>`; }
    board.relayout();
    return;
  }
  const sent = new Set(portal.bienvenues?.envoyees || []);

  // ---- Nouveaux arrivants : l'équipe d'abord, puis le reste du périmètre visible ----
  function renderArrivals() {
    const order = new Map((portal.arrivees || []).map((id, index) => [id, index]));
    const newcomers = scope.filter(person => person.nouvel_arrivant)
      .sort((a, b) => (teamIds.has(b.id) - teamIds.has(a.id)) || ((order.get(a.id) ?? 999) - (order.get(b.id) ?? 999)));
    const el = body('dw-arrivants');
    if (!el) return;
    if (!newcomers.length) { el.innerHTML = `<p class="field-help">${tr('Aucune arrivée ces trois derniers mois.', 'No arrival in the last three months.')}</p>`; board.relayout(); return; }
    const rows = newcomers.slice(0, 3).map(person => {
      const self = person.id === me;
      const team = teamIds.has(person.id) ? `<span class="dw-tag">${tr('Mon équipe', 'My team')}</span>` : '';
      const action = self ? `<span class="dw-tag">${tr('Vous', 'You')}</span>`
        : sent.has(person.id) ? `<span class="status-pill is-success dw-sent">${icon('checkCircle')}${tr('Bienvenue envoyée', 'Welcome sent')}</span>`
        : `<button type="button" class="button-tertiary dw-welcome" data-welcome="${escape(person.id)}">${icon('heart')}<span>${tr('Souhaiter la bienvenue', 'Say welcome')}</span></button>`;
      return `<li class="dw-person"><span class="dw-person-head"><button type="button" class="link-button dw-name" data-open="${escape(person.id)}">${escape(person.prenom)} ${escape(person.nom)}</button>${team}</span><small>${escape(person.intitule_poste || '')}</small><span class="dw-action">${action}</span></li>`;
    });
    const total = newcomers.length;
    el.innerHTML = `<ul>${rows.join('')}</ul><p class="dw-foot"><button type="button" class="link-button" data-show-newcomers>${total > 1 ? tr(`Voir les ${total} nouveaux arrivants`, `See all ${total} newcomers`) : tr('Voir le nouvel arrivant', 'See the newcomer')}</button></p>`;
    fillIcons(el);
    board.relayout();
  }

  // Administrateur RH : lien vers Administration pour publier, modifier ou supprimer (les autres rôles ne le voient pas).
  const manageLink = label => data.role === 'RH_ADMIN' ? `<p class="dw-foot"><a class="link-button" href="core-rh.html?view=parametrage#set-portail">${label}</a></p>` : '';
  // ---- Événements RH : à venir d'abord, puis les plus récents (marqués « passé ») ----
  function renderEvents() {
    const el = body('dw-evenements');
    if (!el) return;
    const today = todayIso();
    const upcoming = (portal.evenements || []).filter(event => event.date >= today);
    const past = (portal.evenements || []).filter(event => event.date < today).reverse();
    const list = [...upcoming.slice(0, 3), ...past.slice(0, Math.max(0, 3 - upcoming.length))];
    if (!list.length) { el.innerHTML = `<p class="field-help">${tr('Aucun événement programmé.', 'No event scheduled.')}</p>${manageLink(tr('Publier un événement', 'Publish an event'))}`; board.relayout(); return; }
    el.innerHTML = `<ul class="dw-events">${list.map(event => {
      const done = event.date < today;
      return `<li class="dw-event${done ? ' is-past' : ''}"><span class="dw-date" aria-hidden="true">${escape(shortDay(event.date))}</span>
        <span class="dw-event-text"><strong>${escape(event.titre)}</strong><small>${escape([longDay(event.date), hourLabel(event.heure), event.lieu].filter(Boolean).join(' · '))}</small>
        <span class="dw-event-meta">${done ? `<span class="status-pill is-archived">${icon('clock')}${tr('Passé', 'Past')}</span>` : `<span class="status-pill is-info">${icon('calendar')}${escape(EVENT_TYPES[event.type] || tr('Événement', 'Event'))}</span>`}</span></span>
        ${done ? '' : `<button type="button" class="tile-tool dw-ics" data-ics="${escape(event.id)}" aria-label="${tr('Ajouter à mon agenda', 'Add to my calendar')} : ${escape(event.titre)}" title="${tr('Ajouter à mon agenda', 'Add to my calendar')}">${icon('download')}</button>`}</li>`;
    }).join('')}</ul>${manageLink(tr('Gérer les événements', 'Manage events'))}`;
    fillIcons(el);
    board.relayout();
  }

  // ---- Actualités RH : les trois plus récentes, détail repliable ----
  function renderNews() {
    const el = body('dw-actualites');
    if (!el) return;
    const news = (portal.actualites || []).slice(0, 3);
    if (!news.length) { el.innerHTML = `<p class="field-help">${tr('Aucune actualité pour le moment.', 'No news yet.')}</p>${manageLink(tr('Publier une actualité', 'Publish news'))}`; board.relayout(); return; }
    el.innerHTML = `<ul class="dw-news">${news.map(item => `<li><details class="dw-news-item"><summary><span class="dw-news-title"><strong>${escape(item.titre)}</strong><small>${escape(item.categorie)} · ${escape(shortDay(item.date))}</small></span>${icon('chevronDown')}</summary>
      <div class="dw-news-body">${item.resume ? `<p>${escape(item.resume)}</p>` : ''}<p class="field-help">${tr('Publié par', 'Published by')} ${escape(item.auteur || 'RH')} ${tr('le', 'on')} ${escape(longDay(item.date))}${item.reactions ? ` · ${item.reactions} ${item.reactions > 1 ? tr('réactions', 'reactions') : tr('réaction', 'reaction')}` : ''}</p></div></details></li>`).join('')}</ul>${manageLink(tr('Gérer les actualités', 'Manage news'))}`;
    fillIcons(el);
    el.querySelectorAll('details').forEach(details => details.addEventListener('toggle', () => board.relayout()));
    board.relayout();
  }

  renderArrivals(); renderEvents(); renderNews();

  // ---- Message de bienvenue : fenêtre de la charte, message enregistré et affiché dans Mon espace ----
  const dialog = document.createElement('dialog');
  dialog.className = 'modal dw-welcome-dialog';
  dialog.setAttribute('aria-labelledby', 'dw-welcome-title');
  dialog.innerHTML = `<form class="modal-box" method="dialog" novalidate>
      <header class="modal-header"><span class="modal-icon">${icon('heart')}</span><div><h2 id="dw-welcome-title">${tr('Souhaiter la bienvenue', 'Say welcome')}</h2><p class="modal-subtitle" id="dw-welcome-subtitle"></p></div>
        <button type="button" class="modal-close" data-close aria-label="${tr('Fermer', 'Close')}">${icon('close')}</button></header>
      <div class="modal-body"><div class="field"><label for="dw-welcome-text">${tr('Votre message', 'Your message')}</label>
        <textarea id="dw-welcome-text" rows="4" maxlength="${WELCOME_MAX_CLIENT}" aria-describedby="dw-welcome-help dw-welcome-count"></textarea>
        <p class="field-help" id="dw-welcome-help">${tr('Le message apparaît dans Mon espace de la personne. Aucun e-mail n’est envoyé.', 'The message appears in the person’s My space. No e-mail is sent.')}</p>
        <p class="field-help dw-count" id="dw-welcome-count" aria-live="polite"></p>
        <p class="field-error" role="alert" hidden></p></div></div>
      <footer class="modal-footer"><span class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>${tr('Annuler', 'Cancel')}</button><button type="submit" class="button-primary">${icon('send')}<span class="button-label">${tr('Envoyer', 'Send')}</span></button></span></footer>
    </form>`;
  document.body.append(dialog);
  setupModal(dialog);
  const textarea = dialog.querySelector('textarea');
  const count = dialog.querySelector('.dw-count');
  const error = dialog.querySelector('.field-error');
  const submit = dialog.querySelector('[type="submit"]');
  let target = null;
  const updateCount = () => { count.textContent = `${textarea.value.length} / ${WELCOME_MAX_CLIENT}`; submit.disabled = !textarea.value.trim(); };
  textarea.addEventListener('input', updateCount);
  function openWelcome(id, trigger) {
    const person = byId.get(id);
    if (!person) return;
    target = person;
    dialog.querySelector('#dw-welcome-subtitle').textContent = `${person.prenom} ${person.nom} · ${person.intitule_poste || ''}`;
    textarea.value = tr(`Bienvenue chez Synapse, ${person.prenom} ! Au plaisir de travailler avec toi.`, `Welcome to Synapse, ${person.prenom}! Looking forward to working with you.`);
    error.hidden = true; updateCount();
    dialog.openModal(trigger);
  }
  dialog.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!target || !textarea.value.trim()) return;
    submit.disabled = true; error.hidden = true;
    try {
      const result = await post('/api/directory/welcome', { toId: target.id, message: textarea.value });
      (result.envoyees || [target.id]).forEach(id => sent.add(id));
      dialog.closeModal();
      toast(tr(`Votre message de bienvenue a été envoyé à ${result.toName || `${target.prenom} ${target.nom}`}.`, `Your welcome message was sent to ${result.toName || target.prenom}.`));
      renderArrivals();
      document.dispatchEvent(new CustomEvent('synapse-welcome-sent', { detail: { id: target.id } }));
    } catch (failure) {
      error.textContent = failure.message; error.hidden = false; submit.disabled = false;
    }
  });

  host.addEventListener('click', event => {
    const open = event.target.closest('[data-open]');
    if (open) { ctx.openProfile(open.dataset.open); return; }
    const welcome = event.target.closest('[data-welcome]');
    if (welcome) { openWelcome(welcome.dataset.welcome, welcome); return; }
    if (event.target.closest('[data-show-newcomers]')) { ctx.showNewcomers(); return; }
    const ics = event.target.closest('[data-ics]');
    if (ics) { const item = (portal.evenements || []).find(entry => entry.id === ics.dataset.ics); if (item) { downloadIcs(item); toast(tr('Fichier d’agenda téléchargé : ouvrez-le pour ajouter l’événement.', 'Calendar file downloaded: open it to add the event.')); } }
  });
  return { board, openWelcome, isWelcomed: id => sent.has(id) };
}
