import * as finContratAlertService from './finContratAlertService.js';
import * as periodeEssaiAlertService from './periodeEssaiAlertService.js';
import * as ancienneteAlertService from './ancienneteAlertService.js';
import {sortedUnique} from './alert-common.js';
export {computeUrgence} from './alert-common.js';
export {probationDuration} from './periodeEssaiAlertService.js';
export function computeAllAlerts(salaries,today){return sortedUnique([
  ...finContratAlertService.computeAlerts(salaries,today),
  ...periodeEssaiAlertService.computeAlerts(salaries,today),
  ...ancienneteAlertService.computeAlerts(salaries,today)
]);}
export function alertResponse(alerts,{type='',urgence=''}={}){
  const selected=alerts.filter(a=>(!type||a.type===type)&&(!urgence||a.urgence===urgence));
  const types=['finContrat','periodeEssai','anciennete'];
  return {...Object.fromEntries(types.map(t=>[t,selected.filter(a=>a.type===t)])),
    compteurs:{...Object.fromEntries(['rouge','orange','vert'].map(u=>[u,selected.filter(a=>a.urgence===u).length])),
      total:selected.length,parType:Object.fromEntries(types.map(t=>[t,selected.filter(a=>a.type===t).length]))}};
}
