const DAY_MS = 86400000;
const parisDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
const displayDate = new Intl.DateTimeFormat(globalThis.SynapseI18n?.locale||'fr-FR', { timeZone: 'UTC' });

export const MEDICAL_DOCUMENT = 'Justificatifs médicaux';
export const CATEGORIES_EMBAUCHE = ['Identité et droit au travail', 'Diplômes et qualifications', "Autres pièces d'embauche"];
export const CATEGORIES_INTERNES = ['Contrats et avenants', 'Bulletins de paie', 'Attestations et courriers', MEDICAL_DOCUMENT, 'Autres documents internes'];

export function managerDocumentCategory(category) {
  return category !== MEDICAL_DOCUMENT && category !== 'Bulletins de paie';
}

export function civilToday(now = new Date()) {
  return parisDay.format(now);
}

export function isCivilDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function formatCivilDate(value) {
  return isCivilDate(value) ? displayDate.format(new Date(value)) : '—';
}

export function daysBetween(from, to) {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS;
}

export function addCalendarMonths(value, months) {
  if (!isCivilDate(value)) return null;
  const date = new Date(value);
  const originalDay = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + months, 1);
  const last = new Date(date);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(originalDay, last.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

export function completedYears(from, today = civilToday()) {
  if (!isCivilDate(from) || from > today) return null;
  const years = Number(today.slice(0, 4)) - Number(from.slice(0, 4));
  return years - Number(addCalendarMonths(from, years * 12) > today);
}

const probationMonths = { Employé: 2, TAM: 3, Cadre: 4 };

export function computeAlerts(people, today = civilToday()) {
  const alerts = [];
  for (const emp of people) {
    if (['CDD', 'Stage', 'Alternance'].includes(emp.type_contrat) && isCivilDate(emp.date_fin_contrat)) {
      const days = daysBetween(today, emp.date_fin_contrat);
      if (days >= -1 && days <= 60) alerts.push({ emp, type: 'Fin de ' + emp.type_contrat, days, date: emp.date_fin_contrat });
    }
    if (emp.type_contrat === 'CDI') {
      const family = (emp.classification || '').trim().split(/\s+/, 1)[0];
      const months = Object.hasOwn(probationMonths, family) ? probationMonths[family] : 0;
      const date = months && addCalendarMonths(emp.date_embauche, months);
      const days = date ? daysBetween(today, date) : NaN;
      if (days >= -1 && days <= 60) alerts.push({ emp, type: "Fin de période d'essai", days, date });
    }
    for (const years of [1, 5, 10, 15, 20]) {
      const date = addCalendarMonths(emp.date_embauche, 12 * years);
      if (!date) continue;
      const days = daysBetween(today, date);
      if (days >= -15 && days <= 60) alerts.push({ emp, type: `Ancienneté ${years} ans`, days, date });
    }
  }
  return alerts.sort((a, b) => a.days - b.days);
}

export function alertUrgency(days) {
  return days < 15 ? 'red' : days < 30 ? 'orange' : 'green';
}

export function alertSummary(alerts) {
  const critical = alerts.filter(alert => alertUrgency(alert.days) === 'red').length;
  return {
    level: critical ? 'red' : alerts.length ? 'orange' : '',
    text: critical ? `${critical} alerte(s) critique(s) à moins de 15 jours` : `${alerts.length} alerte(s) à surveiller`,
  };
}

export function filterVisits(rows, filter, search = '') {
  const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr');
  const query = normalize(search.trim());
  return rows.filter(row => (filter === 'all' || row.status === filter)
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
  const dimensions=[['service','code_service'],['contrat','type_contrat'],['classification','classification'],['etablissement','code_etablissement']].map(([key,field])=>[analyticsValues(filters[key]),field]);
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
export function describeAnalyticsFilters(filters={},services={}){
  const population=analyticsValues(filters.population);
  const labels={courants:'Personnes présentes',anciens:'Collaborateurs sortis',tous:'Toutes les fiches'};
  const group=(key,prefix,fallback,map=value=>value)=>{const values=analyticsValues(filters[key]);return values.length?prefix+values.map(map).join(', '):fallback;};
  return [(population.length?population:['courants']).map(value=>labels[value]||labels.courants).join(', '),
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
    description:describeAnalyticsFilters(normalized,services),period,
    unclassifiedHire:eventScope.filter(p=>!isCivilDate(p.date_embauche)).length,
    futureHire:eventScope.filter(p=>isCivilDate(p.date_embauche)&&p.date_embauche>today).length};
}
export function analyticsSex(person){
  const value=String(person.sexe||'').trim().toLowerCase();
  return ['femme','f','féminin','feminin'].includes(value)?'femme':['homme','h','m','masculin'].includes(value)?'homme':'inconnu';
}

// SMIC mensuel brut de référence pour le contrôle qualité (temps plein, 35 h). À actualiser à chaque revalorisation.
export const SMIC_MENSUEL_BRUT = 1801.80;
export function buildAdpAnalytics(people, services = {}, today = civilToday(), referencePeople=people) {
  const contracts=new Map(),departments=new Map(),ages=new Map(),ageSex=new Map(),tenureByDepartment=new Map(),tenureByClassification=new Map();
  const ids=new Set(referencePeople.map(p=>p.id));
  const quality={missingBirth:0,missingHire:0,missingClassification:0,missingWorktime:0,missingService:0,unknownManager:0,invalidContractDates:0,missingSalary:0,missingFees:0,missingEndDate:0,missingSex:0,belowMinimumWage:0,issuePeople:0};
  const serviceDetail=new Map(),classifications=new Map();let women=0,partTime=0;
  const qualityPeople=Object.fromEntries(Object.keys(quality).filter(k=>k!=='issuePeople').map(k=>[k,[]]));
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
      invalidContractDates:Boolean((person.date_fin_contrat&&!isCivilDate(person.date_fin_contrat))||(person.date_sortie&&!isCivilDate(person.date_sortie))||(isCivilDate(person.date_embauche)&&isCivilDate(person.date_fin_contrat)&&person.date_fin_contrat<person.date_embauche))};
    let issue=false;for(const [key,invalid] of Object.entries(checks))if(invalid){quality[key]++;qualityPeople[key].push(person.id);issue=true;}if(issue)quality.issuePeople++;
  }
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
    women,partTime,classifications:byCount(classifications),serviceDetail:[...serviceDetail.values()].sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,'fr'))};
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
    byService:groups(p=>services[p.code_service]||p.code_service||'Non renseigné'),
    byClassification:groups(p=>p.classification||'Non renseignée'),
    bySexClassification:groups(p=>p.classification||'Non renseignée').map(group=>{
      const list=known.filter(p=>(p.classification||'Non renseignée')===group.label);
      const women=stats(list.filter(p=>analyticsSex(p)==='femme')),men=stats(list.filter(p=>analyticsSex(p)==='homme'));
      return {label:group.label,women:women.fteCount,men:men.fteCount,womenMean:women.fteMean,menMean:men.fteMean,gap:women.fteMean!=null&&men.fteMean?(men.fteMean-women.fteMean)/men.fteMean*100:null};
    }),
    fees:{count:fees.length,missing:providers.length-fees.length,total:fees.length?fees.reduce((sum,p)=>sum+p.honoraires_mensuels,0):null}};
}
