// nine-box-page.js — Rubrique « Matrice 9-box » commune RH / manager.
// RH (editable) : matrice + fiche avec saisie du potentiel, et mode Liste pour la saisie en masse.
// Manager (lecture seule) : même matrice et même fiche, sans saisie ni mode Liste.
import { NINE_BOX } from './entretiens-labels.js';
import { pageOf, pagerHtml, bindPager } from './ep-pager.js';
import { withKpiLink, kpiPanelHtml, pagedTable, bindKpis, kpiChips } from './ep-kpi.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
const fullName = p => `${p.prenom || ''} ${p.nom || ''}`.trim();
const initials = p => `${p.prenom?.[0] || ''}${p.nom?.[0] || ''}`.toUpperCase();
/** Évaluation globale → colonne de performance (échelle 02_echelle_evaluation.csv). */
const COL = { 'Insuffisant': 1, 'À améliorer': 1, 'Atteint': 2, 'Dépasse les attentes': 3, 'Exceptionnel': 3 };
const POT = { 1: 'Limité', 2: 'Moyen', 3: 'Élevé' };
/** Évaluation globale → note sur 5 (comparaison des notes globales d'un entretien à l'autre). */
const VAL = { 'Insuffisant': 1, 'À améliorer': 2, 'Atteint': 3, 'Dépasse les attentes': 4, 'Exceptionnel': 5 };
const trendOf = p => p.evaluations.length >= 2 ? Math.sign((VAL[p.evaluations[0].evaluation] || 0) - (VAL[p.evaluations[1].evaluation] || 0)) : null;
const TREND = { 1: ['▲ En progression', 'nbp-green'], 0: ['= Stable', ''], '-1': ['▼ En baisse', 'nbp-red'], null: ['Une seule évaluation', 'muted'] };
const HIST_PAGE = 15;
const TONE = ['nb-low', 'nb-mid', 'nb-high'];
const boxOf = (pot, col) => NINE_BOX.find(b => b.potentiel === pot && b.performance === col);
const ZONE_TALENT = ['Star', 'Futur talent', 'Talent à fort impact'], ZONE_HELP = ['Énigme', 'Professionnel à accompagner', 'Performance insuffisante'];
const PAGE = 15;

/**
 * people : [{ id, prenom, nom, poste, serviceLabel, managerName, evaluations: [{ annee, evaluation, entretien_id }] (plus récente d'abord),
 *             potentiel (1-3 | null), potComment, potBy, potDate }]
 * options : { editable, onSave(person, potentiel, commentaire) → Promise<{ potentiel, commentaire, potBy, potDate }>, openEntretien(id), exportName }
 */
