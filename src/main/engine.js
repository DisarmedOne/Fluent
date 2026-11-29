// Fluent's rules: progress through courses, XP, word strength and review, practice sessions, the daily challenge.
// It works on the saved state and the course catalog only, so it is tested without Electron (engine.test.js).
const srs = require('./srs');
const L = require('./learn');
const { check } = require('./check');
const { FluentError } = require('./errors');

function createEngine(state, catalog) {
  const S = () => state();
  const findLesson = (id) => {
    const entry = catalog.lessons.get(id);
    if (!entry) throw new FluentError('NOT_FOUND', 'That lesson does not exist.');
    return entry;
  };
  const findCourse = (id) => {
    const c = catalog.byId[id];
    if (!c) throw new FluentError('NOT_FOUND', 'That course does not exist.');
    return c;
  };
  const isDone = (id) => !!S().progress[id]?.done;
  const isPlaced = (id) => !!S().progress[id]?.placed;
  const finished = (id) => isDone(id) || isPlaced(id);

  // A lesson opens once the lesson before it is done or placed out of.
  function unlocked(courseId, id) {
    const order = catalog.order(courseId);
    const i = order.indexOf(id);
    return i <= 0 || finished(order[i - 1]) || isDone(id);
  }
  const nextLesson = (courseId) => catalog.order(courseId).find((id) => !finished(id)) ?? null;

  // ---------- words ----------
  const wordState = (key) => S().words[key];
  const strength = (key) => L.current(wordState(key));
  const inDeck = (key) => wordState(key)?.due != null;
  function practise(keys, right) {
    for (const k of new Set(keys ?? [])) S().words[k] = { ...wordState(k), ...L.practise(wordState(k), right) };
  }
  const learnedWords = (courseId) => catalog.wordsByCourse[courseId].filter((w) => inDeck(w.key));
  const dueWords = (now = Date.now()) => Object.entries(S().words).filter(([, w]) => w.due != null && w.due <= now).map(([k]) => k);

  // ---------- XP and profile ----------
  function award(xp) {
    if (!xp) return;
    const p = S().profile;
    p.xp += xp;
    const today = L.dayKey();
    p.daily[today] = (p.daily[today] || 0) + xp;
    p.streak = L.touchStreak(p.streak);
  }

  function profile() {
    const p = S().profile;
    const today = L.dayKey();
    const words = Object.values(S().words).filter((w) => w.due != null);
    return {
      xp: p.xp,
      rank: L.rankFor(p.xp),
      streak: L.liveStreak(p.streak),
      today: p.daily[today] || 0,
      daily: p.daily,
      answered: p.answered,
      firstTry: p.firstTry,
      lessonsDone: p.lessonsDone,
      reviewsDone: p.reviewsDone,
      words: words.length,
      strongWords: words.filter((w) => L.current(w) >= 0.8).length,
      due: dueWords().length,
      challengeDone: !!p.challenges[today],
      lightningBest: p.lightningBest,
    };
  }

  // ---------- courses ----------
  function courseSummary(c) {
    const order = catalog.order(c.id);
    return {
      id: c.id,
      name: c.name,
      native: c.native,
      voice: c.voice,
      colour: c.colour,
      keys: c.keys.split(' '),
      gender: c.gender ?? {},
      hello: c.hello,
      about: c.about,
      lessons: order.length,
      done: order.filter(finished).length,
      next: nextLesson(c.id),
      started: !!S().started[c.id],
      words: catalog.wordsByCourse[c.id].length,
      learned: learnedWords(c.id).length,
      units: c.units.map((u, ui) => ({
        id: u.id,
        title: u.title,
        level: u.level,
        summary: u.summary,
        pro: ui >= catalog.FREE_UNITS,
        lessons: u.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          minutes: l.minutes,
          steps: catalog.steps(l.id).length,
          words: l.words.map((w) => w.target),
          note: l.note,
          done: isDone(l.id),
          placed: isPlaced(l.id),
          open: unlocked(c.id, l.id),
          xp: S().progress[l.id]?.xp ?? 0,
        })),
      })),
    };
  }
  const courses = () => catalog.courses.map(courseSummary);

  function setCourse(id) {
    findCourse(id);
    S().course = id;
    S().started[id] ??= Date.now();
    return courseSummary(catalog.byId[id]);
  }

  function lesson(id) {
    const { lesson: l, course, unit, pro } = findLesson(id);
    if (!unlocked(course, id)) throw new FluentError('LOCKED', 'Finish the lesson before this one first.');
    const order = catalog.order(course);
    const c = catalog.byId[course];
    return {
      id,
      title: l.title,
      minutes: l.minutes,
      course: { id: c.id, name: c.name, voice: c.voice },
      unit: { index: unit, title: c.units[unit].title },
      number: order.indexOf(id) + 1,
      of: order.length,
      pro,
      steps: catalog.steps(id),
      words: l.words.map((w) => ({ target: w.target, en: w.en, key: w.key })),
      position: Math.min(S().position[id] ?? 0, catalog.steps(id).length - 1),
      done: isDone(id),
      next: order[order.indexOf(id) + 1] ?? null,
    };
  }

  // One answer in a lesson. A step's XP is earned once; a step asked again after a mistake earns half.
  function stepDone(lessonId, index, outcome = {}) {
    findLesson(lessonId);
    const step = catalog.steps(lessonId)[index];
    if (!step) throw new FluentError('NOT_FOUND', 'That step does not exist.');
    const prog = (S().progress[lessonId] ??= { steps: {}, xp: 0 });
    const before = prog.steps[index];
    const right = outcome.right !== false;
    const firstTry = !before && right;
    let xp = 0;
    if (!before?.right) {
      xp = L.stepXp(step.kind, { firstTry, right });
      prog.steps[index] = { right, first: firstTry || !!before?.first };
      prog.xp += xp;
      award(xp);
      if (!['read', 'learn'].includes(step.kind)) {
        S().profile.answered++;
        if (firstTry) S().profile.firstTry++;
      }
    }
    if (step.kind !== 'read') practise(step.keys, right);
    if (outcome.advance !== false) S().position[lessonId] = Math.max(S().position[lessonId] ?? 0, index + 1);
    return { xp, profile: profile() };
  }

  function lessonDone(lessonId) {
    const { lesson: l, course } = findLesson(lessonId);
    const prog = (S().progress[lessonId] ??= { steps: {}, xp: 0 });
    const steps = catalog.steps(lessonId);
    const answered = steps.map((s, i) => [s, prog.steps[i]]).filter(([s]) => !['read', 'learn'].includes(s.kind));
    const perfect = answered.length > 0 && answered.every(([, st]) => st?.first);
    let xp = 0;
    let newWords = 0;
    if (!prog.done) {
      prog.done = Date.now();
      xp = L.LESSON_BONUS + (perfect ? L.PERFECT_BONUS : 0);
      prog.xp += xp;
      S().profile.lessonsDone++;
      award(xp);
      // The lesson's words join the review deck, first due tomorrow.
      for (const w of l.words) {
        if (inDeck(w.key)) continue;
        S().words[w.key] = { ...wordState(w.key), due: Date.now() + L.DAY - 36e5, ease: 2.5, interval: 0, reps: 0 };
        newWords++;
      }
    }
    delete S().position[lessonId];
    S().course = course;
    const order = catalog.order(course);
    return { xp, perfect, newWords, profile: profile(), next: order[order.indexOf(lessonId) + 1] ?? null, course: courseSummary(catalog.byId[course]) };
  }

  // ---------- answers ----------
  function mark(input, answers, lang, opts = {}) {
    if (!Array.isArray(answers) || !answers.length) throw new FluentError('NOT_FOUND', 'Nothing to check.');
    const lexicon = lang === 'en' ? catalog.english : catalog.lexicon[lang];
    return check(String(input ?? '').slice(0, 400), answers.map(String), lang, { lexicon, noun: !!opts.noun, strict: !!opts.strict });
  }

  // ---------- placement ----------
  function placementFinish(courseId, answers) {
    const c = findCourse(courseId);
    const start = L.placementResult(c.placement, answers, c.units.map((u) => u.id));
    let skipped = 0;
    for (const u of c.units.slice(0, start)) {
      for (const l of u.lessons) {
        if (!isDone(l.id)) S().progress[l.id] = { ...(S().progress[l.id] ?? { steps: {}, xp: 0 }), placed: true };
        // Words you placed out of go straight into review, so they are checked before long.
        // Spread over the coming days, so skipping far ahead does not make hundreds of words due at once.
        for (const w of l.words) if (!inDeck(w.key)) S().words[w.key] = { ...L.practise(wordState(w.key), true), due: Date.now() + (2 + Math.floor(skipped++ / 15)) * L.DAY, ease: 2.5, interval: 2, reps: 1 };
      }
    }
    award(answers.filter((a) => a.right).length * 5);
    S().course = courseId;
    S().started[courseId] ??= Date.now();
    return { unit: start, unitTitle: c.units[start].title, next: nextLesson(courseId), profile: profile() };
  }

  // ---------- practice ----------
  const wordByKey = (key) => {
    const [courseId] = key.split(':');
    return catalog.wordsByCourse[courseId]?.find((w) => w.key === key);
  };

  // An exercise for a word in review, harder as the word gets more familiar.
  function reviewExercise(w, rand, voice) {
    const reps = wordState(w.key)?.reps ?? 0;
    const kinds = reps === 0 ? ['to-en', 'to-target'] : reps === 1 ? ['to-target', voice ? 'listen' : 'type'] : ['type', voice ? 'listen' : 'type', 'to-target'];
    const kind = kinds[Math.floor(rand() * kinds.length)];
    return { ...catalog.wordExercise(w.key.split(':')[0], w, kind, rand), key: w.key };
  }

  // Due words first; when few are due, the weakest learned words fill the session.
  function practice({ voice = false, course = null } = {}) {
    const now = Date.now();
    const rand = Math.random;
    const keep = (k) => !course || k.startsWith(`${course}:`);
    const due = dueWords(now).filter(keep).sort((a, b) => wordState(a).due - wordState(b).due).slice(0, 15);
    let extra = [];
    if (due.length < 6) {
      const learned = Object.keys(S().words).filter((k) => inDeck(k) && keep(k) && !due.includes(k));
      extra = L.weakestFirst(learned, strength, 8 - due.length, rand);
    }
    const keys = [...due, ...extra].filter(wordByKey);
    const words = keys.map(wordByKey);
    const steps = words.map((w) => reviewExercise(w, rand, voice));
    if (words.length >= 4) {
      const g = words.slice(0, 5);
      steps.unshift({ kind: 'match', pairs: g.map((w) => ({ target: w.target, en: w.en })), keys: g.map((w) => w.key), lang: g[0].key.split(':')[0] });
    }
    return { steps, due: due.length, extra: extra.length, total: Object.values(S().words).filter((w) => w.due != null).length };
  }

  // rating: 0 missed, 1 right with a slip, 2 right. Words not yet in review only change strength.
  function rate(key, rating) {
    const w = wordState(key);
    if (!w) throw new FluentError('NOT_FOUND', 'That word is not in your review deck.');
    practise([key], rating > 0);
    if (w.due != null) Object.assign(S().words[key], srs.schedule(S().words[key], Math.max(0, Math.min(3, rating | 0))));
    S().profile.reviewsDone++;
    award(rating > 0 ? 4 : 1);
    return profile();
  }

  // Finished lessons' sentences, weakest words first, for listening and translation drills.
  function sentencesFromFinished(course = null) {
    const out = [];
    for (const [id, entry] of catalog.lessons) {
      if (!isDone(id) || (course && entry.course !== course)) continue;
      for (const s of entry.lesson.sentences) out.push({ s, course: entry.course, lesson: id, keys: catalog.keysIn(entry.course, s.target) });
    }
    return out;
  }
  const sentenceStrength = (x) => (x.keys.length ? Math.min(...x.keys.map(strength)) : 0.5);

  function drill(kind, { course = null } = {}) {
    const pool = sentencesFromFinished(course);
    const picked = L.weakestFirst(pool, sentenceStrength, 8);
    const rand = Math.random;
    const map = { listen: 'listen', translate: 'type-target', build: 'build-target' };
    return picked.map((x) => catalog.sentenceExercise(x.course, x.s, map[kind] ?? 'build-target', rand, catalog.sentencePool(x.course, x.lesson)));
  }

  function drillDone(keys, right) {
    practise(keys, !!right);
    award(right ? 6 : 1);
    return profile();
  }

  // Today's challenge: five sentences to write yourself, picked for your weakest words. The same all day.
  function challenge() {
    const today = L.dayKey();
    const pool = sentencesFromFinished();
    if (pool.length < 3) return null;
    const rand = L.seededRandom(today);
    const picked = L.weakestFirst(pool, sentenceStrength, 5, rand);
    return {
      done: !!S().profile.challenges[today],
      steps: picked.map((x, i) => catalog.sentenceExercise(x.course, x.s, i % 2 ? 'build-target' : 'type-target', rand, catalog.sentencePool(x.course, x.lesson))),
    };
  }

  function challengeDone(right) {
    const today = L.dayKey();
    if (S().profile.challenges[today]) return { xp: 0, profile: profile() };
    S().profile.challenges[today] = { right: right | 0 };
    award(40);
    return { xp: 40, profile: profile() };
  }

  // Lightning round: pairs from every learned word.
  function lightning() {
    const words = Object.keys(S().words).filter(inDeck).map(wordByKey).filter(Boolean);
    return L.weakestFirst(words, (w) => strength(w.key), 60).map((w) => ({ key: w.key, target: w.target, en: w.en, lang: w.key.split(':')[0] }));
  }
  function lightningDone(pairs) {
    const n = Math.max(0, Math.min(200, pairs | 0));
    const best = n > S().profile.lightningBest;
    if (best) S().profile.lightningBest = n;
    award(Math.round(n / 2));
    return { xp: Math.round(n / 2), best, profile: profile() };
  }

  // ---------- views ----------
  function words(courseId) {
    const c = findCourse(courseId);
    return c.units.map((u) => ({
      title: u.title,
      lessons: u.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        done: isDone(l.id),
        note: l.note,
        words: l.words.map((w) => {
          const st = wordState(w.key);
          const m = L.current(st);
          return { key: w.key, target: w.target, reading: w.reading, en: w.en, ens: w.ens, learned: st?.due != null, strength: m, level: L.level(m), due: st?.due ?? null };
        }),
      })),
    }));
  }

  function weakest(limit = 5) {
    return Object.entries(S().words)
      .filter(([, w]) => w.due != null)
      .map(([key, w]) => ({ key, word: wordByKey(key), strength: L.current(w) }))
      .filter((x) => x.word && x.strength < 0.6)
      .sort((a, b) => a.strength - b.strength)
      .slice(0, limit)
      .map((x) => ({ key: x.key, course: x.key.split(':')[0], target: x.word.target, en: x.word.en, strength: x.strength, level: L.level(x.strength) }));
  }

  function home() {
    const courseId = S().course ?? S().onboarding.course ?? 'es';
    const c = catalog.byId[courseId];
    const next = nextLesson(courseId);
    const entry = next && catalog.lessons.get(next);
    const ch = challenge();
    return {
      course: courseSummary(c),
      next: entry ? { id: next, title: entry.lesson.title, minutes: entry.lesson.minutes, unit: c.units[entry.unit].title, position: S().position[next] ?? 0, steps: catalog.steps(next).length, pro: entry.pro, words: entry.lesson.words.slice(0, 6).map((w) => w.target) } : null,
      due: dueWords().length,
      challenge: ch && { done: ch.done, count: ch.steps.length },
      weak: weakest(),
      others: catalog.courses.filter((x) => x.id !== courseId && S().started[x.id]).map(courseSummary),
    };
  }

  function progress() {
    const byCourse = catalog.courses.map((c) => {
      const s = courseSummary(c);
      const learned = learnedWords(c.id);
      const levels = { strong: 0, good: 0, shaky: 0 };
      for (const w of learned) {
        const lv = L.level(strength(w.key));
        if (lv in levels) levels[lv]++;
      }
      return { id: c.id, name: c.name, native: c.native, done: s.done, lessons: s.lessons, started: s.started, words: s.words, learned: learned.length, levels, xp: c.units.flatMap((u) => u.lessons).reduce((sum, l) => sum + (S().progress[l.id]?.xp ?? 0), 0) };
    });
    return { profile: profile(), ranks: L.RANKS, courses: byCourse };
  }

  return {
    courses, setCourse, lesson, stepDone, lessonDone, mark, placementFinish, practice, rate, drill, drillDone, challenge, challengeDone,
    lightning, lightningDone, words, home, progress, profile, award, findCourse, courseSummary, nextLesson,
  };
}

module.exports = { createEngine };
