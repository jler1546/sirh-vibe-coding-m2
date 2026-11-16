// Vérification complète des données : tous les contrôles de l'onglet « Qualité des données »
// + contrôles complémentaires (historiques, fichiers de démo, cohérence CSV / référentiel).
// Usage : npm run verifier:donnees [-- chemin/vers/.core-roster.json]
// Lecture seule : aucun fichier n'est modifié.
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { buildAdpAnalytics, QUALITY_CHECKS, POSITION_CHECKS, positionQuality, civilToday, isCivilDate, completedYears } from '../adp-rules.js';
import { parseCSV } from '../import-api.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const today = civilToday();

async function findRoster() {
  if (process.argv[2]) return process.argv[2];
  const candidates = [];
  const sandbox = join(root, 'data/.sandbox-demo');
  if (existsSync(sandbox)) for (const dir of readdirSync(sandbox)) candidates.push(join(sandbox, dir, '.core-roster.json'));
  candidates.push(join(root, 'data/.adp-demo/.core-roster.json'), join(root, 'data/.core-roster.json'));
  const found = [];
  for (const file of candidates) if (existsSync(file)) found.push([file, (await stat(file)).mtimeMs]);
  if (!found.length) throw new Error('Aucun référentiel trouvé : lancez d’abord « npm run dev » (ou indiquez le chemin du fichier .core-roster.json).');
  return found.sort((a, b) => b[1] - a[1])[0][0];
}
const readCsv = async file => {
  if (!existsSync(file)) return null;
  const [headers = [], ...rows] = parseCSV((await readFile(file, 'utf8')).replace(/^﻿/, ''));
  return rows.filter(r => r.some(Boolean)).map(r => Object.fromEntries(headers.map((h, i) => [h, (r[i] || '').trim()])));
};
const name = p => p ? `${p.prenom} ${p.nom} (${p.id}, ${p.intitule_poste || 'poste non renseigné'})` : '—';
const report = [];
const section = title => report.push(`\n## ${title}`);
const line = (label, items, level = 'à vérifier') => {
  report.push(`- [${items.length ? level : 'ok'}] ${label} : ${items.length}`);
  for (const item of items.slice(0, 15)) report.push(`    · ${item}`);
  if (items.length > 15) report.push(`    · … et ${items.length - 15} autre(s)`);
};

const rosterFile = await findRoster();
const { collaborateurs: people = [], services = {} } = JSON.parse(await readFile(rosterFile, 'utf8'));
const byId = new Map(people.map(p => [p.id, p]));
const isFormer = p => ['Ancien collaborateur', 'SORTI'].includes(p.statut_collaborateur);
const active = people.filter(p => !isFormer(p));
report.push(`# Vérification des données — ${today}`, `Référentiel : ${rosterFile.replace(root, '')} · ${people.length} fiches (${active.length} actives)`);

// 1. Contrôles de l'onglet « Qualité des données » (même moteur que l'application).
const summary = buildAdpAnalytics(active, services, today, people);
for (const category of [...new Set(QUALITY_CHECKS.map(c => c.category))]) {
  section(`Qualité des données — ${category}`);
  for (const check of QUALITY_CHECKS.filter(c => c.category === category))
    line(check.label, summary.qualityPeople[check.key].map(id => name(byId.get(id))), check.level === 'erreur' ? 'erreur' : 'à vérifier');
}
for (const warning of summary.classificationWarnings) report.push(`- [à vérifier] Référentiel : ${warning}`);

// 2. Positions (même moteur que l'application).
section('Qualité des données — Positions');
const positionsFile = join(dirname(rosterFile), '.positions.json');
const registry = existsSync(positionsFile) ? JSON.parse(await readFile(positionsFile, 'utf8')) : null;
if (!registry) report.push('- [non vérifié] Aucun référentiel de positions enregistré à côté du référentiel des personnes.');
else {
  const issues = positionQuality(registry.positions, people);
  for (const check of POSITION_CHECKS) line(check.label, issues[check.key].map(id => { const pos = registry.positions.find(p => p.id === id); return `${pos.id} ${pos.title}`; }));
  const placed = new Set(registry.positions.flatMap(p => p.occupantIds));
  line('Collaborateurs actifs sans position', active.filter(p => !placed.has(p.id)).map(name), 'erreur');
  line('Positions occupées par un collaborateur inconnu ou parti', registry.positions.flatMap(p => p.occupantIds.filter(id => !byId.get(id) || isFormer(byId.get(id))).map(id => `${p.id} ${p.title} ← ${id}`)));
  line('Positions dont la position supérieure n’existe pas', registry.positions.filter(p => p.parentId && !registry.positions.some(x => x.id === p.parentId)).map(p => `${p.id} ${p.title} → ${p.parentId}`), 'erreur');
}

