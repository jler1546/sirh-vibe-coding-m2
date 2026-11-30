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
