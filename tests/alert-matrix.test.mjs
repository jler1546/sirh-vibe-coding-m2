import test from 'node:test';
import assert from 'node:assert/strict';
import {MATRIX_URGENCIES,alertGroup,buildAlertMatrix,filterAlertMatrix} from '../alert-matrix.js';

const sample=[
 {key:'c1',type:'Fin de CDD',days:-3}, {key:'c2',type:'Fin de Stage',days:15},
 {key:'c3',type:'Fin de Alternance',days:60}, {key:'p1',type:"Fin de période d'essai",days:30},
 {key:'p2',type:"Fin de période d'essai",days:14}, {key:'a1',type:'Ancienneté 5 ans',days:29},
 {key:'q1',type:'Classification à vérifier',days:null}
];
test('Matrice : familles contractuelles, essai, ancienneté, qualité et type futur',()=>{
 assert.deepEqual(sample.map(alertGroup),['contract','contract','contract','probation','probation','seniority','quality']);
 assert.equal(alertGroup({type:'Fin de période d’essai'}),'probation');
 assert.equal(alertGroup({type:'Fin d’alternance'}),'contract');
 assert.equal(alertGroup({type:'Nouvelle échéance'}),'other');
});
test('Matrice : les totaux des lignes et colonnes représentent toutes les alertes du périmètre fourni',()=>{
 const m=buildAlertMatrix(sample);assert.equal(m.total,7);
 assert.deepEqual(m.urgencyCounts,{red:2,orange:2,green:1,neutral:2});
 assert.equal(m.groups.reduce((n,g)=>n+g.total,0),m.total);
 for(const band of ['red','orange','green','neutral'])assert.equal(m.groups.reduce((n,g)=>n+g.counts[band],0),m.urgencyCounts[band]);
 assert.equal(m.groups.find(g=>g.id==='contract').total,3);
});
test('Matrice : une case applique simultanément le type et l’urgence, sans modifier les données',()=>{
 const before=JSON.stringify(sample);
 assert.deepEqual(filterAlertMatrix(sample,{group:'probation',urgency:'red'}).map(a=>a.key),['p2']);
 assert.deepEqual(filterAlertMatrix(sample,{group:'contract',urgency:'all'}).map(a=>a.key),['c1','c2','c3']);
 assert.deepEqual(filterAlertMatrix(sample,{urgency:'neutral'}).map(a=>a.key),['c3','q1']);
 assert.equal(filterAlertMatrix(sample).length,7);assert.equal(JSON.stringify(sample),before);
});
test('Matrice : un périmètre réduit ne compte aucune alerte extérieure',()=>{
 const m=buildAlertMatrix(sample.slice(3,5));assert.equal(m.total,2);assert.equal(m.groups.find(g=>g.id==='contract').total,0);assert.equal(m.urgencyCounts.orange,0);
 assert.deepEqual(filterAlertMatrix(sample.slice(3,5),{group:'contract'}),[]);
});
test('Matrice : état vide, cellules zéro et groupe de repli préservent les bornes',()=>{
 const empty=buildAlertMatrix([]);assert.equal(empty.total,0);assert.equal(empty.groups.length,4);assert.ok(empty.groups.every(g=>g.total===0));
 const m=buildAlertMatrix([{type:'Autre',days:59},{type:'Autre',days:60},{type:'Autre',days:0}]);
 assert.deepEqual(m.urgencyCounts,{red:1,orange:0,green:1,neutral:1});assert.equal(m.groups.at(-1).id,'other');
});

test('Présentation : trois urgences visibles, les alertes sans couleur restent accessibles par type',()=>{
 assert.deepEqual(MATRIX_URGENCIES.map(b=>b.id),['red','orange','green']);
 const matrix=buildAlertMatrix(sample);
 assert.equal(matrix.total,7);assert.equal(matrix.groups.find(g=>g.id==='quality').total,1);
 assert.ok(filterAlertMatrix(sample,{group:'contract'}).some(a=>a.days===60));
 assert.equal(filterAlertMatrix(sample,{group:'quality'}).length,1);
});
