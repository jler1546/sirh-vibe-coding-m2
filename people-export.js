// Export Excel des personnes du périmètre filtré, avec choix des colonnes.
import { buildXlsx } from './xlsx-writer.js';
import { analyticsSex, completedYears, formatCivilDate } from './adp-rules.js';

const exitDate = p => p.date_sortie || (p.statut_collaborateur === 'Ancien collaborateur' ? p.date_fin_contrat : null);
const SEX = { femme: 'Femme', homme: 'Homme', inconnu: 'Non renseigné' };

// Colonnes proposées, regroupées ; `default` = cochée au premier export.
export const EXPORT_COLUMNS = [
  { group: 'Identité', key: 'id', label: 'Matricule', default: true, value: p => p.id },
  { group: 'Identité', key: 'nom', label: 'Nom', default: true, value: p => p.nom },
  { group: 'Identité', key: 'prenom', label: 'Prénom', default: true, value: p => p.prenom },
  { group: 'Identité', key: 'email', label: 'E-mail professionnel', default: true, value: p => p.email },
  { group: 'Identité', key: 'sexe', label: 'Sexe', value: p => SEX[analyticsSex(p)] },
  { group: 'Identité', key: 'naissance', label: 'Date de naissance', type: 'date', value: p => p.date_naissance },
  { group: 'Identité', key: 'age', label: 'Âge (ans)', type: 'number', value: (p, c) => completedYears(p.date_naissance, c.date) },
  { group: 'Poste et organisation', key: 'poste', label: 'Intitulé du poste', default: true, value: p => p.intitule_poste },
  { group: 'Poste et organisation', key: 'service', label: 'Service', default: true, value: (p, c) => c.services[p.code_service] || p.code_service },
  { group: 'Poste et organisation', key: 'equipe', label: 'Équipe', value: p => p.libelle_equipe },
  { group: 'Poste et organisation', key: 'entite', label: 'Entité juridique', value: p => p.entite_juridique },
  { group: 'Poste et organisation', key: 'etablissement', label: 'Établissement', value: p => p.libelle_etablissement || p.code_etablissement },
  { group: 'Poste et organisation', key: 'classification', label: 'Classification', value: p => p.classification },
  { group: 'Poste et organisation', key: 'manager', label: 'Manager', value: (p, c) => { const m = c.byId.get(p.id_manager); return m ? `${m.prenom} ${m.nom}` : ''; } },
  { group: 'Poste et organisation', key: 'manager_id', label: 'Matricule du manager', value: p => p.id_manager },
  { group: 'Poste et organisation', key: 'profil', label: 'Profil d’accès', value: p => ({ RH_ADMIN: 'RH', MANAGER: 'Manager', COLLABORATEUR: 'Collaborateur' }[p.role] || p.role) },
  { group: 'Contrat', key: 'statut', label: 'Statut', value: p => p.statut_collaborateur },
  { group: 'Contrat', key: 'contrat', label: 'Type de contrat', default: true, value: p => p.type_contrat },
  { group: 'Contrat', key: 'embauche', label: 'Date d’embauche', type: 'date', default: true, value: p => p.date_embauche },
  { group: 'Contrat', key: 'anciennete', label: 'Ancienneté (ans)', type: 'number', value: (p, c) => completedYears(p.date_embauche, exitDate(p) && exitDate(p) < c.date ? exitDate(p) : c.date) },
  { group: 'Contrat', key: 'fin_contrat', label: 'Date de fin de contrat', type: 'date', value: p => p.date_fin_contrat },
  { group: 'Contrat', key: 'sortie', label: 'Date de sortie', type: 'date', value: p => p.date_sortie },
  { group: 'Contrat', key: 'motif_sortie', label: 'Motif de sortie', value: p => p.motif_sortie },
  { group: 'Contrat', key: 'etp', label: 'Taux de temps de travail (ETP)', type: 'number', value: p => p.taux_temps_travail },
  { group: 'Rémunération', key: 'salaire', label: 'Salaire brut mensuel (€)', type: 'number', value: p => p.salaire_brut_mensuel },
  { group: 'Rémunération', key: 'salaire_annuel', label: 'Salaire brut annuel (€, ×12)', type: 'number', value: p => p.salaire_brut_mensuel == null ? null : Math.round(p.salaire_brut_mensuel * 12 * 100) / 100 },
  { group: 'Rémunération', key: 'honoraires', label: 'Honoraires mensuels (€)', type: 'number', value: p => p.honoraires_mensuels },
  { group: 'Temps', key: 'cp', label: 'Solde CP (jours)', type: 'number', value: p => p.solde_cp },
  { group: 'Temps', key: 'rtt', label: 'Solde RTT (jours)', type: 'number', value: p => p.solde_rtt },
  { group: 'Formation', key: 'formation', label: 'Niveau d’études', value: p => p.niveau_formation },
  { group: 'Formation', key: 'diplome', label: 'Diplôme', value: p => p.diplome },
  { group: 'Formation', key: 'competences', label: 'Compétences clés', value: p => String(p.competences_cles || '').split('|').filter(Boolean).join(', ') }
];

