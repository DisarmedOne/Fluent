// Runs a list of exercises one at a time, with the check / continue bar at the bottom. Used by lessons, practice,
// the daily challenge and onboarding. Mistakes come back once at the end, so every exercise is finished right.
import { h, iconEl, api, sound, prose, inline, shuffle } from './ui.js';
import { t } from './i18n.js';
import { say, canSpeak, hush } from './voice.js';
import { langName, langKeys, genderOf, dirOf } from './lang.js';

const PRAISE = ['Right.', 'Correct.', 'Nice.', 'Exactly.', 'Well done.'];

let listenPausedUntil = 0;

// A target-language text with its reading (pinyin) under it, when the course gives one.
const rd = (text, step) => (step.ruby?.[text] ? h('span.ruby', {}, text, h('span.reading', {}, step.ruby[text])) : text);

export function title(step, course) {
  const lang = t(langName(course));
  switch (step.kind) {
    case 'read': return t('A little grammar');
    case 'learn': return step.words.length === 1 ? t('A new word') : t('New words');
    case 'match': return t('Match the pairs');
    case 'choose': return step.dir === 'to-en' ? t('What does this mean?') : t('How do you say this in {lang}?', { lang });
    case 'type': return step.dir === 'to-en' ? t('Write this in English') : t('Write this in {lang}', { lang });
    case 'build': return step.dir === 'to-en' ? t('Build this in English') : t('Build this in {lang}', { lang });
    case 'listen': return t('Type what you hear');
    case 'gap': return t('Fill the gap');
    default: return '';
  }
}

// A play button that reads text aloud. Hidden when no voice for the language is installed.
export function speakBtn(text, course, { big = false, slow = false } = {}) {
  if (!canSpeak(course)) return null;
  return h(`button.speak${big ? '.big' : ''}${slow ? '.slow' : ''}`, { type: 'button', title: slow ? t('Play slowly') : t('Play'), onclick: (e) => { e.stopPropagation(); say(text, course, { slow }); } }, iconEl(slow ? 'slow' : 'speaker'));
}

function keyRow(input, lang) {
  const letters = langKeys(lang);
  if (!letters.length) return null;
  return h(
    'div.keys',
    { 'aria-label': t('Special letters') },
    letters.map((ch) =>
      h('button', {
        type: 'button',
        tabindex: '-1',
        onmousedown: (e) => e.preventDefault(),
        onclick: () => {
          const { selectionStart: a, selectionEnd: b, value } = input;
          input.value = value.slice(0, a) + ch + value.slice(b);
          input.selectionStart = input.selectionEnd = a + ch.length;
          input.dispatchEvent(new Event('input'));
          input.focus();
        },
      }, ch),
    ),
  );
}

// ---------- one exercise each ----------
// Every builder returns { el, ready, check(), focus(), onShow(), keys? } and calls setReady when it can be checked.

function read(step) {
  return { el: h('div.ex-read', {}, prose(step.text)), ready: true, passive: true };
}

function learn(step, { course, autoplay }) {
  const cards = step.words.map((w) => {
    const g = genderOf(course, w.target);
    return h(
      'button.word-card',
      { type: 'button', onclick: () => say(w.target, course) },
      h('span.target', {}, rd(w.target, step)),
      h('span.en', {}, w.en),
      g ? h('span.gender', {}, t(g)) : null,
      canSpeak(course) ? h('span.speak-hint', {}, iconEl('speaker')) : null,
    );
  });
  return {
    el: h('div.ex-learn', {}, h('div.word-cards', {}, cards), h('p.small', {}, canSpeak(course) ? t('Click a word to hear it. Say it out loud with the voice.') : t('Read each word out loud.'))),
    ready: true,
    passive: true,
    onShow: () => autoplay && say(step.words[0].target, course),
  };
}

