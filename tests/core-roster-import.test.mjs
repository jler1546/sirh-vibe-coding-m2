import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseCSV } from '../import-api.mjs';

test('la validation Supabase accepte un roster enrichi de 251 personnes', async () => {
  const source = await readFile(new URL('../data/adp-demo/collaborateurs.csv', import.meta.url), 'utf8');
  const rows = parseCSV(source);
  const headers = rows[0];
  const extra = [...rows.at(-1)];
  const set = (name, value) => { extra[headers.indexOf(name)] = value; };
  set('id_collaborateur', '1251');
  set('matricule_paie', 'P1251');
  set('nom', 'TEST');
  set('prenom', 'Nadia');
  set('email', 'nadia.test@synapse360.fr');
  set('email_personnel', 'nadia.test@personnel.example');
  set('telephone_professionnel', '0100001251');
  set('telephone_personnel', '0600001251');
  const dir = await mkdtemp(join(tmpdir(), 'synapse-core-roster-'));
  const path = join(dir, 'collaborateurs.csv');
  try {
    await writeFile(path, [rows[0], ...rows.slice(1), extra].map(row => row.join(',')).join('\n'));
    const output = execFileSync(process.execPath, ['scripts/import-supabase-core.mjs', path], {
      cwd: new URL('..', import.meta.url),
      encoding: 'utf8'
    });
    assert.match(output, /"lignes": 251/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
