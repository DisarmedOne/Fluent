// A practice session in full screen: word review, a listening or translation drill, today's challenge, or the
// lightning round. The route says which: { name: 'session', kind, course }.
import { h, iconEl, api, toast, sound, shuffle } from '../ui.js';
import { t, tn } from '../i18n.js';
import { runner } from '../exercise.js';
import { canSpeak, say } from '../voice.js';

const TITLES = { review: 'Word review', listen: 'Listening', translate: 'Write sentences', build: 'Build sentences', challenge: 'Daily challenge', lightning: 'Lightning round' };

export default function session(root, S, ctx) {
  const { kind } = S.route;
  const shell = h('div.lesson');
  root.append(shell);
  let stop = null;
  let earned = 0;
  const xpChip = h('span.xp-chip', {}, '0 XP');
  const gain = (xp) => {
    if (!xp) return;
    earned += xp;
    xpChip.textContent = `+${earned} XP`;
  };
  const segs = h('div.segments');
  const leave = () => ctx.go({ name: 'practice' });
  shell.append(h('header.lesson-top', {}, h('button.btn.ghost.sm', { onclick: leave, title: t('Back to practice') }, iconEl('back')), h('div.title', {}, h('b', {}, t(TITLES[kind])), segs), xpChip));
  const stage = h('div.lesson-body');
  shell.append(stage);
  const courseOf = (step) => step.lang && step.lang !== 'en' ? step.lang : (step.keys?.[0] ?? step.key ?? '').split(':')[0] || S.course || 'es';

  const empty = (title, text) => stage.replaceChildren(h('div.finish', {}, h('div.inner', {}, h('h1.h2', {}, title), h('p.body', {}, text), h('div.row', {}, h('button.btn.lg', { onclick: leave, autofocus: true }, t('Back to practice'))))));

  const done = (text, extra) => {
    sound.done();
    stage.replaceChildren(h('div.finish', {}, h('div.inner', {}, h('p.label', {}, t('Done')), h('p.big', {}, `+${earned} XP`), h('h1.h2', {}, text), extra ?? null, h('div.row', {}, h('button.btn.lg.accent', { onclick: leave, autofocus: true }, t('Back to practice')), h('button.btn.lg.secondary', { onclick: () => ctx.go({ name: 'home' }) }, t('Today'))))));
  };

  // Sessions mix languages when you learn several, so each step speaks its own language.
  const run = (steps, onAnswer, onDone) => {
    const byCourse = steps.map(courseOf);
    let i = 0;
    const next = () => {
      // Runs one language at a time; a session rarely mixes, and when it does the groups follow each other.
      const course = byCourse[i];
      const group = [];
      while (i < steps.length && byCourse[i] === course) group.push(steps[i++]);
      stop?.();
      stop = runner(stage, { steps: group, course, S, progressEl: segs, onAnswer, onDone: (tally) => (i < steps.length ? (merge(tally), next()) : onDone(merge(tally))) });
    };
    const total = { answered: 0, firstTry: 0, mistakes: 0 };
    const merge = (x) => {
      total.answered += x.answered;
      total.firstTry += x.firstTry;
      total.mistakes += x.mistakes;
      return total;
    };
    next();
  };

  const rating = (r, retry) => (!r.right ? 0 : retry || r.verdict !== 'exact' ? 1 : 2);

  if (kind === 'review') {
    api(window.fluent.practice({ voice: S.settings.listening && ['es', 'fr', 'de'].some(canSpeak), course: S.route.course ?? null }))
      .then((p) => {
        if (!p.steps.length) return empty(t('Nothing to review yet.'), t('Finish a lesson and its words come here for review.'));
        const rated = new Set();
        run(
          p.steps,
          async (step, _i, r, { retry }) => {
            if (step.kind === 'match') {
              const res = await api(window.fluent.drillDone(step.keys, true));
              ctx.setProfile(res);
              return null;
            }
            // Each word is scheduled by its first answer in the session.
            if (rated.has(step.key) || !step.key) return null;
            rated.add(step.key);
            const prof = await api(window.fluent.rate(step.key, rating(r, retry)));
            ctx.setProfile(prof);
            const xp = r.right ? 4 : 1;
            gain(xp);
            return { xp };
          },
          (tally) => done(tn(rated.size, '{n} word reviewed|{n} words reviewed'), h('p.body', {}, t('{n} right the first time. Words you knew come back later; the ones you missed come back sooner.', { n: tally.firstTry }))),
        );
      })
      .catch((e) => toast(e.message));
  } else if (['listen', 'translate', 'build'].includes(kind)) {
    api(window.fluent.drill(kind, { course: S.route.course ?? null }))
      .then((steps) => {
        if (!steps.length) return empty(t('Nothing here yet.'), t('Finish a lesson first. Its sentences are used here.'));
        run(
          steps,
          async (step, _i, r, { retry }) => {
            if (retry) return null;
            const prof = await api(window.fluent.drillDone(step.keys ?? [], r.right));
            ctx.setProfile(prof);
            const xp = r.right ? 6 : 1;
            gain(xp);
            return { xp };
          },
          (tally) => done(t('{right} of {all} right the first time.', { right: tally.firstTry, all: steps.length })),
        );
      })
      .catch((e) => toast(e.message));
  } else if (kind === 'challenge') {
    api(window.fluent.challenge())
      .then((c) => {
        if (!c) return empty(t('No challenge yet.'), t('Finish your first lesson and a new challenge appears every day.'));
        if (c.done) return empty(t('Done for today.'), t('A new challenge appears tomorrow, picked for the words you find hardest.'));
        run(
          c.steps,
          async () => null,
          async (tally) => {
            const r = await api(window.fluent.challengeDone(tally.firstTry));
            ctx.setProfile(r.profile);
            gain(r.xp);
            done(t('Challenge complete.'), h('p.body', {}, t('{right} of {all} right the first time.', { right: tally.firstTry, all: c.steps.length })));
          },
        );
      })
      .catch((e) => toast(e.message));
  } else if (kind === 'lightning') {
    api(window.fluent.lightning())
      .then((words) => {
        if (words.length < 5) return empty(t('Learn a few more words first.'), t('The lightning round needs at least five learned words.'));
        stop = lightning(stage, words, async (pairs) => {
          const r = await api(window.fluent.lightningDone(pairs));
          ctx.setProfile(r.profile);
          gain(r.xp);
          done(tn(pairs, '{n} pair in a minute|{n} pairs in a minute'), r.best ? h('p.body', {}, t('A new personal best.')) : h('p.body', {}, t('Your best is {n}.', { n: r.profile.lightningBest })));
        });
      })
      .catch((e) => toast(e.message));
  }

  return () => stop?.();
}

