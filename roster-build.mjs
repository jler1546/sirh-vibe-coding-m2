// Construction du référentiel des collaborateurs (même résultat que l'import du fichier CSV).
// Utilisé par scripts/import-core-roster.mjs (fichier CSV) et par supabase-roster.mjs (lecture Supabase),
// pour que les écrans voient exactement les mêmes fiches quelle que soit la source.
import { DOSSIER_FIELDS } from './dossier-fields.js';
import { isFormer, validatePersonnel } from './staff-policy.mjs';
import { COLUMN_NAMES } from './import-api.mjs';

const roles = new Set(['COLLABORATEUR', 'MANAGER', 'RH_ADMIN']);
const aliases = { id_collaborateur: 'id', profil_acces: 'role', niveau_classification: 'classification' };
const dateFields = new Set(DOSSIER_FIELDS.filter(f => f.type === 'date').map(f => f.csv));
const numericFields = new Set(DOSSIER_FIELDS.filter(f => f.type === 'number').map(f => f.csv));
const EXTRA_FIELDS = ['code_direction', 'libelle_direction', 'libelle_service', 'coefficient_interne_simule',
  'regime_temps_travail', 'heures_hebdomadaires_contractuelles', 'forfait_jours_annuel', 'eligible_rtt',
  'date_fin_alternance', 'date_fin_periode_essai_simulee'];
const serviceLabels = {
  RH: 'Ressources humaines', IT: 'Informatique', COMPTA: 'Comptabilité', VENTES: 'Ventes',
  LOG: 'Logistique', MKT: 'Marketing', JUR: 'Juridique', DIR: 'Direction', ACHAT: 'Achats'
};

