// competences-pilotage.js — Rubrique Compétences commune au RH (toute l'entreprise) et au manager (son équipe).
// Une seule source de niveau : les notes du dernier entretien annuel signé (1 à 5). Les compétences
// déclarées dans le profil sans note sont signalées comme non évaluées.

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
const PAGE = 10;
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
  const state = { chip: 'all', q: '', service: '', open: new Set(), page: 0, lists: new Set() };
  const scopeTxt = team ? 'de l’équipe' : 'de l’entreprise';

  const dots = avg => [1, 2, 3, 4, 5].map(i => `<i class="${avg !== null && i <= Math.round(avg) ? (avg <= WEAK ? 'on weak' : 'on') : ''}"></i>`).join('');
  const DIF = { large: ['Largement partagée', 'cp-dif-large'], peu: ['Peu partagée', 'cp-dif-peu'], rare: ['Rare : 1 personne', 'cp-dif-rare'] };
  const noteChip = n => `<b class="cp-note cp-n${n || 0}">${n || '–'}</b>`;
  const personChip = (p, n) => `<span class="cp-person">${noteChip(n)}${esc(fullName(p))}${team ? '' : ` <small>· ${esc(p.serviceLabel)}</small>`}</span>`;

  function kpis() {
    const cover = people.length ? Math.round(100 * a.evaluated.length / people.length) : 0;
    return `<div class="cp-kpis">
      <article class="card cp-kpi"><span>Compétences recensées</span><strong>${a.comps.length}</strong><small>dans les profils des ${people.length} collaborateurs</small></article>
      <article class="card cp-kpi"><span>Niveau de couverture</span><strong>${cover} %</strong><i class="cp-track"><b style="width:${cover}%"></b></i><small>${a.evaluated.length} collaborateurs ont des compétences notées en entretien</small></article>
      <article class="card cp-kpi"><span>Compétences rares</span><strong>${a.rare.length}</strong><small>détenues par une seule personne${a.secure.length ? ` · <b class="cp-red">dont ${a.secure.length} où cette personne a une note faible</b> (1 ou 2 sur 5) : à sécuriser` : ''}</small></article>
      <article class="card cp-kpi"><span>Experts internes</span><strong class="cp-green">${a.experts.length}</strong><small>note moyenne ≥ 4,5 : référents à mobiliser</small></article>
    </div>`;
  }
  // Deux priorités : le niveau collectif le plus faible (à renforcer) et la compétence la plus fragile
  // (une seule personne la détient, avec une note faible : à sécuriser).
  function priority() {
    const p = a.priority, sec = a.secure[0];
    if (!p && !sec) return '';
    const svc = p && p.services.size === 1 ? ` de ${[...p.services][0]}` : '';
    const line1 = p ? `<div class="cp-priority-line"><span><strong class="cp-red">À renforcer :</strong> <strong>${esc(p.nom)}</strong> — ${p.rated} collaborateur${p.rated > 1 ? 's' : ''}${esc(svc)} noté${p.rated > 1 ? 's' : ''} en moyenne ${dec(p.avg)} /5.</span>
      <button type="button" class="secondary" data-cp-priority="weak">Voir les compétences à renforcer${a.weak.length > 1 ? ` (${a.weak.length})` : ''}</button></div>` : '';
    const line2 = sec ? `<div class="cp-priority-line"><span><strong class="cp-orange">À sécuriser :</strong> <strong>${esc(sec.nom)}</strong> — détenue uniquement par ${esc(fullName(sec.holders[0]))}, avec une note de ${sec.notes[0]} /5${a.secure.length > 1 ? ` (et ${a.secure.length - 1} autre${a.secure.length > 2 ? 's' : ''} compétence${a.secure.length > 2 ? 's' : ''} dans ce cas)` : ''}.</span>
      <button type="button" class="secondary" data-cp-priority="secure">Voir les compétences à sécuriser${a.secure.length > 1 ? ` (${a.secure.length})` : ''}</button></div>` : '';
    return `<div class="cp-priority"><strong class="cp-priority-title">Priorités du moment</strong>${line1}${line2}</div>`;
  }
  function analysis() {
    const list = (id, rows, render) => state.lists.has(id) ? `<ul class="cp-list">${rows.map(render).join('')}</ul>` : '';
    const weakOf = p => Object.entries(p.notes).filter(([, n]) => n <= 2).map(([c, n]) => `${c} (${n})`).join(', ');
    const strongOf = p => Object.entries(p.notes).filter(([, n]) => n >= 4).map(([c, n]) => `${c} (${n})`).join(', ');
    const services = team ? peopleTable() : `<section class="card cp-card"><div class="cp-card-head"><div><h3>Quels services ont le plus besoin d’accompagnement ?</h3><p>Services d’au moins 5 collaborateurs notés, du niveau le plus faible au plus fort</p></div><button type="button" class="secondary cp-export" data-cp-export-table="services">Exporter (CSV)</button></div>
      <div class="table-scroll"><table class="cp-table"><thead><tr><th>Service</th><th>Évalués</th><th>Note moyenne</th><th>Part de notes faibles</th><th>Compétence à travailler en priorité</th></tr></thead><tbody>
      ${a.services.slice(0, state.lists.has('services') ? 99 : 6).map(s => `<tr><td><strong>${esc(s.label)}</strong></td><td>${s.evaluated}</td><td><span class="cp-level"><i class="cp-track"><b class="${s.avg <= WEAK ? 'weak' : ''}" style="width:${Math.round(s.avg / 5 * 100)}%"></b></i><strong class="${s.avg <= WEAK ? 'cp-red' : ''}">${dec(s.avg)} /5</strong></span></td><td class="${s.lowShare >= 35 ? 'cp-red' : ''}">${s.lowShare} %</td><td>${s.weakest ? `${esc(s.weakest[0])} · ${dec(s.weakest[1])}` : '—'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Pas assez de collaborateurs notés par service.</td></tr>'}
      </tbody></table></div>${a.services.length > 6 ? `<button type="button" class="text-button cp-more" data-cp-list="services">${state.lists.has('services') ? 'Afficher moins' : `Voir les ${a.services.length} services`}</button>` : ''}</section>`;
    return `<div class="cp-section-title"><h2>Analyse des niveaux</h2><p>À chaque entretien annuel, le manager note chaque compétence clé de 1 (insuffisant) à 5 (expert). Voici ce que disent ces notes.</p></div>
      <section class="card cp-card"><h3>Combien de collaborateurs ont besoin d’être formés ?</h3>
        <div class="cp-duo">
          <div class="cp-box cp-box-red"><strong>${a.needTraining.length} collaborateur${a.needTraining.length > 1 ? 's' : ''}</strong><span>ont <b>au moins une compétence faible</b> (notée 1 ou 2 sur 5)${a.evaluated.length ? `, soit ${Math.round(100 * a.needTraining.length / a.evaluated.length)} % des collaborateurs notés` : ''}.</span><small>→ à prévoir dans le plan de formation</small>
            <button type="button" class="text-button" data-cp-list="train">${state.lists.has('train') ? 'Masquer la liste' : 'Voir la liste'}</button>${list('train', a.needTraining, p => `<li><strong>${esc(fullName(p))}</strong>${team ? '' : ` · ${esc(p.serviceLabel)}`} — ${esc(weakOf(p))}</li>`)}</div>
          <div class="cp-box cp-box-green"><strong>${a.canShare.length} collaborateur${a.canShare.length > 1 ? 's' : ''}</strong><span>ont <b>au moins une compétence forte</b> (notée 4 ou 5 sur 5).</span><small>→ peuvent transmettre leur savoir-faire à un collègue</small>
            <button type="button" class="text-button" data-cp-list="share">${state.lists.has('share') ? 'Masquer la liste' : 'Voir la liste'}</button>${list('share', a.canShare, p => `<li><strong>${esc(fullName(p))}</strong>${team ? '' : ` · ${esc(p.serviceLabel)}`} — ${esc(strongOf(p))}</li>`)}</div>
        </div>
        <p class="cp-foot">Sur les ${a.evaluated.length} collaborateurs notés au dernier entretien annuel (un même collaborateur peut être dans les deux cas).</p>
      </section>${services}`;
  }
  // Manager : même lecture que le tableau des services côté RH, avec une ligne par collaborateur.
  function peopleRows() {
    return a.evaluated.map(p => {
      const notes = Object.entries(p.notes), values = notes.map(([, n]) => n), avg = avgOf(values);
      const weakest = notes.filter(([, n]) => n <= 2).sort((x, y) => x[1] - y[1] || x[0].localeCompare(y[0], 'fr'))[0];
      return { p, avg, low: Math.round(100 * values.filter(n => n <= 2).length / values.length), weakest };
    }).sort((x, y) => x.avg - y.avg || y.low - x.low || fullName(x.p).localeCompare(fullName(y.p), 'fr'));
  }
  function peopleTable() {
    const rows = peopleRows();
    const all = state.lists.has('people'), shown = all ? rows : rows.slice(0, 6);
    return `<section class="card cp-card"><div class="cp-card-head"><div><h3>Quels collaborateurs ont le plus besoin d’accompagnement ?</h3><p>Du niveau le plus faible au plus fort, à partir des notes du dernier entretien annuel signé</p></div><button type="button" class="secondary cp-export" data-cp-export-table="people">Exporter (CSV)</button></div>
      <div class="table-scroll"><table class="cp-table"><thead><tr><th>Collaborateur</th><th>Note moyenne</th><th>Part de notes faibles</th><th>Compétence à travailler en priorité</th></tr></thead><tbody>
      ${shown.map(r => `<tr><td><strong>${esc(fullName(r.p))}</strong><br><small class="muted">${esc(r.p.poste)}</small></td><td><span class="cp-level"><i class="cp-track"><b class="${r.avg <= WEAK ? 'weak' : ''}" style="width:${Math.round(r.avg / 5 * 100)}%"></b></i><strong class="${r.avg <= WEAK ? 'cp-red' : ''}">${dec(r.avg)} /5</strong></span></td><td class="${r.low >= 35 ? 'cp-red' : ''}">${r.low} %</td><td>${r.weakest ? `${esc(r.weakest[0])} · ${r.weakest[1]}` : '—'}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Aucun collaborateur noté.</td></tr>'}
      </tbody></table></div>${rows.length > 6 ? `<button type="button" class="text-button cp-more" data-cp-list="people">${all ? 'Afficher moins' : `Voir toute l’équipe (${rows.length})`}</button>` : ''}</section>`;
  }
  // Filtre service : l'analyse (niveaux, « à renforcer », « à sécuriser », non évalués) est recalculée sur les
  // collaborateurs du service, avec les seuils d'une équipe (petit effectif).
  const scopedCache = new Map();
  function scoped() {
    if (!state.service) return a;
    if (!scopedCache.has(state.service)) scopedCache.set(state.service, analyseCompetences(people.filter(p => p.serviceLabel === state.service), { mode: 'equipe' }));
    return scopedCache.get(state.service);
  }
  function filteredComps() {
    const s = scoped(), q = state.q.trim().toLocaleLowerCase('fr');
    let list = state.chip === 'weak' ? s.weak : state.chip === 'secure' ? s.secure : s.comps;
    if (q) list = list.filter(c => c.nom.toLocaleLowerCase('fr').includes(q));
    return list;
  }
  function cartography() {
    const sc = scoped(), small = team || Boolean(state.service);
    const list = filteredComps(), shown = list.slice(0, (state.page + 1) * PAGE);
    const services = [...new Set(people.map(p => p.serviceLabel).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'fr'));
    const chip = (id, label) => `<button type="button" data-cp-chip="${id}" aria-pressed="${state.chip === id}">${label}</button>`;
    return `<section class="card cp-card cp-carto"><div class="cp-card-head"><div><h2>Cartographie des compétences</h2><p>Niveau = moyenne des notes du dernier entretien annuel signé. Un clic sur une compétence montre qui la détient.</p></div><button type="button" class="secondary" data-cp-export>Exporter (CSV)</button></div>
      <div class="cp-filters"><input type="search" data-cp-search placeholder="Rechercher une compétence…" aria-label="Rechercher une compétence" value="${esc(state.q)}">
        ${team ? '' : `<select data-cp-service aria-label="Filtrer par service"><option value="">Tous les services</option>${services.map(s => `<option ${s === state.service ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`}
        <span class="cp-chips">${chip('all', 'Toutes')}${chip('weak', `À renforcer · ${sc.weak.length}`)}${chip('secure', `À sécuriser · ${sc.secure.length}`)}</span></div>
      <div class="cp-rows"><div class="cp-row cp-head"><span>Compétence</span><span>Collaborateurs</span><span>Niveau moyen</span><span>Diffusion</span></div>
      ${shown.map(c => {
        const open = state.open.has(c.nom), pct = sc.people.length ? Math.round(100 * c.held / sc.people.length) : 0;
        const holders = [...c.holders].sort((x, y) => (x.notes[c.nom] || 9) - (y.notes[c.nom] || 9) || fullName(x).localeCompare(fullName(y), 'fr'));
        return `<div class="cp-comp${open ? ' open' : ''}"><button type="button" class="cp-row" data-cp-open="${esc(c.nom)}" aria-expanded="${open}">
          <strong>${esc(c.nom)}</strong>
          <span class="cp-level">${c.held} pers.<i class="cp-track small"><b style="width:${pct}%"></b></i><small>${pct} %</small></span>
          <span class="cp-level"><span class="cp-dots" aria-hidden="true">${dots(c.avg)}</span><strong class="${c.avg !== null && c.avg <= WEAK ? 'cp-red' : ''}">${c.avg !== null ? `${dec(c.avg)} /5` : 'non notée'}</strong></span>
          <span><span class="cp-dif ${DIF[c.diffusion][1]}">${DIF[c.diffusion][0]}</span></span></button>
          ${open ? `<div class="cp-people">${holders.map(p => personChip(p, p.notes[c.nom])).join('')}</div>` : ''}</div>`;
      }).join('') || '<p class="muted cp-empty">Aucune compétence ne correspond.</p>'}</div>
      <div class="cp-pager"><span>${list.length ? `${shown.length} sur ${list.length} compétence${list.length > 1 ? 's' : ''}` : ''}${state.chip === 'all' ? ' · triées par nombre de détenteurs' : state.chip === 'weak' ? ` · portées par ${small ? '3' : '8'} pers. notées ou plus, moyenne ≤ 2,8` : ' · 1 seule personne notée ≤ 2'}</span>${shown.length < list.length ? '<button type="button" class="text-button" data-cp-page>Afficher plus</button>' : ''}</div></section>`;
  }
  function vigilance() {
    const a = scoped(), ne = a.notEvaluated;
    return `<aside class="card cp-card cp-vigil"><h2>Points de vigilance</h2><p>Ce qui demande une action${state.service ? ` · ${esc(state.service)}` : ''}</p>
      <h3 class="cp-red">À renforcer · niveau collectif faible</h3>${a.weak.length ? `<ul>${a.weak.slice(0, 4).map(c => `<li>${esc(c.nom)} · ${dec(c.avg)} /5 · ${c.rated} pers.</li>`).join('')}${a.weak.length > 4 ? `<li>+ ${a.weak.length - 4} autre${a.weak.length - 4 > 1 ? 's' : ''}</li>` : ''}</ul>` : '<p class="muted">Aucun point faible collectif.</p>'}
      <h3 class="cp-orange">À sécuriser · une seule personne la détient et sa note est faible</h3>${a.secure.length ? `<ul>${a.secure.slice(0, 3).map(c => `<li>${esc(c.nom)} · ${esc(fullName(c.holders[0]))}</li>`).join('')}${a.secure.length > 3 ? `<li>+ ${a.secure.length - 3} autre${a.secure.length - 3 > 1 ? 's' : ''}</li>` : ''}</ul>` : '<p class="muted">Aucune compétence à sécuriser.</p>'}
      <h3>Non évalués</h3><p>${ne.length} collaborateur${ne.length > 1 ? 's' : ''} sans note (pas d’entretien annuel signé).${ne.length ? ` <button type="button" class="text-button" data-cp-list="ne">${state.lists.has('ne') ? 'Masquer' : 'Voir la liste'}</button>` : ''}</p>
      ${state.lists.has('ne') ? `<ul class="cp-list">${ne.map(p => `<li>${esc(fullName(p))}${team ? '' : ` · ${esc(p.serviceLabel)}`}</li>`).join('')}</ul>` : ''}</aside>`;
  }
  function bottom() {
    const top = a.comps.slice(0, 6), showAll = state.lists.has('experts');
    return `<div class="cp-two">
      <section class="card cp-card"><h2>Couverture des compétences les plus présentes</h2><p>Part des collaborateurs qui détiennent la compétence · niveau moyen</p>
        ${top.map(c => { const pct = people.length ? Math.round(100 * c.held / people.length) : 0; return `<div class="cp-cov"><span>${esc(c.nom)}</span><i class="cp-track"><b style="width:${pct}%"></b></i><strong>${pct} %</strong><small>${c.avg !== null ? `${dec(c.avg)} /5` : '—'}</small></div>`; }).join('')}</section>
      <section class="card cp-card"><h2>Experts internes identifiés</h2><p>Meilleures notes au dernier entretien annuel signé : référents pour former ou accompagner</p>
        ${a.experts.slice(0, showAll ? 999 : 5).map(({ p, avg }) => `<div class="cp-expert"><span class="initials">${esc(`${p.prenom?.[0] || ''}${p.nom?.[0] || ''}`.toUpperCase())}</span><span><strong>${esc(fullName(p))}</strong><small>${esc(Object.entries(p.notes).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([c]) => c).join(' · '))}</small></span><strong class="cp-green">${dec(avg)} /5</strong></div>`).join('') || '<p class="muted">Aucun collaborateur avec une note moyenne ≥ 4,5.</p>'}
        ${a.experts.length > 5 ? `<button type="button" class="text-button cp-more" data-cp-list="experts">${showAll ? 'Afficher moins' : `Voir les ${a.experts.length} experts`}</button>` : ''}</section></div>`;
  }
  function exportTable(kind) {
    const base = (options.exportName || 'competences.csv').replace(/\.csv$/, '');
    if (kind === 'services') downloadCsv(`${base}-services.csv`, ['Service', 'Collaborateurs évalués', 'Note moyenne /5', 'Part de notes faibles (%)', 'Compétence à travailler en priorité', 'Note de cette compétence'],
      a.services.map(s => [s.label, s.evaluated, dec(s.avg), s.lowShare, s.weakest?.[0] || '', s.weakest ? dec(s.weakest[1]) : '']));
    else downloadCsv(`${base}-collaborateurs.csv`, ['Collaborateur', 'Poste', 'Service', 'Note moyenne /5', 'Part de notes faibles (%)', 'Compétence à travailler en priorité', 'Note de cette compétence'],
      peopleRows().map(r => [fullName(r.p), r.p.poste || '', r.p.serviceLabel || '', dec(r.avg), r.low, r.weakest?.[0] || '', r.weakest?.[1] ?? '']));
  }
  function exportCsv() {
    const cell = v => { const t = String(v ?? ''); return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const head = ['Compétence', 'Détenteurs', 'Collaborateurs notés', 'Note moyenne', 'Notes faibles (1-2)', 'Diffusion', 'À renforcer', 'À sécuriser', 'Services'];
    const lines = a.comps.map(c => [c.nom, c.held, c.rated, c.avg !== null ? dec(c.avg) : '', c.notes.filter(n => n <= 2).length, DIF[c.diffusion][0], a.weak.includes(c) ? 'oui' : '', a.secure.includes(c) ? 'oui' : '', [...c.services].join(', ')]);
    const csv = '﻿' + [head, ...lines].map(l => l.map(cell).join(';')).join('\r\n');
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: options.exportName || 'competences.csv' });
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  function render() {
    const focus = document.activeElement?.matches?.('[data-cp-search]');
    root.innerHTML = `${kpis()}${priority()}${analysis()}<div class="cp-section-title"><h2>Détail des compétences ${scopeTxt}</h2></div><div class="cp-main">${cartography()}${vigilance()}</div>${bottom()}`;
    root.querySelectorAll('[data-cp-priority]').forEach(b => b.addEventListener('click', () => { const kind = b.dataset.cpPriority, first = kind === 'secure' ? a.secure[0] : a.priority; state.chip = kind; state.service = ''; state.page = 0; if (first) state.open.add(first.nom); render(); root.querySelector('.cp-carto').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    root.querySelectorAll('[data-cp-chip]').forEach(b => b.onclick = () => { state.chip = b.dataset.cpChip; state.page = 0; render(); });
    root.querySelectorAll('[data-cp-open]').forEach(b => b.onclick = () => { const k = b.dataset.cpOpen; state.open.has(k) ? state.open.delete(k) : state.open.add(k); render(); });
    root.querySelectorAll('[data-cp-list]').forEach(b => b.onclick = () => { const k = b.dataset.cpList; state.lists.has(k) ? state.lists.delete(k) : state.lists.add(k); render(); });
    root.querySelector('[data-cp-page]')?.addEventListener('click', () => { state.page++; render(); });
    root.querySelector('[data-cp-export]').onclick = exportCsv;
    root.querySelectorAll('[data-cp-export-table]').forEach(b => b.onclick = () => exportTable(b.dataset.cpExportTable));
    const search = root.querySelector('[data-cp-search]');
    search.addEventListener('input', () => { state.q = search.value; state.page = 0; render(); });
    if (focus) { const s = root.querySelector('[data-cp-search]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
    root.querySelector('[data-cp-service]')?.addEventListener('input', e => { state.service = e.target.value; state.page = 0; render(); });
  }
  render();
  return a;
}
