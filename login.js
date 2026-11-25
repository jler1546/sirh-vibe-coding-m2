// Page de connexion (maquettes L1-01 à L1-09) : mot de passe ou code par e-mail,
// vérification d'un nouvel appareil, activation du compte, mot de passe oublié,
// besoin d'aide et accès à la démonstration.
import { fillIcons, icon } from './ui-icons.js';
import { setupModal, showStep, setBusy, createOtpInput, createResendTimer, createSelectMenu, toast, postJson, tr, escapeHtml } from './ui-kit.js';
import { getDemoPreference, enterDemo, pauseDemoAutoResume, DEMO_LABELS } from './demo-session.js';

fillIcons();
const $ = selector => document.querySelector(selector);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let storage = null;
try { storage = window.localStorage; } catch {}
const serverState = { mode: 'local', codeLogin: false, passwordReset: false };

/* ---------- Bandeau d'erreur et champs ---------- */
const errorBanner = $('#login-error');
const errorAction = $('#login-error-action');
let errorActionHandler = null;
errorAction.addEventListener('click', () => errorActionHandler?.());
// action : { label, run } affiche un lien sous le message (ex. passer au code par e-mail).
function showError(title, text, fields = [], action = null) {
  $('#login-error-title').textContent = title;
  $('#login-error-text').textContent = text;
  errorActionHandler = action?.run || null;
  errorAction.hidden = !action;
  if (action) errorAction.textContent = action.label;
  errorBanner.hidden = false;
  document.querySelectorAll('.input-wrap.is-invalid').forEach(el => el.classList.remove('is-invalid'));
  fields.forEach(field => { field.closest('.input-wrap')?.classList.add('is-invalid'); field.setAttribute('aria-invalid', 'true'); });
}
function clearError() {
  errorBanner.hidden = true;
  errorAction.hidden = true; errorActionHandler = null;
  document.querySelectorAll('.input-wrap.is-invalid').forEach(el => el.classList.remove('is-invalid'));
  document.querySelectorAll('[aria-invalid="true"]').forEach(el => el.removeAttribute('aria-invalid'));
}
document.querySelectorAll('.login-form-panel input').forEach(input => input.addEventListener('input', () => {
  input.closest('.input-wrap')?.classList.remove('is-invalid'); input.removeAttribute('aria-invalid');
}));

/* ---------- Onglets « Mot de passe » / « Code par e-mail » ---------- */
const tabs = [...document.querySelectorAll('[data-login-tab]')];
const intro = $('#login-intro');
function introFor(tab) {
  if (tab === 'password') {
    if (!$('#device-form').hidden) return deviceTwoFactor
      ? tr('Double authentification activée : saisissez le code à usage unique envoyé à votre adresse e-mail personnelle.', 'Two-factor authentication is on: enter the one-time code sent to your personal email.')
      : tr('Saisissez le code reçu pour confirmer ce nouvel appareil.', 'Enter the code you received to confirm this new device.');
    return serverState.mode === 'supabase'
      ? tr('Connectez-vous à votre espace RH avec votre adresse e‑mail personnelle et votre mot de passe.', 'Sign in to your HR space with your personal email and password.')
      : tr('Connectez-vous à votre espace RH avec votre adresse e‑mail professionnelle et votre mot de passe.', 'Sign in to your HR space with your work email and password.');
  }
  return $('#code-verify-form').hidden
    ? tr('Recevez un code à usage unique sur votre adresse e‑mail personnelle.', 'Receive a one-time code at your personal email address.')
    : tr('Saisissez le code reçu pour vous connecter.', 'Enter the code you received to sign in.');
}
function selectTab(name, { focus = false } = {}) {
  tabs.forEach(tab => {
    const selected = tab.dataset.loginTab === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus();
  });
  $('#panel-password').hidden = name !== 'password';
  $('#panel-code').hidden = name !== 'code';
  intro.textContent = introFor(name);
  clearError();
  try { storage?.setItem('synapse-login-tab', name); } catch {}
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab.dataset.loginTab));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    selectTab(tabs[next].dataset.loginTab, { focus: true });
  });
});
const currentTab = () => tabs.find(tab => tab.getAttribute('aria-selected') === 'true')?.dataset.loginTab || 'password';

/* ---------- Mot de passe : afficher / masquer ---------- */
$('#toggle-password').addEventListener('click', event => {
  const field = $('#password'), button = event.currentTarget, reveal = field.type === 'password';
  field.type = reveal ? 'text' : 'password';
  button.setAttribute('aria-pressed', String(reveal));
  button.querySelector('[data-icon]').innerHTML = icon(reveal ? 'eyeOff' : 'eye');
  button.querySelector('.reveal-label').textContent = reveal ? tr('Masquer', 'Hide') : tr('Afficher', 'Show');
  button.setAttribute('aria-label', reveal ? tr('Masquer le mot de passe', 'Hide password') : tr('Afficher le mot de passe', 'Show password'));
});
$('#toggle-password').setAttribute('aria-label', tr('Afficher le mot de passe', 'Show password'));

const goHome = () => { pauseDemoAutoResume(storage); window.location.assign('accueil.html'); };

