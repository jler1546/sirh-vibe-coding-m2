import test from 'node:test';
import assert from 'node:assert/strict';
import {computeAlerts as contract} from '../finContratAlertService.js';
import {computeAlerts as probation} from '../periodeEssaiAlertService.js';
import {computeAlerts as seniority} from '../ancienneteAlertService.js';
import {computeUrgence,computeAllAlerts,alertResponse} from '../alert-services.js';
import {civilToday,addCalendarMonths} from '../alert-dates.js';
const today='2026-11-17',date=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
test('Urgence unique et jalons : toutes les bornes, unicité et contrats éligibles',()=>{
 for(const [days,band,jalon] of [[61,null],[60,'vert','J-60'],[59,'vert','J-60'],[30,'vert','J-30'],[29,'orange','J-30'],[15,'orange','J-15'],[14,'rouge','J-15'],[0,'rouge','J-15'],[-1,null]]){
  assert.equal(computeUrgence(days),band);
  for(const type_contrat of ['CDD','Stage']){
   const p={id:'E',type_contrat,date_fin_contrat:date(days)},alerts=contract([p,p],today);
   assert.equal(alerts.length,band?1:0);
   if(band){assert.equal(alerts[0].urgence,band);assert.equal(alerts[0].details.jalonFranchi,jalon);}
  }
 }
 assert.deepEqual(contract([{type_contrat:'CDI',date_fin_contrat:date(10)},{type_contrat:'Alternance',date_fin_contrat:date(10)},{type_contrat:'CDD',date_fin_contrat:'2026-02-30'}],today),[]);
 for(const bad of [null,undefined,NaN,Infinity,1.5])assert.equal(computeUrgence(bad),null);
});
test('Essai : catégories importées, mois calendaires et absence de débordement',()=>{
 for(const [classification,dureeMois,categorie] of [['Employé N2',2,'Employé'],['TAM N3',3,'TAM'],['Agent de maîtrise',3,'TAM'],['Cadre dirigeant',4,'Cadre']]){
  const a=probation([{id:'E',type_contrat:'CDI',classification,date_embauche:'2026-10-31'}],'2026-12-31')[0];
  if(dureeMois===4){assert.equal(a.dateEcheance,'2027-02-28');}
  assert.equal(a.details.dureeMois,dureeMois);assert.equal(a.details.categorie,categorie);
 }
 assert.equal(addCalendarMonths('2023-10-31',4),'2024-02-29');
 assert.deepEqual(probation([{type_contrat:'CDI',classification:'Inconnu',date_embauche:today}],today),[]);
 assert.deepEqual(probation([{type_contrat:'CDD',classification:'Employé',date_embauche:today}],today),[]);
});
test('Ancienneté : prochain anniversaire seulement, paliers et 29 février',()=>{
 for(const years of [1,5,10,15,20]){
  const a=seniority([{id:'E',date_embauche:`${2026-years}-11-17`}],today);assert.equal(a.length,1);assert.equal(a[0].joursRestants,0);assert.equal(a[0].details.palierAnnees,years);
 }
 for(const years of [2,4,6,9,11,16,21])assert.deepEqual(seniority([{id:'E',date_embauche:`${2026-years}-11-17`}],today),[]);
 assert.deepEqual(seniority([{id:'E',date_embauche:'2021-11-16'}],today),[]);
 assert.deepEqual(seniority([{id:'E',date_embauche:'2027-01-01'}],today),[]);
 assert.equal(seniority([{id:'E',date_embauche:'2024-02-29'}],'2025-02-28')[0].dateEcheance,'2025-02-28');
 assert.equal(seniority([{id:'E',date_embauche:'2024-02-29'}],'2029-02-27')[0].joursRestants,1);
 assert.equal(seniority([{id:'E',date_embauche:'2020-02-29'}],'2040-02-28')[0].dateEcheance,'2040-02-29');
 assert.deepEqual(seniority([{id:'E',date_embauche:'2024-02-29'}],'2025-03-01'),[]);
});
test('Dates civiles Paris : passage à minuit et changements d’heure',()=>{
 assert.equal(civilToday(new Date('2026-11-17T23:30:00Z')),'2026-11-18');
 for(const [from,to] of [['2026-03-28','2026-03-30'],['2026-10-24','2026-10-26']]){
  assert.equal(contract([{id:'E',type_contrat:'CDD',date_fin_contrat:to}],from)[0].joursRestants,2);
 }
});
test('API modèle : tris, compteurs cohérents, filtres croisés et liste blanche',()=>{
 const people=[{id:'A',type_contrat:'CDD',date_fin_contrat:date(30),passwordHash:'secret',salaire_brut_mensuel:999},
  {id:'B',type_contrat:'Stage',date_fin_contrat:date(14)},
  {id:'C',type_contrat:'CDI',classification:'Employé',date_embauche:'2026-10-01'}];
 const all=computeAllAlerts(people,today),result=alertResponse(all);
 assert.deepEqual(result.finContrat.map(a=>a.salarieId),['B','A']);assert.equal(result.compteurs.total,3);
 assert.equal(result.compteurs.rouge+result.compteurs.orange+result.compteurs.vert,3);
 const filtered=alertResponse(all,{type:'finContrat',urgence:'vert'});assert.equal(filtered.compteurs.total,1);assert.equal(filtered.periodeEssai.length,0);
 assert.deepEqual(Object.keys(all[0]).sort(),['type','salarieId','nom','prenom','poste','equipe','dateEcheance','joursRestants','urgence','details'].sort());
 assert.ok(!JSON.stringify(result).includes('secret'));assert.ok(!JSON.stringify(result).includes('999'));
});
test('Fenêtre 0 à 60 jours appliquée aussi aux essais et à l’ancienneté',()=>{
 for(const n of [61,60,59,30,29,15,14,0,-1]){
  const end=date(n),start=addCalendarMonths(end,-2);
  const trial=probation([{id:'E',type_contrat:'CDI',classification:'Employé',date_embauche:start}],today);
  assert.equal(trial.length,n>=0&&n<=60?1:0,`essai J${n}`);
  const hire=`${Number(end.slice(0,4))-5}${end.slice(4)}`;
  const anniversary=seniority([{id:'E',date_embauche:hire}],today);
  assert.equal(anniversary.length,n>=0&&n<=60?1:0,`ancienneté J${n}`);
 }
});
