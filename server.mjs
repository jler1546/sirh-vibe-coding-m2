import { isRecette, markRecettePage, recetteConfigError } from './recette-env.mjs';
import { withRosterLock } from './core-data.mjs';
import {computeAllAlerts,alertResponse} from './alert-services.js';
import {probationDuration} from './periodeEssaiAlertService.js';
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { sharedStateEnabled, loadSharedState, saveSharedState } from './shared-state.mjs';
import { rosterFromSupabase } from './data-source.mjs';
import { projectDossier } from './dossier-fields.js';
import { updateOwnProfile, updatePersonByHr, HR_EDITABLE_FIELDS } from './self-profile.mjs';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { getIdentity, refreshOwnSessionEmail, login, loginMode, loginDemo, logout, completeDeviceLogin, openSupabaseSession, directoryEmployees, organizationEmployees, scopedEmployees, proxyTargets, startProxy, stopProxy, loadEmployees } from './core-auth.mjs';
import { isSupabaseAuthConfigured, missingSupabaseEnvVars, getTwoFactorEnabled, setTwoFactorEnabled } from './supabase-auth.mjs';
import { startPasswordReset, resendPasswordReset, completePasswordReset, RESET_CODE_MINUTES, RESET_RESEND_SECONDS } from './password-reset.mjs';
import { isOtpEmailConfigured, missingOtpEmailEnvVars, sendSupportEmail, isSupportEmailConfigured } from './otp-mailer.mjs';
import { otpProvider } from './server-env.mjs';
import { startCodeLogin, isDecoyCodeLogin, verifyDecoyCodeLogin, resendDecoyCodeLogin, decoyDelay, maskEmail, isValidEmail, CODE_LOGIN_MINUTES, CODE_RESEND_SECONDS } from './code-login.mjs';
import { validateHelpRequest, storeHelpRequest } from './support-requests.mjs';
import {
  resolveEmployee, beginActivation, resendActivationCode,
  checkActivationCode, createAuthAccount, clearActivation,
} from './account-activation.mjs';
import {
  deliverDeviceCode, checkDeviceCode, trustCurrentDevice,
  clearPendingDeviceAuth, setTrustedDeviceCookie,
} from './device-verification.mjs';
import { handleEp } from './ep-api.mjs';
import { computeAlerts, alertPeople, analyzeWorkforce, civilToday, isCivilDate, filterVisits, VISIT_FILTERS, formatCivilDate, formatIndicator, selectAnalyticsPeople } from './adp-rules.js';
import { listVisits, saveVisit, visitHistory, deleteVisit, VISIT_TYPE_LABELS } from './adp-medical.mjs';
import { generatePdf } from './pdf-generator.mjs';
import { generateBiPdf } from './adp-report-pdf.mjs';
import { handleLeaveApi, serializeLeaveWrite } from './leave-api.mjs';
import { exportLeaveCsv, importLeaveCsv, leaveTemplate } from './leave-import.mjs';
import {
  analyzeImport, executeImport, getHistory,
  generateTemplate, rowsToCSV, COLUMN_NAMES, parseCSV
} from './import-api.mjs';
import {
  uploadDocument, listDocuments, downloadDocument, replaceDocument,
  changeDocStatut, changeDocVisibility, confirmEmbaucheProvenance,
  uploadPhoto, getPhoto, openCollecte, closeCollecte, getCollecte, remindCollecte,
  submitDemande, listDemandes, reviewDemande, requestAttestation, listAttestationRequests, reviewAttestationRequest, exportMyData, getSelfServiceInfo, getAuditLog,
  deleteDocument, recategorizeDocument, dossierCompleteness, generateDocument, generateDocumentBatch, emailGeneratedDocument, generatedDocumentEmailAvailable, CATEGORIES_EMBAUCHE, CATEGORIES_INTERNES
} from './ged-api.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.md': 'text/plain', '.csv': 'text/csv' };
const port = Number(process.env.SYNAPSE_PORT || 5173);

const privateHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
// Messages d'erreur en texte : l'encodage est précisé, sinon « Accès refusé » s'affiche « AccÃ¨s refusÃ© ».
const plainText = { 'Content-Type': 'text/plain; charset=utf-8', ...privateHeaders };
const activationAttempts = new Map();
const normalizeEmailForAudit = value => String(value || '').trim().toLowerCase();

let gedWrites = Promise.resolve();
function writeGed(action) {
  const operation = gedWrites.then(action);
  gedWrites = operation.catch(() => {});
  return operation;
}

function attachment(disposition, filename) {
  const fallback = filename.normalize('NFD').replace(/[^A-Za-z0-9._ -]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return disposition + '; filename="' + fallback + '"; filename*=UTF-8' + "''" + encoded;
}

// Compresser les réponses volumineuses et les fichiers texte. Pas dans Bolt (WebContainer) :
// le serveur y tourne dans le navigateur, où la compression coûterait plus qu'elle ne fait gagner.
const compressResponses = !process.versions?.webcontainer;
function acceptsGzip(req) {
  return String(req.headers?.['accept-encoding'] || '').split(',').some(encoding => {
    const [name, ...parameters] = encoding.trim().split(';');
    const quality = parameters.find(parameter => /^\s*q=/i.test(parameter));
    return name.toLowerCase() === 'gzip' && (!quality || Number(quality.split('=')[1]) > 0);
  });
}
function sendJSON(res, code, data) {
  const body = JSON.stringify(data);
  const headers = { 'Content-Type': 'application/json; charset=utf-8', ...privateHeaders, 'Vary': 'Accept-Encoding' };
  if (compressResponses && body.length > 16384 && acceptsGzip(res.req || {})) {
    res.writeHead(code, { ...headers, 'Content-Encoding': 'gzip' });
    res.end(gzipSync(body, { level: 4 }));
    return;
  }
  res.writeHead(code, headers);
  res.end(body);
}

function sendCSV(res, code, filename, content) {
  res.writeHead(code, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    ...privateHeaders
  });
  res.end(content);
}

// Limite par adresse IP des routes publiques de la connexion (code, mot de passe oublié, aide).
const publicRequests = new Map();
function publicRateLimit(req, bucket, perMinute) {
  const now = Date.now();
  for (const [key, value] of publicRequests) if (value.until <= now) publicRequests.delete(key);
  const key = bucket + ':' + req.socket.remoteAddress;
  const entry = publicRequests.get(key) || { count: 0, until: now + 60_000 };
  entry.count += 1;
  publicRequests.set(key, entry);
  return entry.count <= perMinute;
}

function readBody(req, limit = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      if (body.length > limit) return;
      body += chunk;
      if (body.length > limit) reject(Object.assign(Error('Fichier trop volumineux.'), { status: 413 }));
    });
    req.on('end', () => { req.auditBody = body; resolve(body); });
    req.on('error', reject);
  });
}

