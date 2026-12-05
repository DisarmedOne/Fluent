// Uploads the recordings in src/renderer/audio to R2 (steelfable-downloads, under fluent-audio/), for the web version.
// Names are hashes of the text, so a file never changes: re-running skips what is already there.
// Keys come from D:\steelfable-secrets.txt. Run from D:\Fluent:  node build/upload-audio.mjs
import { readFileSync, readdirSync } from 'node:fs';
import https from 'node:https';
import { createRequire } from 'node:module';

const aws4 = createRequire(import.meta.url)('aws4');
const secret = (name) => readFileSync('D:/steelfable-secrets.txt', 'utf8').match(new RegExp(`^${name}\\s*[=:]\\s*(\\S+)`, 'm'))[1];
const credentials = { accessKeyId: secret('R2_ACCESS_KEY_ID'), secretAccessKey: secret('R2_SECRET_ACCESS_KEY') };
const host = new URL(secret('R2_ENDPOINT')).host;
const BUCKET = 'steelfable-downloads';
const DIR = 'src/renderer/audio/';

const send = (method, key, body) =>
  new Promise((resolve, reject) => {
    const opts = aws4.sign({ host, method, path: `/${BUCKET}/${key}`, service: 's3', region: 'auto', body, headers: body ? { 'content-type': 'audio/ogg', 'cache-control': 'public, max-age=31536000, immutable' } : {} }, credentials);
    const req = https.request(opts, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.end(body);
  });

const files = [];
for (const lang of readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isDirectory()))
  for (const f of readdirSync(DIR + lang.name).filter((n) => n.endsWith('.ogg'))) files.push(`${lang.name}/${f}`);

let done = 0, skipped = 0, failed = 0;
async function one(file) {
  const key = `fluent-audio/${file}`;
  for (let tries = 0; tries < 4; tries++) {
    try {
      if ((await send('HEAD', key)) === 200) return void skipped++;
      const code = await send('PUT', key, readFileSync(DIR + file));
      if (code === 200) return void done++;
    } catch {
      /* try again */
    }
  }
  failed++;
  console.log('failed', file);
}
let next = 0;
await Promise.all(Array.from({ length: 24 }, async () => {
  while (next < files.length) {
    const file = files[next++];
    await one(file);
    if ((done + skipped + failed) % 1000 === 0) console.log(`${done + skipped + failed}/${files.length}`);
  }
}));
console.log({ total: files.length, uploaded: done, skipped, failed });
