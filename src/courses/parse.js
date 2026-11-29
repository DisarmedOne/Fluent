// Reads a plain-text course file into data. The format is described in schema.md. Errors name the line, so a
// broken course fails the tests instead of reaching a learner.

// "I want (a) coffee" -> ["I want a coffee", "I want coffee"]
function expand(text) {
  const m = text.match(/\(([^()]*)\)/);
  if (!m) return [text.replace(/\s+/g, ' ').trim()];
  const before = text.slice(0, m.index);
  const after = text.slice(m.index + m[0].length);
  return [...expand(before + m[1] + after), ...expand(before + after)];
}
const shown = (text) => text.replace(/[()]/g, '').replace(/\s+/g, ' ').trim();
// "a | b" -> { show: "a", accept: [...every spelling of a and b] }. A reading in braces ("我 是 {wǒ shì}", pinyin
// for Mandarin) is shown under the text and accepted as an answer too.
function side(text) {
  const readings = [];
  const alts = text.split('|').map((s) => s.replace(/\s*\{([^}]*)\}\s*/, (_, r) => (readings.push(r.trim()), ' ')).trim()).filter(Boolean);
  return { show: shown(alts[0] ?? ''), accept: [...new Set([...alts, ...readings].flatMap(expand))], reading: readings[0] ? shown(readings[0]) : null };
}

// extension: true for a level file (es-a2.course), which only adds units and placement questions to a course.
function parse(source, file = 'course', { extension = false } = {}) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const course = { placement: [], units: [] };
  let unit = null;
  let lesson = null;
  let section = null;
  let question = null;
  const fail = (n, msg) => {
    throw new Error(`${file}:${n + 1}: ${msg}`);
  };

  lines.forEach((raw, n) => {
    const line = raw.trimEnd();
    if (!line.trim() || line.startsWith('#')) {
      if (section === 'note' && lesson && !line.trim()) lesson.note += '\n';
      return;
    }
    let m;
    if ((m = line.match(/^course (\w+) \| ([^|]+) \| ([^|]+) \| ([\w-]+)$/))) {
      Object.assign(course, { id: m[1], name: m[2].trim(), native: m[3].trim(), voice: m[4] });
      return;
    }
    if ((m = line.match(/^(about|hello|flag): (.+)$/)) && !unit && section !== 'placement') {
      course[m[1]] = m[2].trim();
      return;
    }
    if (line === '=== placement') {
      section = 'placement';
      return;
    }
    if ((m = line.match(/^=== unit ([\w-]+) \| ([^|]+) \| (.+)$/))) {
      unit = { id: m[1], title: m[2].trim(), summary: m[3].trim(), lessons: [] };
      course.units.push(unit);
      lesson = null;
      section = null;
      return;
    }
    if ((m = line.match(/^--- lesson ([\w-]+) \| ([^|]+) \| (\d+)$/))) {
      if (!unit) fail(n, 'lesson before any unit');
      lesson = { id: m[1], title: m[2].trim(), minutes: Number(m[3]), words: [], sentences: [], gaps: [], note: '', line: n + 1 };
      unit.lessons.push(lesson);
      section = null;
      return;
    }
    if (section === 'placement') {
      if ((m = line.match(/^\? (.+)$/))) {
        question = { question: m[1], options: [], answer: -1, unit: null, why: '' };
        course.placement.push(question);
      } else if ((m = line.match(/^([*-]) (.+)$/)) && question) {
        if (m[1] === '*') question.answer = question.options.length;
        question.options.push(m[2]);
      } else if ((m = line.match(/^unit: ([\w-]+)$/)) && question) question.unit = m[1];
      else if ((m = line.match(/^why: (.+)$/)) && question) question.why = m[1];
      else fail(n, `unexpected line in placement: ${line}`);
      return;
    }
    if (!lesson) fail(n, `unexpected line: ${line}`);
    if ((m = line.match(/^(words|sentences|gaps|note):$/))) {
      section = m[1];
      return;
    }
    if (section === 'note') {
      lesson.note += (lesson.note ? '\n' : '') + line;
      return;
    }
    if (section === 'words' || section === 'sentences') {
      const parts = line.split(' = ');
      if (parts.length !== 2) fail(n, `expected "target = English": ${line}`);
      const [target, en] = parts.map(side);
      if (!target.show || !en.show) fail(n, `empty side: ${line}`);
      lesson[section].push({ target: target.show, targets: target.accept, en: en.show, ens: en.accept, ...(target.reading && { reading: target.reading }) });
      return;
    }
    if (section === 'gaps') {
      m = line.match(/^(.*)\[([^\]]+)\](.*) = (.+?)(?: ~ (.+))?$/);
      if (!m) fail(n, `expected "before [answer] after = English ~ wrong, options": ${line}`);
      const answers = m[2].split('|').map((s) => s.trim());
      const wrong = (m[5] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
      if (wrong.length < 2) fail(n, 'a gap needs at least two wrong options after ~');
      lesson.gaps.push({ before: m[1], answers, after: m[3], en: m[4].trim(), wrong });
      return;
    }
    fail(n, `line outside a section: ${line}`);
  });

  for (const u of course.units) for (const l of u.lessons) l.note = l.note.trim();
  for (const q of course.placement) if (q.answer < 0 || !q.unit) throw new Error(`${file}: placement question "${q.question}" needs a * answer and a unit`);
  if (!course.id && !extension) throw new Error(`${file}: missing the course line`);
  return course;
}

module.exports = { parse, expand };