export function renderNineBoxPage(root, people, options) {
  const editable = Boolean(options.editable), team = !editable;
  const state = { mode: 'matrix', q: '', service: '', manager: '', selected: null, draftPot: null, draftComment: '', edits: new Map(), page: 0, listFilter: '', showMissing: false, classif: '', kpi: null, kpiCase: '', kpiPager: { page: 0 }, message: '', histPage: 0 };
  const services = [...new Set(people.map(p => p.serviceLabel).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const managers = [...new Set(people.map(p => p.managerName).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const CLASS_ORDER = ['Employé', 'Agent de maîtrise', 'Cadre', 'Cadre dirigeant'];
  const classifs = [...new Set(people.map(p => p.classification).filter(Boolean))].sort((a, b) => (CLASS_ORDER.indexOf(a) + 1 || 99) - (CLASS_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b, 'fr'));
  // Les 3 dernières années d'entretien annuel présentes dans les données (historique et fiche).
  const years = [...new Set(people.flatMap(p => p.evaluations.map(e => Number(e.annee))))].sort((a, b) => b - a).slice(0, 3).reverse();
  const evalOf = (p, year) => p.evaluations.find(e => Number(e.annee) === year);

  const enrich = p => {
    const last = p.evaluations[0] || null, col = last ? COL[last.evaluation] : null;
    const box = col && p.potentiel ? boxOf(p.potentiel, col) : null;
    const raison = !last ? 'Pas d’entretien annuel signé' : !col ? 'Évaluation globale non renseignée' : !p.potentiel ? 'Potentiel à définir par les RH' : '';
    return { ...p, last, col, box, raison };
  };
  const scope = () => {
    const q = state.q.trim().toLocaleLowerCase('fr');
    return people.map(enrich).filter(p => (!state.service || p.serviceLabel === state.service) && (!state.manager || p.managerName === state.manager) && (!state.classif || p.classification === state.classif)
      && (!q || fullName(p).toLocaleLowerCase('fr').includes(q)));
  };

  function kpis(list) {
    const placed = list.filter(p => p.box), noEval = list.filter(p => !p.last || !p.col), noPot = list.filter(p => p.last && p.col && !p.potentiel);
    const talent = placed.filter(p => ZONE_TALENT.includes(p.box.nom)).length, help = placed.filter(p => ZONE_HELP.includes(p.box.nom)).length;
    const pct = n => placed.length ? Math.round(100 * n / placed.length) : 0;
    const nMiss = noEval.length + noPot.length, k = state.kpi;
    return `<div class="nbp-kpis">
      ${withKpiLink(`<article class="card nbp-kpi"><span>Collaborateurs positionnés</span><strong>${placed.length}</strong><small>évaluation signée et potentiel défini</small></article>`, placed.length ? (editable ? 'list' : 'placed') : null, editable ? 'Voir la liste' : `Voir les ${placed.length}`, k, 'Personne n’est encore positionné')}
      ${withKpiLink(`<article class="card nbp-kpi"><span>À positionner</span><strong class="${noEval.length + noPot.length ? 'nbp-orange' : ''}">${noEval.length + noPot.length}</strong><small>${noEval.length} sans évaluation signée · ${noPot.length} sans potentiel</small></article>`, nMiss ? 'missing' : null, `Voir les ${nMiss}`, k, `✓ ${team ? 'Toute l’équipe est positionnée' : 'Tout le monde est positionné'}`)}
      ${withKpiLink(`<article class="card nbp-kpi"><span>Talents à fidéliser</span><strong class="nbp-green">${talent} <em>· ${pct(talent)}\u202F%</em></strong><small>Star, Futur talent, Talent à fort impact</small></article>`, talent ? 'talent' : null, `Voir les ${talent} talent${talent > 1 ? 's' : ''}`, k, 'Aucun talent identifié pour l’instant')}
      ${withKpiLink(`<article class="card nbp-kpi"><span>À accompagner</span><strong class="nbp-red">${help} <em>· ${pct(help)}\u202F%</em></strong><small>Énigme, Professionnel à accompagner, Performance insuffisante</small></article>`, help ? 'help' : null, `Voir les ${help}`, k, '✓ Personne à accompagner')}
    </div>`;
  }
  // ---- Panneaux des cadres du haut (même principe que Compétences clés).
  function kpiRows(list, k) {
    if (k === 'placed') return list.filter(p => p.box).sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr'));
    if (k === 'missing') return list.filter(p => !p.box).sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr'));
    const zone = k === 'talent' ? ZONE_TALENT : ZONE_HELP;
    return list.filter(p => p.box && zone.includes(p.box.nom) && (!state.kpiCase || p.box.nom === state.kpiCase))
      .sort((a, b) => zone.indexOf(a.box.nom) - zone.indexOf(b.box.nom) || fullName(a).localeCompare(fullName(b), 'fr'));
  }
  function kpiPanel(list) {
    const k = state.kpi;
    if (!k || k === 'list') return '';
    const rows = kpiRows(list, k), who = p => `<strong>${esc(fullName(p))}</strong><small>${esc(p.poste || '')}</small>`;
    const where = p => `${esc(p.serviceLabel || '—')}${!team && p.managerName ? `<small>${esc(p.managerName)}</small>` : ''}`;
    const tone = nom => ZONE_TALENT.includes(nom) ? 'good' : nom === 'Performance insuffisante' ? 'bad' : ZONE_HELP.includes(nom) ? 'warn' : '';
    const open = p => `<button type="button" class="text-button" data-nbp-pick="${esc(p.id)}">Ouvrir la fiche</button>`;
    if (k === 'missing') return kpiPanelHtml({ title: `À positionner (${rows.length})`, sub: 'Pas encore d’évaluation annuelle signée, ou potentiel pas encore défini',
      body: pagedTable(state.kpiPager, ['Collaborateur', team ? 'Service' : 'Service · manager', 'Raison', ''], rows.map(p => `<tr><td>${who(p)}</td><td>${where(p)}</td><td class="muted">${esc(p.raison || '')}</td><td>${editable && p.last && p.col && !p.potentiel ? `<button type="button" class="text-button" data-nbp-pick="${esc(p.id)}">Définir le potentiel</button>` : ''}</td></tr>`), 'collaborateurs') });
    if (k === 'placed') return kpiPanelHtml({ title: `Collaborateurs positionnés (${rows.length})`, sub: 'Case de la 9-box et dernière évaluation annuelle signée',
      body: pagedTable(state.kpiPager, ['Collaborateur', 'Case 9-box', 'Dernière évaluation', ''], rows.map(p => `<tr><td>${who(p)}</td><td><span class="ep-tag ${tone(p.box.nom)}">${esc(p.box.nom)}</span></td><td>${esc(p.last?.evaluation || '—')} <small>${esc(p.last?.annee || '')}</small></td><td>${open(p)}</td></tr>`), 'collaborateurs') });
    const zone = k === 'talent' ? ZONE_TALENT : ZONE_HELP, all = list.filter(p => p.box && zone.includes(p.box.nom));
    const chips = kpiChips([['', `Tous · ${all.length}`], ...zone.map(z => [z, `${z} · ${all.filter(p => p.box.nom === z).length}`])], state.kpiCase || '', 'data-nbp-kpicase');
    return kpiPanelHtml({ title: `${k === 'talent' ? 'Talents à fidéliser' : 'À accompagner'} (${all.length})`, sub: `${zone.join(' · ')} — un clic sur « Ouvrir la fiche » affiche la fiche à droite de la matrice`,
      body: chips + pagedTable(state.kpiPager, ['Collaborateur', team ? 'Service' : 'Service · manager', 'Case 9-box', 'Conseil de la case', ''],
        rows.map(p => `<tr><td>${who(p)}</td><td>${where(p)}</td><td><span class="ep-tag ${tone(p.box.nom)}">${esc(p.box.nom)}</span></td><td class="muted">${esc(p.box.aide || '')}</td><td>${open(p)}</td></tr>`), 'collaborateurs') });
  }
  function exportKpi(k) {
    const cell = v => { const t = String(v ?? ''); return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const rows = kpiRows(scope(), k);
    const head = ['Collaborateur', 'Poste', 'Service', 'Manager', 'Case 9-box', 'Dernière évaluation', 'Année', 'Potentiel', 'Situation'];
    const lines = rows.map(p => [fullName(p), p.poste, p.serviceLabel, p.managerName || '', p.box?.nom || '', p.last?.evaluation || '', p.last?.annee || '', p.potentiel || '', p.raison || 'Positionné']);
    const csv = '﻿' + [head, ...lines].map(l => l.map(cell).join(';')).join('\r\n');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: (options.exportName || 'matrice-9-box.csv').replace(/\.csv$/, `-${k}.csv`) });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function toolbar() {
    const btn = (id, label) => `<button type="button" role="tab" data-nbp-mode="${id}" aria-selected="${state.mode === id}">${label}</button>`;
    return `<div class="nbp-toolbar">
      ${editable ? `<div class="nbp-modes" role="tablist" aria-label="Mode d’affichage">${btn('matrix', 'Matrice')}${btn('list', 'Liste (saisie)')}</div>` : '<span></span>'}
      <div class="nbp-filters">
        <input type="search" data-nbp-q placeholder="Rechercher un collaborateur…" aria-label="Rechercher un collaborateur" value="${esc(state.q)}">
        ${services.length ? `<select data-nbp-service aria-label="Filtrer par service"><option value="">Tous les services</option>${services.map(s => `<option ${s === state.service ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>` : ''}
        ${managers.length > 1 ? `<select data-nbp-manager aria-label="Filtrer par manager"><option value="">Tous les managers</option>${managers.map(s => `<option ${s === state.manager ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>` : ''}
        ${classifs.length > 1 ? `<select data-nbp-classif aria-label="Filtrer par classification"><option value="">Toutes les classifications</option>${classifs.map(s => `<option ${s === state.classif ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>` : ''}
        <button type="button" class="secondary" data-nbp-export>Exporter (CSV)</button>
      </div></div>`;
  }
  function matrix(list) {
    const placed = list.filter(p => p.box), cells = [];
    for (let pot = 3; pot >= 1; pot--) for (let col = 1; col <= 3; col++) {
      const box = boxOf(pot, col), inside = placed.filter(p => p.potentiel === pot && p.col === col).sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr'));
      cells.push(`<div class="perf-cell ${TONE[col - 1]} nbp-cell" title="${esc(box.aide)}"><div class="nb-head"><span class="perf-cell-label">${esc(box.nom)}</span><span class="nb-count">${inside.length} <small>· ${placed.length ? Math.round(100 * inside.length / placed.length) : 0}\u202F%</small></span></div>
        <div class="perf-cell-employees">${inside.map(p => `<button type="button" class="nb-initials nbp-chip${state.selected === p.id ? ' selected' : ''}" data-nbp-pick="${esc(p.id)}" title="${esc(fullName(p))} — ${esc(p.poste)}" aria-label="${esc(fullName(p))}">${esc(initials(p))}</button>`).join('')}</div></div>`);
    }
    const missing = list.filter(p => !p.box);
    const missSlice = pageOf(missing.sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr')), state.missPage); state.missPage = missSlice.page;
    return `<div class="nbp-layout"><section class="card nbp-matrix-card">
      <p class="nbp-hint">Cliquez sur une initiale pour ${editable ? 'voir la fiche et ajuster le potentiel' : 'voir la fiche du collaborateur'}. Chaque case indique le nombre et la part de collaborateurs positionnés.</p>
      <div class="perf-matrix-wrap"><div class="perf-axis-y"><span class="perf-axis-title">Potentiel</span><span class="perf-axis-levels"><span>Élevé (3)</span><span>Moyen (2)</span><span>Limité (1)</span></span></div>
        <div class="perf-matrix">${cells.join('')}</div><div></div>
        <div class="perf-axis-x"><span>Performance</span><span class="perf-axis-x-labels"><span>Faible</span><span>Moyenne</span><span>Élevée</span></span></div></div>
      ${missing.length ? `<div class="nbp-missing"><span><strong>À positionner (${missing.length})</strong> <span class="muted">· ${missing.filter(p => !p.last || !p.col).length} sans évaluation annuelle signée · ${missing.filter(p => p.last && p.col && !p.potentiel).length} potentiel à définir</span></span><button type="button" class="text-button" data-nbp-missing>${state.showMissing ? 'Masquer la liste' : 'Voir la liste'}</button></div>
        ${state.showMissing ? `<ul class="nbp-missing-list">${missSlice.items.map(p => `<li><strong>${esc(fullName(p))}</strong> · ${esc(p.serviceLabel)} — ${esc(p.raison)}${editable && p.last && p.col && !p.potentiel ? ` <button type="button" class="text-button" data-nbp-pick-missing="${esc(p.id)}">Définir le potentiel</button>` : ''}</li>`).join('')}</ul>${pagerHtml('miss', missSlice, 'collaborateurs à positionner')}` : ''}` : ''}
    </section>${panel(list)}</div>${historyTable(list)}`;
  }
  function panel(list) {
    const p = list.find(x => x.id === state.selected) || people.map(enrich).find(x => x.id === state.selected);
    if (!p) return `<aside class="card nbp-panel nbp-panel-empty"><p>Sélectionnez un collaborateur dans la matrice pour afficher sa fiche${editable ? ' et ajuster son potentiel' : ''}.</p></aside>`;
    const trend = TREND[trendOf(p)];
    const pot = state.draftPot ?? p.potentiel;
    const target = p.col && pot ? boxOf(pot, p.col) : null;
    const move = !editable || !target ? '' : !p.box ? `En enregistrant, ${esc(p.prenom)} sera placé(e) en « ${esc(target.nom)} ».`
      : target.nom === p.box.nom ? `Case conservée : ${esc(p.box.nom)}.` : `En enregistrant, ${esc(p.prenom)} passera de « ${esc(p.box.nom)} » à « ${esc(target.nom)} ».`;
    return `<aside class="card nbp-panel" aria-label="Fiche de ${esc(fullName(p))}">
      <div class="nbp-panel-head"><span class="nbp-id"><span class="nbp-avatar">${esc(initials(p))}</span><span><strong>${esc(fullName(p))}</strong><small>${esc(p.poste)}</small></span></span><button type="button" class="icon-button" data-nbp-close aria-label="Fermer la fiche">✕</button></div>
      <dl class="nbp-dl"><dt>Service</dt><dd>${esc(p.serviceLabel || '—')}</dd>${p.classification ? `<dt>Classification</dt><dd>${esc(p.classification)}</dd>` : ''}${p.managerName ? `<dt>Manager</dt><dd>${esc(p.managerName)}</dd>` : ''}
        <dt>Case actuelle</dt><dd>${p.box ? `<span class="nbp-box ${TONE[p.col - 1]}">${esc(p.box.nom)}</span><small>${esc(p.box.aide)}</small>` : `<small>${esc(p.raison)}</small>`}</dd></dl>
      <div class="nbp-hist"><span class="nbp-hist-head"><span class="nbp-label">Historique des 3 derniers entretiens annuels</span><span class="nbp-hist-trend ${trend[1]}">${trend[0]}</span></span>
        ${years.map(y => { const e = evalOf(p, y), v = VAL[e?.evaluation] || 0;
          return `<div class="nbp-hist-row"><strong>${y}</strong><i class="nbp-hist-bar"><b class="${v && v <= 2 ? 'low' : v >= 4 ? 'high' : ''}" style="width:${v * 20}%"></b></i><span class="${e ? '' : 'muted'}">${e ? esc(e.evaluation) : 'Pas d’entretien signé'}</span></div>`; }).join('')}
        <small class="muted">Comparaison des notes globales (1 = insuffisant · 5 = exceptionnel).</small>
        ${p.last?.entretien_id && options.openEntretien ? `<button type="button" class="text-button" data-nbp-entretien="${esc(p.last.entretien_id)}">Ouvrir le dernier entretien annuel</button>` : ''}</div>
      ${editable ? `<fieldset class="nbp-pot"><legend>Potentiel</legend>
          <div class="nbp-pot-buttons">${[1, 2, 3].map(v => `<button type="button" data-nbp-pot="${v}" aria-pressed="${pot === v}">${v} · ${POT[v]}</button>`).join('')}</div>
          <label>Commentaire RH<textarea rows="3" maxlength="500" data-nbp-comment>${esc(state.draftComment)}</textarea></label>
          <small>${p.potBy ? `Défini par ${esc(p.potBy)}${p.potDate ? ` le ${fmt(p.potDate)}` : ''}` : 'Potentiel pas encore défini'}</small></fieldset>
        ${move ? `<p class="nbp-move">${move}</p>` : ''}
        ${state.message ? `<p class="nbp-msg">${esc(state.message)}</p>` : ''}
        <div class="nbp-actions"><button type="button" class="secondary" data-nbp-cancel>Annuler</button><button type="button" class="primary" data-nbp-save ${!pot || !p.last || !p.col ? 'disabled' : ''}>Enregistrer</button></div>`
        : `<div><span class="nbp-label">Potentiel</span><p class="nbp-readonly">${p.potentiel ? `${POT[p.potentiel]} (${p.potentiel})` : 'Pas encore défini'} <small>· défini par les RH</small></p></div>`}
    </aside>`;
  }
  // Historique des 3 derniers entretiens annuels de tout le périmètre (mêmes filtres que la matrice).
  function historyTable(list) {
    const rows = list.filter(p => p.evaluations.length).sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr'));
    const pages = Math.max(1, Math.ceil(rows.length / HIST_PAGE)); state.histPage = Math.min(state.histPage, pages - 1);
    const shown = rows.slice(state.histPage * HIST_PAGE, state.histPage * HIST_PAGE + HIST_PAGE);
    return `<section class="card nbp-histcard" id="nbp-history"><div class="nbp-histcard-head"><div><h2>Historique des 3 derniers entretiens annuels</h2><p>Comparaison des notes globales · mêmes filtres que la matrice · un clic sur une ligne ouvre la fiche</p></div><button type="button" class="secondary" data-nbp-hexport>Exporter (CSV)</button></div>
      <div class="table-scroll"><table class="nbp-table nbp-histtable"><thead><tr><th>Collaborateur</th><th>${managers.length > 1 ? 'Service · manager' : 'Service'}</th>${years.map(y => `<th>Annuel ${y}</th>`).join('')}<th>Évolution de la note globale</th></tr></thead><tbody>
      ${shown.map(p => { const t = TREND[trendOf(p)];
        return `<tr data-nbp-hrow="${esc(p.id)}" class="${state.selected === p.id ? 'selected' : ''}" tabindex="0"><td><strong>${esc(fullName(p))}</strong><small>${esc(p.poste)}</small></td><td>${esc(p.serviceLabel)}${managers.length > 1 && p.managerName ? `<small>${esc(p.managerName)}</small>` : ''}</td>
          ${years.map(y => { const e = evalOf(p, y); return `<td>${e ? `<span class="nbp-eval nbp-v${VAL[e.evaluation] || 0}">${esc(e.evaluation)}</span>` : '<span class="muted small">—</span>'}</td>`; }).join('')}
          <td class="${t[1]}"><strong>${t[0]}</strong></td></tr>`; }).join('') || `<tr><td colspan="${years.length + 3}" class="muted">Aucun entretien annuel signé pour ce périmètre.</td></tr>`}
      </tbody></table></div>
      <div class="nbp-list-foot"><span>${rows.length ? `${state.histPage * HIST_PAGE + 1}–${Math.min(rows.length, state.histPage * HIST_PAGE + HIST_PAGE)} sur ${rows.length} collaborateurs` : ''}</span>${pages > 1 ? `<span class="nbp-list-actions"><button type="button" class="text-button" data-nbp-hprev ${state.histPage === 0 ? 'disabled' : ''}>Précédent</button><span class="muted small">Page ${state.histPage + 1} / ${pages}</span><button type="button" class="text-button" data-nbp-hnext ${state.histPage >= pages - 1 ? 'disabled' : ''}>Suivant</button></span>` : ''}</div></section>`;
  }
  function listView(list) {
    let rows = list.filter(p => p.last && p.col);
    if (state.listFilter === 'missing') rows = rows.filter(p => !p.potentiel);
    else if (state.listFilter) rows = rows.filter(p => p.box?.nom === state.listFilter);
    rows.sort((a, b) => Number(Boolean(a.potentiel)) - Number(Boolean(b.potentiel)) || fullName(a).localeCompare(fullName(b), 'fr'));
    const pages = Math.max(1, Math.ceil(rows.length / PAGE)); state.page = Math.min(state.page, pages - 1);
    const shown = rows.slice(state.page * PAGE, state.page * PAGE + PAGE);
    const edited = state.edits.size;
    return `<section class="card nbp-list"><div class="nbp-list-filters"><span class="muted small">Afficher :</span>
        <select data-nbp-listfilter aria-label="Filtrer la liste"><option value="">Tous les collaborateurs évalués</option><option value="missing" ${state.listFilter === 'missing' ? 'selected' : ''}>Potentiel à définir</option>${NINE_BOX.map(b => `<option ${state.listFilter === b.nom ? 'selected' : ''}>${esc(b.nom)}</option>`).join('')}</select></div>
      <div class="table-scroll"><table class="nbp-table"><thead><tr><th>Collaborateur</th><th>Service · manager</th><th>Dernière évaluation</th><th>Case 9-box</th><th>Potentiel</th><th>Commentaire RH</th><th>Défini par</th></tr></thead><tbody>
      ${shown.map(p => { const e = state.edits.get(p.id), potV = e ? e.potentiel : p.potentiel, comV = e ? e.commentaire : (p.potComment || '');
        return `<tr data-nbp-row="${esc(p.id)}" class="${e ? 'edited' : ''}"><td><strong>${esc(fullName(p))}</strong><small>${esc(p.poste)}</small></td><td>${esc(p.serviceLabel)}<small>${esc(p.managerName || '')}</small></td>
          <td>${p.last.annee} · ${esc(p.last.evaluation)}</td><td>${p.box ? `<span class="nbp-box ${TONE[p.col - 1]}">${esc(p.box.nom)}</span>` : '<span class="muted small">—</span>'}</td>
          <td><select data-nbp-rowpot aria-label="Potentiel de ${esc(fullName(p))}"><option value="">—</option>${[1, 2, 3].map(v => `<option value="${v}" ${potV === v ? 'selected' : ''}>${v} · ${POT[v]}</option>`).join('')}</select></td>
          <td><input data-nbp-rowcom maxlength="500" value="${esc(comV)}" aria-label="Commentaire RH de ${esc(fullName(p))}" placeholder="Commentaire"></td>
          <td class="muted small">${e ? 'modifié · non enregistré' : p.potBy ? `${esc(p.potBy)}${p.potDate ? `<br>${fmt(p.potDate)}` : ''}` : 'Non défini'}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Aucun collaborateur ne correspond.</td></tr>'}
      </tbody></table></div>
      <div class="nbp-list-foot ${edited ? 'pending' : ''}"><span>${edited ? `<strong>${edited} modification${edited > 1 ? 's' : ''} non enregistrée${edited > 1 ? 's' : ''}</strong> · ` : ''}${rows.length ? `${state.page * PAGE + 1}–${Math.min(rows.length, state.page * PAGE + PAGE)} sur ${rows.length} collaborateurs` : ''}${state.message ? ` · ${esc(state.message)}` : ''}</span>
        <span class="nbp-list-actions"><button type="button" class="text-button" data-nbp-prev ${state.page === 0 ? 'disabled' : ''}>Précédent</button><span class="muted small">Page ${state.page + 1} / ${pages}</span><button type="button" class="text-button" data-nbp-next ${state.page >= pages - 1 ? 'disabled' : ''}>Suivant</button>
        <button type="button" class="secondary" data-nbp-discard ${edited ? '' : 'disabled'}>Annuler</button><button type="button" class="primary" data-nbp-bulk ${edited ? '' : 'disabled'}>Enregistrer les modifications</button></span></div></section>`;
  }
  function exportHistory() {
    const cell = v => { const t = String(v ?? ''); return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const head = ['Collaborateur', 'Poste', 'Service', 'Manager', ...years.map(y => `Annuel ${y}`), 'Évolution de la note globale'];
    const lines = scope().filter(p => p.evaluations.length).sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr'))
      .map(p => [fullName(p), p.poste, p.serviceLabel, p.managerName || '', ...years.map(y => evalOf(p, y)?.evaluation || ''), TREND[trendOf(p)][0]]);
    const csv = '﻿' + [head, ...lines].map(l => l.map(cell).join(';')).join('\r\n');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: (options.exportName || 'matrice-9-box.csv').replace(/\.csv$/, '-historique.csv') });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function exportCsv() {
    const cell = v => { const t = String(v ?? ''); return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const head = ['Collaborateur', 'Poste', 'Service', 'Manager', 'Dernière évaluation', 'Année', 'Potentiel', 'Case 9-box', ...(editable ? ['Commentaire RH'] : []), 'Situation'];
    const lines = scope().map(p => [fullName(p), p.poste, p.serviceLabel, p.managerName || '', p.last?.evaluation || '', p.last?.annee || '', p.potentiel || '', p.box?.nom || '', ...(editable ? [p.potComment || ''] : []), p.raison || 'Positionné']);
    const csv = '﻿' + [head, ...lines].map(l => l.map(cell).join(';')).join('\r\n');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: options.exportName || 'matrice-9-box.csv' });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const kpiCtrl = { state: state.kpiPager, get: () => state.kpi, onExport: k => exportKpi(k),
    set: k => { if (k === 'list') { state.kpi = null; state.mode = 'list'; } else { if (k !== state.kpi) state.kpiCase = ''; state.kpi = k; } render(); } };
  function select(id) {
    const p = people.find(x => x.id === id);
    state.selected = id; state.draftPot = null; state.draftComment = p?.potComment || ''; state.message = '';
    const hrows = scope().filter(x => x.evaluations.length).sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr')), idx = hrows.findIndex(x => x.id === id);
    if (idx >= 0) state.histPage = Math.floor(idx / HIST_PAGE);
    render();
    root.querySelector('.nbp-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  async function save(p, potentiel, commentaire) {
    const r = await options.onSave(p, potentiel, commentaire);
    Object.assign(people.find(x => x.id === p.id), { potentiel: r.potentiel, potComment: r.commentaire, potBy: r.potBy, potDate: r.potDate });
  }
  function render() {
    const list = scope(), focusSearch = document.activeElement?.matches?.('[data-nbp-q]');
    root.innerHTML = kpis(list) + kpiPanel(list) + toolbar() + (state.mode === 'list' && editable ? listView(list) : matrix(list));
    const on = (sel, ev, fn) => root.querySelectorAll(sel).forEach(el => el.addEventListener(ev, fn));
    on('[data-nbp-mode]', 'click', e => { state.mode = e.currentTarget.dataset.nbpMode; state.message = ''; render(); });
    on('[data-nbp-q]', 'input', e => { state.q = e.target.value; state.page = 0; state.histPage = 0; render(); });
    on('[data-nbp-service]', 'input', e => { state.service = e.target.value; state.page = 0; state.histPage = 0; render(); });
    on('[data-nbp-manager]', 'input', e => { state.manager = e.target.value; state.page = 0; state.histPage = 0; render(); });
    on('[data-nbp-classif]', 'input', e => { state.classif = e.target.value; state.page = 0; state.histPage = 0; render(); });
    on('[data-nbp-export]', 'click', exportCsv);
    bindKpis(root, kpiCtrl);
    on('[data-nbp-kpicase]', 'click', e => { state.kpiCase = e.currentTarget.dataset.nbpKpicase; state.kpiPager.page = 0; render(); });
    bindPager(root, 'miss', d => { state.missPage = (state.missPage || 0) + d; render(); });
    on('[data-nbp-hexport]', 'click', exportHistory);
    on('[data-nbp-pick]', 'click', e => select(e.currentTarget.dataset.nbpPick));
    on('[data-nbp-hrow]', 'click', e => { select(e.currentTarget.dataset.nbpHrow); root.querySelector('.nbp-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
    on('[data-nbp-hrow]', 'keydown', e => { if (e.key === 'Enter') select(e.currentTarget.dataset.nbpHrow); });
    on('[data-nbp-hprev]', 'click', () => { state.histPage--; render(); });
    on('[data-nbp-hnext]', 'click', () => { state.histPage++; render(); });
    on('[data-nbp-pick-missing]', 'click', e => select(e.currentTarget.dataset.nbpPickMissing));
    on('[data-nbp-missing]', 'click', () => { state.showMissing = !state.showMissing; render(); });
    on('[data-nbp-close]', 'click', () => { state.selected = null; render(); });
    on('[data-nbp-cancel]', 'click', () => select(state.selected));
    on('[data-nbp-pot]', 'click', e => { state.draftComment = root.querySelector('[data-nbp-comment]')?.value ?? state.draftComment; state.draftPot = Number(e.currentTarget.dataset.nbpPot); render(); });
    on('[data-nbp-comment]', 'input', e => { state.draftComment = e.target.value; });
    on('[data-nbp-entretien]', 'click', e => options.openEntretien(e.currentTarget.dataset.nbpEntretien));
    on('[data-nbp-save]', 'click', async e => {
      const p = people.find(x => x.id === state.selected), pot = state.draftPot ?? p.potentiel;
      e.currentTarget.disabled = true;
      try { await save(p, pot, state.draftComment); state.draftPot = null; state.message = 'Potentiel enregistré.'; }
      catch (error) { state.message = error.message; }
      render();
    });
    on('[data-nbp-listfilter]', 'input', e => { state.listFilter = e.target.value; state.page = 0; render(); });
    on('[data-nbp-prev]', 'click', () => { state.page--; render(); });
    on('[data-nbp-next]', 'click', () => { state.page++; render(); });
    const track = row => {
      const p = people.find(x => x.id === row.dataset.nbpRow), pot = Number(row.querySelector('[data-nbp-rowpot]').value) || null, com = row.querySelector('[data-nbp-rowcom]').value;
      if (pot === p.potentiel && com === (p.potComment || '')) state.edits.delete(p.id); else state.edits.set(p.id, { potentiel: pot, commentaire: com });
      state.message = ''; render();
    };
    on('[data-nbp-rowpot]', 'change', e => track(e.target.closest('tr')));
    on('[data-nbp-rowcom]', 'change', e => track(e.target.closest('tr')));
    on('[data-nbp-discard]', 'click', () => { state.edits.clear(); state.message = ''; render(); });
    on('[data-nbp-bulk]', 'click', async e => {
      e.currentTarget.disabled = true;
      let ok = 0; const errors = [];
      for (const [id, edit] of [...state.edits]) {
        const p = people.find(x => x.id === id);
        if (!edit.potentiel) { errors.push(`${fullName(p)} : choisissez un potentiel de 1 à 3`); continue; }
        try { await save(p, edit.potentiel, edit.commentaire); state.edits.delete(id); ok++; } catch (error) { errors.push(`${fullName(p)} : ${error.message}`); }
      }
      state.message = `${ok} potentiel${ok > 1 ? 's' : ''} enregistré${ok > 1 ? 's' : ''}${errors.length ? ` · ${errors.join(' · ')}` : ''}`;
      render();
    });
    if (focusSearch) { const s = root.querySelector('[data-nbp-q]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
  }
  render();
}