// 3. Contrôles complémentaires : référentiel.
section('Contrôles complémentaires — Référentiel');
line('Services sans libellé', [...new Set(people.map(p => p.code_service))].filter(code => code && !services[code]), 'à vérifier');
line('Identifiants en double', people.map(p => p.id).filter((id, i, list) => list.indexOf(id) !== i), 'erreur');
line('Managers formant une boucle hiérarchique', people.filter(p => { const seen = new Set(); let c = p; while (c?.id_manager) { if (seen.has(c.id)) return true; seen.add(c.id); c = byId.get(c.id_manager); } return false; }).map(name), 'erreur');
line('Plus de 70 ans encore actifs', active.filter(p => (completedYears(p.date_naissance, today) ?? 0) > 70).map(name));
line('Embauches dans le futur avec statut actif', active.filter(p => isCivilDate(p.date_embauche) && p.date_embauche > today).map(p => `${name(p)} — ${p.date_embauche}`));
line('Sortis sans motif de sortie', people.filter(p => isFormer(p) && !p.motif_sortie).map(name));
const source = await readCsv(join(root, 'data/adp-demo/collaborateurs.csv'));
if (source && process.env.SYNAPSE_SKIP_SOURCE !== '1') {
  const sourceIds = new Set(source.map(r => r.id_collaborateur));
  line('Fiches du référentiel absentes du CSV de démo', people.filter(p => !sourceIds.has(p.id)).map(name));
  line('Lignes du CSV de démo absentes du référentiel', [...sourceIds].filter(id => !byId.has(id)));
}

// 4. Contrôles complémentaires : historiques (absences, index égalité).
section('Contrôles complémentaires — Historiques');
const relative = (date, days) => isCivilDate(date) ? date : days !== undefined && days !== '' ? new Date(Date.parse(today + 'T12:00:00Z') - Number(days) * 86400000).toISOString().slice(0, 10) : null;
const absences = (await readCsv(join(root, 'data/adp-demo/absences.csv')) || []).map(a => ({ ...a, start: relative(a.date_debut, a.debut_jours_avant_aujourdhui), end: relative(a.date_fin, a.fin_jours_avant_aujourdhui) }));
line('Absences d’un collaborateur inconnu', absences.filter(a => !byId.has(a.id_collaborateur)).map(a => `${a.id_collaborateur} ${a.motif}`), 'erreur');
line('Absences avant l’embauche ou après la sortie', absences.filter(a => { const p = byId.get(a.id_collaborateur); const exit = p?.date_sortie || (p && isFormer(p) ? p.date_fin_contrat : null); return p && (a.start < p.date_embauche || (exit && a.end > exit)); }).map(a => `${name(byId.get(a.id_collaborateur))} : ${a.motif} ${a.start} → ${a.end}`), 'erreur');
const overlaps = [];
for (const [id, list] of Object.entries(Object.groupBy(absences, a => a.id_collaborateur))) {
  const sorted = list.sort((a, b) => a.start.localeCompare(b.start));
  for (let i = 1; i < sorted.length; i++) if (sorted[i].start <= sorted[i - 1].end) overlaps.push(`${name(byId.get(id))} : ${sorted[i - 1].start}→${sorted[i - 1].end} et ${sorted[i].start}→${sorted[i].end}`);
}
line('Absences qui se chevauchent pour une même personne', overlaps, 'erreur');
line('Absences de motif inconnu', absences.filter(a => !['MALADIE', 'ACCIDENT_TRAVAIL', 'MALADIE_PRO', 'ABSENCE_INJUSTIFIEE'].includes(a.motif)).map(a => `${a.id_collaborateur} ${a.motif}`), 'erreur');
const events = (await readCsv(join(root, 'data/adp-demo/egalite-professionnelle.csv')) || []).map(e => ({ ...e, date: relative(e.date_evenement, e.jours_avant_aujourdhui) }));
line('Événements égalité d’un collaborateur inconnu', events.filter(e => !byId.has(e.id_collaborateur)).map(e => `${e.id_collaborateur} ${e.evenement}`), 'erreur');
line('Retours de congé maternité pour une personne non déclarée femme', events.filter(e => e.evenement === 'RETOUR_MATERNITE' && byId.get(e.id_collaborateur)?.sexe !== 'Femme').map(e => name(byId.get(e.id_collaborateur))), 'erreur');
line('Augmentations ou promotions avant l’embauche', events.filter(e => { const p = byId.get(e.id_collaborateur); return p && e.date < p.date_embauche; }).map(e => `${name(byId.get(e.id_collaborateur))} : ${e.evenement} ${e.date}`), 'erreur');

