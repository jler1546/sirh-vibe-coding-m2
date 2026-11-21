// competences-pilotage.js — Rubrique Compétences commune au RH (toute l'entreprise) et au manager (son équipe).
// Une seule source de niveau : les notes du dernier entretien annuel signé (1 à 5). Les compétences
// déclarées dans le profil sans note sont signalées comme non évaluées.

import { pageOf, pagerHtml, bindPager } from './ep-pager.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Export CSV (séparateur « ; », UTF-8 avec BOM pour Excel). */
function downloadCsv(filename, head, lines) {
  const cell = v => { const t = String(v ?? ''); return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const csv = '\ufeff' + [head, ...lines].map(l => l.map(cell).join(';')).join('\r\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: filename });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const dec = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');
const fullName = p => `${p.prenom || ''} ${p.nom || ''}`.trim();
const avgOf = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
const WEAK = 2.8;

/** Calculs à partir des personnes du périmètre (forme renvoyée par l'API : competencesPeople). */
export function analyseCompetences(people, { mode }) {
  const team = mode === 'equipe';
  const minWeak = team ? 3 : 8, wide = team ? 3 : 5, minService = 5;
  const map = new Map();
  for (const p of people) for (const c of p.competences) {
    if (!map.has(c)) map.set(c, { nom: c, holders: [], notes: [] });
    const row = map.get(c);
    row.holders.push(p);
    if (p.notes[c]) row.notes.push(p.notes[c]);
  }
  const comps = [...map.values()].map(r => {
    const avg = avgOf(r.notes);
    return { ...r, held: r.holders.length, rated: r.notes.length, avg, services: new Set(r.holders.map(p => p.serviceLabel)),
      diffusion: r.holders.length === 1 ? 'rare' : r.holders.length >= wide ? 'large' : 'peu' };
  }).sort((a, b) => b.held - a.held || a.nom.localeCompare(b.nom, 'fr'));
  const evaluated = people.filter(p => Object.keys(p.notes).length);
  const weak = comps.filter(c => c.rated >= minWeak && c.avg !== null && c.avg <= WEAK).sort((a, b) => a.avg - b.avg || b.rated - a.rated);
  const rare = comps.filter(c => c.held === 1);
  const secure = rare.filter(c => c.rated && c.avg <= 2).sort((a, b) => a.avg - b.avg || a.nom.localeCompare(b.nom, 'fr'));
  const experts = evaluated.map(p => ({ p, avg: avgOf(Object.values(p.notes)) })).filter(x => x.avg >= 4.5)
    .sort((a, b) => b.avg - a.avg || fullName(a.p).localeCompare(fullName(b.p), 'fr'));
  const needTraining = evaluated.filter(p => Object.values(p.notes).some(n => n <= 2));
  const canShare = evaluated.filter(p => Object.values(p.notes).some(n => n >= 4));
  const priority = weak[0] || comps.filter(c => c.rated >= 2).sort((a, b) => a.avg - b.avg)[0] || null;
  const byService = new Map();
  for (const p of evaluated) { if (!byService.has(p.serviceLabel)) byService.set(p.serviceLabel, []); byService.get(p.serviceLabel).push(p); }
  const services = [...byService.entries()].filter(([, list]) => list.length >= minService).map(([label, list]) => {
    const all = list.flatMap(p => Object.values(p.notes)), perComp = new Map();
    for (const p of list) for (const [c, n] of Object.entries(p.notes)) { if (!perComp.has(c)) perComp.set(c, []); perComp.get(c).push(n); }
    const weakest = [...perComp.entries()].filter(([, n]) => n.length >= 2).map(([c, n]) => [c, avgOf(n)]).sort((a, b) => a[1] - b[1])[0];
    return { label, evaluated: list.length, avg: avgOf(all), lowShare: Math.round(100 * all.filter(n => n <= 2).length / all.length), weakest };
  }).sort((a, b) => a.avg - b.avg);
  return { people, comps, evaluated, weak, rare, secure, experts, needTraining, canShare, priority, services, notEvaluated: people.filter(p => !Object.keys(p.notes).length) };
}

/** Affiche la rubrique dans `root`. options : { mode: 'entreprise' | 'equipe', exportName } */
export function renderCompetencesPage(root, people, options) {
  const team = options.mode === 'equipe';
  const a = analyseCompetences(people, options);
  const state = { chip: 'all', q: '', service: '', open: new Set(), page: 0, lists: new Set(), refOpen: false, pages: {}, kpi: null, expQ: '', expService: '' };
  const pg = (key, list) => { const r = pageOf(list, state.pages[key]); state.pages[key] = r.page; return r; };

  const dots = avg => [1, 2, 3, 4, 5].map(i => `<i class="${avg !== null && i <= Math.round(avg) ? (avg <= WEAK ? 'on weak' : 'on') : ''}"></i>`).join('');
  const noteChip = n => `<b class="cp-note cp-n${n || 0}">${n || '–'}</b>`;
  const personChip = (p, n) => `<span class="cp-person">${noteChip(n)}${esc(fullName(p))}${team ? '' : ` <small>· ${esc(p.serviceLabel)}</small>`}</span>`;

  // ---- Les 4 cadres du haut : chacun ouvre la liste qui justifie son chiffre (panneau sous les cadres).
  function kpis() {
    const cover = people.length ? Math.round(100 * a.evaluated.length / people.length) : 0;
    const best = a.evaluated.map(p => ({ p, avg: avgOf(Object.values(p.notes)) })).sort((x, y) => y.avg - x.avg)[0];
    const link = (key, label) => `<button type="button" class="cp-kpi-link" data-cp-kpi="${key}" aria-expanded="${state.kpi === key}">${label} ${state.kpi === key ? '▴' : '→'}</button>`;
    const info = text => `<span class="cp-kpi-info">${text}</span>`;
    const card = (key, inner, clickable) => `<article class="card cp-kpi${clickable ? ' clickable' : ''}${state.kpi === key || (key === 'rare' && state.kpi === 'secure') ? ' active' : ''}">${inner}</article>`;
    return `<div class="cp-kpis">
      ${card('ref', `<span>Compétences recensées</span><strong>${a.comps.length}</strong><small>dans les profils des ${people.length} collaborateurs</small>${a.comps.length ? link('ref', 'Voir le référentiel') : ''}`, a.comps.length)}
      ${card('cov', `<span>Niveau de couverture</span><strong>${cover} %</strong><i class="cp-track"><b style="width:${cover}%"></b></i><small>${a.evaluated.length} collaborateurs ont des compétences notées en entretien</small>${a.notEvaluated.length ? link('cov', `Voir les ${a.notEvaluated.length} sans note`) : info('✓ Tout le monde est noté : rien à afficher')}`, a.notEvaluated.length)}
      ${card('rare', `<span>Compétences rares</span><strong>${a.rare.length}</strong><small>compétences qui n’ont <b>qu’un seul détenteur</b> ${team ? 'dans l’équipe' : 'dans l’entreprise'} (chacune n’est maîtrisée que par une personne)${a.secure.length ? ` · <b class="cp-red">dont ${a.secure.length} à sécuriser</b> : ce détenteur a une note faible (1 ou 2 /5)` : ''}</small>${a.rare.length ? `<span class="cp-kpi-links">${link('rare', `Voir les ${a.rare.length}`)}${a.secure.length ? `<button type="button" class="cp-kpi-link cp-red" data-cp-kpi="secure" aria-expanded="${state.kpi === 'secure'}">Voir les ${a.secure.length} à sécuriser ${state.kpi === 'secure' ? '▴' : '→'}</button>` : ''}</span>` : info('Aucune compétence avec un seul détenteur')}`, a.rare.length)}
      ${card('exp', `<span>Experts internes</span><strong class="cp-green">${a.experts.length}</strong><small>note moyenne ≥ 4,5 : référents à mobiliser</small>${a.experts.length ? link('exp', `Voir ${a.experts.length > 1 ? `les ${a.experts.length} experts` : 'l’expert'}`) : info(best ? `Aucun${team ? ' dans l’équipe' : ''} · meilleure moyenne : <b>${esc(fullName(best.p))} ${dec(best.avg)} /5</b>` : 'Aucun collaborateur noté')}`, a.experts.length)}
    </div>`;
  }
  function kpiPanel() {
    const k = state.kpi;
    if (!['cov', 'exp', 'rare', 'secure'].includes(k)) return '';
    const head = (title, sub, exportKey) => `<div class="cp-card-head"><div><h2>${title}</h2><p>${sub}</p></div><span class="cp-panel-actions"><button type="button" class="secondary" data-cp-export-table="${exportKey}">Exporter (CSV)</button><button type="button" class="icon-button" data-cp-kpi-close aria-label="Fermer">✕</button></span></div>`;
    if (k === 'exp') {
      const q = state.expQ.trim().toLocaleLowerCase('fr');
      const rows = a.experts.filter(({ p }) => (!state.expService || p.serviceLabel === state.expService) && (!q || `${fullName(p)} ${Object.keys(p.notes).join(' ')}`.toLocaleLowerCase('fr').includes(q)));
      const slice = pg('exp', rows), services = [...new Set(a.experts.map(x => x.p.serviceLabel))].sort((x, y) => x.localeCompare(y, 'fr'));
      return `<section class="card cp-card cp-kpi-panel">${head(`Experts internes (${a.experts.length})`, 'Note moyenne ≥ 4,5 au dernier entretien annuel signé · référents pour former ou accompagner un collègue sur leurs points forts', 'experts')}
        <div class="cp-filters"><input type="search" data-cp-exp-q placeholder="Rechercher un expert ou une compétence…" aria-label="Rechercher un expert ou une compétence" value="${esc(state.expQ)}">${team ? '' : `<select data-cp-exp-service aria-label="Filtrer par service"><option value="">Tous les services</option>${services.map(sv => `<option ${sv === state.expService ? 'selected' : ''}>${esc(sv)}</option>`).join('')}</select>`}</div>
        <div class="table-scroll"><table class="cp-table"><thead><tr><th>Collaborateur</th>${team ? '' : '<th>Service</th>'}<th>Note moyenne</th><th>Peut transmettre (notes 4-5)</th></tr></thead><tbody>
        ${slice.items.map(({ p, avg }) => `<tr><td><strong>${esc(fullName(p))}</strong><br><small class="muted">${esc(p.poste)}</small></td>${team ? '' : `<td>${esc(p.serviceLabel)}</td>`}<td><span class="cp-level"><span class="cp-dots" aria-hidden="true">${dots(avg)}</span><strong class="cp-green">${dec(avg)} /5</strong></span></td><td>${Object.entries(p.notes).filter(([, n]) => n >= 4).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'fr')).map(([c, n]) => `<span class="cp-tag strong">${esc(c)} ${n}</span>`).join(' ')}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">Aucun expert ne correspond.</td></tr>`}
        </tbody></table></div>${pagerHtml('exp', slice, 'experts')}</section>`;
    }
    if (k === 'cov') {
      const list = [...a.notEvaluated].sort((x, y) => fullName(x).localeCompare(fullName(y), 'fr'));
      const groups = [...list.reduce((m, p) => m.set(p.raison_type || 'none', (m.get(p.raison_type || 'none') || 0) + 1), new Map())];
      const LABEL = { pending: 'Entretien annuel pas encore signé', stage: 'Stagiaires (hors campagnes annuelles)', nomanager: 'Pas de manager', none: 'Aucun entretien annuel' };
      const slice = pg('cov', list);
      const open = p => p.entretien_sans_note ? (options.openEntretien ? `<button type="button" class="text-button" data-cp-open-entretien="${esc(p.entretien_sans_note)}">Voir l’entretien</button>` : `<a class="text-button" href="entretien-manager.html?id=${encodeURIComponent(p.entretien_sans_note)}">Ouvrir l’entretien</a>`) : '';
      return `<section class="card cp-card cp-kpi-panel">${head(`Collaborateurs sans note (${list.length})`, 'Pas encore d’entretien annuel signé : leurs compétences ne sont pas évaluées et ne comptent pas dans les niveaux de la page', 'sansnote')}
        <div class="cp-reasons">${groups.sort((x, y) => y[1] - x[1]).map(([t, n]) => `<span class="cp-tag ${t === 'pending' ? 'warn' : 'grey'}">${LABEL[t] || t} · ${n}</span>`).join('')}</div>
        <div class="table-scroll"><table class="cp-table"><thead><tr><th>Collaborateur</th>${team ? '' : '<th>Service · manager</th>'}<th>Raison</th><th></th></tr></thead><tbody>
        ${slice.items.map(p => `<tr><td><strong>${esc(fullName(p))}</strong><br><small class="muted">${esc(p.poste)}</small></td>${team ? '' : `<td>${esc(p.serviceLabel)}${p.managerName ? `<br><small class="muted">${esc(p.managerName)}</small>` : ''}</td>`}<td><span class="cp-tag ${p.raison_type === 'pending' ? 'warn' : 'grey'}">${esc(p.raison_sans_note || 'Aucun entretien annuel signé')}</span></td><td>${open(p)}</td></tr>`).join('')}
        </tbody></table></div>${pagerHtml('cov', slice, 'collaborateurs')}</section>`;
    }
    // Compétences rares (RH et manager) : la seule personne qui la détient, sa note et l'action conseillée ; les « à sécuriser » d'abord.
    const onlySecure = k === 'secure';
    const rows = (onlySecure ? [...a.secure] : [...a.rare]).sort((x, y) => (x.notes[0] ?? 9) - (y.notes[0] ?? 9) || x.nom.localeCompare(y.nom, 'fr'));
    const slice = pg(k, rows);
    const tabs = a.secure.length ? `<div class="cp-chips cp-panel-tabs"><button type="button" data-cp-kpi-tab="rare" aria-pressed="${!onlySecure}">Toutes les compétences rares · ${a.rare.length}</button><button type="button" data-cp-kpi-tab="secure" aria-pressed="${onlySecure}">À sécuriser · ${a.secure.length}</button></div>` : '';
    const action = c => c.notes[0] && c.notes[0] <= 2 ? '<span class="cp-tag warn">À sécuriser : former ou désigner un binôme</span>' : c.notes[0] >= 4 ? '<span class="cp-tag strong">Peut la transmettre à un collègue</span>' : '<span class="cp-tag grey">Prévoir un binôme en cas de départ</span>';
    const byHolder = [...a.rare.reduce((m, c) => m.set(fullName(c.holders[0]), (m.get(fullName(c.holders[0])) || 0) + 1), new Map())].sort((x, y) => y[1] - x[1])[0];
    const secOfTop = byHolder ? a.secure.filter(c => fullName(c.holders[0]) === byHolder[0]).length : 0;
    return `<section class="card cp-card cp-kpi-panel">${head(`Compétences rares ${team ? 'de l’équipe' : 'de l’entreprise'} (${a.rare.length})`, `Chaque ligne est une compétence qu’une seule personne maîtrise : en cas d’absence ou de départ, le savoir-faire n’est plus dans ${team ? 'l’équipe' : 'l’entreprise'}${a.secure.length ? `. « À sécuriser » : sa note est faible (1 ou 2 /5)` : ''}`, 'rares')}
      ${tabs}<div class="table-scroll"><table class="cp-table"><thead><tr><th>Compétence</th><th>Seule personne à la détenir</th>${team ? '' : '<th>Service</th>'}<th>Sa note</th><th>À faire</th></tr></thead><tbody>
      ${slice.items.map(c => `<tr><td><strong>${esc(c.nom)}</strong></td><td>${esc(fullName(c.holders[0]))}</td>${team ? '' : `<td>${esc(c.holders[0].serviceLabel)}</td>`}<td>${c.notes[0] ? `<span class="cp-level"><span class="cp-dots" aria-hidden="true">${dots(c.notes[0])}</span><strong class="${c.notes[0] <= 2 ? 'cp-red' : c.notes[0] >= 4 ? 'cp-green' : ''}">${c.notes[0]} /5</strong></span>` : '<span class="muted">non notée</span>'}</td><td>${action(c)}</td></tr>`).join('')}
      </tbody></table></div>${pagerHtml(k, slice, 'compétences')}
      ${byHolder && byHolder[1] > 1 ? `<p class="cp-foot">À retenir : ${byHolder[1]} compétences ne sont détenues que par <b>${esc(byHolder[0])}</b>${secOfTop ? `, dont ${secOfTop} notée${secOfTop > 1 ? 's' : ''} 1 ou 2 /5` : ''}.</p>` : ''}</section>`;
  }
  // ---- ① À renforcer / ② À sécuriser : ce qui demande une action, avec le nom des personnes.
  const lowOf = c => c.holders.filter(p => p.notes[c.nom] && p.notes[c.nom] <= 2).sort((x, y) => p_note(x, c) - p_note(y, c) || fullName(x).localeCompare(fullName(y), 'fr'));
  const strongOf = c => c.holders.filter(p => p.notes[c.nom] >= 4).sort((x, y) => p_note(y, c) - p_note(x, c) || fullName(x).localeCompare(fullName(y), 'fr'));
  function p_note(p, c) { return p.notes[c.nom] || 0; }
  const names = (list, c, max = 3) => list.slice(0, max).map((p, i) => `${i === 0 ? `<b>${esc(fullName(p))}</b>` : esc(fullName(p))} (${p.notes[c.nom]}/5${team ? '' : `, ${esc(p.serviceLabel)}`})`).join(', ') + (list.length > max ? ` et ${list.length - max} autre${list.length - max > 1 ? 's' : ''}` : '');
  function weakCard(c) {
    const low = lowOf(c), strong = strongOf(c), key = `train:${c.nom}`, opened = state.lists.has(key);
    const svc = [...c.services];
    return `<article class="cp-action cp-action-red">
      <div class="cp-action-head"><strong>${esc(c.nom)}</strong><span class="cp-level"><span class="cp-dots" aria-hidden="true">${dots(c.avg)}</span><strong class="cp-red">${dec(c.avg)} /5</strong></span></div>
      <p>${c.rated} collaborateur${c.rated > 1 ? 's' : ''} noté${c.rated > 1 ? 's' : ''} · <b>${low.length} à 2/5 ou moins</b>${team ? (low.length ? ` : ${esc(low.map(fullName).join(', '))}` : '') : ` · ${esc(svc.slice(0, 3).join(', '))}${svc.length > 3 ? '…' : ''}`}</p>
      <p class="cp-action-who">${strong.length ? `↪ Peu${strong.length > 1 ? 'vent' : 't'} transmettre : ${names(strong, c)}` : `↪ Personne n’est noté 4/5 ou plus ${team ? 'dans l’équipe' : 'dans l’entreprise'} : <b>formation externe</b> à prévoir`}</p>
      ${!team && low.length ? `<button type="button" class="secondary" data-cp-list="${esc(key)}">${opened ? 'Masquer la liste' : `Voir les ${low.length} personne${low.length > 1 ? 's' : ''} à former`}</button>${opened ? `<div class="cp-people">${low.map(p => personChip(p, p.notes[c.nom])).join('')}</div>` : ''}` : ''}
    </article>`;
  }
  function actions() {
    const weak = a.weak, secure = a.secure;
    if (team) {
      // Manager : une carte par compétence à renforcer + une carte par personne seule à détenir des compétences notées faiblement.
      const byPerson = new Map();
      for (const c of secure) { const p = c.holders[0]; if (!byPerson.has(p.id)) byPerson.set(p.id, { p, comps: [] }); byPerson.get(p.id).comps.push(c); }
      const secCards = [...byPerson.values()].map(({ p, comps }) => `<article class="cp-action cp-action-orange">
        <div class="cp-action-head"><strong>Détenue${comps.length > 1 ? 's' : ''} uniquement par ${esc(fullName(p))}</strong><span class="cp-orange">${comps.length} compétence${comps.length > 1 ? 's' : ''}</span></div>
        <p>${comps.map(c => `${esc(c.nom)} (${c.notes[0]}/5)`).join(' · ')}</p>
        <p class="cp-action-who">↪ Risque de perte de savoir-faire en cas d’absence : <b>former ou désigner un binôme</b></p></article>`);
      const cards = pg('act', [...weak.map(weakCard), ...secCards]);
      return `<section class="card cp-card" id="cp-secure"><h2><span class="cp-num">1</span> Mes actions compétences</h2><p>De la plus urgente à la moins urgente, à partir des notes du dernier entretien annuel signé</p>
        ${cards.total ? `<div class="cp-actions-grid">${cards.items.join('')}</div>${pagerHtml('act', cards, 'actions')}` : '<p class="muted">Aucune compétence à renforcer ou à sécuriser dans l’équipe.</p>'}</section>`;
    }
    const secPage = pg('sec', secure), weakPage = pg('weak', weak);
    const secRows = secPage.items.map(c => `<div class="cp-secure-row"><strong>${esc(c.nom)}</strong><span>${esc(fullName(c.holders[0]))} <small>· ${esc(c.holders[0].serviceLabel)}</small></span><b class="cp-orange">${c.notes[0]} /5</b></div>`).join('');
    const svcCount = [...secure.reduce((m, c) => m.set(c.holders[0].serviceLabel, (m.get(c.holders[0].serviceLabel) || 0) + 1), new Map())].sort((x, y) => y[1] - x[1])[0];
    return `<div class="cp-act-two">
      <section class="card cp-card"><h2><span class="cp-num">1</span> À renforcer</h2><p>Compétences détenues par plusieurs personnes, avec un niveau moyen faible (≤ 2,8 /5)</p>
        ${weak.length ? `<div class="cp-actions-list">${weakPage.items.map(weakCard).join('')}</div>${pagerHtml('weak', weakPage, 'compétences')}` : '<p class="muted">Aucune compétence à renforcer.</p>'}</section>
      <section class="card cp-card" id="cp-secure"><h2><span class="cp-num">2</span> À sécuriser</h2><p>Une seule personne détient la compétence et sa note est faible : risque de perte de savoir-faire</p>
        ${secure.length ? `${secRows}${pagerHtml('sec', secPage, 'compétences')}<p class="cp-foot">→ Former la personne ou désigner un binôme.${svcCount && svcCount[1] > 1 ? ` ${svcCount[1]} sur ${secure.length} sont en ${esc(svcCount[0])}.` : ''}</p>` : '<p class="muted">Aucune compétence à sécuriser.</p>'}</section></div>`;
  }
  // ---- RH ③ : services à accompagner.
  function servicesTable() {
    return `<section class="card cp-card"><div class="cp-card-head"><div><h2><span class="cp-num">3</span> Quels services accompagner ?</h2><p>Du niveau le plus faible au plus fort · services d’au moins 5 collaborateurs notés</p></div><button type="button" class="secondary cp-export" data-cp-export-table="services">Exporter (CSV)</button></div>
      <div class="table-scroll"><table class="cp-table"><thead><tr><th>Service</th><th>Collaborateurs notés</th><th>Niveau moyen</th><th>Notes faibles (1-2)</th><th>Compétence à travailler en priorité</th></tr></thead><tbody>
      ${pg('svc', a.services).items.map(s => `<tr><td><strong>${esc(s.label)}</strong></td><td>${s.evaluated}</td><td><span class="cp-level"><span class="cp-dots" aria-hidden="true">${dots(s.avg)}</span><strong class="${s.avg <= WEAK ? 'cp-red' : ''}">${dec(s.avg)} /5</strong></span></td><td class="${s.lowShare >= 35 ? 'cp-red' : ''}">${s.lowShare} %</td><td>${s.weakest ? `${esc(s.weakest[0])} · ${dec(s.weakest[1])}` : '—'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Pas assez de collaborateurs notés par service.</td></tr>'}
      </tbody></table></div>${pagerHtml('svc', pg('svc', a.services), 'services')}</section>`;
  }
  // ---- Manager ② : une ligne par collaborateur, points à travailler et points forts côte à côte.
  function peopleRows() {
    return a.evaluated.map(p => {
      const notes = Object.entries(p.notes), values = notes.map(([, n]) => n), avg = avgOf(values);
      const weakList = notes.filter(([, n]) => n <= 2).sort((x, y) => x[1] - y[1] || x[0].localeCompare(y[0], 'fr'));
      const strongList = notes.filter(([, n]) => n >= 4).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'fr'));
      return { p, avg, low: Math.round(100 * values.filter(n => n <= 2).length / values.length), weakList, strongList };
    }).sort((x, y) => x.avg - y.avg || y.low - x.low || fullName(x.p).localeCompare(fullName(y.p), 'fr'));
  }
  function peopleTable() {
    const rows = peopleRows(), tags = (list, cls) => list.map(([c, n]) => `<span class="cp-tag ${cls}">${esc(c)} ${n}</span>`).join(' ') || '<span class="muted">—</span>';
    return `<section class="card cp-card"><div class="cp-card-head"><div><h2><span class="cp-num">2</span> Mon équipe, collaborateur par collaborateur</h2><p>Du niveau moyen le plus faible au plus fort · notes du dernier entretien annuel signé</p></div><button type="button" class="secondary cp-export" data-cp-export-table="people">Exporter (CSV)</button></div>
      <div class="table-scroll"><table class="cp-table"><thead><tr><th>Collaborateur</th><th>Niveau moyen</th><th>À travailler (note 1-2)</th><th>Points forts (note 4-5)</th></tr></thead><tbody>
      ${pg('people', rows).items.map(r => `<tr><td><strong>${esc(fullName(r.p))}</strong><br><small class="muted">${esc(r.p.poste)}</small></td><td><span class="cp-level"><span class="cp-dots" aria-hidden="true">${dots(r.avg)}</span><strong class="${r.avg <= WEAK ? 'cp-red' : ''}">${dec(r.avg)} /5</strong></span></td><td>${tags(r.weakList, 'weak')}</td><td>${tags(r.strongList, 'strong')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Aucun collaborateur noté.</td></tr>'}
      </tbody></table></div>${pagerHtml('people', pg('people', rows), 'collaborateurs')}${a.notEvaluated.length ? `<p class="cp-foot">${a.notEvaluated.length} collaborateur${a.notEvaluated.length > 1 ? 's' : ''} sans note (pas d’entretien annuel signé) : ${esc(a.notEvaluated.map(fullName).join(', '))}.</p>` : ''}</section>`;
  }
  // ---- Référentiel (replié) : consulter une compétence précise. Le filtre service recalcule les statuts.
  const scopedCache = new Map();
  function scoped() {
    if (!state.service) return a;
    if (!scopedCache.has(state.service)) scopedCache.set(state.service, analyseCompetences(people.filter(p => p.serviceLabel === state.service), { mode: 'equipe' }));
    return scopedCache.get(state.service);
  }
  function filteredComps() {
    const s = scoped(), q = state.q.trim().toLocaleLowerCase('fr');
    let list = state.chip === 'weak' ? s.weak : state.chip === 'secure' ? s.secure : state.chip === 'rare' ? s.rare : s.comps;
    if (q) list = list.filter(c => c.nom.toLocaleLowerCase('fr').includes(q));
    return list;
  }
  function statusOf(c, sc) {
    if (sc.weak.includes(c)) return ['À renforcer', 'cp-st-red'];
    if (sc.secure.includes(c)) return ['À sécuriser', 'cp-st-orange'];
    if (c.avg === null) return ['Non notée', 'cp-st-grey'];
    if (c.held === 1) return ['Rare : 1 personne', 'cp-st-grey'];
    return ['OK', 'cp-st-green'];
  }
  // asPanel : ouvert depuis le cadre « Compétences recensées », affiché sous les cadres (comme les autres panneaux).
  function referential(asPanel = false) {
    const sc = scoped(), list = filteredComps(), slice = pg('ref', list), shown = slice.items;
    const services = [...new Set(people.map(p => p.serviceLabel).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'fr'));
    const chip = (id, label) => `<button type="button" data-cp-chip="${id}" aria-pressed="${state.chip === id}">${label}</button>`;
    const intro = `<div><h2>Référentiel des compétences (${a.comps.length})</h2><p>Pour consulter une compétence précise : qui la détient et à quel niveau. Un clic sur une compétence affiche ses détenteurs.</p></div>`;
    const top = asPanel ? `<section class="card cp-card cp-carto cp-kpi-panel cp-ref-panel"><div class="cp-card-head">${intro}<span class="cp-panel-actions"><button type="button" class="secondary" data-cp-export>Exporter (CSV)</button><button type="button" class="icon-button" data-cp-kpi-close aria-label="Fermer">✕</button></span></div>`
      : `<details class="card cp-card cp-carto cp-ref" ${state.refOpen ? 'open' : ''}><summary class="cp-card-head">${intro}<span class="cp-ref-toggle">${state.refOpen ? 'Replier' : 'Déplier'}</span></summary>`;
    return `${top}
      <div class="cp-filters"><input type="search" data-cp-search placeholder="Rechercher une compétence…" aria-label="Rechercher une compétence" value="${esc(state.q)}">
        ${team ? '' : `<select data-cp-service aria-label="Filtrer par service"><option value="">Tous les services</option>${services.map(s => `<option ${s === state.service ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`}
        <span class="cp-chips">${chip('all', 'Toutes')}${chip('weak', `À renforcer · ${sc.weak.length}`)}${chip('secure', `À sécuriser · ${sc.secure.length}`)}${chip('rare', `Rares · ${sc.rare.length}`)}</span>
        ${asPanel ? '' : '<button type="button" class="secondary" data-cp-export>Exporter (CSV)</button>'}</div>
      <div class="cp-rows"><div class="cp-row cp-head"><span>Compétence</span><span>Détenteurs</span><span>Niveau moyen</span><span>Statut</span></div>
      ${shown.map(c => {
        const open = state.open.has(c.nom), [st, cls] = statusOf(c, sc);
        const holders = [...c.holders].sort((x, y) => (x.notes[c.nom] || 9) - (y.notes[c.nom] || 9) || fullName(x).localeCompare(fullName(y), 'fr'));
        return `<div class="cp-comp${open ? ' open' : ''}"><button type="button" class="cp-row" data-cp-open="${esc(c.nom)}" aria-expanded="${open}">
          <strong>${esc(c.nom)}</strong><span>${c.held} pers.</span>
          <span class="cp-level"><span class="cp-dots" aria-hidden="true">${dots(c.avg)}</span><strong class="${c.avg !== null && c.avg <= WEAK ? 'cp-red' : ''}">${c.avg !== null ? `${dec(c.avg)} /5` : 'non notée'}</strong></span>
          <span><span class="cp-dif ${cls}">${st}</span></span></button>
          ${open ? `<div class="cp-people">${holders.map(p => personChip(p, p.notes[c.nom])).join('')}</div>` : ''}</div>`;
      }).join('') || '<p class="muted cp-empty">Aucune compétence ne correspond.</p>'}</div>
      <div class="cp-pager">${slice.pages > 1 ? pagerHtml('ref', slice, `compétences${state.chip === 'all' ? ' · triées par nombre de détenteurs' : ''}`) : `<span>${list.length} compétence${list.length > 1 ? 's' : ''}${state.chip === 'all' ? ' · triées par nombre de détenteurs' : ''}</span>`}</div>${asPanel ? '</section>' : '</details>'}`;
  }
  function exportTable(kind) {
    const base = (options.exportName || 'competences.csv').replace(/\.csv$/, '');
    if (kind === 'experts') return downloadCsv(`${base}-experts.csv`, ['Collaborateur', 'Poste', 'Service', 'Note moyenne /5', 'Peut transmettre (notes 4-5)'],
      a.experts.map(({ p, avg }) => [fullName(p), p.poste || '', p.serviceLabel || '', dec(avg), Object.entries(p.notes).filter(([, n]) => n >= 4).map(([c, n]) => `${c} (${n})`).join(', ')]));
    if (kind === 'sansnote') return downloadCsv(`${base}-sans-note.csv`, ['Collaborateur', 'Poste', 'Service', 'Manager', 'Raison'],
      [...a.notEvaluated].sort((x, y) => fullName(x).localeCompare(fullName(y), 'fr')).map(p => [fullName(p), p.poste || '', p.serviceLabel || '', p.managerName || '', p.raison_sans_note || 'Aucun entretien annuel signé']));
    if (kind === 'rares') return downloadCsv(`${base}-rares.csv`, ['Compétence', 'Seule personne à la détenir', 'Service', 'Note /5'],
      [...a.rare].sort((x, y) => (x.notes[0] ?? 9) - (y.notes[0] ?? 9) || x.nom.localeCompare(y.nom, 'fr')).map(c => [c.nom, fullName(c.holders[0]), c.holders[0].serviceLabel || '', c.notes[0] ?? '']));
    if (kind === 'services') downloadCsv(`${base}-services.csv`, ['Service', 'Collaborateurs évalués', 'Note moyenne /5', 'Part de notes faibles (%)', 'Compétence à travailler en priorité', 'Note de cette compétence'],
      a.services.map(s => [s.label, s.evaluated, dec(s.avg), s.lowShare, s.weakest?.[0] || '', s.weakest ? dec(s.weakest[1]) : '']));
    else downloadCsv(`${base}-collaborateurs.csv`, ['Collaborateur', 'Poste', 'Service', 'Note moyenne /5', 'Part de notes faibles (%)', 'À travailler (note 1-2)', 'Points forts (note 4-5)'],
      peopleRows().map(r => [fullName(r.p), r.p.poste || '', r.p.serviceLabel || '', dec(r.avg), r.low, r.weakList.map(([c, n]) => `${c} (${n})`).join(', '), r.strongList.map(([c, n]) => `${c} (${n})`).join(', ')]));
  }
  function exportCsv() {
    const cell = v => { const t = String(v ?? ''); return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const head = ['Compétence', 'Détenteurs', 'Collaborateurs notés', 'Note moyenne', 'Notes faibles (1-2)', 'Statut', 'Peut transmettre (note 4-5)', 'Services'];
    const lines = a.comps.map(c => [c.nom, c.held, c.rated, c.avg !== null ? dec(c.avg) : '', c.notes.filter(n => n <= 2).length, statusOf(c, a)[0], strongOf(c).map(p => `${fullName(p)} (${p.notes[c.nom]})`).join(', '), [...c.services].join(', ')]);
    const csv = '﻿' + [head, ...lines].map(l => l.map(cell).join(';')).join('\r\n');
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: options.exportName || 'competences.csv' });
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  function render() {
    const focus = document.activeElement?.matches?.('[data-cp-search]');
    const refPanel = state.kpi === 'ref';
    root.innerHTML = `${kpis()}${refPanel ? referential(true) : kpiPanel()}${actions()}${team ? peopleTable() : servicesTable()}${refPanel ? '' : referential()}`;
    root.querySelectorAll('[data-cp-kpi]').forEach(b => b.onclick = () => {
      const k = b.dataset.cpKpi;
      if (k === 'ref' && state.kpi !== 'ref') { state.chip = 'all'; state.pages.ref = 0; }
      state.kpi = state.kpi === k ? null : k; render();
    });
    root.querySelectorAll('[data-cp-kpi-close]').forEach(b => b.onclick = () => { state.kpi = null; render(); });
    root.querySelectorAll('[data-cp-kpi-tab]').forEach(b => b.onclick = () => { state.kpi = b.dataset.cpKpiTab; render(); });
    root.querySelectorAll('[data-cp-open-entretien]').forEach(b => b.onclick = () => options.openEntretien(b.dataset.cpOpenEntretien));
    const expQ = root.querySelector('[data-cp-exp-q]');
    if (expQ) { expQ.addEventListener('input', () => { state.expQ = expQ.value; state.pages.exp = 0; render(); const n = root.querySelector('[data-cp-exp-q]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }
    root.querySelector('[data-cp-exp-service]')?.addEventListener('input', e => { state.expService = e.target.value; state.pages.exp = 0; render(); });
    root.querySelector('.cp-ref')?.addEventListener('toggle', e => { if (state.refOpen !== e.target.open) { state.refOpen = e.target.open; render(); } });
    root.querySelectorAll('[data-cp-chip]').forEach(b => b.onclick = () => { state.chip = b.dataset.cpChip; state.pages.ref = 0; render(); });
    root.querySelectorAll('[data-cp-open]').forEach(b => b.onclick = () => { const k = b.dataset.cpOpen; state.open.has(k) ? state.open.delete(k) : state.open.add(k); render(); });
    root.querySelectorAll('[data-cp-list]').forEach(b => b.onclick = () => { const k = b.dataset.cpList; state.lists.has(k) ? state.lists.delete(k) : state.lists.add(k); render(); });
    for (const key of ['act', 'weak', 'sec', 'svc', 'people', 'ref', 'exp', 'cov', 'rare', 'secure']) bindPager(root, key, d => { state.pages[key] = (state.pages[key] || 0) + d; render(); });
    root.querySelector('[data-cp-export]').onclick = exportCsv;
    root.querySelectorAll('[data-cp-export-table]').forEach(b => b.onclick = () => exportTable(b.dataset.cpExportTable));
    const search = root.querySelector('[data-cp-search]');
    search.addEventListener('input', () => { state.q = search.value; state.pages.ref = 0; render(); });
    if (focus) { const s = root.querySelector('[data-cp-search]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
    root.querySelector('[data-cp-service]')?.addEventListener('input', e => { state.service = e.target.value; state.pages.ref = 0; render(); });
  }
  // Échap referme le panneau ouvert depuis un cadre (sauf si une fenêtre modale est ouverte).
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.kpi && root.isConnected && !document.querySelector('dialog[open]')) { state.kpi = null; render(); } });
  render();
  return a;
}
