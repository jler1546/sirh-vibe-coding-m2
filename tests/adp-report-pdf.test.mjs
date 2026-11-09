import test from 'node:test';
import assert from 'node:assert/strict';
import { generateBiPdf } from '../adp-report-pdf.mjs';

test('le rapport BI est un PDF binaire avec une pagination',()=>{
  const today='2026-11-09';
  const people=[
    {id:'1001',date_embauche:'2007-11-01',date_naissance:'1983-01-10',code_service:'RH',type_contrat:'CDI',classification:'ETAM'},
    {id:'1002',date_embauche:'2025-01-01',date_naissance:'1995-01-10',code_service:'IT',type_contrat:'CDD',classification:'Cadre'}
  ];
  const buffer=generateBiPdf({people,services:{RH:'Ressources humaines',IT:'Informatique'},filters:{description:'Tous les contrats'},today});
  assert.ok(Buffer.isBuffer(buffer));
  assert.equal(buffer.subarray(0,5).toString('ascii'),'%PDF-');
  assert.ok(buffer.length>1500);
  assert.match(buffer.toString('latin1'),/xref\n0 \d+/);
});