function match(step, { course, setReady, finish }) {
  const left = shuffle(step.pairs.map((p, i) => ({ text: p.target, i })));
  const right = shuffle(step.pairs.map((p, i) => ({ text: p.en, i })));
  let picked = null;
  let mistakes = 0;
  let solved = 0;
  const pick = (btn, side, item) => {
    if (btn.disabled) return;
    if (side === 'l') say(item.text, course);
    if (!picked || picked.side === side) {
      picked?.btn.classList.remove('picked');
      picked = { btn, side, item };
      btn.classList.add('picked');
      return;
    }
    const ok = picked.item.i === item.i;
    const pair = [picked.btn, btn];
    picked.btn.classList.remove('picked');
    picked = null;
    if (ok) {
      sound.right();
      for (const b of pair) {
        b.disabled = true;
        b.classList.add('matched');
      }
      if (++solved === step.pairs.length) finish({ right: true, firstTry: mistakes === 0 });
    } else {
      mistakes++;
      sound.wrong();
      for (const b of pair) {
        b.classList.remove('nope');
        void b.offsetWidth;
        b.classList.add('nope');
      }
    }
  };
  const col = (items, side) => h('div.match-col', {}, items.map((it) => {
    const b = h(`button.match-item${side === 'l' ? '.target' : ''}`, { type: 'button', onclick: () => pick(b, side, it) }, side === 'l' ? rd(it.text, step) : it.text);
    return b;
  }));
  setReady(false);
  return { el: h('div.ex-match', {}, col(left, 'l'), col(right, 'r')), ready: false, auto: true };
}

function choose(step, { course, setReady, autoplay }) {
  let chosen = -1;
  const target = step.dir === 'to-en';
  const options = h(
    'div.options',
    {},
    step.options.map((o, i) =>
      h('button.option', {
        type: 'button',
        onclick: () => select(i),
      }, h('b', {}, String(i + 1)), h('span', { lang: target ? 'en' : course }, target ? o : rd(o, step))),
    ),
  );
  const select = (i) => {
    chosen = i;
    [...options.children].forEach((b, k) => b.classList.toggle('picked', k === i));
    if (!target) say(step.options[i], course);
    setReady(true);
  };
  return {
    el: h('div.ex-choose', {}, h('div.prompt', {}, target ? speakBtn(step.speak, course, { big: true }) : null, h(`p.prompt-text${target ? '.target' : ''}`, {}, target ? rd(step.prompt, step) : step.prompt)), options),
    ready: false,
    keys: (n) => n >= 1 && n <= step.options.length && select(n - 1),
    onShow: () => target && autoplay && say(step.speak, course),
    check: async () => {
      const right = chosen === step.answer;
      [...options.children].forEach((b, k) => {
        b.disabled = true;
        b.classList.toggle('right', k === step.answer);
        b.classList.toggle('wrong', k === chosen && !right);
      });
      return { right, verdict: right ? 'exact' : 'wrong', expected: step.options[step.answer], note: null };
    },
  };
}

function typed(step, { course, setReady, autoplay }) {
  const lang = step.lang;
  const input = h('textarea.answer', { rows: 2, spellcheck: 'false', autocomplete: 'off', lang, dir: dirOf(lang), placeholder: lang === 'en' ? t('Type in English') : t('Type in {lang}', { lang: t(langName(lang)) }), 'aria-label': t('Your answer') });
  input.addEventListener('input', () => setReady(!!input.value.trim()));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) e.preventDefault();
  });
  const fromTarget = step.dir === 'to-en';
  return {
    el: h(
      'div.ex-type',
      {},
      h('div.prompt', {}, fromTarget ? speakBtn(step.speak, course, { big: true }) : null, fromTarget ? speakBtn(step.speak, course, { slow: true }) : null, h(`p.prompt-text${fromTarget ? '.target' : ''}`, {}, fromTarget ? rd(step.prompt, step) : step.prompt)),
      input,
      lang === 'en' ? null : keyRow(input, lang),
    ),
    ready: false,
    focus: () => input.focus(),
    onShow: () => fromTarget && autoplay && say(step.speak, course),
    check: async () => {
      input.readOnly = true;
      return api(window.fluent.check(input.value, step.answers, lang, { noun: step.noun }));
    },
  };
}

