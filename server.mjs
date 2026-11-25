import { withRosterLock } from './core-data.mjs';
import {computeAllAlerts,alertResponse} from './alert-services.js';
import {probationDuration} from './periodeEssaiAlertService.js';
import http from 'node:http';
import { projectDossier } from './dossier-fields.js';
import { updateOwnProfile, updatePersonByHr, HR_EDITABLE_FIELDS } from './self-profile.mjs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { getIdentity, refreshOwnSessionEmail, login, loginDemo, logout, directoryEmployees, organizationEmployees, scopedEmployees, proxyTargets, startProxy, stopProxy, loadEmployees } from './core-auth.mjs';
import { handleEp } from './ep-api.mjs';
import { computeAlerts, alertPeople, analyzeWorkforce, civilToday, isCivilDate, filterVisits, formatCivilDate, formatIndicator, selectAnalyticsPeople } from './adp-rules.js';
import { listVisits, saveVisit } from './adp-medical.mjs';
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
  uploadPhoto, getPhoto, openCollecte, closeCollecte, getCollecte,
  submitDemande, listDemandes, reviewDemande, getSelfServiceInfo, getAuditLog,
  deleteDocument, generateDocument, emailGeneratedDocument, generatedDocumentEmailAvailable, CATEGORIES_EMBAUCHE, CATEGORIES_INTERNES
} from './ged-api.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.md': 'text/plain', '.csv': 'text/csv' };
const port = Number(process.env.SYNAPSE_PORT || 5173);

const proxyGetRoutes = new Set(['/api/core/context', '/api/notifications', '/api/alertes', '/api/core/alerts', '/api/core/photo', '/api/core/person', '/api/performance/team-reviews', '/api/positions',
  '/api/leave/me', '/api/leave/team', '/api/leave/all', '/api/leave/events', '/api/leave/justificatif']);
const proxyPostReadRoutes = new Set([
  '/api/ged/list', '/api/ged/preview', '/api/ged/download', '/api/ged/photo',
  '/api/ged/collecte-get', '/api/ged/self-service', '/api/ged/demandes-list'
]);
const privateHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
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

function sendJSON(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...privateHeaders });
  res.end(JSON.stringify(data));
}