/* ---------- Connexion par mot de passe ---------- */
$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  clearError();
  const email = $('#email'), password = $('#password'), button = $('#login-submit');
  const missing = [];
  if (!EMAIL.test(email.value.trim())) missing.push(email);
  if (!password.value) missing.push(password);
  if (missing.length) {
    showError(tr('Champs à compléter', 'Fields to complete'), tr('Saisissez une adresse e-mail valide et votre mot de passe.', 'Enter a valid email address and your password.'), missing);
    missing[0].focus();
    return;
  }
  setBusy(button, true, tr('Connexion…', 'Signing in…'));
  try {
    const { ok, status, data } = await postJson('/api/auth/login', { email: email.value.trim(), password: password.value });
    if (data.deviceVerificationRequired) { showDeviceStep(data.pendingToken, data.twoFactorRequired); return; }
    if (ok) { goHome(); return; }
    if (status === 401) {
      const typed = email.value.trim();
      const switchToCode = serverState.codeLogin ? {
        label: tr('Recevoir un code par e-mail', 'Get a code by email'),
        run: () => {
          selectTab('code');
          $('#code-email').value = typed;
          ($('#code-email').value ? $('#code-request-form [type="submit"]') : $('#code-email')).focus();
        },
      } : null;
      showError(tr('Connexion impossible', 'Unable to sign in'), serverState.codeLogin
        ? tr('L’adresse e-mail ou le mot de passe est incorrect. Vérifiez votre saisie, utilisez « Mot de passe oublié ? » ou recevez plutôt un code de connexion par e-mail.', 'The email address or password is incorrect. Check your entry, use “Forgot password?” or get a sign-in code by email instead.')
        : tr('L’adresse e-mail ou le mot de passe est incorrect. Vérifiez votre saisie ou utilisez « Mot de passe oublié ? ».', 'The email address or password is incorrect. Check your entry or use “Forgot password?”.'), [email, password], switchToCode);
      password.value = '';
      email.focus();
    } else {
      showError(status === 429 ? tr('Trop de tentatives', 'Too many attempts') : tr('Connexion indisponible', 'Sign-in unavailable'), data.error || tr('Le service de connexion ne répond pas. Réessayez dans un instant.', 'The sign-in service is not responding. Try again shortly.'));
    }
  } catch {
    showError(tr('Connexion indisponible', 'Sign-in unavailable'), tr('Connexion au serveur impossible. Vérifiez votre réseau.', 'Unable to reach the server. Check your network.'));
  } finally { setBusy($('#login-submit'), false); $('#login-submit').disabled = serverState.mode === 'unavailable'; }
});

