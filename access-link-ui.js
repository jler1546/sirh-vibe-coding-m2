// Fenêtre « Lien de connexion » (administrateur RH) : fiche collaborateur et fin de recrutement.
// Le lien est à usage unique et valable 7 jours ; la personne y choisit son mot de passe.
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = iso => iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';

export async function openAccessLinkDialog(person, { intro = '' } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'fiche-edit-dialog access-link-dialog';
  dialog.setAttribute('aria-labelledby', 'access-link-title');
  const name = [person.prenom, person.nom].filter(Boolean).join(' ');
  dialog.innerHTML = `<div class="fiche-edit-form">
    <h2 id="access-link-title">Lien de connexion · ${esc(name)}</h2>
    ${intro ? `<p class="access-link-intro">${intro}</p>` : ''}
    <div class="access-link-status"><p class="muted small">Vérification de l’accès…</p></div>
    <div class="access-link-result" hidden></div>
    <p class="form-error" role="alert" hidden></p>
    <div class="fiche-edit-actions"><button type="button" class="secondary" data-access-close>Fermer</button><button type="button" class="primary" data-access-send disabled>Créer le lien de connexion</button></div>
  </div>`;
  const status = dialog.querySelector('.access-link-status'), result = dialog.querySelector('.access-link-result'), error = dialog.querySelector('.form-error');
  const send = dialog.querySelector('[data-access-send]');
  dialog.querySelector('[data-access-close]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog); dialog.showModal();

  try {
    const res = await fetch('/api/core/access-link?id=' + encodeURIComponent(person.id), { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'État de l’accès indisponible.');
    status.innerHTML = `<ul class="access-link-facts">
      <li><b>Identifiant</b> : ${esc(person.email || 'aucun e-mail dans la fiche')}</li>
      <li><b>Compte</b> : ${data.hasAccount ? 'mot de passe déjà défini' : 'pas encore de mot de passe'}${data.lastActivation ? ` (activé le ${day(data.lastActivation)})` : ''}</li>
      ${data.pendingLink ? `<li><b>Lien en attente</b> : envoyé le ${day(data.pendingLink.createdAt)} par ${esc(data.pendingLink.createdByName)}, valable jusqu’au ${day(data.pendingLink.expiresAt)}. Un nouveau lien le remplacera.</li>` : ''}
    </ul>
    <p class="muted small">${data.emailAvailable ? 'Le lien sera envoyé par e-mail à l’adresse professionnelle.' : 'Aucun service d’e-mail n’est configuré ici (démo ou bac à sable) : le lien s’affichera pour être copié ou envoyé depuis votre messagerie.'} Il est valable 7 jours et utilisable une seule fois ; ${data.hasAccount ? 'l’ancien mot de passe sera remplacé.' : 'la personne y choisira son mot de passe.'}</p>`;
    send.textContent = data.hasAccount ? 'Envoyer un lien de réinitialisation' : 'Créer le lien de connexion';
    send.disabled = !person.email;
  } catch (err) { status.innerHTML = ''; error.textContent = err.message; error.hidden = false; }

  send.onclick = async () => {
    send.disabled = true; error.hidden = true;
    try {
      const res = await fetch('/api/core/access-link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ empId: person.id }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 404 ? 'Le serveur tourne encore avec l’ancienne version : redémarrez-le (Ctrl+C puis npm run dev).' : data.error || 'Le lien n’a pas pu être créé.');
      const subject = 'Votre accès à Synapse 360';
      const body = `Bonjour ${person.prenom || ''},\n\nVotre accès à Synapse 360 est prêt. Pour choisir votre mot de passe, ouvrez ce lien (valable ${data.validityDays} jours, utilisable une seule fois) :\n${data.link}\n\nVotre identifiant est votre adresse e-mail professionnelle : ${data.email}\n`;
      result.innerHTML = data.emailed
        ? `<p class="access-link-ok">E-mail envoyé à <b>${esc(data.email)}</b>. Lien valable jusqu’au ${day(data.expiresAt)}.</p>`
        : `<p class="access-link-ok">Lien créé, valable jusqu’au ${day(data.expiresAt)}. Transmettez-le uniquement à ${esc(name)}.</p>
           <label class="access-link-field">Lien de connexion<input readonly value="${esc(data.link)}"></label>
           <div class="access-link-buttons"><button type="button" class="secondary" data-access-copy>Copier le lien</button>
           <a class="secondary access-link-mail" href="mailto:${encodeURIComponent(data.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">Envoyer depuis ma messagerie</a></div>`;
      result.hidden = false; status.hidden = true; send.hidden = true;
      result.querySelector('[data-access-copy]')?.addEventListener('click', async event => {
        try { await navigator.clipboard.writeText(data.link); event.target.textContent = 'Lien copié'; }
        catch { result.querySelector('input').select(); }
      });
    } catch (err) { error.textContent = err.message; error.hidden = false; send.disabled = false; }
  };
}
