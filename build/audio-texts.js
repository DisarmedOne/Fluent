// Lists every piece of text Fluent can read aloud, per language, for build/make-audio.py.
// Usage: node build/audio-texts.js > texts.json
const { load, tilesOf } = require('../src/courses');

const catalog = load();
const out = {};
for (const c of catalog.courses) {
  const texts = new Set([c.hello]);
  for (const u of c.units) {
    for (const l of u.lessons) {
      for (const w of l.words) texts.add(w.target);
      for (const s of l.sentences) {
        texts.add(s.target);
        for (const tile of tilesOf(s.target)) texts.add(tile);
      }
      for (const g of l.gaps) texts.add(g.before + g.answers[0] + g.after);
    }
  }
  out[c.id] = [...texts].filter((t) => t.trim());
}
process.stdout.write(JSON.stringify({ texts: out, voices: Object.fromEntries(catalog.courses.map((c) => [c.id, c.piper])) }));
