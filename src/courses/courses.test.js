const test = require('node:test');
const assert = require('node:assert/strict');
const { load, tilesOf } = require('.');
const { check } = require('../main/check');

const catalog = load();

test('three courses, every unit with three lessons, levels in order', () => {
  assert.deepEqual(catalog.courses.map((c) => c.id), ['es', 'fr', 'de']);
  for (const c of catalog.courses) {
    assert.ok(c.units.length >= 5, c.id);
    const levels = c.units.map((u) => u.level);
    assert.deepEqual(levels, [...levels].sort(), `${c.id} levels out of order`);
    assert.equal(new Set(c.units.map((u) => u.id)).size, c.units.length, `${c.id} unit ids repeat`);
    for (const u of c.units) assert.equal(u.lessons.length, 3, `${c.id} ${u.id}`);
    for (const q of c.placement) assert.ok(c.units.some((u) => u.id === q.unit), `${c.id} placement unit ${q.unit}`);
  }
});

test('lesson and word ids are unique', () => {
  const ids = [...catalog.lessons.keys()];
  assert.equal(new Set(ids).size, ids.length);
  for (const c of catalog.courses) {
    const keys = catalog.wordsByCourse[c.id].map((w) => w.key);
    const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
    assert.deepEqual(dupes, [], `${c.id} words taught twice`);
  }
});

test('every exercise can be answered with its own solution', () => {
  for (const [id, entry] of catalog.lessons) {
    const lex = catalog.lexicon[entry.course];
    const steps = catalog.steps(id);
    assert.ok(steps.length >= 12, `${id} has only ${steps.length} steps`);
    for (const [i, s] of steps.entries()) {
      const where = `${id} step ${i} (${s.kind})`;
      if (s.kind === 'choose' || (s.kind === 'gap' && s.mode === 'choose')) {
        assert.equal(new Set(s.options.map((o) => o.toLowerCase())).size, s.options.length, `${where}: options repeat ${s.options}`);
        assert.ok(s.answer >= 0, `${where}: answer missing from options`);
        assert.ok(s.options.length >= 3, `${where}: too few options`);
      }
      if (s.kind === 'type' || s.kind === 'listen') {
        for (const a of s.answers) assert.ok(check(a, s.answers, s.lang, { lexicon: lex }).right, `${where}: ${a}`);
      }
      if (s.kind === 'gap') {
        assert.ok(check(s.answers[0], s.answers, s.lang, { lexicon: lex }).right, where);
        for (const w of s.options.filter((o, k) => k !== s.answer)) assert.ok(!check(w, s.answers, s.lang, { lexicon: lex }).right, `${where}: wrong option ${w} is accepted`);
      }
      if (s.kind === 'build' || s.fallback) {
        const b = s.fallback ?? s;
        const shown = b.dir === 'to-en' ? b.prompt : b.speakAnswer;
        const canonical = b.dir === 'to-en' ? null : tilesOf(b.speakAnswer).join(' ');
        if (canonical) assert.ok(check(canonical, b.answers, b.lang, { strict: true }).right, `${where}: ${canonical}`);
        else assert.ok(b.answers.some((a) => check(tilesOf(a).join(' '), b.answers, 'en', { strict: true }).right), `${where}: ${shown}`);
        for (const tile of tilesOf(b.dir === 'to-en' ? b.answers[0] : b.speakAnswer)) assert.ok(b.tiles.includes(tile), `${where}: tile ${tile} missing`);
      }
    }
  }
});

test('the same lesson always gives the same exercises', () => {
  const again = load();
  for (const id of ['es-hello', 'fr-likes', 'de-plans']) assert.deepEqual(again.steps(id), catalog.steps(id));
});

test('sentences know which taught words they practise', () => {
  assert.ok(catalog.keysIn('es', 'Quiero un café, por favor.').includes('es:el café'));
  assert.ok(catalog.keysIn('es', 'Quiero un café, por favor.').includes('es:por favor'));
  assert.ok(catalog.keysIn('de', 'Ich möchte einen Kaffee.').includes('de:der Kaffee'));
});

test('everything Fluent reads aloud has a recording', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '../renderer/audio');
  const recordings = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.js'), 'utf8').replace(/^export default /, '').replace(/;\s*$/, ''));
  const missing = [];
  const need = (lang, text) => {
    const file = recordings[lang]?.[text];
    if (!file || !fs.existsSync(path.join(dir, file))) missing.push(`${lang}: ${text}`);
  };
  for (const c of catalog.courses) need(c.id, c.hello);
  for (const [id, entry] of catalog.lessons) {
    for (const s of catalog.steps(id)) {
      for (const x of [s, s.fallback].filter(Boolean)) {
        if (x.speak) need(entry.course, x.speak);
        if (x.speakAnswer) need(entry.course, x.speakAnswer);
        for (const w of x.words ?? []) need(entry.course, w.target);
        for (const p of x.pairs ?? []) need(entry.course, p.target);
        if (x.kind === 'choose' && x.dir === 'to-target') for (const o of x.options) need(entry.course, o);
        if (x.kind === 'build' && x.dir === 'to-target') for (const tile of x.tiles) need(entry.course, tile);
      }
    }
  }
  assert.deepEqual([...new Set(missing)].slice(0, 10), [], 'run build/make-audio.py to record new text');
});
