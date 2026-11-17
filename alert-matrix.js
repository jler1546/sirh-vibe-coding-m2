import { alertUrgency } from './adp-rules.js';

export const ALERT_URGENCIES = [
  { id: 'red', label: 'Urgentes', short: 'Urgent', range: 'Moins de 15 j' },
  { id: 'orange', label: 'À anticiper', short: 'À anticiper', range: '15 à 29 j' },
  { id: 'green', label: 'À prévoir', short: 'À prévoir', range: '30 à 59 j' },
  { id: 'neutral', label: 'À examiner', short: 'Neutre', range: 'J-60 / données' }
];
// Retirer la colonne de présentation ne supprime pas les échéances J-60 ni les données à vérifier.
export const MATRIX_URGENCIES = ALERT_URGENCIES.filter(band => band.id !== 'neutral');

const GROUPS = [
  { id: 'contract', label: 'Fins de contrat', icon: 'document' },
  { id: 'probation', label: 'Périodes d’essai', icon: 'clock' },
  { id: 'seniority', label: 'Ancienneté', icon: 'users' },
  { id: 'quality', label: 'Données à vérifier', icon: 'warning' },
  { id: 'other', label: 'Autres échéances', icon: 'bell' }
];

export function alertGroup(alert) {
  const type = String(alert?.type || '');
  if (/^Fin de période d['’]essai/i.test(type)) return 'probation';
  if (/^Fin (?:de |d['’])(?:CDD|stage|alternance)/i.test(type)) return 'contract';
  if (/^Ancienneté/i.test(type)) return 'seniority';
  if (/^Classification/i.test(type)) return 'quality';
  return 'other';
}

export function buildAlertMatrix(alerts) {
  const counts = () => Object.fromEntries(ALERT_URGENCIES.map(band => [band.id, 0]));
  const urgencyCounts = counts();
  const groups = GROUPS.map(group => ({ ...group, total: 0, counts: counts() }));
  for (const alert of alerts) {
    const band = alertUrgency(alert.days), group = groups.find(item => item.id === alertGroup(alert));
    urgencyCounts[band]++;
    group.total++;
    group.counts[band]++;
  }
  return { total: alerts.length, urgencyCounts, groups: groups.filter(group => group.id !== 'other' || group.total > 0) };
}

export function filterAlertMatrix(alerts, { group = 'all', urgency = 'all' } = {}) {
  return alerts.filter(alert => (group === 'all' || alertGroup(alert) === group)
    && (urgency === 'all' || alertUrgency(alert.days) === urgency));
}
