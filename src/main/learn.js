// The algorithms behind Fluent, with no AI: which language to suggest, where placement puts you, how much XP an
// exercise earns, how well you know each word (and how that fades), and what to practise today. Pure functions.
const { LANGS } = require('../courses/langs');
const DAY = 864e5;

// ---------- which language to suggest ----------
// Only languages with a course (the ids passed in) are scored. Ties keep the order of the language list.
function recommend(goals = [], ids = Object.keys(LANGS)) {
  const score = (id) => goals.reduce((sum, g) => sum + (LANGS[id].goals[g] ?? 0), 0);
  return ids
    .map((id, i) => ({ id, score: score(id), reason: LANGS[id].reason, i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ i, ...r }) => r);
}

// ---------- placement ----------
// Questions go from easy to hard, each tagged with the unit it proves. You start in the first unit whose question
// you missed. Two misses end the quiz early, because the rest would only be harder.
function placementNext(questions, answers) {
  if (answers.length >= questions.length) return null;
  if (answers.filter((a) => !a.right).length >= 2) return null;
  return answers.length;
}

function placementResult(questions, answers, unitIds) {
  const firstMiss = answers.findIndex((a) => !a.right);
  if (firstMiss < 0) return Math.max(0, unitIds.indexOf(questions[answers.length - 1]?.unit));
  return Math.max(0, unitIds.indexOf(questions[firstMiss].unit));
}

// ---------- XP ----------
const BASE = { read: 0, learn: 2, match: 8, choose: 5, type: 10, build: 8, listen: 10, gap: 6 };
function stepXp(kind, { firstTry = true, right = true } = {}) {
  const base = BASE[kind] ?? 0;
  if (!right) return 0;
  return firstTry ? base : Math.round(base / 2);
}
const LESSON_BONUS = 20;
const PERFECT_BONUS = 10;

const RANKS = [
  { name: 'Phrasebook', xp: 0 },
  { name: 'Tourist', xp: 150 },
  { name: 'Traveller', xp: 600 },
  { name: 'Regular', xp: 1500 },
  { name: 'Conversationalist', xp: 3000 },
  { name: 'Storyteller', xp: 5500 },
  { name: 'Fluent', xp: 9000 },
  { name: 'Polyglot', xp: 14000 },
];
function rankFor(xp) {
  let i = 0;
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1].xp) i++;
  const next = RANKS[i + 1] ?? null;
  return { index: i, name: RANKS[i].name, floor: RANKS[i].xp, next: next && { name: next.name, xp: next.xp } };
}

// ---------- word strength ----------
// Each word has a strength between 0 and 1 and a stability in days. A right answer raises both; a miss lowers the
// strength. Between practice it fades like a forgetting curve, more slowly the more stable it is.
function practise(state = { m: 0, s: 1, n: 0, last: 0 }, right, now = Date.now()) {
  const m = current(state, now);
  const next = right ? m + (1 - m) * 0.35 : m * 0.6;
  const s = right ? Math.min(120, state.s * (m > 0.5 ? 2.2 : 1.4)) : Math.max(1, state.s * 0.5);
  return { m: Math.round(next * 1000) / 1000, s: Math.round(s * 10) / 10, n: state.n + 1, last: now };
}
function current(state, now = Date.now()) {
  if (!state || !state.last) return state?.m ?? 0;
  return state.m * Math.exp(-(now - state.last) / DAY / (state.s * 2));
}
const level = (m) => (m >= 0.8 ? 'strong' : m >= 0.5 ? 'good' : m > 0 ? 'shaky' : 'new');

// A stable number from a string, so today's challenge is the same all day and changes tomorrow.
function seed(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
const seededRandom = (text) => {
  let a = seed(text);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
};

// The weakest items first, a little shuffled so practice does not repeat itself. strength(item) -> 0..1.
function weakestFirst(items, strength, count, rand = Math.random) {
  return items
    .map((x) => ({ x, k: strength(x) + rand() * 0.25 }))
    .sort((a, b) => a.k - b.k)
    .slice(0, count)
    .map((p) => p.x);
}

// ---------- days and streaks ----------
function dayKey(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function touchStreak(streak, now = Date.now()) {
  const today = dayKey(now);
  if (streak.last === today) return streak;
  return { count: streak.last === dayKey(now - DAY) ? streak.count + 1 : 1, last: today };
}
const liveStreak = (streak, now = Date.now()) => (streak.last === dayKey(now) || streak.last === dayKey(now - DAY) ? streak.count : 0);

module.exports = {
  recommend, placementNext, placementResult, stepXp, LESSON_BONUS, PERFECT_BONUS, RANKS, rankFor,
  practise, current, level, seed, seededRandom, weakestFirst, dayKey, touchStreak, liveStreak, DAY,
};
