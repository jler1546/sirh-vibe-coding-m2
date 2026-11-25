// gta-i18n.js — Traduction anglaise des écrans GTA (Temps & activités).
// Complète le dictionnaire commun i18n.js sans le modifier : il ne s'applique qu'aux
// pages views/*.html, lorsque l'utilisateur a choisi l'anglais dans le menu du compte
// (même réglage : localStorage « synapse-menu-language »).

const DICTIONARY = {
  // En-têtes, titres, sections
  'Temps & activités — Mon espace GTA — Synapse 360': 'Time & activities — My time — Synapse 360',
  'Temps et activités — Mon espace GTA — Synapse 360': 'Time and activities — My time — Synapse 360',
  'Temps et activités — Espace manager — Synapse 360': 'Time and activities — Manager area — Synapse 360',
  'Temps et activités — Supervision RH — Synapse 360': 'Time and activities — HR supervision — Synapse 360',
  'Temps, absences et télétravail': 'Time off, absences and remote work',
  'Planning et validation d’équipe': 'Team schedule and approvals',
  'Supervision GTA et historique des demandes': 'Time and absence supervision and request history',
  'Mes demandes et traçabilité': 'My requests and audit trail',
  'Registre des absences et historique des demandes': 'Absence register and request history',
  'Temps et activités': 'Time and activities',
  'Aucune demande en attente.': 'No pending request.',
  'Temps & activités — Espace manager — Synapse 360': 'Time & activities — Manager area — Synapse 360',
  'Temps & activités — Supervision RH — Synapse 360': 'Time & activities — HR supervision — Synapse 360',
  'Temps, absences & télétravail': 'Time off, absences & remote work',
  'Mes soldes, mes demandes et leur traçabilité.': 'My balances, my requests and their audit trail.',
  'Planning & validation d\'équipe': 'Team schedule & approvals',
  'Périmètre limité aux collaborateurs dont vous êtes le manager direct (id_manager).': 'Limited to employees who report directly to you (id_manager).',
  'Supervision GTA & historique des demandes': 'Time & absence supervision & request history',
  'Vue globale des absences de l\'entreprise, des validations RH et de la traçabilité.': 'Company-wide view of absences, HR approvals and audit trail.',
  'Déposer une demande d\'absence ou de télétravail': 'Submit an absence or remote-work request',
  'Mes demandes & traçabilité': 'My requests & audit trail',
  'Historique des 12 derniers mois et demandes en cours.': 'Last 12 months and open requests.',
  '12 derniers mois et demandes en cours.': 'Last 12 months and open requests.',
  'Demandes en attente de décision': 'Requests awaiting a decision',
  'Qui est absent cette semaine ?': 'Who is away this week?',
  'Absences du mois et soldes par collaborateur': 'Absences this month and balances per employee',
  'Jours ouvrés d\'absence validés sur le mois en cours (hors télétravail). Cliquez sur un nom pour voir son historique sur 12 mois.': 'Approved working days of absence this month (remote work excluded). Click a name to see the last 12 months.',
  'Demandes à traiter par les RH': 'Requests for HR to process',
  'Congés exceptionnels et absences non rémunérées après accord du manager, demandes des salariés dont vous êtes le manager direct ou sans manager, arrêts maladie à prendre en compte.': 'Special leave and unpaid absences after manager approval, requests from your direct reports or employees without a manager, and sick leave to acknowledge.',
  'Registre des absences & historique des demandes': 'Absence register & request history',
  'Historique de la demande': 'Request history', 'Historique': 'History',
  'Historique horodaté des actions': 'Time-stamped history of actions',
  // Boutons et liens
  '+ Nouvelle demande': '+ New request', 'Nouvelle demande': 'New request', 'Soumettre la demande': 'Submit request', 'Annuler': 'Cancel', 'Retour': 'Back', 'Fermer': 'Close',
 'Voir': 'View', 'Valider': 'Approve', 'Refuser': 'Decline',
  'Demander l\'annulation': 'Request cancellation', 'Accepter l\'annulation': 'Accept cancellation', 'Prendre connaissance': 'Acknowledge',
  'Ajouter le justificatif': 'Add supporting document', 'Marquer comme lues': 'Mark as read',
  'Mes propres demandes': 'My own requests', 'Planning des équipes': 'Team schedules',
  'Exporter l\'équipe (CSV)': 'Export team (CSV)', 'Exporter la sélection (CSV)': 'Export selection (CSV)',
  'Retour à mes demandes': 'Back to my requests', 'Retour à l\'espace manager': 'Back to manager area',
  'Retour à la supervision RH': 'Back to HR supervision', 'Retour à l\'accueil': 'Back to home',
  'Toutes les natures': 'All request kinds', 'Validation RH (après le manager)': 'HR approval (after manager)',
  'En tant que manager direct': 'As direct manager', 'Arrêt maladie à prendre en compte': 'Sick leave to acknowledge',
  'Toutes les échéances': 'Any start date', 'Déjà commencées': 'Already started', 'Débutent dans les 7 jours': 'Starting within 7 days',
  'Débutent dans les 30 jours': 'Starting within 30 days', 'Réinitialiser': 'Reset',
  'Aucune demande à traiter ne correspond aux filtres.': 'No request to process matches the filters.',
  'Rechercher un salarié à traiter': 'Search an employee to process', 'Filtrer par nature de la demande': 'Filter by request kind',
  'Filtrer les demandes à traiter par type': 'Filter requests to process by type', 'Filtrer les demandes à traiter par service': 'Filter requests to process by department',
  'Filtrer par échéance': 'Filter by start date',
  'Passées, en cours et à venir': 'Past, current and upcoming', 'Terminées': 'Finished', 'En cours aujourd\'hui': 'Ongoing today', 'À venir': 'Upcoming',
  'Tous les justificatifs': 'All documents', 'Justificatif joint': 'Document attached',
  'Tri : saisies les plus récentes': 'Sort: most recent first', 'Tri : date de début (récente → ancienne)': 'Sort: start date (newest → oldest)',
  'Tri : date de début (ancienne → récente)': 'Sort: start date (oldest → newest)', 'Tri : salarié (A → Z)': 'Sort: employee (A → Z)',
  'Filtrer par période de l\'absence': 'Filter by absence timing', 'Filtrer par justificatif': 'Filter by supporting document', 'Trier le registre': 'Sort the register',
  'Lignes par page': 'Rows per page', 'Nombre de lignes par page': 'Rows per page', 'Page précédente': 'Previous page', 'Page suivante': 'Next page',
  'Pagination du registre': 'Register pagination',
  'Mes compteurs à une autre date': 'My balances on another date', 'Compteurs au': 'Balances on', 'Aujourd\'hui': 'Today',
  'Date de consultation des compteurs': 'Balance date', 'Compteur': 'Balance', 'Acquisitions entre les deux dates': 'Leave earned between the two dates', 'Congés pris entre les deux dates': 'Leave taken between the two dates',
  'Déjà posés après cette date': 'Already booked after this date',
  'Calendrier de mon équipe': 'My team calendar', 'Semaine': 'Week', 'Mois': 'Month', 'Période précédente': 'Previous period',
  'Période suivante': 'Next period', 'Affichage du calendrier': 'Calendar view', 'Présence de mon équipe': 'My team\'s presence',
  'Présent sur site': 'On site', 'Présent en distanciel': 'Remote', 'Absent': 'Away', 'Jour férié': 'Public holiday',
  'Sur site': 'On site', 'Distanciel': 'Remote', '(moi)': '(me)',
  'Seule la présence est affichée : le motif d\'une absence n\'est jamais visible. Les demandes en attente de validation n\'apparaissent pas.': 'Only presence is shown: the reason for an absence is never visible. Requests awaiting approval are not shown.',
  'S': 'O', 'D': 'R', 'A': 'A', 'F': 'H', 'S½': 'O½', 'D½': 'R½', 'A½': 'A½',
  'Les soldes en haut de page déduisent déjà les congés validés à venir ; ici, ils ne sont déduits qu\'une fois la date passée (colonne « Déjà posés après cette date »).': 'The balances at the top of the page already deduct approved upcoming leave; here, leave is only deducted once its date has passed (“Already booked after this date” column).',
  'Mes demandes': 'My requests', 'Mes compteurs': 'My balances', 'Planning de l\'équipe': 'Team schedule', 'Temps & activités': 'Time & activities',
  'Qui est absent ?': 'Who is away?', 'Affichage du planning': 'Schedule view', 'Rechercher un collaborateur…': 'Search an employee…',
  'Rechercher un collaborateur': 'Search an employee', 'Rechercher un collaborateur dans le planning': 'Search an employee in the schedule',
  'Rechercher un collaborateur dans les soldes': 'Search an employee in the balances', 'Filtrer le planning par service': 'Filter the schedule by department',
  'Filtrer les soldes par service': 'Filter balances by department', 'Seulement les absents et le télétravail': 'Only absences and remote work',
  'Demande à valider': 'Request to approve', 'Aucun collaborateur ne correspond aux filtres.': 'No employee matches the filters.',
  'Aucune demande ne correspond aux filtres.': 'No request matches the filters.', 'Présent': 'Present',
  'Mal.': 'Sick', 'Exc.': 'Spec.', 'NR': 'UP', 'Aut.': 'Oth.', 'TT': 'RW',
  'Transmettre': 'Send', 'Confirmer le refus': 'Confirm decline', 'Déconnexion': 'Sign out',
  // Indicateurs
  'Solde congés payés': 'Paid leave balance', 'Solde RTT': 'RTT balance', 'Demandes en attente': 'Pending requests',
  'Télétravail (mois)': 'Remote work (month)', 'Plafond : 2 j / semaine': 'Limit: 2 d / week',
  'Demandes à traiter': 'Requests to process', 'Validation ou annulation': 'Approval or cancellation',
  'Absents cette semaine': 'Away this week', 'Solde CP moyen': 'Average paid leave balance', 'Solde RTT moyen': 'Average RTT balance',
  'Par collaborateur': 'Per employee', 'À traiter par les RH': 'For HR to process', 'Taux d\'absentéisme (mois)': 'Absenteeism rate (month)',
  'Soldes moyens': 'Average balances', 'En cours de validation': 'Awaiting approval', 'Aucune demande en cours': 'No open request',
  // Formulaire
  'Type de demande': 'Request type', 'Date de début': 'Start date', 'Date de fin': 'End date', 'À partir du': 'Starting',
  'Jusqu\'au': 'Until', 'Matin': 'Morning', 'Après-midi': 'Afternoon', 'Soir (après-midi inclus)': 'Evening (afternoon included)',
  'Midi (matin seulement)': 'Noon (morning only)', 'Durée calculée :': 'Calculated duration:', 'jour(s) ouvré(s)': 'working day(s)',
  '— week-ends et jours fériés exclus': '— weekends and public holidays excluded', 'Commentaire / motif': 'Comment / reason',
  'Précisez la raison de votre demande…': 'Explain the reason for your request…', 'Pièce jointe — justificatif': 'Attachment — supporting document',
  '(facultatif)': '(optional)', '(recommandé)': '(recommended)', '(obligatoire sous 48 h)': '(required within 48 h)',
  'Temps partiel :': 'Part-time:', 'vos congés sont décomptés comme pour un temps plein — tous les jours ouvrés de la période comptent (règle légale).': 'your leave is counted as for a full-time employee — every working day in the period counts (legal rule).',
  'Arrêt maladie :': 'Sick leave:', 'il est enregistré immédiatement et votre manager en prend connaissance (il ne le valide pas). S\'il tombe pendant des congés posés, les jours concernés vous sont recrédités.': 'it is recorded immediately and your manager acknowledges it (it is not approved). If it falls during booked leave, those days are credited back to you.',
  'Ce type de demande est validé par votre manager': 'This request type is approved by your manager', 'puis': 'then', 'par les RH.': 'by HR.',
  'Solde insuffisant :': 'Insufficient balance:', 'Formats acceptés : PDF, JPG, PNG — 5 Mo maximum.': 'Accepted formats: PDF, JPG, PNG — 5 MB maximum.',
  'Joignez votre avis d\'arrêt de travail maintenant ou ajoutez-le plus tard depuis « Mes demandes » (à transmettre sous 48 h). Formats acceptés : PDF, JPG, PNG — 5 Mo maximum.': 'Attach your sick note now or add it later from “My requests” (due within 48 h). Accepted formats: PDF, JPG, PNG — 5 MB maximum.',
  'Joignez si possible le justificatif (acte, attestation…). Formats acceptés : PDF, JPG, PNG — 5 Mo maximum.': 'Attach a supporting document if possible (certificate, statement…). Accepted formats: PDF, JPG, PNG — 5 MB maximum.',
  'Merci de saisir un motif.': 'Please enter a reason.',
  // Tableaux
  'Type': 'Type', 'Période': 'Period', 'Durée': 'Duration', 'Justificatif': 'Supporting document', 'Statut': 'Status', 'Actions': 'Actions',
  'Collaborateur': 'Employee', 'Salarié': 'Employee', 'Service': 'Department', 'Commentaire': 'Comment', 'Décision': 'Decision',
  'Avis manager': 'Manager opinion', 'Jours d\'absence (mois)': 'Days absent (month)', 'Solde CP': 'Paid leave', 'Imputation': 'Charged to',
  'Justificatif à fournir': 'Document required', 'Pris en compte': 'Acknowledged', 'Sans manager': 'No manager',
  'Vous êtes le manager direct': 'You are the direct manager', 'Présent': 'Present', 'Férié': 'Public holiday',
  'Collaborateur ': 'Employee', 'Type de demande ': 'Request type',
  'Chargement…': 'Loading…', 'Données indisponibles.': 'Data unavailable.', 'Aucune demande en attente. 🎉': 'No pending request. 🎉',
  'Aucune demande à traiter.': 'Nothing to process.', 'Aucun collaborateur rattaché.': 'No direct report.',
  'Aucune absence sur les 12 derniers mois.': 'No absence in the last 12 months.',
  'Aucune demande sur les 12 derniers mois. Utilisez « + Nouvelle demande ».': 'No request in the last 12 months. Use “+ New request”.',
  'Aucune demande ne correspond aux filtres.': 'No request matches the filters.', 'Aucune demande enregistrée pour le moment.': 'No request recorded yet.',
  'Rechercher un salarié…': 'Search an employee…', 'Tous les statuts': 'All statuses', 'Tous les types': 'All types', 'Tous les services': 'All departments',
  '12 derniers mois': 'Last 12 months', 'Tout l\'historique': 'Full history',
  // Légende du planning
  'Congés payés': 'Paid leave', 'Télétravail': 'Remote work', 'Maladie / autre absence': 'Sick / other absence', 'En attente de validation': 'Awaiting approval',
  'Présence sur site :': 'On-site presence:', 'Recommandation RH : conserver au moins 40 % de présence physique au bureau.': 'HR recommendation: keep at least 40% of the team on site.',
  // Types et statuts (leave-rules.js)
  'Congés payés (CP)': 'Paid leave (CP)', 'RTT': 'RTT', 'Arrêt maladie': 'Sick leave', 'Congé exceptionnel': 'Special leave',
  'Absence non rémunérée': 'Unpaid absence', 'Autre': 'Other',
  'En attente manager': 'Awaiting manager', 'En attente RH': 'Awaiting HR', 'Validée': 'Approved', 'Refusée': 'Declined',
  'Annulée': 'Cancelled', 'Demande d\'annulation': 'Cancellation requested', 'Enregistrée': 'Recorded',
  // Fenêtres
  'Type de demande': 'Request type', 'Motif collaborateur': 'Employee reason', 'Demander l\'annulation ': 'Request cancellation',
  'Motif de la demande d\'annulation (obligatoire)': 'Reason for the cancellation request (required)',
  'Motif du refus': 'Reason for declining', 'Motif du refus RH': 'HR reason for declining',
  'Expliquez votre décision au collaborateur (obligatoire)': 'Explain your decision to the employee (required)',
  'Motif communiqué au salarié (obligatoire)': 'Reason shared with the employee (required)',
  // Messages
  'Demande annulée.': 'Request cancelled.', 'Demande d\'annulation transmise.': 'Cancellation request sent.',
  'Justificatif ajouté et transmis à votre manager.': 'Document added and sent to your manager.',
  'Arrêt maladie enregistré.': 'Sick leave recorded.', 'Arrêt maladie enregistré — pensez à ajouter le justificatif sous 48 h.': 'Sick leave recorded — remember to add the sick note within 48 h.',
  'Demande transmise aux RH.': 'Request sent to HR.', 'Sans manager rattaché, votre demande est transmise directement aux RH.': 'With no manager assigned, your request goes straight to HR.',
  'Avis d\'arrêt de travail à transmettre sous 48 h': 'Sick note to be sent within 48 h',
  'Règle : 2 jours de télétravail maximum par semaine (1 jour si congés payés la même semaine)': 'Rule: up to 2 remote-work days per week (1 day if paid leave the same week)',
  'Le justificatif est obligatoire pour un arrêt maladie.': 'A supporting document is required for sick leave.',
  'La date de début ne peut pas être antérieure à aujourd\'hui. Pour une régularisation, contactez les RH.': 'The start date cannot be in the past. Contact HR for a retroactive correction.',
  'La date de fin doit être après la date de début.': 'The end date must be after the start date.',
  'La période sélectionnée ne contient aucun jour ouvré.': 'The selected period contains no working day.',
  'Format non accepté : choisissez un fichier PDF, JPG ou PNG.': 'Unsupported format: choose a PDF, JPG or PNG file.',
  'Un motif est obligatoire pour refuser.': 'A reason is required to decline.',
  'Un arrêt maladie ne se valide pas et ne se refuse pas : il se prend en compte.': 'Sick leave is neither approved nor declined: it is acknowledged.',
  'Le contenu du fichier ne correspond pas à son extension.': 'The file content does not match its extension.',
  'Mes soldes': 'My balances', 'Indicateurs de l\'équipe': 'Team indicators', 'Indicateurs globaux': 'Company indicators',
  'Présence de l\'équipe par jour': 'Team presence by day', 'Filtrer par statut': 'Filter by status', 'Filtrer par type': 'Filter by type',
  'Filtrer par service': 'Filter by department', 'Rechercher un salarié': 'Search an employee'
};