function build(step, { course, setReady, autoplay }) {
  const placed = [];
  const fromTarget = step.dir === 'to-en';
  const answer = h('div.tiles.answer-line', { 'aria-label': t('Your sentence'), dir: fromTarget ? null : dirOf(course) });
  const bank = h('div.tiles.bank', { dir: fromTarget ? null : dirOf(course) });
  const tiles = step.tiles.map((text, i) => {
    const b = h('button.tile', { type: 'button', lang: fromTarget ? 'en' : course, onclick: () => toggle(i) }, fromTarget ? text : rd(text, step));
    bank.append(b);
    return b;
  });
  const draw = () => {
    answer.replaceChildren(...placed.map((i) => h('button.tile', { type: 'button', onclick: () => toggle(i) }, fromTarget ? step.tiles[i] : rd(step.tiles[i], step))));
    tiles.forEach((b, i) => b.classList.toggle('used', placed.includes(i)));
    setReady(placed.length > 0);
  };
  const toggle = (i) => {
    const at = placed.indexOf(i);
    if (at >= 0) placed.splice(at, 1);
    else {
      placed.push(i);
      if (!fromTarget) say(step.tiles[i], course);
    }
    sound.flip();
    draw();
  };
  return {
    el: h('div.ex-build', {}, h('div.prompt', {}, fromTarget ? speakBtn(step.speak, course, { big: true }) : null, h(`p.prompt-text${fromTarget ? '.target' : ''}`, {}, fromTarget ? rd(step.prompt, step) : step.prompt)), answer, bank),
    ready: false,
    backspace: () => {
      if (placed.length) {
        placed.pop();
        draw();
      }
    },
    onShow: () => fromTarget && autoplay && say(step.speak, course),
    check: async () => {
      for (const b of [...tiles, ...answer.children]) b.disabled = true;
      return api(window.fluent.check(placed.map((i) => step.tiles[i]).join(' '), step.answers, step.lang, { strict: true }));
    },
  };
}

function listen(step, ctx) {
  const { course, setReady, S, swap } = ctx;
  if (!canSpeak(course) || !S.settings.listening || Date.now() < listenPausedUntil) {
    if (step.fallback) return build(step.fallback, ctx);
    return typed({ ...step, kind: 'type', dir: 'to-target', prompt: step.en }, ctx);
  }
  const input = h('textarea.answer', { rows: 2, spellcheck: 'false', autocomplete: 'off', lang: course, dir: dirOf(course), placeholder: t('Type what you hear'), 'aria-label': t('What you heard') });
  input.addEventListener('input', () => setReady(!!input.value.trim()));
  input.addEventListener('keydown', (e) => e.key === 'Enter' && !e.shiftKey && e.preventDefault());
  return {
    el: h(
      'div.ex-listen',
      {},
      h('div.listen-row', {}, speakBtn(step.speak, course, { big: true }), speakBtn(step.speak, course, { slow: true })),
      input,
      keyRow(input, course),
      h('button.link.quiet', { type: 'button', onclick: () => { listenPausedUntil = Date.now() + 15 * 60e3; swap(); } }, t('I cannot listen now')),
    ),
    ready: false,
    focus: () => input.focus(),
    onShow: () => say(step.speak, course),
    check: async () => {
      input.readOnly = true;
      return api(window.fluent.check(input.value, step.answers, course, { noun: step.noun }));
    },
  };
}

