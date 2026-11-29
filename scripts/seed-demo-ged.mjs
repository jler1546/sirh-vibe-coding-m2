// Remplit la GED de démonstration pour les profils de démo : bulletins, contrat, attestation,
// pièces d'embauche. Uniquement dans l'espace de démo isolé (jamais dans le référentiel versionné).
// Données fictives ; montants calculés à partir du fichier collaborateurs, sans le modifier.
import { access, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const { dataFile, runtimeDirectory } = await import('../core-data.mjs');
const { uploadDocument, changeDocStatut, confirmEmbaucheProvenance, generateDocument, listDocuments, recategorizeDocument, archiveSystemDocuments } = await import('../ged-api.mjs');
const { generatePdf } = await import('../pdf-generator.mjs');
const { civilToday } = await import('../adp-rules.js');

// v5 : dossiers des collaborateurs en place remplis aussi dans Bolt ; les dossiers vides ou incomplets sont ceux des nouveaux arrivants.
const marker = resolve(runtimeDirectory, 'ged-demo-ready-v5');
const done = await access(marker).then(() => true, () => false);
if (!done) {
  const { collaborateurs, services = {} } = JSON.parse(await readFile(dataFile, 'utf8'));
  const byId = new Map(collaborateurs.map(person => [person.id, person]));
  const rh = byId.get('1002') || collaborateurs.find(person => person.role === 'RH_ADMIN');
  // Profils de démo (Adam, Sophie, Laura) et profils mis en avant dans les captures et l'annuaire.
  const ids = ['1002', '1035', '1034', '1066', '1178', '1115', '1012', '1001', '1010', '1020', '1045', '1080'];
  const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
  const today = civilToday();
  const monthEnd = offset => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - offset + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
  const monthName = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const slug = text => text.replace(/[^\p{L}0-9]+/gu, '_');
  const sender = { type: 'sender', lines: ['Synapse Services SAS', 'Service des ressources humaines', '92000 Nanterre'] };

  let existingNames = new Set();
  async function add(person, { title, filename, category, space = 'internes', date, blocks }) {
    if (existingNames.has(filename)) return;
    const pdf = generatePdf({ title, blocks: [sender, { type: 'recipient', lines: [`${person.prenom} ${person.nom}`, person.intitule_poste || ''] }, ...blocks] });
    const result = await uploadDocument({ empId: person.id, filename, category, space, base64Content: pdf.toString('base64'), userId: rh.id, dateDocument: date > today ? today : date });
    if (!result.success) return;
    await changeDocStatut({ docId: result.doc.docId, statut: 'accepte', userId: rh.id });
    if (space === 'embauche') await confirmEmbaucheProvenance({ docId: result.doc.docId, userId: rh.id });
  }

  for (const id of ids) {
    const person = byId.get(id);
    if (!person || !rh || person.type_contrat === 'Freelance') continue;
    const existing = await listDocuments({ empId: person.id, userId: rh.id });
    existingNames = new Set((existing.documents || []).map(doc => doc.filename));
    // Version 2 → 3 : les pièces déjà déposées rejoignent les nouveaux types de documents.
    const moves = [[/^CV_/, 'CV et candidature'], [/^DPAE_/, 'DPAE et déclarations d’embauche'], [/^Extrait_DSN_/, 'DSN et déclarations sociales'],
      [/^Affiliation_mutuelle_/, 'Mutuelle et prévoyance'], [/^Fiche_de_poste_/, 'Fiche de poste']];
    for (const doc of existing.documents || []) {
      const target = moves.find(([pattern]) => pattern.test(doc.filename))?.[1];
      if (target && doc.category !== target) await recategorizeDocument({ docId: doc.docId, category: target, userId: rh.id });
    }
    const service = services[person.code_service] || person.code_service || '';
    const stage = person.type_contrat === 'Stage';
    const base = Number(person.salaire_brut_mensuel || 0) * Number(person.taux_temps_travail || 1);
    // Bulletins simplifiés des trois derniers mois (simulation pédagogique : cotisations forfaitaires).
    for (const offset of [1, 2, 3]) {
      const end = monthEnd(offset);
      if (end < String(person.date_embauche || '')) continue;
      const cotisations = stage ? 0 : base * 0.22;
      const mutuelle = stage ? 0 : 35;
      await add(person, {
        title: `BULLETIN DE PAIE SIMPLIFIÉ · ${monthName(end).toUpperCase()}`,
        filename: `Bulletin_${slug(monthName(end))}_${person.nom}_${person.prenom}.pdf`,
        category: 'Bulletins de paie', date: end,
        blocks: [
          { type: 'summary', rows: [
            ['Période', monthName(end)], ['Matricule', person.id], ['Service', service],
            [stage ? 'Gratification' : 'Salaire de base', euros.format(base)],
            ['Cotisations salariales', stage ? 'Non soumises' : `- ${euros.format(cotisations)}`],
            ['Mutuelle', stage ? 'Sans objet' : `- ${euros.format(mutuelle)}`],
            ['Net à payer', euros.format(base - cotisations - mutuelle)],
          ] },
          { type: 'paragraph', text: 'Simulation pédagogique : les taux de cotisation sont forfaitaires et ne reproduisent pas la législation.', muted: true },
        ],
      });
    }
    await add(person, {
      title: stage ? 'CONVENTION DE STAGE' : 'CONTRAT DE TRAVAIL',
      filename: `${stage ? 'Convention_de_stage' : 'Contrat_de_travail'}_${person.nom}_${person.prenom}.pdf`,
      category: 'Contrats et avenants', date: person.date_embauche,
      blocks: [
        { type: 'paragraph', text: stage
          ? `Convention de stage conclue entre Synapse Services SAS et ${person.prenom} ${person.nom}.`
          : `Contrat de travail conclu entre Synapse Services SAS et ${person.prenom} ${person.nom}.` },
        { type: 'summary', rows: [
          ['Poste', person.intitule_poste || ''], ['Service', service], ['Type de contrat', person.type_contrat || ''],
          ['Date de début', new Date(`${person.date_embauche}T00:00:00`).toLocaleDateString('fr-FR')],
          ['Date de fin', person.date_fin_contrat ? new Date(`${person.date_fin_contrat}T00:00:00`).toLocaleDateString('fr-FR') : 'Sans échéance'],
          ['Temps de travail', `${Math.round(Number(person.taux_temps_travail || 1) * 100)} %`],
          ['Classification', stage ? 'Sans objet (stage)' : person.classification || ''],
        ] },
        { type: 'paragraph', text: 'Exemplaire de démonstration : document fictif.', muted: true },
      ],
    });
    await add(person, {
      title: 'PIÈCE D’IDENTITÉ', filename: `Pièce_d’identité_${person.nom}_${person.prenom}.pdf`,
      category: 'Identité et droit au travail', space: 'embauche', date: person.date_embauche,
      blocks: [{ type: 'paragraph', text: 'Copie de démonstration : aucune pièce réelle n’est conservée dans Synapse 360.', muted: true }],
    });
    await add(person, {
      title: 'DIPLÔME', filename: `Diplôme_${person.nom}_${person.prenom}.pdf`,
      category: 'Diplômes et qualifications', space: 'embauche', date: person.date_embauche,
      blocks: [{ type: 'summary', rows: [['Niveau', person.niveau_formation || 'Non renseigné']] }, { type: 'paragraph', text: 'Copie de démonstration.', muted: true }],
    });
    const fr = iso => iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR') : 'Non renseignée';
    const skills = String(person.competences_cles || '').split('|').map(x => x.trim()).filter(Boolean);
    // CV professionnel (reprend le dossier, comme « Mon CV » dans Mon espace).
    await add(person, {
      title: `CV · ${person.prenom} ${person.nom}`.toUpperCase(), filename: `CV_${person.nom}_${person.prenom}.pdf`,
      category: 'CV et candidature', space: 'embauche', date: person.date_embauche,
      blocks: [
        { type: 'summary', rows: [['Poste actuel', person.intitule_poste || ''], ['Service', service], ['Dans l’entreprise depuis', fr(person.date_embauche)], ['Formation', person.niveau_formation || 'Non renseignée']] },
        { type: 'paragraph', text: 'Compétences clés', bold: true },
        { type: 'paragraph', text: skills.length ? skills.join(' · ') : 'À compléter dans Mon espace.' },
      ],
    });
    // Pièces classiques d'administration du personnel.
    await add(person, {
      title: 'DÉCLARATION PRÉALABLE À L’EMBAUCHE (DPAE)', filename: `DPAE_${person.nom}_${person.prenom}.pdf`,
      category: 'DPAE et déclarations d’embauche', date: person.date_embauche,
      blocks: [
        { type: 'paragraph', text: 'Accusé de réception de la déclaration préalable à l’embauche transmise à l’URSSAF (document de démonstration).' },
        { type: 'summary', rows: [['Salarié', `${person.prenom} ${person.nom}`], ['Date et heure d’embauche', `${fr(person.date_embauche)} à 09 h 00`], ['Type de contrat', person.type_contrat || ''], ['Numéro de déclaration', `DPAE-${person.id}-${String(person.date_embauche || '').replaceAll('-', '')}`]] },
      ],
    });
    if (!stage) await add(person, {
      title: `EXTRAIT DSN · ${monthName(monthEnd(1)).toUpperCase()}`, filename: `Extrait_DSN_${slug(monthName(monthEnd(1)))}_${person.nom}_${person.prenom}.pdf`,
      category: 'DSN et déclarations sociales', date: monthEnd(1),
      blocks: [
        { type: 'paragraph', text: 'Extrait individuel de la déclaration sociale nominative mensuelle (simulation pédagogique).' },
        { type: 'summary', rows: [['Période', monthName(monthEnd(1))], ['Matricule', person.id], ['Nature du contrat', person.type_contrat || ''], ['Rémunération brute', euros.format(base)], ['Statut de la déclaration', 'Déposée et acceptée']] },
      ],
    });
    if (!stage) await add(person, {
      title: 'AFFILIATION À LA MUTUELLE D’ENTREPRISE', filename: `Affiliation_mutuelle_${person.nom}_${person.prenom}.pdf`,
      category: 'Mutuelle et prévoyance', date: person.date_embauche,
      blocks: [{ type: 'paragraph', text: `${person.prenom} ${person.nom} est affilié(e) au contrat collectif de complémentaire santé de Synapse Services SAS depuis le ${fr(person.date_embauche)}.` }, { type: 'summary', rows: [['Formule', 'Base entreprise'], ['Part salariale', '35,00 € par mois'], ['Organisme', 'Mutuelle fictive de démonstration']] }],
    });
    await add(person, {
      title: 'FICHE DE POSTE', filename: `Fiche_de_poste_${person.nom}_${person.prenom}.pdf`,
      category: 'Fiche de poste', date: person.date_embauche,
      blocks: [{ type: 'summary', rows: [['Intitulé', person.intitule_poste || ''], ['Service', service], ['Rattachement', byId.get(person.id_manager) ? `${byId.get(person.id_manager).prenom} ${byId.get(person.id_manager).nom}` : 'Non renseigné'], ['Classification', stage ? 'Sans objet (stage)' : person.classification || '']] },
        { type: 'paragraph', text: 'Missions et compétences attendues : à compléter lors de l’entretien annuel.', muted: true }],
    });
    await add(person, {
      title: 'REGISTRE UNIQUE DU PERSONNEL · EXTRAIT', filename: `Registre_du_personnel_${person.nom}_${person.prenom}.pdf`,
      category: 'Autres documents internes', date: person.date_embauche,
      blocks: [{ type: 'summary', rows: [['Numéro d’ordre', person.id], ['Nom et prénom', `${person.nom} ${person.prenom}`], ['Emploi', person.intitule_poste || ''], ['Contrat', person.type_contrat || ''], ['Date d’entrée', fr(person.date_embauche)], ['Date de sortie', person.date_sortie ? fr(person.date_sortie) : '—']] }],
    });
    // Autres types de documents d'un dossier salarié (version 3).
    const hired = person.date_embauche || today;
    const plusMonths = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); const out = d.toISOString().slice(0, 10); return out > today ? today : out; };
    await add(person, {
      title: 'RELEVÉ D’IDENTITÉ BANCAIRE', filename: `RIB_${person.nom}_${person.prenom}.pdf`,
      category: 'Coordonnées bancaires (RIB)', space: 'embauche', date: hired,
      blocks: [{ type: 'summary', rows: [['Titulaire', `${person.prenom} ${person.nom}`], ['Banque', 'Banque fictive de démonstration'], ['IBAN', 'FR76 •••• •••• •••• •••• ••• (masqué)']] }, { type: 'paragraph', text: 'Document fictif : aucune coordonnée bancaire réelle.', muted: true }],
    });
    await add(person, {
      title: 'JUSTIFICATIF DE DOMICILE', filename: `Justificatif_de_domicile_${person.nom}_${person.prenom}.pdf`,
      category: 'État civil et domicile', space: 'embauche', date: hired,
      blocks: [{ type: 'paragraph', text: 'Copie de démonstration : aucune pièce réelle n’est conservée.', muted: true }],
    });
    await add(person, {
      title: 'RÈGLEMENT INTÉRIEUR ET CHARTE INFORMATIQUE · ACCUSÉ DE LECTURE', filename: `Reglement_interieur_signe_${person.nom}_${person.prenom}.pdf`,
      category: 'Règlement et chartes signés', date: hired,
      blocks: [{ type: 'paragraph', text: `${person.prenom} ${person.nom} reconnaît avoir pris connaissance du règlement intérieur et de la charte d’utilisation des outils numériques.` }],
    });
    await add(person, {
      title: 'AVIS DE LA MÉDECINE DU TRAVAIL', filename: `Avis_medecine_du_travail_${person.nom}_${person.prenom}.pdf`,
      category: 'Médecine du travail (avis)', date: plusMonths(hired, 2),
      blocks: [{ type: 'summary', rows: [['Type de visite', 'Visite d’information et de prévention'], ['Conclusion', 'Attestation de suivi délivrée'], ['Prochaine visite', 'Dans 5 ans au plus tard']] }, { type: 'paragraph', text: 'Aucune information médicale n’est transmise à l’employeur.', muted: true }],
    });
    await add(person, {
      title: 'ATTESTATION DE FORMATION', filename: `Attestation_formation_${person.nom}_${person.prenom}.pdf`,
      category: 'Formation et habilitations', date: plusMonths(hired, 6),
      blocks: [{ type: 'summary', rows: [['Formation', stage ? 'Accueil sécurité et outils internes' : 'Sauveteur secouriste du travail (SST)'], ['Durée', stage ? '3,5 heures' : '14 heures'], ['Organisme', 'Organisme fictif de démonstration']] }],
    });
    if (!stage) await add(person, {
      title: `RELEVÉ DES CONGÉS ET ABSENCES · ${String(today).slice(0, 4)}`, filename: `Releve_conges_${String(today).slice(0, 4)}_${person.nom}_${person.prenom}.pdf`,
      category: 'Temps, congés et absences', date: monthEnd(1),
      blocks: [{ type: 'summary', rows: [['Solde de congés payés', `${person.solde_cp ?? '—'} jours`], ['Solde de RTT', `${person.solde_rtt ?? '—'} jours`], ['Arrêtée au', new Date(`${monthEnd(1)}T00:00:00`).toLocaleDateString('fr-FR')]] }],
    });
    if (!stage) await add(person, {
      title: 'NOTICE PRÉVOYANCE ET ÉPARGNE SALARIALE', filename: `Notice_epargne_prevoyance_${person.nom}_${person.prenom}.pdf`,
      category: 'Épargne salariale et avantages', date: hired,
      blocks: [{ type: 'paragraph', text: 'Livret d’épargne salariale et notice du contrat de prévoyance remis au salarié (document de démonstration).' }],
    });
    if (!(existing.documents || []).some(doc => doc.generatedModele === 'attestation-emploi')) {
      await generateDocument({ empId: person.id, modele: 'attestation-emploi', userId: rh.id });
    }
  }
  // Tous les autres salariés en poste : dossier de base (pièces obligatoires), avec quelques manques réalistes
  // pour que le contrôle de complétude ait quelque chose à signaler. Un seul enregistrement (rapide).
  const { requiredDocuments } = await import('../adp-rules.js');
  const titles = { 'Identité et droit au travail': 'PIÈCE D’IDENTITÉ', 'Contrats et avenants': 'CONTRAT', 'Coordonnées bancaires (RIB)': 'RELEVÉ D’IDENTITÉ BANCAIRE',
    'Fiche de poste': 'FICHE DE POSTE', 'Médecine du travail (avis)': 'AVIS DE LA MÉDECINE DU TRAVAIL', 'DPAE et déclarations d’embauche': 'ACCUSÉ DE RÉCEPTION DPAE',
    'Mutuelle et prévoyance': 'AFFILIATION MUTUELLE' };
  const files = { 'Identité et droit au travail': 'Piece_d_identite', 'Contrats et avenants': 'Contrat', 'Coordonnées bancaires (RIB)': 'RIB', 'Fiche de poste': 'Fiche_de_poste',
    'Médecine du travail (avis)': 'Avis_medecine_du_travail', 'DPAE et déclarations d’embauche': 'DPAE', 'Mutuelle et prévoyance': 'Affiliation_mutuelle' };
  const items = [];
  const current = collaborateurs.filter(p => !ids.includes(p.id) && p.statut_collaborateur !== 'Ancien collaborateur' && p.statut_collaborateur !== 'SORTI' && !p.date_sortie);
  // Dans Bolt (application exécutée dans le navigateur), générer un PDF par pièce et par personne est trop lent :
  // on prépare un PDF fictif par type de pièce et on le réutilise. Ailleurs, chaque pièce porte le nom de la personne.
  const fast = Boolean(process.versions?.webcontainer) || process.env.SYNAPSE_FAST_DEMO_GED === '1';
  const sharedPdf = new Map();
  const pieceFor = (category, label) => { if (!sharedPdf.has(category)) sharedPdf.set(category, generatePdf({ title: titles[category] || label.toUpperCase(), blocks: [sender,
    { type: 'summary', rows: [['Pièce', label]] }, { type: 'paragraph', text: 'Document fictif de démonstration repris dans le dossier numérique.', muted: true }] })); return sharedPdf.get(category); };
  const dayMs = 86400000;
  for (const person of current) {
    const n = Number(String(person.id).replace(/\D/g, '')) || 0;
    const required = requiredDocuments(person);
    // Dossiers vides ou incomplets là où c’est réaliste : les nouveaux arrivants (collecte d’embauche en cours).
    // - arrivé depuis 45 jours au plus : dossier vide (collecte d’embauche en cours) ;
    // - de 46 à 60 jours : pièce d’identité et contrat seulement ;
    // - de 61 à 90 jours : il manque l’avis de la médecine du travail, et le RIB une fois sur deux ;
    // - au-delà : dossier complet, sauf l’avis de la médecine du travail pour 1 dossier sur 20 (visite à planifier).
    const days = person.date_embauche ? Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${person.date_embauche}T00:00:00Z`)) / dayMs) : 9999;
    if (days >= 0 && days <= 45) continue;
    const keep = days >= 0 && days <= 60 ? new Set(['Identité et droit au travail', 'Contrats et avenants']) : null;
    const skip = days >= 0 && days <= 90 ? new Set(['Médecine du travail (avis)', ...(n % 2 ? ['Coordonnées bancaires (RIB)'] : [])])
      : n % 20 === 7 ? new Set(['Médecine du travail (avis)']) : new Set();
    for (const [category, label] of required) {
      if (keep && !keep.has(category)) continue;
      if (skip.has(category)) continue;
      const date = person.date_embauche || today;
      items.push({ empId: person.id, category, sourceKey: `seed:${person.id}:${category}`, dateDocument: date > today ? today : date,
        filename: `${files[category] || 'Document'}_${person.nom}_${person.prenom}.pdf`.replace(/\s+/g, '_'), label: 'Reprise du dossier (démo)',
        buffer: fast ? () => pieceFor(category, label) : () => generatePdf({ title: titles[category] || label.toUpperCase(), blocks: [sender, { type: 'recipient', lines: [`${person.prenom} ${person.nom}`, person.intitule_poste || ''] },
          { type: 'summary', rows: [['Pièce', label], ['Matricule', person.id], ['Contrat', person.type_contrat || '']] },
          { type: 'paragraph', text: 'Document fictif de démonstration repris dans le dossier numérique.', muted: true }] }) });
    }
  }
  const filled = await archiveSystemDocuments(items, { label: 'Reprise du dossier (démo)' });
  if (filled.added) console.log(`GED de démonstration : ${filled.added} pièces de base ajoutées aux autres dossiers.`);
  await writeFile(marker, today + '\n', { flag: 'wx', mode: 0o600 });
  console.log('GED de démonstration remplie pour les profils de démo.');
}
