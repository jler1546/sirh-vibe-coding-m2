// Remplit la GED de démonstration pour les profils de démo : bulletins, contrat, attestation,
// pièces d'embauche. Uniquement dans l'espace de démo isolé (jamais dans le référentiel versionné).
// Données fictives ; montants calculés à partir du fichier collaborateurs, sans le modifier.
import { access, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const { dataFile, runtimeDirectory } = await import('../core-data.mjs');
const { uploadDocument, changeDocStatut, confirmEmbaucheProvenance, generateDocument, listDocuments } = await import('../ged-api.mjs');
const { generatePdf } = await import('../pdf-generator.mjs');
const { civilToday } = await import('../adp-rules.js');

const marker = resolve(runtimeDirectory, 'ged-demo-ready');
const done = await access(marker).then(() => true, () => false);
if (!done) {
  const { collaborateurs, services = {} } = JSON.parse(await readFile(dataFile, 'utf8'));
  const byId = new Map(collaborateurs.map(person => [person.id, person]));
  const rh = byId.get('1002') || collaborateurs.find(person => person.role === 'RH_ADMIN');
  // Profils de démo (Adam, Sophie, Laura) et profils mis en avant dans les captures et l'annuaire.
  const ids = ['1002', '1035', '1034', '1066', '1178', '1115', '1012'];
  const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
  const today = civilToday();
  const monthEnd = offset => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - offset + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
  const monthName = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const slug = text => text.replace(/[^\p{L}0-9]+/gu, '_');
  const sender = { type: 'sender', lines: ['Synapse Services SAS', 'Service des ressources humaines', '92000 Nanterre'] };

  async function add(person, { title, filename, category, space = 'internes', date, blocks }) {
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
    if ((existing.documents || []).some(doc => doc.category === 'Bulletins de paie')) continue;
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
    if (!(existing.documents || []).some(doc => doc.generatedModele === 'attestation-emploi')) {
      await generateDocument({ empId: person.id, modele: 'attestation-emploi', userId: rh.id });
    }
  }
  await writeFile(marker, today + '\n', { flag: 'wx', mode: 0o600 });
  console.log('GED de démonstration remplie pour les profils de démo.');
}
