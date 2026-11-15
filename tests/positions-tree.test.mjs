import test from 'node:test';
import assert from 'node:assert/strict';
import { createPositions } from '../positions-tree.js';
const people=[{id:'dg',intitule_poste:'Directeur général',code_service:'DIR'},{id:'m',intitule_poste:'Responsable RH',id_manager:'dg',code_service:'RH'},{id:'a',intitule_poste:'Gestionnaire RH',id_manager:'m',code_service:'RH'},{id:'b',intitule_poste:'Gestionnaire RH',id_manager:'m',code_service:'RH'},{id:'c',intitule_poste:'Gestionnaire RH',id_manager:'dg',code_service:'RH'}];
test('postes : regroupement par intitulé, service et même responsable sans fusionner les lignes',()=>{
 const model=createPositions(people);
 assert.equal(model.positions.length,4);assert.equal(model.byPerson.get('a'),model.byPerson.get('b'));assert.notEqual(model.byPerson.get('a'),model.byPerson.get('c'));
 const team=model.byId.get(model.byPerson.get('a'));assert.equal(team.parentId,model.byPerson.get('m'));assert.equal(team.occupants.length,2);
 assert.equal(model.descendants(model.byPerson.get('dg')).size,3);
});
test('postes : ETP accessibles uniquement, quotités absentes et capacité non inventée',()=>{
 const model=createPositions(people,[{id:'a',taux_temps_travail:.8},{id:'b',taux_temps_travail:1}]);const team=model.byId.get(model.byPerson.get('a'));assert.equal(team.fte,1.8);assert.equal(team.knownRates,2);assert.equal(team.missingRates,0);assert.equal(team.capacity,undefined);
 const limited=createPositions(people,[{id:'a',taux_temps_travail:.8}]).byId.get(model.byPerson.get('a'));assert.equal(limited.fte,.8);assert.equal(limited.missingRates,1);
 assert.equal(createPositions([]).positions.length,0);
});
