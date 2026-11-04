// Résumé personnel construit uniquement depuis la session et l’annuaire professionnel autorisé.
export function buildPersonalSpace(context) {
  const employee=context.collaborateurs.find(person=>person.id===context.connectedUserId);
  if(!employee)return null;
  const byId=new Map((context.organigramme||[]).map(person=>[person.id,person]));
  byId.set(employee.id,{id:employee.id,prenom:employee.prenom,nom:employee.nom,intitule_poste:employee.intitule_poste,code_service:employee.code_service,id_manager:employee.id_manager});
  const chain=[],seen=new Set();let current=byId.get(employee.id);
  while(current&&!seen.has(current.id)){seen.add(current.id);chain.unshift(current);current=byId.get(current.id_manager);}
  const manager=byId.get(employee.id_manager);
  const department=context.services?.[employee.code_service]||employee.code_service||'Non renseigné';
  return {employee,chain,manager,department,direction:chain.length>2?chain[1].intitule_poste:chain.length>1?chain[0].intitule_poste:'Direction générale',legalEntity:employee.entite_juridique||context.entite_juridique||'Non renseignée',team:manager?[manager.prenom,manager.nom].filter(Boolean).join(' '):'Direction générale',provider:employee.type_contrat==='Freelance'};
}
