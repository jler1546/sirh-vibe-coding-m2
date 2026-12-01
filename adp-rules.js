import { positionTitleKey } from './position-titles.js';
import {civilToday,isCivilDate,formatCivilDate,daysBetween,addCalendarMonths} from './alert-dates.js';
export {civilToday,isCivilDate,formatCivilDate,daysBetween,addCalendarMonths} from './alert-dates.js';
import {computeAllAlerts,probationDuration,computeUrgence} from './alert-services.js';
export {probationDuration} from './alert-services.js';

export const MEDICAL_DOCUMENT = 'Justificatifs médicaux';
export const CATEGORIES_EMBAUCHE = ['Identité et droit au travail', 'CV et candidature', 'Diplômes et qualifications', 'Coordonnées bancaires (RIB)', 'État civil et domicile', "Autres pièces d'embauche"];
export const INTERVIEW_CATEGORY = 'Entretiens et évaluations';
// Documents internes classés par grands moments de la vie du salarié (ordre d'affichage).
export const INTERNAL_GROUPS = [
  ['Contrat et embauche', ['Contrats et avenants', 'DPAE et déclarations d’embauche', 'Fiche de poste', 'Règlement et chartes signés']],
  ['Paie et protection sociale', ['Bulletins de paie', 'DSN et déclarations sociales', 'Mutuelle et prévoyance', 'Épargne salariale et avantages']],
  ['Carrière et développement', [INTERVIEW_CATEGORY, 'Formation et habilitations', 'Mobilité et promotion']],
  ['Temps et santé', ['Temps, congés et absences', MEDICAL_DOCUMENT, 'Médecine du travail (avis)']],
  ['Courriers et procédures', ['Attestations et courriers', 'Discipline et procédures']],
  ['Fin de relation', ['Rupture et fin de contrat']],
  ['Divers', ['Autres documents internes']],
];
export const CATEGORIES_INTERNES = INTERNAL_GROUPS.flatMap(([, categories]) => categories);

// Catégories confidentielles : jamais visibles par un manager (santé, rémunération, données bancaires, procédures).
const MANAGER_HIDDEN = new Set([MEDICAL_DOCUMENT, 'Médecine du travail (avis)', 'Bulletins de paie', 'DSN et déclarations sociales',
  'Mutuelle et prévoyance', 'Épargne salariale et avantages', 'Coordonnées bancaires (RIB)', 'État civil et domicile', 'Discipline et procédures', 'Rupture et fin de contrat']);
export function managerDocumentCategory(category) {
  return !MANAGER_HIDDEN.has(category);
}
// Documents internes que le salarié retrouve dans son espace (une fois rendus visibles par la RH).
export const COLLABORATOR_INTERNAL_CATEGORIES = ['Contrats et avenants', 'DPAE et déclarations d’embauche', 'Fiche de poste', 'Règlement et chartes signés',
  'Bulletins de paie', 'Mutuelle et prévoyance', 'Épargne salariale et avantages', INTERVIEW_CATEGORY, 'Formation et habilitations', 'Mobilité et promotion',
  'Temps, congés et absences', 'Médecine du travail (avis)', 'Attestations et courriers', 'Rupture et fin de contrat'];

// Pièces attendues pour un dossier complet, selon le contrat (contrôle de complétude de la GED).
export function requiredDocuments(person = {}) {
  const contract = person.type_contrat;
  if (contract === 'Freelance') return [['Contrats et avenants', 'Contrat de prestation'], ['Identité et droit au travail', 'Pièce d’identité'], ['Coordonnées bancaires (RIB)', 'RIB']];
  const list = [
    ['Identité et droit au travail', 'Pièce d’identité'],
    ['Contrats et avenants', contract === 'Stage' ? 'Convention de stage' : 'Contrat de travail'],
    ['Coordonnées bancaires (RIB)', 'RIB'],
    ['Fiche de poste', 'Fiche de poste'],
    ['Médecine du travail (avis)', 'Visite d’information et de prévention'],
  ];
  if (contract !== 'Stage') list.splice(2, 0, ['DPAE et déclarations d’embauche', 'Accusé de réception DPAE'], ['Mutuelle et prévoyance', 'Affiliation ou dispense mutuelle']);
  return list;
}

// Code postal personnel : 5 chiffres en France (pays vide = France), format court libre à l'étranger.
export function postalCodeValid(code, country = '') {
  const value = String(code ?? '').trim();
  if (!value) return true;
  const place = String(country ?? '').trim();
  return !place || /^france$/i.test(place) ? /^\d{5}$/.test(value) : /^[\dA-Za-z\s-]{2,10}$/.test(value);
}

// Complétion d'un dossier : pièces obligatoires présentes / attendues. Une pièce compte si un document actif
// de sa catégorie existe et n'est pas « à remplacer » (refusé par les RH). `categories` limite le calcul aux
// catégories que la personne connectée peut voir (le manager ne voit pas les pièces médicales, par exemple).
export function dossierCompletion(person = {}, documents = [], { categories = null } = {}) {
  const required = requiredDocuments(person).filter(([category]) => !categories || categories.includes(category));
  const valid = new Set((documents || []).filter(doc => doc && !doc.deleted && doc.statut !== 'a_remplacer').map(doc => doc.category));
  const missing = required.filter(([category]) => !valid.has(category));
  const percent = required.length ? Math.round(100 * (required.length - missing.length) / required.length) : 100;
  return { required, missing, percent };
}