/* ---------- Nouvel appareil : code après le mot de passe ---------- */
let devicePending = null, deviceTwoFactor = false;
// Change le texte du titre de l'étape sans effacer son icône (bouclier).
function setDeviceTitle(text) {
  const title = $('#device-form .otp-step-title');
  const node = [...title.childNodes].find(child => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
  if (node) node.textContent = text; else title.append(text);
}
const deviceOtp = createOtpInput(document.querySelector('[data-otp="device"]'), { onComplete: () => $('#device-form').requestSubmit() });
const deviceTimer = createResendTimer(document.querySelector('[data-resend="device"]'), {
  label: tr('Renvoyer le code', 'Resend code'), waitingLabel: tr('Renvoyer le code dans', 'Resend code in'),
  onResend: () => sendDeviceCode(),
});
async function sendDeviceCode() {
  const { ok, data } = await postJson('/api/auth/device/send-otp', { pendingToken: devicePending });
  if (!ok) {
    $('#device-help').textContent = data.error || tr('Envoi du code impossible.', 'Unable to send the code.');
    $('#device-help').classList.add('is-error');
    throw new Error('send');
  }
  $('#device-help').classList.remove('is-error');
  $('#device-help').textContent = tr(`Code à 6 chiffres envoyé à ${data.maskedEmail || 'votre adresse e-mail personnelle'}. Il reste valable ${data.expiresInMinutes || 5} minutes.`, `6-digit code sent to ${data.maskedEmail || 'your personal email'}. It is valid for ${data.expiresInMinutes || 5} minutes.`);
  return data.resendAfterSeconds || 60;
}
async function showDeviceStep(pendingToken, twoFactor = false) {
  devicePending = pendingToken;
  deviceTwoFactor = twoFactor;
  $('#login-form').hidden = true; $('#device-form').hidden = false;
  setDeviceTitle(twoFactor ? tr('Double authentification', 'Two-factor authentication') : tr('Vérification de l’appareil', 'Device verification'));
  intro.textContent = introFor('password');
  deviceOtp.clear();
  const trustRow = $('#device-form .check-row');
  if (trustRow) trustRow.hidden = twoFactor;
  $('#device-help').textContent = tr('Envoi du code…', 'Sending code…');
  try { deviceTimer.start(await sendDeviceCode()); } catch { deviceTimer.start(0); }
}
function hideDeviceStep() {
  devicePending = null; deviceTwoFactor = false; deviceTimer.stop();
  $('#device-form').hidden = true; $('#login-form').hidden = false;
  setDeviceTitle(tr('Vérification de l’appareil', 'Device verification'));
  intro.textContent = introFor('password');
  $('#password').value = ''; $('#password').focus();
}
$('#device-cancel').addEventListener('click', hideDeviceStep);
$('#device-form').addEventListener('submit', async event => {
  event.preventDefault();
  const code = deviceOtp.value(), button = event.currentTarget.querySelector('[type="submit"]'), help = $('#device-help');
  if (code.length !== 6) { deviceOtp.setInvalid(true); help.textContent = tr('Saisissez les 6 chiffres du code.', 'Enter the 6 digits of the code.'); help.classList.add('is-error'); deviceOtp.focus(); return; }
  setBusy(button, true, tr('Vérification…', 'Checking…'));
  try {
    const verify = await postJson('/api/auth/device/verify-otp', { pendingToken: devicePending, code });
    if (!verify.ok) {
      deviceOtp.setInvalid(true); help.textContent = verify.data.error || tr('Code incorrect.', 'Incorrect code.'); help.classList.add('is-error');
      if (verify.status === 404 || verify.status === 423) { hideDeviceStep(); showError(tr('Vérification interrompue', 'Verification stopped'), verify.data.error); }
      else deviceOtp.clear();
      return;
    }
    if ($('#trust-device').checked && !deviceTwoFactor) await postJson('/api/auth/device/trust', { pendingToken: devicePending, privateDevice: true });
    const done = await postJson('/api/auth/device/complete-login', { pendingToken: devicePending });
    if (done.ok) goHome();
    else { hideDeviceStep(); showError(tr('Connexion impossible', 'Unable to sign in'), done.data.error || ''); }
  } catch {
    help.textContent = tr('Connexion au serveur impossible.', 'Unable to reach the server.'); help.classList.add('is-error');
  } finally { setBusy(button, false); button.disabled = false; }
});

/* ---------- Connexion par code reçu par e-mail ---------- */
let codePending = null;
const codeOtp = createOtpInput(document.querySelector('[data-otp="code"]'), { onComplete: () => $('#code-verify-form').requestSubmit() });
const codeTimer = createResendTimer(document.querySelector('[data-resend="code"]'), {
  label: tr('Renvoyer le code', 'Resend code'), waitingLabel: tr('Renvoyer le code dans', 'Resend code in'),
  onResend: async () => {
    const { ok, data } = await postJson('/api/auth/code/resend', { pendingToken: codePending });
    if (!ok) { $('#code-help').textContent = data.error || ''; $('#code-help').classList.add('is-error'); throw new Error('resend'); }
    return data.resendAfterSeconds || 60;
  },
});
$('#code-request-form').addEventListener('submit', async event => {
  event.preventDefault();
  clearError();
  const field = $('#code-email'), button = event.currentTarget.querySelector('[type="submit"]');
  if (!EMAIL.test(field.value.trim())) { showError(tr('Adresse à vérifier', 'Check the address'), tr('Saisissez une adresse e-mail valide.', 'Enter a valid email address.'), [field]); field.focus(); return; }
  setBusy(button, true, tr('Envoi du code…', 'Sending code…'));
  try {
    const { ok, data } = await postJson('/api/auth/code/request', { email: field.value.trim() });
    if (!ok) { showError(tr('Code indisponible', 'Code unavailable'), data.error || ''); return; }
    codePending = data.pendingToken;
    $('#code-request-form').hidden = true; $('#code-verify-form').hidden = false;
    $('#code-help').classList.remove('is-error');
    $('#code-help').textContent = tr(`Code à 6 chiffres envoyé à ${data.maskedEmail}. Il reste valable ${data.expiresInMinutes} minutes.`, `6-digit code sent to ${data.maskedEmail}. It is valid for ${data.expiresInMinutes} minutes.`);
    intro.textContent = introFor('code');
    codeOtp.clear();
    codeTimer.start(data.resendAfterSeconds || 60);
  } catch {
    showError(tr('Connexion indisponible', 'Sign-in unavailable'), tr('Connexion au serveur impossible.', 'Unable to reach the server.'));
  } finally { setBusy(button, false); button.disabled = !serverState.codeLogin; }
});
function backToCodeRequest() {
  codePending = null; codeTimer.stop();
  $('#code-verify-form').hidden = true; $('#code-request-form').hidden = false;
  intro.textContent = introFor('code');
  $('#code-email').focus();
}
$('#code-change-email').addEventListener('click', backToCodeRequest);
$('#code-verify-form').addEventListener('submit', async event => {
  event.preventDefault();
  const code = codeOtp.value(), button = event.currentTarget.querySelector('[type="submit"]'), help = $('#code-help');
  if (code.length !== 6) { codeOtp.setInvalid(true); help.textContent = tr('Saisissez les 6 chiffres du code.', 'Enter the 6 digits of the code.'); help.classList.add('is-error'); codeOtp.focus(); return; }
  setBusy(button, true, tr('Vérification…', 'Checking…'));
  try {
    const { ok, status, data } = await postJson('/api/auth/code/verify', { pendingToken: codePending, code, trustDevice: $('#trust-device-code').checked });
    if (ok) { goHome(); return; }
    if (status === 404 || status === 423) { backToCodeRequest(); showError(tr('Nouveau code nécessaire', 'New code needed'), data.error || ''); return; }
    codeOtp.setInvalid(true); codeOtp.clear();
    help.textContent = data.error || tr('Code incorrect.', 'Incorrect code.'); help.classList.add('is-error');
  } catch {
    help.textContent = tr('Connexion au serveur impossible.', 'Unable to reach the server.'); help.classList.add('is-error');
  } finally { setBusy(button, false); button.disabled = false; }
});

/* ---------- Mot de passe oublié : code à 6 chiffres puis nouveau mot de passe ---------- */
// Étapes : « form » (adresse) → « reset » (code + nouveau mot de passe) → « done ».
const forgot = { step: 'form', token: null };
const forgotDialog = setupModal($('#forgot-dialog'), { onClose: () => { forgotTimer.stop(); forgot.token = null; setForgotStep('form'); } });
const forgotEmail = $('#forgot-email'), forgotSubmit = $('#forgot-submit'), forgotError = $('#forgot-error');
const forgotResetSubmit = $('#forgot-reset-submit'), forgotResetError = $('#forgot-reset-error');
const forgotPassword = $('#forgot-password'), forgotConfirm = $('#forgot-password-confirm');
const forgotValid = () => EMAIL.test(forgotEmail.value.trim()) && serverState.passwordReset;
const forgotOtp = createOtpInput(document.querySelector('[data-otp="forgot"]'), { onComplete: () => forgotPassword.focus() });
function setForgotStep(step) {
  forgot.step = step;
  showStep(forgotDialog, step);
  forgotError.hidden = true; forgotResetError.hidden = true;
  if (step === 'form') { forgotOtp.clear(); forgotPassword.value = ''; forgotConfirm.value = ''; }
}
function forgotResetFail(message) { forgotResetError.textContent = message; forgotResetError.hidden = false; }
forgotEmail.addEventListener('input', () => { forgotSubmit.disabled = !forgotValid(); forgotError.hidden = true; });
const forgotTimer = createResendTimer(document.querySelector('[data-resend="forgot"]'), {
  label: tr('Renvoyer le code', 'Resend code'), waitingLabel: tr('Renvoyer le code dans', 'Resend code in'),
  onResend: async () => {
    const { ok, data } = await postJson('/api/auth/password/resend', { resetToken: forgot.token });
    if (!ok) { forgotResetFail(data.error || tr('Envoi impossible.', 'Unable to send.')); throw new Error('resend'); }
    forgotOtp.clear(); forgotResetError.hidden = true;
    toast(tr('Nouveau code envoyé.', 'New code sent.'));
    return data.resendAfterSeconds || 60;
  },
});
$('#open-forgot').addEventListener('click', event => {
  forgotEmail.value = $('#email').value.trim() || $('#code-email').value.trim();
  forgotSubmit.disabled = !forgotValid();
  setForgotStep('form');
  forgotDialog.openModal(event.currentTarget);
});
$('#forgot-back').addEventListener('click', () => { forgotTimer.stop(); forgot.token = null; setForgotStep('form'); forgotEmail.focus(); });
async function requestForgotCode() {
  if (!forgotValid()) return;
  setBusy(forgotSubmit, true, tr('Envoi…', 'Sending…'));
  try {
    const { ok, data } = await postJson('/api/auth/password/forgot', { email: forgotEmail.value.trim() });
    if (!ok) { forgotError.textContent = data.error || tr('Envoi impossible.', 'Unable to send.'); forgotError.hidden = false; return; }
    forgot.token = data.resetToken;
    $('#forgot-reset-help').textContent = tr(
      `Si un compte correspond à ${data.maskedEmail}, un code à 6 chiffres vient de lui être envoyé (valable ${data.expiresInMinutes} minutes). Pensez à regarder dans vos courriers indésirables.`,
      `If an account matches ${data.maskedEmail}, a 6-digit code has just been sent (valid for ${data.expiresInMinutes} minutes). Check your spam folder too.`);
    setForgotStep('reset');
    forgotTimer.start(data.resendAfterSeconds || 60);
    forgotOtp.focus();
  } catch { forgotError.textContent = tr('Connexion au serveur impossible.', 'Unable to reach the server.'); forgotError.hidden = false; }
  finally { setBusy(forgotSubmit, false); forgotSubmit.disabled = !forgotValid(); }
}
async function saveForgotPassword() {
  const code = forgotOtp.value(), password = forgotPassword.value, confirm = forgotConfirm.value;
  forgotResetError.hidden = true;
  if (code.length !== 6) { forgotOtp.setInvalid(true); forgotResetFail(tr('Saisissez les 6 chiffres du code.', 'Enter the 6 digits of the code.')); forgotOtp.focus(); return; }
  if (password.length < 8) { forgotResetFail(tr('Le mot de passe doit comporter au moins 8 caractères.', 'The password must be at least 8 characters long.')); forgotPassword.focus(); return; }
  if (password !== confirm) { forgotResetFail(tr('Les deux mots de passe ne correspondent pas.', 'The two passwords do not match.')); forgotConfirm.focus(); return; }
  setBusy(forgotResetSubmit, true, tr('Enregistrement…', 'Saving…'));
  try {
    const { ok, status, data } = await postJson('/api/auth/password/reset', { resetToken: forgot.token, code, password });
    if (!ok) {
      if (status === 401 || status === 404 || status === 423) { forgotOtp.setInvalid(true); forgotOtp.clear(); forgotOtp.focus(); }
      forgotResetFail(data.error || tr('Réinitialisation impossible.', 'Unable to reset the password.'));
      if (status === 404 || status === 423) { forgotTimer.stop(); forgotTimer.start(0); }
      return;
    }
    forgotTimer.stop(); forgot.token = null;
    $('#email').value = forgotEmail.value.trim();
    $('#password').value = '';
    selectTab('password');
    setForgotStep('done');
  } catch { forgotResetFail(tr('Connexion au serveur impossible.', 'Unable to reach the server.')); }
  finally { setBusy(forgotResetSubmit, false); forgotResetSubmit.disabled = false; }
}
forgotResetSubmit.addEventListener('click', saveForgotPassword);
$('#forgot-form').addEventListener('submit', event => {
  event.preventDefault();
  if (forgot.step === 'reset') saveForgotPassword(); else if (forgot.step === 'form') requestForgotCode();
});

/* ---------- Besoin d'aide ---------- */
const HELP_TOPICS = ['Problème de connexion ou d’accès', 'Question sur mon contrat ou mes documents', 'Congés et absences', 'Nouvel arrivant ou prise de poste', 'Accompagnement manager', 'Autre demande'];
const HELP_TOPICS_EN = ['Sign-in or access problem', 'Question about my contract or documents', 'Leave and absences', 'New joiner or new role', 'Manager support', 'Other request'];
const helpDialog = setupModal($('#help-dialog'));
const helpMessage = $('#help-message'), helpEmail = $('#help-email'), helpSubmit = $('#help-submit'), helpError = $('#help-error');
const topic = createSelectMenu($('#help-topic'), {
  options: HELP_TOPICS.map((value, i) => ({ value, label: tr(value, HELP_TOPICS_EN[i]) })),
  placeholder: tr('Choisir une rubrique', 'Choose a topic'), labelledBy: 'help-topic-label', icon: 'filter',
  onChange: () => updateHelp(),
});
function updateHelp() {
  $('#help-count').textContent = helpMessage.value.length;
  helpSubmit.disabled = !(topic.value && EMAIL.test(helpEmail.value.trim()) && helpMessage.value.trim());
  helpError.hidden = true;
}
helpMessage.addEventListener('input', updateHelp);
helpEmail.addEventListener('input', updateHelp);
function resetHelp() {
  topic.value = currentTab() === 'password' && !errorBanner.hidden ? HELP_TOPICS[0] : '';
  helpMessage.value = '';
  updateHelp();
  showStep(helpDialog, 'form');
}
$('#open-help').addEventListener('click', event => {
  helpEmail.value = helpEmail.value || $('#email').value.trim() || $('#code-email').value.trim();
  resetHelp();
  helpDialog.openModal(event.currentTarget);
});
$('#help-again').addEventListener('click', () => { resetHelp(); topic.focus(); });
$('#help-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (helpSubmit.disabled) return;
  setBusy(helpSubmit, true, tr('Envoi…', 'Sending…'));
  try {
    const { ok, data } = await postJson('/api/support/message', { topic: topic.value, email: helpEmail.value.trim(), message: helpMessage.value.trim() });
    if (!ok) { helpError.textContent = data.error || tr('Envoi impossible.', 'Unable to send.'); helpError.hidden = false; return; }
    const label = tr(topic.value, HELP_TOPICS_EN[HELP_TOPICS.indexOf(topic.value)]);
    $('#help-done-text').textContent = data.emailed
      ? tr(`L’équipe RH a bien reçu votre message « ${label} ». Elle vous répondra à ${helpEmail.value.trim()}.`, `The HR team has received your message “${label}”. They will reply to ${helpEmail.value.trim()}.`)
      : tr(`Votre message « ${label} » est enregistré pour l’équipe RH (référence ${data.id}). Elle vous répondra à ${helpEmail.value.trim()}.`, `Your message “${label}” is saved for the HR team (reference ${data.id}). They will reply to ${helpEmail.value.trim()}.`);
    showStep(helpDialog, 'done');
  } catch { helpError.textContent = tr('Connexion au serveur impossible.', 'Unable to reach the server.'); helpError.hidden = false; }
  finally { setBusy(helpSubmit, false); updateHelp(); }
});

