// Lot 2 · Annuaire : widgets (actualités, événements, nouveaux arrivants), messages de bienvenue
// et changement de profil démo qui reste sur la page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseCsv, visibleForRole, WELCOME_MAX } from '../directory-portal.mjs';
import { changeTypeOf } from '../audit-log.mjs';

test('Portail : lecture CSV (guillemets, virgules et accents)', () => {
  const rows = parseCsv('﻿id,titre,resume\nA1,"Bienvenue, nouveaux arrivants","Dit ""bonjour"""\nA2,Café RH,Texte\n');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].titre, 'Bienvenue, nouveaux arrivants');
  assert.equal(rows[0].resume, 'Dit "bonjour"');
  assert.equal(rows[1].titre, 'Café RH');
});

test('Portail : audience des actualités et des événements', () => {
  assert.equal(visibleForRole('TOUS', 'COLLABORATEUR'), true);
  assert.equal(visibleForRole('RH', 'COLLABORATEUR'), false);
  assert.equal(visibleForRole('RH', 'MANAGER'), false);
  assert.equal(visibleForRole('RH', 'RH_ADMIN'), true);
  assert.equal(visibleForRole('MANAGERS', 'MANAGER'), true);
  assert.equal(visibleForRole('', 'COLLABORATEUR'), true);
});

test('Portail : les fichiers de démonstration sont lisibles et bien formés', async () => {
  const news = parseCsv(await readFile(new URL('../data/demo-sirh-complet/38_portail_actualites.csv', import.meta.url), 'utf8'));
  const events = parseCsv(await readFile(new URL('../data/demo-sirh-complet/40_portail_evenements.csv', import.meta.url), 'utf8'));
  assert.ok(news.length >= 3 && news.every(item => item.id_actualite && item.titre && /^\d{4}-\d{2}-\d{2}$/.test(item.date_publication)));
  assert.ok(events.length >= 3 && events.every(item => item.id_evenement && /^\d{4}-\d{2}-\d{2}$/.test(item.date_evenement) && /^\d{2}:\d{2}$/.test(item.heure)));
});

test('Message de bienvenue : limite partagée et tracé dans le journal', () => {
  assert.equal(WELCOME_MAX, 280);
  assert.equal(changeTypeOf('POST', '/api/directory/welcome')?.key, 'welcome-message');
  assert.equal(changeTypeOf('POST', '/api/directory/portal'), null);
});
