// Lists every content problem at once, so a course file can be fixed in one pass.
const path = require('node:path');
process.chdir(path.join(__dirname, '..'));
const { load } = require(path.resolve('src/courses'));
const { check } = require(path.resolve('src/main/check'));
const catalog = load();
const out = [];
for (const c of catalog.courses) {
  const keys = catalog.wordsByCourse[c.id].map((w) => `${w.key}`);
  keys.forEach((k, i) => keys.indexOf(k) !== i && out.push(`dup word ${k}`));
}
for (const [id, entry] of catalog.lessons) {
  let steps;
  try { steps = catalog.steps(id); } catch (e) { out.push(`${id}: ${e.message}`); continue; }
  for (const s of steps) {
    if (s.kind === 'choose' || (s.kind === 'gap' && s.mode === 'choose')) {
      if (new Set(s.options.map((o) => o.toLowerCase())).size !== s.options.length || s.options.length < 3 || s.answer < 0) out.push(`${id} ${s.kind} options: ${s.options}`);
    }
    if (s.kind === 'gap') for (const w of s.options.filter((o, k) => k !== s.answer)) if (check(w, s.answers, s.lang, { lexicon: catalog.lexicon[s.lang] }).right) out.push(`${id} gap accepts wrong "${w}" for ${s.answers[0]}`);
    if (s.kind === 'type' || s.kind === 'listen') for (const a of s.answers) if (!check(a, s.answers, s.lang, { lexicon: catalog.lexicon[s.lang] }).right) out.push(`${id} rejects own answer ${a}`);
  }
}
console.log([...new Set(out)].join('\n') || 'clean');
console.log(catalog.courses.map((c) => `${c.id}: ${c.units.length} units, ${catalog.order(c.id).length} lessons, ${catalog.wordsByCourse[c.id].length} words`).join('\n'));
