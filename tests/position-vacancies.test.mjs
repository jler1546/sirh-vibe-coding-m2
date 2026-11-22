import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcilePositions} from '../position-registry.mjs';
import {seedVacancies,VACANT_POSITIONS,VACANT_POSITIONS_V2} from '../position-vacancies.mjs';
test('vacances : 20 positions (deux vagues), onze services, 1 ETP cible et rattachements valides',()=>{
 // Un responsable par service (avec un collaborateur dans son équipe), même quand un responsable figure dans deux vagues.
 const codes=[...new Set([...VACANT_POSITIONS,...VACANT_POSITIONS_V2].map(([code])=>code))];
 const people=codes.flatMap(code=>[{id:'M-'+code,code_service:code,role:'MANAGER',intitule_poste:'Responsable '+code},{id:'C-'+code,code_service:code,id_manager:'M-'+code,role:'COLLABORATEUR',intitule_poste:'Chargé '+code}]);
 const registry=reconcilePositions(null,people);seedVacancies(registry,people);
 const vacancies=registry.positions.filter(p=>p.recruitable);assert.equal(vacancies.length,20);assert.equal(new Set(vacancies.map(p=>p.code_service)).size,11);
 assert.ok(vacancies.every(p=>p.capacityFte===1&&p.occupantIds.length===0&&registry.positions.some(parent=>parent.id===p.parentId)));
 seedVacancies(registry,people);assert.equal(registry.positions.filter(p=>p.recruitable).length,20);
 const again=reconcilePositions(registry,people);assert.equal(again.positions.filter(p=>p.recruitable).length,20);
});

test('vacances : un référentiel déjà initialisé (première vague) reçoit seulement la deuxième',()=>{
 // Un responsable par service (avec un collaborateur dans son équipe), même quand un responsable figure dans deux vagues.
 const codes=[...new Set([...VACANT_POSITIONS,...VACANT_POSITIONS_V2].map(([code])=>code))];
 const people=codes.flatMap(code=>[{id:'M-'+code,code_service:code,role:'MANAGER',intitule_poste:'Responsable '+code},{id:'C-'+code,code_service:code,id_manager:'M-'+code,role:'COLLABORATEUR',intitule_poste:'Chargé '+code}]);
 const registry=reconcilePositions(null,people);seedVacancies(registry,people);
 // Simule un référentiel de la version précédente : seule la première vague, version 1.
 registry.positions=registry.positions.filter(p=>!p.recruitable||VACANT_POSITIONS.some(([,title])=>title===p.title));registry.vacanciesSeedVersion=1;
 seedVacancies(registry,people);
 assert.equal(registry.positions.filter(p=>p.recruitable).length,20);assert.equal(registry.vacanciesSeedVersion,2);
});