export function completedYears(from, today = civilToday()) {
  if (!isCivilDate(from) || from > today) return null;
  const years = Number(today.slice(0, 4)) - Number(from.slice(0, 4));
  return years - Number(addCalendarMonths(from, years * 12) > today);
}

// Population métier : une échéance dépassée ne vaut pas déclaration de sortie.
export function alertPeople(user, people, today = civilToday()) {
  if (!['RH_ADMIN','MANAGER'].includes(user?.role)) return [];
  return people.filter(emp => emp.statut_collaborateur !== 'Ancien collaborateur'
    && emp.statut_collaborateur !== 'SORTI'
    && !(isCivilDate(emp.date_sortie) && emp.date_sortie <= today)
    && (user.role === 'RH_ADMIN' || (emp.id !== user.id && emp.id_manager === user.id)));
}

// Adaptateur des consommateurs historiques ; calcul unique dans les trois services.
export function computeAlerts(people, today = civilToday()) {
  const byId=new Map(people.map(p=>[p.id,p]));
  return computeAllAlerts(people,today).map(a=>({
    key:`${a.salarieId}:${a.type}:${a.dateEcheance}`,alertType:a.type,emp:byId.get(a.salarieId),
    type:a.type==='finContrat'?'Fin de '+a.details.typeContrat:a.type==='periodeEssai'?"Fin de période d'essai":`Ancienneté ${a.details.palierAnnees} ans`,
    days:a.joursRestants,date:a.dateEcheance,milestone:a.details.jalonFranchi||null,
    reachedMilestones:a.type==='finContrat'?[60,30,15].filter(n=>a.joursRestants<=n).map(n=>`J-${n}`):[]
  }));
}
export function alertUrgency(days) {
  return ({rouge:'red',orange:'orange',vert:'green'})[computeUrgence(days)] || 'neutral';
}

export function alertSummary(alerts) {
  const critical = alerts.filter(alert => alertUrgency(alert.days) === 'red').length;
  return {
    level: critical ? 'red' : alerts.length ? 'orange' : '',
    text: critical ? `${critical} alerte(s) critique(s) à moins de 15 jours` : `${alerts.length} alerte(s) à surveiller`,
  };
}

// Filtres des visites médicales. « toOrganize » = retards + 90 jours + sans visite ou échéance à renseigner.
export const VISIT_FILTERS = ['toOrganize', 'upcoming', 'overdue', 'missing', 'all'];
const TO_ORGANIZE = new Set(['overdue', 'upcoming', 'missing']);
export function filterVisits(rows, filter, search = '') {
  const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr');
  const query = normalize(search.trim());
  return rows.filter(row => (filter === 'all' || row.status === filter || (filter === 'toOrganize' && TO_ORGANIZE.has(row.status)))
    && normalize(`${row.prenom} ${row.nom} ${row.empId}`).includes(query));
}

const frenchNumber = new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR', { maximumFractionDigits: 1 });
export function formatIndicator(value, unit) {
  return value == null ? '—' : `${frenchNumber.format(value)} ${unit}`;
}

