import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,symlink,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import bcrypt from 'bcryptjs';
import {computeAlerts,alertPeople,alertUrgency,probationDuration,civilToday,addCalendarMonths} from '../adp-rules.js';
import {DOSSIER_FIELDS,projectDossier} from '../dossier-fields.js';
import {parseCSV} from '../import-api.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
async function fixture(){
 const dir=await mkdtemp(join(tmpdir(),'sirh-compliance-'));
 for(const name of await readdir(root))if(/\.(mjs|js|html)$/.test(name))await copyFile(join(root,name),join(dir,name));
 await mkdir(join(dir,'scripts'));await mkdir(join(dir,'data'));await mkdir(join(dir,'data/.core-runtime'));
 for(const name of ['import-core-roster.mjs'])await copyFile(join(root,'scripts',name),join(dir,'scripts',name));
 await symlink(join(root,'node_modules'),join(dir,'node_modules'),'dir');return dir;
}

test('CSV enrichi : toutes les colonnes métier survivent à l’import, secrets exclus',async()=>{
 const dir=await fixture();
 try{
  const source=join(root,'data/adp-demo/collaborateurs.csv');
  execFileSync(process.execPath,['scripts/import-core-roster.mjs',source],{cwd:dir,stdio:'pipe'});
  const roster=JSON.parse(await readFile(join(dir,'data/.core-roster.json'),'utf8'));
  const [headers,...rows]=parseCSV(await readFile(source,'utf8'));
  for(const name of headers)assert.ok(name==='mot_de_passe'||DOSSIER_FIELDS.some(f=>f.csv===name),name);
  const api=await import(new URL('file://'+join(dir,'import-api.mjs')));
  const analysis=await api.analyzeImport({csvContent:await readFile(source,'utf8'),filename:'enrichi.csv',mode:'create_modify',userId:roster.collaborateurs.find(p=>p.role==='RH_ADMIN').id});
  assert.equal(analysis.summary.rejected,0);assert.equal(analysis.summary.unchanged,roster.collaborateurs.length);
  for(const row of rows.filter(row=>row.some(Boolean))){
   const raw=Object.fromEntries(headers.map((h,i)=>[h,row[i]]));const person=roster.collaborateurs.find(p=>p.id===raw.id_collaborateur);assert.ok(person);
   for(const spec of DOSSIER_FIELDS.filter(f=>headers.includes(f.csv))){
    assert.ok(Object.hasOwn(person,spec.field),spec.csv);
    if(raw[spec.csv] && !['profil_acces','sexe','statut_collaborateur'].includes(spec.csv)){
     const expected=spec.type==='number'?Number(raw[spec.csv].replace(',','.')):raw[spec.csv];assert.equal(person[spec.field],expected,`${person.id}:${spec.csv}`);
    }
   }
   assert.ok(!('mot_de_passe'in person));
   const visible=projectDossier({...person,password:'secret',hash:'secret',salt:'secret',token:'secret'},{id:'external',role:'MANAGER'});
   for(const key of ['password','hash','salt','token','salaire_brut_mensuel','email_personnel'])assert.ok(!(key in visible),key);
  }
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('Alertes : jalons, exclusion des retards, dates civiles, classification et périmètres validés',()=>{
 const today='2026-11-17';const date=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
 for(const type_contrat of ['CDD','Stage'])for(const n of [61,60,59,30,29,15,14,0,-1,-90]){
  const person={id:'E',type_contrat,date_fin_contrat:date(n)};const alerts=computeAlerts([person,person],today);
  assert.equal(alerts.length,n>60||n<0?0:1);
  if(n<=60&&n>=0){const a=alerts[0];assert.equal(alertUrgency(a.days),n<15?'red':n<30?'orange':'green');assert.equal(a.milestone,n<=15?'J-15':n<=30?'J-30':'J-60');assert.equal(computeAlerts([{...person,echeances_regularisees:[a.key]}],today).length,1);}
 }
 for(const [name,months] of [['Employé N2',2],['TAM N3',3],['Agent de maîtrise',3],['Cadre dirigeant',4]])assert.equal(probationDuration(name),months);
 assert.deepEqual(computeAlerts([{id:'E',type_contrat:'CDI',classification:'inconnu'}],today),[]);
 assert.equal(addCalendarMonths('2026-12-31',2),'2027-02-28');assert.equal(addCalendarMonths('2027-12-31',2),'2028-02-29');
 for(const years of [1,5,10,15,20])assert.ok(computeAlerts([{id:'E',date_embauche:`${2026-years}-11-17`}],today).some(a=>a.type===`Ancienneté ${years} ans`));
 const people=[{id:'M',id_manager:'R'},{id:'D',id_manager:'M'},{id:'I',id_manager:'D'},{id:'O',id_manager:'R'},{id:'A',id_manager:'M',statut_collaborateur:'Ancien collaborateur'},{id:'late',id_manager:'M',type_contrat:'CDD',date_fin_contrat:'2026-01-01',statut_collaborateur:'Courant'}];
 assert.deepEqual(alertPeople({id:'M',role:'MANAGER'},people,today).map(p=>p.id),['D','late']);
 assert.deepEqual(alertPeople({id:'R',role:'RH_ADMIN'},people,today).map(p=>p.id),['M','D','I','O','late']);
 assert.deepEqual(alertPeople({id:'D',role:'COLLABORATEUR'},people,today),[]);
});

test('API : aucun dépôt collaborateur, confidentialité, alertes directes, PDF et état durable',async()=>{
 const dir=await fixture();let server;
 const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const base=`http://127.0.0.1:${port}`,today=civilToday(),day=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
 const password='Test-compliance-2026!';const hash=await bcrypt.hash(password,8);
 const person=(id,role='COLLABORATEUR',manager='M')=>({id,role,id_manager:manager,prenom:'Prénom '+id,nom:'Nom '+id,email:id.toLowerCase()+'@synapse360.test',type_contrat:'CDD',date_embauche:day(-100),date_fin_contrat:day(15),classification:'Employé',statut_collaborateur:'Courant',compte_actif:'Oui',code_service:'IT',intitule_poste:'Analyste',salaire_brut_mensuel:3210,email_personnel:'prive@example.test',mot_de_passe:'secret',passwordHash:'secret',salt:'secret'});
 const people=[person('RH','RH_ADMIN',null),person('M','MANAGER','RH'),person('E'),person('INDIRECT','COLLABORATEUR','E'),person('OUT','COLLABORATEUR','RH'),{...person('OLD'),statut_collaborateur:'Ancien collaborateur'}, {...person('LATE'),date_fin_contrat:day(-90)}];
 await writeFile(join(dir,'data/.core-roster.json'),JSON.stringify({services:{IT:'Informatique'},collaborateurs:people}));
 await writeFile(join(dir,'.core-accounts.json'),JSON.stringify(people.filter(p=>!['OLD','LATE'].includes(p.id)).map(p=>({id:p.id,email:p.email,hash}))));
 const post=(route,cookie,body)=>fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)});
 const get=(route,cookie)=>fetch(base+route,{headers:cookie?{cookie}:{}});
 async function start(){server=spawn(process.execPath,['server.mjs'],{cwd:dir,env:{...process.env,SYNAPSE_ALLOW_LOCAL_FALLBACK:'1',SYNAPSE_PORT:String(port),SYNAPSE_SANDBOX_MODE:'0',SYNAPSE_ADP_DEMO:'0'}});let output='';server.stderr.on('data',x=>output+=x);server.stdout.on('data',x=>output+=x);for(let i=0;i<100;i++){try{if((await get('/api/core/context')).status===401)return;}catch{}if(server.exitCode!==null)throw new Error(output);await new Promise(resolve=>setTimeout(resolve,20));}throw new Error('Serveur indisponible '+output);}
 async function stop(){server.kill();await new Promise(resolve=>server.exitCode!==null?resolve():server.once('exit',resolve));server=null;}
 async function login(id){const res=await post('/api/auth/login',null,{email:id.toLowerCase()+'@synapse360.test',password});assert.equal(res.status,200);return res.headers.get('set-cookie').split(';')[0];}
 try{
  await start();let rh=await login('RH');const manager=await login('M'),employee=await login('E'),outside=await login('OUT');
  assert.equal((await get('/api/core/alerts')).status,401);assert.equal((await get('/api/core/alerts',employee)).status,403);
  const ma=(await(await get('/api/core/alerts',manager)).json()).alerts;assert.deepEqual([...new Set(ma.map(a=>a.emp.id))].sort(),['E']);assert.ok(!ma.some(a=>a.days<0));
  const ra=(await(await get('/api/core/alerts',rh)).json()).alerts;assert.ok(ra.some(a=>a.emp.id==='INDIRECT'));assert.ok(!ra.some(a=>a.emp.id==='OLD'));
  for(const route of ['/api/core/context','/api/core/person?id=E']){
   const data=await(await get(route,manager)).json();const json=JSON.stringify(data.profile||data.collaborateurs.filter(p=>p.id!=='M'));for(const key of ['mot_de_passe','passwordHash','salt','email_personnel','salaire_brut_mensuel'])assert.ok(!json.includes('"'+key+'"'),route+key);
  }
  const own=(await(await get('/api/core/person?id=E',employee)).json()).profile;assert.equal(own.salaire_brut_mensuel,3210);assert.ok(!('mot_de_passe'in own));
  const pdf=Buffer.from('%PDF-1.4 test').toString('base64'),payload={empId:'E',filename:'contrat.pdf',category:'Contrats et avenants',space:'internes',base64Content:pdf,dateDocument:today};
  assert.equal((await post('/api/ged/collecte-open',rh,{empId:'E',piecesDemandees:['Identité']})).status,200);
  assert.equal((await post('/api/ged/upload',employee,{...payload,space:'embauche',category:"Autres pièces d'embauche",userId:'RH'})).status,403);
  assert.equal((await post('/api/ged/upload',manager,{...payload,empId:'OUT'})).status,403);
  assert.equal((await post('/api/ged/upload',manager,{...payload,category:'Justificatifs médicaux'})).status,403);
  assert.equal((await post('/api/ged/upload',manager,{...payload,dateDocument:day(1)})).status,400);
  assert.equal((await post('/api/ged/upload',manager,payload)).status,200);
  const medical=await post('/api/ged/upload',rh,{...payload,category:'Justificatifs médicaux'});assert.equal(medical.status,200);const medicalId=(await medical.json()).doc.docId;assert.equal((await post('/api/ged/download',manager,{docId:medicalId})).status,403);
  const archived=[];
  for(const modele of ['attestation-emploi','attestation-salaire','avenant','convocation']){
   assert.equal((await post('/api/ged/generate',manager,{empId:'E',modele})).status,403);
   const res=await post('/api/ged/generate',rh,{empId:'E',modele});assert.equal(res.status,200);const doc=(await res.json()).doc;archived.push(doc.docId);
   // Les modèles disciplinaires restent dans le dossier RH, y compris après génération.
   const confidential=modele==='convocation';
   if(confidential){
    assert.equal(doc.category,'Discipline et procédures');
    assert.equal((await post('/api/ged/download',employee,{docId:doc.docId})).status,403);
    assert.equal((await post('/api/ged/download',manager,{docId:doc.docId})).status,403);
   }
   const download=await post('/api/ged/download',confidential?rh:employee,{docId:doc.docId});assert.equal(download.status,200,modele);const text=Buffer.from(await download.arrayBuffer()).toString('latin1');assert.ok(text.startsWith('%PDF-'));assert.ok(text.includes('Prénom E Nom E'));if(modele==='attestation-salaire')assert.ok(text.includes('3\xA0210,00\xA0\x80'));
   assert.equal((await post('/api/ged/download',outside,{docId:doc.docId})).status,403);
   assert.equal((await post('/api/ged/replace',employee,{docId:doc.docId,filename:'remplace.pdf',base64Content:pdf})).status,403);
  }
  const before=await readFile(join(dir,'data/.core-roster.json'),'utf8');
  assert.equal((await post('/api/core/alerts/resolve',rh,{key:'obsolete'})).status,410);
  assert.equal(await readFile(join(dir,'data/.core-roster.json'),'utf8'),before);
  const legacyPage=await fetch(base+'/centre-notification.html',{headers:{cookie:manager},redirect:'manual'});
  assert.equal(legacyPage.status,303);assert.equal(legacyPage.headers.get('location'),'/core-rh.html?view=adp#alertes');
  const anonymousPage=await fetch(base+'/centre-notification.html',{redirect:'manual'});
  assert.equal(anonymousPage.status,303);assert.equal(anonymousPage.headers.get('location'),'/index.html');
  assert.equal((await get('/api/alertes')).status,401);
  assert.equal((await get('/api/alertes',employee)).status,403);
  for(const query of ['', '?equipe=OUT&userId=RH&role=RH_ADMIN', '?type=finContrat&urgence=orange&equipe=OUT']){
    const res=await get('/api/alertes'+query,manager);assert.equal(res.status,200);
    const data=await res.json();assert.deepEqual(data.finContrat.map(a=>a.salarieId),['E']);
    assert.equal(data.compteurs.total,1);assert.equal(data.compteurs.orange,1);
    for(const key of ['mot_de_passe','passwordHash','salt','email_personnel','salaire_brut_mensuel'])assert.ok(!JSON.stringify(data).includes('"'+key+'"'));
  }
  const anomalyData=JSON.parse(await readFile(join(dir,'data/.core-roster.json'),'utf8'));
  anomalyData.collaborateurs.push({...person('BAD'),type_contrat:'CDI',classification:'Inconnue'});
  await writeFile(join(dir,'data/.core-roster.json'),JSON.stringify(anomalyData));
  assert.ok((await(await get('/api/alertes',manager)).json()).anomalies.some(a=>a.salarieId==='BAD'));
  assert.equal((await get('/api/alertes?type=unknown',rh)).status,400);
  assert.equal((await get('/api/alertes?urgence=neutral',rh)).status,400);
  assert.equal((await(await get('/api/alertes?urgence=rouge',manager)).json()).compteurs.total,0);
  // Une mise à jour du référentiel importé est visible au prochain appel, sans cache ni tâche.
  const changed=JSON.parse(before);changed.collaborateurs.find(p=>p.id==='E').date_fin_contrat=day(61);
  await writeFile(join(dir,'data/.core-roster.json'),JSON.stringify(changed));
  assert.equal((await(await get('/api/alertes',manager)).json()).compteurs.total,0);
  await stop();await start();rh=await login('RH');
  const list=(await(await post('/api/ged/list',rh,{empId:'E'})).json()).documents;assert.ok(archived.every(id=>list.some(doc=>doc.docId===id)));
  for(const docId of archived)assert.equal((await post('/api/ged/download',rh,{docId})).status,200);
 }finally{if(server)await stop();await rm(dir,{recursive:true,force:true});}
});
