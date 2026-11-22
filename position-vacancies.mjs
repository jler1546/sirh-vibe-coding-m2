// Positions vacantes de démonstration (recrutables depuis l'organigramme des positions).
// Chaque vague n'est ajoutée qu'une fois (vacanciesSeedVersion) : les positions déjà pourvues ou modifiées sont conservées.
export const VACANT_POSITIONS=[
 ['RH','Chargé de recrutement international','1002'],['RH','Gestionnaire SIRH','1002'],
 ['IT','Ingénieur cloud','1014'],['IT','Analyste sécurité applicative','1014'],['IT','Développeur intégration','1014'],
 ['VENTES','Commercial secteur Ouest','1043'],['VENTES','Chargé fidélisation clients','1043'],['VENTES','Commercial comptes publics','1043'],
 ['MKT','Chargé communication événementielle','1076'],['MKT','Analyste CRM','1076'],
 ['LOG','Coordinateur logistique export','1073'],['LOG','Gestionnaire approvisionnements','1073'],
 ['COMPTA','Comptable fournisseurs internationaux','1039'],['COMPTA','Analyste contrôle de gestion','1039'],
 ['ACHAT','Acheteur prestations intellectuelles','1098']
];
// Deuxième vague : une position par direction encore sans poste vacant (codes de service du fichier collaborateurs actuel).
export const VACANT_POSITIONS_V2=[
 ['DEVRH','Chargé de recrutement','1002'],
 ['CYBER','Analyste sécurité opérationnelle','1021'],
 ['GRDCPT','Ingénieur commercial grands comptes','1046'],
 ['RELCLI','Conseiller relation clients','1086'],
 ['COMPTA','Contrôleur de gestion junior','1035']
];
const WAVES=[VACANT_POSITIONS,VACANT_POSITIONS_V2];

function addVacancies(registry,people,list){
 for(const [code,title,preferred] of list){
  if(!people.some(p=>p.code_service===code))continue;
  if(registry.positions.some(p=>p.recruitable&&p.code_service===code&&p.title===title))continue;
  const manager=people.find(p=>p.id===preferred)||people.find(p=>p.code_service===code&&people.some(c=>c.id_manager===p.id));
  if(!manager)continue;
  const parent=registry.positions.find(p=>p.occupantIds.includes(manager.id));if(!parent)continue;
  registry.positions.push({id:'P'+String(registry.nextId++).padStart(6,'0'),title,code_service:code,managerPerson:manager.id,parentId:parent.id,kind:'individual',responsible:false,recruitable:true,capacityFte:1,occupantIds:[],assignments:{},history:[]});
 }
}
export function seedVacancies(registry,people){
 const done=Number(registry.vacanciesSeedVersion)||0;
 if(done>=WAVES.length)return;
 WAVES.slice(done).forEach(list=>addVacancies(registry,people,list));
 registry.vacanciesSeedVersion=WAVES.length;
}
