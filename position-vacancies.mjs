export const VACANT_POSITIONS=[
 ['RH','Chargé de recrutement international','1002'],['RH','Gestionnaire SIRH','1002'],
 ['IT','Ingénieur cloud','1014'],['IT','Analyste sécurité applicative','1014'],['IT','Développeur intégration','1014'],
 ['VENTES','Commercial secteur Ouest','1043'],['VENTES','Chargé fidélisation clients','1043'],['VENTES','Commercial comptes publics','1043'],
 ['MKT','Chargé communication événementielle','1076'],['MKT','Analyste CRM','1076'],
 ['LOG','Coordinateur logistique export','1073'],['LOG','Gestionnaire approvisionnements','1073'],
 ['COMPTA','Comptable fournisseurs internationaux','1039'],['COMPTA','Analyste contrôle de gestion','1039'],
 ['ACHAT','Acheteur prestations intellectuelles','1098']
];
export function seedVacancies(registry,people){
 if(registry.vacanciesSeedVersion===1)return;
 for(const [code,title,preferred] of VACANT_POSITIONS){
  if(!people.some(p=>p.code_service===code))continue;
  const manager=people.find(p=>p.id===preferred)||people.find(p=>p.code_service===code&&people.some(c=>c.id_manager===p.id));
  if(!manager)continue;
  const parent=registry.positions.find(p=>p.occupantIds.includes(manager.id));if(!parent)continue;
  registry.positions.push({id:'P'+String(registry.nextId++).padStart(6,'0'),title,code_service:code,managerPerson:manager.id,parentId:parent.id,kind:'individual',responsible:false,recruitable:true,capacityFte:1,occupantIds:[],assignments:{},history:[]});
 }
 registry.vacanciesSeedVersion=1;
}
