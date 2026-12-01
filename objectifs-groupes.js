// objectifs-groupes.js — Vue « objectifs regroupés par collaborateur », commune au manager
// (objectifs-equipe.html) et aux RH (rh-entretiens.html#objectifs) : mêmes calculs, mêmes libellés.

export const STATUTS = ['Non démarré', 'En cours', 'Atteint', 'Non atteint'];
const CLASS = { 'Non démarré': 'objective-risk', 'En cours': 'objective-on-track', 'Atteint': 'objective-done', 'Non atteint': 'objective-late' };
export const STALE_DAYS = 90;

export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = d => d ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const author = h => h?.auteur_role === 'COLLABORATEUR' ? 'collaborateur' : h?.auteur_role === 'RH_ADMIN' ? 'RH' : 'manager';

/** Outils de calcul pour une date du jour donnée (AAAA-MM-JJ). */
export function objectiveTools(today) {
  const daysSince = d => d ? Math.floor((new Date(`${today}T12:00:00`) - new Date(d.length === 10 ? `${d}T12:00:00` : d)) / 864e5) : Infinity;
  /** Sans suivi récent : pas terminé et pas mis à jour depuis plus de 3 mois. */
  const isStale = o => ['Non démarré', 'En cours'].includes(o.statut_suivi) && daysSince(o.date_derniere_maj) > STALE_DAYS;
  /** Atteint compté seulement s'il est validé (un « Atteint » déclaré par le collaborateur attend le manager). */
  const isReached = o => o.statut_suivi === 'Atteint' && !o.a_valider;
  function stats(objs) {
    const total = objs.reduce((s, o) => s + Number(o.poids || 0), 0);
    const weight = pred => objs.filter(pred).reduce((s, o) => s + Number(o.poids || 0), 0);
    return {
      total, rate: total ? Math.round(100 * weight(isReached) / total) : 0,
      reached: weight(isReached), running: weight(o => !isReached(o) && o.statut_suivi !== 'Non atteint'), failed: weight(o => o.statut_suivi === 'Non atteint'),
      ko: objs.filter(o => o.statut_suivi === 'Non atteint').length, stale: objs.filter(isStale).length, toValidate: objs.filter(o => o.a_valider).length
    };
  }
  /** Indicateurs du haut, calculés de la même façon pour le manager et les RH. */
  function summary(members) {
    const withObj = members.filter(m => m.objectifs.length), all = withObj.flatMap(m => m.objectifs);
    const rates = withObj.map(m => stats(m.objectifs).rate);
    const ko = all.filter(o => o.statut_suivi === 'Non atteint');
    return {
      teamRate: rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : 0, withObj: withObj.length,
      ko: ko.length, koPeople: new Set(ko.map(o => o.collaborateur_id)).size, stale: all.filter(isStale).length,
      toValidate: all.filter(o => o.a_valider).length, missing: members.filter(m => !m.objectifs.length)
    };
  }
  function objectiveHtml(o, { editable }) {
    const last = o.historique?.at(-1), stale = isStale(o);
    const history = (o.historique || []).slice().reverse().map(h => `<li><strong>${fmt(h.date_maj)}</strong> · ${esc(author(h))} · ${esc(h.ancien_statut ? `${h.ancien_statut} → ${h.nouveau_statut}` : h.nouveau_statut)}${h.commentaire ? ` — ${esc(h.commentaire)}` : ''}</li>`).join('');
    return `<div class="og-obj" data-id="${esc(o.id)}">
      <strong class="og-weight">${esc(o.poids)}\u202F%</strong>
      <span><strong>${esc(o.libelle)}</strong><small>${esc(o.indicateur)} · échéance ${fmt(o.echeance)}${o.entretien_id ? '' : ' · ajouté en cours d’année'}</small></span>
      <span><span class="objective-status ${CLASS[o.statut_suivi] || ''}">${esc(o.statut_suivi)}</span>${o.a_valider ? '<span class="og-flag og-flag-validate">À valider</span>' : ''}</span>
      <small class="${stale ? 'og-stale' : 'muted'}">${stale ? 'Sans suivi récent · ' : ''}MAJ ${fmt(o.date_derniere_maj)} · ${esc(author(last))}</small>
      <span class="og-comment">${esc(o.commentaire_suivi || '—')}</span>
      <span class="og-actions">${editable && o.a_valider ? '<button type="button" class="primary" data-validate>Valider</button>' : ''}${editable ? '<button type="button" class="secondary" data-edit>Mettre à jour</button>' : ''}<button type="button" class="text-button" data-history aria-expanded="false">Historique (${(o.historique || []).length})</button></span>
      ${editable ? `<div class="ep-objective-edit og-edit" hidden><select aria-label="Nouveau statut">${STATUTS.map(s => `<option ${s === o.statut_suivi ? 'selected' : ''}>${s}</option>`).join('')}</select><input maxlength="1000" placeholder="Commentaire de suivi" aria-label="Commentaire de suivi" value="${esc(o.commentaire_suivi)}"><button type="button" class="secondary" data-save>Enregistrer</button></div>` : ''}
      <ol class="og-history" hidden>${history || '<li class="muted">Aucune mise à jour.</li>'}</ol>
    </div>`;
  }
  /** Ligne d'un collaborateur (barre pondérée, atteinte, alertes, détail dépliable). */
  function personHtml(m, { open, editable, subtitle, sourceHtml = '' }) {
    const s = stats(m.objectifs), id = m.collaborateur_id;
    const flags = [s.ko && `<span class="og-flag og-flag-ko">${s.ko} non atteint${s.ko > 1 ? 's' : ''}</span>`, s.stale && `<span class="og-flag og-flag-stale">${s.stale} sans suivi &gt; 3 mois</span>`,
      s.toValidate && `<span class="og-flag og-flag-validate">${s.toValidate} à valider</span>`].filter(Boolean).join('') || '<span class="og-flag og-flag-ok">À jour</span>';
    const pctOf = w => s.total ? (100 * w / s.total).toFixed(1) : 0;
    const ini = `${m.collaborateur?.prenom?.[0] || ''}${m.collaborateur?.nom?.[0] || ''}`.toUpperCase();
    return `<article class="og-person${open ? ' open' : ''}" data-person="${esc(id)}">
      <div class="og-row">
        <span class="person"><span class="initials">${esc(ini)}</span><span><strong>${esc(`${m.collaborateur?.prenom || ''} ${m.collaborateur?.nom || ''}`.trim())}</strong><small>${m.objectifs.length} objectifs · ${esc(subtitle)}</small></span></span>
        <span class="og-bar" role="img" aria-label="${s.rate}\u202F% atteint, ${pctOf(s.failed)}\u202F% non atteint"><span class="og-ok" style="width:${pctOf(s.reached)}%"></span><span class="og-run" style="width:${pctOf(s.running)}%"></span><span class="og-ko" style="width:${pctOf(s.failed)}%"></span></span>
        <span class="og-rate"><strong>${s.rate}\u202F%</strong><small>atteinte pondérée${s.total !== 100 ? ` · poids ${s.total}\u202F%` : ''}</small></span>
        <span class="og-flags">${flags}</span>
        <span class="og-row-actions">${editable ? '<button type="button" class="secondary" data-add>+ Objectif</button>' : ''}<button type="button" class="secondary" data-toggle aria-expanded="${open}">${open ? 'Masquer ▴' : 'Détail ▾'}</button></span>
      </div>
      <div class="og-detail" ${open ? '' : 'hidden'}>${m.objectifs.map(o => objectiveHtml(o, { editable })).join('')}${sourceHtml}</div>
    </article>`;
  }
  /** Tri : objectifs non atteints d'abord, puis suivi ancien, puis nom. */
  const sortMembers = (list, name) => list.sort((a, b) => stats(b.objectifs).ko - stats(a.objectifs).ko || stats(b.objectifs).stale - stats(a.objectifs).stale || name(a).localeCompare(name(b), 'fr'));
  const matchesAlert = (m, alert) => { const s = stats(m.objectifs); return !alert || (alert === 'ko' && s.ko) || (alert === 'stale' && s.stale) || (alert === 'valider' && s.toValidate); };
  return { isStale, isReached, stats, summary, personHtml, sortMembers, matchesAlert };
}