/* ---------- Première connexion : activation du compte ---------- */
const activation = { step: 'email', token: null };
const activationDialog = setupModal($('#activation-dialog'), { onClose: () => setActivationStep('email') });
const activationOtp = createOtpInput(document.querySelector('[data-otp="activation"]'), { onComplete: () => $('#activation-form').requestSubmit() });
const activationTimer = createResendTimer(document.querySelector('[data-resend="activation"]'), {
  label: tr('Renvoyer le code', 'Resend code'), waitingLabel: tr('Renvoyer le code dans', 'Resend code in'),
  onResend: async () => { const { ok, data } = await postJson('/api/auth/activate/resend-otp', { activationToken: activation.token }); if (!ok) { activationFail(data.error); throw new Error('resend'); } return 60; },
});
const activationLabels = { email: ['Vérifier mon dossier', 'Check my file'], code: ['Valider le code', 'Confirm code'], password: ['Créer mon compte', 'Create my account'] };
function setActivationStep(step) {
  activation.step = step;
  document.querySelectorAll('[data-activation]').forEach(el => { el.hidden = el.dataset.activation !== step; });
  const order = ['email', 'code', 'password'];
  document.querySelectorAll('[data-step-dot]').forEach(dot => {
    const index = order.indexOf(dot.dataset.stepDot), current = order.indexOf(step);
    dot.classList.toggle('is-done', index < current);
    if (index === current) dot.setAttribute('aria-current', 'step'); else dot.removeAttribute('aria-current');
  });
  $('#activation-submit .button-label').textContent = tr(...activationLabels[step]);
  $('#activation-back').hidden = step === 'email';
  $('#activation-error').hidden = true;
  if (step === 'email') { activation.token = null; activationTimer.stop(); }
}
function activationFail(message) { const el = $('#activation-error'); el.textContent = message || tr('Opération impossible.', 'Operation failed.'); el.hidden = false; }
$('#open-activation').addEventListener('click', event => {
  setActivationStep('email');
  $('#activate-email').value = $('#code-email').value.trim() || '';
  activationDialog.openModal(event.currentTarget);
});
$('#activation-back').addEventListener('click', () => setActivationStep(activation.step === 'password' ? 'code' : 'email'));
$('#activation-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#activation-submit');
  $('#activation-error').hidden = true;
  setBusy(button, true, tr('Patientez…', 'Please wait…'));
  try {
    if (activation.step === 'email') {
      const email = $('#activate-email').value.trim();
      if (!EMAIL.test(email)) { activationFail(tr('Saisissez une adresse e-mail valide.', 'Enter a valid email address.')); return; }
      if (serverState.mode !== 'supabase') { activationFail(tr('L’activation des comptes passe par Supabase, qui n’est pas configuré sur ce serveur. Contactez votre équipe RH.', 'Account activation relies on Supabase, which is not configured on this server. Contact your HR team.')); return; }
      const resolved = await postJson('/api/auth/activate/resolve', { email });
      if (!resolved.ok) { activationFail(resolved.data.error); return; }
      const sent = await postJson('/api/auth/activate/send-otp', { email });
      if (!sent.ok) { activationFail(sent.data.error); return; }
      activation.token = sent.data.activationToken;
      const person = resolved.data.employee || {};
      $('#activation-employee-info').innerHTML = `${icon('userCheck')}<span>${escapeHtml(tr('Dossier vérifié :', 'File found:'))} <strong>${escapeHtml(`${person.prenom || ''} ${person.nom || ''}`.trim())}</strong>${person.intitule_poste ? ' · ' + escapeHtml(person.intitule_poste) : ''}</span>`;
      setActivationStep('code'); activationOtp.clear(); activationTimer.start(60);
    } else if (activation.step === 'code') {
      const code = activationOtp.value();
      if (code.length !== 6) { activationOtp.setInvalid(true); activationFail(tr('Saisissez les 6 chiffres du code.', 'Enter the 6 digits of the code.')); return; }
      const verified = await postJson('/api/auth/activate/verify-otp', { activationToken: activation.token, code });
      if (!verified.ok) { activationOtp.setInvalid(true); activationOtp.clear(); activationFail(verified.data.error); if (verified.status === 404 || verified.status === 423) setActivationStep('email'); return; }
      activationTimer.stop(); setActivationStep('password'); $('#activate-password').focus();
    } else {
      const password = $('#activate-password').value, confirm = $('#activate-password-confirm').value;
      if (password.length < 8) { activationFail(tr('Le mot de passe doit comporter au moins 8 caractères.', 'The password must be at least 8 characters long.')); return; }
      if (password !== confirm) { activationFail(tr('Les deux mots de passe ne correspondent pas.', 'The two passwords do not match.')); return; }
      const created = await postJson('/api/auth/activate/create-account', { activationToken: activation.token, password });
      if (!created.ok) { activationFail(created.data.error); return; }
      $('#email').value = $('#activate-email').value.trim();
      activationDialog.closeModal();
      // Session ouverte par le serveur : choix du mode de connexion, puis l'espace.
      if (created.data.signedIn) { showFirstLoginChoice(); return; }
      selectTab('password');
      toast(tr('Compte activé. Vous pouvez maintenant vous connecter.', 'Account activated. You can now sign in.'));
      $('#password').focus();
    }
  } catch { activationFail(tr('Connexion au serveur impossible.', 'Unable to reach the server.')); }
  finally { setBusy(button, false); button.disabled = false; }
});

