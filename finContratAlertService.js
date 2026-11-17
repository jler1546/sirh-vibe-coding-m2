import {ALERT_CONFIG} from './alert-config.js';
import {daysBetween} from './alert-dates.js';
import {makeAlert,sortedUnique} from './alert-common.js';
export function computeAlerts(salaries,today){
  return sortedUnique(salaries.filter(p=>['CDD','Stage'].includes(p.type_contrat)).map(p=>
    makeAlert(p,'finContrat',p.date_fin_contrat,today,{typeContrat:p.type_contrat,
      jalonFranchi:`J-${ALERT_CONFIG.milestones.find(t=>daysBetween(today,p.date_fin_contrat)<=t)}`})));
}
