import test from 'node:test';
import assert from 'node:assert/strict';
import '../i18n.js';
const t=globalThis.SynapseI18n.translate;
test('anglais : écrans, formulaires, attributs et messages métier',()=>{
 for(const [fr,en] of [['Mot de passe','Password'],['Générer un document','Generate a document'],['Demander une correction','Request a correction'],['Importer un CSV','Import CSV'],['Pyramide des âges','Age distribution'],['Aucune visite pour cette sélection.','No appointments for this selection.']])assert.equal(t(fr,'en'),en);
 assert.equal(t('Import des collaborateurs — Étape 1 : fichier et mode','en'),'Employee import — Step 1: file and mode');
 assert.equal(t('Mon espace — Synapse 360','en'),'My space — Synapse 360');
 assert.equal(t('Erreur : Session expirée','en'),'Error: Session expired');
 assert.equal(t('  Date d’entrée  ','en'),'  Start date  ');
});
test('anglais : libellés dynamiques, pagination, années et mois',()=>{
 assert.equal(t('Photographie au 2026-11-10 · Tous les services','en'),'Snapshot as of 2026-11-10 · All departments');
 assert.equal(t('Page 2 sur 8','en'),'Page 2 of 8');
 assert.equal(t('Démo · 250 profils fictifs','en'),'Demo · 250 fictional profiles');
 assert.equal(t('6 ans et 2 mois','en'),'6 years and 2 months');
 assert.equal(t('30–34 ans','en'),'30–34 years');
 assert.equal(t('5 date(s) de naissance non renseignée(s)','en'),'5 missing date(s) of birth');
});
test('traduction : français inchangé et identités non réécrites',()=>{
 assert.equal(t('Générer un document','fr'),'Générer un document');
 for(const data of ['Thierry BARON','Élodie VAZIFEH','prenom.nom@entreprise.fr','Jean et Marie','1005','contrat-Thierry-BARON.pdf'])assert.equal(t(data,'en'),data);
 assert.equal(t('Afficher ou masquer le responsable de Élodie VAZIFEH','en'),'Show or hide the manager of Élodie VAZIFEH');
});