/* ---------- Accès à la démonstration ---------- */
const demoToggle = $('#demo-toggle'), demoPanel = $('#demo-panel');
demoToggle.addEventListener('click', () => {
  const open = demoToggle.getAttribute('aria-expanded') !== 'true';
  demoToggle.setAttribute('aria-expanded', String(open));
  demoPanel.hidden = !open;
  if (open) demoPanel.querySelector('.demo-resume:not([hidden]), .demo-profile')?.focus();
});
const remembered = getDemoPreference(storage);
const resumeButton = $('#resume-demo'), rememberCheckbox = $('#remember-demo'), progress = $('#demo-loading');
const profileButtons = [...document.querySelectorAll('[data-demo-role]')];
if (remembered.role) {
  resumeButton.hidden = false;
  resumeButton.querySelector('.button-label').textContent = tr('Reprendre ma démo : ', 'Resume my demo: ') + tr(DEMO_LABELS[remembered.role], { RH_ADMIN: 'HR Administrator', MANAGER: 'Manager', COLLABORATEUR: 'Employee' }[remembered.role]);
  profileButtons.find(b => b.dataset.demoRole === remembered.role)?.classList.add('is-last');
  rememberCheckbox.checked = remembered.autoResume;
}
let demoBusy = false;
async function openDemo(role, autoResume = rememberCheckbox.checked) {
  if (demoBusy) return;
  demoBusy = true;
  [...profileButtons, resumeButton].forEach(b => { b.disabled = true; });
  progress.hidden = false;
  try {
    await enterDemo(role, { fetcher: fetch, storage, autoResume });
    window.location.replace('accueil.html');
  } catch (error) {
    progress.hidden = true;
    [...profileButtons, resumeButton].forEach(b => { b.disabled = false; });
    demoBusy = false;
    showError(tr('Démonstration indisponible', 'Demo unavailable'), error.message || '');
  }
}
profileButtons.forEach(button => button.addEventListener('click', () => openDemo(button.dataset.demoRole)));
resumeButton.addEventListener('click', () => remembered.role && openDemo(remembered.role));
// Reprise automatique (case cochée) : uniquement une session de démonstration, jamais un compte réel.
if (remembered.role && remembered.autoResume) {
  (async () => {
    try {
      const res = await fetch('/api/core/context', { cache: 'no-store' });
      if (res.ok) { const context = await res.json(); if (context.demo) window.location.replace('accueil.html'); }
      else if (res.status === 401) await openDemo(remembered.role, true);
    } catch {}
  })();
}

