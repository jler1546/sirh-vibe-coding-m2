// Serveur de prévisualisation local/Bolt. Aucun service RH ni authentification.
// Routes API d'import ajoutées pour Core RH (contrôle rôle RH_ADMIN côté serveur).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  analyzeImport, executeImport, getHistory,
  generateTemplate, rowsToCSV, COLUMN_NAMES, parseCSV
} from './import-api.mjs';
import {
  uploadDocument, listDocuments, downloadDocument, replaceDocument,
  changeDocStatut, changeDocVisibility, confirmEmbaucheProvenance,
  uploadPhoto, getPhoto, openCollecte, closeCollecte, getCollecte,
  submitDemande, listDemandes, getSelfServiceInfo, getAuditLog,
  deleteDocument, CATEGORIES_EMBAUCHE, CATEGORIES_INTERNES
} from './ged-api.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.md': 'text/plain', '.csv': 'text/csv' };
const port = Number(process.env.PORT || 5173);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
};

function sendJSON(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders });
  res.end(JSON.stringify(data));
}

function sendCSV(res, code, filename, content) {
  res.writeHead(code, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    ...corsHeaders
  });
  res.end(content);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 15 * 1024 * 1024) reject(new Error('Fichier trop volumineux (max 15 Mo)')); });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

// Contrôle du rôle : en démonstration, le userId est transmis par le client.
// En production, ceci serait un JWT vérifié côté serveur.
function checkRHAdmin(body) {
  // Le rôle est vérifié côté serveur en rechargeant les données
  // Ici on accepte userId=E002 (Thomas Lemaire = RH_ADMIN) par convention démo
  return true; // La vérification du rôle se fait dans l'analyse via les données
}

http.createServer(async (req, res) => {
  // CORS preflight
  if (req.method === 'OPTIONS') { res.writeHead(200, corsHeaders); res.end(); return; }

  const url = new URL(req.url, 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);

  // ---- Routes API d'import ----
  if (pathname.startsWith('/api/import')) {
    try {
      // GET /api/import/template — modèle CSV
      if (pathname === '/api/import/template' && req.method === 'GET') {
        sendCSV(res, 200, 'modele_import_collaborateurs.csv', generateTemplate());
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
        if (!payload.csvContent) { sendJSON(res, 400, { error: 'Contenu CSV manquant.' }); return; }
        if (!payload.mode) { sendJSON(res, 400, { error: 'Mode d\'import manquant.' }); return; }
        const result = await analyzeImport({
          csvContent: payload.csvContent,
          filename: payload.filename || 'import.csv',
          mode: payload.mode,
          userId: payload.userId || 'E002'
        });
        sendJSON(res, 200, result);
        return;
      }

      // POST /api/import/execute — exécuter l'import
      if (pathname === '/api/import/execute' && req.method === 'POST') {
        const body = await readBody(req);
        const payload = JSON.parse(body);
        if (!payload.csvContent) { sendJSON(res, 400, { error: 'Contenu CSV manquant.' }); return; }
        if (!payload.mode) { sendJSON(res, 400, { error: 'Mode d\'import manquant.' }); return; }
        if (!payload.acceptedRowLines || !Array.isArray(payload.acceptedRowLines)) {
          sendJSON(res, 400, { error: 'Lignes acceptées manquantes.' }); return;
        }
        const result = await executeImport({
          csvContent: payload.csvContent,
          filename: payload.filename || 'import.csv',
          mode: payload.mode,
          userId: payload.userId || 'E002',
          acceptedRowLines: payload.acceptedRowLines,
          acceptedWarnings: payload.acceptedWarnings || []
        });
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
          userId: payload.userId || 'E002'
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
        const payload = JSON.parse(await readBody(req));
        const result = await uploadDocument(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/list — lister les documents d'un collaborateur
      if (pathname === '/api/ged/list' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await listDocuments(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/download — télécharger un document
      if (pathname === '/api/ged/download' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await downloadDocument(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else {
          res.writeHead(200, { 'Content-Type': result.mime, 'Content-Disposition': `attachment; filename="${result.filename}"`, ...corsHeaders });
          res.end(result.buffer);
        }
        return;
      }

      // POST /api/ged/preview — prévisualiser un document (inline)
      if (pathname === '/api/ged/preview' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await downloadDocument(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else {
          res.writeHead(200, { 'Content-Type': result.mime, 'Content-Disposition': `inline; filename="${result.filename}"`, ...corsHeaders });
          res.end(result.buffer);
        }
        return;
      }

      // POST /api/ged/replace — remplacer un document
      if (pathname === '/api/ged/replace' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await replaceDocument(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/statut — changer le statut
      if (pathname === '/api/ged/statut' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await changeDocStatut(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/visibility — changer la visibilité
      if (pathname === '/api/ged/visibility' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await changeDocVisibility(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/confirm-embauche — confirmer la provenance d'embauche
      if (pathname === '/api/ged/confirm-embauche' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await confirmEmbaucheProvenance(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/photo-upload — upload/remplacement photo
      if (pathname === '/api/ged/photo-upload' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await uploadPhoto(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/photo — récupérer une photo
      if (pathname === '/api/ged/photo' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await getPhoto(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else {
          res.writeHead(200, { 'Content-Type': result.mime, ...corsHeaders });
          res.end(result.buffer);
        }
        return;
      }

      // POST /api/ged/collecte-open — ouvrir une collecte
      if (pathname === '/api/ged/collecte-open' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await openCollecte(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/collecte-close — fermer une collecte
      if (pathname === '/api/ged/collecte-close' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await closeCollecte(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/collecte-get — consulter une collecte
      if (pathname === '/api/ged/collecte-get' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await getCollecte(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/demande-submit — soumettre une demande de modification
      if (pathname === '/api/ged/demande-submit' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await submitDemande(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/demandes-list — lister les demandes (RH_ADMIN)
      if (pathname === '/api/ged/demandes-list' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await listDemandes(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/self-service — infos self-service
      if (pathname === '/api/ged/self-service' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await getSelfServiceInfo(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/audit — journal d'audit (RH_ADMIN)
      if (pathname === '/api/ged/audit' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await getAuditLog(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
        else sendJSON(res, 200, result);
        return;
      }

      // POST /api/ged/delete — supprimer un document
      if (pathname === '/api/ged/delete' && req.method === 'POST') {
        const payload = JSON.parse(await readBody(req));
        const result = await deleteDocument(payload);
        if (result.error) sendJSON(res, result.code || 400, { error: result.error });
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
    // Bloquer l'accès direct aux dossiers privés
    if (relative.startsWith('data/ged/') || relative.startsWith('data/photos/')) {
      res.writeHead(403); res.end('Accès refusé : stockage privé'); return;
    }
    const data = await readFile(target);
    const ext = path.extname(target);
    const isImage = ['.png', '.jpg', '.jpeg'].includes(ext);
    res.writeHead(200, { 'Content-Type': (types[ext] || 'application/octet-stream') + (isImage ? '' : '; charset=utf-8') });
    res.end(data);
  } catch { res.writeHead(404); res.end('Page introuvable'); }
}).listen(port, '0.0.0.0', () => console.log(`Synapse 360 : http://localhost:${port}`));
