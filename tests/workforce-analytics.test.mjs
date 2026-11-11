import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeWorkforce, buildRemuneration, buildAdpAnalytics, formatMeanTenure, selectAnalyticsPeople } from '../adp-rules.js';
import { generateBiPdf } from '../adp-report-pdf.mjs';
const today='2026-11-10';
const people=[
 {id:'head',type_contrat:'CDI',role:'MANAGER',code_service:'RH',date_embauche:'2010-01-01',date_naissance:'1980-01-01',classification:'Cadre',taux_temps_travail:1},
 {id:'a',type_contrat:'CDD',code_service:'IT',id_manager:'head',date_embauche:'2026-10-01',date_fin_contrat:'2027-10-01',date_naissance:'2000-01-01',classification:'Employé N1',taux_temps_travail:.5},
 {id:'provider',type_contrat:'Freelance',code_service:'IT',id_manager:'head',date_embauche:'2025-01-01',date_naissance:'1990-01-01'},
 {id:'left',type_contrat:'CDD',code_service:'IT',id_manager:'head',date_embauche:'2020-01-01',date_fin_contrat:'2026-10-31',statut_collaborateur:'Ancien collaborateur'},
 {id:'future',type_contrat:'CDI',code_service:'IT',id_manager:'head',date_embauche:'2026-12-01'},
 {id:'undated',type_contrat:'CDI',code_service:'IT',id_manager:'missing'}
];
test('analytics : périmètre daté, prestataires explicites, dénominateur et ETP',()=>{
 const report=analyzeWorkforce(people,{service:'IT'}, {},today),s=report.summary;
 assert.deepEqual(report.people.map(p=>p.id),['a','provider']);assert.equal(s.total,2);assert.equal(s.precarious,1);assert.equal(s.precariousRate,50);assert.equal(s.providers,1);assert.equal(s.fte,.5);assert.equal(s.fteKnown,1);assert.equal(s.fteMissing,0);
 assert.equal(report.unclassifiedHire,1);assert.equal(report.futureHire,1);
 const employees=analyzeWorkforce(people,{service:'IT',includeProviders:false},{},today);
 assert.equal(employees.summary.total,1);assert.equal(employees.summary.precariousRate,100);
 assert.equal(report.period.entrants,1);assert.equal(report.period.leavers,1);
});
test('analytics : dates d’entrée/sortie, fin inclusive et historique sans extrapolation des affectations',()=>{
 assert.deepEqual(selectAnalyticsPeople(people,{service:'IT'},'2026-10-31').map(p=>p.id),['a','provider','left']);
 assert.deepEqual(selectAnalyticsPeople(people,{service:'IT',population:'anciens'},today).map(p=>p.id),['left']);
 assert.equal(selectAnalyticsPeople(people,{service:'IT',population:'tous'},today).length,5);
 assert.throws(()=>analyzeWorkforce(people,{periodStart:'2026-12-01'},{},today));
 assert.throws(()=>analyzeWorkforce(people,{}, {},'2026-02-30'));
});
test('analytics : tranches vides, échantillons, données manquantes et durée lisible',()=>{
 const s=buildAdpAnalytics([people[0],people[1],people[5]],{},today,people);
 assert.ok(s.ageBands.some(([label,n])=>label==='30–34 ans'&&n===0));assert.equal(s.ageCount,2);assert.equal(s.unknownAge,1);assert.equal(s.meanAge,36);
 assert.equal(s.tenureCount,2);assert.ok(s.tenureByDepartment.every(row=>row.length===3));assert.equal(s.quality.unknownManager,1);assert.equal(s.quality.missingHire,1);assert.equal(s.quality.missingWorktime,1);
 assert.equal(formatMeanTenure(2.5),'2 ans et 6 mois');assert.equal(formatMeanTenure(null),'—');
 const empty=analyzeWorkforce(people,{service:'unknown'}, {},today);assert.equal(empty.summary.total,0);assert.equal(empty.summary.precariousRate,null);assert.equal(empty.summary.meanAge,null);
});
test('PDF analytics : mêmes filtres, date, effectifs, taux et qualité que le calcul écran',()=>{
 const report=analyzeWorkforce(people,{service:'IT',includeProviders:false},{IT:'Informatique'},today);
 const pdf=generateBiPdf({people:report.people,services:{IT:'Informatique'},today,filters:{description:report.description},analysis:report}).toString('latin1');
 assert.ok(pdf.startsWith('%PDF-'));assert.ok(pdf.includes('2026-11-10'));
 assert.ok(pdf.includes('Contrats precaires : 1 / 1 personnes.'));assert.ok(pdf.includes('Prestataires exclus'));
 assert.ok(pdf.includes('100 %'));assert.ok(pdf.includes('ETP calculables : 0,5'));
 assert.ok(pdf.includes('Managers references introuvables'));assert.ok(pdf.includes('aucun historique'));
});

