import {ALERT_CONFIG} from './alert-config.js';
import {addCalendarMonths,isCivilDate} from './alert-dates.js';
import {makeAlert,sortedUnique} from './alert-common.js';
export function computeAlerts(salaries,today){
  return sortedUnique(salaries.map(p=>{
    if(!isCivilDate(p.date_embauche)||p.date_embauche>today)return null;
    let palierAnnees=Number(today.slice(0,4))-Number(p.date_embauche.slice(0,4));
    let date=addCalendarMonths(p.date_embauche,palierAnnees*12);
    if(date<today||palierAnnees===0){palierAnnees++;date=addCalendarMonths(p.date_embauche,palierAnnees*12);}
    return ALERT_CONFIG.seniorityYears.includes(palierAnnees)?
      makeAlert(p,'anciennete',date,today,{dateEmbauche:p.date_embauche,palierAnnees}):null;
  }));
}