/* ---------- Visite guidée « Découvrir Synapse 360 » (C1, ticket #67) ---------- */
const TOUR = {
  COLLABORATEUR: [
    [tr('Mon espace', 'My space'), tr('Vos coordonnées, votre contrat, vos documents et vos demandes au même endroit. Vous y demandez une attestation, une correction ou proposez une compétence.', 'Your details, contract, documents and requests in one place. Ask for a certificate or a correction, or propose a skill.'), tr('Menu › Mon espace', 'Menu › My space')],
    [tr('Poser un congé', 'Request leave'), tr('Choisissez vos dates : Synapse 360 calcule les jours ouvrés et vérifie votre solde. Votre manager valide, vous suivez le statut.', 'Pick your dates: Synapse 360 counts working days and checks your balance. Your manager approves; you follow the status.'), tr('Mon espace › Faire une demande', 'My space › Make a request')],
    [tr('Retrouver un collègue', 'Find a colleague'), tr('Cherchez par nom, poste ou compétence, et voyez qui est présent. Un clic pour écrire ou ajouter à vos contacts.', 'Search by name, job or skill and see who is in. One click to write or add to your contacts.'), tr('Menu › Annuaire', 'Menu › Directory')],
  ],
  MANAGER: [
    [tr('La vie de votre équipe', 'Your team at a glance'), tr('Dès l’accueil : arrivées récentes, anniversaires d’ancienneté et absents de la semaine.', 'From the home page: recent arrivals, work anniversaries and who is away this week.'), tr('Accueil', 'Home')],
    [tr('Valider en un clic', 'Approve in one click'), tr('Congés de l’équipe, compétences proposées et parcours d’arrivée des nouveaux : tout ce qui attend votre décision.', 'Team leave, proposed skills and onboarding of newcomers: everything awaiting your decision.'), tr('Temps et activités · Mon espace · Annuaire', 'Time · My space · Directory')],
    [tr('Entretiens et objectifs', 'Reviews and goals'), tr('Préparez les entretiens annuels de votre équipe et suivez les objectifs en cours d’année.', 'Prepare your team’s annual reviews and follow goals during the year.'), tr('Menu › Entretiens et performance', 'Menu › Reviews and performance')],
  ],
  RH_ADMIN: [
    [tr('Tous les dossiers', 'Every employee file'), tr('Annuaire, dossiers, documents et alertes contractuelles (fins de CDD, périodes d’essai) pour toute l’entreprise.', 'Directory, files, documents and contract alerts (fixed-term ends, probation) for the whole company.'), tr('Menu › Administration du personnel', 'Menu › Personnel administration')],
    [tr('Les demandes à traiter', 'Requests to handle'), tr('Corrections de dossier et attestations à générer : vous validez, Synapse 360 met à jour et archive.', 'File corrections and certificates to generate: you approve, Synapse 360 updates and files.'), tr('Mon espace', 'My space')],
    [tr('Piloter et contrôler', 'Steer and check'), tr('Tableau de bord des effectifs, qualité des données et journal de toutes les modifications.', 'Workforce dashboard, data quality and a log of every change.'), tr('Menu › Tableau de bord', 'Menu › Dashboard')],
  ],
};
const tourDialog = setupModal($('#tour-dialog'));
let tourRole = 'COLLABORATEUR', tourIndex = 0;
function renderTour() {
  const steps = TOUR[tourRole], [title, text, where] = steps[tourIndex];
  document.querySelectorAll('[data-tour-role]').forEach(button => button.setAttribute('aria-checked', String(button.dataset.tourRole === tourRole)));
  $('#tour-meta').textContent = tr(`Étape ${tourIndex + 1} sur ${steps.length}`, `Step ${tourIndex + 1} of ${steps.length}`);
  $('#tour-number').textContent = String(tourIndex + 1);
  $('#tour-step-title').textContent = title;
  $('#tour-step-text').textContent = text;
  $('#tour-step-where').textContent = where;
  $('#tour-bar').style.width = `${Math.round(100 * (tourIndex + 1) / steps.length)}%`;
  $('#tour-prev').disabled = tourIndex === 0;
  const last = tourIndex === steps.length - 1;
  $('#tour-next').querySelector('.button-label').textContent = last ? tr('Essayer avec ce profil', 'Try with this profile') : tr('Suivant', 'Next');
}
document.querySelectorAll('[data-tour-role]').forEach(button => button.addEventListener('click', () => { tourRole = button.dataset.tourRole; tourIndex = 0; renderTour(); }));
$('#tour-prev').addEventListener('click', () => { if (tourIndex > 0) { tourIndex -= 1; renderTour(); } });
$('#tour-next').addEventListener('click', () => {
  if (tourIndex < TOUR[tourRole].length - 1) { tourIndex += 1; renderTour(); return; }
  tourDialog.closeModal?.();
  openDemo(tourRole);
});
$('#open-tour').addEventListener('click', event => { tourIndex = 0; renderTour(); tourDialog.openModal(event.currentTarget); });