test('pyramide : ventilation par sexe sans déduire les valeurs absentes',()=>{
 const data=[{date_naissance:'2000-01-01',sexe:'Femme'},{date_naissance:'2000-01-01',sexe:'Homme'},{date_naissance:'2000-01-01',sexe:''},{date_naissance:'1980-01-01',sexe:'F'}];
 const s=buildAdpAnalytics(data,{},today);
 assert.deepEqual(s.ageSexBands.find(([label])=>label==='25–29 ans'),['25–29 ans',1,1,1]);
 assert.deepEqual(s.ageSexBands.find(([label])=>label==='45–49 ans'),['45–49 ans',1,0,0]);
 assert.equal(s.unknownSexAge,1);
 assert.equal(s.ageSexBands.reduce((n,[,f,h,u])=>n+f+h+u,0),s.ageCount);
});


test('rémunérations : moyenne, médiane, valeurs absentes, zéro et honoraires séparés',()=>{
 const data=[{id:'a',type_contrat:'CDI',code_service:'IT',classification:'Cadre',salaire_brut_mensuel:2000},
 {id:'b',type_contrat:'CDI',code_service:'IT',classification:'Cadre',salaire_brut_mensuel:4000},
 {id:'c',type_contrat:'Stage',code_service:'RH',salaire_brut_mensuel:0},
 {id:'missing',type_contrat:'CDI',salaire_brut_mensuel:null},{id:'invalid',type_contrat:'CDI',salaire_brut_mensuel:-50},
 {id:'provider',type_contrat:'Freelance',salaire_brut_mensuel:9000,honoraires_mensuels:7000}];
 const pay=buildRemuneration(data,{IT:'Informatique'});
 assert.equal(pay.total,6000);assert.equal(pay.mean,2000);assert.equal(pay.median,2000);assert.equal(pay.annual,72000);
 assert.equal(pay.count,3);assert.deepEqual(pay.missingIds,['missing','invalid']);assert.equal(pay.fees.total,7000);
 assert.equal(pay.byService[0].mean,3000);assert.equal(pay.byService[0].median,3000);assert.equal(pay.bands.reduce((n,[,v])=>n+v,0),3);
 assert.equal(buildRemuneration([]).total,null);assert.equal(buildRemuneration([data[0],data[1]]).median,3000);
});
test('mouvements mensuels : mois vides, dates bornées et totaux identiques',()=>{
 const report=analyzeWorkforce(people,{periodStart:'2026-09-15'}, {},today);
 assert.deepEqual(report.period.months,[['2026-09',0,0,0],['2026-10',1,1,0],['2026-11',0,0,0]]);
 assert.equal(report.period.months.reduce((n,[,v])=>n+v,0),report.period.entrants);
 assert.equal(report.period.net,0);
 assert.ok(report.summary.qualityPeople.missingSalary.includes('a'));
});
test('rapport rémunérations : montants identiques dans le PDF et le modèle filtré',()=>{
 const data=[{...people[1],salaire_brut_mensuel:2500.5}];
 const analysis=analyzeWorkforce(data,{service:'IT'},{IT:'Informatique'},today);
 const pdf=generateBiPdf({people:analysis.people,analysis,today}).toString('latin1');
 assert.equal(analysis.remuneration.total,2500.5);assert.ok(pdf.includes('Remunerations'));assert.ok(pdf.includes('2 500,50'));assert.ok(pdf.includes('Mouvements mensuels'));
});

test('filtres multiples : union par champ, intersection entre champs et populations sans doublon',()=>{
 const data=[
  {...people[0],code_etablissement:'Paris'},
  {...people[1],code_etablissement:'Lyon'},
  {...people[3],classification:'Cadre',code_etablissement:'Paris'},
  {...people[4],code_etablissement:'Lyon'}
 ];
 const filters={population:['courants','anciens'],service:['RH','IT'],contrat:['CDI','CDD'],classification:['Cadre','Employé N1'],etablissement:['Paris','Lyon']};
 const report=analyzeWorkforce(data,filters,{RH:'Ressources humaines',IT:'Informatique'},today);
 assert.deepEqual(report.people.map(p=>p.id),['head','a','left']);
 assert.equal(new Set(report.people.map(p=>p.id)).size,3);
 assert.ok(report.description.includes('Ressources humaines, Informatique'));assert.ok(report.description.includes('CDI, CDD'));
 assert.deepEqual(analyzeWorkforce(data,{...filters,etablissement:['Lyon']},{},today).people.map(p=>p.id),['a']);
 assert.equal(selectAnalyticsPeople(data,{population:['tous','courants']},today).length,4);
 assert.equal(analyzeWorkforce(data,{service:[]},{},today).summary.total,2);
});
