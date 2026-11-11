import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcilePositions} from '../position-registry.mjs';
import {seedVacancies,VACANT_POSITIONS} from '../position-vacancies.mjs';
test('vacances : 15 positions, sept services, 1 ETP cible et rattachements valides',()=>{
 const services=new Map(VACANT_POSITIONS.map(([code,,id])=>[id,code]));
 const people=[...services].map(([id,code_service])=>({id,code_service,role:'MANAGER',intitule_poste:'Responsable '+code_service}));
 const registry=reconcilePositions(null,people);seedVacancies(registry,people);
 const vacancies=registry.positions.filter(p=>p.recruitable);assert.equal(vacancies.length,15);assert.equal(new Set(vacancies.map(p=>p.code_service)).size,7);
 assert.ok(vacancies.every(p=>p.capacityFte===1&&p.occupantIds.length===0&&registry.positions.some(parent=>parent.id===p.parentId)));
 seedVacancies(registry,people);assert.equal(registry.positions.filter(p=>p.recruitable).length,15);
 const again=reconcilePositions(registry,people);assert.equal(again.positions.filter(p=>p.recruitable).length,15);
});