export function isAnalyticsProvider(person){return person.type_contrat==='Freelance'||person.categorie_personnel==='Prestataire';}
export function formatMeanTenure(years){
  if(years==null)return '—';
  const months=Math.max(0,Math.floor(years*12)),fullYears=Math.floor(months/12),rest=months%12;
  return [fullYears?`${fullYears} an${fullYears>1?'s':''}`:'',rest?`${rest} mois`:''].filter(Boolean).join(' et ')||'Moins d’un mois';
}
export const analyticsValues=value=>[...new Set((Array.isArray(value)?value:[value]).filter(v=>typeof v==='string'&&v!==''))];
export function selectAnalyticsPeople(people,filters={},today=civilToday()){
  if(!isCivilDate(today))throw new Error('Fin de période invalide.');
  const selections=analyticsValues(filters.population),selection=selections.length?selections:['courants'];
  const dimensions=[['direction','code_direction'],['service','code_service'],['contrat','type_contrat'],['classification','classification'],['etablissement','code_etablissement']].map(([key,field])=>[analyticsValues(filters[key]),field]);
  return people.filter(person=>{
    for(const [values,field] of dimensions)if(values.length&&!values.includes(person[field]))return false;
    const sexes=analyticsValues(filters.sexe);if(sexes.length&&!sexes.includes(analyticsSex(person)))return false;
    if(filters.includeProviders===false&&isAnalyticsProvider(person))return false;
    if(selection.includes('tous'))return true;
    const start=isCivilDate(person.date_embauche)?person.date_embauche:null;
    const end=isCivilDate(person.date_sortie)?person.date_sortie:isCivilDate(person.date_fin_contrat)?person.date_fin_contrat:null;
    const knownFormer=['Ancien collaborateur','SORTI'].includes(person.statut_collaborateur);
    const left=end?end<today:knownFormer;
    return selection.includes('anciens')&&left||selection.includes('courants')&&Boolean(start&&start<=today&&!left);
  });
}
export function describeAnalyticsFilters(filters={},services={},directions={}){
  const population=analyticsValues(filters.population);
  const labels={courants:'Personnes présentes',anciens:'Collaborateurs sortis',tous:'Toutes les fiches'};
  const group=(key,prefix,fallback,map=value=>value)=>{const values=analyticsValues(filters[key]);return values.length?prefix+values.map(map).join(', '):fallback;};
  return [(population.length?population:['courants']).map(value=>labels[value]||labels.courants).join(', '),
    ...(analyticsValues(filters.direction).length?[group('direction','Direction : ','',value=>directions[value]||value)]:[]),
    group('service','Service : ','Tous les services',value=>services[value]||value),
    group('contrat','Contrat : ','Tous les contrats'),group('classification','Classification : ','Toutes les classifications'),
    group('etablissement','Établissement : ','Tous les établissements'),group('sexe','Sexe : ','Tous les sexes',value=>({femme:'Femmes',homme:'Hommes',inconnu:'Non renseigné'}[value]||value)),filters.includeProviders===false?'Prestataires exclus':'Prestataires inclus'].join(' · ');
}
export function analyzeWorkforce(people,filters={},services={},today=civilToday()){
  const periodStart=filters.periodStart||today.slice(0,4)+'-01-01';
  if(!isCivilDate(periodStart)||periodStart>today)throw new Error('La période doit commencer au plus tard à la fin de période.');
  const normalized={...filters,population:analyticsValues(filters.population).some(value=>['courants','anciens','tous'].includes(value))?analyticsValues(filters.population).filter(value=>['courants','anciens','tous'].includes(value)):['courants'],includeProviders:filters.includeProviders!==false,periodStart};
  const selected=selectAnalyticsPeople(people,normalized,today);
  const eventScope=selectAnalyticsPeople(people,{...normalized,population:'tous'},today);
  const within=date=>isCivilDate(date)&&date>=periodStart&&date<=today;
  const exit=person=>isCivilDate(person.date_sortie)?person.date_sortie:person.date_fin_contrat;
  const period={start:periodStart,end:today,
    entrants:eventScope.filter(p=>within(p.date_embauche)).length,
    leavers:eventScope.filter(p=>within(exit(p))&&exit(p)<today).length};
  period.net=period.entrants-period.leavers;
  period.months=[];
  for(let month=periodStart.slice(0,7);month<=today.slice(0,7);){
    const entrants=eventScope.filter(p=>within(p.date_embauche)&&p.date_embauche.startsWith(month)).length;
    const leavers=eventScope.filter(p=>within(exit(p))&&exit(p)<today&&exit(p).startsWith(month)).length;
    period.months.push([month,entrants,leavers,entrants-leavers]);
    const [year,m]=month.split('-').map(Number);month=m===12?`${year+1}-01`:`${year}-${String(m+1).padStart(2,'0')}`;
  }
  return {people:selected,summary:buildAdpAnalytics(selected,services,today,people),remuneration:buildRemuneration(selected,services),filters:normalized,
    description:describeAnalyticsFilters(normalized,services,Object.fromEntries(people.filter(p=>p.code_direction).map(p=>[p.code_direction,p.libelle_direction||p.code_direction]))),period,
    unclassifiedHire:eventScope.filter(p=>!isCivilDate(p.date_embauche)).length,
    futureHire:eventScope.filter(p=>isCivilDate(p.date_embauche)&&p.date_embauche>today).length};
}
export function analyticsSex(person){
  const value=String(person.sexe||'').trim().toLowerCase();
  return ['femme','f','féminin','feminin'].includes(value)?'femme':['homme','h','m','masculin'].includes(value)?'homme':'inconnu';
}

