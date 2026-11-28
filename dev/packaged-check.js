// Starts the packaged app (dist/win-unpacked) with a throwaway data folder and checks it boots, loads every course
// and marks answers, over the DevTools protocol. Usage: node dev/packaged-check.js
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const exe = path.join(__dirname, '../dist/win-unpacked/Fluent.exe');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'fluent-packaged-'));
const port = 9334;
const app = spawn(exe, [`--user-data-dir=${data}`, `--remote-debugging-port=${port}`], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await wait(500);
    try {
      target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    } catch {}
  }
  if (!target) throw new Error('The app did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    pending.get(m.id)?.(m);
  };
  const send = (method, params) => new Promise((r) => {
    const n = ++id;
    pending.set(n, r);
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const run = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
  await wait(1500);
  const checks = {
    version: 'window.fluent.boot().then(r => r.data.version)',
    courses: 'window.fluent.courses().then(r => r.data.map(c => c.id + ":" + c.lessons + ":" + c.words).join(" "))',
    lesson: 'window.fluent.lesson("de-hello").then(r => r.data.steps.length)',
    accent: 'window.fluent.check("ich moechte einen kaffee", ["Ich möchte einen Kaffee."], "de", {}).then(r => r.data.verdict)',
    wrong: 'window.fluent.check("yo habla español", ["Yo hablo español."], "es", {}).then(r => r.data.verdict + ": " + r.data.note)',
    screen: 'document.querySelector("h1")?.textContent',
  };
  let failed = 0;
  for (const [name, expr] of Object.entries(checks)) {
    const v = await run(expr);
    if (v == null) failed++;
    console.log(`${v == null ? 'FAIL' : 'ok  '} ${name}: ${v}`);
  }
  ws.close();
  app.kill();
  setTimeout(() => fs.rmSync(data, { recursive: true, force: true }), 1500);
  process.exitCode = failed ? 1 : 0;
})().catch((e) => {
  console.error(e.message);
  app.kill();
  process.exit(1);
});