function sendCSV(res, code, filename, content) {
  res.writeHead(code, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    ...privateHeaders
  });
  res.end(content);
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
  res.end = (chunk, ...rest) => {
    try { if (chunk && chunk.length < 300000) { const text = chunk.toString(); if (/^\s*[{[]/.test(text)) responseText = text; } } catch {}
    return end(chunk, ...rest);
  };
  res.on('finish', async () => {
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
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { sendJSON(res, 400, { error: 'Adresse invalide.' }); return; }

  // Identité résolue par le serveur à partir de la session.
  let identity;
  try {
    if (req.method === 'POST' && req.headers['sec-fetch-site'] === 'cross-site') {
      sendJSON(res, 403, { error: 'Origine non autorisée.' }); return;
    }
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const status = await login(req, res, JSON.parse(await readBody(req)));
      const errors = { 401: 'Adresse e-mail ou mot de passe incorrect.', 429: 'Trop de tentatives. Réessayez dans une minute.', 503: 'Les comptes de test doivent être préparés avant la connexion.' };
      sendJSON(res, status, status === 200 ? { ok: true } : { error: errors[status] });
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

    // Vues GTA : chaque page est réservée aux rôles du cahier des charges (§ 4.1).
    const gtaPageRoles = {
      '/views/collaborateur.html': ['COLLABORATEUR', 'MANAGER', 'RH_ADMIN'],
      '/views/manager.html': ['MANAGER', 'RH_ADMIN'],
      '/views/rh.html': ['RH_ADMIN']
    };
    const adminPage = ['/administration', '/administration/', '/administration/import-export', '/administration-import-export.html', '/administration/roles-droits', '/administration-roles.html'].includes(pathname);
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
    const rolesPage = ['/administration/roles-droits', '/administration-roles.html'].includes(pathname);
    const adminLanding = ['/administration', '/administration/'].includes(pathname);
    const technicalDemo = identity?.restrictedDemo && identity.user.role === 'SIRH_ADMIN';
    if (identity?.restrictedDemo) {
      const allowedPage = pathname === '/accueil.html' || (rolesPage && technicalDemo);
      if (pathname.startsWith('/api/') && (pathname !== '/api/core/context' || req.method !== 'GET')) {
        return sendJSON(res, 403, { error: 'Cette opération est indisponible pour ce profil de démonstration.' });
      }
      if (privatePage && !adminPage && !allowedPage) {
        res.writeHead(303, { Location: '/accueil.html', ...privateHeaders });
        return res.end();
      }
    }
    if (adminPage || pathname.startsWith('/api/administration/')) {
      if ((identity?.user?.role !== 'RH_ADMIN' && !((rolesPage || adminLanding) && technicalDemo)) || identity?.proxyId) {
        if (!adminPage) return sendJSON(res, 403, { error: 'Accès réservé aux administrateurs RH.' });
        const html = await readFile(path.join(root, 'administration-acces-reserve.html'));
        res.writeHead(403, { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(html);
      }
      if (adminPage) {
        if (pathname === '/administration-roles.html' || (adminLanding && technicalDemo)) {
          res.writeHead(303, { ...privateHeaders, Location: '/administration/roles-droits' });
          return res.end();
        }
        if (!['/administration/import-export', '/administration/roles-droits'].includes(pathname)) {
          res.writeHead(303, { ...privateHeaders, Location: '/administration/import-export' });
          return res.end();
        }
        const page = pathname === '/administration/roles-droits' ? 'administration-roles.html' : 'administration-import-export.html';
        const html = await readFile(path.join(root, page));
        res.writeHead(200, { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(html);
      }
      const { handleAdministration } = await import('./administration-api.mjs');
      const download = (name, mime, content) => {
        res.writeHead(200, { ...privateHeaders, 'Content-Type': mime, 'Content-Disposition': attachment('attachment', name) });
        res.end(content);
      };
      return await handleAdministration({ req, res, pathname, url, identity, sendJSON, download, readBody });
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
    if (identity?.proxyId && !identity.user) {
      if (privatePage) { res.writeHead(303, { Location: '/index.html', ...privateHeaders }); res.end(); }
      else sendJSON(res, 409, { error: 'Le profil simulé est indisponible. Quittez le mode proxy.' });
      return;
    }
    const proxyReadAllowed = (req.method === 'GET' && proxyGetRoutes.has(pathname)) ||
      (req.method === 'POST' && proxyPostReadRoutes.has(pathname));
    if (identity?.proxyId && pathname.startsWith('/api/') && !proxyReadAllowed) {
      sendJSON(res, 403, { error: 'Le mode proxy autorise uniquement la consultation.' });
      return;
    }
    if (pathname === '/core-rh.html') {
      const view = url.searchParams.get('view');
      const role = identity.user.role;
      if (view === 'parametrage') {
        res.writeHead(303, { Location: '/administration/import-export', ...privateHeaders }); res.end(); return;
      }
      if ((view === 'adp' && role === 'COLLABORATEUR') || (view === 'dashboard' && role !== 'RH_ADMIN')) {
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
        if(identity.user.role!=='RH_ADMIN'||identity.proxyId||(identity.demo&&!(identity.demoAdp&&process.env.SYNAPSE_SANDBOX_MODE==='1'))){sendJSON(res,403,{error:'Modification réservée aux RH.'});return;}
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
    if(pathname==='/api/core/journal'&&req.method==='GET'){
      // Journal des modifications : réservé aux RH (hors proxy).
      if(identity.user.role!=='RH_ADMIN'||identity.proxyId){sendJSON(res,403,{error:'Journal réservé aux RH.'});return;}
      const {readJournal,changeCatalogue,ROLE_LABELS}=await import('./audit-log.mjs');
      const personId=url.searchParams.get('person');
      let entries=await readJournal();
      // Historique d'une fiche : modifications qui la concernent, en ne gardant que ses propres champs.
      if(personId)entries=entries.filter(e=>e.targetId===personId||(e.changes||[]).some(c=>c.personId===personId))
        .map(e=>e.targetId===personId?e:{...e,changes:(e.changes||[]).filter(c=>c.personId===personId)});
      sendJSON(res,200,{entries,catalogue:changeCatalogue(),roles:ROLE_LABELS});return;
    }
    if((pathname==='/api/core/equality-events'||pathname==='/api/core/absences')&&req.method==='GET'){
      // Historiques RH utilisés par l'Index égalité professionnelle et l'onglet Absentéisme.
      if(identity.user.role!=='RH_ADMIN'||identity.proxyId){sendJSON(res,403,{error:'Fonction réservée aux RH.'});return;}
      const absences=pathname==='/api/core/absences';
      const {readHrHistory}=await import('./hr-history.mjs');
      const history=await readHrHistory(absences?'absences':'equality',new Set(identity.data.collaborateurs.map(p=>p.id)));
      sendJSON(res,200,{source:history.source,fictional:history.fictional,[absences?'absences':'events']:history.items});return;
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
      if((type&&!['finContrat','periodeEssai','anciennete'].includes(type))||(urgence&&!['rouge','orange','vert'].includes(urgence))){sendJSON(res,400,{error:'Filtre invalide.'});return;}
      const today=civilToday();
      // Le périmètre est exclusivement issu de l’identité authentifiée, jamais de l’URL.
      const scoped=identity.demo&&!identity.demoAdp?[]:alertPeople(identity.user,identity.data.collaborateurs,today);
      const people=scoped.map(p=>({...p,libelle_service:identity.data.services?.[p.code_service]}));
      const alerts=computeAllAlerts(people,today);
      const anomalies=people.filter(p=>p.type_contrat==='CDI'&&!probationDuration(p.classification))
        .map(p=>({salarieId:p.id,nom:p.nom,prenom:p.prenom,message:'Classification inconnue : fin d’essai non calculable.'}));
      sendJSON(res,200,{...alertResponse(alerts,{type,urgence}),dateCalcul:today,
        alertesRougesVisibles:alerts.filter(a=>a.urgence==='rouge').length,anomalies,
        source:identity.demo&&!identity.demoAdp?'demo-without-business-alerts':'imported-roster'});return;
    }
    if (pathname === '/api/core/alerts' && req.method === 'GET') {
      if (!['RH_ADMIN','MANAGER'].includes(identity.user.role)) {sendJSON(res,403,{error:'Accès réservé aux RH et managers.'});return;}
      // Les comptes démo simples n’alimentent pas les alertes métier.
      const people = identity.demo && !identity.demoAdp ? [] : alertPeople(identity.user, identity.data.collaborateurs);
      const alerts = computeAlerts(people).map(alert => ({...alert,emp:projectDossier(alert.emp,identity.user)}));
      sendJSON(res,200,{alerts,source:identity.demo&&!identity.demoAdp?'demo-without-business-alerts':'imported-roster'});return;
    }
    if (pathname === '/api/core/context' && req.method === 'GET') {
      const { user, data } = identity;
      const selection=user.role==='RH_ADMIN' && ['anciens','tous'].includes(url.searchParams.get('population'))?url.searchParams.get('population'):'courants';
      const collaborateurs = scopedEmployees(user, data, selection);
      if(!collaborateurs.some(person=>person.id===user.id)){const {documents,...actor}=user;collaborateurs.push(actor);}
      const services = Object.fromEntries(collaborateurs.map(emp => [emp.code_service, data.services?.[emp.code_service] || emp.code_service]));
      const proxy = identity.proxyId ? { id: user.id, name: [user.prenom, user.nom].filter(Boolean).join(' '), actorName: [identity.actor.prenom, identity.actor.nom].filter(Boolean).join(' ') } : null;
      sendJSON(res, 200, { connectedUserId: user.id, role: user.role, services: data.services || services, directions: data.directions || {}, collaborateurs: collaborateurs.map(person => projectDossier(person, user)), population: selection, annuaire: directoryEmployees(data, selection), organigramme: organizationEmployees(data), proxy, demo: identity.demo, demoRosterCount: identity.demo ? data.collaborateurs.length : undefined, sandboxSource: process.env.SYNAPSE_SANDBOX_MODE === '1' ? { branch: process.env.SYNAPSE_SANDBOX_BRANCH || 'sandbox-local', revision: process.env.SYNAPSE_SANDBOX_REV || 'local', isolated: true } : null });
      return;
    }
    if(pathname==='/api/core/person' && req.method==='GET'){
      const {user,data}=identity;
      const id=url.searchParams.get('id');
      const professional=directoryEmployees(data,user.role==='RH_ADMIN'?'tous':'courants').find(person=>person.id===id);
      if(!professional){sendJSON(res,404,{error:'Collaborateur indisponible.'});return;}
      const detailed=url.searchParams.get('summary')==='1'?null:scopedEmployees(user,data,'tous').find(person=>person.id===id);
      sendJSON(res,200,{profile:detailed?projectDossier(detailed, identity.user):professional,detailed:Boolean(detailed),service:data.services?.[professional.code_service]||professional.code_service});
      return;
    }
    if(pathname==='/api/core/self' && req.method==='POST'){
      if(identity.demo || identity.proxyId || identity.user.role!=='RH_ADMIN'){sendJSON(res,403,{error:'Ces informations sont modifiables uniquement par le service RH.'});return;}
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
      if(identity.proxyId || identity.user.role!=='RH_ADMIN'){sendJSON(res,403,{error:'Annulation réservée aux administrateurs RH.'});return;}
      try{
        const payload=JSON.parse(await readBody(req));
        const empId=String(payload.empId||''),entryId=String(payload.entryId||'');
        const {readJournal,entryKey,storedValue,displayValue}=await import('./audit-log.mjs');
        const journal=await readJournal(100000);
        const entry=journal.find(e=>entryKey(e)===entryId&&e.targetId===empId&&['profile-hr-edit','profile-update','profile-revert'].includes(e.type));
        if(!entry){sendJSON(res,404,{error:'Modification introuvable dans l’historique de ce collaborateur.'});return;}
        if(entry.revertedBy){sendJSON(res,409,{error:'Cette modification a déjà été annulée.'});return;}
        const changes=(entry.changes||[]).filter(c=>HR_EDITABLE_FIELDS.includes(c.field));
        if(!changes.length){sendJSON(res,409,{error:'Cette modification ne contient aucun champ annulable.'});return;}
        const current=(await loadEmployees()).collaborateurs.find(p=>p.id===empId);
        if(!current){sendJSON(res,404,{error:'Collaborateur introuvable.'});return;}
        const changedSince=changes.filter(c=>displayValue(current[c.field])!==c.after);
        if(changedSince.length){sendJSON(res,409,{error:`Impossible d’annuler : ${changedSince.map(c=>c.label).join(', ')} a été modifié depuis. Annulez d’abord les modifications plus récentes.`});return;}
        const result=await updatePersonByHr(identity.user.id,empId,Object.fromEntries(changes.map(c=>[c.field,storedValue(c.before)])));
        if(result.id===identity.user.id)refreshOwnSessionEmail(req,result.email);
        sendJSON(res,200,{...result,revertOf:entryId,revertedEntry:{at:entry.at,actorName:entry.actorName}});
      }catch(error){
        if(!error.status)console.error('Annulation de modification impossible :',error);
        sendJSON(res,error.status||500,{error:error.status?error.message:`Impossible d’annuler la modification (${error.code||error.name||'erreur inconnue'}).`});
      }
      return;
    }
    // Lien de connexion envoyé par la RH depuis une fiche (ou après un recrutement).
    if(pathname==='/api/core/access-link'&&['GET','POST'].includes(req.method)){
      if(identity.proxyId||identity.user.role!=='RH_ADMIN'){sendJSON(res,403,{error:'Envoi des accès réservé aux administrateurs RH.'});return;}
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
      if(identity.proxyId || identity.user.role!=='RH_ADMIN'){sendJSON(res,403,{error:'Modification des fiches réservée aux administrateurs RH.'});return;}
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
      || pathname.startsWith('/api/leave/');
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
    const demoReadRoutes = ['/api/ged/demandes-list', '/api/ged/list', '/api/ged/collecte-get', '/api/ged/self-service'];
    const demoRead = req.method === 'POST' && demoReadRoutes.includes(pathname);
    if (identity?.demo && pathname.startsWith('/api/') && !writableSandboxDemo && !leaveDemoRead && !demoRead) {
      sendJSON(res, 403, { error: 'Action indisponible en mode démo.' });
      return;
    }

  } catch (error) {
    sendJSON(res, error instanceof SyntaxError ? 400 : 500, { error: 'Impossible de traiter la demande.' });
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
        const result = await saveVisit(person.id, payload);
        sendJSON(res, result.error ? 400 : 200, result);
        return;
      }
      if (pathname === '/api/adp/visites.csv' && req.method === 'GET') {
        const filter = url.searchParams.get('filter') || 'upcoming';
        if (!['upcoming', 'overdue'].includes(filter)) { sendJSON(res, 400, { error: 'Choisissez les visites à planifier ou en retard.' }); return; }
        const rows = filterVisits(await listVisits(people), filter, (url.searchParams.get('q') || '').slice(0, 120));
        const safe = value => /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
        const csv = rowsToCSV(rows.map(row => ({
          matricule: safe(row.empId), nom: safe(row.nom), prenom: safe(row.prenom),
          type_visite: row.type, derniere_visite: row.date, prochaine_echeance: row.nextDate,
          statut: filter === 'overdue' ? 'En retard' : 'À planifier',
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

      // POST /api/import/report — télécharger le rapport d'import
      if (pathname === '/api/import/report' && req.method === 'POST') {
        const body = await readBody(req);
        const payload = JSON.parse(body);
        const lines = [
          'RAPPORT D\'IMPORT — SYNAPSE 360',
          `Date : ${new Date().toLocaleString('fr-FR')}`,
          `Fichier : ${payload.filename || 'import.csv'}`,
          `Mode : ${payload.mode || 'create_modify'}`,
          '',
          'BILAN',
          `Lignes lues : ${payload.summary?.read || 0}`,
          `Collaborateurs créés : ${payload.summary?.created || 0}`,
          `Collaborateurs modifiés : ${payload.summary?.modified || 0}`,
          `Lignes sans modification : ${payload.summary?.unchanged || 0}`,
          `Lignes ignorées ou rejetées : ${payload.summary?.rejected || 0}`,
          `Lignes avec vigilance : ${payload.summary?.warnings || 0}`,
          '',
          'ANOMALIES'
        ];
        if (payload.rows) {
          payload.rows.filter(r => r.state === 'error').forEach(r => {
            r.errors.forEach(e => lines.push(`Ligne ${e.line} — ${e.column} : ${e.problem} (reçu : "${e.value}"). ${e.fix}`));
          });
          if (payload.rows.some(r => r.state === 'warning')) {
            lines.push('', 'VIGILANCES');
            payload.rows.filter(r => r.state === 'warning').forEach(r => {
              r.warnings.forEach(w => lines.push(`Ligne ${w.line} — ${w.column} : ${w.problem} ${w.fix}`));
            });
          }
        }
        const csv = lines.join('\n') + '\n';
        sendCSV(res, 200, 'rapport_import.csv', csv);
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
      res.writeHead(403); res.end('Accès refusé'); return;
    }
    // Le référentiel, les imports, les comptes et les pièces restent privés.
    if (relative === 'data' || relative.startsWith('data' + path.sep) ||
        !['.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.svg'].includes(path.extname(target))) {
      res.writeHead(403); res.end('Accès refusé'); return;
    }
    const data = await readFile(target);
    const ext = path.extname(target);
    const isImage = ['.png', '.jpg', '.jpeg'].includes(ext);
    res.writeHead(200, { ...privateHeaders, 'Content-Type': (types[ext] || 'application/octet-stream') + (isImage ? '' : '; charset=utf-8') });
    res.end(data);
  } catch { res.writeHead(404); res.end('Page introuvable'); }
}).listen(port, '0.0.0.0', () => console.log(`Synapse 360 : http://localhost:${port}`));