/** Construit le classeur : feuille « Collaborateurs » + feuille « Filtres ». */
export function buildPeopleWorkbook(people, keys, { services = {}, everyone = people, date, filters = [] }) {
  const columns = EXPORT_COLUMNS.filter(c => keys.includes(c.key));
  const context = { services, date, byId: new Map(everyone.map(p => [p.id, p])) };
  const rows = [...people].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'))
    .map(p => columns.map(c => { const v = c.value(p, context); return v === undefined ? null : v; }));
  return buildXlsx([
    { name: 'Collaborateurs', columns, rows },
    { name: 'Filtres', filter: false, columns: [{ label: 'Paramètre' }, { label: 'Valeur' }],
      rows: [['Exporté le', formatCivilDate(date)], ['Nombre de personnes', String(people.length)], ...filters] }
  ]);
}

/** Même contenu en CSV (séparateur « ; », dates jj/mm/aaaa, virgule décimale : lisible par Excel en français). */
export function buildPeopleCsv(people, keys, { services = {}, everyone = people, date }) {
  const columns = EXPORT_COLUMNS.filter(c => keys.includes(c.key));
  const context = { services, date, byId: new Map(everyone.map(p => [p.id, p])) };
  const cell = (column, value) => {
    if (value == null || value === '') return '';
    let text = column.type === 'date' ? formatCivilDate(value) : column.type === 'number' && typeof value === 'number' ? String(value).replace('.', ',') : String(value);
    // Éviter qu'un tableur interprète une cellule comme une formule.
    if (/^[=+\-@\t\r]/.test(text) && column.type !== 'number') text = "'" + text;
    return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const rows = [...people].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'))
    .map(p => columns.map(c => cell(c, c.value(p, context))).join(';'));
  return new Blob(['\ufeff' + [columns.map(c => cell({}, c.label)).join(';'), ...rows].join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
}

const STORAGE_KEY = 'synapse360.export.columns';
function savedKeys() {
  try { const keys = JSON.parse(localStorage.getItem(STORAGE_KEY)); if (Array.isArray(keys) && keys.length) return keys.filter(k => EXPORT_COLUMNS.some(c => c.key === k)); } catch {}
  return EXPORT_COLUMNS.filter(c => c.default).map(c => c.key);
}

/** Ouvre la fenêtre de choix des colonnes puis télécharge le fichier. */
/**
 * Trace l'export au journal des modifications avant le téléchargement (route /api/adp/export-log).
 * Seuls l'origine, la population, le format, le nombre de personnes et les colonnes sont envoyés.
 * Démonstration classique (lecture seule, données fictives) : l'export reste possible sans trace.
 */
export async function logPeopleExport({ source, population, format, keys, count, demo = false }) {
  const res = await fetch('/api/adp/export-log', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source, population, format, people: count, columns: keys }) }).catch(() => null);
  if (res?.ok) return { logged: true };
  if (demo && res?.status === 403) return { logged: false };
  const error = await res?.json().catch(() => ({}));
  throw new Error(`Export non réalisé : il n’a pas pu être enregistré dans le journal (${error?.error || (res ? `réponse du serveur : ${res.status}` : 'serveur injoignable')}). Réessayez.`);
}

