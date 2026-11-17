import { daysBetween, addCalendarMonths, isCivilDate, probationDuration } from './adp-rules.js';

const MILESTONES = [60, 30, 15];
const SENIORITY_PALIERS = [1, 5, 10, 15, 20];

export function computeUrgence(joursRestants) {
  if (!Number.isFinite(joursRestants) || joursRestants < 0 || joursRestants > 60) return null;
  if (joursRestants < 15) return 'rouge';
  if (joursRestants < 30) return 'orange';
  return 'vert';
}

function buildAlert({ type, emp, dateEcheance, joursRestants, details }) {
  const urgence = computeUrgence(joursRestants);
  if (!urgence) return null;
  return {
    type,
    salarieId: emp.id,
    nom: emp.nom || '',
    prenom: emp.prenom || '',
    poste: emp.intitule_poste || '',
    equipe: emp.libelle_service || emp.code_service || '',
    dateEcheance,
    joursRestants,
    urgence,
    details,
  };
}

function jalonFranchi(joursRestants) {
  for (const t of MILESTONES) {
    if (joursRestants <= t) return `J-${t}`;
  }
  return null;
}

export const finContratAlertService = {
  computeAlerts(salaries, today) {
    const alerts = [];
    for (const emp of salaries) {
      if (!['CDD', 'Stage'].includes(emp.type_contrat)) continue;
      if (!isCivilDate(emp.date_fin_contrat)) continue;
      const jours = Math.round(daysBetween(today, emp.date_fin_contrat));
      if (jours < 0 || jours > 60) continue;
      const alert = buildAlert({
        type: `Fin de ${emp.type_contrat}`,
        emp,
        dateEcheance: emp.date_fin_contrat,
        joursRestants: jours,
        details: { typeContrat: emp.type_contrat, jalonFranchi: jalonFranchi(jours) },
      });
      if (alert) alerts.push(alert);
    }
    return alerts.sort((a, b) => a.joursRestants - b.joursRestants);
  },
};

export const periodeEssaiAlertService = {
  computeAlerts(salaries, today) {
    const alerts = [];
    for (const emp of salaries) {
      if (emp.type_contrat !== 'CDI') continue;
      const dureeMois = probationDuration(emp.classification);
      if (!dureeMois) continue;
      if (!isCivilDate(emp.date_embauche)) continue;
      const dateFin = addCalendarMonths(emp.date_embauche, dureeMois);
      if (!dateFin) continue;
      const jours = Math.round(daysBetween(today, dateFin));
      if (jours < 0 || jours > 60) continue;
      const alert = buildAlert({
        type: "Fin de période d'essai",
        emp,
        dateEcheance: dateFin,
        joursRestants: jours,
        details: { categorie: emp.classification, dateEmbauche: emp.date_embauche, dureeMois },
      });
      if (alert) alerts.push(alert);
    }
    return alerts.sort((a, b) => a.joursRestants - b.joursRestants);
  },
};

export const ancienneteAlertService = {
  computeAlerts(salaries, today) {
    const alerts = [];
    for (const emp of salaries) {
      if (!isCivilDate(emp.date_embauche)) continue;
      for (const palier of SENIORITY_PALIERS) {
        const date = addCalendarMonths(emp.date_embauche, 12 * palier);
        if (!date) continue;
        const jours = Math.round(daysBetween(today, date));
        if (jours < 0 || jours > 60) continue;
        const alert = buildAlert({
          type: `Ancienneté ${palier} ans`,
          emp,
          dateEcheance: date,
          joursRestants: jours,
          details: { dateEmbauche: emp.date_embauche, palierAnnees: palier },
        });
        if (alert) alerts.push(alert);
      }
    }
    return alerts.sort((a, b) => a.joursRestants - b.joursRestants);
  },
};

const SERVICES = {
  finContrat: finContratAlertService,
  periodeEssai: periodeEssaiAlertService,
  anciennete: ancienneteAlertService,
};

export function buildAllAlerts(people, today, { type = 'all', urgence = 'all' } = {}) {
  const keys = type && type !== 'all' && SERVICES[type] ? [type] : Object.keys(SERVICES);
  const result = { finContrat: [], periodeEssai: [], anciennete: [] };
  for (const key of keys) {
    let alerts = SERVICES[key].computeAlerts(people, today);
    if (urgence && urgence !== 'all') alerts = alerts.filter(a => a.urgence === urgence);
    result[key] = alerts;
  }
  const all = [...result.finContrat, ...result.periodeEssai, ...result.anciennete];
  return {
    ...result,
    compteurs: {
      rouge: all.filter(a => a.urgence === 'rouge').length,
      orange: all.filter(a => a.urgence === 'orange').length,
      vert: all.filter(a => a.urgence === 'vert').length,
      total: all.length,
      parType: {
        finContrat: result.finContrat.length,
        periodeEssai: result.periodeEssai.length,
        anciennete: result.anciennete.length,
      },
    },
  };
}