const WEEKDAYS = { lundi: 'Monday', mardi: 'Tuesday', mercredi: 'Wednesday', jeudi: 'Thursday', vendredi: 'Friday' };
const MONTHS = { janvier: 'January', février: 'February', mars: 'March', avril: 'April', mai: 'May', juin: 'June', juillet: 'July', août: 'August', septembre: 'September', octobre: 'October', novembre: 'November', décembre: 'December' };

// Textes dynamiques (chiffres, noms, dates).
// Périodes « 24/11/2026 au 25/11/2026 (après-midi) » et types de demande dans un texte.
const periodEn = text => String(text).replace(/(\d{2}\/\d{2}\/\d{4}) au (\d{2}\/\d{2}\/\d{4})/g, '$1 to $2')
  .replace(/\(après-midi\)/g, '(afternoon)').replace(/\(matin\)/g, '(morning)');
const typeEn = text => MESSAGES.get(normalize(text)) || text;

const PATTERNS = [
  // Notifications (leave-store.mjs)
  [/^Nouvelle demande de (.+?) : (.+?), (.+)$/, m => `New request from ${m[1]}: ${typeEn(m[2])}, ${periodEn(m[3])}`],
  [/^Arrêt maladie déclaré par (.+?) : (.+?)( — justificatif à fournir)?$/, m => `Sick leave reported by ${m[1]}: ${periodEn(m[2])}${m[3] ? ' — document required' : ''}`],
  [/^(.+?) a transmis le justificatif de sa demande \((.+?), (.+)\)\.$/, m => `${m[1]} sent the supporting document for their request (${typeEn(m[2])}, ${periodEn(m[3])}).`],
  [/^Demande de (.+?) à valider : (.+)$/, m => `Request from ${m[1]} to approve: ${typeEn(m[2])}`],
  [/^Demande d'annulation de (.+?) : (.+)$/, m => `Cancellation request from ${m[1]}: ${typeEn(m[2])}`],
  [/^Votre demande \((.+?)\) a été validée\.$/, m => `Your request (${typeEn(m[1])}) has been approved.`],
  [/^Votre demande \((.+?)\) a été validée par les RH\.$/, m => `Your request (${typeEn(m[1])}) has been approved by HR.`],
  [/^Votre demande \((.+?)\) a été refusée par votre manager\.$/, m => `Your request (${typeEn(m[1])}) has been declined by your manager.`],
  [/^Votre demande \((.+?)\) a été refusée par les RH\.$/, m => `Your request (${typeEn(m[1])}) has been declined by HR.`],
  [/^Votre arrêt maladie \((.+)\) a été pris en compte\.$/, m => `Your sick leave (${periodEn(m[1])}) has been acknowledged.`],
  [/^Votre demande d'annulation a été acceptée : le solde est recrédité\.$/, () => 'Your cancellation request was accepted: your balance has been credited back.'],
  [/^Votre demande d'annulation a été acceptée\.$/, () => 'Your cancellation request was accepted.'],
  [/^Votre demande d'annulation a été refusée\.$/, () => 'Your cancellation request was declined.'],
  [/^— (\d{2}\/\d{2}\/\d{4} \d{2}:\d{2})$/, m => `— ${m[1]}`],
  // Périodes affichées dans les tableaux
  [/^\d{2}\/\d{2}\/\d{4} au \d{2}\/\d{2}\/\d{4}.*$/, m => periodEn(m[0])],
  [/^\d{2}\/\d{2}\/\d{4} \((après-midi|matin)\)$/, m => periodEn(m[0])],
  [/^(.+) — (.+) ouvrés( \(dont (.+) recrédités pour arrêt maladie\))?$/, m => `${periodEn(m[1])} — ${m[2].replace(' j', ' d')} working days${m[3] ? ` (incl. ${m[4].replace(' j', ' d')} credited back for sick leave)` : ''}`],
  [/^(-?[\d,.]+) j$/, m => `${m[1].replace(',', '.')} d`],
  [/^(-?[\d,.]+) j CP$/, m => `${m[1].replace(',', '.')} d paid leave`],
  [/^(-?[\d,.]+) j RTT en moyenne$/, m => `${m[1].replace(',', '.')} d RTT on average`],
  [/^(-?[\d,.]+) j \/ sem\.$/, m => `${m[1].replace(',', '.')} d / week`],
  [/^(.+?) — mes soldes, mes demandes et leur traçabilité\.$/, m => `${m[1]} — my balances, my requests and their audit trail.`],
  [/^dont (.+) j en attente · (.+) j disponibles$/, m => `incl. ${m[1]} d pending · ${m[2]} d available`],
  [/^Solde de départ : (.+) j$/, m => `Opening balance: ${m[1]} d`],
  [/^(\d+) justificatifs? à fournir$/, m => `${m[1]} document(s) required`],
  [/^Votre demande sera transmise à (.+), votre manager\.$/, m => `Your request will be sent to ${m[1]}, your manager.`],
  [/^Demande transmise à (.+)\.$/, m => `Request sent to ${m[1]}.`],
  [/^sur (\d+) (collaborateurs?|salariés)$/, m => `out of ${m[1]} employees`],
  [/^(\d+) en attente chez les managers$/, m => `${m[1]} awaiting managers`],
  [/^(.+) j d'absence validés$/, m => `${m[1]} d of approved absence`],
  [/^([\d,.]+) %$/, m => `${m[1].replace(',', '.')}%`],
  [/^(\d+) demandes? affichées? sur (\d+) au total\.$/, m => `${m[1]} request(s) shown out of ${m[2]} in total.`],
  [/^(\d+) demandes? affichées? sur (\d+) à traiter\.$/, m => `${m[1]} request(s) shown out of ${m[2]} to process.`],
  [/^(\d+) notifications?$/, m => `${m[1]} notification(s)`],
  [/^Semaine du (.+) au (.+)$/, m => `Week of ${m[1]} to ${m[2]}`],
  [/^(lundi|mardi|mercredi|jeudi|vendredi) (\d{2}\/\d{2})$/, m => `${WEEKDAYS[m[1]]} ${m[2]}`],
  [/^Absences de (\S+) (\d{4}) et soldes par collaborateur$/, m => `Absences in ${MONTHS[m[1]] || m[1]} ${m[2]} and balances per employee`],
  [/^Historique des absences — (.+)$/, m => `Absence history — ${m[1]}`],
  [/^(.+) recrédité\(s\)$/, m => `${m[1]} credited back`],
  [/^Statut actuel : (.+)$/, m => `Current status: ${translate(m[1])}`],
  [/^(.+) — statut : (.+)\. Le collaborateur est notifié\.$/, m => `${m[1]} — status: ${translate(m[2])}. The employee has been notified.`],
  [/^(.+) — statut : (.+)\.$/, m => `${m[1]} — status: ${translate(m[2])}.`],
  [/^(?:⚠️ )?Dépasse (\d) j de télétravail cette semaine \((\d+) j demandés(, congés payés la même semaine)?\)$/, m => `Exceeds ${m[1]} remote-work days this week (${m[2]} d requested${m[3] ? ', paid leave the same week' : ''})`],
  [/^Solde CP : (.+) · Solde RTT : (.+?) · (.*)$/, m => `Paid leave: ${m[1].replace(' j', ' d')} · RTT: ${m[2].replace(' j', ' d')} · ${m[3]}`],
  [/^Lignes (\d+) à (\d+) sur (\d+)$/, m => `Rows ${m[1]} to ${m[2]} of ${m[3]}`],
  [/^(.+) \(en attente de validation\)$/, m => `${translate(m[1])} (awaiting approval)`],
  [/^Page (\d+) \/ (\d+)$/, m => `Page ${m[1]} of ${m[2]}`],
  [/^Lignes (\d+) à (\d+) sur (\d+) correspondant aux filtres \((\d+) au total\)\.$/, m => `Rows ${m[1]} to ${m[2]} of ${m[3]} matching the filters (${m[4]} in total).`],
  [/^0 demande correspondant aux filtres \((\d+) au total\)\.$/, m => `No request matches the filters (${m[1]} in total).`],
  [/^Solde au (\d{2}\/\d{2}\/\d{4})$/, m => `Balance on ${m[1]}`],
  [/^([+−]) ([\d,]+) j$/, m => `${m[1]} ${m[2].replace(',', '.')} d`],
  [/^Période de référence des congés : (\S+) – (\S+)\. Estimation à partir du solde au (\S+) : acquisition de 2,08 j de CP par mois complet \(25 j ouvrés par an\), moins les congés validés pris jusqu'à la date choisie\.( Stage : pas d'acquisition de congés payés\.)?$/,
    m => `Leave reference period: ${m[1]} – ${m[2]}. Estimate from the balance on ${m[3]}: 2.08 days of paid leave earned per full month (25 working days a year), minus approved leave taken up to the chosen date.${m[4] ? ' Internship: no paid leave earned.' : ''}`],
  [/^Période de référence des congés : (\S+) – (\S+)\. Reconstitution à partir du solde au (\S+) : les congés pris entre la date choisie et le (\S+) sont rendus, les acquisitions de cette période retirées\.( Stage : pas d'acquisition de congés payés\.)?$/,
    m => `Leave reference period: ${m[1]} – ${m[2]}. Rebuilt from the balance on ${m[3]}: leave taken between the chosen date and ${m[4]} is added back, leave earned in that period is removed.${m[5] ? ' Internship: no paid leave earned.' : ''}`],
  [/^Télétravail en (\S+) (\d{4}) : (.+) j \(validés ou en attente\)\.$/, m => `Remote work in ${MONTHS[m[1]] || m[1]} ${m[2]}: ${m[3].replace(',', '.')} d (approved or pending).`],
  [/^(Sur site|Distanciel|Absent) · (matin|après-midi)$/, m => `${{ 'Sur site': 'On site', Distanciel: 'Remote', Absent: 'Away' }[m[1]]} · ${m[2] === 'matin' ? 'morning' : 'afternoon'}`],
  [/^(.+) — (\d{2}\/\d{2}\/\d{4}) : (Sur site|Distanciel|Absent|Férié)(?: \((matin|après-midi)\))?$/, m => `${m[1]} — ${m[2]}: ${{ 'Sur site': 'On site', Distanciel: 'Remote', Absent: 'Away', 'Férié': 'Public holiday' }[m[3]]}${m[4] ? (m[4] === 'matin' ? ' (morning)' : ' (afternoon)') : ''}`],
  [/^Solde RTT moyen : (.+) j$/, m => `Average RTT: ${m[1].replace(',', '.')} d`],
  [/^Solde insuffisant : (.+)$/, m => `Insufficient balance: ${m[1]}`]
];

const normalize = text => String(text).replace(/[’‘]/g, '\'').replace(/\s+/g, ' ').trim();
const MESSAGES = new Map(Object.entries(DICTIONARY).map(([fr, en]) => [normalize(fr), en]));

export function translate(text) {
  const value = normalize(text);
  if (!value) return text;
  let out = MESSAGES.get(value);
  if (out === undefined) {
    for (const [pattern, build] of PATTERNS) { const m = value.match(pattern); if (m) { out = build(m); break; } }
  }
  if (out === undefined) return text;
  const lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0];
  return lead + out + trail;
}

function language() {
  try { return localStorage.getItem('synapse-menu-language') === 'en' ? 'en' : 'fr'; } catch { return 'fr'; }
}

if (language() === 'en' && typeof document !== 'undefined') {
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const apply = node => {
    if (node.nodeType === 3) {
      if (node.parentElement?.closest('script,style,textarea,.person')) return;
      const next = translate(node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
      return;
    }
    if (node.nodeType !== 1) return;
    for (const name of ATTRS) if (node.hasAttribute(name)) {
      const value = node.getAttribute(name), next = translate(value);
      if (next !== value) node.setAttribute(name, next);
    }
    node.childNodes.forEach(apply);
  };
  document.title = translate(document.title);
  const observer = new MutationObserver(records => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach(apply);
      else apply(r.target);
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  apply(document.body);
}
