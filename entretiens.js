// entretiens.js — Espace collaborateur du module Entretiens & performance (maquette AO) :
// un seul bloc pour l'entretien en cours (statut, frise, prochaine action) + l'entretien à venir à préparer,
// objectifs de l'année (poids, indicateur, atteinte pondérée, alerte de suivi, mise à jour et historique),
// compétences datées avec évolution, historique de tous les entretiens avec PDF.
import { renderNavigation } from './navigation.js';
import { STATUT_LABEL } from './entretiens-labels.js';
import { pageOf, pagerHtml, bindPager } from './ep-pager.js';
import { meTabsHtml, pendingActions } from './ep-me-tab.js';

const ctxRes = await fetch('/api/core/context?scope=session');
if (ctxRes.status === 401) window.location.replace('index.html');
if (!ctxRes.ok) throw new Error('Session indisponible');
const context = await ctxRes.json();
renderNavigation(context.role === 'COLLABORATEUR' ? 'performance-collab' : 'performance', context.role, context);
// Manager et RH admin : cette page devient l'onglet « Moi » du module, à côté des onglets d'équipe ou d'entreprise (maquette AR).
const AS_MANAGER = ['MANAGER', 'RH_ADMIN'].includes(context.role);

const root = document.querySelector('#perf-dashboard');
const errorBox = document.querySelector('#list-error');
const showError = msg => { errorBox.textContent = msg; errorBox.hidden = false; };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtLong = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
const link = id => `entretien.html?id=${encodeURIComponent(id)}`;
const STALE_DAYS = 90;
const OBJ_STATUTS = ['Non démarré', 'En cours', 'Atteint', 'Non atteint'];
const OBJ_TONE = { 'Non démarré': 'grey', 'En cours': 'warn', 'Atteint': 'good', 'Non atteint': 'bad' };
const EVAL_RANK = { 'Insuffisant': 1, 'À améliorer': 2, 'Atteint': 3, 'Dépasse les attentes': 4, 'Exceptionnel': 5 };