// SMIC mensuel brut de référence pour le contrôle qualité (temps plein, 35 h). À actualiser à chaque revalorisation.
export const SMIC_MENSUEL_BRUT = 1801.80;
// Catalogue des contrôles de qualité : thème, niveau (erreur = donnée fausse ou illégale, verification = à confirmer).
export const QUALITY_CHECKS = [
  { key: 'missingEndDate', category: 'Contrats', level: 'erreur', label: 'CDD, stages et alternances sans date de fin' },
  { key: 'cdiWithEndDate', category: 'Contrats', level: 'verification', label: 'CDI actifs avec une date de fin de contrat' },
  { key: 'cddTooLong', category: 'Contrats', level: 'verification', label: 'CDD de plus de 18 mois' },
  { key: 'stageTooLong', category: 'Contrats', level: 'erreur', label: 'Stages de plus de 6 mois' },
  { key: 'apprenticeTooOld', category: 'Contrats', level: 'verification', label: 'Alternants de plus de 29 ans à l’embauche' },
  { key: 'invalidContractDates', category: 'Contrats', level: 'erreur', label: 'Dates de sortie ou de contrat incohérentes' },
  { key: 'missingHire', category: 'Dates et statut', level: 'erreur', label: 'Dates d’entrée non exploitables à la fin de période' },
  { key: 'missingBirth', category: 'Dates et statut', level: 'erreur', label: 'Dates de naissance manquantes ou invalides' },
  { key: 'hiredTooYoung', category: 'Dates et statut', level: 'erreur', label: 'Embauches avant 16 ans' },
  { key: 'formerWithoutExit', category: 'Dates et statut', level: 'erreur', label: 'Anciens collaborateurs sans date de sortie' },
  { key: 'activeWithPastExit', category: 'Dates et statut', level: 'erreur', label: 'Collaborateurs actifs avec une date de sortie passée' },
  { key: 'invalidDates', category: 'Dates et statut', level: 'erreur', label: 'Dates mal formatées (format attendu aaaa-mm-jj)' },
  { key: 'formerWithAccess', category: 'Dates et statut', level: 'erreur', label: 'Collaborateurs sortis ayant encore un accès Manager ou RH' },
  { key: 'contractEndedStillPresent', category: 'Dates et statut', level: 'verification', label: 'Contrats terminés sur une fiche encore présente (sortie à saisir ou contrat à prolonger)' },
  { key: 'missingService', category: 'Organisation', level: 'erreur', label: 'Services non renseignés' },
  { key: 'missingClassification', category: 'Organisation', level: 'erreur', label: 'Classifications non renseignées (hors prestataires)' },
  { key: 'unknownManager', category: 'Organisation', level: 'erreur', label: 'Managers référencés introuvables' },
  { key: 'managerLeft', category: 'Organisation', level: 'erreur', label: 'Collaborateurs rattachés à un manager parti' },
  { key: 'managerRoleMissing', category: 'Organisation', level: 'verification', label: 'Encadrent une équipe avec un profil Collaborateur' },
  { key: 'managerWithoutTeam', category: 'Organisation', level: 'verification', label: 'Profils Manager sans équipe' },
  { key: 'directorNotExecutive', category: 'Organisation', level: 'verification', label: 'Directeurs ou directrices non classés cadres' },
  { key: 'unusualReportingLine', category: 'Organisation', level: 'verification', label: 'Rattachement différent des autres titulaires du même poste' },
  { key: 'teamTooLarge', category: 'Organisation', level: 'verification', label: 'Managers de plus de 15 collaborateurs directs' },
  { key: 'singleReport', category: 'Organisation', level: 'verification', label: 'Managers avec un seul collaborateur direct' },
  { key: 'managerOtherService', category: 'Organisation', level: 'verification', label: 'Managers rattachés à un autre service que toute leur équipe (hors directeurs de la même direction)' },
  { key: 'missingSalary', category: 'Rémunération', level: 'erreur', label: 'Salaires manquants ou invalides' },
  { key: 'missingFees', category: 'Rémunération', level: 'erreur', label: 'Honoraires manquants ou invalides' },
  { key: 'feesForEmployee', category: 'Rémunération', level: 'erreur', label: 'Honoraires renseignés pour un salarié' },
  { key: 'belowMinimumWage', category: 'Rémunération', level: 'erreur', label: 'Salaires inférieurs au SMIC en équivalent temps plein (hors stages et alternances)' },
  { key: 'atypicalSalary', category: 'Rémunération', level: 'verification', label: 'Salaires ETP atypiques pour la classification (moins de la moitié ou plus du double de la médiane)' },
  { key: 'salaryFarFromGrid', category: 'Rémunération', level: 'verification', label: 'Salaires ETP éloignés de plus de 25 % de la médiane du niveau de grille' },
  { key: 'aboveManagerSalary', category: 'Rémunération', level: 'verification', label: 'Salaires ETP supérieurs à celui du manager' },
  { key: 'missingWorktime', category: 'Temps de travail et congés', level: 'erreur', label: 'Taux de travail manquants ou invalides' },
  { key: 'worktimeRegimeMismatch', category: 'Temps de travail et congés', level: 'erreur', label: 'RTT, heures ou forfait incohérents avec le régime de temps de travail' },
  { key: 'executiveOnForfait', category: 'Temps de travail et congés', level: 'erreur', label: 'Cadres dirigeants au forfait jours ou avec des RTT' },
  { key: 'leaveOutOfRange', category: 'Temps de travail et congés', level: 'verification', label: 'Soldes CP ou RTT négatifs ou anormalement élevés' },
  { key: 'traineeWithLeave', category: 'Temps de travail et congés', level: 'verification', label: 'Stagiaires avec un solde de congés payés' },
  { key: 'missingSex', category: 'Identité', level: 'erreur', label: 'Sexe non renseigné' },
  { key: 'titleGenderMismatch', category: 'Identité', level: 'verification', label: 'Intitulés de poste au féminin pour un homme ou au masculin pour une femme' },
  { key: 'duplicateEmail', category: 'Identité', level: 'erreur', label: 'Adresses e-mail en double' }
];
// Contrôles sur le référentiel des positions (affichés dans la catégorie « Positions »).
export const POSITION_CHECKS = [
  { key: 'positionNoCapacity', category: 'Positions', level: 'verification', label: 'Positions occupées sans capacité cible en ETP' }
];
/** @returns {Record<string,string[]>} identifiants de positions par contrôle */
export function positionQuality(positions = []) {
  return {
    positionNoCapacity: positions.filter(pos => pos.occupantIds.length && pos.capacityFte == null).map(pos => pos.id)
  };
}
// Premier mot de l'intitulé au féminin (« Responsable équipe commerciale » n'est pas concerné).
const FEMININE_TITLE=/^(chargée|assistante|directrice|consultante|technicienne|commerciale|acheteuse|vendeuse|coordinatrice|animatrice|formatrice|ingénieure|cheffe|gestionnaire administrative|comptable principale)\b/i;
// Champs date contrôlés : une valeur renseignée doit être une date civile aaaa-mm-jj.
const DATE_FIELDS=['date_naissance','date_embauche','date_fin_contrat','date_sortie','date_fin_alternance','date_fin_periode_essai_simulee'];
const num=value=>value==null||value===''?null:Number(String(value).replace(',','.'));
// Régime de temps de travail : RTT attendus, heures hebdomadaires (× taux) et forfait jours (218 × taux).
function worktimeMismatch(p){
  const regime=p.regime_temps_travail;if(!regime)return false;
  const rate=typeof p.taux_temps_travail==='number'?p.taux_temps_travail:null,hours=num(p.heures_hebdomadaires_contractuelles),days=num(p.forfait_jours_annuel);
  const rtt=String(p.eligible_rtt??'').toUpperCase(),expectedRtt={'35H':'NON','39H_RTT':'OUI','FORFAIT_JOURS':'OUI','DIRECTION':'NON'}[regime];
  // Forfait jours réduit (temps partiel, ex. 174 j) : les jours de repos peuvent être inclus, sans RTT.
  const reducedForfait=regime==='FORFAIT_JOURS'&&days!=null&&days<218;
  if(rtt&&expectedRtt&&rtt!==expectedRtt&&!(reducedForfait&&rtt==='NON'))return true;
  const weekly={'35H':35,'39H_RTT':39}[regime];
  if(weekly)return rate!=null&&(hours==null||Math.abs(hours-weekly*rate)>0.05)||days!=null;
  if(regime==='FORFAIT_JOURS')return hours!=null||(rate!=null&&days!==Math.round(218*rate));
  return hours!=null||days!=null;
}
const isDirector=p=>/\bdirect(eur|rice)\b/i.test(p.intitule_poste||'')||/dirigeant/i.test(p.classification||'');
// Premier mot de l'intitulé au masculin alors que le féminin existe (« Responsable », « Analyste »… sont épicènes).
const MASCULINE_TITLE=/^(chargé|assistant|directeur|consultant|technicien|commercial|acheteur|coordinateur|ingénieur|chef|contrôleur|développeur|administrateur|référent|agent|approvisionneur)(\s|$)/i;
const ageAt=(birth,at)=>isCivilDate(birth)&&isCivilDate(at)?completedYears(birth,at):null;
export function buildAdpAnalytics(people, services = {}, today = civilToday(), referencePeople=people) {
  const contracts=new Map(),departments=new Map(),ages=new Map(),ageSex=new Map(),tenureByDepartment=new Map(),tenureByClassification=new Map();
  const ids=new Set(referencePeople.map(p=>p.id));
  const quality=Object.fromEntries([...QUALITY_CHECKS.map(c=>[c.key,0]),['issuePeople',0],['errorPeople',0]]);
  const byId=new Map(referencePeople.map(p=>[p.id,p])),managers=new Set(referencePeople.map(p=>p.id_manager).filter(Boolean));
  const emails=new Map();for(const p of referencePeople)if(p.email){const e=String(p.email).trim().toLowerCase();emails.set(e,(emails.get(e)||0)+1);}
  const fteSalary=p=>typeof p.salaire_brut_mensuel==='number'&&p.salaire_brut_mensuel>0&&typeof p.taux_temps_travail==='number'&&p.taux_temps_travail>0&&p.taux_temps_travail<=1?p.salaire_brut_mensuel/p.taux_temps_travail:null;
  const medians=new Map();
  for(const p of referencePeople){if(isAnalyticsProvider(p)||['Stage','Alternance'].includes(p.type_contrat)||!p.classification||fteSalary(p)==null)continue;if(!medians.has(p.classification))medians.set(p.classification,[]);medians.get(p.classification).push(fteSalary(p));}
  for(const [key,list] of medians){list.sort((a,b)=>a-b);medians.set(key,list.length>=5?(list[Math.floor((list.length-1)/2)]+list[Math.floor(list.length/2)])/2:null);}
  const gridMedians=new Map();
  for(const p of referencePeople){if(isAnalyticsProvider(p)||['Stage','Alternance'].includes(p.type_contrat)||!p.niveau_grille_interne||fteSalary(p)==null||['Ancien collaborateur','SORTI'].includes(p.statut_collaborateur))continue;if(!gridMedians.has(p.niveau_grille_interne))gridMedians.set(p.niveau_grille_interne,[]);gridMedians.get(p.niveau_grille_interne).push(fteSalary(p));}
  for(const [key,list] of gridMedians){list.sort((a,b)=>a-b);gridMedians.set(key,list.length>=3?(list[Math.floor((list.length-1)/2)]+list[Math.floor(list.length/2)])/2:null);}
  const isFormer=p=>['Ancien collaborateur','SORTI'].includes(p.statut_collaborateur);
  // Hiérarchie active : équipes directes et titulaires d'un même poste (masculin / féminin rapprochés) par service.
  const activeRef=referencePeople.filter(p=>!isFormer(p)),teams=new Map(),peers=new Map();
  for(const p of activeRef){if(p.id_manager){if(!teams.has(p.id_manager))teams.set(p.id_manager,[]);teams.get(p.id_manager).push(p);}const key=positionTitleKey(p.intitule_poste)+'|'+(p.code_service||'');if(!peers.has(key))peers.set(key,[]);peers.get(key).push(p);}
  const unusualLine=person=>{
    if(!person.id_manager)return false;
    const others=(peers.get(positionTitleKey(person.intitule_poste)+'|'+(person.code_service||''))||[]).filter(p=>p.id!==person.id&&p.id_manager);
    if(others.length<2)return false;
    const counts=new Map();for(const p of others)counts.set(p.id_manager,(counts.get(p.id_manager)||0)+1);
    const [main,mainCount]=[...counts].sort((a,b)=>b[1]-a[1])[0];
    // Rattaché à un autre manager que la majorité des titulaires, ou à un niveau au-dessus de leurs managers.
    // Managers de même intitulé (ex. plusieurs « Responsable équipe commerciale ») : équipes parallèles, pas d'anomalie.
    const sameRole=positionTitleKey(byId.get(main)?.intitule_poste||'')!==''&&positionTitleKey(byId.get(main)?.intitule_poste||'')===positionTitleKey(byId.get(person.id_manager)?.intitule_poste||'');
    const majority=main!==person.id_manager&&mainCount>others.length/2&&!sameRole;
    const skipLevel=others.every(p=>p.id_manager!==person.id_manager&&byId.get(p.id_manager)?.id_manager===person.id_manager);
    return majority||skipLevel;
  };
  const serviceDetail=new Map(),classifications=new Map();let women=0,partTime=0;
  const qualityPeople=Object.fromEntries(QUALITY_CHECKS.map(c=>[c.key,[]]));
  let tenureDays=0,tenureCount=0,precarious=0,unknownAge=0,ageTotal=0,ageCount=0,fte=0,fteKnown=0,fteMissing=0,providers=0;
  const count=(map,key)=>map.set(key,(map.get(key)||0)+1);
  const ensureTenure=(map,key)=>{if(!map.has(key))map.set(key,{days:0,count:0});};
  const recordTenure=(map,key,days)=>{ensureTenure(map,key);const entry=map.get(key);entry.days+=days;entry.count++;};
  for(const person of people){
    const department=services[person.code_service]||person.code_service||'Non renseigné';
    const provider=isAnalyticsProvider(person),classification=person.classification||(provider?'Non applicable':'Non renseignée');
    count(contracts,person.type_contrat||'Non renseigné');count(departments,department);count(classifications,classification);
    const sex=analyticsSex(person);if(sex==='femme')women++;
    if(!serviceDetail.has(department))serviceDetail.set(department,{label:department,total:0,femme:0,homme:0,inconnu:0,fte:0});
    const detail=serviceDetail.get(department);detail.total++;detail[sex]++;
    ensureTenure(tenureByDepartment,department);ensureTenure(tenureByClassification,classification);
    if(['CDD','Stage','Alternance'].includes(person.type_contrat))precarious++;
    const age=completedYears(person.date_naissance,today),validAge=age!=null&&age<=120;
    if(!validAge)unknownAge++;else{count(ages,Math.floor(age/5)*5);const band=Math.floor(age/5)*5;if(!ageSex.has(band))ageSex.set(band,{femme:0,homme:0,inconnu:0});ageSex.get(band)[analyticsSex(person)]++;ageTotal+=age;ageCount++;}
    const validHire=isCivilDate(person.date_embauche)&&person.date_embauche<=today;
    if(validHire){const days=daysBetween(person.date_embauche,today);tenureDays+=days;tenureCount++;recordTenure(tenureByDepartment,department,days);recordTenure(tenureByClassification,classification,days);}
    const rate=person.taux_temps_travail,validRate=typeof rate==='number'&&Number.isFinite(rate)&&rate>=0&&rate<=1;
    if(provider)providers++;else if(validRate){fte+=rate;fteKnown++;detail.fte+=rate;if(rate<1)partTime++;}else fteMissing++;
    const training=['Stage','Alternance'].includes(person.type_contrat);
    const checks={missingSalary:!provider&&!validPay(person.salaire_brut_mensuel),missingFees:provider&&!validPay(person.honoraires_mensuels),missingBirth:!validAge,missingHire:!validHire,missingClassification:!provider&&!person.classification,
      missingWorktime:!provider&&!validRate,missingService:!person.code_service,
      unknownManager:Boolean(person.id_manager&&!ids.has(person.id_manager)),
      missingEndDate:!provider&&['CDD','Stage','Alternance'].includes(person.type_contrat)&&!isCivilDate(person.date_fin_contrat),
      missingSex:sex==='inconnu',
      belowMinimumWage:!provider&&!training&&validPay(person.salaire_brut_mensuel)&&validRate&&rate>0&&person.salaire_brut_mensuel/rate<SMIC_MENSUEL_BRUT,
      cdiWithEndDate:person.type_contrat==='CDI'&&!isFormer(person)&&isCivilDate(person.date_fin_contrat)&&!isCivilDate(person.date_sortie),
      cddTooLong:person.type_contrat==='CDD'&&isCivilDate(person.date_embauche)&&isCivilDate(person.date_fin_contrat)&&daysBetween(person.date_embauche,person.date_fin_contrat)>548,
      stageTooLong:person.type_contrat==='Stage'&&isCivilDate(person.date_embauche)&&isCivilDate(person.date_fin_contrat)&&daysBetween(person.date_embauche,person.date_fin_contrat)>183,
      apprenticeTooOld:person.type_contrat==='Alternance'&&(ageAt(person.date_naissance,person.date_embauche)??0)>=30,
      hiredTooYoung:(ageAt(person.date_naissance,person.date_embauche)??99)<16,
      formerWithoutExit:isFormer(person)&&!isCivilDate(person.date_sortie)&&!isCivilDate(person.date_fin_contrat),
      activeWithPastExit:!isFormer(person)&&isCivilDate(person.date_sortie)&&person.date_sortie<today,
      managerLeft:!isFormer(person)&&Boolean(byId.get(person.id_manager)&&isFormer(byId.get(person.id_manager))),
      managerRoleMissing:!isFormer(person)&&managers.has(person.id)&&person.role==='COLLABORATEUR'&&referencePeople.some(p=>p.id_manager===person.id&&!isFormer(p)),
      managerWithoutTeam:!isFormer(person)&&person.role==='MANAGER'&&!referencePeople.some(p=>p.id_manager===person.id&&!isFormer(p)),
      unusualReportingLine:!isFormer(person)&&unusualLine(person),
      teamTooLarge:!isFormer(person)&&(teams.get(person.id)||[]).length>15,
      singleReport:!isFormer(person)&&(teams.get(person.id)||[]).length===1,
      managerOtherService:!isFormer(person)&&Boolean(person.code_service)&&(teams.get(person.id)||[]).length>0&&(teams.get(person.id)||[]).every(p=>p.code_service&&p.code_service!==person.code_service)&&new Set((teams.get(person.id)||[]).map(p=>p.code_service)).size===1
        // Un directeur encadre normalement les responsables des services de sa direction.
        &&!(isDirector(person)&&Boolean(person.code_direction)&&(teams.get(person.id)||[]).every(p=>p.code_direction===person.code_direction)),
      invalidDates:DATE_FIELDS.some(field=>person[field]&&!isCivilDate(person[field])),
      worktimeRegimeMismatch:!provider&&worktimeMismatch(person),
      executiveOnForfait:/dirigeant/i.test(person.classification||'')&&(person.regime_temps_travail==='FORFAIT_JOURS'||num(person.forfait_jours_annuel)!=null||String(person.eligible_rtt??'').toUpperCase()==='OUI'),
      salaryFarFromGrid:!provider&&!training&&!isFormer(person)&&fteSalary(person)!=null&&gridMedians.get(person.niveau_grille_interne)!=null&&Math.abs(fteSalary(person)/gridMedians.get(person.niveau_grille_interne)-1)>0.25,
      directorNotExecutive:/\bdirect(eur|rice)\b/i.test(person.intitule_poste||'')&&!provider&&Boolean(person.classification)&&!/cadre/i.test(person.classification),
      feesForEmployee:!provider&&validPay(person.honoraires_mensuels)&&person.honoraires_mensuels>0,
      atypicalSalary:!provider&&!training&&fteSalary(person)!=null&&medians.get(person.classification)!=null&&(fteSalary(person)<medians.get(person.classification)/2||fteSalary(person)>medians.get(person.classification)*2),
      aboveManagerSalary:!provider&&!training&&fteSalary(person)!=null&&fteSalary(byId.get(person.id_manager)||{})!=null&&fteSalary(person)>fteSalary(byId.get(person.id_manager)),
      leaveOutOfRange:(typeof person.solde_cp==='number'&&(person.solde_cp<0||person.solde_cp>60))||(typeof person.solde_rtt==='number'&&(person.solde_rtt<0||person.solde_rtt>25)),
      traineeWithLeave:person.type_contrat==='Stage'&&typeof person.solde_cp==='number'&&person.solde_cp>0,
      titleGenderMismatch:(sex==='homme'&&FEMININE_TITLE.test(person.intitule_poste||''))||(sex==='femme'&&MASCULINE_TITLE.test(person.intitule_poste||'')),
      duplicateEmail:Boolean(person.email&&emails.get(String(person.email).trim().toLowerCase())>1),
      invalidContractDates:Boolean((person.date_fin_contrat&&!isCivilDate(person.date_fin_contrat))||(person.date_sortie&&!isCivilDate(person.date_sortie))||(isCivilDate(person.date_embauche)&&isCivilDate(person.date_fin_contrat)&&person.date_fin_contrat<person.date_embauche))};
    let issue=false,error=false;for(const check of QUALITY_CHECKS)if(checks[check.key]){quality[check.key]++;qualityPeople[check.key].push(person.id);issue=true;if(check.level==='erreur')error=true;}if(issue)quality.issuePeople++;if(error)quality.errorPeople++;
  }
  // Les sortis ne font pas partie de l'effectif analysé : leurs accès restants sont cherchés dans tout le référentiel.
  const analysed=new Set(people.map(p=>p.id));
  for(const person of referencePeople)if(isFormer(person)&&['MANAGER','RH_ADMIN'].includes(person.role)){quality.formerWithAccess++;qualityPeople.formerWithAccess.push(person.id);if(!analysed.has(person.id)){quality.issuePeople++;quality.errorPeople++;}}
  // Fiche encore « Courant » alors que la date de fin de contrat est dépassée, sans date de sortie :
  // le compte est déjà inactif ; il reste à saisir la sortie ou à prolonger le contrat.
  for(const person of referencePeople)if(person.statut_collaborateur!=='Ancien collaborateur'&&isCivilDate(person.date_fin_contrat)&&person.date_fin_contrat<today&&!isCivilDate(person.date_sortie)){quality.contractEndedStillPresent++;qualityPeople.contractEndedStillPresent.push(person.id);if(!analysed.has(person.id))quality.issuePeople++;}
  const byCount=map=>[...map.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'fr'));
  const meanYears=(days,count)=>count?days/count/365.25:null;
  const byTenure=map=>[...map.entries()].sort((a,b)=>a[0].localeCompare(b[0],'fr')).map(([key,entry])=>[key,meanYears(entry.days,entry.count),entry.count]);
  const bandStarts=[...ages.keys()],first=bandStarts.length?Math.min(...bandStarts):15,last=bandStarts.length?Math.max(...bandStarts):65;
  const ageBands=[];for(let start=first;start<=last;start+=5)ageBands.push([`${start}–${start+4} ans`,ages.get(start)||0]);
  return {today,total:people.length,precarious,precariousRate:people.length?100*precarious/people.length:null,
    meanTenure:meanYears(tenureDays,tenureCount),tenureCount,meanAge:ageCount?ageTotal/ageCount:null,ageCount,
    contracts:byCount(contracts),departments:byCount(departments),ageBands,unknownAge,
    ageSexBands:ageBands.map(([label],i)=>{const counts=ageSex.get(first+i*5)||{femme:0,homme:0,inconnu:0};return [label,counts.femme,counts.homme,counts.inconnu];}),
    unknownSexAge:[...ageSex.values()].reduce((n,c)=>n+c.inconnu,0),
    tenureByDepartment:byTenure(tenureByDepartment),tenureByClassification:byTenure(tenureByClassification),
    fte:fteKnown?fte:null,fteKnown,fteMissing,providers,quality,qualityPeople,
    women,partTime,classifications:byCount(classifications),
    // Nomenclature : « Employé » et « ETAM » se recouvrent (ETAM = employés, techniciens et agents de maîtrise).
    classificationWarnings:classifications.has('Employé')&&classifications.has('ETAM')?['Les classifications « Employé » et « ETAM » coexistent alors que la catégorie ETAM inclut déjà les employés : harmoniser la nomenclature (par exemple Employé, Technicien / agent de maîtrise, Cadre).']:[],serviceDetail:[...serviceDetail.values()].sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,'fr'))};
}