export function openPeopleExport({ people, everyone, services, date, filters, filename, format = 'xlsx', onExport = null }) {
  document.querySelector('#people-export-dialog')?.remove();
  const escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const selected = new Set(savedKeys());
  const groups = [...new Set(EXPORT_COLUMNS.map(c => c.group))];
  const dialog = document.createElement('dialog');
  dialog.id = 'people-export-dialog'; dialog.className = 'bi-people-dialog people-export-dialog'; dialog.setAttribute('aria-labelledby', 'people-export-title');
  dialog.innerHTML = `<form method="dialog">
    <div class="bi-dialog-heading"><h2 id="people-export-title">Exporter la liste (${format === 'csv' ? 'CSV' : 'Excel'})</h2><button type="button" data-close aria-label="Fermer">×</button></div>
    <p class="muted small">${people.length} personne(s) correspondent aux filtres. Choisissez les colonnes à inclure ; votre choix est mémorisé sur ce navigateur.</p>
    <div class="people-export-groups">${groups.map(group => `<fieldset><legend>${escape(group)}</legend>${EXPORT_COLUMNS.filter(c => c.group === group).map(c => `<label><input type="checkbox" value="${c.key}"${selected.has(c.key) ? ' checked' : ''}> ${escape(c.label)}</label>`).join('')}</fieldset>`).join('')}</div>
    <p class="muted small people-export-note">Données personnelles : à conserver et partager dans le respect du RGPD.</p>
    <div class="people-export-actions"><button type="button" class="secondary" data-all>Tout cocher</button><button type="button" class="secondary" data-defaults>Colonnes par défaut</button><span></span><button type="button" class="secondary" data-close>Annuler</button><button type="submit" class="primary" data-export>Télécharger (.xlsx)</button></div>
    <p role="status" class="muted small"></p>
  </form>`;
  const boxes = [...dialog.querySelectorAll('input[type=checkbox]')], submit = dialog.querySelector('[data-export]'), status = dialog.querySelector('[role=status]');
  const sync = () => { const count = boxes.filter(b => b.checked).length; submit.disabled = !count || !people.length; status.textContent = people.length ? `${count} colonne(s) sélectionnée(s).` : 'Aucune personne ne correspond aux filtres.'; };
  boxes.forEach(b => b.addEventListener('change', sync));
  dialog.querySelector('[data-all]').onclick = () => { boxes.forEach(b => b.checked = true); sync(); };
  dialog.querySelector('[data-defaults]').onclick = () => { boxes.forEach(b => b.checked = Boolean(EXPORT_COLUMNS.find(c => c.key === b.value).default)); sync(); };
  dialog.querySelectorAll('[data-close]').forEach(b => b.onclick = () => dialog.close());
  dialog.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    const keys = boxes.filter(b => b.checked).map(b => b.value);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(keys)); } catch {}
    // Trace au journal avant de fabriquer le fichier : si elle échoue, rien n'est téléchargé.
    if (onExport) {
      submit.disabled = true; status.textContent = 'Enregistrement de l’export dans le journal…';
      try { await onExport({ format, keys, count: people.length }); }
      catch (error) { status.textContent = error.message; status.classList.add('people-export-error'); submit.disabled = false; return; }
    }
    const blob = format === 'csv' ? buildPeopleCsv(people, keys, { services, everyone, date }) : buildPeopleWorkbook(people, keys, { services, everyone, date, filters });
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = format === 'csv' ? filename.replace(/\.xlsx$/, '.csv') : filename; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    dialog.close();
  };
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog); sync(); dialog.showModal();
}
