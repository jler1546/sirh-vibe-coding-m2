import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPersonalSpace, formatSeniority } from '../personal-space.js';

test('mon espace : contrat personnel, direction, service et ligne hiérarchique réelle',()=>{
 const people=[{id:'dg',prenom:'DG',intitule_poste:'Direction générale'}, {id:'rh',prenom:'RH',intitule_poste:'DRH',id_manager:'dg'}, {id:'manager',prenom:'Manager',intitule_poste:'Administration du personnel',id_manager:'rh'}, {id:'me',prenom:'Moi',intitule_poste:'Gestionnaire paie',id_manager:'manager',code_service:'RH',type_contrat:'CDI',date_embauche:'2020-01-01'}];
 const result=buildPersonalSpace({connectedUserId:'me',collaborateurs:[people[3]],organigramme:people,services:{RH:'Ressources humaines'}});
 assert.deepEqual(result.chain.map(person=>person.id),['dg','rh','manager','me']);assert.equal(result.direction,'DRH');assert.equal(result.team,'Manager');assert.equal(result.legalEntity,'Non renseignée');assert.equal(result.employee.date_embauche,'2020-01-01');assert.equal(result.provider,false);
});
test('mon espace : pas de boucle, prestataire et absence de données inventées',()=>{
 const person={id:'me',id_manager:'me',type_contrat:'Freelance'};
 const result=buildPersonalSpace({connectedUserId:'me',collaborateurs:[person],organigramme:[person]});assert.equal(result.chain.length,1);assert.equal(result.provider,true);assert.equal(result.legalEntity,'Non renseignée');
 assert.equal(buildPersonalSpace({connectedUserId:'missing',collaborateurs:[]}),null);
});

test('ancienneté : anniversaires, fin de mois et dates absentes ou futures',()=>{
 const today=new Date(2026,10,6);
 assert.equal(formatSeniority('2020-09-01',today),'6 ans et 2 mois');
 assert.equal(formatSeniority('2025-11-07',today),'11 mois');
 assert.equal(formatSeniority('2025-11-06',today),'1 an');
 assert.equal(formatSeniority('2024-02-29',new Date(2025,1,28)),'1 an');
 assert.equal(formatSeniority('2026-10-31',new Date(2026,10,30)),'1 mois');
 assert.equal(formatSeniority('2026-11-06',today),'Moins d’un mois');
 assert.equal(formatSeniority('2027-01-01',today),'À venir');
 assert.equal(formatSeniority(null,today),'Non renseignée');
 assert.equal(formatSeniority('2026-02-30',today),'Non renseignée');
});