let D = null;
const ui = { objFilter: '', objPage: 0, histPage: 0, openForm: null, openHist: new Set() };
let today = new Date().toISOString().slice(0, 10);
const daysSince = d => d ? Math.round((new Date(`${today}T12:00:00`) - new Date(String(d).slice(0, 10) + 'T12:00:00')) / 864e5) : null;
/** « · date dépassée de N jours » quand la date prévue est passée et que l'entretien n'a pas eu lieu. */
const lateHtml = d => { const n = daysSince(d); return d && n > 0 ? ` · <span class="cx-late">date dépassée de ${n} jour${n > 1 ? 's' : ''}</span>` : ''; };
const dots = n => `<span class="cx-dots" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i class="${n && i <= n ? (n <= 2 ? 'on low' : 'on') : ''}"></i>`).join('')}</span>`;
const tag = (text, tone = 'grey') => `<span class="cx-tag ${tone}">${esc(text)}</span>`;

// ---------------------------------------------------------------- 1. Entretien en cours + à venir
function frise(e) {
  const steps = [['Brouillon', 'À préparer'], ['En cours', 'En rédaction'], ['Soumis', e.approuve_par_collaborateur ? 'Approuvé · finalisation' : 'En attente de votre approbation'], ['Signé', 'Signé']];
  const cur = steps.findIndex(([s]) => s === e.statut);
  return `<ol class="cx-frise" aria-label="Étapes de l’entretien">${steps.map(([, label], i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}"><i></i><span>${esc(label)}</span></li>`).join('')}</ol>`;
}
function nextAction(e) {
  const c = e.commentaires || { faits: 0, total: 0 };
  const check = (ok, label) => `${ok ? '✓' : '○'} ${label}`;
  const checklist = [check(Boolean(e.bilan_collaborateur), 'Bilan rédigé'), check(Boolean(e.souhaits_evolution), 'Souhaits d’évolution exprimés'), `Commentaires facultatifs : ${c.faits} / ${c.total} compétences`].join(' · ');
  if (e.statut === 'Soumis' && !e.approuve_par_collaborateur) {
    const n = daysSince(e.date_soumission);
    return { title: 'Prochaine action : relire votre entretien et l’approuver (« Vu et approuvé »)', checklist,
      warn: n !== null && n > 7 ? `Soumis il y a ${n} jours : votre manager attend votre approbation pour finaliser.` : '', button: 'Relire et approuver →', badge: ['À vous de jouer', 'info'] };
  }
  if (e.statut === 'Soumis') return { title: 'Vous avez approuvé votre entretien : votre manager doit maintenant le finaliser.', checklist: `Approuvé le ${fmt(e.date_approbation_collaborateur)} · vos sections sont verrouillées`, warn: '', button: 'Consulter', badge: ['En attente du manager', 'grey'] };
  return { title: 'Votre manager rédige l’entretien : vous pouvez déjà compléter votre bilan (section 1) et vos souhaits (section 4).', checklist, warn: '', button: 'Compléter mes sections →', badge: ['En rédaction', 'warn'] };
}
/** Explication affichée quand le collaborateur n'a ni entretien en cours ni entretien à venir. */
function situationText() {
  const S = D.situation;
  if (!S) return null;
  const e = S.femme ? 'e' : '', tuteur = S.manager ? ` avec votre tuteur${S.femme ? ' ou tutrice' : ''}, ${S.manager}` : ' avec votre tuteur';
  if (S.type === 'stage') return { title: 'Pas d’entretien pendant votre stage',
    text: `Vous êtes en stage : les entretiens annuels et professionnels concernent les salariés, vous n’êtes donc pas intégré${e} aux campagnes. Votre suivi se fait${tuteur}.`,
    objectifs: 'Pas d’objectifs annuels pendant un stage : vos missions sont définies avec votre tuteur.', competences: 'Pas d’évaluation des compétences pendant un stage.',
    historique: 'Aucun entretien : les stages ne sont pas concernés par les campagnes d’entretiens.' };
  if (S.type === 'sans_manager') return { title: 'Aucun évaluateur rattaché',
    text: 'Aucun manager n’est rattaché à votre fiche : personne ne peut conduire votre entretien. Rapprochez-vous des RH.' };
  if (S.type === 'arrivee') return { title: 'Vous serez intégré' + e + ' à la prochaine campagne',
    text: `Vous êtes arrivé${e} le ${fmtLong(S.date_embauche)}, après le lancement de la campagne « ${S.campagne} » (${fmtLong(S.campagne_debut)}) : vous serez intégré${e} à la prochaine campagne.`,
    historique: S.aucun_entretien ? 'Aucun entretien pour le moment : votre premier entretien aura lieu lors de la prochaine campagne.' : '' };
  return S.aucun_entretien ? { title: 'Aucun entretien en cours', text: 'Les campagnes en cours ne concernent pas votre population : votre prochain entretien apparaîtra ici dès qu’une campagne vous concernera.' } : null;
}
/** Encart « En un coup d'œil » (vue manager et RH) : objectifs, évaluation, historique. */
function glanceHtml() {
  const O = D.objectifs || { objectifs: [] }, list = O.objectifs || [], H = D.historique || [];
  const total = list.reduce((t, o) => t + Number(o.poids || 0), 0), reached = list.filter(isReached).reduce((t, o) => t + Number(o.poids || 0), 0);
  const stale = list.filter(isStale).length, signed = H.filter(h => h.statut === 'Signé'), last = signed.find(h => h.evaluation_globale);
  return `<div class="cx-upcoming"><span class="cx-kicker">En un coup d’œil</span>
    <span>${list.length ? `Objectifs ${esc(O.annee)} : <b>${total ? Math.round(100 * reached / total) : 0}\u202F% atteints</b> (pondéré)` : 'Aucun objectif pour cette année'}</span>
    ${stale ? `<span class="cx-warn">⚠ ${stale > 1 ? `${stale} objectifs` : '1 objectif'} sans mise à jour depuis plus de 3 mois</span>` : ''}
    ${last ? `<span>Dernière évaluation : <b>${esc(last.evaluation_globale)}</b> (${esc(last.campagne.replace(/^Entretien /, ''))})</span>` : ''}
    <span>${signed.length} entretien${signed.length > 1 ? 's' : ''} signé${signed.length > 1 ? 's' : ''} · <a class="text-button" href="#historique">Mon historique ↓</a></span></div>`;
}
function renderCurrent() {
  const e = D.current, u = D.upcoming;
  const upcomingHtml = u ? `<div class="cx-upcoming"><span class="cx-kicker">À venir</span><strong>${esc(u.campagne)}</strong>
      <span class="muted">Prévu le <b>${esc(fmtLong(u.date_prevue))}</b>${u.date_prevue && daysSince(u.date_prevue) < 0 ? ` (dans ${-daysSince(u.date_prevue)} jours)` : ''} avec ${esc(u.manager)}${lateHtml(u.date_prevue)}</span>
      <small class="muted">${u.prepare ? 'Vous avez commencé à préparer votre bilan : vous pouvez le compléter jusqu’à l’entretien.' : 'Préparez-le dès maintenant : votre bilan de l’année et vos souhaits d’évolution seront repris dans le formulaire.'}</small>
      <a class="secondary cx-btn" href="${link(u.id)}">${u.prepare ? 'Continuer ma préparation' : 'Préparer mon bilan'}</a></div>` : '';
  if (!e && u && AS_MANAGER) return `<section class="card cx-current"><div class="cx-current-main">
      <div class="cx-current-head"><div><span class="cx-kicker">Mon ${esc(u.campagne.replace(/^Entretien /, 'entretien '))}</span><h2>Avec ${esc(u.manager)}, votre manager</h2>
        <span class="muted">Prévu le <b>${esc(fmtLong(u.date_prevue))}</b>${u.date_prevue && daysSince(u.date_prevue) < 0 ? ` (dans ${-daysSince(u.date_prevue)} jours)` : ''}${lateHtml(u.date_prevue)}</span></div>${tag(u.prepare ? 'En préparation' : 'À préparer', 'warn')}</div>
      <div class="cx-next"><strong>Prochaine action : ${u.prepare ? 'compléter' : 'préparer'} votre bilan de l’année et vos souhaits d’évolution</strong><span class="muted">Ils seront repris dans le formulaire de votre manager.</span></div>
      <a class="primary cx-btn" href="${link(u.id)}">${u.prepare ? 'Continuer ma préparation →' : 'Préparer mon bilan →'}</a></div>${glanceHtml()}</section>`;
  if (!e) {
    const why = situationText();
    const lastSigned = (D.historique || []).find(h => h.statut === 'Signé');
    const text = why ? why.text : lastSigned ? `Votre dernier entretien (${lastSigned.campagne || `${lastSigned.type} ${lastSigned.annee}`}) est signé. Le prochain apparaîtra ici dès qu’une campagne vous concernera.`
      : (D.historique || []).length ? 'Vos entretiens passés sont dans « Mon historique » plus bas.' : 'Votre prochain entretien apparaîtra ici dès qu’une campagne vous concernera.';
    return `<section class="card cx-current"><div class="cx-current-main"><span class="cx-kicker">Mon entretien en cours</span><h2>${esc(why ? why.title : 'Aucun entretien en cours')}</h2><p class="muted">${esc(text)}</p></div>${upcomingHtml || (AS_MANAGER && !why ? glanceHtml() : '')}</section>`;
  }
  const a = nextAction(e);
  return `<section class="card cx-current"><div class="cx-current-main">
      <div class="cx-current-head"><div><span class="cx-kicker">Mon entretien en cours</span><h2>${esc(e.campagne || `Entretien ${e.type.toLowerCase()} ${e.annee}`)}</h2>
        <span class="muted">Conduit par ${esc(e.manager)}${e.date_entretien ? ` · tenu le ${esc(fmtLong(e.date_entretien))}` : e.date_prevue ? ` · prévu le ${esc(fmtLong(e.date_prevue))}${['Brouillon', 'En cours'].includes(e.statut) ? lateHtml(e.date_prevue) : ''}` : ''}${e.date_soumission ? ` · soumis le ${esc(fmtLong(e.date_soumission))}` : ''}</span></div>${tag(a.badge[0], a.badge[1])}</div>
      ${frise(e)}
      <div class="cx-next"><strong>${esc(a.title)}</strong><span class="muted">${esc(a.checklist)}</span>${a.warn ? `<span class="cx-warn">${esc(a.warn)}</span>` : ''}</div>
      <a class="primary cx-btn" href="${link(e.id)}">${esc(a.button)}</a></div>${upcomingHtml}</section>`;
}

// ---------------------------------------------------------------- 2. Objectifs de l'année
const isStale = o => ['Non démarré', 'En cours'].includes(o.statut_suivi) && (daysSince(o.date_derniere_maj) ?? 999) > STALE_DAYS;
const isReached = o => o.statut_suivi === 'Atteint' && !o.a_valider;
function renderObjectives() {
  const O = D.objectifs || { objectifs: [] }, list = O.objectifs || [], year = O.annee;
  if (!list.length) return `<section class="card cx-card" id="objectifs"><h2>Mes objectifs ${esc(year || '')}</h2><p class="muted">${esc(situationText()?.objectifs || `Aucun objectif pour ${year || 'cette année'} : les objectifs de l’année sont fixés lors de l’entretien annuel signé de l’année précédente.`)}</p></section>`;
  const total = list.reduce((t, o) => t + Number(o.poids || 0), 0), reached = list.filter(isReached).reduce((t, o) => t + Number(o.poids || 0), 0);
  const rate = total ? Math.round(100 * reached / total) : 0, count = s => list.filter(o => o.statut_suivi === s).length, stale = list.filter(isStale);
  const box = (key, value, label, tone, hint) => { const clickable = key && count(key); return `<button type="button" class="cx-box ${tone}${ui.objFilter === key && key ? ' active' : ''}" ${clickable ? `data-obj-filter="${esc(key)}"` : 'disabled'}><strong>${esc(value)}</strong><span>${esc(label)}</span>${hint ? `<small>${esc(hint)}</small>` : ''}</button>`; };
  const boxes = `<div class="cx-boxes"><div class="cx-box rate"><strong>${rate}\u202F%</strong><span>Atteinte pondérée (poids des objectifs atteints et validés)</span><small>Même calcul que votre manager</small></div>
    ${OBJ_STATUTS.map(s => box(s, count(s), s === 'Atteint' ? 'Atteints' : s === 'Non atteint' ? 'Non atteints' : s === 'Non démarré' ? 'Non démarrés' : s, OBJ_TONE[s], count(s) ? (ui.objFilter === s ? 'Tout afficher ▴' : 'Afficher →') : '')).join('')}</div>`;
  const shown = list.filter(o => !ui.objFilter || o.statut_suivi === ui.objFilter), slice = pageOf(shown, ui.objPage); ui.objPage = slice.page;
  const row = o => {
    const d = daysSince(o.date_derniere_maj), st = isStale(o), hist = o.historique || [];
    const form = ui.openForm === o.id ? `<div class="cx-objform"><select data-obj-statut aria-label="Nouveau statut">${OBJ_STATUTS.map(s => `<option ${s === o.statut_suivi ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <input data-obj-comment maxlength="1000" placeholder="Où en êtes-vous ? (commentaire de suivi)" value="${esc(o.commentaire_suivi || '')}" aria-label="Commentaire de suivi"><button type="button" class="primary" data-obj-save="${esc(o.id)}">Enregistrer</button>
        <small>Si vous passez l’objectif à « Atteint », votre manager devra le valider.</small></div>` : '';
    const histHtml = ui.openHist.has(o.id) ? `<ol class="cx-objhist">${hist.slice().reverse().map(h => `<li><b>${esc(fmt(h.date_maj))}</b> · ${h.auteur_role === 'COLLABORATEUR' ? 'vous' : h.auteur_role === 'RH_ADMIN' ? 'RH' : 'manager'} · ${esc(h.ancien_statut ? `${h.ancien_statut} → ${h.nouveau_statut}` : h.nouveau_statut)}${h.commentaire ? ` · « ${esc(h.commentaire)} »` : ''}</li>`).join('') || '<li class="muted">Aucune mise à jour.</li>'}</ol>` : '';
    return `<div class="cx-obj"><div class="cx-obj-row"><strong class="cx-obj-w">${esc(o.poids)}\u202F%</strong>
      <div class="cx-obj-main"><strong>${esc(o.libelle)}</strong><span class="muted">Indicateur : ${esc(o.indicateur || '—')} · échéance ${esc(fmt(o.echeance))}</span>${o.commentaire_suivi ? `<span>« ${esc(o.commentaire_suivi)} »</span>` : ''}
        <small class="${st ? 'cx-stale' : 'muted'}">${st ? `⚠ Sans mise à jour depuis ${d === null ? 'le début de l’année' : `${d} jours`} · ` : ''}${o.date_derniere_maj ? `mise à jour le ${esc(fmt(o.date_derniere_maj))}` : 'jamais mis à jour'}</small></div>
      <div class="cx-obj-side">${tag(o.statut_suivi, OBJ_TONE[o.statut_suivi])}${o.a_valider ? tag('À valider par votre manager', 'info') : ''}
        <span class="cx-links"><button type="button" class="text-button" data-obj-hist="${esc(o.id)}">Historique (${hist.length}) ${ui.openHist.has(o.id) ? '▴' : ''}</button><button type="button" class="text-button" data-obj-edit="${esc(o.id)}">Mettre à jour ${ui.openForm === o.id ? '▴' : ''}</button></span></div></div>${form}${histHtml}</div>`;
  };
  return `<section class="card cx-card" id="objectifs"><h2>Mes objectifs ${esc(year)}</h2><p class="muted">${O.entretien_id ? `Fixés lors de l’entretien annuel ${esc(year - 1)}` : 'Fixés par votre manager'} · mettez-les à jour au fil de l’année, votre manager les voit en direct</p>
    ${boxes}${stale.length ? `<p class="cx-alert">${stale.length > 1 ? `<b>${stale.length} objectifs n’ont pas été mis à jour depuis plus de 3 mois.</b>` : '<b>1 objectif n’a pas été mis à jour depuis plus de 3 mois.</b>'}${D.upcoming?.date_prevue ? ` Un point rapide aide votre manager à préparer l’entretien du ${esc(fmtLong(D.upcoming.date_prevue))}.` : ' Un point rapide aide votre manager à suivre votre année.'}</p>` : ''}
    ${ui.objFilter ? `<p class="cx-filter">Filtre : ${esc(ui.objFilter)} (${shown.length}) · <button type="button" class="text-button" data-obj-filter="">Tout afficher</button></p>` : ''}
    <div class="cx-objs">${slice.items.map(row).join('')}</div>${pagerHtml('obj', slice, 'objectifs')}</section>`;
}

// ---------------------------------------------------------------- 3. Compétences + 4. Historique
function renderCompetences() {
  const C = D.competences || [], src = D.competences_source || {};
  if (!C.length) return `<section class="card cx-card"><h2>Mes compétences</h2><p class="muted">${esc(situationText()?.competences || 'Vos compétences seront notées lors de votre premier entretien annuel signé.')}</p></section>`;
  const evo = c => c.note_precedente == null || c.note == null ? '<span class="muted">—</span>' : c.note > c.note_precedente ? `<b class="cx-up">▲ +${c.note - c.note_precedente}</b>` : c.note < c.note_precedente ? `<b class="cx-down">▼ ${c.note - c.note_precedente}</b>` : '<span class="muted">= stable</span>';
  const formation = D.upcoming ? `<a class="text-button cx-formation" href="${link(D.upcoming.id)}#section-4">Demander une formation</a>` : '';
  return `<section class="card cx-card"><h2>Mes compétences</h2><p class="muted">Notes de mon dernier entretien annuel signé (${esc(src.annee)})${src.precedente ? ` · évolution par rapport à ${esc(src.precedente)}` : ''}</p>
    <div class="table-scroll"><table class="cx-table"><thead><tr><th>Compétence</th><th>Annuel ${esc(src.annee)}</th>${src.precedente ? `<th>Évolution vs ${esc(src.precedente)}</th>` : ''}${src.point ? `<th>Point ${esc(src.point)}</th>` : ''}<th></th></tr></thead><tbody>
    ${C.map(c => `<tr><td><strong>${esc(c.competence)}</strong></td><td>${dots(c.note)} <b class="${c.note && c.note <= 2 ? 'cx-down' : ''}">${c.note ? `${c.note}/5` : '—'}</b></td>${src.precedente ? `<td>${evo(c)}</td>` : ''}${src.point ? `<td class="muted">${c.note_point ? `${c.note_point}/5` : '—'}</td>` : ''}<td>${c.note && c.note <= 2 ? `${tag('À travailler', 'bad')} ${formation}` : ''}</td></tr>`).join('')}
    </tbody></table></div>${src.point ? `<p class="cx-foot">Le point de ${esc(src.point.replace(/ \d+$/, ''))} est indicatif : les notes de référence sont celles de l’entretien annuel signé.</p>` : ''}</section>`;
}
function renderHistory() {
  const H = D.historique || [];
  if (!H.length) return `<section class="card cx-card" id="historique"><h2>Mon historique</h2><p class="muted">${esc(situationText()?.historique || 'Aucun entretien pour le moment.')}</p></section>`;
  const annual = H.filter(h => h.type === 'Annuel' && h.statut === 'Signé').slice().reverse();
  const trendOf = h => { const i = annual.indexOf(h); if (i <= 0) return ''; const a = EVAL_RANK[annual[i - 1].evaluation_globale], b = EVAL_RANK[h.evaluation_globale]; return !a || !b || a === b ? '' : b > a ? ' <b class="cx-up">▲</b>' : ' <b class="cx-down">▼</b>'; };
  const statusOf = h => h.statut === 'Signé' ? tag('Signé', 'good') : h.statut === 'Soumis' ? (h.approuve ? tag('Approuvé · en attente du manager', 'grey') : tag('En attente de votre approbation', 'info')) : h.campagne_close && !h.rouvert ? tag('Non réalisé', 'grey') : tag(STATUT_LABEL[h.statut] || h.statut, 'warn');
  const slice = pageOf(H, ui.histPage); ui.histPage = slice.page;
  return `<section class="card cx-card" id="historique"><h2>Mon historique</h2><p class="muted">Tous mes entretiens${annual.length > 1 ? ` · évolution de l’évaluation globale (annuels) : ${annual.map(h => esc(h.evaluation_globale || '—')).join(' → ')}` : ''}</p>
    <div class="table-scroll"><table class="cx-table"><thead><tr><th>Entretien</th><th>Statut</th><th>Évaluation globale</th><th>Signé le</th><th></th></tr></thead><tbody>
    ${slice.items.map(h => `<tr><td><strong>${esc(h.campagne || `${h.type} ${h.annee}`)}</strong></td><td>${statusOf(h)}</td><td>${esc(h.evaluation_globale || '—')}${trendOf(h)}</td><td>${h.date_signature ? esc(fmt(h.date_signature)) : '—'}</td>
      <td class="cx-nowrap"><a class="text-button" href="${link(h.id)}">Ouvrir</a>${h.statut === 'Signé' ? `<br><a class="text-button" href="/api/ep/pdf?id=${encodeURIComponent(h.id)}">PDF</a>` : ''}</td></tr>`).join('')}
    </tbody></table></div>${pagerHtml('hist', slice, 'entretiens')}</section>`;
}

// ---------------------------------------------------------------- rendu + interactions
function render() {
  const p = D.profil || {};
  root.className = AS_MANAGER ? 'cx-dash cx-manager' : 'cx-dash';
  const hello = AS_MANAGER
    ? `<div class="page-heading interview-heading"><div><h1>Mon entretien et mes objectifs</h1><p>Votre propre parcours : l’entretien que conduit votre manager${p.manager ? `, ${esc(p.manager)}` : ''}.</p></div><span class="team-scope">${esc([p.prenom, p.poste].filter(Boolean).join(' · '))}</span></div>${meTabsHtml(context.role, pendingActions(D, today))}`
    : `<div class="cx-hello"><div><h1>Bonjour ${esc(p.prenom || 'à vous')}</h1><p class="muted">${esc([p.poste, p.service, p.manager && `manager : ${p.manager}`].filter(Boolean).join(' · '))}</p></div><span class="muted small">Mon espace Entretiens et performance</span></div>`;
  root.innerHTML = `${hello}
    ${renderCurrent()}${renderObjectives()}<div class="cx-two">${renderCompetences()}${renderHistory()}</div>`;
  root.querySelectorAll('[data-obj-filter]').forEach(b => b.onclick = () => { ui.objFilter = ui.objFilter === b.dataset.objFilter ? '' : b.dataset.objFilter; ui.objPage = 0; render(); });
  root.querySelectorAll('[data-obj-hist]').forEach(b => b.onclick = () => { const id = b.dataset.objHist; ui.openHist.has(id) ? ui.openHist.delete(id) : ui.openHist.add(id); render(); });
  root.querySelectorAll('[data-obj-edit]').forEach(b => b.onclick = () => { ui.openForm = ui.openForm === b.dataset.objEdit ? null : b.dataset.objEdit; render(); });
  root.querySelectorAll('[data-obj-save]').forEach(b => b.onclick = async () => {
    const form = b.closest('.cx-objform');
    b.disabled = true;
    try {
      const res = await fetch('/api/ep/objectif', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: b.dataset.objSave, statut_suivi: form.querySelector('[data-obj-statut]').value, commentaire_suivi: form.querySelector('[data-obj-comment]').value }) });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'Mise à jour impossible.');
      const o = D.objectifs.objectifs.find(x => x.id === data.id); Object.assign(o, data);
      ui.openForm = null; ui.openHist.add(data.id); errorBox.hidden = true; render();
    } catch (error) { showError(error.message); b.disabled = false; }
  });
  const objCard = root.querySelector('#objectifs');
  if (objCard) bindPager(objCard, 'obj', d => { ui.objPage += d; render(); });
  bindPager(root, 'hist', d => { ui.histPage += d; render(); });
}

try {
  const res = await fetch('/api/ep/collaborateur/dashboard');
  D = await res.json().catch(() => null);
  if (!res.ok) throw new Error(D?.error || 'Tableau de bord indisponible.');
  if (D.today) today = D.today;
  render();
  if (location.hash === '#objectifs') document.querySelector('#objectifs')?.scrollIntoView();
} catch (error) {
  showError(error.message);
}
