import {ALERT_CONFIG} from './alert-config.js';
import {daysBetween,isCivilDate} from './alert-dates.js';
export function computeUrgence(days) {
  const t=ALERT_CONFIG.thresholds;
  if(!Number.isInteger(days)||days<0||days>t.maxInclusive)return null;
  return days<t.redExclusive?'rouge':days<t.orangeExclusive?'orange':'vert';
}
export function makeAlert(person,type,date,today,details) {
  if(!isCivilDate(today))throw new TypeError('Date du jour invalide');
  if(!isCivilDate(date))return null;
  const joursRestants=daysBetween(today,date),urgence=computeUrgence(joursRestants);
  if(!urgence)return null;
  return {type,salarieId:person.id,nom:person.nom||'Non renseigné',prenom:person.prenom||'Non renseigné',
    poste:person.intitule_poste||'Non renseigné',equipe:person.libelle_equipe||person.code_equipe||person.libelle_service||person.code_service||'Non renseigné',
    dateEcheance:date,joursRestants,urgence,details};
}
export function sortedUnique(alerts){
  return [...new Map(alerts.filter(Boolean).map(a=>[`${a.salarieId}:${a.type}:${a.dateEcheance}`,a])).values()]
    .sort((a,b)=>a.joursRestants-b.joursRestants||String(a.salarieId).localeCompare(String(b.salarieId)));
}
