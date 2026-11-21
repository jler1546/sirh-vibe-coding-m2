import { renderNavigation } from './navigation.js';
import { STATUT_LABEL, bilanTitle } from './entretiens-labels.js';

const response = await fetch('/api/core/context');
if (response.status === 401) window.location.replace('index.html');
if (!response.ok) throw new Error('Session indisponible');
const context = await response.json();
renderNavigation('performance', context.role, context);

const entretienId = new URLSearchParams(location.search).get('id');
const form = document.querySelector('#entretien-form');
const errorBox = document.querySelector('#entretien-error');
const saveButton = document.querySelector('#save-button');
const signButton = document.querySelector('#sign-button');
const approveCheck = document.querySelector('#approve-check');
const STATUS_TEXT = STATUT_LABEL;

const showError = message => {
  errorBox.textContent = message;
  errorBox.hidden = false;
};

async function call(path, body) {
  const result = await fetch(path, body === undefined
    ? undefined
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await result.json().catch(() => null);
  if (!result.ok) throw new Error(data?.error || 'Action impossible pour le moment.');
  return data;
}

const text = (value, fallback = 'Non renseigné') => value || fallback;

function renderCompetences(competences, editable) {
  const container = document.querySelector('#competences');
  container.replaceChildren(...competences.map(item => {
    const row = document.createElement('div');
    row.className = 'entretien-competence';
    const name = document.createElement('strong');
    name.textContent = item.competence;
    const note = document.createElement('span');
    note.className = 'badge';
    note.textContent = item.note ? `Note ${item.note} / 5` : 'Non évaluée';
    const manager = document.createElement('p');
    manager.className = 'entretien-readonly';
    manager.textContent = text(item.commentaire_manager, 'Pas de commentaire du manager.');
    const label = document.createElement('label');
    label.className = 'entretien-field';
    const caption = document.createElement('span');
    caption.className = 'entretien-label';
    caption.textContent = 'Votre commentaire';
    const field = document.createElement('textarea');
    field.rows = 2;
    field.maxLength = 2000;
    field.dataset.competenceId = item.id;
    field.value = item.commentaire_collaborateur || '';
    field.readOnly = !editable;
    label.append(caption, field);
    row.append(name, note, manager, label);
    return row;
  }));
}

function renderObjectifs(objectifs) {
  const container = document.querySelector('#objectifs');
  const total = objectifs.reduce((sum, item) => sum + item.poids, 0);
  const items = objectifs.map(item => {
    const block = document.createElement('div');
    block.className = 'entretien-competence';
    const title = document.createElement('strong');
    title.textContent = item.libelle;
    const details = document.createElement('p');
    details.className = 'entretien-readonly';
    const echeance = item.echeance ? new Date(item.echeance).toLocaleDateString('fr-FR') : 'Sans échéance';
    details.textContent = `Indicateur : ${text(item.indicateur)} · Échéance : ${echeance} · Poids : ${item.poids} %`;
    block.append(title, details);
    return block;
  });
  const sum = document.createElement('p');
  sum.className = 'entretien-hint';
  sum.textContent = objectifs.length ? `Total des poids : ${total} %` : 'Aucun objectif renseigné.';
  container.replaceChildren(...items, sum);
}

function renderSignature(entretien) {
  const zone = document.querySelector('#signature-zone');
  const hint = document.querySelector('#signature-hint');
  zone.hidden = entretien.statut === 'En cours' && !entretien.approuve_par_collaborateur;
  approveCheck.checked = entretien.approuve_par_collaborateur;
  approveCheck.disabled = entretien.approuve_par_collaborateur || entretien.statut !== 'Soumis';
  signButton.disabled = true;
  signButton.hidden = entretien.approuve_par_collaborateur;
  const parts = [];
  if (entretien.approuve_par_collaborateur) parts.push('Vous avez approuvé cet entretien.');
  parts.push(entretien.finalise_par_manager ? 'Finalisé par votre manager.' : 'Pas encore finalisé par votre manager.');
  hint.textContent = parts.join(' ');
}

function renderDetail({ entretien, competences, objectifs, editable: rights, pdf }) {
  const editable = Boolean(rights?.collaborateur);
  document.querySelector('#bilan-title').textContent = `1. ${bilanTitle(entretien.type)}`;
  document.querySelector('#entretien-title').textContent = `Entretien ${entretien.type.toLowerCase()} ${entretien.annee}`;
  document.querySelector('#entretien-status').textContent = `Statut : ${STATUS_TEXT[entretien.statut] ?? entretien.statut}`;
  document.querySelector('#bilan-manager').textContent = text(entretien.bilan_manager, 'Pas encore rédigé par votre manager.');
  const bilan = form.elements.bilan_collaborateur;
  bilan.value = entretien.bilan_collaborateur || '';
  bilan.readOnly = !editable;
  const souhaits = form.elements.souhaits_evolution;
  souhaits.value = entretien.souhaits_evolution || '';
  souhaits.readOnly = !editable;
  document.querySelector('#evaluation-globale').textContent = entretien.type === 'Professionnel' ? 'Sans objet pour un entretien professionnel.' : text(entretien.evaluation_globale, 'Pas encore renseignée.');
  const comment = form.elements.commentaire_collaborateur;
  comment.value = entretien.commentaire_collaborateur || '';
  comment.readOnly = !editable;
  const pdfLink = document.querySelector('#pdf-link');
  pdfLink.hidden = !pdf;
  pdfLink.href = `/api/ep/pdf?id=${encodeURIComponent(entretien.id)}`;
  const locked = entretien.approuve_par_collaborateur && entretien.statut === 'Soumis';
  const hint = document.querySelector('#save-hint');
  const banner = document.querySelector('#lock-banner');
  banner.hidden = !locked;
  hint.classList.toggle('entretien-locked', locked);
  hint.innerHTML = banner.innerHTML = locked
    ? `<strong>✓ Vous avez approuvé votre entretien le ${new Date(String(entretien.date_approbation_collaborateur).slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}.</strong> Vos sections sont désormais <strong>verrouillées</strong> 🔒 : ce que vous avez approuvé ne peut plus changer. Il reste à votre manager à cocher « Finalisé par le manager » ; l’entretien sera alors signé et le PDF disponible. Besoin de corriger ? Demandez à votre manager de <strong>rouvrir l’entretien</strong>.`
    : editable ? 'Vos sections 1, 4 et vos commentaires sont modifiables jusqu’à votre approbation (« Vu et approuvé »).'
    : entretien.statut === 'Signé' ? 'Cet entretien est signé et ne peut plus être modifié.' : 'Vos sections ne sont pas modifiables à cette étape.';
  saveButton.hidden = !editable;
  renderCompetences(competences, editable);
  renderObjectifs(objectifs);
  renderSignature(entretien);
  form.hidden = false;
}

async function loadDetail() {
  if (!entretienId) return showError('Entretien introuvable.');
  try {
    const detail = await call(`/api/entretiens/detail?id=${encodeURIComponent(entretienId)}`);
    renderDetail(detail);
  } catch (error) {
    showError(error.message);
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  saveButton.disabled = true;
  errorBox.hidden = true;
  try {
    const competences = [...form.querySelectorAll('[data-competence-id]')].map(field => ({
      id: field.dataset.competenceId,
      commentaire_collaborateur: field.value
    }));
    const detail = await call('/api/entretiens/save', {
      id: entretienId,
      bilan_collaborateur: form.elements.bilan_collaborateur.value,
      souhaits_evolution: form.elements.souhaits_evolution.value,
      commentaire_collaborateur: form.elements.commentaire_collaborateur.value,
      competences
    });
    renderDetail(detail);
    document.querySelector('#save-hint').textContent = 'Modifications enregistrées.';
  } catch (error) {
    showError(error.message);
  } finally {
    saveButton.disabled = false;
  }
});

approveCheck.addEventListener('change', () => {
  signButton.disabled = !approveCheck.checked;
});

signButton.addEventListener('click', async () => {
  signButton.disabled = true;
  errorBox.hidden = true;
  try {
    renderDetail(await call('/api/entretiens/sign', { id: entretienId }));
  } catch (error) {
    showError(error.message);
    signButton.disabled = !approveCheck.checked;
  }
});

loadDetail();
