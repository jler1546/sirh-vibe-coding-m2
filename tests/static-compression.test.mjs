import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';

process.env.VERCEL = '1';
const { handleRequest } = await import('../server.mjs');

function get(port, pathname, acceptEncoding) {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1',
      port,
      path: pathname,
      headers: acceptEncoding ? { 'Accept-Encoding': acceptEncoding } : {},
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('fichiers statiques : gzip négocié et contenu décompressé identique', async () => {
  const server = createServer(handleRequest);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    for (const pathname of ['/styles.css', '/core-rh.js']) {
      const [compressed, plain] = await Promise.all([
        get(port, pathname, 'gzip'),
        get(port, pathname, 'gzip;q=0'),
      ]);
      const original = await readFile(new URL(`..${pathname}`, import.meta.url));

      assert.equal(compressed.headers['content-encoding'], 'gzip');
      assert.match(compressed.headers.vary || '', /Accept-Encoding/i);
      assert.deepEqual(gunzipSync(compressed.body), original);
      assert.equal(plain.headers['content-encoding'], undefined);
      assert.deepEqual(plain.body, original);
      assert.ok(compressed.body.length < original.length / 2);
    }
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
