// Marks a typed or built answer, with no AI: careful normalising, a list of accepted answers per question, and a
// few rules for the mistakes learners actually make. Pure functions; no Electron.
//
// Verdicts: exact, accent (right, but an accent or umlaut is missing), typo (right, one small slip in a word that is
// not itself another real word), article (right, but a noun was given without its article), wrong, empty.

const { LANGS } = require('../courses/langs');
const ARTICLES = { ...Object.fromEntries(Object.entries(LANGS).map(([id, l]) => [id, (l.articles ?? '').split(' ').filter(Boolean)])), en: ['the', 'a', 'an'] };

// English contractions are spelled out on both sides, so "I'm" and "I am" are the same answer.
const CONTRACTIONS = [
  ["i'm", 'i am'], ["you're", 'you are'], ["he's", 'he is'], ["she's", 'she is'], ["it's", 'it is'], ["we're", 'we are'],
  ["they're", 'they are'], ["that's", 'that is'], ["there's", 'there is'], ["what's", 'what is'], ["where's", 'where is'],
  ["who's", 'who is'], ["how's", 'how is'], ["here's", 'here is'], ["let's", 'let us'], ["i'd", 'i would'], ["you'd", 'you would'],
  ["we'd", 'we would'], ["they'd", 'they would'], ["he'd", 'he would'], ["she'd", 'she would'], ["i'll", 'i will'], ["you'll", 'you will'],
  ["we'll", 'we will'], ["they'll", 'they will'], ["it'll", 'it will'], ["i've", 'i have'], ["you've", 'you have'], ["we've", 'we have'],
  ["they've", 'they have'], ["don't", 'do not'], ["doesn't", 'does not'], ["didn't", 'did not'], ["isn't", 'is not'], ["aren't", 'are not'],
  ["wasn't", 'was not'], ["weren't", 'were not'], ["can't", 'cannot'], ['can not', 'cannot'], ["won't", 'will not'], ["haven't", 'have not'],
  ["hasn't", 'has not'], ["wouldn't", 'would not'], ["couldn't", 'could not'], ["shouldn't", 'should not'], ['gonna', 'going to'], ['wanna', 'want to'],
].map(([a, b]) => [new RegExp(`(^| )${a}(?= |$)`, 'g'), `$1${b}`]);

