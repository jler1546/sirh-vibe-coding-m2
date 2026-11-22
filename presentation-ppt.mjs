// Présentation PowerPoint du Tableau de bord RH (Codir / Comex), générée à la demande.
// Style repris du modèle « Ardoise argile » : sections bleu nuit, contenus sur fond crème,
// cartes d'indicateurs, graphiques PowerPoint natifs (données modifiables), bandeau « À retenir ».
// Personnalisation : modeles/presentation.json (couleurs, police, textes, objectifs) et options
// choisies à l'export (public, rubriques, titre, sous-titre, mention de confidentialité).
import { readFile } from 'node:fs/promises';
import { QUALITY_CHECKS } from './adp-rules.js';

export const SECTIONS = Object.freeze([
  ['synthese', 'Synthèse'], ['effectifs', 'Effectifs'], ['turnover', 'Mouvements et turnover'],
  ['absenteisme', 'Absentéisme'], ['remunerations', 'Rémunérations'], ['egalite', 'Égalité professionnelle'], ['qualite', 'Qualité des données']
]);

const DEFAULTS = {
  nomEntreprise: 'Synapse 360', titre: 'Tableau de bord RH', mentionConfidentielle: 'Confidentiel Codir et Comex', police: 'Instrument Sans',
  couleurs: { fondSection: '1B2B4E', fondContenu: 'FBF7F1', carte: 'FFFEFB', bordure: 'E8DDD3', texte: '252D3B', texteSecondaire: '595F6A', libelle: '6B6660',
    accent: '36579A', accentSecondaire: 'D0643F', alerte: '923C37', bandeauRetenir: 'F8E2D8', texteRetenir: '8E4129', succes: '245939', fondSucces: 'E3F1E7',
    texteSurSection: 'C9D4E8', libelleSection: 'E08A6D' },
  objectifs: { partNonCdiMax: 20, turnoverMax: 8, absenteismeMax: 3.5, indexEgaliteMin: 85 }
};
const HEX = /^[0-9A-Fa-f]{6}$/;

/** Réglages du fichier modeles/presentation.json, complétés par les valeurs par défaut (valeurs invalides ignorées). */
export async function loadPresentationSettings(file = new URL('./modeles/presentation.json', import.meta.url)) {
  let saved = {};
  try { saved = JSON.parse(await readFile(file, 'utf8')); } catch { /* réglages par défaut */ }
  const text = (value, fallback, max = 80) => typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : fallback;
  const couleurs = { ...DEFAULTS.couleurs };
  for (const [key, value] of Object.entries(saved.couleurs || {})) if (key in couleurs && HEX.test(String(value))) couleurs[key] = String(value).toUpperCase();
  const objectifs = { ...DEFAULTS.objectifs };
  for (const [key, value] of Object.entries(saved.objectifs || {})) if (key in objectifs && Number.isFinite(Number(value))) objectifs[key] = Number(value);
  return { nomEntreprise: text(saved.nomEntreprise, DEFAULTS.nomEntreprise), titre: text(saved.titre, DEFAULTS.titre), mentionConfidentielle: text(saved.mentionConfidentielle, DEFAULTS.mentionConfidentielle),
    police: text(saved.police, DEFAULTS.police, 40), couleurs, objectifs };
}

// ---------------------------------------------------------------- calculs complémentaires
const nf = (value, digits = 0) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(value) || 0).replace(/ /g, ' ');
const pct = (value, digits = 1) => `${nf(value, digits)} %`;
const keur = value => `${nf((Number(value) || 0) / 1000)} k€`;
const meur = value => `${nf((Number(value) || 0) / 1e6, 2)} M€`;
const frDate = iso => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '';
const monthLabel = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' });
const monthFull = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' });
const monthName = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const years = value => { const y = Math.floor(value || 0), m = Math.round(((value || 0) - y) * 12); return m ? `${y} ans ${m} mois` : `${y} ans`; };
const short = (text, max = 28) => String(text || '').length > max ? String(text).slice(0, max - 1) + '…' : String(text || '');
const directionShort = label => String(label || '').replace(/^Direction (des |de la |de l’|du |)/i, '').replace(/^./, c => c.toUpperCase());

function months(start, end) {
  const list = [];
  for (let d = new Date(start.slice(0, 7) + '-01T12:00:00Z'); d.toISOString().slice(0, 10) <= end; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const first = d.toISOString().slice(0, 10);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 12)).toISOString().slice(0, 10);
    list.push({ first: first < start ? start : first, last: last > end ? end : last, label: monthLabel(first), name: monthFull(first) });
  }
  return list;
}
const present = (p, day) => p.date_embauche && p.date_embauche <= day && (!p.date_sortie || p.date_sortie > day);

function headcountByMonth(scope, start, end) {
  return months(start, end).map(m => ({ label: m.label, name: m.name, value: scope.filter(p => present(p, m.last)).length }));
}
function movesByMonth(scope, start, end) {
  return months(start, end).map(m => ({ label: m.label, name: m.name,
    entrants: scope.filter(p => p.date_embauche >= m.first && p.date_embauche <= m.last).length,
    leavers: scope.filter(p => p.date_sortie && p.date_sortie >= m.first && p.date_sortie <= m.last).length }));
}
function byDirectionSex(people, directions) {
  const rows = new Map();
  for (const p of people) {
    const label = directionShort(directions?.[p.code_direction] || p.libelle_direction || 'Non renseignée');
    const row = rows.get(label) || { label, women: 0, men: 0 };
    if (p.sexe === 'Femme' || p.sexe === 'F') row.women++; else row.men++;
    rows.set(label, row);
  }
  return [...rows.values()].sort((a, b) => (b.women + b.men) - (a.women + a.men));
}
function retirements(people, directions, today, age = 64, horizon = 5) {
  const limit = `${Number(today.slice(0, 4)) + horizon}${today.slice(4)}`;
  const leaving = people.filter(p => p.date_naissance && `${Number(p.date_naissance.slice(0, 4)) + age}${p.date_naissance.slice(4)}` <= limit);
  const rows = byDirectionSex(people, directions).map(d => {
    const n = leaving.filter(p => directionShort(directions?.[p.code_direction] || p.libelle_direction || 'Non renseignée') === d.label).length;
    return { label: d.label, count: n, share: n / (d.women + d.men) * 100 };
  }).sort((a, b) => b.count - a.count);
  return { total: leaving.length, share: people.length ? leaving.length / people.length * 100 : 0, rows };
}

