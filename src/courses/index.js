// Loads the courses and turns each lesson's words, sentences and gaps into exercises. The same lesson always gives
// the same exercises (they are seeded by its id), so a learner can stop and pick up at the same step.
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('./parse');
const { LANGS } = require('./langs');
const { norm, tokens, words: lexiconOf, ARTICLES } = require('../main/check');

// A language is live once its course file exists.
const ids = (dir = __dirname) => Object.keys(LANGS).filter((id) => fs.existsSync(path.join(dir, `${id}.course`)));
const IDS = ids();
const FREE_UNITS = 1;
const LEVELS = ['a1', 'a2', 'b1', 'b2'];

// A course is its main file (level A1) plus one file per further level, if there is one.
function readCourse(dir, id) {
  let course = null;
  for (const level of LEVELS) {
    const name = level === 'a1' ? `${id}.course` : `${id}-${level}.course`;
    if (level !== 'a1' && !fs.existsSync(path.join(dir, name))) continue;
    const part = parse(fs.readFileSync(path.join(dir, name), 'utf8'), name, { extension: level !== 'a1' });
    for (const u of part.units) u.level = level.toUpperCase();
    if (!course) course = part;
    else {
      course.units.push(...part.units);
      course.placement.push(...part.placement);
    }
  }
  return course;
}

function seeded(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const shuffle = (list, rand) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const pickDistinct = (pool, avoid, count, rand) => {
  const seen = new Set(avoid.map((x) => x.toLowerCase()));
  const out = [];
  for (const x of shuffle(pool, rand)) {
    if (out.length >= count) break;
    if (seen.has(x.toLowerCase())) continue;
    seen.add(x.toLowerCase());
    out.push(x);
  }
  return out;
};
// Tiles for building a sentence: its words without the punctuation at their edges.
const tilesOf = (text) => text.split(/\s+/).map((w) => w.replace(/^[¿¡"“«(—–（]+|[.,!?;:"”»)—–，。？！、：；）،؟؛]+$/g, '')).filter(Boolean);
// Readings (pinyin for Mandarin) by text: whole words and sentences, and word by word where the course spaces them.
function readingsOf(c) {
  const map = new Map();
  for (const u of c.units) for (const l of u.lessons) for (const x of [...l.words, ...l.sentences]) {
    if (!x.reading) continue;
    map.set(x.target, x.reading);
    const a = tilesOf(x.target);
    const b = tilesOf(x.reading);
    if (a.length === b.length) a.forEach((w, i) => map.has(w) || map.set(w, b[i]));
  }
  return map;
}
const readingOf = (map, text) => {
  if (map.has(text.trim())) return map.get(text.trim());
  const parts = tilesOf(text).map((w) => map.get(w));
  return parts.length && parts.every(Boolean) ? parts.join(' ') : null;
};
const article = (lang, target) => (ARTICLES[lang] ?? []).includes(tokens(norm(target, lang))[0]) && tokens(norm(target, lang)).length > 1;