function parseDate(value) {
  let iso = value;
  const french = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (french) {
    const [, day, month, year] = french;
    iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  if (/^\d{5}$/.test(value)) iso = new Date(Date.UTC(1899, 11, 30) + Number(value) * 86400000).toISOString().slice(0, 10);
  const date = new Date(iso + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    throw new Error('Date invalide.');
  }
  return iso;
}

function normalize(field, value) {
  if (!value) return null;
  if (dateFields.has(field)) return parseDate(value);
  if (numericFields.has(field)) {
    const number = Number(value.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
    if (!Number.isFinite(number)) throw new Error(`Valeur numérique invalide dans ${field}.`);
    return number;
  }
  return value;
}

/**
 * headers / rows : en-têtes et lignes au format du fichier collaborateurs (CSV).
 * visualById : identité visuelle par identifiant (structure juridique, équipe, avatar).
 * previousById : fiches déjà connues (photo, documents, visites conservés).
 * tolerant : en lecture Supabase, signale (warn) au lieu de bloquer tout le référentiel.
 */
export function buildRoster({ headers, rows, visualById = new Map(), previousById = new Map(), tolerant = false, warn = () => {} }) {
  const fail = message => { if (tolerant) warn(message); else throw new Error(message); };
  if (!headers || new Set(headers).size !== headers.length || ['id_collaborateur','nom','prenom','date_embauche','type_contrat','code_service','intitule_poste'].some(name => !headers.includes(name))) {
    throw new Error('Le CSV ne contient pas les colonnes obligatoires attendues.');
  }
  // En lecture Supabase (tolerant), une fiche sans sexe — par exemple anonymisée (RGPD) — est signalée
  // sans bloquer tout le référentiel (sinon plus personne ne peut se connecter). Le CSV source reste strict.
  if (headers.includes('sexe') && rows.some(row => !['HOMME','FEMME'].includes((row[headers.indexOf('sexe')] || '').trim().toUpperCase()))) {
    fail('Le CSV enrichi doit renseigner le sexe fictif (HOMME/FEMME) pour chaque profil.');
  }
  const collaborateurs = rows.filter(row => row.some(Boolean)).map((row, i) => {
    try {
      const record = Object.fromEntries(headers.map((header, index) => [header, (row[index] || '').trim()]));
      const status = record.statut_collaborateur === 'PRESENT' ? 'Courant'
        : record.statut_collaborateur === 'SORTI' ? 'Ancien collaborateur'
        : record.statut_collaborateur;
      const normalized = {
        ...record,
        sexe: record.sexe?.toUpperCase() === 'FEMME' ? 'Femme' : record.sexe?.toUpperCase() === 'HOMME' ? 'Homme' : record.sexe,
        categorie_personnel: record.categorie_personnel || (record.type_contrat === 'Freelance' ? 'Prestataire' : 'Personnel salarié / formation'),
        statut_collaborateur: status,
        // Contrat terminé (date de fin dépassée) : compte inactif par défaut, même si la fiche n'est pas encore passée en SORTI.
        compte_actif: record.compte_actif || (isFormer({ statut_collaborateur: status, date_fin_contrat: normalize('date_fin_contrat', record.date_fin_contrat) }) ? 'Non'
          : status === 'Courant' ? 'Oui' : '')
      };
      const emp = Object.fromEntries(COLUMN_NAMES.map(field => [aliases[field] || field, normalize(field, normalized[field])]));
      if (!/^[a-z0-9_-]+$/i.test(emp.id || '') || !roles.has(emp.role) || !emp.prenom || !emp.nom || !emp.code_service) {
        throw new Error('Identifiant, profil, nom, prénom ou service invalide.');
      }
      const errors=validatePersonnel(emp);
      if(errors.length)throw new Error(errors.join(' '));
      const visual = visualById.get(emp.id);
      return {
        ...emp,
        entite_juridique: visual?.libelle_entite_juridique || null,
        code_entite_juridique: visual?.code_entite_juridique || null,
        code_equipe: visual?.code_equipe || null,
        libelle_equipe: visual?.libelle_equipe || null,
        avatar_initiales: visual?.avatar_initiales || `${(emp.prenom || '')[0] || ''}${(emp.nom || '')[0] || ''}`,
        avatar_couleur: visual?.avatar_couleur || null,
        date_sortie: normalized.date_sortie ? parseDate(normalized.date_sortie) : null,
        motif_sortie: normalized.motif_sortie || null,
        telephone_professionnel: normalized.telephone_professionnel || null,
        niveau_grille_interne: normalized.niveau_grille_interne || null,
        // Organisation et temps de travail : utilisés par les contrôles de qualité des données.
        ...Object.fromEntries(EXTRA_FIELDS.map(field => [field, normalize(field, normalized[field])])),
        email: emp.email || null,
        photo: null, photoMime: null, documents: [],
        date_derniere_visite_medicale: null, type_visite_medicale: 'embauche',
        ...Object.fromEntries(['photo','photoMime','documents','date_derniere_visite_medicale','type_visite_medicale','echeances_regularisees'].filter(key=>Object.hasOwn(previousById.get(emp.id)||{},key)).map(key=>[key,previousById.get(emp.id)[key]]))
      };
    } catch (error) {
      // Lecture Supabase : une fiche incomplète (ex. compte de test) est signalée sans bloquer tout le référentiel.
      if (tolerant) { warn(`Fiche ${row[headers.indexOf('id_collaborateur')] || i + 2} ignorée : ${error.message}`); return null; }
      throw new Error(`Ligne ${i + 2} : ${error.message}`);
    }
  }).filter(Boolean);
  const ids = new Set(collaborateurs.map(emp => emp.id));
  const emails = collaborateurs.map(emp=>emp.email).filter(Boolean);
  if (!ids.size || ids.size !== collaborateurs.length || new Set(emails).size !== emails.length) {
    fail('Le référentiel est vide ou contient des doublons.');
  }
  for (const id of visualById.keys()) {
    if (!ids.has(id)) fail('Le fichier identité visuelle référence un collaborateur inconnu : ' + id + '.');
  }
  if (collaborateurs.some(emp => emp.id_manager && (!ids.has(emp.id_manager) || emp.id_manager === emp.id))) {
    fail('Le référentiel contient un rattachement manager invalide.');
  }
  for(const person of collaborateurs){
    const seen=new Set();let current=person;
    while(current){if(seen.has(current.id))fail('Cycle hiérarchique dans le référentiel.');seen.add(current.id);current=collaborateurs.find(emp=>emp.id===current.id_manager);}
  }
  if (!collaborateurs.some(emp => emp.role === 'RH_ADMIN')) fail('Un compte RH_ADMIN est nécessaire.');
  // Libellés : ceux du fichier (libelle_service, libelle_direction), sinon la table par défaut, sinon le code.
  const labelOf = (code, field) => collaborateurs.find(emp => emp[code.field] === code.value && emp[field])?.[field];
  const services = Object.fromEntries([...new Set(collaborateurs.map(emp => emp.code_service))]
    .map(code => [code, labelOf({ field: 'code_service', value: code }, 'libelle_service') || (Object.hasOwn(serviceLabels, code) ? serviceLabels[code] : code)]));
  const directions = Object.fromEntries([...new Set(collaborateurs.map(emp => emp.code_direction).filter(Boolean))]
    .map(code => [code, labelOf({ field: 'code_direction', value: code }, 'libelle_direction') || code]));
    return { services, directions, collaborateurs };
}
