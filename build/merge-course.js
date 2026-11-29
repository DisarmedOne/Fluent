// Builds a course from a template course and a file of target-language lines that follows it line by line.
// A line without " = " whose template line has one keeps the template's English side.
// Usage: node build/merge-course.js template.course lines.txt out.course
const fs = require('node:fs');
const [tplPath, srcPath, outPath] = process.argv.slice(2);
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r/g, '').replace(/\n$/, '').split('\n');
const tpl = read(tplPath), src = read(srcPath);
const kind = (l) => (l.match(/^(===|---|\?|\* |- |unit:|why:|note:|words:|sentences:|gaps:|course |about:|hello:|#|$)/) || ['text'])[0];
const bad = [];
if (tpl.length !== src.length) bad.push(`line count ${src.length}, template ${tpl.length}`);
const out = src.map((l, i) => {
  const t = tpl[i] ?? '';
  if (kind(t) !== kind(l)) bad.push(`line ${i + 1}: "${l}" does not match "${t}"`);
  return !l.includes(' = ') && t.includes(' = ') && kind(t) === 'text' ? `${l} = ${t.slice(t.indexOf(' = ') + 3)}` : l;
});
if (bad.length) { console.error(bad.slice(0, 10).join('\n')); process.exit(1); }
fs.writeFileSync(outPath, out.join('\n') + '\n');
console.log(`${outPath}: ${out.length} lines`);
