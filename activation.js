// Page publique du lien de connexion : la personne choisit son mot de passe.
// Le jeton est dans la partie « # » de l'adresse : il n'est ni envoyé dans les journaux du serveur ni transmis à d'autres sites.
const token = decodeURIComponent(location.hash.slice(1));
const intro = document.querySelector('#activation-intro');
const form = document.querySelector('#activation-form');
const error = form.querySelector('.form-error');
const done = document.querySelector('#activation-done');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
history.replaceState(null, '', location.pathname); // le jeton disparaît de la barre d'adresse et de l'historique

async function start() {
  if (!token) { intro.textContent = 'Ce lien est incomplet. Ouvrez le lien reçu en entier, ou demandez-en un nouveau au service RH.'; return; }
  try {
    const res = await fetch('/api/access/activation?jeton=' + encodeURIComponent(token), { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok || !data.valid) { intro.textContent = data.error || 'Ce lien n’est pas valable.'; return; }
    intro.innerHTML = `Bonjour ${esc(data.prenom)}, choisissez votre mot de passe pour activer votre accès. Votre identifiant sera votre e-mail professionnel (<b>${esc(data.email)}</b>). Lien valable jusqu’au ${new Date(data.expiresAt).toLocaleDateString('fr-FR')}.`;
    form.hidden = false;
    form.querySelector('#password').focus();
  } catch { intro.textContent = 'Le serveur est injoignable. Réessayez dans quelques instants.'; }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  error.hidden = true;
  const password = form.querySelector('#password').value, confirm = form.querySelector('#password-confirm').value;
  if (password !== confirm) { error.textContent = 'Les deux mots de passe ne sont pas identiques.'; error.hidden = false; return; }
  const button = form.querySelector('[type="submit"]'); button.disabled = true;
  try {
    const res = await fetch('/api/access/activation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jeton: token, motDePasse: password }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Activation impossible.');
    form.hidden = true; intro.hidden = true;
    done.innerHTML = 'Votre accès est activé. <a href="index.html">Se connecter</a> avec votre e-mail professionnel et le mot de passe choisi.';
    done.hidden = false;
  } catch (err) { error.textContent = err.message; error.hidden = false; button.disabled = false; }
});

start();
