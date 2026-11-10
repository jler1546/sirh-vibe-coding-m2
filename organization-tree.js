export function createOrganization(employees) {
  const byId = new Map(employees.map(person => [person.id, person]));
  const children = id => employees.filter(person => person.id_manager === id && person.id !== id)
    .sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));
  const parent = id => {
    const person = byId.get(id);
    return person && person.id_manager !== id ? byId.get(person.id_manager) : undefined;
  };
  const initial = id => {
    const person = byId.get(id) || employees[0];
    return { root: person ? (parent(person.id)?.id || person.id) : null, expanded: new Set(person ? [person.id, parent(person.id)?.id].filter(Boolean) : []) };
  };
  const myTeam = id => {
    const person=byId.get(id)||employees[0];
    const root=person ? (children(person.id).length ? person : parent(person.id)||person) : null;
    return {root:root?.id||null,expanded:new Set(root?[root.id]:[])};
  };
  const descendants = id => {
    const found=new Set([id]),pending=[id];
    while(pending.length){
      for(const person of children(pending.pop()))if(!found.has(person.id)){found.add(person.id);pending.push(person.id);}
    }
    found.delete(id);return found;
  };
  const serviceView = service => {
    const visible = new Set();
    for (const person of employees.filter(person => person.code_service === service)) {
      let current = person;
      const chain = new Set();
      while (current && !chain.has(current.id)) {
        chain.add(current.id); visible.add(current.id); current = parent(current.id);
      }
    }
    const roots = [...visible].filter(id => !visible.has(parent(id)?.id));
    // Un rattachement cyclique ne doit pas masquer tout un service.
    const covered = new Set();
    const visit = id => { if (covered.has(id)) return; covered.add(id); children(id).filter(p => visible.has(p.id)).forEach(p => visit(p.id)); };
    roots.forEach(visit);
    for (const id of visible) if (!covered.has(id)) { roots.push(id); visit(id); }
    return { visible, roots };
  };
  // Combiner des colonnes de feuilles équilibrées et des sous-arbres indépendants.
  const childColumns = people => {
    const leaves=people.filter(person=>!children(person.id).length);
    const count=leaves.length<=1?leaves.length:leaves.length<=4?2:3;
    const leafColumns=[];let offset=0;
    for(let index=0;index<count;index++){
      const size=Math.ceil((leaves.length-offset)/(count-index));
      leafColumns.push({stack:true,people:leaves.slice(offset,offset+size)});offset+=size;
    }
    const columns=[];let inserted=false;
    for(const person of people){
      if(children(person.id).length)columns.push({stack:false,people:[person]});
      else if(!inserted){columns.push(...leafColumns);inserted=true;}
    }
    return columns;
  };
  return { byId, children, parent, initial, myTeam, descendants, serviceView, childColumns };
}