function gap(step, { course, setReady }) {
  let value = '';
  let options = null;
  let input = null;
  const slot = h('span.slot');
  if (step.mode === 'type') {
    input = h('input.gap-input', { type: 'text', spellcheck: 'false', autocomplete: 'off', lang: course, dir: dirOf(course), size: Math.max(4, step.answers[0].length + 1), 'aria-label': t('The missing word') });
    input.addEventListener('input', () => {
      value = input.value;
      setReady(!!value.trim());
    });
    slot.append(input);
  } else {
    slot.textContent = '  ';
    options = h('div.gap-options', {}, step.options.map((o, i) => h('button.tile', { type: 'button', onclick: (e) => {
      value = o;
      slot.textContent = o;
      slot.classList.add('filled');
      [...options.children].forEach((b) => b.classList.toggle('picked', b === e.currentTarget));
      setReady(true);
    } }, h('b', {}, String(i + 1)), ' ', rd(o, step))));
  }
  return {
    el: h('div.ex-gap', {}, h('p.gap-sentence', { lang: course, dir: dirOf(course) }, rd(step.before, step), slot, rd(step.after, step)), h('p.small.gap-en', {}, step.en), options, input ? keyRow(input, course) : null),
    ready: false,
    focus: () => input?.focus(),
    keys: options ? (n) => options.children[n - 1]?.click() : null,
    check: async () => {
      if (input) input.readOnly = true;
      for (const b of options?.children ?? []) b.disabled = true;
      const r = await api(window.fluent.check(value, step.answers, course, { strict: step.mode !== 'type' }));
      slot.classList.add(r.right ? 'right' : 'wrong');
      return r;
    },
  };
}

const BUILDERS = { read, learn, match, choose, type: typed, build, listen, gap };

// ---------- the runner ----------
/**
 * steps: exercises. course: es, fr or de. S: app state (settings). start: first index.
 * onAnswer(step, index, result, { retry }) -> optional { xp }. onStep(index) after moving on. onDone(summary).
 */