function load(dir = __dirname) {
  const courses = ids(dir).map((id) => Object.assign(readCourse(dir, id), LANGS[id]));
  const byId = Object.fromEntries(courses.map((c) => [c.id, c]));
  const lessons = new Map();
  const wordsByCourse = {};
  const lexicon = {};
  const english = new Set();
  const readings = {};

  for (const c of courses) {
    const all = [];
    const texts = [];
    c.units.forEach((u, ui) =>
      u.lessons.forEach((l, li) => {
        lessons.set(l.id, { lesson: l, course: c.id, unit: ui, index: li, pro: ui >= FREE_UNITS });
        for (const w of l.words) {
          w.key = `${c.id}:${w.target}`;
          w.lesson = l.id;
          w.noun = article(c.id, w.target);
          all.push(w);
        }
        texts.push(...l.words.flatMap((w) => w.targets), ...l.sentences.flatMap((s) => s.targets), ...l.gaps.flatMap((g) => [...g.answers, ...g.wrong, g.before, g.after]));
        for (const x of [...l.words, ...l.sentences]) for (const e of x.ens) for (const t of tokens(norm(e, 'en'))) english.add(t);
      }),
    );
    wordsByCourse[c.id] = all;
    lexicon[c.id] = lexiconOf(texts, c.id);
    // The core of each word (without its article), to find which words a sentence practises.
    c.cores = all.map((w) => ({ key: w.key, core: tokens(norm(w.target, c.id)).slice(w.noun ? 1 : 0).join(' ') }));
    readings[c.id] = readingsOf(c);
  }

  // Gives an exercise the readings of the target-language texts it shows, as { text: reading }.
  function withRuby(courseId, ex) {
    const map = readings[courseId];
    if (!map?.size) return ex;
    const texts = [ex.prompt, ex.speak, ex.before, ex.after, ...(ex.options ?? []), ...(ex.tiles ?? []), ...(ex.words ?? []).map((w) => w.target), ...(ex.pairs ?? []).map((p) => p.target)];
    const ruby = {};
    for (const t of texts) if (t?.trim() && !ruby[t]) { const r = readingOf(map, t); if (r) ruby[t] = r; }
    return { ...ex, ruby, ...(ex.fallback && { fallback: withRuby(courseId, ex.fallback) }) };
  }

  const order = (courseId) => byId[courseId].units.flatMap((u) => u.lessons.map((l) => l.id));
  const keysIn = (courseId, text) => {
    const padded = ` ${norm(text, courseId)} `;
    return byId[courseId].cores.filter((w) => w.core && padded.includes(` ${w.core} `)).map((w) => w.key);
  };

  // Words a lesson may use as wrong options: its own first, then everything up to it in the course.
  function poolFor(courseId, lessonId) {
    const ids = order(courseId);
    const upTo = new Set(ids.slice(0, ids.indexOf(lessonId) + 1));
    return wordsByCourse[courseId].filter((w) => upTo.has(w.lesson));
  }

  function sentencePool(courseId, lessonId) {
    const ids = order(courseId);
    const upTo = ids.slice(0, ids.indexOf(lessonId) + 1);
    return upTo.flatMap((id) => lessons.get(id).lesson.sentences);
  }

  // ---------- exercises for one word or sentence (also used by practice) ----------
  const wordExercise = (courseId, ...rest) => withRuby(courseId, wordExerciseRaw(courseId, ...rest));
  function wordExerciseRaw(courseId, w, kind, rand, pool = wordsByCourse[courseId]) {
    const base = { keys: [w.key], word: w.target };
    if (kind === 'to-en') {
      const wrong = pickDistinct(pool.map((x) => x.en), w.ens, 3, rand);
      const options = shuffle([w.en, ...wrong], rand);
      return { ...base, kind: 'choose', dir: 'to-en', prompt: w.target, speak: w.target, options, answer: options.indexOf(w.en) };
    }
    if (kind === 'to-target') {
      const wrong = pickDistinct(pool.map((x) => x.target), w.targets, 3, rand);
      const options = shuffle([w.target, ...wrong], rand);
      return { ...base, kind: 'choose', dir: 'to-target', prompt: w.en, options, answer: options.indexOf(w.target), speakAnswer: w.target };
    }
    if (kind === 'listen') return { ...base, kind: 'listen', speak: w.target, answers: w.targets, lang: courseId, en: w.en, noun: w.noun };
    return { ...base, kind: 'type', dir: 'to-target', prompt: w.en, answers: w.targets, lang: courseId, noun: w.noun, speakAnswer: w.target };
  }

  const sentenceExercise = (courseId, ...rest) => withRuby(courseId, sentenceExerciseRaw(courseId, ...rest));
  function sentenceExerciseRaw(courseId, s, kind, rand, pool) {
    const keys = keysIn(courseId, s.target);
    if (kind === 'build-target') {
      const own = tilesOf(s.target);
      const extra = pickDistinct(pool.filter((x) => x !== s).flatMap((x) => tilesOf(x.target).slice(1)), own, own.length > 4 ? 3 : 2, rand);
      return { kind: 'build', dir: 'to-target', prompt: s.en, tiles: shuffle([...own, ...extra], rand), answers: s.targets, lang: courseId, keys, speakAnswer: s.target };
    }
    if (kind === 'build-en') {
      const own = tilesOf(s.en);
      const extra = pickDistinct(pool.filter((x) => x !== s).flatMap((x) => tilesOf(x.en).slice(1)), own, own.length > 4 ? 3 : 2, rand);
      return { kind: 'build', dir: 'to-en', prompt: s.target, speak: s.target, tiles: shuffle([...own, ...extra], rand), answers: s.ens, lang: 'en', keys };
    }
    if (kind === 'type-en') return { kind: 'type', dir: 'to-en', prompt: s.target, speak: s.target, answers: s.ens, lang: 'en', keys };
    if (kind === 'type-target') return { kind: 'type', dir: 'to-target', prompt: s.en, answers: s.targets, lang: courseId, keys, speakAnswer: s.target };
    // Listening: hear it, type it. Without a voice on the computer the window turns this into building the sentence.
    const fallback = sentenceExercise(courseId, s, 'build-target', rand, pool);
    return { kind: 'listen', speak: s.target, answers: s.targets, lang: courseId, en: s.en, keys, fallback };
  }

  const gapExercise = (courseId, ...rest) => withRuby(courseId, gapExerciseRaw(courseId, ...rest));
  function gapExerciseRaw(courseId, g, typed, rand) {
    const keys = keysIn(courseId, g.before + g.answers[0] + g.after);
    const options = shuffle([g.answers[0], ...g.wrong.slice(0, 3)], rand);
    return { kind: 'gap', before: g.before, after: g.after, en: g.en, answers: g.answers, lang: courseId, keys, mode: typed ? 'type' : 'choose', options, answer: options.indexOf(g.answers[0]), speakAnswer: g.before + g.answers[0] + g.after };
  }

  // ---------- a whole lesson ----------
  const stepCache = new Map();
  function steps(lessonId) {
    if (stepCache.has(lessonId)) return stepCache.get(lessonId);
    const { lesson: l, course: courseId } = lessons.get(lessonId);
    const rand = seeded(lessonId);
    const pool = poolFor(courseId, lessonId);
    const sentences = sentencePool(courseId, lessonId);
    const out = [];
    if (l.note) out.push({ kind: 'read', text: l.note });

    // New words in small groups: meet them, match them, then use each one once.
    const groups = [];
    for (let i = 0; i < l.words.length; i += 4) groups.push(l.words.slice(i, i + 4));
    if (groups.length > 1 && groups.at(-1).length === 1) groups.at(-2).push(groups.pop()[0]);
    let n = 0;
    for (const g of groups) {
      out.push(withRuby(courseId, { kind: 'learn', words: g.map((w) => ({ target: w.target, en: w.en, key: w.key, noun: w.noun })), keys: g.map((w) => w.key) }));
      if (g.length >= 2) out.push(withRuby(courseId, { kind: 'match', pairs: g.map((w) => ({ target: w.target, en: w.en })), keys: g.map((w) => w.key) }));
      for (const w of shuffle(g, rand)) out.push(wordExercise(courseId, w, ['to-en', 'to-target', 'type'][n++ % 3], rand, pool));
    }

    // Sentences, with grammar gaps woven in between.
    const kinds = ['build-target', 'build-en', 'listen', 'type-en', 'build-target', 'type-target'];
    const sentenceSteps = l.sentences.map((s, i) => sentenceExercise(courseId, s, kinds[i % kinds.length], rand, sentences));
    const gapSteps = l.gaps.map((g, i) => gapExercise(courseId, g, i % 2 === 1, rand));
    const mixed = [];
    while (sentenceSteps.length || gapSteps.length) {
      if (sentenceSteps.length) mixed.push(sentenceSteps.shift());
      if (sentenceSteps.length) mixed.push(sentenceSteps.shift());
      if (gapSteps.length) mixed.push(gapSteps.shift());
    }
    out.push(...mixed);
    stepCache.set(lessonId, out);
    return out;
  }

  return { courses, byId, lessons, order, steps, wordsByCourse, lexicon, english, keysIn, wordExercise, sentenceExercise, poolFor, sentencePool, seeded, FREE_UNITS };
}

module.exports = { load, IDS, FREE_UNITS, seeded, tilesOf };
