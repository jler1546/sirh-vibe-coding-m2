// entretien-manager.js — Formulaire d'entretien côté évaluateur (CDC §7.2 et §7.3).
import { renderNavigation } from './navigation.js';
import { STATUT_LABEL, bilanTitle } from './entretiens-labels.js';
import { simulatedRelance, rememberSimulatedRelance } from './relance-demo.js';

const $ = id => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id');
const form = $('m-form');
const EVALS = ['Insuffisant', 'À améliorer', 'Atteint', 'Dépasse les attentes', 'Exceptionnel'];
const STEPS = ['Brouillon', 'En cours', 'Soumis', 'Signé'];
const STEP_LABEL = STATUT_LABEL;
let current = null;

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => d ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';
const show = (box, message, tone) => { const el = $(box); el.textContent = message; el.hidden = !message; if (tone) el.className = `alert-banner ${tone}`; };

async function call(path, body) {
  const res = await fetch(path, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Action impossible pour le moment.');
  return data;
}

// ---------------------------------------------------------------- objectifs
function objectiveRow(o = {}, editable = true) {
  const row = document.createElement('div');
  row.className = 'ep-objectif';
  row.innerHTML = `<span class="ep-objectif-num"></span>
    <label><span class="entretien-label">Objectif</span><input data-k="libelle" maxlength="300" value="${esc(o.libelle)}" placeholder="Ex. Réduire le délai de traitement"></label>
    <label><span class="entretien-label">Indicateur de mesure</span><input data-k="indicateur" maxlength="300" value="${esc(o.indicateur)}" placeholder="Ex. Délai moyen < 48 h"></label>
    <label><span class="entretien-label">Échéance</span><input data-k="echeance" type="date" value="${esc(o.echeance)}"></label>
    <label><span class="entretien-label">Poids %</span><input data-k="poids" type="number" min="0" max="100" step="5" value="${esc(o.poids ?? '')}"></label>
    <button type="button" class="icon-button ep-remove" aria-label="Retirer l’objectif" title="Retirer">✕</button>`;
  row.querySelectorAll('input').forEach(i => { i.disabled = !editable; i.addEventListener('input', updateTotal); });
  row.querySelector('.ep-remove').hidden = !editable;
  row.querySelector('.ep-remove').onclick = () => { row.remove(); renumber(); updateTotal(); };
  return row;
}
function renumber() {
  [...$('m-objectifs').children].forEach((row, i) => { row.querySelector('.ep-objectif-num').textContent = i + 1; });
  $('m-add-objectif').disabled = $('m-objectifs').children.length >= 5 || !current?.editable.manager;
}
function objectivesValue() {
  return [...$('m-objectifs').children].map(row => Object.fromEntries([...row.querySelectorAll('input')].map(i => [i.dataset.k, i.dataset.k === 'poids' ? Number(i.value || 0) : i.value.trim()])));
}
function updateTotal() {
  const list = objectivesValue(), total = list.reduce((s, o) => s + o.poids, 0);
  const ok = total === 100 && list.length >= 3 && list.length <= 5;
  $('m-total').textContent = `${list.length} objectif${list.length > 1 ? 's' : ''} · total des poids : ${total}\u202F%`;
  $('m-total').className = ok ? 'ep-ok' : 'ep-ko';
}

// ---------------------------------------------------------------- rendu
function render(d) {
  current = d;
  const e = d.entretien, editable = d.editable.manager;
  $('m-bilan-title').textContent = `1. ${bilanTitle(e.type)}`;
  $('m-title').textContent = `${d.collaborateur.nom} — ${d.campagne?.nom || `Entretien ${e.type.toLowerCase()} ${e.annee}`}`;
  $('m-sub').textContent = `${d.collaborateur.poste || 'Collaborateur'} · Évaluateur : ${d.evaluateur.nom}`;
  $('m-status').innerHTML = `<span class="interview-status ${{ 'Brouillon': 'status-prepare', 'En cours': 'status-progress', 'Soumis': 'status-planned', 'Signé': 'status-done' }[e.statut]}">${esc(STEP_LABEL[e.statut])}</span>`;
  const pdf = $('m-pdf'); pdf.hidden = !d.pdf; pdf.href = `/api/ep/pdf?id=${encodeURIComponent(e.id)}`;
  const idx = STEPS.indexOf(e.statut);
  $('m-steps').innerHTML = STEPS.map((s, i) => `<li class="${i < idx ? 'done' : i === idx ? 'active' : ''}">${STEP_LABEL[s]}</li>`).join('');

  form.elements.date_prevue.value = e.date_prevue || '';
  form.elements.date_entretien.value = e.date_entretien || '';
  form.elements.bilan_manager.value = e.bilan_manager || '';
  for (const name of ['date_prevue', 'date_entretien', 'bilan_manager']) form.elements[name].disabled = !editable;
  $('m-bilan-collab').textContent = e.bilan_collaborateur || 'Pas encore rédigé par le collaborateur.';
  $('m-souhaits').textContent = e.souhaits_evolution || 'Pas encore renseignés par le collaborateur.';
  $('m-comment-collab').textContent = e.commentaire_collaborateur || 'Aucun commentaire.';

  $('m-competences').replaceChildren(...d.competences.map(c => {
    const row = document.createElement('div');
    row.className = 'entretien-competence ep-competence';
    row.dataset.id = c.id;
    row.innerHTML = `<strong>${esc(c.competence)}</strong>
      <div class="ep-notes" role="radiogroup" aria-label="Note ${esc(c.competence)}">${[1, 2, 3, 4, 5].map(n => `<label class="ep-note"><input type="radio" name="note-${esc(c.id)}" value="${n}" ${c.note === n ? 'checked' : ''} ${editable ? '' : 'disabled'}><span>${n}</span></label>`).join('')}</div>
      <label class="entretien-field"><span class="entretien-label">Commentaire du manager</span><textarea rows="2" maxlength="2000" ${editable ? '' : 'disabled'}>${esc(c.commentaire_manager)}</textarea></label>
      ${c.commentaire_collaborateur ? `<p class="entretien-readonly"><em>Commentaire du collaborateur :</em> ${esc(c.commentaire_collaborateur)}</p>` : ''}`;
    return row;
  }));
  if (!d.competences.length) $('m-competences').innerHTML = '<p class="muted small">Aucune compétence clé renseignée sur la fiche du collaborateur.</p>';

  const annual = e.type === 'Annuel';
  $('m-objectifs-section').hidden = !annual;
  $('m-objectifs').replaceChildren(...d.objectifs.map(o => objectiveRow(o, editable)));
  if (annual && editable && !d.objectifs.length) for (let i = 0; i < 3; i++) $('m-objectifs').append(objectiveRow({}, true));
  renumber(); updateTotal();

  $('m-eval-section').querySelector('h2').textContent = e.type === 'Professionnel' ? '5. Évaluation globale (sans objet pour un entretien professionnel)' : '5. Évaluation globale *';
  $('m-eval').hidden = e.type === 'Professionnel';
  $('m-eval').innerHTML = EVALS.map(v => `<label class="ep-eval-option"><input type="radio" name="evaluation_globale" value="${esc(v)}" ${e.evaluation_globale === v ? 'checked' : ''} ${editable ? '' : 'disabled'}><span>${esc(v)}</span></label>`).join('');

  $('m-edit-actions').hidden = !editable;
  $('m-signature').hidden = !['Soumis', 'Signé'].includes(e.statut);
  $('m-approve-state').textContent = e.approuve_par_collaborateur ? `☑ Vu et approuvé par le collaborateur le ${fmt(e.date_approbation_collaborateur)}` : '☐ En attente de l’approbation du collaborateur (« Vu et approuvé »)';
  const check = $('m-finalize-check');
  check.checked = e.finalise_par_manager; check.disabled = !d.editable.finaliser;
  $('m-finalize').hidden = !d.editable.finaliser; $('m-finalize').disabled = true;
  $('m-reopen-zone').hidden = !d.editable.rouvrir;
  // Relance du collaborateur qui n'a pas encore signé : il reçoit une notification et sa tâche « signer » devient urgente.
  const relance = { ...(d.relance || {}) };
  const simulated = simulatedRelance(`ep:${d.entretien.id}`);
  if (simulated && simulated > (relance.derniere || '')) relance.derniere = simulated;
  const relancedToday = (relance.derniere || '').slice(0, 10) === new Date().toISOString().slice(0, 10);
  $('m-relance-zone').hidden = !relance.possible;
  $('m-relance-state').textContent = relance.derniere ? `Dernière relance le ${fmt(relance.derniere)}.` : 'Le collaborateur n’a pas encore été relancé.';
  $('m-relance').disabled = relancedToday;
  $('m-relance').title = relancedToday ? 'Déjà relancé aujourd’hui' : '';
  $('m-sign-hint').textContent = e.statut === 'Signé' ? `Entretien signé le ${fmt(e.date_signature)} : il n’est plus modifiable. Le compte rendu PDF est disponible.`
    : e.finalise_par_manager ? 'Vous avez finalisé l’entretien. Il sera signé dès l’approbation du collaborateur.'
    : 'Une fois les deux cases cochées, l’entretien passe en « Signé » et n’est plus modifiable.';
  form.hidden = false;
}

function payload(soumettre) {
  const evaluation = form.querySelector('input[name="evaluation_globale"]:checked')?.value || '';
  return {
    id, soumettre,
    date_prevue: form.elements.date_prevue.value, date_entretien: form.elements.date_entretien.value,
    bilan_manager: form.elements.bilan_manager.value, evaluation_globale: evaluation,
    competences: [...document.querySelectorAll('.ep-competence')].map(row => ({ id: row.dataset.id, note: Number(row.querySelector('input[type=radio]:checked')?.value) || null, commentaire_manager: row.querySelector('textarea').value })),
    ...(current.entretien.type === 'Annuel' ? { objectifs: objectivesValue().filter(o => o.libelle || o.indicateur || o.echeance || o.poids) } : {})
  };
}

async function save(soumettre) {
  show('m-error', ''); show('m-ok', '');
  if (soumettre && !confirm('Soumettre l’entretien au collaborateur ? Vous ne pourrez plus modifier vos sections ensuite.')) return;
  for (const b of [$('m-save'), $('m-submit')]) b.disabled = true;
  try {
    render(await call('/api/ep/manager/save', payload(soumettre)));
    show('m-ok', soumettre ? 'Entretien soumis : le collaborateur a été notifié.' : 'Brouillon enregistré.', 'orange');
    scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) {
    show('m-error', error.message, 'red');
    scrollTo({ top: 0, behavior: 'smooth' });
    if (/Brouillon enregistré/.test(error.message)) render(await call(`/api/ep/entretien?id=${encodeURIComponent(id)}`));
  } finally { for (const b of [$('m-save'), $('m-submit')]) b.disabled = false; }
}

$('m-add-objectif').onclick = () => { $('m-objectifs').append(objectiveRow({}, true)); renumber(); updateTotal(); };
$('m-save').onclick = () => save(false);
$('m-submit').onclick = () => save(true);
$('m-relance').onclick = async () => {
  show('m-error', ''); show('m-ok', '');
  $('m-relance').disabled = true;
  try {
    const result = await call('/api/ep/manager/relance', { id });
    if (result.simulated) rememberSimulatedRelance(`ep:${id}`, result.relance?.derniere);
    render(result);
    show('m-ok', result.simulated ? 'Relance simulée (démonstration : rien n’est envoyé au collaborateur).' : 'Relance envoyée : le collaborateur a été prévenu qu’il doit signer son entretien.', 'orange');
  }
  catch (error) { show('m-error', error.message, 'red'); $('m-relance').disabled = false; }
};
$('m-finalize-check').onchange = () => { $('m-finalize').disabled = !$('m-finalize-check').checked; };
$('m-reopen').onclick = async () => {
  if (!confirm('Rouvrir l’entretien ? Il repassera « En rédaction » et les validations (collaborateur et manager) seront retirées.')) return;
  show('m-error', '');
  try { render(await call('/api/ep/manager/reopen', { id })); show('m-ok', 'Entretien rouvert : vous pouvez le corriger puis le soumettre à nouveau. Le collaborateur a été prévenu.', 'orange'); }
  catch (error) { show('m-error', error.message, 'red'); }
};
$('m-finalize').onclick = async () => {
  show('m-error', '');
  try { render(await call('/api/ep/manager/finalize', { id })); show('m-ok', current.entretien.statut === 'Signé' ? 'Entretien signé. Le compte rendu PDF est disponible.' : 'Finalisation enregistrée.', 'orange'); }
  catch (error) { show('m-error', error.message, 'red'); }
};

try {
  const ctx = await fetch('/api/core/context?scope=session');
  if (ctx.status === 401) location.replace('index.html');
  const context = await ctx.json();
  renderNavigation('performance', context.role, context);
  if (!id) throw new Error('Entretien introuvable.');
  render(await call(`/api/ep/entretien?id=${encodeURIComponent(id)}`));
} catch (error) { show('m-error', error.message, 'red'); }
