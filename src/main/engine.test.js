const test = require('node:test');
const assert = require('node:assert/strict');
const { createEngine } = require('./engine');
const L = require('./learn');
const catalog = require('../courses').load();

// The same shape as store.fresh(), without Electron.
const fresh = () => ({
  settings: {}, onboarding: { course: 'es' }, course: null, started: {}, progress: {}, position: {}, words: {},
  profile: { xp: 0, streak: { count: 0, last: null }, daily: {}, answered: 0, firstTry: 0, lessonsDone: 0, reviewsDone: 0, challenges: {}, lightningBest: 0 },
});
const setup = () => {
  const state = fresh();
  return { state, e: createEngine(() => state, catalog) };
};
const finishLesson = (e, id) => {
  e.lesson(id).steps.forEach((s, i) => e.stepDone(id, i, { right: true }));
  return e.lessonDone(id);
};

test('lessons open in order', () => {
  const { e } = setup();
  assert.throws(() => e.lesson('es-name'), /Finish the lesson before/);
  finishLesson(e, 'es-hello');
  assert.equal(e.lesson('es-name').id, 'es-name');
});

test('a perfect lesson earns its XP once, adds its words to review and moves the course on', () => {
  const { state, e } = setup();
  const r = finishLesson(e, 'es-hello');
  assert.ok(r.perfect);
  assert.equal(r.newWords, 8);
  assert.equal(r.next, 'es-name');
  const xp = state.profile.xp;
  assert.ok(xp > 50);
  finishLesson(e, 'es-hello');
  assert.equal(state.profile.xp, xp, 'repeating a lesson is practice, not XP');
  assert.ok(state.words['es:hola'].due > Date.now());
});

test('a mistake costs XP and weakens the word; asking again earns half', () => {
  const { state, e } = setup();
  const steps = e.lesson('es-hello').steps;
  const i = steps.findIndex((s) => s.kind === 'type');
  const wrong = e.stepDone('es-hello', i, { right: false, advance: false });
  assert.equal(wrong.xp, 0);
  const again = e.stepDone('es-hello', i, { right: true });
  assert.equal(again.xp, Math.round(L.stepXp('type') / 2));
  assert.ok(state.words[steps[i].keys[0]].n >= 2);
});

test('placement skips units and puts their words into review', () => {
  const { state, e } = setup();
  const qs = catalog.byId.es.placement;
  const answers = qs.slice(0, 3).map(() => ({ right: true })).concat({ right: false });
  const r = e.placementFinish('es', answers);
  assert.equal(r.unit, 1);
  assert.equal(r.next, 'es-order');
  assert.ok(state.progress['es-from'].placed);
  assert.ok(state.words['es:gracias'].due);
  assert.equal(e.lesson('es-order').id, 'es-order');
});

test('practice serves due words, and rating schedules them', () => {
  const { state, e } = setup();
  finishLesson(e, 'es-hello');
  assert.equal(e.practice().due, 0);
  for (const w of Object.values(state.words)) w.due = Date.now() - 1000;
  const p = e.practice({ voice: false });
  assert.equal(p.due, 8);
  assert.equal(p.steps[0].kind, 'match');
  assert.ok(p.steps.every((s) => s.kind !== 'listen'), 'no listening without a voice');
  e.rate('es:hola', 2);
  assert.ok(state.words['es:hola'].due > Date.now());
  assert.equal(e.profile().due, 7);
});

test('daily challenge and lightning round', () => {
  const { state, e } = setup();
  assert.equal(e.challenge(), null);
  finishLesson(e, 'es-hello');
  const c = e.challenge();
  assert.equal(c.steps.length, 5);
  assert.deepEqual(e.challenge(), c, 'the same all day');
  assert.equal(e.challengeDone(4).xp, 40);
  assert.equal(e.challengeDone(4).xp, 0);
  assert.equal(e.lightning().length, 8);
  assert.ok(e.lightningDone(12).best);
  assert.equal(state.profile.lightningBest, 12);
});

test('recommendation follows goals', () => {
  assert.equal(L.recommend(['work']).at(0).id, 'de');
  assert.equal(L.recommend(['culture']).at(0).id, 'fr');
  assert.equal(L.recommend([]).at(0).id, 'es');
  assert.deepEqual(L.recommend(['work'], ['es', 'fr']).map((r) => r.id), ['es', 'fr']);
});

test('skipping far ahead spreads the skipped words over many days', () => {
  const { state, e } = setup();
  const qs = catalog.byId.es.placement;
  e.placementFinish('es', qs.map(() => ({ right: true })));
  const perDay = {};
  for (const w of Object.values(state.words)) {
    const day = Math.round((w.due - Date.now()) / L.DAY);
    perDay[day] = (perDay[day] || 0) + 1;
  }
  assert.ok(Object.keys(perDay).length > 10);
  assert.ok(Math.max(...Object.values(perDay)) <= 15);
});