export function runner(root, { steps, course, S, start = 0, retry = true, onAnswer, onStep, onDone, progressEl }) {
  const queue = steps.slice(start).map((step, k) => ({ step, index: start + k, retry: false }));
  let at = 0;
  let current = null;
  let state = 'asking'; // asking -> answered
  let busy = false;
  const tally = { answered: 0, firstTry: 0, mistakes: 0 };

  const stage = h('div.ex-stage');
  const head = h('div.ex-head');
  const footMsg = h('div.msg');
  const btn = h('button.btn.lg', { type: 'button' }, t('Check'));
  const skip = h('button.btn.ghost', { type: 'button', hidden: true }, t('Skip'));
  const foot = h('div.ex-foot', {}, h('div.inner', {}, footMsg, skip, btn));
  const body = h('div.ex-body', {}, h('div.ex-inner', {}, head, stage));
  root.replaceChildren(body, foot);

  const drawProgress = () => {
    if (!progressEl) return;
    const total = queue.length;
    progressEl.replaceChildren(...queue.map((q, i) => h(`i${i < at ? '.done' : i === at ? '.now' : ''}${q.retry ? '.again' : ''}`)));
    progressEl.setAttribute('aria-label', t('Exercise {n} of {total}', { n: Math.min(at + 1, total), total }));
  };

  const setReady = (ready) => {
    if (state === 'asking') btn.disabled = !ready;
  };

  function show() {
    hush();
    if (at >= queue.length) return onDone?.(tally);
    const item = queue[at];
    window.__step = item.step; // read by the screenshot script in dev/
    state = 'asking';
    busy = false;
    foot.className = 'ex-foot';
    footMsg.replaceChildren();
    drawProgress();
    const ctx = { course, S, setReady, autoplay: S.settings.autoplay, finish: (r) => answered(r), swap: () => show() };
    current = BUILDERS[item.step.kind](item.step, ctx);
    head.replaceChildren(...[item.retry ? h('p.label.again', {}, t('One more try')) : null, h('h1.h2', {}, title(item.step, course))].filter(Boolean));
    stage.replaceChildren(current.el);
    stage.className = `ex-stage kind-${item.step.kind}`;
    btn.textContent = current.passive ? t('Continue') : t('Check');
    btn.disabled = current.passive ? false : !current.ready;
    btn.hidden = !!current.auto;
    skip.hidden = current.passive || current.auto;
    body.scrollTop = 0;
    requestAnimationFrame(() => {
      current.focus?.();
      if (!current.focus && !current.auto) btn.focus();
    });
    current.onShow?.();
  }

  async function check() {
    if (busy || state !== 'asking') return;
    if (current.passive) return answered({ right: true, passive: true });
    busy = true;
    try {
      answered(await current.check());
    } catch (e) {
      busy = false;
      footMsg.replaceChildren(h('p.small', {}, e.message));
    }
  }

  async function answered(r) {
    const item = queue[at];
    state = 'answered';
    busy = false;
    btn.hidden = false;
    btn.disabled = false;
    skip.hidden = true;
    btn.textContent = t('Continue');
    if (!r.passive) {
      tally.answered++;
      if (r.right && !item.retry) tally.firstTry++;
      if (!r.right) tally.mistakes++;
      (r.right ? sound.right : sound.wrong)();
      if (!r.right && retry && !item.retry) queue.push({ ...item, retry: true });
      const say1 = item.step.speakAnswer ?? (item.step.kind === 'listen' ? item.step.speak : null);
      if (say1 && S.settings.autoplay && item.step.kind !== 'listen') say(say1, course);
      foot.className = `ex-foot ${r.right ? 'good' : 'bad'}`;
      const meaning = item.step.kind === 'listen' ? item.step.en : null;
      footMsg.replaceChildren(...[
        h('b', {}, r.right ? t(PRAISE[Math.floor(Math.random() * PRAISE.length)]) : t('Not quite.')),
        r.expected && (!r.right || r.verdict !== 'exact') ? h('span', {}, t('Answer:'), ' ', h('span.expected', { lang: item.step.lang ?? course }, r.expected)) : null,
        r.note ? h('span.note', {}, inline(t(r.note))) : null,
        meaning ? h('span.note', {}, t('It means: {en}', { en: meaning })) : null,
      ].filter(Boolean));
      drawProgress();
    }
    let extra = null;
    try {
      extra = await onAnswer?.(item.step, item.index, r, { retry: item.retry });
    } catch (e) {
      footMsg.append(h('span.note', {}, e.message));
    }
    if (extra?.xp) footMsg.append(h('span.xp', {}, `+${extra.xp} XP`));
    if (r.passive) return next();
    if (current.auto) return setTimeout(() => queue[at] === item && state === 'answered' && next(), 650);
    btn.focus();
  }

  function next() {
    at++;
    onStep?.(queue[at - 1].index);
    show();
  }

  btn.addEventListener('click', () => (state === 'asking' ? check() : next()));
  skip.addEventListener('click', () => answered({ right: false, verdict: 'skipped', expected: queue[at].step.answers?.[0] ?? queue[at].step.options?.[queue[at].step.answer] ?? '', note: null }));
  const onKey = (e) => {
    if (e.defaultPrevented && e.key !== 'Enter') return;
    if (document.querySelector('dialog[open]')) return;
    const typing = e.target.matches?.('input, textarea');
    if (e.key === 'Enter') {
      if (e.target.matches?.('button') && !e.target.isSameNode(btn) && state === 'asking') return;
      if (state === 'asking' && btn.disabled) return;
      e.preventDefault();
      if (state === 'asking') check();
      else next();
      return;
    }
    if (typing || state !== 'asking') return;
    if (/^[1-9]$/.test(e.key) && current.keys) current.keys(Number(e.key));
    if (e.key === 'Backspace' && current.backspace) current.backspace();
  };
  document.addEventListener('keydown', onKey);
  show();
  return () => {
    hush();
    document.removeEventListener('keydown', onKey);
  };
}