// Journal des modifications : une requête de modification réussie est enregistrée avec son auteur,
// la personne concernée et les champs du dossier modifiés (état avant copié avant le traitement).
const AUDIT_LARGE_FIELDS = /^(base64Content|content|data|file|fichier|photo|image|csv|text|rows)$/i;
function watchChange(req, res, pathname, url, identity) {
  const query = Object.fromEntries(url.searchParams);
  const before = identity?.data ? structuredClone(identity.data) : null;
  let responseText = '';
  const end = res.end.bind(res);
  // Supabase (Vercel) : la modification est tracée AVANT la fin de la réponse (rien n'est garanti après).
  const beforeEnd = rosterFromSupabase();
  res.end = (chunk, ...rest) => {
    try { if (chunk && chunk.length < 300000) { const text = chunk.toString(); if (/^\s*[{[]/.test(text)) responseText = text; } } catch {}
    if (!beforeEnd) return end(chunk, ...rest);
    record().finally(() => end(chunk, ...rest));
    return res;
  };
  if (!beforeEnd) res.on('finish', record);
  async function record() {
    if (res.statusCode >= 400) return;
    try {
      let body = null;
      try { body = req.auditBody ? JSON.parse(req.auditBody) : null; } catch {}
      const { changeTypeOf, recordChange } = await import('./audit-log.mjs');
      const type = changeTypeOf(req.method, pathname, query, body);
      if (!type) return;
      if (body && typeof body === 'object') for (const key of Object.keys(body)) if (AUDIT_LARGE_FIELDS.test(key)) body[key] = '[contenu non conservé]';
      let response = null;
      try { response = responseText ? JSON.parse(responseText) : null; } catch {}
      const after = await loadEmployees().catch(() => null);
      await recordChange({ type, identity, method: req.method, pathname, query, body, response, before, after, status: res.statusCode });
    } catch (error) { console.error('Journal des modifications :', error.message); }
  }
}

// Traitement de chaque requête : utilisé par le serveur local ci-dessous et par Vercel (api/index.mjs).
export async function handleRequest(req, res) {
  // Recette reliée par erreur à la base de production : aucune requête n'est servie.
  const recetteError = recetteConfigError();
  if (recetteError) { res.writeHead(503, { ...privateHeaders, 'Content-Type': 'text/plain; charset=utf-8' }); res.end(recetteError); return; }
  const url = new URL(req.url, 'http://localhost');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { sendJSON(res, 400, { error: 'Adresse invalide.' }); return; }

  // Vercel : les états de connexion (sessions, codes, appareils de confiance) sont partagés entre les
  // copies du serveur via Supabase. Relus avant la requête, enregistrés avant la fin de la réponse.
  // Les fichiers de l'application (scripts, styles, images) n'en ont pas besoin.
  if (sharedStateEnabled() && (pathname.startsWith('/api/') || pathname === '/' || pathname.endsWith('.html'))) {
    try { await loadSharedState(); }
    catch (error) { console.error(error.message); sendJSON(res, 503, { error: 'Service de connexion momentanément indisponible. Réessayez.' }); return; }
    const end = res.end.bind(res);
    res.end = (...args) => { saveSharedState().catch(error => console.error(error.message)).finally(() => end(...args)); return res; };
  }

  // Identité résolue par le serveur à partir de la session.
  let identity;
  try {
    if (req.method === 'POST' && req.headers['sec-fetch-site'] === 'cross-site') {
      sendJSON(res, 403, { error: 'Origine non autorisée.' }); return;
    }
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const status = await login(req, res, JSON.parse(await readBody(req)));
      // Vérification d'appareil requise : login() a positionné les en-têtes.
      if (status === 200 && res.getHeader('X-Device-Verification') === 'required') {
        const pendingToken = res.getHeader('X-Pending-Token');
        const twoFactorRequired = res.getHeader('X-Two-Factor-Required') === 'true';
        res.removeHeader('X-Device-Verification');
        res.removeHeader('X-Pending-Token');
        res.removeHeader('X-Two-Factor-Required');
        sendJSON(res, 200, { ok: false, deviceVerificationRequired: true, twoFactorRequired, pendingToken });
        return;
      }
      const errors = {
        401: 'Adresse e-mail ou mot de passe incorrect.',
        429: 'Trop de tentatives. Réessayez dans une minute.',
        503: 'L’authentification Supabase n’est pas configurée. Variables serveur requises : SYNAPSE_SUPABASE_URL, SYNAPSE_SUPABASE_SECRET_KEY, SYNAPSE_SUPABASE_PUBLISHABLE_KEY.',
      };
      sendJSON(res, status, status === 200 ? { ok: true } : { error: errors[status] || 'Connexion impossible.' });
      return;
    }
    // Lien de connexion (public) : vérifier le lien, puis choisir son mot de passe. Tentatives limitées.
    if (pathname === '/api/access/activation' && ['GET', 'POST'].includes(req.method)) {
      const now = Date.now(), key = 'activation:' + req.socket.remoteAddress;
      for (const [k, v] of activationAttempts) if (v.until <= now) activationAttempts.delete(k);
      const attempt = activationAttempts.get(key) || { count: 0, until: now + 15 * 60_000 };
      if (++attempt.count > 30) { sendJSON(res, 429, { error: 'Trop de tentatives. Réessayez dans quelques minutes.' }); return; }
      activationAttempts.set(key, attempt);
      const { inspectAccessLink, activateAccess } = await import('./access-link.mjs');
      try {
        if (req.method === 'GET') { sendJSON(res, 200, await inspectAccessLink(url.searchParams.get('jeton'), loadEmployees)); return; }
        const payload = JSON.parse(await readBody(req));
        const result = await activateAccess(payload.jeton, payload.motDePasse);
        const { recordChange, changeTypeOf } = await import('./audit-log.mjs');
        const person = (await loadEmployees()).collaborateurs.find(p => normalizeEmailForAudit(p.email) === normalizeEmailForAudit(result.email));
        if (person) await recordChange({ type: changeTypeOf('POST', '/api/access/activation'), identity: { user: person, actor: person, data: { collaborateurs: [person] } }, method: 'POST', pathname, query: {}, body: { empId: person.id }, response: { employeeId: person.id }, before: null, after: null, status: 200 }).catch(() => {});
        sendJSON(res, 200, { ok: true });
      } catch (error) { sendJSON(res, error.status || 400, { error: error.status ? error.message : 'Activation impossible. Demandez un nouveau lien au service RH.' }); }
      return;
    }
    if (pathname === '/api/auth/demo' && req.method === 'POST') {
      const { role } = JSON.parse(await readBody(req));
      const { status, user } = await loginDemo(req, res, role);
      sendJSON(res, status, status === 200 ? { ok: true, user } : { error: 'Profil de démonstration invalide.' });
      return;
    }
    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      logout(req, res);
      sendJSON(res, 200, { ok: true });
      return;
    }
    // Finaliser la connexion après vérification d'appareil.
    if (pathname === '/api/auth/device/complete-login' && req.method === 'POST') {
      const { pendingToken } = JSON.parse(await readBody(req));
      const status = completeDeviceLogin(req, res, pendingToken);
      sendJSON(res, status, status === 200 ? { ok: true } : { error: 'Vérification d\'appareil expirée. Reconnectez-vous.' });
      return;
    }

    // Indique publiquement si l'authentification Supabase est activée côté serveur.
    // Aucune clé ni URL n'est exposée : seulement un booléen et, le cas échéant,
    // les noms des variables à configurer dans Bolt.
    if (pathname === '/api/auth/status' && req.method === 'GET') {
      const configured = isSupabaseAuthConfigured();
      // Codes à 6 chiffres : envoyés par Supabase Auth (SMTP Resend du projet) par
      // défaut, ou par l'API Resend si SYNAPSE_OTP_EMAIL_* est renseigné.
      const provider = otpProvider();
      const codeDelivery = configured && (provider === 'supabase' || isOtpEmailConfigured());
      sendJSON(res, 200, { mode: loginMode(), codeLogin: codeDelivery, otpProvider: configured ? provider : null, passwordReset: configured, resetCodeMinutes: RESET_CODE_MINUTES, supportEmail: isSupportEmailConfigured(), supabaseAuth: configured, missing: configured ? null : missingSupabaseEnvVars(), otpEmail: codeDelivery, missingOtpEmail: provider === 'resend' && !isOtpEmailConfigured() ? missingOtpEmailEnvVars() : null });
      return;
    }

    // --- Parcours d'activation de compte ---
    // Étape 1 : vérifier qu'un dossier collaborateur unique et actif existe.
    if (pathname === '/api/auth/activate/resolve' && req.method === 'POST') {
      if (!isSupabaseAuthConfigured()) {
        sendJSON(res, 503, { error: 'Supabase n\'est pas configuré.' });
        return;
      }
      const { email } = JSON.parse(await readBody(req));
      const result = await resolveEmployee(email);
      if (!result.ok) {
        const errors = {
          404: 'Aucun dossier collaborateur actif ne correspond à cette adresse.',
          409: 'Plusieurs dossiers correspondent à cette adresse. Contactez les RH.',
          503: 'Service temporairement indisponible.',
        };
        sendJSON(res, result.code, { error: errors[result.code] || 'Vérification impossible.' });
        return;
      }
      sendJSON(res, 200, {
        ok: true,
        employee: {
          id: result.employee.id_collaborateur,
          nom: result.employee.nom,
          prenom: result.employee.prenom,
          intitule_poste: result.employee.intitule_poste,
        },
      });
      return;
    }

    // Étape 2 : démarrer l'activation et envoyer le code OTP.
    // L'adresse e-mail et l'identité sont stockées côté serveur. Le navigateur
    // ne reçoit que l'activationToken (opaque).
    if (pathname === '/api/auth/activate/send-otp' && req.method === 'POST') {
      if (!isSupabaseAuthConfigured()) {
        sendJSON(res, 503, { error: 'Supabase n\'est pas configuré.' });
        return;
      }
      const { email } = JSON.parse(await readBody(req));
      const resolved = await resolveEmployee(email);
      if (!resolved.ok) {
        sendJSON(res, resolved.code, { error: 'Dossier introuvable.' });
        return;
      }
      const result = await beginActivation(resolved.employee);
      if (!result.ok) {
        sendJSON(res, result.code, { error: result.error || 'Activation impossible.' });
        return;
      }
      console.info(JSON.stringify({ event: 'activation-otp-delivered', provider: otpProvider(), at: new Date().toISOString() }));
      sendJSON(res, 200, { ok: true, activationToken: result.activationToken });
      return;
    }

    // Étape 2b : renvoyer le code OTP (respecte le cooldown côté serveur).
    if (pathname === '/api/auth/activate/resend-otp' && req.method === 'POST') {
      const { activationToken } = JSON.parse(await readBody(req));
      const result = await resendActivationCode(activationToken);
      if (!result.ok) {
        if (result.code === 503) clearActivation(activationToken);
        sendJSON(res, result.code, { error: result.error || 'Envoi impossible.' });
        return;
      }
      console.info(JSON.stringify({ event: 'activation-otp-redelivered', at: new Date().toISOString() }));
      sendJSON(res, 200, { ok: true });
      return;
    }

    // Étape 3 : vérifier le code OTP.
    if (pathname === '/api/auth/activate/verify-otp' && req.method === 'POST') {
      const { activationToken, code } = JSON.parse(await readBody(req));
      const result = await checkActivationCode(activationToken, code);
      if (!result.ok) {
        const errors = {
          401: 'Code incorrect.',
          404: 'Session expirée. Recommencez l\'activation.',
          423: 'Trop de tentatives. Recommencez l\'activation.',
        };
        if (result.code === 404 || result.code === 423) clearActivation(activationToken);
        sendJSON(res, result.code, { error: errors[result.code] || result.error || 'Vérification impossible.' });
        return;
      }
      sendJSON(res, 200, { ok: true });
      return;
    }

    // Étape 4 : créer le compte avec le mot de passe choisi.
    // Exige un OTP validé — l'activationToken est consommé côté serveur.
    if (pathname === '/api/auth/activate/create-account' && req.method === 'POST') {
      const { activationToken, password } = JSON.parse(await readBody(req));
      const result = await createAuthAccount(activationToken, password);
      if (!result.ok) {
        sendJSON(res, result.code, { error: result.error || 'Création du compte impossible.' });
        return;
      }
      // L'adresse personnelle vient d'être prouvée par le code et le mot de passe
      // est choisi : la session s'ouvre, pour enregistrer le choix de connexion
      // (double authentification) puis entrer dans l'espace sans ressaisie.
      if (result.employee) openSupabaseSession(req, res, { employee: result.employee, userId: result.userId, personalEmail: result.personalEmail });
      console.info(JSON.stringify({ event: 'account-activated', at: new Date().toISOString() }));
      sendJSON(res, 200, { ok: true, signedIn: Boolean(result.employee) });
      return;
    }

    // --- Vérification d'appareil au login ---
    // L'identité en attente est stockée côté serveur (device-verification.mjs).
    // Le navigateur ne fournit que le pendingToken. L'adresse e-mail et le rôle
    // sont lus depuis l'état serveur, jamais depuis les valeurs du navigateur.

    // Envoyer un OTP de vérification d'appareil.
    if (pathname === '/api/auth/device/send-otp' && req.method === 'POST') {
      const { pendingToken } = JSON.parse(await readBody(req));
      const result = await deliverDeviceCode(pendingToken);
      if (!result.ok) {
        if (result.code === 404) clearPendingDeviceAuth(pendingToken);
        sendJSON(res, result.code, { error: result.error || 'Envoi du code impossible.' });
        return;
      }
      console.info(JSON.stringify({ event: 'device-otp-delivered', provider: otpProvider(), at: new Date().toISOString() }));
      sendJSON(res, 200, { ok: true, maskedEmail: maskEmail(result.email), expiresInMinutes: CODE_LOGIN_MINUTES, resendAfterSeconds: CODE_RESEND_SECONDS });
      return;
    }

    // Vérifier le code OTP d'appareil.
    if (pathname === '/api/auth/device/verify-otp' && req.method === 'POST') {
      const { pendingToken, code } = JSON.parse(await readBody(req));
      const result = await checkDeviceCode(pendingToken, code);
      if (!result.ok) {
        const errors = {
          401: 'Code incorrect.',
          404: 'Session expirée. Reconnectez-vous.',
          423: 'Trop de tentatives. Reconnectez-vous.',
        };
        if (result.code === 404 || result.code === 423) clearPendingDeviceAuth(pendingToken);
        sendJSON(res, result.code, { error: errors[result.code] || result.error || 'Vérification impossible.' });
        return;
      }
      sendJSON(res, 200, { ok: true });
      return;
    }

    // Faire confiance à l'appareil courant (après OTP validé).
    if (pathname === '/api/auth/device/trust' && req.method === 'POST') {
      const { pendingToken, privateDevice } = JSON.parse(await readBody(req));
      const result = trustCurrentDevice(pendingToken, { privateDevice: Boolean(privateDevice) });
      if (!result.ok) {
        sendJSON(res, 400, { error: result.error || 'Confiance d\'appareil non autorisée.' });
        return;
      }
      if (result.cookie) setTrustedDeviceCookie(res, result.cookie);
      const days = Math.round(result.maxAge / 86400);
      sendJSON(res, 200, { ok: true, trustedDurationDays: days });
      return;
    }

    // --- Connexion par code reçu par e-mail (onglet « Code par e-mail ») ---
    // Même réponse pour une adresse connue ou inconnue (voir code-login.mjs).
    if (pathname === '/api/auth/code/request' && req.method === 'POST') {
      if (!publicRateLimit(req, 'code-request', 6)) { sendJSON(res, 429, { error: 'Trop de demandes. Réessayez dans une minute.' }); return; }
      if (!isSupabaseAuthConfigured() || (otpProvider() === 'resend' && !isOtpEmailConfigured())) {
        sendJSON(res, 503, { error: 'La connexion par code n’est pas disponible sur ce serveur : elle nécessite Supabase et l’envoi d’e-mails. Utilisez votre mot de passe.' });
        return;
      }
      const { email } = JSON.parse(await readBody(req));
      const started = await startCodeLogin(email);
      if (!started.ok) {
        sendJSON(res, started.code === 400 ? 400 : 503, { error: started.code === 400 ? 'Saisissez une adresse e-mail valide.' : 'Connexion par code indisponible.' });
        return;
      }
      if (started.known) {
        const sent = await deliverDeviceCode(started.pendingToken);
        if (!sent.ok) {
          clearPendingDeviceAuth(started.pendingToken);
          sendJSON(res, sent.code === 429 ? 429 : 503, { error: sent.code === 429 ? sent.error : 'Envoi du code indisponible. Réessayez plus tard ou utilisez votre mot de passe.' });
          return;
        }
        console.info(JSON.stringify({ event: 'code-login-otp-delivered', provider: otpProvider(), at: new Date().toISOString() }));
      } else {
        await decoyDelay();
      }
      sendJSON(res, 200, { ok: true, pendingToken: started.pendingToken, maskedEmail: started.maskedEmail, expiresInMinutes: CODE_LOGIN_MINUTES, resendAfterSeconds: CODE_RESEND_SECONDS });
      return;
    }
    if (pathname === '/api/auth/code/resend' && req.method === 'POST') {
      const { pendingToken } = JSON.parse(await readBody(req));
      const errors = { 404: 'Demande expirée. Recommencez.', 429: 'Veuillez patienter avant de demander un nouveau code.' };
      if (isDecoyCodeLogin(pendingToken)) {
        const result = resendDecoyCodeLogin(pendingToken);
        if (!result.ok) { sendJSON(res, result.code, { error: errors[result.code] || 'Envoi impossible.' }); return; }
        await decoyDelay();
        sendJSON(res, 200, { ok: true, resendAfterSeconds: CODE_RESEND_SECONDS });
        return;
      }
      const sent = await deliverDeviceCode(pendingToken);
      if (!sent.ok) {
        if (sent.code === 503) { sendJSON(res, 503, { error: 'Envoi du code indisponible. Réessayez dans un instant.' }); return; }
        sendJSON(res, sent.code === 429 ? 429 : 404, { error: errors[sent.code === 429 ? 429 : 404] });
        return;
      }
      sendJSON(res, 200, { ok: true, resendAfterSeconds: CODE_RESEND_SECONDS });
      return;
    }
    if (pathname === '/api/auth/code/verify' && req.method === 'POST') {
      const { pendingToken, code, trustDevice } = JSON.parse(await readBody(req));
      const errors = { 401: 'Code incorrect. Vérifiez les 6 chiffres reçus.', 404: 'Code expiré. Demandez un nouveau code.', 423: 'Trop de tentatives. Demandez un nouveau code.' };
      if (isDecoyCodeLogin(pendingToken)) {
        const result = verifyDecoyCodeLogin(pendingToken);
        sendJSON(res, result.code, { error: errors[result.code] || 'Vérification impossible.' });
        return;
      }
      const result = await checkDeviceCode(pendingToken, code);
      if (!result.ok) {
        if (result.code === 404 || result.code === 423) clearPendingDeviceAuth(pendingToken);
        sendJSON(res, [401, 404, 423, 429, 503].includes(result.code) ? result.code : 400, { error: errors[result.code] || result.error || 'Vérification impossible.' });
        return;
      }
      if (trustDevice) {
        const trusted = trustCurrentDevice(pendingToken, { privateDevice: true });
        if (trusted.ok && trusted.cookie) setTrustedDeviceCookie(res, trusted.cookie);
      }
      const status = completeDeviceLogin(req, res, pendingToken);
      sendJSON(res, status, status === 200 ? { ok: true } : { error: 'Code expiré. Demandez un nouveau code.' });
      return;
    }

    // --- Mot de passe oublié : code à 6 chiffres envoyé par Supabase Auth (password-reset.mjs) ---
    // Même réponse que l'adresse corresponde ou non à un dossier actif.
    if (pathname === '/api/auth/password/forgot' && req.method === 'POST') {
      if (!publicRateLimit(req, 'password-forgot', 5)) { sendJSON(res, 429, { error: 'Trop de demandes. Réessayez dans une minute.' }); return; }
      const { email } = JSON.parse(await readBody(req));
      if (!isValidEmail(email)) { sendJSON(res, 400, { error: 'Saisissez une adresse e-mail valide.' }); return; }
      if (!isSupabaseAuthConfigured()) {
        sendJSON(res, 503, { error: 'La réinitialisation par e-mail n’est pas disponible dans cet environnement. Contactez votre équipe RH.' });
        return;
      }
      const started = await startPasswordReset(email);
      if (!started.ok) {
        sendJSON(res, started.code === 429 ? 429 : 503, { error: started.code === 429 ? 'Trop de demandes. Réessayez dans quelques minutes.' : 'Service de réinitialisation indisponible. Réessayez plus tard.' });
        return;
      }
      if (!started.known) await decoyDelay();
      else console.info(JSON.stringify({ event: 'password-reset-code-sent', at: new Date().toISOString() }));
      sendJSON(res, 200, { ok: true, resetToken: started.resetToken, maskedEmail: started.maskedEmail, expiresInMinutes: RESET_CODE_MINUTES, resendAfterSeconds: RESET_RESEND_SECONDS });
      return;
    }
    if (pathname === '/api/auth/password/resend' && req.method === 'POST') {
      const { resetToken } = JSON.parse(await readBody(req));
      const result = await resendPasswordReset(resetToken);
      if (!result.ok) {
        const errors = { 404: 'Demande expirée. Recommencez.', 429: 'Veuillez patienter avant de demander un nouveau code.', 503: 'Envoi du code indisponible. Réessayez dans un instant.' };
        sendJSON(res, result.code, { error: errors[result.code] || 'Envoi impossible.' });
        return;
      }
      sendJSON(res, 200, { ok: true, resendAfterSeconds: RESET_RESEND_SECONDS });
      return;
    }
    if (pathname === '/api/auth/password/reset' && req.method === 'POST') {
      if (!publicRateLimit(req, 'password-reset', 10)) { sendJSON(res, 429, { error: 'Trop de tentatives. Réessayez dans une minute.' }); return; }
      const { resetToken, code, password } = JSON.parse(await readBody(req));
      const result = await completePasswordReset(resetToken, code, password);
      if (!result.ok) {
        const errors = { 400: 'Mot de passe refusé.', 401: 'Code incorrect. Vérifiez les 6 chiffres reçus.', 404: 'Code expiré. Demandez un nouveau code.', 423: 'Trop de tentatives. Demandez un nouveau code.', 429: 'Trop de tentatives. Réessayez dans une minute.', 503: 'Service de réinitialisation indisponible. Réessayez plus tard.' };
        sendJSON(res, result.code, { error: result.error || errors[result.code] || 'Réinitialisation impossible.' });
        return;
      }
      console.info(JSON.stringify({ event: 'password-reset-done', at: new Date().toISOString() }));
      sendJSON(res, 200, { ok: true });
      return;
    }

    // --- Besoin d'aide ? Contactez les RH ---
    if (pathname === '/api/support/message' && req.method === 'POST') {
      if (!publicRateLimit(req, 'support-message', 5)) { sendJSON(res, 429, { error: 'Trop de messages envoyés. Réessayez dans une minute.' }); return; }
      const body = JSON.parse(await readBody(req));
      const problem = validateHelpRequest(body);
      if (problem) { sendJSON(res, 400, { error: problem }); return; }
      const entry = await storeHelpRequest(body);
      const mailed = await sendSupportEmail({ id: entry.id, topic: entry.topic, replyTo: entry.email, message: entry.message });
      console.info(JSON.stringify({ event: 'support-message-received', id: entry.id, emailed: mailed.ok, at: entry.receivedAt }));
      sendJSON(res, 200, { ok: true, id: entry.id, emailed: mailed.ok });
      return;
    }

    // Vues GTA : chaque page est réservée aux rôles du cahier des charges (§ 4.1).
    const gtaPageRoles = {
      '/views/collaborateur.html': ['COLLABORATEUR', 'MANAGER', 'RH_ADMIN'],
      '/views/manager.html': ['MANAGER', 'RH_ADMIN'],
      '/views/rh.html': ['RH_ADMIN']
    };
    // Anciennes adresses du menu Administration : regroupées dans la page Administration (core-rh.html?view=parametrage).
    const adminRedirects = { '/administration': '#set-import', '/administration/': '#set-import', '/administration/import-export': '#set-import', '/administration-import-export.html': '#set-import', '/administration/roles-droits': '#set-roles', '/administration-roles.html': '#set-roles' };
    const adminPage = Object.hasOwn(adminRedirects, pathname) || (pathname === '/core-rh.html' && url.searchParams.get('view') === 'parametrage');
    const privatePage = adminPage || ['/accueil.html', '/core-rh.html', '/mon-espace.html', '/modules.html', '/centre-notification.html', '/performance-9box.html', '/entretiens-equipe.html', '/objectifs-equipe.html', '/history-equipe.html', '/competences-equipe.html', '/entretiens.html', '/entretien.html', '/rh-entretiens.html', '/entretien-manager.html'].includes(pathname) || pathname in gtaPageRoles;
    if (privatePage || pathname.startsWith('/api/')) {
      identity = await getIdentity(req);
      if (!identity && !adminPage) {
        if (privatePage) { res.writeHead(303, { Location: '/index.html', ...privateHeaders }); res.end(); }
        else sendJSON(res, 401, { error: 'Connexion requise.' });
        return;
      }
      if (identity && pathname.startsWith('/api/') && req.method !== 'GET') watchChange(req, res, pathname, url, identity);
      const viewer = identity?.user || identity?.actor;
      if (pathname in gtaPageRoles && !gtaPageRoles[pathname].includes(viewer?.role)) {
        res.writeHead(303, { Location: '/accueil.html', ...privateHeaders }); res.end(); return;
      }
    }
    // Page Administration : réservée aux RH, hors consultation « en tant que » (les API le vérifient aussi).
    if (adminPage) {
      if (identity?.user?.role !== 'RH_ADMIN') {
        const html = await readFile(path.join(root, 'administration-acces-reserve.html'));
        res.writeHead(403, { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(html);
      }
      if (Object.hasOwn(adminRedirects, pathname)) {
        res.writeHead(303, { ...privateHeaders, Location: '/core-rh.html?view=parametrage' + adminRedirects[pathname] });
        return res.end();
      }
    }
    // Ancien centre de notification retiré : les alertes sont dans l'Administration du personnel.
    if(pathname==='/centre-notification.html'){res.writeHead(303,{Location:'/core-rh.html?view=adp#alertes',...privateHeaders});res.end();return;}
    if(pathname==='/api/auth/proxy/targets' && req.method==='GET'){
      const targets=proxyTargets(identity);
      sendJSON(res,targets?200:403,targets?{targets}:{error:'Proxy réservé à RH_ADMIN.'});return;
    }
    if (pathname === '/api/auth/proxy/stop' && req.method === 'POST') {
      stopProxy(req, identity);
      sendJSON(res, 200, { ok: true });
      return;
    }
    if (pathname === '/api/auth/proxy/start' && req.method === 'POST') {
      const { targetId } = JSON.parse(await readBody(req));
      const status = startProxy(req, identity, targetId);
      const errors = { 401: 'Connexion requise.', 403: 'Proxy réservé à RH_ADMIN.', 404: 'Collaborateur introuvable ou profil invalide.', 409: 'Quittez le proxy actif avant de changer de collaborateur.' };
      sendJSON(res, status, status === 200 ? { ok: true } : { error: errors[status] });
      return;
    }
    // --- Double authentification (2FA) : statut et bascule ---
    if (pathname === '/api/auth/2fa/status' && req.method === 'GET') {
      if (identity.demo || identity.proxyId) { sendJSON(res, 200, { enabled: false, available: false }); return; }
      if (!isSupabaseAuthConfigured()) { sendJSON(res, 200, { enabled: false, available: false }); return; }
      const enabled = await getTwoFactorEnabled(identity.actor.id);
      // null : préférence illisible (la connexion exige alors le code par prudence).
      sendJSON(res, 200, { enabled: enabled !== false, available: enabled !== null });
      return;
    }
    if (pathname === '/api/auth/2fa/toggle' && req.method === 'POST') {
      if (identity.demo || identity.proxyId) { sendJSON(res, 403, { error: 'Indisponible en mode démo ou consultation proxy.' }); return; }
      if (!isSupabaseAuthConfigured()) { sendJSON(res, 503, { error: 'Supabase n\'est pas configuré.' }); return; }
      const { enabled } = JSON.parse(await readBody(req));
      if (typeof enabled !== 'boolean') { sendJSON(res, 400, { error: 'Choix invalide.' }); return; }
      const result = await setTwoFactorEnabled(identity.actor.id, enabled);
      if (!result.ok) { sendJSON(res, result.code === 503 ? 503 : 400, { error: 'Impossible d\'enregistrer votre préférence.' }); return; }
      console.info(JSON.stringify({ event: '2fa-toggle', actorId: identity.actor.id, enabled: Boolean(enabled), at: new Date().toISOString() }));
      sendJSON(res, 200, { ok: true, enabled: Boolean(enabled) });
      return;
    }
    if (identity?.proxyId && !identity.user) {
      if (privatePage) { res.writeHead(303, { Location: '/index.html', ...privateHeaders }); res.end(); }
      else sendJSON(res, 409, { error: 'Le profil simulé est indisponible. Quittez le mode proxy.' });
      return;
    }
    // Mode « en tant que » (proxy) : la RH agit avec les droits du profil choisi (décision de l'équipe).
    // Chaque modification est tracée au journal avec l'auteur réel et le profil utilisé (audit-log.mjs, proxyFor).
    // Restent personnels au compte RH : mot de passe, double authentification, appareils (routes /api/auth).
    if (pathname === '/core-rh.html') {
      const view = url.searchParams.get('view');
      const role = identity.user.role;
      if ((view === 'parametrage' && (role !== 'RH_ADMIN' ||
           (identity.demo && !(identity.demoAdp && process.env.SYNAPSE_SANDBOX_MODE === '1')))) ||
          (view === 'adp' && role === 'COLLABORATEUR') || (view === 'dashboard' && role !== 'RH_ADMIN')) {
        res.writeHead(303, { Location: '/mon-espace.html', ...privateHeaders }); res.end(); return;
      }
    }
    if(pathname==='/api/positions'){
      if(!['RH_ADMIN','MANAGER'].includes(identity.user.role)){sendJSON(res,403,{error:'Accès réservé aux RH et managers.'});return;}
      const {withPositionRegistry,positionResponse,reconcilePositions,applyPositionChange,defaultCapacities}=await import('./position-registry.mjs');
      const ids=new Set(organizationEmployees(identity.data).map(p=>p.id));
      const people=identity.data.collaborateurs.filter(p=>ids.has(p.id));
      const authorizedIds=new Set(scopedEmployees(identity.user,identity.data,'tous').map(p=>p.id));
      const {seedVacancies}=await import('./position-vacancies.mjs');
      if(req.method==='GET'){
        // Capacité cible par défaut = ETP actuels des occupants (positions sans capacité saisie).
        const registry=identity.demo&&!identity.demoAdp?(()=>{const demo=reconcilePositions(null,people);defaultCapacities(demo,people);return demo;})():await withPositionRegistry(people,registry=>{seedVacancies(registry,people);defaultCapacities(registry,people);});
        sendJSON(res,200,{schemaVersion:registry.version,positions:positionResponse(registry,ids,authorizedIds)});return;
      }
      if(req.method==='POST'){
        if(identity.user.role!=='RH_ADMIN'||(identity.demo&&!(identity.demoAdp&&process.env.SYNAPSE_SANDBOX_MODE==='1'))){sendJSON(res,403,{error:'Modification réservée aux RH.'});return;}
        const payload=JSON.parse(await readBody(req));let error;
        if(payload.recruitment){
          const {recruitIntoPosition}=await import('./position-recruitment.mjs');let result;
          await withPositionRegistry(people,async registry=>{seedVacancies(registry,people);result=await recruitIntoPosition(registry,payload,identity.user.id);});
          sendJSON(res,result.status,result.error?{error:result.error}:{employeeId:result.employeeId});return;
        }

        const registry=await withPositionRegistry(people,registry=>{error=applyPositionChange(registry,payload);});
        sendJSON(res,error?.status||200,error?{error:error.error}:{positions:positionResponse(registry,ids,authorizedIds)});return;
      }
      sendJSON(res,405,{error:'Méthode non autorisée.'});return;
    }
    if(pathname==='/api/core/my-history'&&req.method==='GET'){
      // F5 · Qui a modifié mon dossier : les entrées du journal qui concernent la personne connectée.
      const [{readJournal,ROLE_LABELS},{readableLabel}]=await Promise.all([import('./audit-log.mjs'),import('./ged-api.mjs')]);
      const me=identity.user.id;
      const entries=(await readJournal()).filter(entry=>entry.targetId===me||(entry.changes||[]).some(change=>change.personId===me)).slice(0,100)
        .map(entry=>({at:entry.at,label:entry.label,module:entry.module,actorName:entry.actorId===me?'Vous':(entry.actorName||'Service RH'),actorRole:ROLE_LABELS[entry.actorRole]||entry.actorRole||'',self:entry.actorId===me,
          changes:(entry.changes||[]).filter(change=>!change.personId||change.personId===me).map(({label,field,before,after})=>({label:readableLabel(label||field),before,after}))}));
      sendJSON(res,200,{entries});return;
    }
    if(pathname==='/api/core/presence'&&req.method==='GET'){
      // F6 · Présence dans l'annuaire : seulement « absent » ou non, jamais le motif ni la durée.
      const [{loadRequests,managerAbsenceOn},{isWorkingDay}]=await Promise.all([import('./leave-store.mjs'),import('./leave-rules.js')]);
      const now=new Date();let day=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
      for(let i=0;i<10&&!isWorkingDay(day);i++){const d=new Date(`${day}T12:00:00`);d.setDate(d.getDate()+1);day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
      const requests=await loadRequests();
      const ids=directoryEmployees(identity.data).map(person=>person.id);
      sendJSON(res,200,{day,absent:ids.filter(id=>managerAbsenceOn(requests,id,day))});return;
    }
    if(pathname==='/api/core/journal'&&req.method==='GET'){
      // Journal des modifications : réservé aux RH.
      if(identity.user.role!=='RH_ADMIN'){sendJSON(res,403,{error:'Journal réservé aux RH.'});return;}
      const {readJournal,presentJournal,changeCatalogue,ROLE_LABELS}=await import('./audit-log.mjs');
      const personId=url.searchParams.get('person');
      // Fiches archivées, anonymisées ou supprimées : code pseudonyme à la place du nom ; effacements en une ligne de synthèse.
      let entries=presentJournal(await readJournal(),identity.data);
      // Historique d'une fiche : modifications qui la concernent, en ne gardant que ses propres champs.
      if(personId)entries=entries.filter(e=>e.targetId===personId||(e.changes||[]).some(c=>c.personId===personId))
        .map(e=>e.targetId===personId?e:{...e,changes:(e.changes||[]).filter(c=>c.personId===personId)});
      sendJSON(res,200,{entries,catalogue:changeCatalogue(),roles:ROLE_LABELS});return;
    }
    if((pathname==='/api/core/equality-events'||pathname==='/api/core/absences')&&req.method==='GET'){
      // Historiques RH utilisés par l'Index égalité professionnelle et l'onglet Absentéisme.
      if(identity.user.role!=='RH_ADMIN'){sendJSON(res,403,{error:'Fonction réservée aux RH.'});return;}
      const absences=pathname==='/api/core/absences';
      const {readHrHistory}=await import('./hr-history.mjs');
      const history=await readHrHistory(absences?'absences':'equality',new Set(identity.data.collaborateurs.map(p=>p.id)));
      sendJSON(res,200,{source:history.source,fictional:history.fictional,[absences?'absences':'events']:history.items});return;
    }
    // Suivi des échéances : proposer, décider, valider ou refuser une décision sur une alerte (journalisé).
    if (pathname === '/api/core/alerts/decision' && req.method === 'POST') {
      // Démo classique : lecture seule ; seul le bac à sable de démonstration enregistre.
      if(identity.demo&&!(identity.demoAdp&&process.env.SYNAPSE_SANDBOX_MODE==='1')){sendJSON(res,403,{error:'Action indisponible en mode démo.'});return;}
      const {applyDecision}=await import('./alert-decisions.mjs');
      let payload;try{payload=JSON.parse(await readBody(req)||'{}');}catch{sendJSON(res,400,{error:'Demande illisible.'});return;}
      const result=await applyDecision(identity,payload||{});
      if(result.error)sendJSON(res,result.code||400,{error:result.error});else sendJSON(res,200,result);
      return;
    }
    if (pathname === '/api/core/alerts/resolve') {
      sendJSON(res,410,{error:'Les alertes sont calculées sans état persistant. Corrigez les données du salarié.'});return;
    }
    // Cloche de notifications : mêmes règles sur toutes les pages, contenu selon le profil connecté.
    if(pathname==='/api/notifications'&&req.method==='GET'){
      const {buildNotifications}=await import('./notifications-api.mjs');
      sendJSON(res,200,await buildNotifications(identity));return;
    }
    if(pathname==='/api/notifications/read'&&req.method==='POST'){
      try{
        const payload=JSON.parse(await readBody(req));
        // Démo hors bac à sable : rien n'est enregistré (l'état « lu » reste dans la page).
        if(identity.demo&&process.env.SYNAPSE_SANDBOX_MODE!=='1'){sendJSON(res,200,{ok:true,stored:false});return;}
        const {markNotificationsRead}=await import('./notifications-api.mjs');
        sendJSON(res,200,await markNotificationsRead(identity.user.id,Array.isArray(payload.ids)?payload.ids.slice(0,200):[]));
      }catch{sendJSON(res,400,{error:'Demande illisible.'});}
      return;
    }
    if (pathname === '/api/alertes' && req.method === 'GET') {
      if(!['RH_ADMIN','MANAGER'].includes(identity.user.role)){sendJSON(res,403,{error:'Accès réservé aux RH et managers.'});return;}
      const type=url.searchParams.get('type')||'',urgence=url.searchParams.get('urgence')||'';
      const etat=url.searchParams.get('etat')||'';
      if((type&&!['finContrat','periodeEssai','anciennete'].includes(type))||(urgence&&!['rouge','orange','vert'].includes(urgence))||(etat&&!['a-traiter','en-retard','traitees'].includes(etat))){sendJSON(res,400,{error:'Filtre invalide.'});return;}
      const today=civilToday();
      // Le périmètre est exclusivement issu de l’identité authentifiée, jamais de l’URL.
      const scoped=identity.demo&&!identity.demoAdp?[]:alertPeople(identity.user,identity.data.collaborateurs,today);
      const people=scoped.map(p=>({...p,libelle_service:identity.data.services?.[p.code_service]}));
      // Suivi des échéances : décision enregistrée, état, date limite de décision, retard et palier de relance.
      const {enrichAlerts}=await import('./alert-decisions.mjs');
      const alerts=await enrichAlerts(computeAllAlerts(people,today),people,today);
      const anomalies=people.filter(p=>p.type_contrat==='CDI'&&!probationDuration(p.classification))
        .map(p=>({salarieId:p.id,nom:p.nom,prenom:p.prenom,message:'Classification inconnue : fin d’essai non calculable.'}));
      sendJSON(res,200,{...alertResponse(alerts,{type,urgence,etat}),dateCalcul:today,
        alertesRougesVisibles:alerts.filter(a=>a.urgence==='rouge'&&a.etat!=='done').length,anomalies,
        source:identity.demo&&!identity.demoAdp?'demo-without-business-alerts':'imported-roster'});return;
    }
    if (pathname === '/api/core/alerts' && req.method === 'GET') {
      if (!['RH_ADMIN','MANAGER'].includes(identity.user.role)) {sendJSON(res,403,{error:'Accès réservé aux RH et managers.'});return;}
      // Les comptes démo simples n’alimentent pas les alertes métier.
      const people = identity.demo && !identity.demoAdp ? [] : alertPeople(identity.user, identity.data.collaborateurs);
      const {enrichAlerts}=await import('./alert-decisions.mjs');
      const followUp=new Map((await enrichAlerts(computeAllAlerts(people,civilToday()),people)).map(a=>[a.key,a]));
      const alerts = computeAlerts(people).map(alert => ({...alert,emp:projectDossier(alert.emp,identity.user),decision:followUp.get(alert.key)?.decision||null,retard:Boolean(followUp.get(alert.key)?.retard),echeance:followUp.get(alert.key)?.echeance||null}));
      sendJSON(res,200,{alerts,source:identity.demo&&!identity.demoAdp?'demo-without-business-alerts':'imported-roster'});return;
    }
    if (pathname === '/api/core/context' && req.method === 'GET') {
      const { user, data } = identity;
      const selection=user.role==='RH_ADMIN' && ['anciens','tous'].includes(url.searchParams.get('population'))?url.searchParams.get('population'):'courants';
      // ?scope=session : seulement la personne connectée, son rôle et les réglages de session (quelques Ko au lieu de ~650 Ko).
      // Pour les pages qui n'ont besoin que du menu et de l'identité ; l'annuaire complet reste servi sans ce paramètre.
      const sessionOnly = url.searchParams.get('scope') === 'session';
      const collaborateurs = scopedEmployees(user, data, selection);
      if(!collaborateurs.some(person=>person.id===user.id)){const {documents,...actor}=user;collaborateurs.push(actor);}
      const services = Object.fromEntries(collaborateurs.map(emp => [emp.code_service, data.services?.[emp.code_service] || emp.code_service]));
      const proxy = identity.proxyId ? { id: user.id, name: [user.prenom, user.nom].filter(Boolean).join(' '), actorName: [identity.actor.prenom, identity.actor.nom].filter(Boolean).join(' ') } : null;
      const avatars = await import('./avatar-store.mjs').then(store => store.listAvatars()).catch(() => ({}));
      sendJSON(res, 200, { connectedUserId: user.id, role: user.role, avatars, uploadLimitMb: rosterFromSupabase() ? 3 : null, services: data.services || services, directions: data.directions || {}, ...(sessionOnly ? { collaborateurs: collaborateurs.filter(person => person.id === user.id).map(person => projectDossier(person, user)) } : { collaborateurs: collaborateurs.map(person => projectDossier(person, user)), annuaire: directoryEmployees(data, selection), organigramme: organizationEmployees(data) }), population: selection, proxy, previewUnseen: user.role === 'RH_ADMIN' && !identity.proxyId ? await (await import('./preview-features.mjs')).unseenPreviewCount((identity.actor || identity.user).id) : 0, demo: identity.demo, demoRosterCount: identity.demo ? data.collaborateurs.length : undefined, sandboxSource: process.env.SYNAPSE_SANDBOX_MODE === '1' ? { branch: process.env.SYNAPSE_SANDBOX_BRANCH || 'sandbox-local', revision: process.env.SYNAPSE_SANDBOX_REV || 'local', isolated: true } : null });
      return;
    }
    if(pathname==='/api/core/person' && req.method==='GET'){
      const {user,data}=identity;
      const id=url.searchParams.get('id');
      const professional=directoryEmployees(data,user.role==='RH_ADMIN'?'tous':'courants').find(person=>person.id===id);
      if(!professional){sendJSON(res,404,{error:'Collaborateur indisponible.'});return;}
      const detailed=url.searchParams.get('summary')==='1'?null:scopedEmployees(user,data,'tous').find(person=>person.id===id);
      // Carte publique : coordonnées professionnelles seulement (les champs « vie d'équipe » de l'annuaire n'y figurent pas).
      const card=Object.fromEntries(['id','prenom','nom','email','intitule_poste','code_service','code_direction','telephone_professionnel'].filter(key=>Object.hasOwn(professional,key)).map(key=>[key,professional[key]]));
      sendJSON(res,200,{profile:detailed?projectDossier(detailed, identity.user):card,detailed:Boolean(detailed),service:data.services?.[professional.code_service]||professional.code_service});
      return;
    }
    // Démo : modification possible seulement dans le bac à sable isolé (données copiées, jamais le référentiel).
    const sandboxDemoWrite = Boolean(identity?.demo && identity?.demoAdp && process.env.SYNAPSE_SANDBOX_MODE === '1');
    // Avatars du studio : partagés entre appareils et visibles des collègues (choix de dessin uniquement).
    if (pathname === '/api/core/avatars' && req.method === 'GET') {
      try {
        const avatars = await import('./avatar-store.mjs').then(store => store.listAvatars());
        sendJSON(res, 200, { avatars });
      } catch {
        sendJSON(res, 503, { error: 'Avatars momentanément indisponibles.' });
      }
      return;
    }
    if (pathname === '/api/core/avatar' && req.method === 'POST') {
      if ((identity.demo && !sandboxDemoWrite) || identity.proxyId) { sendJSON(res, 403, { error: 'Avatar enregistré sur cet appareil uniquement (démo ou consultation « en tant que »).' }); return; }
      let payload;
      try { payload = JSON.parse(await readBody(req)); }
      catch { sendJSON(res, 400, { error: 'Avatar non valide.' }); return; }
      if (!payload || !Object.hasOwn(payload, 'config')) { sendJSON(res, 400, { error: 'Avatar non valide.' }); return; }
      try {
        const result = await (await import('./avatar-store.mjs')).saveAvatarFor(identity.user.id, payload.config);
        sendJSON(res, result.code || 200, result.error ? { error: result.error } : result);
      } catch { sendJSON(res, 503, { error: 'Enregistrement de l’avatar momentanément indisponible.' }); }
      return;
    }
    if(pathname==='/api/core/self' && req.method==='POST'){
      if((identity.demo && !sandboxDemoWrite) || identity.user.role!=='RH_ADMIN'){sendJSON(res,403,{error:'Ces informations sont modifiables uniquement par le service RH.'});return;}
      try{
        const payload=JSON.parse(await readBody(req));
        const result=await updateOwnProfile(identity.user.id,payload.empId,payload.fields);
        refreshOwnSessionEmail(req,result.email);
        sendJSON(res,200,result);
      }catch(error){sendJSON(res,error.status||400,{error:error.status?error.message:'Impossible d’enregistrer les informations.'});}
      return;
    }
    // Annuler une modification de fiche depuis l'historique : retour aux valeurs « avant », tracé comme une nouvelle modification.
    if(pathname==='/api/core/person/revert' && req.method==='POST'){
      if((identity.demo && !sandboxDemoWrite) || identity.user.role!=='RH_ADMIN'){sendJSON(res,403,{error:'Annulation réservée aux administrateurs RH.'});return;}
      try{
        const payload=JSON.parse(await readBody(req));
        const empId=String(payload.empId||''),entryId=String(payload.entryId||'');
        const {readJournal,entryKey,storedValue,displayValue}=await import('./audit-log.mjs');
        const journal=await readJournal(100000);
        const entry=journal.find(e=>entryKey(e)===entryId&&e.targetId===empId&&['profile-hr-edit','profile-update','profile-revert','alert-decision-reviewed'].includes(e.type));
        const decision=entry?.type==='alert-decision-reviewed';
        if(!entry){sendJSON(res,404,{error:'Modification introuvable dans l’historique de ce collaborateur.'});return;}
        if(entry.revertedBy){sendJSON(res,409,{error:'Cette modification a déjà été annulée.'});return;}
        const {ALERT_DECISION_FIELDS}=await import('./self-profile.mjs');
        const changes=(entry.changes||[]).filter(c=>(decision?ALERT_DECISION_FIELDS:HR_EDITABLE_FIELDS).includes(c.field));
        if(!changes.length){sendJSON(res,409,{error:'Cette modification ne contient aucun champ annulable.'});return;}
        const current=(await (await import('./roster-store.mjs')).readRosterForWrite()).collaborateurs.find(p=>p.id===empId);
        if(!current){sendJSON(res,404,{error:'Collaborateur introuvable.'});return;}
        const changedSince=changes.filter(c=>displayValue(current[c.field])!==c.after);
        if(changedSince.length){sendJSON(res,409,{error:`Impossible d’annuler : ${changedSince.map(c=>c.label).join(', ')} a été modifié depuis. Annulez d’abord les modifications plus récentes.`});return;}
        const values=Object.fromEntries(changes.map(c=>[c.field,storedValue(c.before)]));
        // Décision d'échéance : la fiche reprend ses anciennes valeurs et l'échéance redevient « à décider ».
        const result=decision?await (await import('./self-profile.mjs')).applyAlertDecisionFields(identity.user.id,empId,values):await updatePersonByHr(identity.user.id,empId,values);
        const undone=decision?await (await import('./alert-decisions.mjs')).revertDecision({empId,decisionKey:entry.decisionKey,changes}):null;
        if(result?.id===identity.user.id)refreshOwnSessionEmail(req,result.email);
        sendJSON(res,200,{...(result||{}),revertOf:entryId,revertedEntry:{at:entry.at,actorName:entry.actorName},...(decision?{decisionReverted:Boolean(undone?.key)}:{})});
      }catch(error){
        if(!error.status)console.error('Annulation de modification impossible :',error);
        sendJSON(res,error.status||500,{error:error.status?error.message:`Impossible d’annuler la modification (${error.code||error.name||'erreur inconnue'}).`});
      }
      return;
    }
    // Lien de connexion envoyé par la RH depuis une fiche (ou après un recrutement).
    if(pathname==='/api/core/access-link'&&['GET','POST'].includes(req.method)){
      if(identity.user.role!=='RH_ADMIN'){sendJSON(res,403,{error:'Envoi des accès réservé aux administrateurs RH.'});return;}
      const {accessStatus,createAccessLink}=await import('./access-link.mjs');
      try{
        if(req.method==='GET'){sendJSON(res,200,await accessStatus(String(url.searchParams.get('id')||'')));return;}
        const payload=JSON.parse(await readBody(req));
        const person=(await loadEmployees()).collaborateurs.find(p=>p.id===String(payload.empId||''));
        const origin=`${req.headers['x-forwarded-proto']||(req.socket.encrypted?'https':'http')}://${req.headers['x-forwarded-host']||req.headers.host}`;
        const result=await createAccessLink({actor:identity.user,person,origin});
        sendJSON(res,200,{...result,empId:person.id});
      }catch(error){sendJSON(res,error.status||500,{error:error.status?error.message:'Le lien de connexion n’a pas pu être créé.'});}
      return;
    }
    // Fiche collaborateur modifiée directement par un administrateur RH (tracée dans le journal des modifications).
    if(pathname==='/api/core/person' && req.method==='POST'){
      if((identity.demo && !sandboxDemoWrite) || identity.user.role!=='RH_ADMIN'){sendJSON(res,403,{error:'Modification des fiches réservée aux administrateurs RH.'});return;}
      try{
        const payload=JSON.parse(await readBody(req));
        const result=await updatePersonByHr(identity.user.id,String(payload.empId||''),payload.fields);
        if(result.id===identity.user.id)refreshOwnSessionEmail(req,result.email);
        sendJSON(res,200,result);
      }catch(error){
        if(!error.status)console.error('Modification de fiche impossible :',error);
        const detail=error instanceof SyntaxError?'demande illisible':error.code||error.name||'erreur inconnue';
        sendJSON(res,error.status||500,{error:error.status?error.message:`Impossible d’enregistrer la fiche (${detail}). Le détail est affiché dans le terminal du serveur.`});
      }
      return;
    }
    if (pathname === '/api/core/photo' && req.method === 'GET') {
      if(identity.demo&&!identity.demoAdp){sendJSON(res,404,{error:'Aucune photo.'});return;}
      const result = await getPhoto({ empId: url.searchParams.get('id'), userId: identity.user.id });
      if (result.error) sendJSON(res, result.code || 400, { error: result.error });
      else {
        res.writeHead(200, { 'Content-Type': result.mime, ...privateHeaders });
        res.end(result.buffer);
      }
      return;
    }
    // Entretiens & performance (RH_ADMIN, MANAGER, COLLABORATEUR) : une seule source de données,
    // entretiens-store.mjs. Les écritures en démo ne sont permises que dans le bac à sable.
    if (await handleEp({ req, res, pathname, url, identity, sendJSON, readBody, headers: privateHeaders })) return;
    if (pathname === '/api/core/photo' && req.method === 'GET') {
      if(identity.demo&&!identity.demoAdp){sendJSON(res,404,{error:'Aucune photo.'});return;}
      const result = await getPhoto({ empId: url.searchParams.get('id'), userId: identity.user.id });
      if (result.error) sendJSON(res, result.code || 400, { error: result.error });
      else {
        res.writeHead(200, { 'Content-Type': result.mime, ...privateHeaders });
        res.end(result.buffer);
      }
      return;
    }    
    // La démo classique reste en lecture seule. Seule la démo lancée par
    // start-sandbox-demo.mjs peut écrire, et ses données sont isolées par révision
    // dans data/.sandbox-demo/<revision>/ (jamais dans le référentiel versionné).
    const sandboxDemoNamespaces = pathname.startsWith('/api/ged/')
      || pathname.startsWith('/api/import/')
      || pathname.startsWith('/api/adp/')
      || pathname.startsWith('/api/leave/')
      || pathname.startsWith('/api/skills/')
      || pathname.startsWith('/api/onboarding/')
      || pathname.startsWith('/api/offboarding/')
      || pathname.startsWith('/api/directory/');
    const writableSandboxDemo = Boolean(
      identity?.demo && identity.demoAdp
      && process.env.SYNAPSE_SANDBOX_MODE === '1'
      && sandboxDemoNamespaces
    );
    // GTA : la démo classique peut consulter les écrans (lecture seule).
    const leaveDemoRead = pathname.startsWith('/api/leave/') && req.method === 'GET';
    // La démo s'appuie sur de vraies fiches du fichier collaborateurs : les lectures
    // (infos personnelles, documents, demandes) passent par les traitements réels,
    // avec les mêmes droits que la personne tirée au hasard ; seules les écritures restent bloquées.
    const demoReadRoutes = ['/api/directory/portal', '/api/ged/hr-requests-list', '/api/skills/list', '/api/onboarding/get', '/api/offboarding/get', '/api/ged/demandes-list', '/api/ged/attestations-list', '/api/ged/my-data', '/api/ged/list', '/api/ged/collecte-get', '/api/ged/self-service', '/api/ged/completeness', '/api/ged/email-status'];
    const demoRead = req.method === 'POST' && demoReadRoutes.includes(pathname);
    if (identity?.demo && pathname.startsWith('/api/') && !writableSandboxDemo && !leaveDemoRead && !demoRead) {
      sendJSON(res, 403, { error: 'Action indisponible en mode démo.' });
      return;
    }

  } catch (error) {
    sendJSON(res, error instanceof SyntaxError ? 400 : 500, { error: 'Impossible de traiter la demande.' });
    return;
  }

  // F2 · Propositions de compétences : le salarié propose, le manager direct (ou le RH) valide.
  if (pathname.startsWith('/api/skills/')) {
    try {
      const { proposeSkill, listSkillProposals, reviewSkillProposal } = await import('./skill-proposals.mjs');
      const reply = result => result.error ? sendJSON(res, result.code || 400, { error: result.error }) : sendJSON(res, 200, result);
      if (pathname === '/api/skills/list' && req.method === 'POST') { reply(await listSkillProposals({ userId: identity.user.id })); return; }
      if (pathname === '/api/skills/propose' && req.method === 'POST') { const body = JSON.parse(await readBody(req)); reply(await proposeSkill({ userId: identity.user.id, skill: body.skill, comment: body.comment })); return; }
      if (pathname === '/api/skills/review' && req.method === 'POST') { const body = JSON.parse(await readBody(req)); reply(await reviewSkillProposal({ userId: identity.user.id, id: body.id, decision: body.decision, message: body.message })); return; }
      sendJSON(res, 404, { error: 'Route inconnue.' });
    } catch (error) {
      sendJSON(res, error instanceof SyntaxError ? 400 : 500, { error: 'Impossible de traiter la proposition.' });
    }
    return;
  }

  // F3 · Parcours d'arrivée : checklist cochée par le manager direct ou le RH.
  // Suivi des échéances (lot 2) · Démarches de sortie : RH et manager direct.
  if (pathname.startsWith('/api/offboarding/')) {
    try {
      const { getOffboarding, checkOffboardingStep } = await import('./offboarding-checklist.mjs');
      const reply = result => result.error ? sendJSON(res, result.code || 400, { error: result.error }) : sendJSON(res, 200, result);
      const body = JSON.parse(await readBody(req) || '{}');
      if (pathname === '/api/offboarding/get' && req.method === 'POST') { reply(await getOffboarding({ userId: identity.user.id, empId: String(body.empId || '') })); return; }
      if (pathname === '/api/offboarding/check' && req.method === 'POST') { reply(await checkOffboardingStep({ userId: identity.user.id, empId: String(body.empId || ''), key: body.key, done: Boolean(body.done) })); return; }
      sendJSON(res, 404, { error: 'Route inconnue.' });
    } catch { sendJSON(res, 400, { error: 'Demande illisible.' }); }
    return;
  }
  // Annuaire · widgets : actualités, événements, ordre des arrivées et messages de bienvenue.
  if (pathname.startsWith('/api/directory/')) {
    try {
      const { readDirectoryPortal, sendWelcome } = await import('./directory-portal.mjs');
      const reply = result => result.error ? sendJSON(res, result.code || 400, { error: result.error }) : sendJSON(res, 200, result);
      const body = req.method === 'POST' ? JSON.parse(await readBody(req) || '{}') : {};
      if (pathname === '/api/directory/portal' && req.method === 'POST') { reply(await readDirectoryPortal({ userId: identity.user.id })); return; }
      if (pathname === '/api/directory/welcome' && req.method === 'POST') { reply(await sendWelcome({ userId: identity.user.id, toId: body.toId, message: body.message })); return; }
      sendJSON(res, 404, { error: 'Route inconnue.' });
    } catch (error) {
      sendJSON(res, error instanceof SyntaxError ? 400 : 500, { error: 'Impossible de traiter la demande.' });
    }
    return;
  }
  if (pathname.startsWith('/api/onboarding/')) {
    try {
      const { getOnboarding, checkOnboardingStep } = await import('./onboarding-checklist.mjs');
      const reply = result => result.error ? sendJSON(res, result.code || 400, { error: result.error }) : sendJSON(res, 200, result);
      const body = req.method === 'POST' ? JSON.parse(await readBody(req) || '{}') : {};
      if (pathname === '/api/onboarding/get' && req.method === 'POST') { reply(await getOnboarding({ userId: identity.user.id, empId: body.empId })); return; }
      if (pathname === '/api/onboarding/check' && req.method === 'POST') { reply(await checkOnboardingStep({ userId: identity.user.id, empId: body.empId, key: body.key, done: Boolean(body.done) })); return; }
      sendJSON(res, 404, { error: 'Route inconnue.' });
    } catch (error) {
      sendJSON(res, error instanceof SyntaxError ? 400 : 500, { error: 'Impossible de traiter le parcours d’arrivée.' });
    }
    return;
  }

  // Module GTA : congés, absences, télétravail (leave-api.mjs).
  if (pathname.startsWith('/api/leave/')) {
    try {
      await handleLeaveApi({ req, res, url, pathname, identity, readBody, sendJSON, sendCSV, privateHeaders, attachment });
    } catch (error) {
      sendJSON(res, error instanceof SyntaxError ? 400 : 500, { error: error.message?.includes('volumineux') ? error.message : 'Impossible de traiter la demande GTA.' });
    }
    return;
  }

  // Les exports et le suivi des visites sont réservés au compte RH.
  if (pathname.startsWith('/api/adp/')) {
    if (identity.user.role !== 'RH_ADMIN') { sendJSON(res, 403, { error: 'Fonction réservée aux RH.' }); return; }
    try {
      const people = scopedEmployees(identity.user, identity.data);
      // Nouveautés à tester : activation par compte RH, avis des testeurs (jamais en « en tant que »).
      if (pathname === '/api/adp/preview' || pathname === '/api/adp/preview/feedback') {
        // (mode « en tant que » : mêmes droits que le profil choisi)
        const preview = await import('./preview-features.mjs');
        const actor = identity.actor || identity.user;
        if (pathname === '/api/adp/preview' && req.method === 'GET') { sendJSON(res, 200, await preview.listPreviewFeatures(actor.id)); return; }
        if (req.method !== 'POST') { sendJSON(res, 405, { error: 'Méthode non autorisée.' }); return; }
        const payload = JSON.parse(await readBody(req) || '{}');
        const result = pathname.endsWith('/feedback') ? await preview.addPreviewFeedback(actor, payload) : await preview.changePreview(actor.id, payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error }); else sendJSON(res, 200, result);
        return;
      }
      // Analyses Synapse (nouveauté en test) : réservée aux comptes RH qui l'ont activée.
      if (pathname.startsWith('/api/adp/analyses/')) {
        // (mode « en tant que » : mêmes droits que le profil choisi)
        const actor = identity.actor || identity.user;
        const { isPreviewEnabled } = await import('./preview-features.mjs');
        if (!await isPreviewEnabled(actor.id, 'analyses')) { sendJSON(res, 403, { error: 'Activez d’abord « Analyses Synapse » dans les nouveautés à tester.' }); return; }
        const agent = await import('./analytics-agent.mjs');
        // Agent réel seulement avec une clé, et jamais en démonstration (réponses préparées).
        const llm = identity.demo ? null : agent.claudeClient();
        if (pathname === '/api/adp/analyses/suggestions' && req.method === 'GET') {
          const { dictionary, loadLake } = await import('./analytics-lake.mjs');
          const lake = await loadLake(identity.data);
          sendJSON(res, 200, { suggestions: agent.SUGGESTIONS.map(s => s.question), mode: llm ? 'agent' : 'demo', dictionary: dictionary(lake), sources: lake.sources, updatedAt: lake.updatedAt });
          return;
        }
        if (pathname === '/api/adp/analyses/pins' && req.method === 'GET') { sendJSON(res, 200, { pins: await agent.listPins(actor.id) }); return; }
        if (req.method !== 'POST') { sendJSON(res, 405, { error: 'Méthode non autorisée.' }); return; }
        const payload = JSON.parse(await readBody(req) || '{}');
        let result;
        if (pathname === '/api/adp/analyses/ask') result = await agent.analyze({ data: identity.data, question: payload.question, plan: payload.plan || null, llm });
        else if (pathname === '/api/adp/analyses/pins') result = await agent.changePins(actor.id, payload);
        else if (pathname === '/api/adp/analyses/export-log') {
          const format = ['png', 'csv'].includes(payload.format) ? payload.format : null, rows = Number(payload.rows);
          result = !format || !Number.isInteger(rows) || rows < 0 || rows > 10000 ? { error: 'Export invalide.', code: 400 }
            : { ok: true, journalSummary: `« ${String(payload.question || '').slice(0, 160)} » · ${format.toUpperCase()} · ${rows} groupe${rows > 1 ? 's' : ''} agrégé${rows > 1 ? 's' : ''} (aucune donnée individuelle)` };
        } else result = { error: 'Route inconnue.', code: 404 };
        if (result.error) sendJSON(res, result.code || 400, { error: result.error, ...(result.refused ? { refused: true } : {}) }); else sendJSON(res, 200, result);
        return;
      }
      // Trace d'un export de données collaborateurs (Administration ou Tableau de bord) : le fichier est fabriqué
      // dans le navigateur ; le serveur enregistre seulement qui exporte quoi, jamais les données exportées.
      if (pathname === '/api/adp/export-log' && req.method === 'POST') {
        // (mode « en tant que » : mêmes droits que le profil choisi)
        const { describeExport } = await import('./export-log.mjs');
        const result = describeExport(JSON.parse(await readBody(req) || '{}'));
        if (result.error) sendJSON(res, 400, { error: result.error }); else sendJSON(res, 200, result);
        return;
      }
      // Page Administration : réservée aux RH (y compris en mode « en tant que » un autre RH).
      if (pathname.startsWith('/api/adp/settings/')) {
        // (mode « en tant que » : mêmes droits que le profil choisi)
        const settings = await import('./settings-admin.mjs');
        const actor = identity.actor || identity.user;
        if (pathname === '/api/adp/settings/referentiels' && req.method === 'GET') { sendJSON(res, 200, settings.listReferentials(identity.data)); return; }
        // RGPD : profils (y compris archivés et anonymisés), durées de conservation, archives arrivées à échéance.
        if (pathname === '/api/adp/settings/rgpd' && req.method === 'GET') { sendJSON(res, 200, settings.gdprOverview(identity.data)); return; }
        if (pathname === '/api/adp/settings/erase-notice' && req.method === 'GET') {
          const person = identity.data.collaborateurs.find(p => String(p.id) === String(url.searchParams.get('empId')));
          if (!person) { sendJSON(res, 404, { error: 'Profil introuvable.' }); return; }
          const { isNoticeEmailConfigured } = await import('./otp-mailer.mjs');
          const reason = url.searchParams.get('reason') || 'conservation', method = ['delete', 'archive'].includes(url.searchParams.get('method')) ? url.searchParams.get('method') : 'anonymize';
          sendJSON(res, 200, { ...settings.noticeRecipient(person), ...settings.erasureNotice({ person, reason, method, actor, settings: identity.data.rgpd?.conservation }), simulated: Boolean(identity.demo) || !isNoticeEmailConfigured() });
          return;
        }
        if (['/api/adp/settings/erase', '/api/adp/settings/service', '/api/adp/settings/referentiel', '/api/adp/settings/conservation'].includes(pathname) && req.method === 'POST') {
          const payload = JSON.parse(await readBody(req) || '{}');
          let result;
          if (pathname.endsWith('/erase')) {
            // Démonstration ou envoi non configuré : l'e-mail est simulé (aucun envoi réel).
            const mailer = await import('./otp-mailer.mjs');
            const notifier = identity.demo || !mailer.isNoticeEmailConfigured() ? async () => ({ ok: true, simulated: true }) : mailer.sendNoticeEmail;
            result = await settings.eraseProfile({ actor, ...payload, notifier });
          } else if (pathname.endsWith('/conservation')) result = await settings.saveConservation({ actor, values: payload });
          else if (pathname.endsWith('/service')) result = await settings.createService({ actor, ...payload });
          else result = await settings.changeReferential({ actor, ...payload });
          if (result.error) sendJSON(res, result.code || 400, { error: result.error, ...(result.emailFailed ? { emailFailed: true } : {}) }); else sendJSON(res, 200, result);
          return;
        }
        sendJSON(res, 404, { error: 'Route inconnue.' });
        return;
      }
      // Rapport PDF et présentation PowerPoint : mêmes filtres que l'écran, mêmes calculs.
      if ((pathname === '/api/adp/analytics.pdf' || pathname === '/api/adp/presentation.pptx') && req.method === 'GET') {
        const today=url.searchParams.get('date')||civilToday(),periodStart=url.searchParams.get('debut')||today.slice(0,4)+'-01-01';
        if(!isCivilDate(today)||today>civilToday()||!isCivilDate(periodStart)||periodStart>today){sendJSON(res,400,{error:'Vérifiez le début et la fin de période.'});return;}
        const filters={population:url.searchParams.getAll('population'),periodStart,includeProviders:url.searchParams.get('prestataires')!=='0'};
        for(const [key,size] of [['direction',40],['service',40],['contrat',30],['classification',50],['etablissement',40],['sexe',10]])filters[key]=url.searchParams.getAll(key).map(value=>value.slice(0,size));
        if(Object.values(filters).some(value=>Array.isArray(value)&&value.length>100)){sendJSON(res,400,{error:'Trop de valeurs sélectionnées.'});return;}
        const analysis=analyzeWorkforce(scopedEmployees(identity.user,identity.data,'tous'),filters,identity.data.services,today);
        // Turnover et absentéisme sur toutes les fiches filtrées ; Index égalité sur l'année civile, toute l'entreprise.
        const [{readHrHistory},{computeTurnover,computeAbsenteeism,selectPeriodPopulation},{computeEqualityIndex}]=await Promise.all([import('./hr-history.mjs'),import('./hr-rates.js'),import('./equality-index.js')]);
        const everyone=scopedEmployees(identity.user,identity.data,'tous'),ids=new Set(identity.data.collaborateurs.map(p=>p.id));
        const scopeAll=selectAnalyticsPeople(everyone,{...filters,population:'tous'},today);
        const rateScope=selectPeriodPopulation(scopeAll,filters.population.length?filters.population:['courants'],periodStart,today);
        const [absenceHistory,equalityHistory]=await Promise.all([readHrHistory('absences',ids),readHrHistory('equality',ids)]);
        const yearEnd=today.slice(0,4)+'-12-31',equality=computeEqualityIndex(everyone,equalityHistory.items,yearEnd<today?yearEnd:today,today.slice(0,4)+'-01-01');
        const absenteeism=computeAbsenteeism(rateScope,absenceHistory.items,periodStart,today,identity.data.services);
        const turnover=computeTurnover(rateScope.filter(p=>p.type_contrat==='CDI'),periodStart,today,identity.data.services);
        if(pathname==='/api/adp/presentation.pptx'){
          let buildPresentation,SECTIONS;
          try{({buildPresentation,SECTIONS}=await import('./presentation-ppt.mjs'));await import('pptxgenjs');}
          catch{sendJSON(res,503,{error:'Le module PowerPoint n’est pas installé. Lancez « npm install » puis redémarrez le serveur.'});return;}
          // Index égalité de la présentation : dernière année civile complète (année légale).
          const lastYear=String(Number(today.slice(0,4))-1),legalEquality=computeEqualityIndex(everyone,equalityHistory.items,lastYear+'-12-31',lastYear+'-01-01');
          const text=(name,max)=>String(url.searchParams.get(name)||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max);
          const sections=url.searchParams.getAll('rubrique').filter(key=>SECTIONS.some(([id])=>id===key));
          // Période courte (moins de 3 mois) : les courbes montrent aussi les 12 derniers mois, pour donner la tendance.
          const shortPeriod=(Date.parse(today)-Date.parse(periodStart))/86400000<85;
          let trend=null;
          if(shortPeriod){
            const d=new Date(today+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-11,1);const trendStart=d.toISOString().slice(0,10);
            const trendScope=selectPeriodPopulation(scopeAll,filters.population.length?filters.population:['courants'],trendStart,today);
            trend={start:trendStart,absenteeismMonths:computeAbsenteeism(trendScope,absenceHistory.items,trendStart,today,identity.data.services).months};
          }
          const pptx=await buildPresentation({analysis,scopeAll,rateScope,today,periodStart,turnover,absenteeism,trend,equality:legalEquality.calculable?legalEquality:equality,
            directions:identity.data.directions||{},description:analysis.description,
            options:{audience:url.searchParams.get('public')==='comex'?'comex':'codir',sections,title:text('titre',90),subtitle:text('sous_titre',140),confidential:text('mention',60)}});
          res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'Content-Disposition':`attachment; filename="Synapse360-tableau-de-bord-${today}.pptx"`,...privateHeaders});
          res.end(pptx);
          return;
        }
        const pdf=generateBiPdf({people:analysis.people,services:identity.data.services,today,filters:{description:analysis.description},analysis,
          turnover:computeTurnover(rateScope,periodStart,today,identity.data.services),
          absenteeism:{...absenteeism,fictional:absenceHistory.fictional},equality:{...equality,fictional:equalityHistory.fictional}});
        res.writeHead(200, {'Content-Type':'application/pdf',
          'Content-Disposition':'attachment; filename="Synapse360-analyse-RH.pdf"',...privateHeaders});
        res.end(pdf);
        return;
      }
      if (pathname === '/api/adp/visites' && req.method === 'GET') {
        sendJSON(res, 200, { rows: await listVisits(people) });
        return;
      }
      if (pathname === '/api/adp/visites' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const person = people.find(emp => emp.id === payload?.empId);
        if (!person) { sendJSON(res, 404, { error: 'Collaborateur introuvable dans le périmètre courant.' }); return; }
        const result = await saveVisit(person.id, payload, undefined, [identity.user.prenom, identity.user.nom].filter(Boolean).join(' '));
        sendJSON(res, result.error ? 400 : 200, result);
        return;
      }
      // Parcours d'arrivée : tâches RH « visite médicale / période d'essai à renseigner » (mêmes règles que la cloche).
      if (pathname === '/api/adp/arrivees-suivi' && req.method === 'GET') {
        const [{ arrivalFollowItems }, { readVisits }, { loadJsonStore }] = await Promise.all([import('./notifications-api.mjs'), import('./adp-medical.mjs'), import('./roster-store.mjs')]);
        const { runtimeDirectory } = await import('./core-data.mjs');
        const trialEvents = await loadJsonStore(path.resolve(runtimeDirectory, 'adp-periodes-essai.json'), []);
        sendJSON(res, 200, { items: arrivalFollowItems(identity.user, people, await readVisits(), trialEvents, identity) });
        return;
      }
      // Dossier collaborateur · Suivi RH : historique des visites et de la période d'essai (RH uniquement, périmètre courant).
      if (pathname === '/api/adp/visites/historique' && req.method === 'GET') {
        const person = people.find(emp => emp.id === url.searchParams.get('empId'));
        if (!person) { sendJSON(res, 404, { error: 'Collaborateur introuvable dans le périmètre courant.' }); return; }
        const [row] = await listVisits([person]);
        sendJSON(res, 200, { summary: row, history: await visitHistory(person), types: VISIT_TYPE_LABELS });
        return;
      }
      if (pathname === '/api/adp/visites/supprimer' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await deleteVisit(String(payload?.id || ''), new Set(people.map(emp => emp.id)));
        sendJSON(res, result.error ? result.code || 400 : 200, result);
        return;
      }
      if (pathname === '/api/adp/essai' && (req.method === 'GET' || req.method === 'POST')) {
        const essai = await import('./adp-essai.mjs');
        const payload = req.method === 'POST' ? JSON.parse(await readBody(req)) : {};
        const person = people.find(emp => emp.id === String(req.method === 'GET' ? url.searchParams.get('empId') : payload?.empId || ''));
        if (!person) { sendJSON(res, 404, { error: 'Collaborateur introuvable dans le périmètre courant.' }); return; }
        if (req.method === 'POST') {
          const { applyAlertDecisionFields } = await import('./self-profile.mjs');
          const result = await essai.addTrialEvent({ actor: identity.user, person, payload, applyFields: fields => applyAlertDecisionFields(identity.user.id, person.id, fields) });
          if (result.error) { sendJSON(res, result.code || 400, { error: result.error }); return; }
          // La fiche a pu changer (confirmation, renouvellement, sortie) : on relit le référentiel.
          Object.assign(person, (await loadEmployees()).collaborateurs.find(emp => emp.id === person.id) || {});
        }
        sendJSON(res, 200, { summary: essai.trialSummary(person, await essai.listTrialEvents(person.id)), labels: essai.TRIAL_EVENT_LABELS });
        return;
      }
      if (pathname === '/api/adp/essai/supprimer' && req.method === 'POST') {
        const { deleteTrialEvent } = await import('./adp-essai.mjs');
        const payload = JSON.parse(await readBody(req));
        const result = await deleteTrialEvent(String(payload?.id || ''), new Set(people.map(emp => emp.id)));
        sendJSON(res, result.error ? result.code || 400 : 200, result);
        return;
      }
      if ((pathname === '/api/adp/visites.csv' || pathname === '/api/adp/visites.xlsx') && req.method === 'GET') {
        const filter = url.searchParams.get('filter') || 'toOrganize';
        if (!VISIT_FILTERS.includes(filter)) { sendJSON(res, 400, { error: 'Filtre de visites inconnu.' }); return; }
        const search = (url.searchParams.get('q') || '').slice(0, 120);
        const all = await listVisits(people), selected = filterVisits(all, filter, search), today = civilToday();
        const { buildVisitWorkbook, exportStatus } = await import('./adp-medical-export.mjs');
        if (pathname.endsWith('.xlsx')) {
          const { sheets, filename } = buildVisitWorkbook({ visits: { all, selected }, people, everyone: identity.data.collaborateurs,
            services: identity.data.services, directions: identity.data.directions, filter, search, today });
          const { buildXlsx } = await import('./xlsx-writer.js');
          const file = Buffer.from(await buildXlsx(sheets).arrayBuffer());
          res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': attachment('attachment', filename), ...privateHeaders });
          res.end(file);
          return;
        }
        const safe = value => /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
        const labels = { overdue: 'En retard', upcoming: 'À planifier', none: 'Aucune visite enregistrée', toSet: 'Échéance à renseigner', ok: 'À jour' };
        const csv = rowsToCSV(selected.map(row => ({
          matricule: safe(row.empId), nom: safe(row.nom), prenom: safe(row.prenom),
          type_visite: row.type, derniere_visite: row.date, prochaine_echeance: row.nextDate,
          statut: labels[exportStatus(row)],
        })), ['matricule', 'nom', 'prenom', 'type_visite', 'derniere_visite', 'prochaine_echeance', 'statut']);
        sendCSV(res, 200, 'Synapse360-visites-medicales.csv', '\uFEFF' + csv);
        return;
      }
      sendJSON(res, 404, { error: 'Action ADP inconnue.' });
    } catch (error) {
      sendJSON(res, error instanceof SyntaxError ? 400 : 500, { error: 'Impossible de traiter la demande ADP.' });
    }
    return;
  }

  // ---- Routes API d'import ----
  if (pathname.startsWith('/api/import')) {
    if (identity.user.role !== 'RH_ADMIN') { sendJSON(res, 403, { error: 'Import réservé à RH_ADMIN.' }); return; }
    try {
      const gta = url.searchParams.get('type') === 'gta';
      const dossierOnly = url.searchParams.get('type') === 'dossier';
      if (gta && req.method === 'GET' && pathname === '/api/import/export') {
        sendCSV(res, 200, 'donnees_gta.csv', await exportLeaveCsv(identity.user, identity.data));
        return;
      }
      if (gta && req.method === 'POST' && ['/api/import/analyze', '/api/import/execute'].includes(pathname)) {
        const { csvContent } = JSON.parse(await readBody(req));
        if (typeof csvContent !== 'string' || !csvContent.trim()) {
          sendJSON(res, 400, { error: 'Contenu CSV manquant.' }); return;
        }
        const execute = pathname.endsWith('/execute');
        const run = () => importLeaveCsv({ csv: csvContent, user: identity.user, data: identity.data, today: civilToday(), execute });
        sendJSON(res, 200, execute ? await serializeLeaveWrite(run) : await run());
        return;
      }

      // GET /api/import/template — modèle CSV
      if (pathname === '/api/import/template' && req.method === 'GET') {
        sendCSV(res, 200, gta ? 'matrice_gta.csv' : 'matrice_dossier_collaborateur.csv', gta ? leaveTemplate() : generateTemplate());
        return;
      }

      // GET /api/import/history — historique
      if (pathname === '/api/import/history' && req.method === 'GET') {
        const history = await getHistory();
        sendJSON(res, 200, { history });
        return;
      }

      // POST /api/import/analyze — analyser un fichier
      if (pathname === '/api/import/analyze' && req.method === 'POST') {
        const body = await readBody(req);
        const payload = JSON.parse(body);
        if (typeof payload.csvContent !== 'string' || !payload.csvContent.trim()) { sendJSON(res, 400, { error: 'Contenu CSV manquant.' }); return; }
        if (!payload.mode) { sendJSON(res, 400, { error: 'Mode d\'import manquant.' }); return; }
        const result = await analyzeImport({
          csvContent: payload.csvContent,
          filename: payload.filename || 'import.csv',
          mode: payload.mode,
          dossierOnly, userId: identity.user.id
        });
        sendJSON(res, 200, result);
        return;
      }

      // POST /api/import/execute — exécuter l'import
      if (pathname === '/api/import/execute' && req.method === 'POST') {
        const body = await readBody(req);
        const payload = JSON.parse(body);
        if (typeof payload.csvContent !== 'string' || !payload.csvContent.trim()) { sendJSON(res, 400, { error: 'Contenu CSV manquant.' }); return; }
        if (!payload.mode) { sendJSON(res, 400, { error: 'Mode d\'import manquant.' }); return; }
        if (!payload.acceptedRowLines || !Array.isArray(payload.acceptedRowLines)) {
          sendJSON(res, 400, { error: 'Lignes acceptées manquantes.' }); return;
        }
        const result = await withRosterLock(() => executeImport({
          csvContent: payload.csvContent,
          filename: payload.filename || 'import.csv',
          mode: payload.mode,
          dossierOnly, userId: identity.user.id,
          acceptedRowLines: payload.acceptedRowLines,
          acceptedWarnings: payload.acceptedWarnings || []
        }));
        sendJSON(res, 200, result);
        return;
      }

      // POST /api/import/rejected — télécharger les lignes rejetées
      if (pathname === '/api/import/rejected' && req.method === 'POST') {
        const body = await readBody(req);
        const payload = JSON.parse(body);
        const analysis = await analyzeImport({
          csvContent: payload.csvContent,
          filename: payload.filename || 'import.csv',
          mode: payload.mode || 'create_modify',
          dossierOnly, userId: identity.user.id
        });
        const rejectedRows = analysis.rows.filter(r => r.state === 'error').map(r => ({
          ligne: r.line,
          collaborateur: r.id,
          motif: r.errors.map(e => `${e.column}: ${e.problem}`).join(' | ')
        }));
        const csv = rowsToCSV(rejectedRows, ['ligne', 'collaborateur', 'motif']);
        sendCSV(res, 200, 'lignes_rejetees.csv', csv);
        return;
      }

      // POST /api/import/corrected — télécharger un CSV corrigé depuis l'aperçu
      if (pathname === '/api/import/corrected' && req.method === 'POST') {
        const body = await readBody(req);
        const payload = JSON.parse(body);
        // payload.rows = tableau de { line, data: {col: val} }
        const rows = payload.rows || [];
        const headers = payload.headers || COLUMN_NAMES;
        const csv = rowsToCSV(rows.map(r => r.data || r), headers);
        sendCSV(res, 200, 'csv_corrige.csv', csv);
        return;
      }

      // Rapport d'import : JSON (affichage), Excel ou CSV.
      // POST /api/import/report — rapport prévisionnel : le fichier est réanalysé côté serveur (aucune écriture).
      // GET /api/import/report/:id — rapport définitif, reconstruit depuis l'historique côté serveur.
      const reportId = pathname.match(/^\/api\/import\/report\/(IMP-\d+)$/)?.[1];
      if ((pathname === '/api/import/report' && req.method === 'POST') || (reportId && req.method === 'GET')) {
        const format = url.searchParams.get('format') || (reportId ? 'json' : 'csv');
        if (!['json', 'csv', 'xlsx'].includes(format)) { sendJSON(res, 400, { error: 'Format de rapport inconnu.' }); return; }
        const report = await import('./import-report.mjs');
        const nameOf = id => { const person = identity.data.collaborateurs.find(p => p.id === id); return person ? `${person.prenom} ${person.nom}` : id || ''; };
        let model;
        if (reportId) {
          const record = (await getHistory()).find(item => item.id === reportId);
          if (!record) { sendJSON(res, 404, { error: 'Import introuvable dans l’historique.' }); return; }
          model = report.reportFromHistory(record, { authorName: nameOf(record.userId) });
        } else {
          const payload = JSON.parse(await readBody(req));
          const type = dossierOnly ? 'dossier' : 'referentiel';
          if (typeof payload.csvContent === 'string' && payload.csvContent.trim()) {
            const analysis = await analyzeImport({ csvContent: payload.csvContent, filename: payload.filename || 'import.csv', mode: payload.mode || 'create_modify', dossierOnly, userId: identity.user.id });
            model = report.reportFromAnalysis(analysis, { filename: payload.filename || 'import.csv', mode: payload.mode || 'create_modify', type, authorName: nameOf(identity.user.id) });
          } else {
            // Compatibilité : ancien appel avec le bilan et les lignes déjà analysées.
            model = report.reportFromAnalysis({ status: payload.status, summary: payload.summary, rows: Array.isArray(payload.rows) ? payload.rows : [] },
              { filename: payload.filename || 'import.csv', mode: payload.mode || 'create_modify', type, authorName: nameOf(identity.user.id) });
          }
        }
        if (format === 'json') { sendJSON(res, 200, { report: model }); return; }
        if (format === 'csv') { sendCSV(res, 200, report.reportFilename(model, 'csv'), report.reportCsv(model)); return; }
        const { buildXlsx } = await import('./xlsx-writer.js');
        const file = Buffer.from(await buildXlsx(report.reportSheets(model)).arrayBuffer());
        res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': attachment('attachment', report.reportFilename(model, 'xlsx')), ...privateHeaders });
        res.end(file);
        return;
      }

      sendJSON(res, 404, { error: 'Route API inconnue.' });
      return;
    } catch (err) {
      sendJSON(res, 500, { error: 'Erreur serveur : ' + err.message });
      return;
    }
  }

  // ---- Routes API GED ----
  if (pathname.startsWith('/api/ged')) {
    try {
      // POST /api/ged/upload — déposer un document
      if (pathname === '/api/ged/upload' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => uploadDocument(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/list — lister les documents d'un collaborateur
      if (pathname === '/api/ged/list' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await listDocuments(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/download — télécharger un document
      if (pathname === '/api/ged/download' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await downloadDocument(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else {
          res.writeHead(200, { 'Content-Type': result.mime, 'Content-Disposition': attachment('attachment', result.filename), ...privateHeaders });
          res.end(result.buffer);
        }
        return;
      }

      // POST /api/ged/preview — prévisualiser un document (inline)
      if (pathname === '/api/ged/preview' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await downloadDocument(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else {
          res.writeHead(200, { 'Content-Type': result.mime, 'Content-Disposition': attachment('inline', result.filename), ...privateHeaders });
          res.end(result.buffer);
        }
        return;
      }

      // POST /api/ged/replace — remplacer un document
      if (pathname === '/api/ged/replace' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => replaceDocument(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/statut — changer le statut
      if (pathname === '/api/ged/statut' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => changeDocStatut(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/recategorize — reclasser un document dans un autre type (RH)
      if (pathname === '/api/ged/recategorize' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => recategorizeDocument(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/visibility — changer la visibilité
      if (pathname === '/api/ged/visibility' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => changeDocVisibility(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/confirm-embauche — confirmer la provenance d'embauche
      if (pathname === '/api/ged/confirm-embauche' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => confirmEmbaucheProvenance(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/photo-upload — upload/remplacement photo
      if (pathname === '/api/ged/photo-upload' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await withRosterLock(() => uploadPhoto(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/photo — récupérer une photo
      if (pathname === '/api/ged/photo' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await getPhoto(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else {
          res.writeHead(200, { 'Content-Type': result.mime, ...privateHeaders });
          res.end(result.buffer);
        }
        return;
      }

      // POST /api/ged/collecte-open — ouvrir une collecte
      if (pathname === '/api/ged/collecte-open' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await openCollecte(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/collecte-relance — relancer le salarié (collecte ouverte)
      if (pathname === '/api/ged/collecte-relance' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await remindCollecte(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/collecte-close — fermer une collecte
      if (pathname === '/api/ged/collecte-close' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await closeCollecte(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/collecte-get — consulter une collecte
      if (pathname === '/api/ged/collecte-get' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await getCollecte(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/demande-submit — soumettre une demande de modification
      if (pathname === '/api/ged/demande-submit' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => submitDemande(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/demande-review — décision RH sur une demande
      if (pathname === '/api/ged/demande-review' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => reviewDemande(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // Demandes RH libres depuis Mon espace (RIB, formation, matériel, autre).
      if (['/api/ged/hr-request-submit', '/api/ged/hr-requests-list', '/api/ged/hr-request-review'].includes(pathname) && req.method === 'POST') {
        const { submitHrRequest, listHrRequests, reviewHrRequest } = await import('./hr-requests.mjs');
        const person = identity.data?.collaborateurs?.find(item => item.id === identity.user.id) || {};
        const user = { ...identity.user, prenom: person.prenom, nom: person.nom };
        const payload = pathname === '/api/ged/hr-requests-list' ? {} : JSON.parse(await readBody(req) || '{}');
        const result = pathname === '/api/ged/hr-request-submit' ? await submitHrRequest({ user, ...payload })
          : pathname === '/api/ged/hr-request-review' ? await reviewHrRequest({ user, ...payload })
          : await listHrRequests({ user });
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/attestation-request — le salarié demande une attestation (F1)
      if (pathname === '/api/ged/attestation-request' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => requestAttestation(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/attestation-review — le service RH génère ou refuse (F1)
      if (pathname === '/api/ged/attestation-review' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => reviewAttestationRequest(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/my-data — télécharger mes données (PDF, droit d'accès RGPD, F4)
      if (pathname === '/api/ged/my-data' && req.method === 'POST') {
        const result = await exportMyData({ userId: identity.user.id });
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else {
          res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': attachment('attachment', result.filename), ...privateHeaders });
          res.end(result.buffer);
        }
        return;
      }

      // POST /api/ged/attestations-list — mes demandes d'attestation (toutes pour le RH)
      if (pathname === '/api/ged/attestations-list' && req.method === 'POST') {
        const result = await listAttestationRequests({ userId: identity.user.id });
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/demandes-list — lister les demandes (RH_ADMIN)
      if (pathname === '/api/ged/demandes-list' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await listDemandes(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/self-service — infos self-service
      if (pathname === '/api/ged/self-service' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await getSelfServiceInfo(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/audit — journal d'audit (RH_ADMIN)
      if (pathname === '/api/ged/completeness' && req.method === 'POST') {
        const result = await dossierCompleteness({ userId: identity.user.id });
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      if (pathname === '/api/ged/audit' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await getAuditLog(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/delete — supprimer un document
      if (pathname === '/api/ged/delete' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => deleteDocument(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // État du canal e-mail, affiché avant la génération d'un lot (désactivé en démo et en bac à sable).
      if (pathname === '/api/ged/email-status' && req.method === 'POST') {
        if (identity.user.role !== 'RH_ADMIN') { sendJSON(res, 403, { error: 'Réservé au service RH.' }); return; }
        sendJSON(res, 200, { available: !identity.demo && generatedDocumentEmailAvailable() });
        return;
      }
      // Un lot conserve les mêmes contrôles et le même verrou d'écriture que la génération unitaire.
      if (pathname === '/api/ged/generate-batch' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => generateDocumentBatch(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, { ...result, emailAvailable: !identity.demo && generatedDocumentEmailAvailable() });
        return;
      }

      // POST /api/ged/generate — générer un document type en PDF (RH_ADMIN)
      if (pathname === '/api/ged/generate' && req.method === 'POST') {
        const payload = { ...JSON.parse(await readBody(req)), userId: identity.user.id };
        const result = await writeGed(() => generateDocument(payload));
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, { ...result, emailAvailable: !identity.demo && generatedDocumentEmailAvailable() });
        return;
      }

      if (pathname === '/api/ged/email' && req.method === 'POST') {
        if (identity.demo || identity.user.role !== 'RH_ADMIN') {
          sendJSON(res, 403, { error: 'Envoi réservé au service RH hors démo.' });
          return;
        }
        const { docId } = JSON.parse(await readBody(req));
        if (typeof docId !== 'string' || !docId) {
          sendJSON(res, 400, { error: 'Document non précisé.' });
          return;
        }
        const result = await emailGeneratedDocument({ docId, userId: identity.user.id });
        if (result.error) sendJSON(res, result.code, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      sendJSON(res, 404, { error: 'Route GED inconnue.' });
      return;
    } catch (err) {
      sendJSON(res, 500, { error: 'Erreur serveur GED : ' + err.message });
      return;
    }
  }

  // ---- Fichiers statiques ----
  // Blocage de l'accès direct au stockage privé (data/ged et data/photos)
  try {
    const target = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    const relative = path.relative(root, target);
    if (relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep).some(p => p.startsWith('.'))) {
      res.writeHead(403, plainText); res.end('Accès refusé'); return;
    }
    // Le référentiel, les imports, les comptes et les pièces restent privés.
    if (relative === 'data' || relative.startsWith('data' + path.sep) ||
        !['.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.svg', '.woff2'].includes(path.extname(target))) {
      res.writeHead(403, plainText); res.end('Accès refusé'); return;
    }
    const ext = path.extname(target);
    const isImage = ['.png', '.jpg', '.jpeg', '.woff2'].includes(ext);
    const contentType = (types[ext] || 'application/octet-stream') + (isImage ? '' : '; charset=utf-8');
    // Scripts, styles, polices et images : le navigateur garde sa copie et demande seulement si elle a changé
    // (réponse 304 sans contenu). Sans cela, chaque changement de module retéléchargeait 2 à 3 Mo.
    // Les pages HTML restent « no-store » : elles ne sont jamais conservées.
    if (ext !== '.html') {
      const info = await stat(target);
      const etag = `W/"${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}"`;
      const headers = { 'Cache-Control': 'no-cache', 'ETag': etag, 'Vary': 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff', 'Content-Type': contentType };
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
      const content = await readFile(target);
      const compressible = ['.css', '.js', '.svg'].includes(ext);
      const compressed = compressResponses && compressible && content.length > 1024 && acceptsGzip(req);
      res.writeHead(200, compressed ? { ...headers, 'Content-Encoding': 'gzip' } : headers);
      res.end(compressed ? gzipSync(content, { level: 4 }) : content);
      return;
    }
    // Recette : bandeau « ENVIRONNEMENT DE RECETTE » et titre préfixé sur toutes les pages.
    const data = isRecette() ? markRecettePage(await readFile(target, 'utf8')) : await readFile(target);
    const content = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const compressed = compressResponses && content.length > 1024 && acceptsGzip(req);
    res.writeHead(200, { ...privateHeaders, 'Content-Type': contentType, 'Vary': 'Accept-Encoding', ...(compressed ? { 'Content-Encoding': 'gzip' } : {}) });
    res.end(compressed ? gzipSync(content, { level: 4 }) : content);
  } catch { res.writeHead(404, plainText); res.end('Page introuvable'); }
}

// Sur Vercel, pas de serveur permanent : api/index.mjs appelle handleRequest à chaque requête.
if (!process.env.VERCEL) http.createServer(handleRequest).listen(port, '0.0.0.0', () => {
  console.log(`Synapse 360 : http://localhost:${port}`);
  // Rattrapage : les comptes rendus d'entretiens déjà signés rejoignent la GED des salariés (hors tests automatiques).
  // Sauté dans Bolt (exécution dans le navigateur, trop lente pour 800 PDF) : l'archivage à la signature reste actif.
  if (!process.env.NODE_TEST_CONTEXT && !process.versions?.webcontainer && process.env.SYNAPSE_ARCHIVE_INTERVIEWS !== '0') {
    Promise.all([import('./core-data.mjs'), import('./entretiens-ged.mjs')])
      .then(async ([{ dataFile }, { archiveAllSignedInterviews }]) => archiveAllSignedInterviews(JSON.parse(await readFile(dataFile, 'utf8'))))
      .then(({ added }) => { if (added) console.log(`GED : ${added} compte(s) rendu(s) d’entretien signé(s) archivé(s).`); })
      .catch(error => console.error('Archivage des entretiens signés impossible :', error.message));
  }
});



