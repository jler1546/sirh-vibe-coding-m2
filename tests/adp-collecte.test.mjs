// Lot 3 · ADP : formats Word / Excel, dépôt par le salarié pendant une collecte, relance tracée.
// Référentiel fictif isolé hors du projet : les variables sont posées AVANT tout import.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { deflateRawSync } from 'node:zlib';

process.env.SYNAPSE_SANDBOX_MODE = '1';
process.env.SYNAPSE_SANDBOX_ID = `test-collecte-${process.pid}`;
process.env.SYNAPSE_SANDBOX_OUTSIDE_PROJECT = '1';
const { dataFile, storageDirectory, runtimeDirectory } = await import('../core-data.mjs');
const ged = await import('../ged-api.mjs');

// Archive ZIP minimale (en-têtes locaux suffisants pour la vérification de signature).
function zip(entries) {
  const parts = entries.map(([name, text]) => {
    const body = deflateRawSync(Buffer.from(text));
    const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(Buffer.byteLength(name), 26);
    return Buffer.concat([head, Buffer.from(name), body]);
  });
  return Buffer.concat(parts);
}
const docx = zip([['[Content_Types].xml', '<Types/>'], ['word/document.xml', '<w:document/>']]);
const xlsx = zip([['[Content_Types].xml', '<Types/>'], ['xl/workbook.xml', '<workbook/>']]);
const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
const b64 = buffer => buffer.toString('base64');
const iso = days => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

