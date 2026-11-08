import { renderNavigation } from './navigation.js';

const response = await fetch('/api/core/context');
if (response.status === 401) window.location.replace('index.html');
if (!response.ok) throw new Error('Session indisponible');
const context = await response.json();
renderNavigation('performance', context.role, context);

const list = document.querySelector('#entretiens-list');
const showError = message => {
  const box = document.querySelector('#list-error');
  box.textContent = message;
  box.hidden = false;
};

function entretienCard({ id, type, annee, statut, nouveau, date_soumission }) {
  const card = document.createElement('a');
  card.className = 'card entretien-card';
  card.href = `entretien.html?id=${encodeURIComponent(id)}`;
  const title = document.createElement('h2');
  title.textContent = `Entretien ${type.toLowerCase()} ${annee}`;
  const meta = document.createElement('p');
  meta.textContent = date_soumission
    ? `Soumis le ${new Date(date_soumission).toLocaleDateString('fr-FR')}`
    : 'Pas encore soumis par votre manager';
  const badges = document.createElement('div');
  badges.className = 'entretien-badges';
  if (nouveau) {
    const fresh = document.createElement('span');
    fresh.className = 'badge badge-alert';
    fresh.textContent = 'Nouveau';
    badges.append(fresh);
  }
  const status = document.createElement('span');
  status.className = 'badge';
  status.textContent = statut;
  badges.append(status);
  card.append(title, meta, badges);
  return card;
}

try {
  const data = await fetch('/api/entretiens/list').then(async result => {
    const body = await result.json().catch(() => null);
    if (!result.ok) throw new Error(body?.error || 'Liste indisponible.');
    return body;
  });
  if (!Array.isArray(data?.entretiens)) throw new Error('Réponse inattendue.');
  if (data.nouvelles > 0) {
    const notice = document.querySelector('#new-notice');
    notice.textContent = data.nouvelles === 1
      ? 'Votre manager vient de soumettre un entretien. Ouvrez-le pour le consulter.'
      : `${data.nouvelles} entretiens ont été soumis par votre manager. Ouvrez-les pour les consulter.`;
    notice.hidden = false;
  }
  if (!data.entretiens.length) {
    const empty = document.createElement('p');
    empty.className = 'module-notice';
    empty.textContent = 'Aucun entretien pour le moment.';
    list.append(empty);
  }
  list.append(...data.entretiens.map(entretienCard));
} catch (error) {
  showError(error.message);
}