// Sixty seconds of matching pairs. Every right pair is replaced by a new one, so the board never empties.
function lightning(stage, words, onEnd) {
  let pool = shuffle(words);
  let pairs = 0;
  let left = 60;
  let picked = null;
  const clock = h('p.clock', {}, '60');
  const score = h('p.score', {}, '0');
  const board = h('div.lightning');
  const cols = [h('div.match-col'), h('div.match-col')];
  board.append(...cols);
  stage.replaceChildren(h('div.ex-body', {}, h('div.ex-inner', {}, h('div.spread', {}, h('div', {}, h('p.label', {}, t('Seconds')), clock), h('div', {}, h('p.label', {}, t('Pairs')), score)), board)));
  const live = [];
  const take = () => {
    if (!pool.length) pool = shuffle(words);
    return pool.pop();
  };
  const slot = (w, i) => ({ w, a: h('button.match-item.target', { type: 'button', lang: w.lang }), b: h('button.match-item', { type: 'button' }), i });
  const draw = () => {
    const a = live.map((x) => x.a);
    const b = shuffle(live.map((x) => x.b));
    cols[0].replaceChildren(...a);
    cols[1].replaceChildren(...b);
  };
  const fill = (x, w) => {
    x.w = w;
    x.a.textContent = w.target;
    x.b.textContent = w.en;
    x.a.className = 'match-item target';
    x.b.className = 'match-item';
  };
  const choose = (x, side) => {
    if (left <= 0) return;
    const btn = side === 'a' ? x.a : x.b;
    if (side === 'a') say(x.w.target, x.w.lang);
    if (!picked || picked.side === side) {
      picked?.btn.classList.remove('picked');
      picked = { x, side, btn };
      btn.classList.add('picked');
      return;
    }
    const other = picked;
    picked = null;
    other.btn.classList.remove('picked');
    if (other.x === x || other.x.w.en === x.w.en) {
      sound.right();
      pairs++;
      score.textContent = String(pairs);
      const used = new Set(live.map((y) => y.w.key));
      let w = take();
      for (let tries = 0; used.has(w.key) && tries < 10; tries++) w = take();
      fill(other.x, w);
      if (other.x !== x) fill(x, take());
      draw();
    } else {
      sound.wrong();
      for (const b of [btn, other.btn]) {
        b.classList.remove('nope');
        void b.offsetWidth;
        b.classList.add('nope');
      }
    }
  };
  for (let i = 0; i < Math.min(5, words.length); i++) {
    const x = slot(take(), i);
    fill(x, x.w);
    x.a.addEventListener('click', () => choose(x, 'a'));
    x.b.addEventListener('click', () => choose(x, 'b'));
    live.push(x);
  }
  draw();
  const timer = setInterval(() => {
    left--;
    clock.textContent = String(left);
    clock.classList.toggle('low', left <= 10);
    if (left <= 0) {
      clearInterval(timer);
      onEnd(pairs);
    }
  }, 1000);
  return () => clearInterval(timer);
}