/* ---------- Première connexion : choix du mode de connexion ---------- */
// Affiché juste après « Activer mon compte » (session déjà ouverte par le serveur).
// La double authentification est enregistrée dans Supabase (two_factor_enabled) ;
// la préférence « code uniquement » ouvre ensuite la page sur l'onglet « Code par e-mail ».
const LOGIN_METHODS = [
  { value: 'two-factor', twoFactor: true, tab: 'password',
    title: () => tr('Mot de passe + code par e-mail (recommandé)', 'Password + email code (recommended)'),
    text: () => tr('Double authentification : après votre mot de passe, un code à usage unique est envoyé à votre adresse personnelle.', 'Two-factor authentication: after your password, a one-time code is sent to your personal email.') },
  { value: 'code', twoFactor: false, tab: 'code',
    title: () => tr('Code par e-mail uniquement', 'Email code only'),
    text: () => tr('Sans mot de passe : saisissez votre adresse, puis le code à 6 chiffres reçu par e-mail.', 'No password: enter your address, then the 6-digit code received by email.') },
  { value: 'password', twoFactor: false, tab: 'password',
    title: () => tr('Mot de passe uniquement', 'Password only'),
    text: () => tr('Connexion directe avec votre adresse e-mail personnelle et votre mot de passe.', 'Direct sign-in with your personal email and password.') },
];
function showFirstLoginChoice() {
  document.getElementById('first-login-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'first-login-dialog';
  dialog.className = 'modal';
  dialog.setAttribute('aria-labelledby', 'first-login-title');
  dialog.innerHTML = `<div class="modal-box">
    <header class="modal-header"><span class="modal-icon" data-icon="shield"></span>
      <div><h2 id="first-login-title">${escapeHtml(tr('Compte activé : comment vous connecter ?', 'Account activated: how will you sign in?'))}</h2>
      <p class="modal-subtitle">${escapeHtml(tr('Choisissez votre mode de connexion. Vous pourrez le modifier à tout moment dans Mon espace.', 'Choose how you will sign in. You can change it at any time in My space.'))}</p></div>
      <button type="button" class="modal-close" data-close aria-label="${escapeHtml(tr('Fermer', 'Close'))}"><span data-icon="close"></span></button>
    </header>
    <div class="modal-body">
      <fieldset class="settings-choice login-method-choice"><legend class="visually-hidden">${escapeHtml(tr('Mode de connexion', 'Sign-in method'))}</legend>
        ${LOGIN_METHODS.map((method, index) => `<label><input type="radio" name="first-login-method" value="${method.value}" ${index === 0 ? 'checked' : ''}><span><strong>${escapeHtml(method.title())}</strong><small>${escapeHtml(method.text())}</small></span></label>`).join('')}
      </fieldset>
      <p class="field-error" id="first-login-error" role="alert" hidden></p>
    </div>
    <footer class="modal-footer">
      <span></span>
      <span class="modal-footer-actions">
        <button type="button" class="button-tertiary" data-close>${escapeHtml(tr('Plus tard', 'Later'))}</button>
        <button type="button" class="button-primary" data-confirm><span class="button-spinner" aria-hidden="true"></span><span data-icon="check"></span><span class="button-label">${escapeHtml(tr('Enregistrer et continuer', 'Save and continue'))}</span></button>
      </span>
    </footer>
  </div>`;
  document.body.append(dialog);
  // Fermer (croix, Échap, « Plus tard ») : mot de passe seul, comme avant, puis l'espace.
  setupModal(dialog, { onClose: goHome });
  const confirm = dialog.querySelector('[data-confirm]'), error = dialog.querySelector('#first-login-error');
  confirm.addEventListener('click', async () => {
    const method = LOGIN_METHODS.find(item => item.value === dialog.querySelector('input[name="first-login-method"]:checked')?.value) || LOGIN_METHODS[2];
    error.hidden = true;
    setBusy(confirm, true, tr('Enregistrement…', 'Saving…'));
    try {
      const { ok, data } = await postJson('/api/auth/2fa/toggle', { enabled: method.twoFactor });
      if (!ok) { error.textContent = data.error || tr('Enregistrement impossible.', 'Unable to save.'); error.hidden = false; return; }
      try { storage?.setItem('synapse-login-tab', method.tab); } catch {}
      goHome();
    } catch { error.textContent = tr('Connexion au serveur impossible.', 'Unable to reach the server.'); error.hidden = false; }
    finally { setBusy(confirm, false); }
  });
  dialog.openModal(document.activeElement);
}

/* ---------- État du serveur : mode de connexion réel ---------- */
(async () => {
  try {
    const res = await fetch('/api/auth/status', { cache: 'no-store' });
    if (res.ok) Object.assign(serverState, await res.json());
  } catch {}
  const supabase = serverState.mode === 'supabase';
  $('#email-label').textContent = supabase ? tr('Adresse e-mail personnelle', 'Personal email') : tr('Adresse e-mail professionnelle', 'Work email');
  $('#email').placeholder = supabase ? 'prenom.nom@exemple.fr' : 'prenom.nom@entreprise.fr';
  $('#forgot-email-label').textContent = supabase ? tr('Adresse e-mail personnelle', 'Personal email') : tr('Adresse e-mail', 'Email');
  const resetMinutes = serverState.resetCodeMinutes || 10;
  $('#forgot-help').textContent = tr(`Vous recevez un code à 6 chiffres, valable ${resetMinutes} minutes.`, `You will receive a 6-digit code, valid for ${resetMinutes} minutes.`);
  const notice = $('#auth-status-notice');
  if (serverState.mode === 'unavailable') {
    notice.textContent = tr('La connexion par mot de passe n’est pas configurée sur ce serveur. Utilisez l’accès à la démo ci-dessous.', 'Password sign-in is not configured on this server. Use the demo access below.');
    notice.hidden = false;
    $('#login-submit').disabled = true;
  }
  if (!serverState.codeLogin) {
    const help = $('#code-request-form .field-help');
    help.textContent = tr('La connexion par code n’est pas disponible sur ce serveur : elle nécessite Supabase et l’envoi d’e-mails. Utilisez votre mot de passe ou l’accès à la démo.', 'Code sign-in is not available on this server: it requires Supabase and email delivery. Use your password or the demo access.');
    help.classList.add('is-info');
    $('#code-request-form [type="submit"]').disabled = true;
  }
  if (!serverState.passwordReset) {
    $('#forgot-help').textContent = tr('La réinitialisation par e-mail n’est pas disponible dans cet environnement : contactez l’équipe RH avec « Besoin d’aide ? ».', 'Email reset is not available in this environment: contact the HR team via “Need help?”.');
  }
  intro.textContent = introFor(currentTab());
})();

let savedTab = 'password';
try { savedTab = storage?.getItem('synapse-login-tab') === 'code' ? 'code' : 'password'; } catch {}
selectTab(savedTab);