const validPay=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
export function buildRemuneration(people,services={}){
  const employees=people.filter(p=>!isAnalyticsProvider(p)),providers=people.filter(isAnalyticsProvider);
  const known=employees.filter(p=>validPay(p.salaire_brut_mensuel));
  const stats=list=>{
    const values=list.map(p=>p.salaire_brut_mensuel).sort((a,b)=>a-b),count=values.length;
    const total=count?values.reduce((sum,value)=>sum+value,0):null;
    const median=list=>list.length?(list[Math.floor((list.length-1)/2)]+list[Math.floor(list.length/2)])/2:null;
    const fte=list.filter(p=>typeof p.taux_temps_travail==='number'&&p.taux_temps_travail>0&&p.taux_temps_travail<=1).map(p=>p.salaire_brut_mensuel/p.taux_temps_travail).sort((a,b)=>a-b);
    return {count,total,mean:count?total/count:null,median:median(values),
      fteCount:fte.length,fteMean:fte.length?fte.reduce((sum,value)=>sum+value,0)/fte.length:null,fteMedian:median(fte)};
  };
  const groups=key=>{
    const groups=new Map();
    for(const p of known){const label=key(p);if(!groups.has(label))groups.set(label,[]);groups.get(label).push(p);}
    return [...groups].map(([label,list])=>({label,...stats(list)})).sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,'fr'));
  };
  const summary=stats(known),fees=providers.filter(p=>validPay(p.honoraires_mensuels));
  const bands=[['0–1 999 €',0,2000],['2 000–2 999 €',2000,3000],['3 000–3 999 €',3000,4000],['4 000–4 999 €',4000,5000],['5 000 € et plus',5000,Infinity]];
  return {...summary,annual:summary.total==null?null:summary.total*12,employees:employees.length,
    missingIds:employees.filter(p=>!validPay(p.salaire_brut_mensuel)).map(p=>p.id),
    bands:bands.map(([label,min,max])=>[label,known.filter(p=>p.salaire_brut_mensuel>=min&&p.salaire_brut_mensuel<max).length]),
    fteBands:(()=>{const fte=known.filter(p=>typeof p.taux_temps_travail==='number'&&p.taux_temps_travail>0&&p.taux_temps_travail<=1).map(p=>p.salaire_brut_mensuel/p.taux_temps_travail);return bands.map(([label,min,max])=>[label,fte.filter(v=>v>=min&&v<max).length]);})(),
    byService:groups(p=>services[p.code_service]||p.code_service||'Non renseigné'),byDirection:groups(p=>p.libelle_direction||p.code_direction||'Non renseignée'),
    byClassification:groups(p=>p.classification||'Non renseignée'),
    bySexClassification:groups(p=>p.classification||'Non renseignée').map(group=>{
      const list=known.filter(p=>(p.classification||'Non renseignée')===group.label);
      const women=stats(list.filter(p=>analyticsSex(p)==='femme')),men=stats(list.filter(p=>analyticsSex(p)==='homme'));
      return {label:group.label,women:women.fteCount,men:men.fteCount,womenMean:women.fteMean,menMean:men.fteMean,gap:women.fteMean!=null&&men.fteMean?(men.fteMean-women.fteMean)/men.fteMean*100:null};
    }),
    fees:{count:fees.length,missing:providers.length-fees.length,total:fees.length?fees.reduce((sum,p)=>sum+p.honoraires_mensuels,0):null}};
}

