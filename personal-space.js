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
  return {employee,chain,manager,department,direction:employee.libelle_direction||(chain.length>2?chain[1].intitule_poste:chain.length>1?chain[0].intitule_poste:'Direction générale'),legalEntity:employee.entite_juridique||context.entite_juridique||'Non renseignée',team:[employee.libelle_equipe,manager?[manager.prenom,manager.nom].filter(Boolean).join(' '):'Direction générale'].filter(Boolean).join(' · '),provider:employee.type_contrat==='Freelance'};
}

// Années et mois révolus, avec anniversaires ramenés au dernier jour du mois.
export function formatSeniority(start, today=new Date()) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start||''))return 'Non renseignée';
  const [year,month,day]=start.split('-').map(Number);
  const entered=new Date(Date.UTC(year,month-1,day));
  if(entered.toISOString().slice(0,10)!==start)return 'Non renseignée';
  const current=new Date(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()));
  if(entered>current)return 'À venir';
  let months=(current.getUTCFullYear()-year)*12+current.getUTCMonth()-(month-1);
  const anniversaryDay=Math.min(day,new Date(Date.UTC(current.getUTCFullYear(),current.getUTCMonth()+1,0)).getUTCDate());
  if(current.getUTCDate()<anniversaryDay)months--;
  const years=Math.floor(months/12),remainder=months%12;
  return [years?`${years} an${years>1?'s':''}`:'',remainder?`${remainder} mois`:''].filter(Boolean).join(' et ')||'Moins d’un mois';
}
