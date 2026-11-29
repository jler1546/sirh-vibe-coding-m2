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
// etat : '' (toutes), 'a-traiter' (sans décision ou en attente de la RH), 'en-retard' (à traiter et date limite
// de décision dépassée), 'traitees' (décision validée). Une alerte sans champ etat est « à traiter ».
// L'ancienneté n'a pas de suivi : affichée sans filtre ou avec « à traiter », jamais comptée dans le suivi.
const isDone=a=>a.etat==='done';
const followed=a=>a.type!=='anciennete';
export function alertResponse(alerts,{type='',urgence='',etat=''}={}){
  const byEtat=a=>!etat||(!followed(a)?etat==='a-traiter':etat==='traitees'?isDone(a):etat==='en-retard'?!isDone(a)&&a.retard===true:!isDone(a));
  const selected=alerts.filter(a=>(!type||a.type===type)&&(!urgence||a.urgence===urgence)&&byEtat(a));
  const types=['finContrat','periodeEssai','anciennete'];
  return {...Object.fromEntries(types.map(t=>[t,selected.filter(a=>a.type===t)])),
    compteurs:{...Object.fromEntries(['rouge','orange','vert'].map(u=>[u,selected.filter(a=>a.urgence===u).length])),
      total:selected.length,parType:Object.fromEntries(types.map(t=>[t,selected.filter(a=>a.type===t).length])),
      parEtat:{aTraiter:alerts.filter(a=>followed(a)&&(!type||a.type===type)&&(!urgence||a.urgence===urgence)&&!isDone(a)).length,
        enRetard:alerts.filter(a=>followed(a)&&(!type||a.type===type)&&(!urgence||a.urgence===urgence)&&!isDone(a)&&a.retard===true).length,
        traitees:alerts.filter(a=>followed(a)&&(!type||a.type===type)&&(!urgence||a.urgence===urgence)&&isDone(a)).length}}};
}
