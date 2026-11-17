import {ALERT_CONFIG} from './alert-config.js';
import {addCalendarMonths} from './alert-dates.js';
import {makeAlert,sortedUnique} from './alert-common.js';
export function normalizedCategory(value){
  const text=String(value||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(/^employe(?:\s|$)/.test(text))return 'Employé';
  if(/^(?:tam|agent de maitrise)(?:\s|$)/.test(text))return 'TAM';
  if(/^cadre(?:\s|$)/.test(text))return 'Cadre';
  return null;
}
export function probationDuration(value){return ALERT_CONFIG.probationMonths[normalizedCategory(value)]||null;}
export function computeAlerts(salaries,today){
  return sortedUnique(salaries.filter(p=>p.type_contrat==='CDI').map(p=>{
    const categorie=normalizedCategory(p.classification),dureeMois=probationDuration(p.classification);
    return dureeMois?makeAlert(p,'periodeEssai',addCalendarMonths(p.date_embauche,dureeMois),today,
      {categorie,dateEmbauche:p.date_embauche,dureeMois}):null;
  }));
}