// Lower case, one kind of apostrophe, no punctuation, single spaces. French elisions (l'eau, j'aime) split after the
// apostrophe, so "l'eau" is two tokens on both sides.
function norm(text, lang) {
  let s = String(text ?? '').normalize('NFC').toLowerCase().replace(/[’‘`´ʼ]/g, "'");
  s = s.replace(/[.,!?¿¡;:"«»“”„()[\]…–—/，。？！、：；（）،؟؛]/g, ' ').replace(/(^|\s)-+|-+(\s|$)/g, ' ');
  if (lang === 'fr' || lang === 'it') s = s.replace(/'\s*/g, "' ").replace(/-/g, ' ');
  // Arabic vowel marks (harakat) and the stretching line are optional in typed answers.
  if (lang === 'ar') s = s.replace(/[\u064B-\u0652\u0670\u0640]/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  if (lang === 'en') for (const [re, to] of CONTRACTIONS) s = s.replace(re, to);
  return s;
}

// Without accents: é→e, ñ→n, ä→a, ß→ss, œ→oe. Used to forgive a missing accent, never to accept a wrong word.
// Russian й is its own letter, not и with an accent, so it survives folding.
const fold = (s) => s.normalize('NFD').replace(/\u0438\u0306/g, '\u0439').replace(/[̀-ͯ]/g, '').replace(/[\u0653-\u0655]/g, '').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ß/g, 'ss').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
// German keyboards without umlauts: Mädchen can be typed as Maedchen.
const spellUmlauts = (s) => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

const tokens = (s) => (s ? s.split(' ') : []);

function distance(a, b) {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return prev[b.length];
}
const allowedSlip = (word) => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);

// One typo in one word is forgiven, unless the typed word is itself a real word (hablo for habla is grammar, not a slip).
function typoOnly(input, want, lexicon) {
  const a = tokens(input);
  const b = tokens(want);
  if (a.length !== b.length) return null;
  const diff = a.map((w, i) => [w, b[i]]).filter(([x, y]) => x !== y && fold(x) !== fold(y));
  if (diff.length !== 1) return null;
  const [typed, wanted] = diff[0];
  if (lexicon?.has(typed) || lexicon?.has(fold(typed))) return null;
  return distance(fold(typed), fold(wanted)) <= allowedSlip(wanted) ? { typed, wanted } : null;
}

const quote = (s) => `“${s}”`;
const sameWords = (a, b) => [...tokens(a)].sort().join(' ') === [...tokens(b)].sort().join(' ');

// Why an answer is wrong, compared with the closest accepted answer.
function diagnose(input, want, lang, wantShown) {
  const a = tokens(input);
  const b = tokens(want);
  if (sameWords(input, want)) return 'All the right words, in a different order.';
  const arts = ARTICLES[lang] ?? [];
  if (a.length === b.length) {
    const diff = a.map((w, i) => i).filter((i) => a[i] !== b[i] && fold(a[i]) !== fold(b[i]));
    if (diff.length === 1) {
      const i = diff[0];
      if (arts.includes(a[i]) && arts.includes(b[i]) && lang !== 'en') {
        const noun = b[i + 1] ? ` ${b[i + 1]}` : '';
        return `Check the article: it is ${quote(b[i] + noun)}.`;
      }
      if (fold(a[i]).slice(0, 3) === fold(b[i]).slice(0, 3) && lang !== 'en') return `Nearly. The form is ${quote(b[i])}, not ${quote(a[i])}.`;
      return `${quote(a[i])} should be ${quote(b[i])}.`;
    }
  }
  if (a.length + 1 === b.length) {
    const missing = b.find((w, i) => a[i] !== w);
    if (missing && sameWords(a.concat(missing).join(' '), want)) return `You left out ${quote(missing)}.`;
  }
  if (a.length === b.length + 1) {
    const extra = a.find((w, i) => b[i] !== w);
    if (extra && sameWords(b.concat(extra).join(' '), input)) return `${quote(extra)} is not needed here.`;
  }
  return null;
}

/**
 * answers: accepted answers, the first being the one to show. lang: language of the answer (es, fr, de or en).
 * options.lexicon: Set of real words in that language, so a "typo" that is really another word is not forgiven.
 * options.noun: true when the answer is a single noun with its article, which may then be left out with a reminder.
 * options.strict: no accent or typo forgiveness (for word tiles, where the spelling is given).
 */
// Mandarin is compared without spaces, so 我是 and 我 是, or "wo shi" and "woshi", are the same answer.
const compact = (s, lang) => (lang === 'zh' ? s.replace(/[\s']/g, '') : s);

function check(input, answers, lang, options = {}) {
  const typed = compact(norm(input, lang), lang);
  if (!typed) return { right: false, verdict: 'empty', expected: answers[0], note: null };
  const list = answers.map((a) => ({ shown: a, n: compact(norm(a, lang), lang) }));

  const exact = list.find((c) => c.n === typed);
  if (exact) return { right: true, verdict: 'exact', expected: exact.shown, note: null };
  if (options.strict) {
    const best = closest(typed, list);
    return { right: false, verdict: 'wrong', expected: best.shown, note: diagnose(typed, best.n, lang, best.shown) };
  }

  const accent = list.find((c) => fold(c.n) === fold(typed) || (lang === 'de' && fold(spellUmlauts(c.n)) === fold(spellUmlauts(typed))));
  if (accent) {
    const umlaut = lang === 'de' && /[äöüß]/.test(accent.n) && !/[äöüß]/.test(typed);
    // Pinyin may be typed without tone marks; that is simply right.
    if (lang === 'zh') return { right: true, verdict: 'exact', expected: accent.shown, note: null };
    return { right: true, verdict: 'accent', expected: accent.shown, note: umlaut ? `Right. Mind the umlauts: ${quote(accent.shown)}.` : `Right. Mind the accents: ${quote(accent.shown)}.` };
  }

  for (const c of list) {
    const slip = typoOnly(typed, c.n, options.lexicon);
    if (slip) return { right: true, verdict: 'typo', expected: c.shown, note: `Right, with a typo: ${quote(slip.typed)} is spelled ${quote(slip.wanted)}.` };
  }

  if (options.noun) {
    const arts = ARTICLES[lang] ?? [];
    for (const c of list) {
      const [art, ...rest] = tokens(c.n);
      if (!arts.includes(art)) continue;
      const bare = rest.join(' ');
      if (bare && (bare === typed || fold(bare) === fold(typed))) return { right: true, verdict: 'article', expected: c.shown, note: `Right. Learn it with its article: ${quote(c.shown)}.` };
    }
  }

  const best = closest(typed, list);
  return { right: false, verdict: 'wrong', expected: best.shown, note: diagnose(typed, best.n, lang, best.shown) };
}

function closest(typed, list) {
  let best = list[0];
  let score = Infinity;
  for (const c of list) {
    const d = distance(fold(typed), fold(c.n));
    if (d < score) [best, score] = [c, d];
  }
  return best;
}

// Every distinct word in a set of texts, for the lexicon.
function words(texts, lang) {
  const set = new Set();
  for (const t of texts) for (const w of tokens(norm(t, lang))) {
    set.add(w);
    set.add(fold(w));
  }
  return set;
}

module.exports = { check, norm, fold, tokens, distance, words, ARTICLES };