/** Points d'attention de la synthèse : dépassements d'objectif et écarts marqués, avec une proposition modifiable. */
function attentionPoints({ summary, turnover, absenteeism, equality, objectives }) {
  const rows = [];
  if (summary.precariousRate > objectives.partNonCdiMax) rows.push(['Contrats non CDI', `${pct(summary.precariousRate)} (${summary.precarious} personnes), au-dessus de l’objectif de ${nf(objectives.partNonCdiMax)} %`, 'Revoir les CDD et alternances qui arrivent à échéance : CDI ou fin de contrat']);
  if (absenteeism?.rate > objectives.absenteismeMax) rows.push(['Absentéisme', `${pct(absenteeism.rate, 2)} sur la période, au-dessus de l’objectif de ${nf(objectives.absenteismeMax, 1)} %`, 'Analyser les arrêts courts et les services les plus touchés']);
  const services = (absenteeism?.byService || []).filter(s => s.expected > 200 && s.rate > Math.max(3 * (absenteeism.rate || 0), objectives.absenteismeMax)).sort((a, b) => b.rate - a.rate).slice(0, 2);
  for (const s of services) rows.push([`Absentéisme ${short(s.label, 24)}`, `${pct(s.rate)} sur la période, ${nf(s.rate / (absenteeism.rate || 1), 1)} fois le taux de l’entreprise`, 'Point avec le manager : charge de travail, risques psychosociaux']);
  if (turnover?.turnover > objectives.turnoverMax) rows.push(['Turnover CDI', `${pct(turnover.turnover, 2)}, au-dessus de l’objectif de ${nf(objectives.turnoverMax)} %`, 'Analyser les motifs de départ et les directions concernées']);
  if (equality?.calculable && equality.score < objectives.indexEgaliteMin) rows.push(['Index égalité F/H', `${equality.score} / 100, sous le seuil de ${objectives.indexEgaliteMin}`, 'Plan de mesures correctives obligatoire']);
  if (summary.quality?.errorPeople) rows.push(['Qualité des données', `${summary.quality.errorPeople} dossier(s) en erreur, ${summary.quality.issuePeople} à vérifier`, 'Corriger avant la prochaine diffusion des chiffres']);
  return rows.slice(0, 5);
}

