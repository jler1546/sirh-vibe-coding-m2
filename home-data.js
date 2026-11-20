// Accueil RH de démonstration : même référentiel que les dossiers et les API.
const localDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function buildHomeData(data, now = new Date()) {
  if (!Array.isArray(data?.collaborateurs)) throw new Error('Référentiel collaborateurs invalide');
  const today = localDate(now);
  const month = today.slice(0, 7);
  const status = employee => {
    if (!validDate(employee.date_embauche) || (employee.date_fin_contrat && !validDate(employee.date_fin_contrat))) return 'À vérifier';
    if (employee.date_embauche > today) return 'À venir';
    if (employee.date_fin_contrat && employee.date_fin_contrat < today) return 'Sorti';
    return 'Actif';
  };
  const employees = data.collaborateurs;
  return {
    loaded: employees.length,
    active: employees.filter(e => status(e) === 'Actif').length,
    activeEmployees: employees.filter(e => status(e) === 'Actif' && e.type_contrat !== 'Freelance').length,
    activeProviders: employees.filter(e => status(e) === 'Actif' && e.type_contrat === 'Freelance').length,
    joiners: employees.filter(e => validDate(e.date_embauche) && e.date_embauche.startsWith(month) && e.date_embauche <= today).length,
    preview: employees.slice(0, 4).map(e => ({
      id: e.id,
      initials: `${(e.prenom || '').slice(0, 1)}${(e.nom || '').slice(0, 1)}`,
      name: [e.prenom, e.nom].filter(Boolean).join(' ') || e.id,
      job: e.intitule_poste || 'À renseigner',
      department: data.services?.[e.code_service] || e.code_service || 'À renseigner',
      status: status(e)
    }))
  };
}

export function buildAbsenceBubbles(employee) {
  const balance = value => typeof value === 'number' && Number.isFinite(value)
    ? `${new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR', { maximumFractionDigits: 2 }).format(value)} jour${value === 1 ? '' : 's'}` : 'Non renseigné';
  return [
    { label: 'Congés payés', value: balance(employee?.solde_cp), tone: 'sage', icon: 'calendar' },
    { label: 'RTT', value: balance(employee?.solde_rtt), tone: 'mist', icon: 'calendar' },
    { label: 'Demandes d’absence', value: 'Consulter le module', tone: 'sand', icon: 'clock' },
    { label: 'Prochaine absence', value: 'Non disponible', tone: 'mist', icon: 'calendar' }
  ];
}