/** Vue synthétique par statut (CDC §7.4) : barre empilée Non démarré / En cours / Atteint / Non atteint + légende cliquable. */
export const STATUT_COLORS = { 'Non démarré': '#C9C4BB', 'En cours': '#D9B98C', 'Atteint': '#8FAE84', 'Non atteint': '#B86B57' };
export function statusCounts(objs) { return Object.fromEntries(STATUTS.map(s => [s, objs.filter(o => o.statut_suivi === s).length])); }
export function statusBandHtml(members, { active = '', open = false, scope = 'de l’équipe' } = {}) {
  const withObj = members.filter(m => m.objectifs.length), all = withObj.flatMap(m => m.objectifs), c = statusCounts(all), total = all.length;
  const seg = STATUTS.filter(s => c[s]).map(s => `<b style="width:${(100 * c[s] / total).toFixed(2)}%;background:${STATUT_COLORS[s]}" title="${s} : ${c[s]}"></b>`).join('');
  const legend = STATUTS.map(s => `<button type="button" class="og-status-chip" data-og-status="${s}" aria-pressed="${active === s}" ${c[s] ? '' : 'disabled'}><i style="background:${STATUT_COLORS[s]}"></i>${s} <strong>${c[s]}</strong></button>`).join('');
  return `<section class="card og-status-band${open ? ' active' : ''}"><div class="og-status-head"><strong>Objectifs ${esc(scope)} par statut</strong><span class="muted small">${total} objectif${total > 1 ? 's' : ''} · ${withObj.length} collaborateur${withObj.length > 1 ? 's' : ''}</span></div>
    <span class="og-status-bar" role="img" aria-label="${STATUTS.map(s => `${s} ${c[s]}`).join(', ')}">${seg}</span>
    <span class="og-status-legend">${legend}${active ? `<button type="button" class="text-button" data-og-status="">Tout afficher</button>` : ''}</span>
    ${total ? `<button type="button" class="ep-kpi-link" data-ep-kpi="statuts" aria-expanded="${open}">Voir le détail ${scope === 'de l’équipe' ? 'par collaborateur' : 'par service'} ${open ? '▴' : '→'}</button>` : ''}</section>`;
}

/** Comportements communs des lignes : déplier, historique, formulaire de mise à jour. */
export function bindToggles(root, open, rerender) {
  root.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => { const id = b.closest('[data-person]').dataset.person; open.has(id) ? open.delete(id) : open.add(id); rerender(); });
  root.querySelectorAll('[data-history]').forEach(b => b.onclick = () => { const h = b.closest('.og-obj').querySelector('.og-history'); h.hidden = !h.hidden; b.setAttribute('aria-expanded', String(!h.hidden)); });
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { const edit = b.closest('.og-obj').querySelector('.og-edit'); edit.hidden = !edit.hidden; if (!edit.hidden) edit.querySelector('select').focus(); });
}

/** Export CSV (séparateur « ; », UTF-8 avec BOM pour Excel). */
export function downloadCsv(filename, head, lines) {
  const cell = v => { const t = String(v ?? ''); return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const csv = '﻿' + [head, ...lines].map(l => l.map(cell).join(';')).join('\r\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: filename });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