// ---------------------------------------------------------------- mise en page
export async function buildPresentation(input) {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const settings = input.settings || await loadPresentationSettings();
  const C = settings.couleurs, F = settings.police;
  const options = { audience: input.options?.audience === 'comex' ? 'comex' : 'codir', ...input.options };
  const chosen = new Set((options.sections?.length ? options.sections : SECTIONS.map(([k]) => k)).filter(k => SECTIONS.some(([s]) => s === k)));
  const comex = options.audience === 'comex';
  const { summary, remuneration } = input.analysis;
  const { today, periodStart, turnover, absenteeism, equality, directions } = input;
  const objectives = settings.objectifs;
  const monthText = monthName(today);
  const title = String(options.title || settings.titre).slice(0, 90);
  const confidential = String(options.confidential || settings.mentionConfidentielle).slice(0, 60);

  const pres = new PptxGenJS();
  pres.layout = 'LAYOUT_WIDE';
  pres.author = settings.nomEntreprise; pres.company = settings.nomEntreprise.replace(/&/g, '&amp;'); pres.title = title;
  pres.theme = { headFontFace: F, bodyFontFace: F };

  const footerText = `${settings.nomEntreprise} · ${settings.titre}`;
  pres.defineSlideMaster({ title: 'CONTENU', background: { color: C.fondContenu },
    objects: [
      { ellipse: { x: 0.6, y: 0.31, w: 0.2, h: 0.2, line: { color: C.accent, width: 1.5 }, fill: { color: C.fondContenu } } },
      { text: { text: `${settings.nomEntreprise.toUpperCase()} / ${settings.titre.toUpperCase()}`, options: { x: 7.7, y: 0.26, w: 5.0, h: 0.32, fontFace: F, fontSize: 9, bold: true, color: C.accent, align: 'right', charSpacing: 1, margin: 0 } } },
      { text: { text: footerText, options: { x: 0.6, y: 7.05, w: 4.0, h: 0.3, fontFace: F, fontSize: 9, color: C.libelle, margin: 0 } } },
      { text: { text: `${confidential} · ${monthText}`, options: { x: 4.4, y: 7.05, w: 4.6, h: 0.3, fontFace: F, fontSize: 9, color: C.libelle, align: 'center', margin: 0 } } }
    ],
    slideNumber: { x: 12.2, y: 7.05, w: 0.5, h: 0.3, fontFace: F, fontSize: 10, color: C.libelle, align: 'right' } });
  pres.defineSlideMaster({ title: 'SECTION', background: { color: C.fondSection },
    objects: [{ ellipse: { x: 0.8, y: 0.74, w: 0.28, h: 0.28, line: { color: C.libelleSection, width: 1 }, fill: { color: C.libelleSection } } }] });

  // Composants
  const header = (slide, label, text) => {
    slide.addText(label.toUpperCase(), { x: 0.95, y: 0.26, w: 6.5, h: 0.32, fontFace: F, fontSize: 10, bold: true, color: C.accent, charSpacing: 1, margin: 0, isTextBox: true });
    slide.addText(text, { x: 0.6, y: 0.78, w: 12.1, h: 0.62, fontFace: F, fontSize: 26, bold: true, color: C.texte, margin: 0, fit: 'shrink', isTextBox: true });
  };
  const card = (slide, x, y, w, h, { label, value, sub, valueColor, badge, size = 28 }) => {
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: C.carte }, line: { color: C.bordure, width: 1 } });
    slide.addText(label, { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 0.32, fontFace: F, fontSize: 11, color: C.libelle, margin: 0, isTextBox: true });
    slide.addText(value, { x: x + 0.2, y: y + 0.45, w: w - 0.4, h: 0.62, fontFace: F, fontSize: size, bold: true, color: valueColor || C.texte, margin: 0, fit: 'shrink', isTextBox: true });
    if (sub) slide.addText(sub, { x: x + 0.2, y: y + 1.07, w: w - 0.4, h: Math.max(0.3, h - (badge ? 1.6 : 1.17)), fontFace: F, fontSize: 10.5, color: C.texteSecondaire, margin: 0, valign: 'top', isTextBox: true });
    if (badge) {
      const ok = badge.ok;
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x + 0.2, y: y + h - 0.47, w: 1.95, h: 0.32, rectRadius: 0.16, fill: { color: ok ? C.fondSucces : C.bandeauRetenir }, line: { color: ok ? C.fondSucces : C.bandeauRetenir } });
      slide.addText(ok ? '✓ Objectif atteint' : '! Objectif dépassé', { x: x + 0.2, y: y + h - 0.47, w: 1.95, h: 0.32, fontFace: F, fontSize: 10, bold: true, color: ok ? C.succes : C.texteRetenir, align: 'center', margin: 0, isTextBox: true });
    }
  };
  const retain = (slide, text) => {
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 6.3, w: 12.1, h: 0.55, rectRadius: 0.08, fill: { color: C.bandeauRetenir }, line: { color: C.bandeauRetenir } });
    slide.addText([{ text: 'À retenir  ', options: { bold: true } }, { text }], { x: 0.8, y: 6.3, w: 11.7, h: 0.55, fontFace: F, fontSize: 13, color: C.texteRetenir, margin: 0, valign: 'middle', fit: 'shrink', isTextBox: true });
  };
  const table = (slide, head, rows, opts) => {
    const cell = (text, extra = {}) => ({ text: String(text), options: { fontFace: F, fontSize: 11, color: C.texte, valign: 'middle', margin: [3, 6, 3, 6], ...extra } });
    slide.addTable([head.map(h => cell(h, { bold: true, fill: { color: C.bordure } })), ...rows.map(r => r.map((v, i) => cell(v, i === 0 ? { bold: true } : {})))],
      { border: { type: 'solid', color: C.bordure, pt: 0.75 }, fill: { color: C.carte }, ...opts });
  };
  const chartText = { catAxisLabelColor: C.libelle, valAxisLabelColor: C.libelle, catAxisLabelFontFace: F, valAxisLabelFontFace: F, catAxisLabelFontSize: 10, valAxisLabelFontSize: 10,
    dataLabelFontFace: F, dataLabelFontSize: 9, dataLabelColor: C.texte, titleFontFace: F, titleFontSize: 12, titleColor: C.texte, legendFontFace: F, legendFontSize: 10, legendColor: C.libelle };
  const quietAxes = () => ({ valGridLine: { color: C.bordure, size: 0.5 }, catGridLine: { style: 'none' } });
  const section = (n, name, description, sectionTitle) => {
    if (comex) return;
    const slide = pres.addSlide({ masterName: 'SECTION', sectionTitle });
    slide.addText(`RUBRIQUE ${n}`, { x: 0.8, y: 2.55, w: 8, h: 0.35, fontFace: F, fontSize: 11, bold: true, color: C.libelleSection, charSpacing: 2, margin: 0, isTextBox: true });
    slide.addText(name, { x: 0.8, y: 2.95, w: 11, h: 0.8, fontFace: F, fontSize: 34, bold: true, color: 'FFFFFF', margin: 0, isTextBox: true });
    slide.addText(description, { x: 0.8, y: 3.85, w: 10, h: 0.8, fontFace: F, fontSize: 15, color: C.texteSurSection, margin: 0, valign: 'top', isTextBox: true });
  };
  const content = name => pres.addSlide({ masterName: 'CONTENU', sectionTitle: name });
  let rubrique = 0;

  // ---- Couverture
  pres.addSection({ title: 'Couverture' });
  const cover = pres.addSlide({ masterName: 'SECTION', sectionTitle: 'Couverture' });
  cover.addText(settings.nomEntreprise, { x: 1.2, y: 0.68, w: 6, h: 0.4, fontFace: F, fontSize: 20, bold: true, color: 'FFFFFF', margin: 0, isTextBox: true });
  cover.addText(title, { x: 0.8, y: 2.3, w: 11.7, h: 1.2, fontFace: F, fontSize: 40, bold: true, color: 'FFFFFF', margin: 0, valign: 'bottom', fit: 'shrink', isTextBox: true });
  cover.addText(String(options.subtitle || `${comex ? 'Comex' : 'Codir'} · ${monthText}`).slice(0, 140), { x: 0.8, y: 3.6, w: 11.7, h: 0.6, fontFace: F, fontSize: 20, color: C.texteSurSection, margin: 0, isTextBox: true });
  cover.addText(`Période du ${frDate(periodStart)} au ${frDate(today)} · ${input.description || ''}`, { x: 0.8, y: 4.3, w: 11.7, h: 0.8, fontFace: F, fontSize: 12, color: C.texteSurSection, margin: 0, valign: 'top', fit: 'shrink', isTextBox: true });
  cover.addText(confidential, { x: 0.8, y: 6.8, w: 6, h: 0.3, fontFace: F, fontSize: 10, color: C.texteSurSection, margin: 0, isTextBox: true });
  cover.addNotes(`Présentation générée par ${settings.nomEntreprise} le ${frDate(today)} avec les filtres de l’écran : ${input.description || 'aucun'}.`);

  // ---- Synthèse
  if (chosen.has('synthese')) {
    rubrique++;
    pres.addSection({ title: 'Synthèse' });
    section(rubrique, 'Synthèse RH', 'L’essentiel de la période en une page, et les points qui demandent une décision', 'Synthèse');
    const s = content('Synthèse');
    const okPrecarious = summary.precariousRate <= objectives.partNonCdiMax;
    header(s, `Synthèse · ${monthText}`, `L’essentiel : ${nf(summary.total)} personnes${[okPrecarious, turnover?.turnover <= objectives.turnoverMax, absenteeism?.rate <= objectives.absenteismeMax].every(Boolean) ? ', des indicateurs sous contrôle' : ''}`);
    const top = [
      { label: 'Effectif total', value: nf(summary.total), sub: `${nf(summary.fte, 1)} ETP` },
      { label: 'Contrats non CDI', value: pct(summary.precariousRate), sub: `Objectif ≤ ${nf(objectives.partNonCdiMax)} %`, valueColor: okPrecarious ? C.texte : C.alerte },
      { label: 'Ancienneté moyenne', value: years(summary.meanTenure), sub: `Âge moyen ${nf(summary.meanAge, 1)} ans`, size: 24 },
      { label: 'Masse salariale mensuelle', value: keur(remuneration?.total), sub: 'Brute, hors prestataires' }
    ];
    top.forEach((k, i) => card(s, 0.6 + i * 3.06, 1.55, 2.86, 1.75, k));
    const bottom = [
      turnover && { label: 'Taux de turnover (CDI)', value: pct(turnover.turnover, 2), sub: `Objectif ≤ ${nf(objectives.turnoverMax)} %`, badge: { ok: turnover.turnover <= objectives.turnoverMax }, size: 32 },
      absenteeism && { label: 'Taux d’absentéisme', value: pct(absenteeism.rate, 2), sub: `Objectif ≤ ${nf(objectives.absenteismeMax, 1)} %`, badge: { ok: absenteeism.rate <= objectives.absenteismeMax }, size: 32 },
      equality?.calculable && { label: `Index égalité F/H ${equality.period?.end?.slice(0, 4) || ''}`, value: `${equality.score} / 100`, sub: `Objectif ≥ ${objectives.indexEgaliteMin}`, badge: { ok: equality.score >= objectives.indexEgaliteMin }, size: 32 }
    ].filter(Boolean);
    bottom.forEach((k, i) => card(s, 0.6 + i * 4.08, 3.55, 3.88, 2.5, k));
    s.addNotes('Sources : Tableau de bord, mêmes filtres que l’écran. Effectif = personnes du périmètre à la date de fin. Turnover sur les CDI. Index égalité sur la dernière année civile.');

    const points = attentionPoints({ summary, turnover, absenteeism, equality, objectives });
    const a = content('Synthèse');
    header(a, 'Synthèse · Points d’attention', points.length ? `${points.length} sujet${points.length > 1 ? 's' : ''} à arbitrer` : 'Aucun indicateur hors objectif sur la période');
    if (points.length) table(a, ['Sujet', 'Constat', 'Proposition de décision'], points, { x: 0.6, y: 1.6, w: 12.1, colW: [2.6, 4.75, 4.75] });
    else card(a, 0.6, 1.6, 12.1, 1.6, { label: 'Situation', value: 'Tous les indicateurs suivis respectent leurs objectifs', size: 22 });
    retain(a, points.length ? 'Les propositions de décision sont modifiables avant la réunion.' : 'Aucune décision urgente : suivre les tendances mois par mois.');
    a.addNotes('Les points d’attention reprennent les dépassements d’objectif et les écarts marqués entre services. La colonne décision est une proposition à adapter.');
  }

  // ---- Effectifs
  if (chosen.has('effectifs')) {
    rubrique++;
    pres.addSection({ title: 'Effectifs' });
    section(rubrique, 'Effectifs', 'Évolution, structure de l’effectif, âges et départs à la retraite', 'Effectifs');
    const trendStart = input.trend?.start || periodStart;
    const series = headcountByMonth(input.scopeAll, trendStart, today);
    const periodSeries = input.trend ? headcountByMonth(input.scopeAll, periodStart, today) : series;
    const first = input.trend ? input.scopeAll.filter(p => present(p, periodStart)).length : (series[0]?.value || 0), last = series.at(-1)?.value || 0, diff = last - first;
    const e = content('Effectifs');
    header(e, 'Effectifs · Évolution', diff === 0 ? `Effectif stable : ${nf(last)} personnes` : `${diff > 0 ? '+' : ''}${nf(diff)} personne${Math.abs(diff) > 1 ? 's' : ''} depuis ${input.trend ? `le ${frDate(periodStart)}` : monthFull(periodStart)}`);
    e.addChart(pres.charts.LINE, [{ name: 'Effectif fin de mois', labels: series.map(m => m.label), values: series.map(m => m.value) }],
      { x: 0.6, y: 1.5, w: 8.0, h: 4.6, ...chartText, ...quietAxes(), chartColors: [C.accent], lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 7,
        showValue: true, dataLabelPosition: 't', showLegend: false, showTitle: true, title: input.trend ? 'Effectif en fin de mois, 12 derniers mois (personnes)' : 'Effectif en fin de mois (personnes)', valAxisMinVal: Math.max(0, Math.floor(Math.min(...series.map(m => m.value)) * 0.9)) });
    card(e, 9.0, 1.5, 3.7, 1.45, { label: input.trend ? `${frDate(periodStart)} → ${frDate(today)}` : `${series[0]?.label || ''} → ${series.at(-1)?.label || ''}`, value: `${nf(first)} → ${nf(last)}`, sub: first ? `${diff >= 0 ? '+' : ''}${pct(diff / first * 100, Math.abs(diff / first * 100) < 10 ? 1 : 0)}` : '', size: 26 });
    const best = (input.trend ? series : periodSeries).slice(1).map((m, i) => ({ label: m.label, name: m.name, gain: m.value - series[i].value })).sort((a, b) => b.gain - a.gain)[0];
    card(e, 9.0, 3.1, 3.7, 1.45, { label: input.trend ? 'Plus forte hausse mensuelle (12 mois)' : 'Plus forte hausse mensuelle', value: best ? `${best.gain >= 0 ? '+' : ''}${nf(best.gain)}` : '—', sub: best ? `en ${best.name}` : '', size: 26 });
    card(e, 9.0, 4.7, 3.7, 1.4, { label: 'ETP', value: nf(summary.fte, 1), sub: `Temps partiel : ${nf(summary.partTime)} personnes (${pct(summary.partTime / (summary.total || 1) * 100, 0)})`, size: 26 });
    const people = n => `${nf(n)} personne${n > 1 ? 's' : ''}`;
    retain(e, diff > 0 ? `L’effectif progresse de ${people(diff)} : vérifier l’effet sur la part de contrats non CDI (${pct(summary.precariousRate)}).` : diff < 0 ? `L’effectif recule de ${people(-diff)} : vérifier les remplacements des départs.` : 'Effectif stable sur la période.');
    e.addNotes('Source : Effectifs > Évolution de l’effectif. Personnes présentes en fin de mois, filtres de l’écran.');

    if (!comex) {
      const dirs = byDirectionSex(input.analysis.people, directions);
      const st = content('Effectifs');
      const topTwo = dirs.slice(0, 2), shareTop = (topTwo.reduce((s, d) => s + d.women + d.men, 0) / (summary.total || 1)) * 100;
      header(st, 'Effectifs · Structure', `Un effectif concentré sur ${topTwo.map(d => d.label.toLocaleLowerCase('fr')).join(' et ')}`);
      st.addChart(pres.charts.DOUGHNUT, [{ name: 'Contrats', labels: summary.contracts.map(c => c[0]), values: summary.contracts.map(c => c[1]) }],
        { x: 0.6, y: 1.5, w: 4.2, h: 4.6, ...chartText, chartColors: [C.accent, C.accentSecondaire, '2F7A70', 'B08A22', C.libelle], holeSize: 55, showPercent: true, showValue: false, dataLabelColor: 'FFFFFF',
          showLegend: true, legendPos: 'b', showTitle: true, title: `Type de contrat (${nf(summary.total)} personnes)` });
      st.addChart(pres.charts.BAR, [{ name: 'Femmes', labels: dirs.map(d => short(d.label, 26)), values: dirs.map(d => d.women) }, { name: 'Hommes', labels: dirs.map(d => short(d.label, 26)), values: dirs.map(d => d.men) }],
        { x: 5.1, y: 1.5, w: 7.6, h: 4.6, barDir: 'bar', barGrouping: 'stacked', ...chartText, ...quietAxes(), chartColors: [C.accentSecondaire, C.accent], catAxisOrientation: 'maxMin',
          showValue: true, dataLabelPosition: 'ctr', dataLabelColor: 'FFFFFF', showLegend: true, legendPos: 'b', showTitle: true, title: 'Effectif par direction, femmes et hommes' });
      retain(st, `${topTwo.map(d => d.label).join(' et ')} = ${pct(shareTop, 0)} de l’effectif. Femmes : ${pct(summary.women / (summary.total || 1) * 100, 0)}.`);
      st.addNotes(`Source : Effectifs > Répartition par type de contrat et par direction. Classification : ${summary.classifications.map(c => `${c[1]} ${c[0].toLocaleLowerCase('fr')}`).join(', ')}.`);

      const ret = retirements(input.analysis.people, directions, today);
      const ag = content('Effectifs');
      header(ag, 'Effectifs · Âges et retraites', `Âge moyen ${nf(summary.meanAge, 1)} ans : ${nf(ret.total)} départ${ret.total > 1 ? 's' : ''} à la retraite d’ici 5 ans`);
      const bands = [...summary.ageSexBands].reverse();
      ag.addChart(pres.charts.BAR, [{ name: 'Femmes', labels: bands.map(b => b[0].replace(' ans', '')), values: bands.map(b => b[1]) }, { name: 'Hommes', labels: bands.map(b => b[0].replace(' ans', '')), values: bands.map(b => b[2]) }],
        { x: 0.6, y: 1.5, w: 7.2, h: 4.6, barDir: 'bar', barGrouping: 'clustered', ...chartText, ...quietAxes(), chartColors: [C.accentSecondaire, C.accent],
          showValue: true, dataLabelPosition: 'outEnd', showLegend: true, legendPos: 'b', showTitle: true, title: 'Pyramide des âges (personnes)' });
      table(ag, ['Direction', 'Départs 5 ans', 'Part'], [...ret.rows.filter(r => r.count).slice(0, 6).map(r => [short(r.label, 26), nf(r.count), pct(r.share)]), ['Total', nf(ret.total), pct(ret.share)]], { x: 8.1, y: 1.6, w: 4.6, colW: [2.5, 1.1, 1.0] });
      ag.addText('Hypothèse : départ à 64 ans, sans départ anticipé ni prolongation.', { x: 8.1, y: 5.6, w: 4.6, h: 0.5, fontFace: F, fontSize: 10, italic: true, color: C.libelle, margin: 0, isTextBox: true });
      retain(ag, ret.share > 10 ? 'Part importante de départs à la retraite : anticiper les transmissions de compétences.' : 'Peu de départs à la retraite : l’enjeu porte plutôt sur la fidélisation.');
      ag.addNotes('Source : Effectifs > Pyramide des âges et départs à la retraite prévus (5 ans). Prestataires exclus.');
    }
  }

  // ---- Turnover
  if (chosen.has('turnover') && turnover) {
    rubrique++;
    pres.addSection({ title: 'Turnover' });
    section(rubrique, 'Mouvements et turnover', 'Entrées, sorties et turnover des CDI', 'Turnover');
    const t = content('Turnover');
    const ok = turnover.turnover <= objectives.turnoverMax;
    header(t, 'Turnover · CDI', `Un turnover de ${pct(turnover.turnover, 1)}, ${ok ? 'sous' : 'au-dessus de'} l’objectif de ${nf(objectives.turnoverMax)} %`);
    [{ label: 'Turnover', value: pct(turnover.turnover, 2), sub: `${pct(turnover.annualized, 2)} ramené sur 12 mois`, valueColor: ok ? C.texte : C.alerte },
      { label: 'Taux de sortie', value: pct(turnover.exitRate, 2), sub: `${nf(turnover.leavers)} sorties dont ${nf(turnover.resignations)} démissions` },
      { label: 'Taux d’entrée', value: pct(turnover.entryRate, 2), sub: `${nf(turnover.entrants)} entrées` },
      { label: 'Effectif CDI', value: `${nf(turnover.initial)} → ${nf(turnover.final)}`, sub: `Moyenne ${nf(turnover.average)} · ${nf(turnover.earlyLeavers)} départ(s) de moins d’un an` }]
      .forEach((k, i) => card(t, 0.6 + i * 3.06, 1.5, 2.86, 1.6, { ...k, size: 26 }));
    const moves = movesByMonth(input.rateScope.filter(p => p.type_contrat === 'CDI'), periodStart, today);
    t.addChart(pres.charts.BAR, [{ name: 'Entrées', labels: moves.map(m => m.label), values: moves.map(m => m.entrants) }, { name: 'Sorties', labels: moves.map(m => m.label), values: moves.map(m => m.leavers) }],
      { x: 0.6, y: 3.25, w: 12.1, h: 2.9, barDir: 'col', barGrouping: 'clustered', ...chartText, ...quietAxes(), chartColors: ['2F7A70', C.accentSecondaire],
        showValue: true, dataLabelPosition: 'outEnd', showLegend: true, legendPos: 'r', showTitle: true, title: 'Entrées et sorties de CDI par mois' });
    const peak = [...moves].sort((a, b) => b.leavers - a.leavers)[0];
    retain(t, peak?.leavers > 2 ? `${peak.name.replace(/^./, c => c.toUpperCase())} concentre ${nf(peak.leavers)} sorties : à analyser (motifs, directions) avant d’en tirer une tendance.` : 'Les départs sont répartis sur la période, sans pic marqué.');
    t.addNotes('Turnover = ((entrées + sorties) / 2) / effectif moyen, CDI, sur la période filtrée. Source : Mouvements et turnover.');

    if (!comex) {
      const rows = turnover.byService.filter(s => s.average >= 3 && (s.entrants || s.leavers)).sort((a, b) => b.turnover - a.turnover).slice(0, 8);
      const d = content('Turnover');
      header(d, 'Turnover · Par service', rows[0] ? `${short(rows[0].label, 40)} a le turnover le plus élevé sur la période` : 'Turnover par service');
      d.addChart(pres.charts.BAR, [{ name: 'Turnover', labels: rows.map(r => short(r.label, 28)), values: rows.map(r => Math.round(r.turnover * 10) / 10) }],
        { x: 0.6, y: 1.5, w: 7.6, h: 4.6, barDir: 'bar', ...chartText, ...quietAxes(), chartColors: [C.accent], catAxisOrientation: 'maxMin', showValue: true, dataLabelPosition: 'outEnd', dataLabelFormatCode: '0.0" %"',
          showLegend: false, showTitle: true, title: 'Turnover CDI par service (%)' });
      table(d, ['Service', 'Entrées', 'Sorties'], rows.map(r => [short(r.label, 26), nf(r.entrants), nf(r.leavers)]), { x: 8.5, y: 1.6, w: 4.2, colW: [2.6, 0.8, 0.8] });
      retain(d, rows[0] && rows[0].average < 15 ? `${short(rows[0].label, 30)} : petit effectif (${nf(rows[0].average)} CDI en moyenne), quelques mouvements suffisent à faire monter le taux.` : 'Comparer les taux en tenant compte de la taille des équipes.');
      d.addNotes('Source : Mouvements et turnover > Turnover par service. Services de moins de 3 CDI en moyenne non affichés.');
    }
  }

  // ---- Absentéisme
  if (chosen.has('absenteisme') && absenteeism) {
    rubrique++;
    pres.addSection({ title: 'Absentéisme' });
    section(rubrique, 'Absentéisme', 'Taux, tendance, services et coût estimé', 'Absentéisme');
    const a = content('Absentéisme');
    const trendMonths = input.trend?.absenteeismMonths || absenteeism.months;
    const peak = absenteeism.months.length > 1 ? [...absenteeism.months].sort((x, y) => y.rate - x.rate)[0] : null;
    const ok = absenteeism.rate <= objectives.absenteismeMax;
    header(a, 'Absentéisme · Tendance', `${pct(absenteeism.rate, 2)} d’absentéisme${peak ? `, un pic en ${monthName(peak.month + '-01').split(' ')[0]}` : absenteeism.months.length === 1 ? ` en ${monthName(absenteeism.months[0].month + '-01')}` : ''}`);
    [{ label: 'Taux d’absentéisme', value: pct(absenteeism.rate, 2), sub: `Objectif ≤ ${nf(objectives.absenteismeMax, 1)} %`, valueColor: ok ? C.texte : C.alerte },
      { label: 'Jours d’absence', value: `${nf(absenteeism.absent)} j`, sub: `${nf(absenteeism.stops)} arrêts · ${nf(absenteeism.averageLength, 1)} j en moyenne` },
      { label: 'Par salarié', value: `${nf(absenteeism.daysPerEmployee, 1)} j`, sub: `${pct(absenteeism.people / (absenteeism.workforce || 1) * 100, 0)} absents au moins une fois` },
      { label: 'Coût estimé', value: keur(absenteeism.cost), sub: 'Salaire brut des jours d’absence', valueColor: C.alerte }]
      .forEach((k, i) => card(a, 0.6 + i * 3.06, 1.5, 2.86, 1.6, { ...k, size: 26 }));
    a.addChart(pres.charts.LINE, [{ name: 'Taux', labels: trendMonths.map(m => monthLabel(m.month + '-01')), values: trendMonths.map(m => Math.round(m.rate * 100) / 100) }],
      { x: 0.6, y: 3.25, w: 12.1, h: 2.9, ...chartText, ...quietAxes(), chartColors: [C.accentSecondaire], lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 7,
        showValue: true, dataLabelPosition: 't', dataLabelFormatCode: '0.0', showLegend: false, showTitle: true, title: input.trend ? 'Taux d’absentéisme par mois, 12 derniers mois (%)' : 'Taux d’absentéisme par mois (%)' });
    const shortStops = absenteeism.durations?.[0];
    retain(a, shortStops && absenteeism.stops ? `Les arrêts courts (${shortStops.label}) font ${pct(shortStops.stops / absenteeism.stops * 100, 0)} des arrêts : un indicateur d’usure à suivre.` : 'Suivre l’évolution mensuelle et les arrêts courts.');
    a.addNotes('Source : Absentéisme, alimenté par le module Temps & activités (arrêts maladie enregistrés ou validés, demi-journées comprises).');

    if (!comex) {
      const rows = [...absenteeism.byService].filter(s => s.cost > 0).sort((x, y) => y.cost - x.cost).slice(0, 8);
      const total = absenteeism.cost || 1, topShare = rows.slice(0, 2).reduce((s, r) => s + r.cost, 0) / total * 100;
      const c = content('Absentéisme');
      header(c, 'Absentéisme · Services et coût', rows[0] ? `${short(rows[0].label, 44)} pèse ${pct(rows[0].cost / total * 100, 0)} du coût de l’absentéisme` : 'Coût de l’absentéisme par service');
      c.addChart(pres.charts.BAR, [{ name: 'Coût', labels: rows.map(r => short(r.label, 28)), values: rows.map(r => Math.round(r.cost)) }],
        { x: 0.6, y: 1.5, w: 7.6, h: 4.6, barDir: 'bar', ...chartText, ...quietAxes(), chartColors: [C.accent], catAxisOrientation: 'maxMin', showValue: true, dataLabelPosition: 'outEnd', dataLabelFormatCode: '# ##0" €"',
          valAxisLabelFormatCode: '# ##0', showLegend: false, showTitle: true, title: 'Coût estimé par service (€)' });
      table(c, ['Durée d’arrêt', 'Arrêts', 'Jours'], (absenteeism.durations || []).map(d => [d.label, nf(d.stops), nf(d.days)]), { x: 8.5, y: 1.6, w: 4.2, colW: [2.2, 1.0, 1.0] });
      const rates = [...absenteeism.byService].filter(s => s.expected > 200).sort((x, y) => y.rate - x.rate).slice(0, 3);
      table(c, ['Taux le plus élevé', 'Taux'], rates.map(r => [short(r.label, 26), pct(r.rate, 2)]), { x: 8.5, y: 3.9, w: 4.2, colW: [3.0, 1.2] });
      retain(c, `Les deux premiers services représentent ${pct(topShare, 0)} du coût estimé : ce sont eux qu’il faut traiter en priorité.`);
      c.addNotes('Coût estimé = salaire brut des jours d’absence. Taux = jours d’absence / jours ouvrés théoriques du service.');
    }
  }

  // ---- Rémunérations
  if (chosen.has('remunerations') && remuneration?.count) {
    rubrique++;
    pres.addSection({ title: 'Rémunérations' });
    section(rubrique, 'Rémunérations', 'Masse salariale, niveaux de salaire et écarts femmes-hommes', 'Rémunérations');
    const r = content('Rémunérations');
    header(r, 'Rémunérations · Masse salariale', `Une masse salariale de ${meur(remuneration.annual).replace('.', ',')} par an`);
    [{ label: 'Masse salariale mensuelle', value: keur(remuneration.total), sub: `Brute, ${nf(remuneration.count)} salariés` },
      { label: 'Projection annuelle', value: meur(remuneration.annual), sub: '12 mois constants' },
      { label: 'Salaire moyen (ETP)', value: `${nf(remuneration.fteMean)} €`, sub: 'Brut mensuel' },
      { label: 'Salaire médian (ETP)', value: `${nf(remuneration.fteMedian)} €`, sub: 'Brut mensuel' }]
      .forEach((k, i) => card(r, 0.6 + i * 3.06, 1.5, 2.86, 1.6, { ...k, size: 26 }));
    const cls = [...remuneration.byClassification].sort((a, b) => b.fteMedian - a.fteMedian);
    r.addChart(pres.charts.BAR, [{ name: 'Salaire médian', labels: cls.map(c => c.label), values: cls.map(c => Math.round(c.fteMedian)) }],
      { x: 0.6, y: 3.25, w: 8.0, h: 2.9, barDir: 'bar', ...chartText, ...quietAxes(), chartColors: [C.accent], catAxisOrientation: 'maxMin', showValue: true, dataLabelPosition: 'outEnd', dataLabelFormatCode: '# ##0" €"',
        valAxisLabelFormatCode: '# ##0', showLegend: false, showTitle: true, title: 'Salaire médian par classification (€, ETP)' });
    const raise = remuneration.annual * 0.02 * 1.42;
    r.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 8.9, y: 3.25, w: 3.8, h: 2.9, rectRadius: 0.08, fill: { color: C.bandeauRetenir }, line: { color: C.bandeauRetenir } });
    r.addText('Simulation : + 2 % pour tous', { x: 9.1, y: 3.4, w: 3.4, h: 0.35, fontFace: F, fontSize: 11, color: C.texteRetenir, margin: 0, isTextBox: true });
    r.addText(`+${keur(raise)} / an`, { x: 9.1, y: 3.8, w: 3.4, h: 0.7, fontFace: F, fontSize: 28, bold: true, color: C.texteRetenir, margin: 0, isTextBox: true });
    r.addText('Masse annuelle × 2 %, charges patronales estimées à 42 %. Base de discussion pour les NAO.', { x: 9.1, y: 4.55, w: 3.4, h: 1.4, fontFace: F, fontSize: 10.5, color: C.texteRetenir, margin: 0, valign: 'top', isTextBox: true });
    retain(r, `Une enveloppe de +2 % coûte environ ${keur(raise)} par an charges comprises.`);
    r.addNotes('Source : Rémunérations. Salaires bruts mensuels du fichier collaborateurs ; ETP = salaire ramené à un temps plein. Prestataires exclus.');

    if (!comex) {
      const g = content('Rémunérations');
      const gaps = remuneration.bySexClassification.filter(c => c.women && c.men);
      const maxGap = gaps.reduce((m, c) => Math.max(m, Math.abs(c.gap)), 0);
      header(g, 'Rémunérations · Égalité salariale', maxGap < 5 ? 'Des écarts femmes-hommes faibles par classification' : 'Des écarts femmes-hommes à surveiller');
      g.addChart(pres.charts.BAR, [{ name: 'Écart', labels: gaps.map(c => c.label), values: gaps.map(c => Math.round(c.gap * 10) / 10) }],
        { x: 0.6, y: 1.5, w: 7.6, h: 4.6, barDir: 'bar', ...chartText, ...quietAxes(), chartColors: [C.accent], catAxisOrientation: 'maxMin', showValue: true, dataLabelPosition: 'outEnd', dataLabelFormatCode: '+0.0" %";-0.0" %"',
          showLegend: false, showTitle: true, title: 'Écart de salaire moyen H/F par classification (%, + = en faveur des hommes)', catAxisLabelPos: 'low' });
      table(g, ['Classification', 'Écart', 'Effectif'], gaps.map(c => [c.label, `${c.gap >= 0 ? '+' : ''}${pct(c.gap)}`, `${c.women} F · ${c.men} H`]), { x: 8.5, y: 1.6, w: 4.2, colW: [1.9, 1.0, 1.3] });
      retain(g, 'À poste comparable, les écarts restent à lire avec la répartition des postes entre femmes et hommes.');
      g.addNotes('Écart = (moyenne hommes − moyenne femmes) / moyenne hommes, salaires ramenés à un temps plein.');
    }
  }

  // ---- Égalité
  if (chosen.has('egalite') && equality?.calculable) {
    rubrique++;
    pres.addSection({ title: 'Égalité' });
    const q = content('Égalité');
    const year = equality.period?.end?.slice(0, 4) || '';
    header(q, `Égalité professionnelle · Index ${year}`, `Index égalité ${year} : ${equality.score} / 100`);
    q.addShape(pres.shapes.OVAL, { x: 1.0, y: 1.8, w: 2.6, h: 2.6, fill: { color: C.carte }, line: { color: equality.score >= objectives.indexEgaliteMin ? C.accent : C.alerte, width: 3 } });
    q.addText([{ text: String(equality.score), options: { fontSize: 54, bold: true, breakLine: true } }, { text: 'sur 100', options: { fontSize: 12 } }], { x: 1.0, y: 1.8, w: 2.6, h: 2.6, fontFace: F, color: C.texte, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
    q.addText(`${nf(equality.size)} salariés retenus · ${nf(equality.women)} femmes · ${nf(equality.men)} hommes`, { x: 0.6, y: 4.6, w: 3.4, h: 0.6, fontFace: F, fontSize: 11, color: C.libelle, align: 'center', margin: 0, isTextBox: true });
    table(q, ['Indicateur', 'Points'], equality.indicators.map(i => [i.label, i.calculable ? `${i.points} / ${i.max}` : 'Non calculable']), { x: 4.6, y: 1.7, w: 8.1, colW: [6.3, 1.8] });
    retain(q, equality.score >= objectives.indexEgaliteMin ? `Au-dessus du seuil de ${objectives.indexEgaliteMin} : publication obligatoire avant le 1er mars, aucune mesure corrective requise.` : `Sous le seuil de ${objectives.indexEgaliteMin} : mesures correctives et publication des objectifs de progression obligatoires.`);
    q.addNotes('Index calculé sur l’année civile, toute l’entreprise, selon la méthode légale (entreprises de 50 à 250 salariés).');
  }

  // ---- Qualité des données
  if (chosen.has('qualite') && !comex) {
    rubrique++;
    pres.addSection({ title: 'Qualité des données' });
    const qd = content('Qualité des données');
    const score = summary.total ? (summary.total - summary.quality.issuePeople) / summary.total * 100 : 100;
    header(qd, 'Qualité des données', `${pct(score, 1)} des dossiers fiables : ${score >= 95 ? 'les chiffres présentés sont solides' : 'des corrections sont nécessaires'}`);
    card(qd, 0.6, 1.5, 3.6, 1.8, { label: 'Score de qualité', value: pct(score, 1), sub: `${nf(summary.quality.issuePeople)} dossier(s) avec un signalement sur ${nf(summary.total)}`, valueColor: score >= 95 ? C.succes : C.alerte });
    const checks = QUALITY_CHECKS.map(c => ({ ...c, count: summary.quality[c.key] || 0 })).filter(c => c.count).sort((a, b) => (a.level === 'erreur' ? -1 : 1) - (b.level === 'erreur' ? -1 : 1) || b.count - a.count).slice(0, 7);
    if (checks.length) table(qd, ['Contrôle', 'Niveau', 'Dossiers'], checks.map(c => [c.label, c.level === 'erreur' ? 'Erreur' : 'À vérifier', nf(c.count)]), { x: 4.5, y: 1.5, w: 8.2, colW: [5.6, 1.4, 1.2] });
    retain(qd, summary.quality.errorPeople ? `${nf(summary.quality.errorPeople)} dossier(s) en erreur à corriger avant la prochaine diffusion.` : 'Aucune erreur bloquante : seuls des points à vérifier subsistent.');
    qd.addNotes('Source : Tableau de bord > Qualité des données. Mêmes contrôles que l’onglet, sur le périmètre filtré.');
  }

  // Retirer les entrées « dossier » du ZIP : OneDrive et SharePoint refusent parfois de les ouvrir.
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await pres.write({ outputType: 'nodebuffer' }));
  // (zip.remove effacerait aussi le contenu du dossier : on ne retire que l'entrée elle-même.)
  for (const [name, entry] of Object.entries(zip.files)) if (entry.dir) delete zip.files[name];
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