test('GED : formats Word et Excel acceptés, contenu vérifié', () => {
  assert.ok(ged.ALLOWED_EXTENSIONS.includes('.docx') && ged.ALLOWED_EXTENSIONS.includes('.xlsx'));
  assert.equal(ged.mimeOf('.docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.equal(ged.mimeOf('.XLSX'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  assert.equal(ged.mimeOf('.exe'), 'application/octet-stream');
});

test('Collecte : dépôt par le salarié, relance et visibilité', async () => {
  assert.ok(!storageDirectory.includes('/data/'), 'le test doit écrire hors du projet');
  await mkdir(dirname(dataFile), { recursive: true });
  await mkdir(runtimeDirectory, { recursive: true });
  await writeFile(dataFile, JSON.stringify({ services: {}, collaborateurs: [
    { id: '10', prenom: 'Adam', nom: 'BERNARD', role: 'RH_ADMIN', date_embauche: iso(3000), statut_collaborateur: 'PRESENT', compte_actif: 'Oui' },
    { id: '20', prenom: 'Sarah', nom: 'LAMBERT', role: 'COLLABORATEUR', date_embauche: iso(30), statut_collaborateur: 'PRESENT', compte_actif: 'Oui' },
    { id: '30', prenom: 'Laura', nom: 'FONTAINE', role: 'COLLABORATEUR', date_embauche: iso(900), statut_collaborateur: 'PRESENT', compte_actif: 'Oui' },
  ] }));
  try {
    const upload = (userId, extra) => ged.uploadDocument({ empId: '20', userId, filename: 'RIB.docx', category: 'Coordonnées bancaires (RIB)', space: 'embauche', base64Content: b64(docx), ...extra });
    // Sans collecte ouverte, le salarié ne dépose rien.
    assert.equal((await upload('20')).code, 403);
    assert.equal((await ged.remindCollecte({ empId: '20', userId: '10' })).code, 409);
    assert.equal((await ged.openCollecte({ empId: '20', userId: '10', piecesDemandees: ['Coordonnées bancaires (RIB)'] })).success, true);
    // Un collègue ne dépose pas dans le dossier d'un autre ; une pièce non demandée est refusée.
    assert.equal((await upload('30')).code, 403);
    assert.equal((await upload('20', { category: 'CV et candidature', filename: 'CV.pdf', base64Content: b64(pdf) })).code, 403);
    assert.equal((await upload('20', { space: 'internes', category: 'Contrats et avenants' })).code, 403);
    // Faux Word (contenu PDF) : refusé ; vrai Word : accepté, à vérifier par les RH, non visible d'office.
    assert.equal((await upload('20', { base64Content: b64(pdf) })).code, 400);
    const ok = await upload('20');
    assert.equal(ok.success, true);
    assert.equal(ok.doc.statut, 'a_verifier');
    assert.equal(ok.doc.origine, 'collaborateur');
    // Excel déposé par le RH.
    const sheet = await ged.uploadDocument({ empId: '20', userId: '10', filename: 'Suivi.xlsx', category: 'Contrats et avenants', space: 'internes', base64Content: b64(xlsx) });
    assert.equal(sheet.success, true);
    // Relance : RH seulement, tracée, pas deux fois dans l'heure.
    assert.equal((await ged.remindCollecte({ empId: '20', userId: '20' })).code, 403);
    const reminded = await ged.remindCollecte({ empId: '20', userId: '10' });
    assert.equal(reminded.collecte.relances.length, 1);
    assert.equal(reminded.collecte.relances[0].byName, 'Adam BERNARD');
    assert.equal((await ged.remindCollecte({ empId: '20', userId: '10' })).code, 409);
    // Le salarié voit sa collecte et la relance.
    assert.equal((await ged.getCollecte({ empId: '20', userId: '20' })).collecte.relances.length, 1);
    // Visibilité : jamais pour une pièce médicale.
    const medical = await ged.uploadDocument({ empId: '20', userId: '10', filename: 'Arret.pdf', category: 'Justificatifs médicaux', space: 'internes', base64Content: b64(pdf) });
    if (medical.success) assert.equal((await ged.changeDocVisibility({ docId: medical.doc.docId, visible: true, userId: '10' })).code, 409);
    assert.equal((await ged.changeDocVisibility({ docId: ok.doc.docId, visible: true, userId: '10' })).success, true);
  } finally {
    await rm(storageDirectory, { recursive: true, force: true });
  }
});

test('Collecte : état suivi après rechargement, acceptation et remplacement avec motif', async () => {
  await mkdir(dirname(dataFile), { recursive: true });
  await mkdir(runtimeDirectory, { recursive: true });
  await writeFile(dataFile, JSON.stringify({ services: {}, collaborateurs: [
    { id: '10', prenom: 'Adam', nom: 'BERNARD', role: 'RH_ADMIN', date_embauche: iso(3000), statut_collaborateur: 'PRESENT', compte_actif: 'Oui' },
    { id: '20', prenom: 'Sarah', nom: 'LAMBERT', role: 'COLLABORATEUR', date_embauche: iso(30), statut_collaborateur: 'PRESENT', compte_actif: 'Oui' },
    { id: '30', prenom: 'Laura', nom: 'FONTAINE', role: 'COLLABORATEUR', date_embauche: iso(900), statut_collaborateur: 'PRESENT', compte_actif: 'Oui' },
  ] }));
  const RIB = 'Coordonnées bancaires (RIB)', ID = 'Identité et droit au travail';
  const piece = async category => (await ged.getCollecte({ empId: '20', userId: '20' })).collecte.pieces.find(p => p.category === category);
  const upload = (filename = 'RIB.pdf') => ged.uploadDocument({ empId: '20', userId: '20', filename, category: RIB, space: 'embauche', base64Content: b64(pdf) });
  try {
    await ged.openCollecte({ empId: '20', userId: '10', piecesDemandees: [RIB, ID] });
    assert.deepEqual((await ged.getCollecte({ empId: '20', userId: '20' })).collecte.pieces.map(p => p.statut), ['manquante', 'manquante']);
    // Dépôt : « Déposée · en vérification », retrouvé au rechargement (nouvelle lecture du serveur).
    const first = await upload();
    assert.equal(first.success, true);
    const deposited = await piece(RIB);
    assert.equal(deposited.statut, 'a_verifier');
    assert.equal(deposited.filename, 'RIB.pdf');
    // La pièce reste invisible dans la liste du salarié (règles de visibilité inchangées).
    assert.equal((await ged.listDocuments({ empId: '20', userId: '20' })).documents.length, 0);
    // Pas de second dépôt tant que la pièce est en vérification.
    assert.equal((await upload('RIB-bis.pdf')).code, 409);
    // Un collègue ne lit pas la collecte d'un autre ; seul le RH revoit une pièce.
    assert.equal((await ged.getCollecte({ empId: '20', userId: '30' })).code, 403);
    assert.equal((await ged.changeDocStatut({ docId: first.doc.docId, statut: 'accepte', userId: '20' })).code, 403);
    // Remplacement : motif obligatoire, visible du salarié.
    assert.equal((await ged.changeDocStatut({ docId: first.doc.docId, statut: 'a_remplacer', userId: '10' })).code, 400);
    assert.equal((await ged.changeDocStatut({ docId: first.doc.docId, statut: 'a_remplacer', motif: '  ', userId: '10' })).code, 400);
    assert.equal((await ged.changeDocStatut({ docId: first.doc.docId, statut: 'a_remplacer', motif: 'RIB illisible, merci de le scanner en couleur.', userId: '10' })).success, true);
    const toReplace = await piece(RIB);
    assert.equal(toReplace.statut, 'a_remplacer');
    assert.equal(toReplace.motif, 'RIB illisible, merci de le scanner en couleur.');
    // Le pending RH ne contient plus la pièce ; le nouveau dépôt la remplace (même document, version conservée).
    assert.ok(!(await ged.dossierCompleteness({ userId: '10' })).pending.some(p => p.docId === first.doc.docId));
    const second = await upload('RIB-couleur.pdf');
    assert.equal(second.replaced, true);
    assert.equal(second.doc.docId, first.doc.docId);
    assert.equal(second.doc.versions.length, 1);
    assert.equal(second.doc.versions[0].statut, 'a_remplacer');
    assert.equal(second.doc.versions[0].motif, 'RIB illisible, merci de le scanner en couleur.');
    const again = await piece(RIB);
    assert.equal(again.statut, 'a_verifier');
    assert.equal(again.filename, 'RIB-couleur.pdf');
    assert.equal(again.motif, undefined);
    const pending = (await ged.dossierCompleteness({ userId: '10' })).pending.find(p => p.docId === first.doc.docId);
    assert.equal(pending.origine, 'collaborateur');
    assert.equal(pending.versions, 1);
    // Acceptation : la pièce sort de la file, le salarié voit « Acceptée », la visibilité ne change pas.
    const accepted = await ged.changeDocStatut({ docId: first.doc.docId, statut: 'accepte', userId: '10' });
    assert.equal(accepted.doc.visible, false);
    assert.equal((await piece(RIB)).statut, 'accepte');
    assert.ok(!(await ged.dossierCompleteness({ userId: '10' })).pending.some(p => p.docId === first.doc.docId));
    assert.equal((await upload('RIB-3.pdf')).code, 409);
    assert.equal((await piece(ID)).statut, 'manquante');
    assert.deepEqual(accepted.doc.revues.map(r => r.statut), ['a_remplacer', 'accepte']);
  } finally {
    await rm(storageDirectory, { recursive: true, force: true });
  }
});
