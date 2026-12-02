import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,copyFile,symlink,readFile,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { execFileSync,spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { isWorkingDay } from '../leave-rules.js';
import { parseCSV, rowsToCSV } from '../import-api.mjs';
import { canLogin,isFormer,teamIds,population,validatePersonnel } from '../staff-policy.mjs';

test('personnel : règles de statut, compte et descendants sans boucle',()=>{
 const people=[{id:'root'},{id:'child',id_manager:'root'},{id:'grandchild',id_manager:'child'},{id:'outside'}];
 assert.deepEqual([...teamIds('root',people)],['root','child','grandchild']);
 assert.equal(canLogin({compte_actif:'Non'}),false);
 assert.equal(canLogin({date_fin_contrat:'2020-01-01'}),false);
 assert.equal(isFormer({statut_collaborateur:'Ancien collaborateur'}),true);
 assert.equal(population([{statut_collaborateur:'Ancien collaborateur'},{}]).length,1);
 assert.ok(validatePersonnel({type_contrat:'Freelance',solde_cp:0}).length);
 assert.deepEqual(validatePersonnel({type_contrat:'Freelance',solde_cp:null}),[]);
 assert.ok(validatePersonnel({statut_collaborateur:'Ancien collaborateur',compte_actif:'Oui'}).length);
});

test('CSV : point-virgule, guillemets, virgule décimale et retours ligne',()=>{
 assert.deepEqual(parseCSV('\ufeffid;note;montant\r\n1;"a;b\ntexte";"3,5"\r\n'),[['id','note','montant'],['1','a;b\ntexte','3,5']]);
});

test('API : comptes inactifs, anciens RH, équipes indirectes et import/export',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'synapse-personnel-'));let server;
 try{
  await mkdir(join(dir,'scripts'));await mkdir(join(dir,'data'));
  const files=['self-profile.mjs','pdf-entretien.mjs','entretiens-labels.js','entretiens-ged.mjs','notifications-api.mjs','staff-policy.mjs','rgpd-policy.js','rgpd-pseudonym.mjs','dossier-fields.js','core-data.mjs','core-auth.mjs','supabase-auth.mjs','server-env.mjs','recette-env.mjs','device-verification.mjs','identity-onboarding.mjs','otp-mailer.mjs','account-activation.mjs','code-login.mjs','password-reset.mjs','support-requests.mjs','core-demo.mjs','import-api.mjs', 'roster-build.mjs', 'shared-state.mjs', 'data-source.mjs', 'roster-store.mjs', 'settings-admin.mjs', 'preview-features.mjs','ged-api.mjs','ged-db.mjs','pdf-generator.mjs','adp-report-pdf.mjs','alert-config.js','alert-common.js','alert-dates.js','alert-services.js','alert-decision-rules.js','task-priority.js','alert-decisions.mjs','finContratAlertService.js','periodeEssaiAlertService.js','ancienneteAlertService.js','ep-api.mjs','entretiens-store.mjs','entretiens-db.mjs','entretiens-rules.mjs','adp-rules.js','doc-templates.js','position-titles.js','adp-medical.mjs','adp-medical-export.mjs','adp-essai.mjs','import-report.mjs','xlsx-writer.js','server.mjs','audit-log.mjs','equality-index.js','hr-history.mjs','hr-rates.js','leave-api.mjs','leave-rules.js','leave-store.mjs','leave-db.mjs','leave-import.mjs','position-recruitment.mjs','position-registry.mjs','position-vacancies.mjs','index.html','core-rh.html','scripts/start-core.mjs','scripts/import-core-roster.mjs','scripts/prepare-core-accounts.mjs','scripts/export-collaborateurs.mjs','presentation-ppt.mjs','access-link.mjs','data/collaborateurs-test.csv'];
  for(const file of files)await copyFile(new URL('../'+file,import.meta.url),join(dir,file));
  await symlink(fileURLToPath(new URL('../node_modules',import.meta.url)),join(dir,'node_modules'),'dir');
  execFileSync(process.execPath,['scripts/start-core.mjs','--initialize-only'],{cwd:dir,stdio:'pipe',env:{...process.env,SYNAPSE_ROSTER_SOURCE:'data/collaborateurs-test.csv'}});
  const rosterFile=join(dir,'data/.core-roster.json');let roster=JSON.parse(await readFile(rosterFile,'utf8'));
  assert.equal(roster.collaborateurs.length,100);
  assert.equal(population(roster.collaborateurs).length,80);
  const provider=roster.collaborateurs.find(p=>p.type_contrat==='Freelance');assert.equal(typeof provider.honoraires_mensuels,'number');assert.equal(provider.solde_cp,null);assert.ok(provider.sexe);
  const [headers,...csvRows]=parseCSV(await readFile(join(dir,'data/collaborateurs-test.csv'),'utf8'));
  const password=csvRows[0][headers.indexOf('mot_de_passe')];
  const socket=createServer();await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
  server=spawn(process.execPath,['server.mjs'],{cwd:dir,env:{...process.env,SYNAPSE_ALLOW_LOCAL_FALLBACK:'1',SYNAPSE_PORT:String(port)},stdio:['ignore','pipe','pipe']});
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Serveur non démarré')),10000);server.once('error',reject);server.once('exit',code=>{clearTimeout(timeout);reject(Error('Serveur arrêté '+code));});server.stdout.on('data',()=>{clearTimeout(timeout);resolve();});});
  const base='http://127.0.0.1:'+port;
  async function login(id){const person=roster.collaborateurs.find(e=>e.id===id);const response=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:person.email,password})});return {response,cookie:response.headers.get('set-cookie')?.split(';')[0]};}
  async function context(cookie,population='courants'){const response=await fetch(base+'/api/core/context?population='+population,{headers:{cookie}});return {response,data:await response.json()};}
  const inactive=roster.collaborateurs.find(p=>isFormer(p));assert.equal((await login(inactive.id)).response.status,401);
  const person=roster.collaborateurs.find(p=>p.role==='COLLABORATEUR'&&canLogin(p));const coll=await login(person.id);assert.equal(coll.response.status,200);
  const profile=async(cookie,id)=>{const response=await fetch(base+'/api/core/person?id='+id,{headers:cookie?{cookie}:{}});return {response,data:await response.json()};};
  assert.equal((await profile(null,'1012')).response.status,401);
  const publicCard=await profile(coll.cookie,'1012');assert.equal(publicCard.data.detailed,false);assert.deepEqual(Object.keys(publicCard.data.profile).sort(),['id','prenom','nom','email','intitule_poste','code_service','code_direction','telephone_professionnel'].sort());
  assert.equal((await profile(coll.cookie,inactive.id)).response.status,404);
  const normal=await context(coll.cookie,'anciens');assert.equal(normal.data.population,'courants');assert.equal(normal.data.annuaire.length,80);assert.equal(normal.data.collaborateurs.length,1);assert.equal(normal.data.organigramme.length,80);assert.ok(normal.data.annuaire.every(p=>!('salaire_brut_mensuel' in p)&&!('sexe' in p)));
  const dsi=await login('1014');const team=await context(dsi.cookie);const expected=population(roster.collaborateurs).filter(p=>teamIds('1014',roster.collaborateurs).has(p.id));assert.deepEqual(team.data.collaborateurs.map(p=>p.id).sort(),expected.map(p=>p.id).sort());assert.ok(team.data.collaborateurs.length>5);
  const indirect=expected.find(p=>p.id!=='1014'&&p.id_manager!=='1014');assert.equal((await profile(dsi.cookie,indirect.id)).data.detailed,true);assert.equal((await profile(dsi.cookie,'1012')).data.detailed,false);

  const allowedSelf=await fetch(base+'/api/ged/self-service',{method:'POST',headers:{cookie:dsi.cookie,'Content-Type':'application/json'},body:JSON.stringify({empId:expected.find(p=>p.id_manager!=='1014'&&p.id!=='1014').id})});assert.equal(allowedSelf.status,200);
  const rh=await login('1012');const archived=await context(rh.cookie,'anciens');assert.equal(archived.data.annuaire.length,20);assert.equal(archived.data.organigramme.length,80);assert.equal((await profile(rh.cookie,inactive.id)).data.detailed,true);
  for(const cookie of [coll.cookie,dsi.cookie]){
    const dashboard=await fetch(base+'/core-rh.html?view=dashboard',{headers:{cookie},redirect:'manual'});
    assert.equal(dashboard.status,303);assert.equal(dashboard.headers.get('location'),'/mon-espace.html');
  }
  assert.equal((await fetch(base+'/core-rh.html?view=dashboard',{headers:{cookie:rh.cookie},redirect:'manual'})).status,200);
  const all=await context(rh.cookie,'tous');assert.equal(all.data.annuaire.length,100);
  const summary=await fetch(base+'/api/core/person?id=1012&summary=1',{headers:{cookie:rh.cookie}});const summaryData=await summary.json();assert.equal(summaryData.detailed,false);assert.deepEqual(Object.keys(summaryData.profile).sort(),['id','prenom','nom','email','intitule_poste','code_service','code_direction','telephone_professionnel'].sort());

  assert.equal((await fetch(base+'/api/auth/proxy/start',{method:'POST',headers:{cookie:rh.cookie,'Content-Type':'application/json'},body:JSON.stringify({targetId:inactive.id})})).status,404);
  const proxyStart=await fetch(base+'/api/auth/proxy/start',{method:'POST',headers:{cookie:rh.cookie,'Content-Type':'application/json'},body:JSON.stringify({targetId:'1001'})});assert.equal(proxyStart.status,200);
  const simulated=await context(rh.cookie);assert.equal(simulated.data.connectedUserId,'1001');assert.equal(simulated.data.role,'COLLABORATEUR');assert.equal(simulated.data.proxy.actorName,'Maxime DURAND');assert.equal((await profile(rh.cookie,'1014')).data.detailed,false);
  assert.equal((await fetch(base+'/api/import/analyze',{method:'POST',headers:{cookie:rh.cookie,'Content-Type':'application/json'},body:JSON.stringify({csvContent:'test',mode:'create_modify'})})).status,403);
  assert.equal((await fetch(base+'/api/core/self',{method:'POST',headers:{cookie:rh.cookie,'Content-Type':'application/json'},body:JSON.stringify({fields:{nom:'Interdit'}})})).status,403);
  assert.equal((await fetch(base+'/api/auth/proxy/stop',{method:'POST',headers:{cookie:rh.cookie}})).status,200);
  assert.equal((await context(rh.cookie)).data.role,'RH_ADMIN');
  assert.equal((await fetch(base+'/api/auth/proxy/start',{method:'POST',headers:{cookie:dsi.cookie,'Content-Type':'application/json'},body:JSON.stringify({targetId:'1001'})})).status,403);
  assert.equal((await fetch(base+'/data/collaborateurs-test.csv')).status,403);
  const other=roster.collaborateurs.find(p=>p.id==='1012');assert.equal((await fetch(base+'/api/core/photo?id='+other.id,{headers:{cookie:dsi.cookie}})).status,403);
  const deniedSelf=await fetch(base+'/api/ged/self-service',{method:'POST',headers:{cookie:dsi.cookie,'Content-Type':'application/json'},body:JSON.stringify({empId:'1012'})});assert.equal(deniedSelf.status,403);
  const deniedWrite=await fetch(base+'/api/ged/demande-submit',{method:'POST',headers:{cookie:dsi.cookie,'Content-Type':'application/json'},body:JSON.stringify({empId:inactive.id,fields:{nom:'Test'}})});assert.equal(deniedWrite.status,403);
  const archivedSelf=await fetch(base+'/api/ged/self-service',{method:'POST',headers:{cookie:dsi.cookie,'Content-Type':'application/json'},body:JSON.stringify({empId:inactive.id})});assert.equal(archivedSelf.status,403);
  const grandchild=expected.find(p=>p.id_manager!=='1014'&&p.id!=='1014');assert.equal((await fetch(base+'/api/core/photo?id='+grandchild.id,{headers:{cookie:dsi.cookie}})).status,404);
  const importApi = (action, type, payload, cookie = rh.cookie) => fetch(base + '/api/import/' + action + '?type=' + type, {
    headers: { cookie, 'Content-Type': 'application/json' },
    ...(payload && { method: 'POST', body: JSON.stringify(payload) })
  });
  const dossierTemplate = await (await importApi('template', 'dossier')).text();
  const [dossierHeaders] = parseCSV(dossierTemplate);
  assert.equal(parseCSV(dossierTemplate).length, 1);
  assert.ok(dossierHeaders.includes('diplome'));
  assert.ok(!dossierHeaders.includes('solde_cp'));

  const dossierPatch = await (await importApi('analyze', 'dossier', {
    csvContent: 'id_collaborateur;nom;statut_collaborateur\n1012;Test;\n', mode: 'modify'
  })).json();
  assert.equal(dossierPatch.summary.modified, 1);
  assert.deepEqual(dossierPatch.rows[0].changes.map(change => change.column), ['nom']);

  const template = await (await importApi('template', 'gta')).text();
  assert.equal(parseCSV(template).length, 1);
  assert.equal((await importApi('export', 'gta', null, coll.cookie)).status, 403);
  const future = new Date();
  future.setUTCDate(future.getUTCDate() + 21 + (8 - future.getUTCDay()) % 7);
  while (!isWorkingDay(future.toISOString().slice(0, 10))) future.setUTCDate(future.getUTCDate() + 1);
  const date = future.toISOString().slice(0, 10);
  const row = ['TEST-001', person.id, 'AUTRE', date, date, 'matin', 'apres-midi'].join(',');
  const invalid = await (await importApi('execute', 'gta', { csvContent: template + row + '\n' + row })).json();
  assert.equal(invalid.summary.rejected, 2);
  assert.ok(invalid.rows.every(entry => entry.errors[0].column === 'reference_gta'));
  assert.equal(await (await importApi('export', 'gta')).text(), template);

  const csvContent = template + row + '\n';
  const preview = await (await importApi('analyze', 'gta', { csvContent })).json();
  assert.equal(preview.status, 'ready');
  assert.equal(preview.summary.created, 1);
  assert.equal(await (await importApi('export', 'gta')).text(), template);
  const created = await (await importApi('execute', 'gta', { csvContent })).json();
  assert.equal(created.status, 'success');
  assert.equal(created.summary.created, 1);
  const exportedGta = await (await importApi('export', 'gta')).text();
  assert.equal(parseCSV(exportedGta)[1].join(','), row);
  const replay = await (await importApi('execute', 'gta', { csvContent: exportedGta })).json();
  assert.equal(replay.summary.unchanged, 1);
  assert.equal(replay.summary.created, 0);
  const conflict = await (await importApi('execute', 'gta', { csvContent: exportedGta.replace('AUTRE', 'TELETRAVAIL') })).json();
  assert.equal(conflict.status, 'rejected');
  assert.equal(conflict.rows[0].errors[0].column, 'type_demande');
  // Un compte désactivé perd sa session dès la requête suivante, sans redémarrer.
  roster.collaborateurs.find(p=>p.id===person.id).compte_actif='Non';await writeFile(rosterFile,JSON.stringify(roster));assert.equal((await context(coll.cookie)).response.status,401);
  roster.collaborateurs.find(p=>p.id===person.id).compte_actif='Oui';await writeFile(rosterFile,JSON.stringify(roster));assert.equal((await context(coll.cookie)).response.status,401);
  // Import effectif des nouveaux champs, y compris remise à vide des droits salariés.
  const api=await import(pathToFileURL(join(dir,'import-api.mjs')));
  const original=await readFile(join(dir,'data/collaborateurs-test.csv'),'utf8');
  let analysis=await api.analyzeImport({csvContent:original,filename:'final.csv',mode:'create_modify',userId:'1012'});assert.equal(analysis.summary.rejected,0);assert.equal(analysis.summary.unchanged,100);
  const imported=roster.collaborateurs.find(p=>p.id===provider.id);imported.type_contrat='CDI';imported.categorie_personnel='Personnel salarié / formation';imported.salaire_brut_mensuel=4000;imported.solde_cp=15;imported.solde_rtt=5;imported.classification='Cadre';await writeFile(rosterFile,JSON.stringify(roster));
  analysis=await api.analyzeImport({csvContent:original,filename:'final.csv',mode:'create_modify',userId:'1012'});
  const result=await api.executeImport({csvContent:original,filename:'final.csv',mode:'create_modify',userId:'1012',acceptedRowLines:analysis.rows.map(r=>r.line),acceptedWarnings:analysis.rows.map(r=>r.line)});assert.notEqual(result.status,'rejected');
  const updated=JSON.parse(await readFile(rosterFile,'utf8')).collaborateurs.find(p=>p.id===provider.id);assert.equal(updated.solde_cp,null);assert.equal(updated.classification,null);assert.equal(updated.salaire_brut_mensuel,null);assert.equal(updated.type_contrat,'Freelance');
  execFileSync(process.execPath,['scripts/export-collaborateurs.mjs'],{cwd:dir});const exported=await readFile(join(dir,'.core-roster-export.csv'),'utf8');const check=await api.analyzeImport({csvContent:exported,filename:'export.csv',mode:'create_modify',userId:'1012'});assert.equal(check.summary.unchanged,100);assert.equal(check.summary.rejected,0);
  // Un même import ajoute, modifie et ignore les lignes inchangées sans supprimer les absents.
  const baseline=JSON.parse(await readFile(rosterFile,'utf8'));
  const chosen=baseline.collaborateurs.find(p=>p.id==='1001');chosen.documents=['référence conservée'];await writeFile(rosterFile,JSON.stringify(baseline));
  const asRecord=row=>Object.fromEntries(headers.map((field,index)=>[field,row[index]]));
  const existingRow=asRecord(csvRows.find(row=>row[headers.indexOf('id_collaborateur')]==='1001'));existingRow.intitule_poste='Gestionnaire paie et administration';
  const newRow={...existingRow,id_collaborateur:'NEW1101',email:'new1101@synapse360.test',prenom:'Test',nom:'Import',compte_actif:'Oui',statut_collaborateur:'Courant'};
  const unchangedRow=asRecord(csvRows.find(row=>row[headers.indexOf('id_collaborateur')]==='1014'));
  const mixedCsv=rowsToCSV([existingRow,newRow,unchangedRow],headers);
  const mixed=await api.analyzeImport({csvContent:mixedCsv,filename:'mixte.csv',mode:'create_modify',userId:'1012'});
  assert.equal(mixed.summary.created,1);assert.equal(mixed.summary.modified,1);assert.equal(mixed.summary.unchanged,1);assert.equal(mixed.summary.rejected,0);
  await api.executeImport({csvContent:mixedCsv,filename:'mixte.csv',mode:'create_modify',userId:'1012',acceptedRowLines:mixed.rows.map(r=>r.line),acceptedWarnings:[]});
  const after=JSON.parse(await readFile(rosterFile,'utf8'));assert.equal(after.collaborateurs.length,101);
  assert.ok(after.collaborateurs.some(p=>p.id==='1094'));assert.equal(after.collaborateurs.find(p=>p.id==='1001').intitule_poste,existingRow.intitule_poste);
  assert.deepEqual(after.collaborateurs.find(p=>p.id==='1001').documents,['référence conservée']);
  const repeat=await api.analyzeImport({csvContent:mixedCsv,filename:'mixte.csv',mode:'create_modify',userId:'1012'});assert.equal(repeat.summary.unchanged,3);assert.equal(repeat.summary.created,0);assert.equal(repeat.summary.modified,0);
  // Informations en lecture seule pour collaborateurs et managers ; RH conserve son édition personnelle.
  const fresh=await login('1001');assert.equal(fresh.response.status,200);
  const update=(cookie,body)=>fetch(base+'/api/core/self',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await update(fresh.cookie,{fields:{nom:'Interdit'}})).status,403);
  assert.equal((await update(dsi.cookie,{fields:{nom:'Interdit'}})).status,403);
  assert.equal((await update(rh.cookie,{empId:'1001',fields:{nom:'Interdit'}})).status,403);
  assert.equal((await update(rh.cookie,{fields:{role:'COLLABORATEUR'}})).status,400);
  assert.equal((await update(rh.cookie,{fields:{email:'1001@synapse360.test'}})).status,409);
  assert.equal((await update(rh.cookie,{fields:{date_naissance:'2026-02-30'}})).status,400);
  // Les bulletins visibles sont personnels, même pour un manager : aucun accès à ceux de son équipe.
  async function uploadPay(id){const response=await fetch(base+'/api/ged/upload',{method:'POST',headers:{cookie:rh.cookie,'Content-Type':'application/json'},body:JSON.stringify({empId:id,filename:'bulletin-test.pdf',category:'Bulletins de paie',space:'internes',base64Content:Buffer.from('%PDF-1.4 test').toString('base64'),mimeType:'application/pdf'})});assert.equal(response.status,200);return (await response.json()).doc.docId;}
  const employeePay=await uploadPay('1001'),managerPay=await uploadPay('1014');
  const docs=async(cookie,id)=>(await fetch(base+'/api/ged/list',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({empId:id})}));
  assert.ok((await (await docs(fresh.cookie,'1001')).json()).documents.some(doc=>doc.docId===employeePay));
  assert.ok((await (await docs(dsi.cookie,'1014')).json()).documents.some(doc=>doc.docId===managerPay));
  assert.equal((await docs(dsi.cookie,'1001')).status,403);
  const download=async(cookie,id)=>fetch(base+'/api/ged/download',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({docId:id})});
  assert.equal((await download(fresh.cookie,employeePay)).status,200);assert.equal((await download(dsi.cookie,employeePay)).status,403);assert.equal((await download(dsi.cookie,managerPay)).status,200);
  assert.equal((await update(rh.cookie,{fields:{nom:'DURAND modifié',prenom:'Maxime',email:'rh.modifie@synapse360.test'}})).status,200);
  const own=await context(rh.cookie);assert.equal(own.response.status,200);assert.equal(own.data.role,'RH_ADMIN');
  const newLogin=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'rh.modifie@synapse360.test',password})});assert.equal(newLogin.status,200);
  const credentialRows=parseCSV(await readFile(join(dir,'.core-credentials.csv'),'utf8'));const emailColumn=credentialRows[0].indexOf('email');assert.equal(credentialRows.find(row=>row[0]==='1012')[emailColumn],'rh.modifie@synapse360.test');
  // Lien de connexion : RH uniquement ; la personne choisit son mot de passe, le lien ne sert qu'une fois.
  const accessPerson=roster.collaborateurs.find(p=>p.role==='COLLABORATEUR'&&canLogin(p)&&!['1001','1012','1014'].includes(p.id)&&p.id!==person.id).id;
  const accessLink=(cookie,body)=>fetch(base+'/api/core/access-link',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await accessLink(dsi.cookie,{empId:accessPerson})).status,403);
  const accessCreated=await (await accessLink(rh.cookie,{empId:accessPerson})).json();
  assert.match(accessCreated.link,/\/activation\.html#[\w-]{30,}$/);assert.equal(accessCreated.emailed,false);
  const accessToken=accessCreated.link.split('#')[1];
  const accessInspected=await (await fetch(base+'/api/access/activation?jeton='+encodeURIComponent(accessToken))).json();assert.equal(accessInspected.valid,true);assert.ok(!accessInspected.email.includes(accessCreated.email.split('@')[0]),'e-mail masqué');
  const activateAccess=password=>fetch(base+'/api/access/activation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jeton:accessToken,motDePasse:password})});
  assert.equal((await activateAccess('court1')).status,400);
  assert.equal((await activateAccess('Nouveau-mot-de-passe-2026')).status,200);
  assert.equal((await activateAccess('Nouveau-mot-de-passe-2026')).status,410,'lien à usage unique');
  const activatedLogin=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:accessCreated.email,password:'Nouveau-mot-de-passe-2026'})});
  assert.equal(activatedLogin.status,200);
  const accounts=JSON.parse(await readFile(join(dir,'.core-accounts.json'),'utf8'));assert.ok(!JSON.stringify(accounts).includes('Nouveau-mot-de-passe-2026'),'mot de passe jamais stocké en clair');
  // Présentation PowerPoint du Tableau de bord : RH uniquement, version Codir complète et version Comex resserrée.
  const deck=async(cookie,extra='')=>fetch(base+'/api/adp/presentation.pptx?prestataires=0&population=courants'+extra,{headers:{cookie}});
  assert.equal((await deck(dsi.cookie)).status,403);
  const codir=await deck(rh.cookie);assert.equal(codir.status,200);
  assert.match(codir.headers.get('content-type'),/presentationml/);
  const codirBytes=Buffer.from(await codir.arrayBuffer());assert.equal(codirBytes.subarray(0,2).toString(),'PK');
  const comexBytes=Buffer.from(await (await deck(rh.cookie,'&public=comex&rubrique=synthese&rubrique=inconnue&titre=Revue')).arrayBuffer());
  assert.equal(comexBytes.subarray(0,2).toString(),'PK');assert.ok(comexBytes.length<codirBytes.length,'la version Comex est plus courte');
  // Cloche de notifications : réservée aux personnes connectées, contenu selon le profil, exemples fictifs signalés et hors badge.
  assert.equal((await fetch(base+'/api/notifications')).status,401);
  for(const cookie of [fresh.cookie,dsi.cookie,rh.cookie]){
    const notifications=await (await fetch(base+'/api/notifications',{headers:{cookie}})).json();
    assert.ok(Array.isArray(notifications.items)&&notifications.items.length,'au moins une notification (réelle ou exemple)');
    assert.equal(notifications.todo,notifications.items.filter(i=>i.kind==='todo'&&!i.fictif).length);
    assert.ok(notifications.items.every(i=>i.title&&i.module&&i.href&&['todo','info'].includes(i.kind)));
  }
  const rhNotifications=await (await fetch(base+'/api/notifications',{headers:{cookie:rh.cookie}})).json();
  const infoItem=rhNotifications.items.find(i=>i.kind==='info');
  if(infoItem){
    assert.equal((await fetch(base+'/api/notifications/read',{method:'POST',headers:{cookie:rh.cookie,'Content-Type':'application/json'},body:JSON.stringify({ids:[infoItem.id]})})).status,200);
    assert.equal((await (await fetch(base+'/api/notifications',{headers:{cookie:rh.cookie}})).json()).items.find(i=>i.id===infoItem.id).read,true);
  }
  // La RH modifie la fiche d'un autre collaborateur ; managers et collaborateurs ne le peuvent pas ; la modification est tracée.
  const editPerson=(cookie,body)=>fetch(base+'/api/core/person',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await editPerson(fresh.cookie,{empId:'1001',fields:{nom:'Interdit'}})).status,403);
  assert.equal((await editPerson(dsi.cookie,{empId:'1001',fields:{nom:'Interdit'}})).status,403);
  assert.equal((await editPerson(rh.cookie,{empId:'1001',fields:{role:'RH_ADMIN'}})).status,400);
  assert.equal((await editPerson(rh.cookie,{empId:'1001',fields:{type_contrat:'Inventé'}})).status,400);
  assert.equal((await editPerson(rh.cookie,{empId:'1001',fields:{date_fin_contrat:'2026-13-01'}})).status,400);
  const previousTitle=JSON.parse(await readFile(rosterFile,'utf8')).collaborateurs.find(p=>p.id==='1001').intitule_poste;
  const edited=await editPerson(rh.cookie,{empId:'1001',fields:{intitule_poste:'Chargée de mission RH',telephone_personnel:'06 12 34 56 78'}});
  assert.equal(edited.status,200);
  const stored=JSON.parse(await readFile(rosterFile,'utf8')).collaborateurs.find(p=>p.id==='1001');
  assert.equal(stored.intitule_poste,'Chargée de mission RH');assert.equal(stored.adminUpdatedBy.id,'1012');
  assert.equal((await login('1001')).response.status,200,'le compte du collaborateur reste utilisable');
  let entry;
  for(let i=0;i<20&&!entry;i++){const journal=await (await fetch(base+'/api/core/journal',{headers:{cookie:rh.cookie}})).json();entry=journal.entries.find(e=>e.type==='profile-hr-edit'||e.key==='profile-hr-edit');if(!entry)await new Promise(r=>setTimeout(r,100));}
  assert.ok(entry,'modification tracée dans le journal');assert.equal(entry.targetId,'1001');assert.equal(entry.actorId,'1012');
  assert.deepEqual(entry.changes.find(c=>c.field==='intitule_poste'),{...entry.changes.find(c=>c.field==='intitule_poste'),before:previousTitle,after:'Chargée de mission RH'});
  // Historique de la fiche : uniquement ses modifications ; un enregistrement sans changement n'est pas tracé.
  assert.equal((await editPerson(rh.cookie,{empId:'1001',fields:{intitule_poste:'Chargée de mission RH'}})).status,200);
  const history=await (await fetch(base+'/api/core/journal?person=1001',{headers:{cookie:rh.cookie}})).json();
  assert.ok(history.entries.length>=1);assert.ok(history.entries.every(e=>e.targetId==='1001'||(e.changes||[]).every(c=>c.personId==='1001')));
  assert.equal(history.entries.filter(e=>e.type==='profile-hr-edit').length,1,'enregistrement sans changement non tracé');
  assert.equal(history.entries.find(e=>e.type==='profile-hr-edit').changes.find(c=>c.field==='intitule_poste').label,'Intitulé de poste');
  assert.equal((await fetch(base+'/api/core/journal?person=1001',{headers:{cookie:dsi.cookie}})).status,403);
  // Annuler une modification depuis l'historique : retour à la valeur précédente, ligne d'origine marquée, annulation tracée.
  const editEntry=history.entries.find(e=>e.type==='profile-hr-edit');
  const revert=body=>fetch(base+'/api/core/person/revert',{method:'POST',headers:{cookie:rh.cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await fetch(base+'/api/core/person/revert',{method:'POST',headers:{cookie:dsi.cookie,'Content-Type':'application/json'},body:JSON.stringify({empId:'1001',entryId:editEntry.id})})).status,403);
  assert.equal((await revert({empId:'1001',entryId:'inconnue'})).status,404);
  assert.equal((await revert({empId:'1001',entryId:editEntry.id})).status,200);
  const reverted=JSON.parse(await readFile(rosterFile,'utf8')).collaborateurs.find(p=>p.id==='1001');
  assert.equal(reverted.intitule_poste,previousTitle);assert.notEqual(reverted.telephone_personnel,'06 12 34 56 78');
  assert.equal((await revert({empId:'1001',entryId:editEntry.id})).status,409,'pas de double annulation');
  let journalAfter;for(let i=0;i<20;i++){journalAfter=await (await fetch(base+'/api/core/journal?person=1001',{headers:{cookie:rh.cookie}})).json();if(journalAfter.entries.some(e=>e.type==='profile-revert'))break;await new Promise(r=>setTimeout(r,100));}
  const revertEntry=journalAfter.entries.find(e=>e.type==='profile-revert');assert.ok(revertEntry,'annulation tracée');assert.equal(revertEntry.revertOf,editEntry.id);
  assert.equal(journalAfter.entries.find(e=>e.id===editEntry.id).revertedBy.id,revertEntry.id);
  assert.ok(revertEntry.changes.some(c=>c.field==='intitule_poste'&&c.after===previousTitle));


 }finally{if(server){server.kill();await new Promise(resolve=>{if(server.exitCode!==null)resolve();else server.once('exit',resolve);});}await rm(dir,{recursive:true,force:true});}
});


