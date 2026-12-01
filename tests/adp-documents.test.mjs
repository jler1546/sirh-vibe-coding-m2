import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,symlink,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {parseCSV} from '../import-api.mjs';
import {generatePdf} from '../pdf-generator.mjs';
import {civilToday,analyzeWorkforce} from '../adp-rules.js';

test('PDF : structure ouvrable, références valides et accents français',()=>{
 const pdf=generatePdf({title:"ATTESTATION D'EMPLOI",blocks:[{type:'paragraph',text:'Élodie (RH) et René \\ Synapse'}]});
 assert.equal(pdf.subarray(0,8).toString(),'%PDF-1.4');
 const text=pdf.toString('latin1');assert.match(text,/%%EOF\s*$/);assert.ok(text.includes('Élodie \\(RH\\)'));
 const offset=Number(text.match(/startxref\s+(\d+)/)[1]);assert.equal(text.slice(offset,offset+4),'xref');
 const entries=text.slice(offset).match(/(\d{10}) 00000 n/g);
 entries.forEach((entry,i)=>assert.ok(text.slice(Number(entry.slice(0,10))).startsWith(`${i+1} 0 obj`)));
});

test('PDF : un rapport long conserve ses lignes sur plusieurs pages', () => {
 const blocks = Array.from({length: 80}, (_, i) => ({ type: 'paragraph', text: `Ligne de suivi ${i + 1}` }));
 const signature = { name: 'Élodie Exemple', role: 'Responsable RH' };
 const pdf = generatePdf({title:'RAPPORT ADP', blocks, signature}).toString('latin1');
 const count = Number(pdf.match(/\/Type \/Pages .*?\/Count (\d+)/)[1]);
 const pages = [...pdf.matchAll(/\nstream\n([\s\S]*?)\nendstream/g)].map(match => match[1]);
 assert.ok(count > 1);
 assert.equal(pages.length, count);
 pages.forEach((page, index) => assert.ok(page.includes(`Page ${index + 1} sur ${count}`)));
 assert.match(pages.at(-1), /Ligne de suivi 80[\s\S]*Élodie Exemple[\s\S]*Responsable RH/);
 assert.equal(pages.filter(page => page.includes('Élodie Exemple')).length, 1);
});

