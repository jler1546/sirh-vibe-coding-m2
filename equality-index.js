// Index de l'égalité professionnelle femmes-hommes (méthode Egapro).
// Module pur, utilisé par le navigateur et par les tests.
import { addCalendarMonths, analyticsSex, completedYears, isAnalyticsProvider, isCivilDate } from './adp-rules.js';

export const CSP = { O: 'Ouvriers', E: 'Employés', T: 'Techniciens et agents de maîtrise', C: 'Ingénieurs et cadres' };
export const AGE_BANDS = ['Moins de 30 ans', '30 à 39 ans', '40 à 49 ans', '50 ans et plus'];

export function cspOf(classification) {
  const value = String(classification || '').trim().toLowerCase();
  if (!value) return null;
  if (value.startsWith('cadre') || value.includes('ingénieur')) return 'C';
  if (value === 'tam' || value === 'etam' || value.includes('technicien') || value.includes('maîtrise')) return 'T';
  if (value.startsWith('employ')) return 'E';
  if (value.startsWith('ouvrier')) return 'O';
  return null;
}
// Par défaut : les 12 mois qui précèdent la date de fin (début inclus).
const defaultStart = date => new Date(Date.parse(addCalendarMonths(date, -12) + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
const ageBand = age => age < 30 ? 0 : age < 40 ? 1 : age < 50 ? 2 : 3;
const round1 = value => Math.round(value * 10) / 10;
const rate = (part, total) => total ? part / total : 0;

// Barème officiel de l'indicateur 1 (écart en %, arrondi à une décimale).
export function payGapPoints(gap) {
  if (gap <= 0) return 40;
  const grid = [[1, 39], [2, 38], [3, 37], [4, 36], [5, 35], [6, 34], [7, 33], [8, 31], [9, 29], [10, 27], [11, 25], [12, 23], [13, 21], [14, 19], [15, 17], [16, 14], [17, 11], [18, 8], [19, 5], [20, 2]];
  return grid.find(([limit]) => gap <= limit)?.[1] ?? 0;
}
const ratePoints = (gap, max) => {
  const grid = max === 35 ? [35, 25, 15, 0] : max === 20 ? [20, 10, 5, 0] : [15, 10, 5, 0];
  return gap <= 2 ? grid[0] : gap <= 5 ? grid[1] : gap <= 10 ? grid[2] : grid[3];
};

/**
 * Sélectionne l'effectif assujetti : salariés (hors stagiaires, alternants et prestataires)
 * présents au moins six mois sur la période de référence de douze mois.
 */
export function equalityWorkforce(people, date, start = defaultStart(date)) {
  const halfway = addCalendarMonths(date, -6);
  const excluded = { contract: 0, presence: 0, sex: 0 };
  const included = [];
  for (const person of people) {
    if (isAnalyticsProvider(person) || ['Stage', 'Alternance'].includes(person.type_contrat)) { excluded.contract++; continue; }
    const hire = isCivilDate(person.date_embauche) ? person.date_embauche : null;
    const exit = [person.date_sortie, person.date_fin_contrat].find(isCivilDate) || null;
    const left = person.statut_collaborateur === 'Ancien collaborateur' && (!exit || exit <= date);
    const presentFrom = hire && hire > start ? hire : start;
    if (hire && hire > date) { excluded.presence++; continue; }
    const presentTo = exit && exit < date ? exit : date;
    if (!hire || left && (!exit || exit < start) || presentTo < presentFrom || addCalendarMonths(presentFrom, 6) > presentTo) { excluded.presence++; continue; }
    const sex = analyticsSex(person);
    if (sex === 'inconnu') { excluded.sex++; continue; }
    included.push({ ...person, _sex: sex });
  }
  return { start, end: date, people: included, excluded };
}

/**
 * @param {object[]} people collaborateurs (toutes populations)
 * @param {{id:string,type:'AUGMENTATION'|'PROMOTION'|'RETOUR_MATERNITE',date:string}[]} events
 * @param {string} date date de fin de la période de référence (AAAA-MM-JJ)
 * @param {string} [start] date de début incluse (par défaut : 12 mois glissants)
 */
export function computeEqualityIndex(people, events = [], date, start) {
  const workforce = equalityWorkforce(people, date, start || defaultStart(date)), staff = workforce.people, size = staff.length;
  const bracket = size >= 250 ? 'large' : 'medium';
  const inPeriod = event => isCivilDate(event.date) && event.date >= workforce.start && event.date <= date;
  const byPerson = new Map();
  for (const event of events.filter(inPeriod)) {
    if (!byPerson.has(event.id)) byPerson.set(event.id, []);
    byPerson.get(event.id).push(event);
  }
  const has = (person, type) => (byPerson.get(person.id) || []).some(e => e.type === type);
  const women = staff.filter(p => p._sex === 'femme'), men = staff.filter(p => p._sex === 'homme');

  // 1. Écart de rémunération (40 points)
  const groups = new Map();
  let missingPay = 0;
  for (const person of staff) {
    const csp = cspOf(person.classification), age = completedYears(person.date_naissance, date);
    const monthly = Number(person.salaire_brut_mensuel), worktime = Number(person.taux_temps_travail);
    if (!csp || age == null || !(monthly > 0) || !(worktime > 0 && worktime <= 1)) { missingPay++; continue; }
    const key = csp + ageBand(age);
    if (!groups.has(key)) groups.set(key, { csp, band: ageBand(age), femme: [], homme: [] });
    groups.get(key)[person._sex].push(monthly * 12 / worktime);
  }
  const mean = values => values.reduce((s, v) => s + v, 0) / values.length;
  const payRows = [...groups.values()].sort((a, b) => 'OETC'.indexOf(a.csp) - 'OETC'.indexOf(b.csp) || a.band - b.band).map(group => {
    const valid = group.femme.length >= 3 && group.homme.length >= 3;
    const row = { csp: CSP[group.csp], age: AGE_BANDS[group.band], women: group.femme.length, men: group.homme.length, valid };
    if (!valid) return row;
    const threshold = group.csp === 'C' ? 2 : 5;
    row.meanWomen = mean(group.femme); row.meanMen = mean(group.homme);
    row.gap = (row.meanMen - row.meanWomen) / row.meanMen * 100;
    row.threshold = threshold;
    row.adjusted = Math.abs(row.gap) > threshold ? Math.sign(row.gap) * (Math.abs(row.gap) - threshold) : 0;
    return row;
  });
  const validPay = payRows.filter(r => r.valid), validPayCount = validPay.reduce((s, r) => s + r.women + r.men, 0);
  const pay = { key: 'pay', label: 'Écart de rémunération F/H', max: 40, rows: payRows, coverage: rate(validPayCount, size), missing: missingPay };
  if (size && validPayCount / size >= 0.4) {
    const weighted = validPay.reduce((s, r) => s + r.adjusted * (r.women + r.men), 0) / validPayCount;
    pay.signedGap = weighted; pay.gap = round1(Math.abs(weighted)); pay.favours = weighted > 0 ? 'hommes' : weighted < 0 ? 'femmes' : null;
    pay.points = payGapPoints(pay.gap); pay.calculable = true;
  } else { pay.calculable = false; pay.reason = 'Les groupes valides (au moins 3 femmes et 3 hommes) représentent moins de 40 % de l’effectif.'; }

  // Règle de rattrapage : l'écart d'augmentation favorise la population défavorisée en rémunération.
  const catchUp = signedRateGap => pay.calculable && pay.favours && signedRateGap !== 0 && Math.sign(signedRateGap) !== Math.sign(pay.signedGap);

  function rateByCsp(type, key, label, max) {
    const rows = Object.entries(CSP).map(([code, name]) => {
      const f = women.filter(p => cspOf(p.classification) === code), h = men.filter(p => cspOf(p.classification) === code);
      const row = { csp: name, women: f.length, men: h.length, rateWomen: rate(f.filter(p => has(p, type)).length, f.length) * 100, rateMen: rate(h.filter(p => has(p, type)).length, h.length) * 100 };
      row.valid = f.length >= 10 && h.length >= 10;
      return row;
    }).filter(row => row.women + row.men);
    const valid = rows.filter(r => r.valid), count = valid.reduce((s, r) => s + r.women + r.men, 0);
    const indicator = { key, label, max, rows, coverage: rate(count, size) };
    if (size && count / size >= 0.4) {
      const signed = valid.reduce((s, r) => s + (r.rateMen - r.rateWomen) * (r.women + r.men), 0) / count;
      indicator.signedGap = signed; indicator.gap = round1(Math.abs(signed)); indicator.unit = 'points';
      indicator.catchUp = catchUp(signed); indicator.points = indicator.catchUp ? max : ratePoints(indicator.gap, max); indicator.calculable = true;
    } else { indicator.calculable = false; indicator.reason = 'Les catégories valides (au moins 10 femmes et 10 hommes) représentent moins de 40 % de l’effectif.'; }
    return indicator;
  }

  let raises, promotions;
  if (bracket === 'large') {
    raises = rateByCsp('AUGMENTATION', 'raises', 'Écart de taux d’augmentations', 20);
    promotions = rateByCsp('PROMOTION', 'promotions', 'Écart de taux de promotions', 15);
  } else {
    const raised = p => has(p, 'AUGMENTATION') || has(p, 'PROMOTION');
    raises = { key: 'raises', label: 'Écart de taux d’augmentations (promotions incluses)', max: 35, women: women.length, men: men.length };
    if (women.length >= 5 && men.length >= 5) {
      raises.rateWomen = rate(women.filter(raised).length, women.length) * 100; raises.rateMen = rate(men.filter(raised).length, men.length) * 100;
      const signed = raises.rateMen - raises.rateWomen;
      raises.signedGap = signed; raises.gap = round1(Math.abs(signed)); raises.unit = 'points';
      raises.gapPeople = round1(Math.abs(signed) / 100 * Math.min(women.length, men.length));
      raises.catchUp = catchUp(signed);
      raises.points = raises.catchUp ? 35 : Math.max(ratePoints(raises.gap, 35), ratePoints(raises.gapPeople, 35));
      raises.calculable = true;
    } else { raises.calculable = false; raises.reason = 'Il faut au moins 5 femmes et 5 hommes dans l’effectif.'; }
    promotions = { key: 'promotions', label: 'Écart de taux de promotions', max: 0, applicable: false, reason: 'Non applicable aux entreprises de 50 à 249 salariés : les promotions sont incluses dans l’indicateur précédent.' };
  }

  // 4. Retour de congé maternité (15 points)
  const returns = [...byPerson.entries()].flatMap(([id, list]) => list.filter(e => e.type === 'RETOUR_MATERNITE').map(e => ({ id, date: e.date })))
    .filter(r => staff.some(p => p.id === r.id));
  const maternity = { key: 'maternity', label: 'Salariées augmentées au retour de congé maternité', max: 15, returns: returns.length };
  if (returns.length) {
    maternity.raised = returns.filter(r => byPerson.get(r.id).some(e => e.type === 'AUGMENTATION' && e.date >= r.date)).length;
    maternity.missingIds = returns.filter(r => !byPerson.get(r.id).some(e => e.type === 'AUGMENTATION' && e.date >= r.date)).map(r => r.id);
    maternity.points = maternity.raised === returns.length ? 15 : 0; maternity.calculable = true;
  } else { maternity.calculable = false; maternity.reason = 'Aucun retour de congé maternité sur la période de référence.'; }

  // 5. Parité parmi les 10 plus hautes rémunérations (10 points)
  const paid = staff.filter(p => Number(p.salaire_brut_mensuel) > 0).sort((a, b) => b.salaire_brut_mensuel - a.salaire_brut_mensuel).slice(0, 10);
  const top = { key: 'top10', label: 'Parité parmi les 10 plus hautes rémunérations', max: 10 };
  if (paid.length === 10) {
    top.women = paid.filter(p => p._sex === 'femme').length; top.men = 10 - top.women;
    const minority = Math.min(top.women, top.men);
    top.points = minority >= 4 ? 10 : minority >= 2 ? 5 : 0; top.calculable = true; top.people = paid.map(p => p.id);
  } else { top.calculable = false; top.reason = 'Moins de 10 rémunérations renseignées.'; }

  const indicators = [pay, raises, promotions, maternity, top];
  const counted = indicators.filter(i => i.applicable !== false && i.calculable);
  const maxPoints = counted.reduce((s, i) => s + i.max, 0), obtained = counted.reduce((s, i) => s + i.points, 0);
  const calculable = maxPoints >= 75;
  return {
    period: { start: workforce.start, end: date }, size, bracket, women: women.length, men: men.length, excluded: workforce.excluded,
    indicators, obtained, maxPoints, calculable, score: calculable ? Math.round(obtained / maxPoints * 100) : null,
    eventCount: [...byPerson.values()].reduce((s, list) => s + list.length, 0)
  };
}