// 5. Contrôles complémentaires : fichiers de démo des autres modules.
section('Contrôles complémentaires — Fichiers de démo des autres modules');
const demoDir = join(root, 'data/demo-sirh-complet');
for (const file of existsSync(demoDir) ? readdirSync(demoDir).filter(f => f.endsWith('.csv')).sort() : []) {
  const rows = await readCsv(join(demoDir, file));
  const columns = Object.keys(rows[0] || {}).filter(c => /^id_(collaborateur|valideur|auteur)$/.test(c));
  if (!columns.length) continue;
  const unknown = rows.flatMap(r => columns.filter(c => r[c] && !byId.has(r[c])).map(c => `${c}=${r[c]}`));
  const formers = rows.flatMap(r => columns.filter(c => r[c] && byId.get(r[c]) && isFormer(byId.get(r[c])) && /date|semaine/.test(Object.keys(r).join()) && Object.entries(r).some(([k, v]) => /^(date|semaine_debut)$/.test(k) && v > (byId.get(r[c]).date_sortie || '9999'))).map(c => `${c}=${r[c]}`));
  line(`${file} : identifiants inconnus`, [...new Set(unknown)], 'erreur');
  if (formers.length) line(`${file} : activité après la sortie`, [...new Set(formers)], 'erreur');
}

// Cohérence métier des fichiers de démo avec le référentiel actuel (organisation et temps de travail).
const demo = async file => existsSync(join(demoDir, file)) ? await readCsv(join(demoDir, file)) : [];
const serviceCodes = new Set(people.map(p => p.code_service).filter(Boolean));
const WEEKDAYS = ['DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM'];
const worksOn = (p, day) => !p?.jours_travailles || p.jours_travailles.split('|').includes(WEEKDAYS[new Date(day + 'T12:00:00Z').getUTCDay()]);
for (const file of ['33_gta_feuilles_temps.csv', '35_frais_notes.csv']) {
  const rows = await demo(file);
  line(`${file} : valideur différent du manager actuel`, rows.filter(r => { const p = byId.get(r.id_collaborateur); return r.id_valideur && p?.id_manager && r.id_valideur !== p.id_manager; })
    .map(r => `${name(byId.get(r.id_collaborateur))} : valideur ${r.id_valideur}, manager ${byId.get(r.id_collaborateur).id_manager}`), 'à vérifier');
}
line('36_frais_lignes.csv : centre de coût inconnu (code service inexistant)', (await demo('36_frais_lignes.csv')).filter(r => r.centre_cout && !serviceCodes.has(r.centre_cout)).map(r => `${r.id_ligne} ${r.centre_cout}`), 'erreur');
line('32_gta_pointages.csv : pointage un jour non travaillé', (await demo('32_gta_pointages.csv')).filter(r => !worksOn(byId.get(r.id_collaborateur), r.date)).map(r => `${name(byId.get(r.id_collaborateur))} ${r.date}`), 'à vérifier');
line('32_gta_pointages.csv : pointage d’un cadre au forfait jours ou d’un dirigeant', (await demo('32_gta_pointages.csv')).filter(r => ['FORFAIT_JOURS', 'DIRECTION'].includes(byId.get(r.id_collaborateur)?.regime_temps_travail)).map(r => `${name(byId.get(r.id_collaborateur))} ${r.date}`), 'à vérifier');
line('34_gta_lignes_temps.csv : heures saisies un jour non travaillé', (await demo('34_gta_lignes_temps.csv')).filter(r => !worksOn(byId.get(r.id_collaborateur), r.date)).map(r => `${name(byId.get(r.id_collaborateur))} ${r.date}`), 'à vérifier');

const errors = report.filter(l => l.startsWith('- [erreur]')).length, warnings = report.filter(l => l.startsWith('- [à vérifier]')).length;
report.splice(2, 0, `Bilan : ${errors} contrôle(s) en erreur · ${warnings} contrôle(s) à vérifier · ${summary.quality.issuePeople} fiche(s) signalée(s) dans Qualité des données.`);
console.log(report.join('\n'));