test('ADP : vrais PDF, deux salariés, archivage durable et droits serveur',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'synapse-adp-'));let server;
 try{
  await mkdir(join(dir,'scripts'));await mkdir(join(dir,'data'));
  const files=['self-profile.mjs','pdf-entretien.mjs','entretiens-labels.js','staff-policy.mjs','rgpd-policy.js','rgpd-pseudonym.mjs','dossier-fields.js','core-data.mjs','core-auth.mjs','supabase-auth.mjs','server-env.mjs','recette-env.mjs','device-verification.mjs','identity-onboarding.mjs','otp-mailer.mjs','account-activation.mjs','code-login.mjs','password-reset.mjs','support-requests.mjs','core-demo.mjs','import-api.mjs', 'roster-build.mjs', 'shared-state.mjs', 'data-source.mjs', 'roster-store.mjs', 'settings-admin.mjs', 'preview-features.mjs','ged-api.mjs','ged-db.mjs','pdf-generator.mjs','adp-report-pdf.mjs','alert-config.js','alert-common.js','alert-dates.js','alert-services.js','finContratAlertService.js','periodeEssaiAlertService.js','ancienneteAlertService.js','adp-rules.js','doc-templates.js','position-titles.js','adp-medical.mjs','adp-medical-export.mjs','import-report.mjs','xlsx-writer.js','server.mjs','audit-log.mjs','entretiens-store.mjs','entretiens-db.mjs','entretiens-ged.mjs','ep-api.mjs','leave-api.mjs','leave-rules.js','leave-store.mjs','leave-db.mjs','leave-import.mjs','position-recruitment.mjs','position-registry.mjs','position-vacancies.mjs','hr-history.mjs','hr-rates.js','equality-index.js','scripts/start-core.mjs','scripts/import-core-roster.mjs','scripts/prepare-core-accounts.mjs','data/collaborateurs-test.csv'];
  for(const file of files)await copyFile(new URL('../'+file,import.meta.url),join(dir,file));
  await symlink(fileURLToPath(new URL('../node_modules',import.meta.url)),join(dir,'node_modules'),'dir');
  execFileSync(process.execPath,['scripts/start-core.mjs','--initialize-only'],{cwd:dir,stdio:'pipe',env:{...process.env,SYNAPSE_ROSTER_SOURCE:'data/collaborateurs-test.csv'}});
  const roster=JSON.parse(await readFile(join(dir,'data/.core-roster.json'),'utf8'));
  const [headers,...csv]=parseCSV(await readFile(join(dir,'data/collaborateurs-test.csv'),'utf8'));const password=csv[0][headers.indexOf('mot_de_passe')];
  const socket=createServer();await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
  const base='http://127.0.0.1:'+port;
  const mailLog = join(dir, 'mock-email.jsonl');
  await writeFile(join(dir, 'mock-email.mjs'), [
    "import { appendFile } from 'node:fs/promises';",
    'const originalFetch = globalThis.fetch;',
    'let attempts = 0;',
    'globalThis.fetch = async (url, options) => {',
    "  if (url !== 'https://api.resend.com/emails') return originalFetch(url, options);",
    "  await appendFile('mock-email.jsonl', JSON.stringify({ headers: options.headers, email: JSON.parse(options.body) }) + '\\n');",
    "  return ++attempts === 1 ? new Response(null, { status: 503 }) : Response.json({ id: 'mock-id' });",
    '};',
  ].join('\n'));
  async function start({ emailEnabled = false } = {}) {
   const args = emailEnabled ? ['--import', './mock-email.mjs', 'server.mjs'] : ['server.mjs'];
   const env = {...process.env, SYNAPSE_ALLOW_LOCAL_FALLBACK:'1', SYNAPSE_PORT:String(port),
    RESEND_API_KEY:emailEnabled?'mock-key':'',
    SYNAPSE_EMAIL_FROM:emailEnabled?'rh@synapse360.test':'',
   };
   server=spawn(process.execPath,args,{cwd:dir,env,stdio:['ignore','pipe','pipe']});
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Serveur non démarré')),10000);
    server.once('exit',code=>{clearTimeout(timer);reject(Error('Serveur arrêté '+code));});
    server.stdout.once('data',()=>{clearTimeout(timer);resolve();});
   });
  }
  async function stop(){const child=server;server=null;child.kill();await new Promise(resolve=>child.exitCode===null?child.once('exit',resolve):resolve());}
  async function post(route,cookie,body){return fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)});}
  async function login(id){const emp=roster.collaborateurs.find(e=>e.id===id);const res=await post('/api/auth/login',null,{email:emp.email,password});assert.equal(res.status,200);return res.headers.get('set-cookie').split(';')[0];}
  await start({ emailEnabled: true });let rh=await login('1012');const employee=await login('1001'),other=await login('1002'),manager=await login('1014');
  assert.equal((await post('/api/ged/generate',null,{empId:'1001',modele:'attestation-emploi'})).status,401);
  for(const cookie of [employee,manager])assert.equal((await post('/api/ged/generate',cookie,{empId:'1001',modele:'attestation-emploi',userId:'1012'})).status,403);
  assert.equal((await post('/api/ged/generate',rh,{empId:'missing',modele:'attestation-emploi'})).status,404);
  assert.equal((await post('/api/ged/generate',rh,{empId:'1001',modele:'missing'})).status,400);
  const ids=[];let first;
  for(const modele of ['attestation-emploi','attestation-salaire','avenant','convocation']){
   const res=await post('/api/ged/generate',rh,{empId:'1001',modele});assert.equal(res.status,200);const {doc,emailAvailable}=await res.json();ids.push(doc.docId);
   assert.equal(emailAvailable,true);
   assert.equal(doc.collaborateurId,'1001');assert.equal(doc.generated,true);assert.equal(doc.generatedModele,modele);
   const download=await post('/api/ged/download',rh,{docId:doc.docId});assert.equal(download.status,200);assert.equal(download.headers.get('content-type'),'application/pdf');const pdf=Buffer.from(await download.arrayBuffer());assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(pdf.toString('latin1').includes('Sophie MEYER'));
   const preview = await post('/api/ged/preview', rh, {docId: doc.docId});
   assert.equal(preview.status, 200);
   assert.match(preview.headers.get('content-disposition'), /^inline/);
   assert.match(download.headers.get('content-disposition'), /^attachment/);
   assert.deepEqual(Buffer.from(await preview.arrayBuffer()), pdf);
   const text = pdf.toString('latin1');
   assert.match(text, /Maxime DURAND[\s\S]*Directeur des ressources humaines/);
   assert.match(text, /Page 1 sur 1/);
   if (modele === 'attestation-salaire') {
    // WinAnsi : espaces insécables (0xA0) et signe euro (0x80).
    assert.ok(pdf.toString('latin1').includes('2\xA0151,01\xA0\x80'));
   }
   if(modele==='attestation-emploi')first={id:doc.docId,pdf};
  }
  const emailRequest = { docId:first.id, email:'adresse-forcee@example.com', userId:'1001' };
  assert.equal((await post('/api/ged/email', null, emailRequest)).status,401);
  for (const cookie of [employee,manager]) {
   assert.equal((await post('/api/ged/email', cookie, emailRequest)).status,403);
  }
  assert.equal((await post('/api/ged/email', rh, {docId:'absent'})).status,404);
  assert.equal((await post('/api/ged/email', rh, emailRequest)).status,502);
  const sent = await post('/api/ged/email', rh, emailRequest);
  assert.equal(sent.status,200);
  assert.deepEqual(await sent.json(),{success:true});
  const [failedMail, acceptedMail, ...extra] = (await readFile(mailLog,'utf8')).trim().split('\n').map(JSON.parse);
  assert.deepEqual(extra,[]);
  assert.equal(failedMail.headers['Idempotency-Key'],acceptedMail.headers['Idempotency-Key']);
  assert.deepEqual(acceptedMail.email.to,[roster.collaborateurs.find(person=>person.id==='1001').email]);
  assert.deepEqual(Buffer.from(acceptedMail.email.attachments[0].content,'base64'),first.pdf);
  const second=await post('/api/ged/generate',rh,{empId:'1002',modele:'attestation-emploi'});assert.equal(second.status,200);const secondDoc=(await second.json()).doc;
  const secondPdf=Buffer.from(await (await post('/api/ged/download',rh,{docId:secondDoc.docId})).arrayBuffer()).toString('latin1');assert.ok(secondPdf.includes('Adrien FRANCOIS'));assert.ok(!secondPdf.includes('Sophie MEYER'));
  const noReportingLine = await post('/api/ged/generate', rh, {empId:'1094', modele:'attestation-emploi'});
  assert.equal(noReportingLine.status, 200);
  const {doc: unsigned} = await noReportingLine.json();
  const unsignedPdf = await post('/api/ged/download', rh, {docId: unsigned.docId});
  assert.equal(unsignedPdf.status, 200);
  assert.match(Buffer.from(await unsignedPdf.arrayBuffer()).toString('latin1'), /Signature RH à renseigner/);
  assert.equal((await post('/api/ged/download',employee,{docId:first.id})).status,200);
  assert.equal((await post('/api/ged/download',other,{docId:first.id})).status,403);
  assert.equal((await post('/api/ged/download',manager,{docId:first.id})).status,403);
  const teamMember = roster.collaborateurs.find(e => e.id_manager === '1014' && e.type_contrat === 'CDI');
  assert.ok(teamMember);
  const today = civilToday();
  const day = offset => new Date(Date.parse(today) + offset * 86400000).toISOString().slice(0, 10);
  const upload = (cookie, empId, category, name) => post('/api/ged/upload',cookie,{
   empId, category, space:'internes', filename:name, dateDocument:today, base64Content:first.pdf.toString('base64')
  });
  const deposits = await Promise.all(['Pièce équipe A.pdf','Pièce équipe B.pdf'].map(name => upload(manager,teamMember.id,'Contrats et avenants',name)));
  for (const deposit of deposits) assert.equal(deposit.status,200);
  const deposited = await Promise.all(deposits.map(deposit => deposit.json().then(x => x.doc)));
  assert.equal(deposited[0].dateDocument,today);
  assert.equal(deposited[0].origine,'manager');
  assert.equal((await upload(manager,'1001','Contrats et avenants','Hors équipe.pdf')).status,403);
  assert.equal((await upload(manager,teamMember.id,'Justificatifs médicaux','Confidentiel.pdf')).status,403);
  assert.equal((await post('/api/ged/email', rh, {docId:deposited[0].docId})).status,409);
  const restricted = await upload(rh,teamMember.id,'Justificatifs médicaux','Justificatif fictif.pdf');
  assert.equal(restricted.status,200);
  const {doc: medical} = await restricted.json();
  const teamDocs = (await (await post('/api/ged/list',manager,{empId:teamMember.id})).json()).documents;
  assert.ok(deposited.every(doc => teamDocs.some(listed => listed.docId === doc.docId)));
  assert.ok(!teamDocs.some(doc => doc.docId === medical.docId));
  assert.equal((await post('/api/ged/download',manager,{docId:medical.docId})).status,403);
  assert.equal((await post('/api/ged/download',manager,{docId:deposited[0].docId})).status,200);
  assert.equal((await post('/api/ged/download',employee,{docId:deposited[0].docId})).status,403);
  const get = (route, cookie) => fetch(base + route, {headers:{cookie}});
  assert.equal((await get('/api/adp/visites',manager)).status,403);
  assert.equal((await get('/api/adp/visites.csv',employee)).status,403);
  assert.equal((await get('/api/adp/analytics.pdf',manager)).status,403);
  assert.equal((await post('/api/adp/visites',rh,{empId:'1001',date:day(1),type:'périodique'})).status,400);
  const saves = await Promise.all([
   post('/api/adp/visites',rh,{empId:'1001',date:today,type:'reprise',nextDate:day(90)}),
   post('/api/adp/visites',rh,{empId:'1002',date:today,type:'reprise',nextDate:day(91)})
  ]);
  for (const save of saves) assert.equal(save.status,200);
  const exportVisits = await get('/api/adp/visites.csv?filter=upcoming',rh);
  assert.equal(exportVisits.status,200);
  const csvRows = parseCSV(await exportVisits.text());
  assert.ok(csvRows.some(row => row[0] === '1001' && row[5] === day(90)));
  assert.ok(!csvRows.some(row => row[0] === '1002'));
  // Export Excel pour la médecine du travail : RH uniquement, filtres validés, vrai classeur.
  assert.equal((await get('/api/adp/visites.xlsx',employee)).status,403);
  assert.equal((await get('/api/adp/visites.xlsx',manager)).status,403);
  assert.equal((await get('/api/adp/visites.xlsx?filter=inconnu',rh)).status,400);
  assert.equal((await get('/api/adp/visites.csv?filter=inconnu',rh)).status,400);
  const excel = await get('/api/adp/visites.xlsx?filter=upcoming',rh);
  assert.equal(excel.status,200);
  assert.equal(excel.headers.get('content-type'),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  assert.match(excel.headers.get('content-disposition'),/Synapse360-visites-medicales-\d{4}-\d{2}-\d{2}\.xlsx/);
  const workbook = Buffer.from(await excel.arrayBuffer());
  assert.equal(workbook.subarray(0,2).toString('latin1'),'PK');
  const workbookText = workbook.toString('utf8');
  for (const name of ['Visites','Synthèse','Informations']) assert.ok(workbookText.includes(`name="${name}"`), name);
  assert.ok(workbookText.includes('À planifier dans les 90 jours'));
  assert.ok(!/Salaire brut|mot_de_passe|passwordHash/i.test(workbookText));
  for (const secret of roster.collaborateurs.flatMap(p => [p.email_personnel, p.telephone_personnel, p.adresse_personnelle, p.passwordHash]).filter(Boolean)) assert.ok(!workbookText.includes(secret));
  for (const filter of ['toOrganize','overdue','missing','all']) assert.equal((await get('/api/adp/visites.xlsx?filter='+filter,rh)).status,200, filter);
  assert.equal((await get('/api/adp/visites.csv?filter=toOrganize',rh)).status,200);
  // Import partiel et rapport d'import : lignes valides seules, rapport reconstruit depuis l'historique.
  const service = Object.keys(roster.services)[0];
  const importCsv = ['id_collaborateur;nom;prenom;date_embauche;type_contrat;code_service;intitule_poste',
    `NEW9001;IMPORT;Valide;2026-12-01;CDI;${service};Testeur`, `NEW9002;IMPORT;Erreur;2026-02-30;CDI;${service};Testeur`].join('\n') + '\n';
  const importBody = { csvContent: importCsv, filename: 'partiel.csv', mode: 'create' };
  const importAnalysis = await (await post('/api/import/analyze?type=dossier',rh,importBody)).json();
  assert.deepEqual([importAnalysis.summary.created, importAnalysis.summary.rejected], [1, 1]);
  const importResult = await (await post('/api/import/execute?type=dossier',rh,{...importBody,acceptedRowLines:[2,3],acceptedWarnings:[]})).json();
  assert.equal(importResult.status,'partial');assert.equal(importResult.summary.created,1);
  const savedRoster = JSON.parse(await readFile(join(dir,'data/.core-roster.json'),'utf8'));
  assert.ok(savedRoster.collaborateurs.some(p => p.id === 'NEW9001'));assert.ok(!savedRoster.collaborateurs.some(p => p.id === 'NEW9002'));
  const reportUrl = '/api/import/report/' + importResult.importId;
  for (const cookie of [manager, employee]) assert.equal((await get(reportUrl, cookie)).status, 403);
  const reportJson = await get(reportUrl + '?format=json', rh);assert.equal(reportJson.status,200);
  const { report: importReport } = await reportJson.json();
  assert.deepEqual(importReport.imported.map(r => r.id), ['NEW9001']);assert.deepEqual(importReport.rejected.map(r => r.id), ['NEW9002']);
  const reportCsvText = await (await get(reportUrl + '?format=csv', rh)).text();
  assert.ok(reportCsvText.includes('Ligne 2 — NEW9001 Valide IMPORT : Création'));assert.ok(reportCsvText.includes('Ligne 3 — date_embauche'));
  const reportXlsx = await get(reportUrl + '?format=xlsx', rh);
  assert.equal(reportXlsx.headers.get('content-type'),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const reportXlsxText = Buffer.from(await reportXlsx.arrayBuffer()).toString('utf8');
  for (const name of ['Bilan','Importées','Rejetées','Vigilances']) assert.ok(reportXlsxText.includes(`<sheet name="${name}"`), name);
  assert.equal((await get('/api/import/report/IMP-1?format=json', rh)).status, 404);
  assert.equal((await get(reportUrl + '?format=pdf', rh)).status, 400);
  const previewReport = await (await post('/api/import/report?type=dossier&format=json', rh, importBody)).json();
  assert.equal(previewReport.report.kind, 'previsionnel');
  const analytics = await get('/api/adp/analytics.pdf',rh);
  assert.equal(analytics.headers.get('content-type'),'application/pdf');
  assert.match(Buffer.from(await analytics.arrayBuffer()).toString('latin1'),/Anciennete moyenne par classification/);
  const analysis=analyzeWorkforce(roster.collaborateurs,{service:'RH',includeProviders:false,periodStart:'2026-01-01'},roster.services,'2026-11-09');
  const filtered=await get('/api/adp/analytics.pdf?date=2026-11-09&debut=2026-01-01&service=RH&prestataires=0',rh);
  assert.equal(filtered.status,200);const filteredText=Buffer.from(await filtered.arrayBuffer()).toString('latin1');
  assert.ok(filteredText.includes('Contrats precaires : '+analysis.summary.precarious+' / '+analysis.summary.total+' personnes.'));
  assert.ok(filteredText.includes('2026-11-09'));assert.ok(filteredText.includes('Prestataires exclus'));
  const multiAnalysis=analyzeWorkforce(roster.collaborateurs,{population:['courants','anciens'],service:['RH','IT'],contrat:['CDI','CDD']},roster.services,'2026-11-09');
  const multiPdf=await get('/api/adp/analytics.pdf?date=2026-11-09&population=courants&population=anciens&service=RH&service=IT&contrat=CDI&contrat=CDD',rh);
  assert.equal(multiPdf.status,200);const multiText=Buffer.from(await multiPdf.arrayBuffer()).toString('latin1');
  assert.ok(multiText.includes('Contrats precaires : '+multiAnalysis.summary.precarious+' / '+multiAnalysis.summary.total+' personnes.'));
  assert.ok(multiText.includes('CDI, CDD'));
  assert.equal((await get('/api/adp/analytics.pdf?date=2026-02-30',rh)).status,400);
  assert.equal((await get('/api/adp/analytics.pdf?date=2026-11-09&debut=2026-12-01',rh)).status,400);
  assert.equal((await post('/api/auth/proxy/start',rh,{targetId:'1001'})).status,200);
  assert.equal((await post('/api/ged/generate',rh,{empId:'1001',modele:'attestation-emploi'})).status,403);
  assert.equal((await post('/api/ged/email',rh,emailRequest)).status,403);
  assert.equal((await post('/api/auth/proxy/stop',rh,{})).status,200);
  const demo=await post('/api/auth/demo',null,{role:'RH_ADMIN'});assert.equal(demo.status,200);const demoCookie=demo.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('/api/ged/generate',demoCookie,{empId:'1001',modele:'attestation-emploi'})).status,403);
  assert.equal((await post('/api/ged/email',demoCookie,emailRequest)).status,403);
  await stop();await start();rh=await login('1012');
  assert.equal((await post('/api/ged/email',rh,emailRequest)).status,503);
  const list=await post('/api/ged/list',rh,{empId:'1001'});const docs=(await list.json()).documents;assert.ok(ids.every(id=>docs.some(d=>d.docId===id)));
  const after=await post('/api/ged/download',rh,{docId:first.id});assert.deepEqual(Buffer.from(await after.arrayBuffer()),first.pdf);
  const visits = (await (await get('/api/adp/visites',rh)).json()).rows;
  assert.equal(visits.find(row => row.empId === '1001').nextDate,day(90));
  assert.equal(visits.find(row => row.empId === '1002').nextDate,day(91));
  // Lot réel : autorisations, dédoublonnage, échecs partiels et pièces visibles par le bon salarié.
  const batchPayload = { empIds:['1001','1002','1001','missing'], modele:'attestation-emploi', visible:true };
  assert.equal((await post('/api/ged/generate-batch',null,batchPayload)).status,401);
  for (const id of ['1001','1014']) {
    assert.equal((await post('/api/ged/generate-batch',await login(id),{...batchPayload,userId:'1012'})).status,403);
  }
  for (const invalid of [{empIds:[]},{empIds:['1001',null]},{modele:'missing'},{visible:'true'}]) {
    assert.equal((await post('/api/ged/generate-batch',rh,{...batchPayload,...invalid})).status,400);
  }
  const batchResponse=await post('/api/ged/generate-batch',rh,batchPayload);
  assert.equal(batchResponse.status,200);
  const batch=await batchResponse.json();
  assert.equal(batch.total,3);assert.equal(batch.saved,2);assert.equal(batch.emailAvailable,false);
  assert.equal(batch.results.find(row=>row.empId==='missing').code,404);
  const generated=batch.results.filter(row=>row.success);
  // Canal e-mail désactivé ici : l'écran l'annonce avant la génération ; employé refusé.
  assert.equal((await (await post('/api/ged/email-status',rh,{})).json()).available,false);
  assert.equal((await post('/api/ged/email-status',await login('1001'),{})).status,403);
  // Reprise des échecs : seule la personne en échec est relancée, les PDF archivés ne sont pas régénérés.
  const countDocs=async empId=>(await (await post('/api/ged/list',rh,{empId})).json()).documents.length;
  const before=await countDocs('1001');
  const retry=await (await post('/api/ged/generate-batch',rh,{...batchPayload,empIds:['missing']})).json();
  assert.equal(retry.saved,0);assert.equal(await countDocs('1001'),before);
  // Double clic : le même identifiant de lot renvoie le résultat déjà obtenu, sans nouveau PDF.
  const once={empIds:['1002'],modele:'attestation-emploi',visible:true,batchId:'lot-test-double-clic'};
  const firstRun=await (await post('/api/ged/generate-batch',rh,once)).json();
  const count1002=await countDocs('1002');
  const replay=await (await post('/api/ged/generate-batch',rh,once)).json();
  assert.equal(replay.replayed,true);assert.equal(replay.results[0].doc.docId,firstRun.results[0].doc.docId);
  assert.equal(await countDocs('1002'),count1002);
  // Document réservé aux RH : archivé, non publié dans Mon espace, jamais envoyé par e-mail.
  const restrictedBatch=await (await post('/api/ged/generate-batch',rh,{empIds:['1001'],modele:'attestation-emploi',visible:false})).json();
  const rhOnly=restrictedBatch.results[0].doc;assert.equal(rhOnly.visible,false);
  assert.equal((await post('/api/ged/download',await login('1001'),{docId:rhOnly.docId})).status,403);
  for (const row of generated) {
    const cookie=await login(row.empId);
    const download=await post('/api/ged/download',cookie,{docId:row.doc.docId});
    assert.equal(download.status,200);assert.equal(Buffer.from(await download.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
    const stranger=await login(row.empId==='1001'?'1002':'1001');
    assert.equal((await post('/api/ged/download',stranger,{docId:row.doc.docId})).status,403);
  }
  await stop();await start({emailEnabled:true});rh=await login('1012');
  // Le lot survit au redémarrage et chaque e-mail utilise le PDF et l'adresse de son destinataire.
  for (const row of generated) {
    const listed=await (await post('/api/ged/list',rh,{empId:row.empId})).json();
    assert.ok(listed.documents.some(doc=>doc.docId===row.doc.docId));
    let sent=await post('/api/ged/email',rh,{docId:row.doc.docId});
    if(sent.status===502)sent=await post('/api/ged/email',rh,{docId:row.doc.docId});
    assert.equal(sent.status,200);
    const mail=JSON.parse((await readFile(mailLog,'utf8')).trim().split('\n').at(-1));
    assert.deepEqual(mail.email.to,[roster.collaborateurs.find(person=>person.id===row.empId).email]);
    const pdf=Buffer.from(await (await post('/api/ged/download',rh,{docId:row.doc.docId})).arrayBuffer());
    assert.deepEqual(Buffer.from(mail.email.attachments[0].content,'base64'),pdf);
  }
  assert.equal((await (await post('/api/ged/email-status',rh,{})).json()).available,true);
  assert.equal((await post('/api/ged/email',rh,{docId:rhOnly.docId})).status,409);
 }finally{if(server){server.kill();await new Promise(resolve=>server.exitCode===null?server.once('exit',resolve):resolve());}await rm(dir,{recursive:true,force:true});}
});


