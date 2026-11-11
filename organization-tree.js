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
  const normalized=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const isSideReport=person=>/assistante? de direction/.test(normalized(person.intitule_poste))&&/directeur general|directrice generale/.test(normalized(parent(person.id)?.intitule_poste));
  return { byId, children, parent, initial, myTeam, descendants, serviceView, childColumns, isSideReport };
}

// Géométrie commune à toutes les liaisons d’une équipe. Les tronçons partagés
// ne sont peints qu’une fois, pour éviter les doubles traits et les détours.
export function organizationConnections(nodes) {
  const byId=new Map(nodes.map(node=>[node.id,node]));
  const families=new Map();
  for(const node of nodes){
    if(!node.parentId||!byId.has(node.parentId)||node.parentId===node.id)continue;
    if(!families.has(node.parentId))families.set(node.parentId,[]);
    families.get(node.parentId).push(node);
  }
  const round=value=>Math.round(value*100)/100;
  const point=(x,y)=>[round(x),round(y)];
  return [...families].map(([parentId,children])=>{
    const parent=byId.get(parentId),x=parent.left+parent.width/2,y=parent.top+parent.height;
    const below=children.filter(child=>!child.sideReport);
    const top=below.length?Math.min(...below.map(child=>child.top)):y;
    const bus=round(y+Math.max(0,(top-y)/2));
    const edges=children.map(child=>{
      if(child.sideReport){
        const start=point(parent.left+parent.width,parent.top+parent.height/2),end=point(child.left,child.top+child.height/2);
        return {childId:child.id,points:Math.abs(start[1]-end[1])<.02?[start,end]:[start,point((start[0]+end[0])/2,start[1]),point((start[0]+end[0])/2,end[1]),end]};
      }
      const aboveInStack=child.stackId&&children.some(sibling=>sibling!==child&&sibling.stackId===child.stackId&&sibling.top<child.top-1);
      // La première carte d’une colonne reçoit un lien par le haut, sans coude latéral.
      const end=aboveInStack?point(child.left,child.top+child.height/2):point(child.left+child.width/2,child.top);
      const rail=round(child.left-20);
      const points=aboveInStack
        ?[point(x,y),point(x,bus),point(rail,bus),point(rail,end[1]),end]
        :[point(x,y),point(x,bus),point(end[0],bus),end];
      return {childId:child.id,points};
    });
    const horizontal=new Map(),vertical=new Map();
    for(const edge of edges)for(let i=1;i<edge.points.length;i++){
      const [ax,ay]=edge.points[i-1],[bx,by]=edge.points[i];
      if(ax===bx&&ay===by)continue;
      const map=ay===by?horizontal:vertical,key=ay===by?ay:ax;
      const interval=ay===by?[Math.min(ax,bx),Math.max(ax,bx)]:[Math.min(ay,by),Math.max(ay,by)];
      if(!map.has(key))map.set(key,[]);map.get(key).push(interval);
    }
    const segments=[];
    for(const [axis,map] of [['h',horizontal],['v',vertical]])for(const [fixed,intervals] of map){
      const merged=[];
      for(const interval of intervals.sort((a,b)=>a[0]-b[0])){
        const previous=merged.at(-1);
        if(previous&&interval[0]<=previous[1]+.01)previous[1]=Math.max(previous[1],interval[1]);
        else merged.push([...interval]);
      }
      for(const [a,b] of merged)segments.push(axis==='h'?[[a,fixed],[b,fixed]]:[[fixed,a],[fixed,b]]);
    }
    return {parentId,edges,segments,path:segments.map(([[x,y],[tx,ty]])=>`M ${x} ${y} ${y===ty?'H '+tx:'V '+ty}`).join(' ')};
  });
}
