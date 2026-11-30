// entretien.js — Écran de l'entretien côté collaborateur (maquette AP) : en-tête « qui / quand / ce qu'on attend de vous »,
// frise, sommaire avec l'état des sections, suivi des modifications non enregistrées (+ alerte en quittant la page),
// compétences compactes, section 3 « sans objet » hors entretien annuel, approbation « Enregistrer et approuver ».
import { renderNavigation } from './navigation.js';
import { STATUT_LABEL, bilanTitle } from './entretiens-labels.js';

const response = await fetch('/api/core/context?scope=session');
if (response.status === 401) window.location.replace('index.html');
if (!response.ok) throw new Error('Session indisponible');
const context = await response.json();
renderNavigation(context.role === 'COLLABORATEUR' ? 'performance-collab' : 'performance', context.role, context);
if (['MANAGER', 'RH_ADMIN'].includes(context.role)) { const back = document.querySelector('a.text-button[href="entretiens.html"]'); if (back) back.textContent = '← Mon entretien et mes objectifs'; }

const $ = s => document.querySelector(s);
const entretienId = new URLSearchParams(location.search).get('id');
const form = $('#entretien-form');
const errorBox = $('#entretien-error');
const saveButton = $('#save-button');
const signButton = $('#sign-button');
const approveCheck = $('#approve-check');
const EVALS = ['Insuffisant', 'À améliorer', 'Atteint', 'Dépasse les attentes', 'Exceptionnel'];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const tag = (text, tone = 'grey') => `<span class="cx-tag ${tone}">${esc(text)}</span>`;
const dots = n => `<span class="cx-dots" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i class="${n && i <= n ? (n <= 2 ? 'on low' : 'on') : ''}"></i>`).join('')}</span>`;

let current = null, editable = false, saved = {};
const openComments = new Set();

const showError = message => { errorBox.textContent = message; errorBox.hidden = false; };
async function call(path, body) {
  const result = await fetch(path, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await result.json().catch(() => null);
  if (!result.ok) throw new Error(data?.error || 'Action impossible pour le moment.');
  return data;
}

// ---------------------------------------------------------------- suivi des modifications
const fields = () => [...form.querySelectorAll('textarea[name], textarea[data-competence-id]')];
const keyOf = f => f.name || `c:${f.dataset.competenceId}`;
const snapshot = () => Object.fromEntries(fields().map(f => [keyOf(f), f.value]));
const changes = () => fields().filter(f => (saved[keyOf(f)] ?? '') !== f.value);
function refreshSaveState() {
  const n = editable ? changes().length : 0;
  $('#save-state').innerHTML = n ? `<span class="ap-dirty">● ${n} modification${n > 1 ? 's' : ''} non enregistrée${n > 1 ? 's' : ''}</span>` : '<span class="muted">✓ Toutes les modifications sont enregistrées</span>';
  saveButton.disabled = !n;
  const unsaved = $('#sign-unsaved');
  unsaved.hidden = !n;
  unsaved.innerHTML = n ? `${n} modification${n > 1 ? 's' : ''} non enregistrée${n > 1 ? 's' : ''} : elle${n > 1 ? 's seront enregistrées' : ' sera enregistrée'} <strong>avec votre approbation</strong>.` : '';
  signButton.textContent = n ? 'Enregistrer et approuver' : 'Approuver';
  renderSummary();
}
window.addEventListener('beforeunload', event => { if (editable && changes().length) { event.preventDefault(); event.returnValue = ''; } });

// ---------------------------------------------------------------- rendu
function frise(e) {
  const steps = [['Brouillon', 'À préparer'], ['En cours', 'En rédaction'], ['Soumis', e.approuve_par_collaborateur ? 'Approuvé · finalisation' : 'En attente de votre approbation'], ['Signé', 'Signé']];
  const cur = steps.findIndex(([s]) => s === e.statut);
  return `<ol class="cx-frise">${steps.map(([, l], i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}"><i></i><span>${esc(l)}</span></li>`).join('')}</ol>`;
}
function badge(e) {
  if (e.statut === 'Signé') return tag(`Signé le ${fmt(e.date_signature)}`, 'good');
  if (e.statut === 'Soumis') return e.approuve_par_collaborateur ? tag('Approuvé · en attente de la finalisation du manager', 'grey') : tag('À vous : relire, commenter si besoin, puis approuver', 'info');
  if (e.statut === 'En cours') return tag('Votre manager rédige · vous pouvez compléter vos sections', 'warn');
  return tag('Préparation : votre manager n’a pas encore commencé', 'info');
}
function renderCompetences(competences) {
  $('#competences-hint').hidden = !competences.length;
  $('#competences').innerHTML = competences.map(c => {
    const open = editable && (openComments.has(c.id) || c.commentaire_collaborateur);
    const toggle = editable ? `<button type="button" class="text-button" data-toggle-comment="${esc(c.id)}">${open ? '✎ Votre commentaire ▴' : '+ Commenter'}</button>` : '';
    return `<div class="ap-comp"><div class="ap-comp-row"><strong>${esc(c.competence)}</strong><span>${c.note ? `${dots(c.note)} <b>${c.note}/5</b>` : '<span class="muted">Pas encore notée</span>'}</span>
      <span class="muted">${c.commentaire_manager ? `« ${esc(c.commentaire_manager)} »` : ''}</span>${toggle}</div>
      ${editable ? `<div class="ap-comp-comment" ${open ? '' : 'hidden'}><textarea rows="2" maxlength="2000" data-competence-id="${esc(c.id)}" aria-label="Votre commentaire sur ${esc(c.competence)}">${esc(c.commentaire_collaborateur || '')}</textarea></div>`
        : c.commentaire_collaborateur ? `<p class="ap-comp-text">Votre commentaire : « ${esc(c.commentaire_collaborateur)} »</p>` : ''}</div>`;
  }).join('') || '<p class="muted">Aucune compétence à évaluer.</p>';
  $('#competences').querySelectorAll('[data-toggle-comment]').forEach(b => b.onclick = () => {
    const box = b.closest('.ap-comp').querySelector('.ap-comp-comment');
    box.hidden = !box.hidden; b.textContent = box.hidden ? '+ Commenter' : '✎ Votre commentaire ▴';
    if (!box.hidden) { openComments.add(b.dataset.toggleComment); box.querySelector('textarea').focus(); }
  });
}
function renderObjectifs(e, objectifs) {
  if (e.type !== 'Annuel') {
    $('#objectifs').innerHTML = `<p class="muted">Sans objet pour un entretien ${e.type === 'Mi-année' ? 'de mi-année' : e.type.toLowerCase()} : vos objectifs ${e.annee} restent ceux fixés lors de l’entretien annuel ${e.annee - 1}. <a href="entretiens.html#objectifs">Voir et mettre à jour mes objectifs ${e.annee} →</a></p>`;
    return;
  }
  const total = objectifs.reduce((s, o) => s + Number(o.poids || 0), 0);
  $('#objectifs').innerHTML = objectifs.length ? `<p class="muted small">Objectifs ${e.annee + 1} proposés par votre manager (définitifs à la signature)</p><div class="table-scroll"><table class="cx-table"><thead><tr><th>Objectif</th><th>Indicateur de mesure</th><th>Échéance</th><th>Poids</th></tr></thead><tbody>
    ${objectifs.map(o => `<tr><td><strong>${esc(o.libelle)}</strong></td><td>${esc(o.indicateur || '—')}</td><td>${esc(fmt(o.echeance) || '—')}</td><td>${esc(o.poids)}\u202F%</td></tr>`).join('')}</tbody></table></div><p class="muted small">Total des poids : ${total}\u202F%</p>`
    : '<p class="muted">Votre manager n’a pas encore proposé d’objectifs.</p>';
}
function renderEvaluation(e) {
  $('#evaluation-globale').innerHTML = e.type === 'Professionnel' ? '<p class="muted">Sans objet pour un entretien professionnel.</p>'
    : `<div class="ap-scale">${EVALS.map(v => `<span class="${v === e.evaluation_globale ? 'on' : ''}">${v === e.evaluation_globale ? '● ' : ''}${esc(v)}</span>`).join('')}</div>${e.evaluation_globale ? '' : '<p class="muted small">Pas encore renseignée par votre manager.</p>'}`;
}
function renderSummary() {
  if (!current) return;
  const e = current.entretien, f = n => form.elements[n]?.value?.trim();
  const comments = fields().filter(x => x.dataset.competenceId && x.value.trim()).length || current.competences.filter(c => c.commentaire_collaborateur).length;
  const st = (ok, todo) => ok ? ['✓', 'good'] : editable ? [todo, 'warn'] : ['—', 'grey'];
  const rows = [
    ['section-1', `1. ${bilanTitle(e.type).replace('Bilan de l’année écoulée', 'Bilan')}`, ...st(f('bilan_collaborateur'), 'à compléter')],
    ['section-2', '2. Compétences', comments ? `${comments} commentaire${comments > 1 ? 's' : ''}` : (editable ? 'facultatif' : '—'), comments ? 'warn' : 'grey'],
    ['section-3', '3. Objectifs', e.type === 'Annuel' ? (current.objectifs.length ? `${current.objectifs.length} proposé${current.objectifs.length > 1 ? 's' : ''}` : 'pas encore') : 'sans objet', 'grey'],
    ['section-4', '4. Souhaits', ...st(f('souhaits_evolution'), 'à compléter')],
    ['section-5', '5. Évaluation', e.evaluation_globale || (e.type === 'Professionnel' ? 'sans objet' : '—'), 'grey'],
    ['section-sign', 'Approbation', e.approuve_par_collaborateur ? `✓ ${fmt(e.date_approbation_collaborateur)}` : e.statut === 'Soumis' ? 'à faire' : '—', e.approuve_par_collaborateur ? 'good' : e.statut === 'Soumis' ? 'info' : 'grey']
  ];
  $('#summary').innerHTML = rows.map(([id, label, state, tone]) => `<a href="#${id}" class="ap-sum-row"><span>${esc(label)}</span><span class="ap-sum-${tone}">${esc(state)}</span></a>`).join('');
  for (const [n, ok] of [['1', f('bilan_collaborateur')], ['4', f('souhaits_evolution')]]) $(`[data-state="${n}"]`).innerHTML = ok ? tag('Complété', 'good') : editable ? tag('À compléter', 'warn') : '';
  $('[data-state="2"]').innerHTML = editable ? tag('Commentaires facultatifs', 'grey') : '';
  $('[data-state="3"]').innerHTML = e.type === 'Annuel' ? '' : tag('Sans objet', 'grey');
  $('[data-state="5"]').innerHTML = editable ? tag('Commentaire facultatif', 'grey') : '';
}

function renderDetail(detail) {
  current = detail;
  const { entretien: e, competences, objectifs, editable: rights, pdf } = detail;
  editable = Boolean(rights?.collaborateur);
  const typeLabel = e.type === 'Mi-année' ? 'mi-année' : e.type.toLowerCase();
  $('#entretien-title').textContent = `Entretien ${typeLabel} ${e.annee}`;
  $('#entretien-sub').textContent = [`Conduit par ${detail.evaluateur?.nom || 'votre manager'}`, e.date_entretien ? `tenu le ${fmt(e.date_entretien)}` : e.date_prevue ? `prévu le ${fmt(e.date_prevue)}` : '', e.date_soumission ? `soumis le ${fmt(e.date_soumission)}` : ''].filter(Boolean).join(' · ');
  $('#entretien-status').textContent = `Statut : ${STATUT_LABEL[e.statut] ?? e.statut}`;
  $('#entretien-badge').innerHTML = badge(e);
  $('#frise').innerHTML = frise(e); $('#frise').hidden = false;
  $('#bilan-title').textContent = `1. ${bilanTitle(e.type)}`;
  $('#bilan-manager').textContent = e.bilan_manager || (e.statut === 'Brouillon' ? 'Votre manager n’a pas encore rédigé son bilan.' : 'Pas encore rédigé par votre manager.');
  for (const name of ['bilan_collaborateur', 'souhaits_evolution', 'commentaire_collaborateur']) { form.elements[name].value = e[name] || ''; form.elements[name].readOnly = !editable; }
  const pdfLink = $('#pdf-link');
  pdfLink.hidden = !pdf; pdfLink.href = `/api/ep/pdf?id=${encodeURIComponent(e.id)}`;
  const prep = $('#prep-banner');
  prep.hidden = e.statut !== 'Brouillon';
  prep.innerHTML = '<strong>Préparation de votre entretien.</strong> Votre manager ne l’a pas encore commencé : vous pouvez déjà préparer votre bilan (section 1) et vos souhaits d’évolution (section 4). Ils seront repris dans l’entretien.';
  const locked = e.approuve_par_collaborateur && e.statut === 'Soumis';
  const banner = $('#lock-banner'), hint = $('#save-hint');
  banner.hidden = !locked;
  hint.classList.toggle('entretien-locked', locked);
  hint.innerHTML = banner.innerHTML = locked
    ? `<strong>✓ Vous avez approuvé votre entretien le ${esc(fmt(e.date_approbation_collaborateur))}.</strong> Vos sections sont désormais <strong>verrouillées</strong> 🔒 : ce que vous avez approuvé ne peut plus changer. Il reste à votre manager à cocher « Finalisé par le manager » ; l’entretien sera alors signé et le PDF disponible. Besoin de corriger ? Demandez à votre manager de <strong>rouvrir l’entretien</strong>.`
    : editable ? 'Vos sections 1, 4 et vos commentaires sont modifiables jusqu’à votre approbation (« Vu et approuvé »).'
    : e.statut === 'Signé' ? 'Cet entretien est signé et ne peut plus être modifié.' : 'Vos sections ne sont pas modifiables à cette étape.';
  renderCompetences(competences);
  renderObjectifs(e, objectifs);
  renderEvaluation(e);
  const canSign = Boolean(rights?.approuver);
  $('#section-sign').hidden = !canSign;
  approveCheck.checked = false; approveCheck.disabled = !canSign; signButton.disabled = true;
  $('#signature-hint').textContent = `Ensuite : ${detail.evaluateur?.nom || 'votre manager'} coche « Finalisé par le manager » → entretien signé, PDF disponible.`;
  $('#save-box').hidden = !editable;
  $('#ap-side').hidden = false;
  form.hidden = false;
  saved = snapshot();
  refreshSaveState();
}

async function save() {
  const detail = await call('/api/entretiens/save', {
    id: entretienId,
    bilan_collaborateur: form.elements.bilan_collaborateur.value,
    souhaits_evolution: form.elements.souhaits_evolution.value,
    commentaire_collaborateur: form.elements.commentaire_collaborateur.value,
    competences: [...form.querySelectorAll('[data-competence-id]')].map(f => ({ id: f.dataset.competenceId, commentaire_collaborateur: f.value }))
  });
  renderDetail(detail);
  return detail;
}

async function loadDetail() {
  if (!entretienId) return showError('Entretien introuvable.');
  try {
    renderDetail(await call(`/api/entretiens/detail?id=${encodeURIComponent(entretienId)}`));
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  } catch (error) { showError(error.message); }
}

form.addEventListener('input', refreshSaveState);
form.addEventListener('submit', event => event.preventDefault());
saveButton.addEventListener('click', async () => {
  saveButton.disabled = true; errorBox.hidden = true;
  try { await save(); $('#save-state').innerHTML = '<span class="ap-saved">✓ Modifications enregistrées</span>'; }
  catch (error) { showError(error.message); refreshSaveState(); }
});
approveCheck.addEventListener('change', () => { signButton.disabled = !approveCheck.checked; });
// « Enregistrer et approuver » : les modifications en cours sont enregistrées avant l'approbation (plus de commentaire perdu).
signButton.addEventListener('click', async () => {
  signButton.disabled = true; errorBox.hidden = true;
  try {
    if (editable && changes().length) await save();
    renderDetail(await call('/api/entretiens/sign', { id: entretienId }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) { showError(error.message); signButton.disabled = !approveCheck.checked; }
});

loadDetail();
