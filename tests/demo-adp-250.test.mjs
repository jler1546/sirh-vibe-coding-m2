import { canLogin, canReadDossier, population } from '../staff-policy.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { readFileSync } from 'node:fs';

// Nombre de profils de la démo : lignes du référentiel ADP (hors en-tête).
const ROSTER_SIZE = readFileSync(new URL('../data/adp-demo/collaborateurs.csv', import.meta.url), 'utf8').split(/\r?\n/).filter(Boolean).length - 1;

test('Recette ADP : démo sans mot de passe, 250 profils, changement de rôle, serveur redémarré', { timeout: 140000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'synapse-demo-250-'));
  let child;
  const files = [
    'package.json','self-profile.mjs','pdf-entretien.mjs','entretiens-labels.js','staff-policy.mjs','rgpd-policy.js','rgpd-pseudonym.mjs','dossier-fields.js','core-data.mjs','core-auth.mjs','supabase-auth.mjs','server-env.mjs','recette-env.mjs','device-verification.mjs','identity-onboarding.mjs','otp-mailer.mjs','account-activation.mjs','code-login.mjs','password-reset.mjs','support-requests.mjs','core-demo.mjs',
    'import-api.mjs', 'roster-build.mjs', 'shared-state.mjs', 'data-source.mjs', 'roster-store.mjs', 'settings-admin.mjs', 'preview-features.mjs','ged-api.mjs','ged-db.mjs','pdf-generator.mjs','adp-report-pdf.mjs',
    'alert-config.js','alert-common.js','alert-dates.js','alert-services.js','finContratAlertService.js','periodeEssaiAlertService.js','ancienneteAlertService.js','adp-rules.js','doc-templates.js','position-titles.js','adp-medical.mjs','adp-medical-export.mjs','import-report.mjs','xlsx-writer.js','server.mjs','audit-log.mjs','leave-import.mjs','entretiens-store.mjs','entretiens-db.mjs','entretiens-ged.mjs','ep-api.mjs','equality-index.js','hr-history.mjs','hr-rates.js','leave-api.mjs','leave-rules.js','leave-store.mjs','leave-db.mjs','position-recruitment.mjs','position-registry.mjs','position-vacancies.mjs','index.html','demo-session.js',
    'scripts/start-core.mjs','scripts/start-adp-demo.mjs','scripts/import-core-roster.mjs',
    'scripts/prepare-core-accounts.mjs','data/collaborateurs-test.csv',
    'data/adp-demo/collaborateurs.csv','data/adp-demo/visites.csv','data/demo-sirh-complet/43_core_identite_visuelle.csv',
  ];
  try {
    for (const file of files) {
      await mkdir(dirname(join(dir, file)), { recursive: true });
      await copyFile(new URL('../' + file, import.meta.url), join(dir, file));
    }
    await symlink(fileURLToPath(new URL('../node_modules', import.meta.url)), join(dir, 'node_modules'), 'dir');
    const socket = createServer();
    await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
    const port = socket.address().port;
    await new Promise(resolve => socket.close(resolve));
    const base = 'http://127.0.0.1:' + port;
    async function start() {
      child = spawn(process.execPath, ['scripts/start-adp-demo.mjs'], {
        cwd: dir, env: { ...process.env, SYNAPSE_PORT: String(port) }, stdio: ['ignore','pipe','pipe'],
      });
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Serveur ADP non démarré')), 65000);
        let output = '';
        let errors = '';
        child.stdout.on('data', chunk => {
          output += chunk.toString();
          if (output.includes('Synapse 360 :')) { clearTimeout(timer); resolve(); }
        });
        child.stderr.on('data', chunk => { errors += chunk.toString(); });
        child.once('error', error => { clearTimeout(timer); reject(error); });
        child.once('exit', code => { clearTimeout(timer); reject(Error('Serveur arrêté ' + code + ': ' + errors.slice(-400))); });
      });
    }
    async function stop() {
      const closing = child;
      child = null;
      closing.kill();
      await new Promise(resolve => closing.exitCode === null ? closing.once('exit', resolve) : resolve());
    }
    async function enter(role) {
      const response = await fetch(base + '/api/auth/demo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      assert.equal(response.status, 200);
      const cookie = response.headers.get('set-cookie')?.split(';')[0];
      assert.ok(cookie?.startsWith('synapse_session='));
      return cookie;
    }
    async function context(cookie, population = '') {
      const response = await fetch(base + '/api/core/context' + (population ? '?population=' + population : ''), { headers: { cookie } });
      return { response, data: response.ok ? await response.json() : null };
    }

    await start();
    const initial = await enter('RH_ADMIN');
    const rh = await context(initial, 'tous');
    assert.equal(rh.response.status, 200);
    assert.equal(rh.data.demo, true);
    assert.equal(rh.data.demoRosterCount, ROSTER_SIZE);
    assert.equal(rh.data.collaborateurs.length, ROSTER_SIZE);
    assert.equal(rh.data.role, 'RH_ADMIN');
    const targetsResponse=await fetch(base+'/api/auth/proxy/targets',{headers:{cookie:initial}});
    assert.equal(targetsResponse.status,200);
    const {targets}=await targetsResponse.json();
    const eligible=rh.data.collaborateurs.filter(person=>canLogin(person));
    assert.deepEqual(targets.map(p=>p.id).sort(),eligible.map(p=>p.id).sort());
    assert.deepEqual([...new Set(targets.map(p=>p.role))].sort(),['COLLABORATEUR','MANAGER','RH_ADMIN']);
    for(const target of targets){
      assert.deepEqual(Object.keys(target).sort(),['id','nom','poste','prenom','role','service']);
      const start=await fetch(base+'/api/auth/proxy/start',{method:'POST',headers:{cookie:initial,'Content-Type':'application/json'},body:JSON.stringify({targetId:target.id})});
      assert.equal(start.status,200,'Proxy '+target.id);
      const simulated=await context(initial);
      assert.equal(simulated.data.connectedUserId,target.id);assert.equal(simulated.data.role,target.role);
      assert.ok(simulated.data.proxy);
      const person=rh.data.collaborateurs.find(p=>p.id===target.id);
      const expected=population(rh.data.collaborateurs).filter(p=>canReadDossier(person,p,rh.data.collaborateurs));
      assert.deepEqual(simulated.data.collaborateurs.map(p=>p.id).sort(),expected.map(p=>p.id).sort());
      const write=await fetch(base+'/api/ged/upload',{method:'POST',headers:{cookie:initial,'Content-Type':'application/json'},body:'{}'});
      assert.equal(write.status,403,'Le proxy reste en lecture seule');
      assert.equal((await fetch(base+'/api/auth/proxy/stop',{method:'POST',headers:{cookie:initial}})).status,200);
      assert.equal((await context(initial)).data.connectedUserId,rh.data.connectedUserId);
    }

    const denied = await fetch(base + '/api/ged/generate', {
      method: 'POST', headers: { 'Content-Type': 'application/json', cookie: initial },
      body: JSON.stringify({ empId: '1001', modele: 'attestation-emploi' }),
    });
    assert.equal(denied.status, 403, 'Une démonstration sans mot de passe ne doit pas modifier la GED');

    for (const role of ['MANAGER','COLLABORATEUR','RH_ADMIN']) {
      const cookie = await enter(role);
      const ctx = await context(cookie);
      assert.equal(ctx.response.status, 200);
      assert.equal(ctx.data.role, role);
      assert.equal(ctx.data.demo, true);
      assert.equal(ctx.data.demoRosterCount, ROSTER_SIZE);
      if(role!=='RH_ADMIN')assert.equal((await fetch(base+'/api/auth/proxy/targets',{headers:{cookie}})).status,403);
    }

    await stop();
    await start();
    assert.equal((await context(initial)).response.status, 401, 'La session mémoire est effacée après redémarrage');
    const restored = await enter('RH_ADMIN');
    assert.equal((await context(restored, 'tous')).data.collaborateurs.length, ROSTER_SIZE);
    await stop();
  } finally {
    if (child) { child.kill(); await new Promise(resolve => child.exitCode === null ? child.once('exit', resolve) : resolve()); }
    await rm(dir, { recursive: true, force: true });
  }
});

