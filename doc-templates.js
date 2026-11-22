// Catalogue des documents types proposés à la génération (écran Administration du personnel → Génération de documents).
// Les modèles eux-mêmes (contenu du PDF) sont dans ged-api.mjs (DOC_TEMPLATES) ; ce fichier sert à l'affichage.
const employee = e => e && !['Freelance', 'Stage'].includes(e.type_contrat);
const salaried = e => e && e.type_contrat !== 'Freelance';

export const TEMPLATE_GROUPS = [
  ['Attestations', [
    ['attestation-emploi', 'Attestation d’emploi', 'Atteste que la personne fait partie des effectifs (version stage prévue).', salaried],
    ['attestation-salaire', 'Attestation de salaire', 'Indique le salaire brut mensuel et le temps de travail.', salaried],
    ['attestation-presence', 'Attestation de présence', 'Dates et horaires à compléter, motif de la demande.', salaried],
    ['attestation-mutuelle', 'Attestation d’affiliation à la mutuelle', 'Affiliation au contrat collectif de complémentaire santé.', employee],
    ['ordre-mission', 'Ordre de mission', 'Objet, lieu, dates et moyen de transport du déplacement.', () => true],
  ]],
  ['Embauche et contrat', [
    ['promesse-embauche', 'Promesse d’embauche', 'Poste, rémunération, temps de travail ; date de prise de poste à compléter.', employee],
    ['fin-periode-essai', 'Confirmation à l’issue de la période d’essai', 'Date de fin d’essai calculée selon la catégorie (2, 3 ou 4 mois).', employee],
    ['renouvellement-essai', 'Avenant de renouvellement de la période d’essai', 'Avec la mention d’accord exprès du salarié.', employee],
    ['avenant', 'Avenant au contrat (modèle vierge)', 'Objet, nouvelle rémunération et date d’effet à compléter.', employee],
    ['avenant-temps-partiel', 'Avenant de passage à temps partiel', 'Nouveau temps de travail, répartition des jours, date d’effet.', employee],
    ['avenant-teletravail', 'Avenant de télétravail', 'Jours, lieu, plages de disponibilité, réversibilité.', employee],
  ]],
  ['Entretiens et formation', [
    ['convocation-entretien-annuel', 'Convocation à l’entretien annuel', 'Invitation avec le manager, date et lieu à compléter.', employee],
    ['convocation-entretien-professionnel', 'Convocation à l’entretien professionnel', 'Rappel du cadre légal (tous les deux ans).', employee],
    ['attestation-formation', 'Attestation de formation', 'Intitulé, organisme, durée et habilitation obtenue.', () => true],
  ]],
  ['Discipline', [
    ['convocation', 'Convocation à entretien préalable (disciplinaire)', 'Article L1332-2 du Code du travail ; date, heure et lieu à compléter.', employee],
    ['avertissement', 'Notification d’avertissement', 'Faits reprochés à compléter ; lettre recommandée.', employee],
  ]],
  ['Fin de contrat', [
    ['fin-cdd', 'Information de fin de CDD', 'Échéance, indemnité de fin de contrat, documents remis. CDD uniquement.', e => e?.type_contrat === 'CDD'],
    ['attestation-fin-stage', 'Attestation de fin de stage', 'Durée effective et gratification. Stage uniquement.', e => e?.type_contrat === 'Stage'],
    ['convocation-rupture-conventionnelle', 'Convocation à un entretien de rupture conventionnelle', 'CDI uniquement.', e => e?.type_contrat === 'CDI'],
    ['certificat-travail', 'Certificat de travail', 'Dates d’emploi, poste occupé, portabilité de la mutuelle.', salaried],
    ['solde-tout-compte', 'Reçu pour solde de tout compte', 'Sommes versées à compléter, délai de dénonciation de six mois.', employee],
  ]],
];

export const TEMPLATES = TEMPLATE_GROUPS.flatMap(([group, list]) => list.map(([id, label, description, applies]) => ({ id, label, description, applies, group })));
export const templateLabel = id => TEMPLATES.find(t => t.id === id)?.label || 'Document';
