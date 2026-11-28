// First run: what Fluent is, the age check and account, goals, a suggested language, experience, a placement
// quiz for people who know some already, a daily goal, a voice check, and a first handful of words.
import { h, iconEl, api, toast, sound } from '../ui.js';
import { t } from '../i18n.js';
import { runner } from '../exercise.js';
import { say, canSpeak, loadVoices, hush } from '../voice.js';

const STAGES = ['intro', 'account', 'goals', 'pick', 'experience', 'placement', 'minutes', 'voice', 'firstwords', 'ready'];

const GOALS = [
  { id: 'travel', glyph: '→', name: 'Travel', note: 'Get by on holiday, and enjoy it more' },
  { id: 'work', glyph: '§', name: 'Work', note: 'Colleagues, clients or a career move' },
  { id: 'people', glyph: '&', name: 'Family and friends', note: 'Talk with people you care about' },
  { id: 'culture', glyph: '¶', name: 'Culture', note: 'Films, music, books and food' },
  { id: 'school', glyph: '+', name: 'School or exams', note: 'A course or a test to pass' },
  { id: 'moving', glyph: '⌂', name: 'Moving abroad', note: 'A new home in a new language' },
  { id: 'brain', glyph: '∞', name: 'Keep my mind sharp', note: 'A little challenge every day' },
];
const EXPERIENCE = [
  { id: 'none', name: 'Not at all', note: 'Start from the very first word.' },
  { id: 'little', name: 'A little', note: 'From school, an app or a holiday.' },
  { id: 'some', name: 'I can get by', note: 'I can order food and introduce myself.' },
];
const MINUTES = [
  { id: 5, name: '5 minutes', note: 'A few exercises a day' },
  { id: 10, name: '10 minutes', note: 'About a lesson every other day' },
  { id: 15, name: '15 minutes', note: 'About a lesson a day' },
  { id: 25, name: '25 minutes', note: 'Serious about it' },
];
const GREETINGS = [
  { lang: 'es', label: 'SPANISH', word: 'Hola', line: '¿Qué tal?', en: 'How are you?' },
  { lang: 'fr', label: 'FRENCH', word: 'Bonjour', line: 'Ça va ?', en: 'How are you?' },
  { lang: 'de', label: 'GERMAN', word: 'Hallo', line: 'Wie geht’s?', en: 'How are you?' },
];
const DRIFT = [
  'gracias café mañana la playa buenas noches el tren me gusta vamos siempre la ciudad mucho gusto',
  'merci beaucoup la gare ce soir je voudrais ensemble l’addition aujourd’hui bonsoir la plage',
  'danke schön der Bahnhof heute Abend ich möchte zusammen die Rechnung guten Morgen der Strand',
];

// Kept outside the view, so a redraw (or a trip to the browser for Google) keeps the answers.
const ob = { stage: 'intro', goals: new Set(), ranked: null, course: null, experience: null, minutes: 15, adult: false, codeSentTo: null, google: null, quiz: null, placed: null };

export default function onboarding(root, S, ctx) {
  const only = S.route.stage === 'placement-only';
  if (only) {
    ob.course = S.route.course;
    ob.quiz = null;
    ob.stage = 'placement';
  } else if (S.route.stage) ob.stage = S.route.stage;
  if (ob.stage === 'account' && (S.account || S.guest)) ob.stage = S.onboarding.done ? 'done' : 'goals';
  if (ob.stage === 'done') return ctx.enter();
  let stop = null;

  const go = (stage) => {
    stop?.();
    stop = null;
    hush();
    ob.stage = stage;
    draw();
  };
  const at = () => STAGES.indexOf(ob.stage);
  const course = (id = ob.course) => S.courses.find((c) => c.id === id);
  const step = (n) => h('p.label', {}, t('Step {n} of {all}', { n, all: 7 }));

  const top = () =>
    h(
      'div.ob-top',
      {},
      h('div.wordmark', { style: 'padding:0' }, h('b', {}, 'Fluent'), h('i')),
      ob.stage === 'intro' || only ? null : h('div.ob-steps', { 'aria-hidden': 'true' }, STAGES.slice(1).map((s, i) => h(`i${i < at() ? '.done' : ''}`))),
    );

  function draw() {
    const main = h('div.ob-main', {}, stages[ob.stage]());
    root.replaceChildren(h(`div.ob${ob.course ? `.lang-${ob.course}` : ''}`, {}, top(), main));
  }

  // ---------- intro: greetings typing themselves, words drifting behind ----------
  function intro() {
    const word = h('span.greet-word');
    const label = h('span.greet-label');
    const line = h('span.greet-line');
    const en = h('span.greet-en');
    const stageEl = h('div.greet', { 'aria-hidden': 'true' }, label, word, line, en);
    const reduce = document.documentElement.classList.contains('reduce-motion');
    let alive = true;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const type = async (el, text, speed) => {
      for (let n = 0; n <= text.length && alive; n++) {
        el.textContent = text.slice(0, n);
        await wait(speed + Math.random() * speed);
      }
    };
    (async () => {
      if (reduce) {
        const g = GREETINGS[0];
        Object.assign(stageEl.dataset, { lang: g.lang });
        label.textContent = g.label;
        word.textContent = g.word;
        line.textContent = g.line;
        en.textContent = g.en;
        return;
      }
      for (let i = 0; alive; i = (i + 1) % GREETINGS.length) {
        const g = GREETINGS[i];
        stageEl.dataset.lang = g.lang;
        stageEl.className = `greet lang-${g.lang}`;
        label.textContent = g.label;
        line.textContent = '';
        en.textContent = '';
        await type(word, g.word, 70);
        await wait(220);
        await type(line, g.line, 45);
        await wait(160);
        await type(en, g.en, 22);
        await wait(1900);
        stageEl.classList.add('out');
        await wait(380);
        stageEl.classList.remove('out');
        word.textContent = '';
      }
    })();
    stop = () => (alive = false);
    const drift = h('div.drift', { 'aria-hidden': 'true' }, DRIFT.map((row, i) => h(`div.drift-row.r${i}`, {}, h('span', {}, `${row} ${row} `), h('span', {}, `${row} ${row} `))));
    return h(
      'div.ob-card.wide',
      {},
      drift,
      h(
        'div.splash',
        {},
        h(
          'div.stack',
          { style: '--gap: var(--s4)' },
          h('p.label', {}, t('A Steelfable app')),
          h('h1.h1', {}, t('Learn a language by '), h('em', {}, t('using')), t(' it.')),
          h('p.lede', {}, t('Spanish, French and German from English. Short lessons where you hear, build and write real sentences, and a review that brings every word back before you forget it. No AI, no ads, and it all runs on your own computer.')),
          h('div.row', {}, h('button.btn.lg.accent', { onclick: () => go(S.account || S.guest ? 'goals' : 'account'), autofocus: true }, t('Get started'), iconEl('arrow'))),
        ),
        stageEl,
      ),
    );
  }

  // ---------- account and age ----------
  function account() {
    const holder = h('div');
    const ageBox = h('input', { type: 'checkbox', onchange: (e) => { ob.adult = e.target.checked; if (ob.adult) calm(); lock(); } });
    ageBox.checked = ob.adult;
    const ageRow = h('label.agecheck', {}, ageBox, h('span', {}, t('I am 18 or older.')));
    const ageNote = h('p.error-text', { role: 'alert' });
    const calm = () => {
      ageRow.classList.remove('missing', 'shake');
      ageNote.textContent = '';
    };
    const nudge = () => {
      ageRow.classList.remove('shake');
      void ageRow.offsetWidth;
      ageRow.classList.add('missing', 'shake');
      ageNote.textContent = t('Tick this box to continue.');
      ageBox.focus();
    };
    const skip = h('button.link.quiet', {
      type: 'button',
      onclick: async () => {
        if (!ob.adult) return nudge();
        try {
          await api(window.fluent.skipSignIn());
          S.guest = true;
          next();
        } catch (e) {
          toast(e.message);
        }
      },
    }, t('Not now: use Fluent without an account'));
    const lock = () => {
      for (const b of [...holder.querySelectorAll('[data-adult]'), skip]) b.setAttribute('aria-disabled', String(!ob.adult));
    };
    const next = () => (S.onboarding.done ? ctx.enter() : go('goals'));

    const form = () => {
      if (S.account) return next();
      if (ob.google === 'connecting') return holder.replaceChildren(h('p.small', { role: 'status' }, t('Connecting…')));
      if (ob.google === 'browser') {
        return holder.replaceChildren(
          h('div.stack', {}, h('p.small', { style: 'color: var(--ink)', role: 'status' }, t('Finish signing in with Google in your browser.')), h('div', {}, h('button.btn.sm.secondary', { onclick: () => window.fluent.cancelGoogle() }, t('Cancel')))),
        );
      }
      const asking = !ob.codeSentTo;
      const input = h('input.input', asking ? { type: 'email', autocomplete: 'email', placeholder: 'name@example.com', 'aria-label': t('Email address') } : { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '12', 'aria-label': t('Sign-in code') });
      const err = h('p.error-text', { role: 'alert' });
      const idle = asking ? t('Email me a code') : t('Sign in');
      const btn = h('button.btn.sm', { type: 'submit', 'data-adult': '' }, idle);
      const runIt = async (busy, work) => {
        btn.disabled = true;
        btn.textContent = busy;
        err.textContent = '';
        try {
          await work();
        } catch (e) {
          err.textContent = e.message;
          btn.disabled = false;
          btn.textContent = idle;
        }
      };
      const google = async () => {
        if (!ob.adult) return nudge();
        ob.google = 'browser';
        form();
        window.fluent.onGoogleReturn(() => {
          ob.google = 'connecting';
          if (holder.isConnected) form();
        });
        try {
          S.account = await api(window.fluent.signInWithGoogle());
        } catch (e) {
          if (e.code !== 'CANCELLED') toast(e.message);
        }
        ob.google = null;
        if (holder.isConnected) form();
      };
      holder.replaceChildren(
        h(
          'form.stack',
          {
            novalidate: true,
            style: '--gap: var(--s2); max-width: 400px',
            onsubmit: (e) => {
              e.preventDefault();
              if (!ob.adult) return nudge();
              if (asking) runIt(t('Sending…'), async () => { ob.codeSentTo = await api(window.fluent.sendCode(input.value)); form(); holder.querySelector('input')?.focus(); });
              else runIt(t('Checking…'), async () => { S.account = await api(window.fluent.verifyCode(ob.codeSentTo, input.value)); ob.codeSentTo = null; form(); });
            },
          },
          asking ? h('div', {}, h('button.btn.secondary', { type: 'button', onclick: google, 'data-adult': '' }, t('Continue with Google'))) : null,
          asking ? h('p.small', {}, t('Or use your email')) : h('p.small', { style: 'color: var(--ink)' }, t('Enter the code we sent to {email}.', { email: ob.codeSentTo })),
          input,
          err,
          h('div.row', {}, btn, asking ? null : h('button.link.quiet', { type: 'button', onclick: () => { ob.codeSentTo = null; form(); } }, t('Use a different email'))),
        ),
      );
      lock();
    };
    form();
    return h(
      'div.ob-card',
      { style: 'max-width: 620px' },
      h('p.label', {}, t('Before you start')),
      h('h1.h1', {}, t('Your Steelfable account')),
      h('p.lede', {}, t('An account is optional. It is the same free account as Margin and Indent. Your lessons and progress stay on this computer either way.')),
      ageRow,
      ageNote,
      h('p.hint', {}, `${t('By continuing, you agree to the terms.')} `, h('button.link.quiet', { type: 'button', onclick: () => window.fluent.openTerms() }, t('Terms')), ' · ', h('button.link.quiet', { type: 'button', onclick: () => window.fluent.openPrivacy() }, t('Privacy policy'))),
      holder,
      h('div', {}, skip),
    );
  }

  // ---------- goals ----------
  function goals() {
    const cont = h('button.btn.lg', { disabled: !ob.goals.size, onclick: async () => { ob.ranked = await api(window.fluent.recommend([...ob.goals])); go('pick'); } }, t('Continue'), iconEl('arrow'));
    return h(
      'div.ob-card',
      {},
      step(1),
      h('h1.h1', {}, t('Why are you learning?')),
      h('p.lede', {}, t('Pick as many as you like. It helps us suggest a language.')),
      h(
        'div.choices',
        {},
        GOALS.map((g) =>
          h('button.choice', {
            type: 'button',
            'aria-pressed': String(ob.goals.has(g.id)),
            onclick: (e) => {
              if (ob.goals.has(g.id)) ob.goals.delete(g.id);
              else ob.goals.add(g.id);
              e.currentTarget.setAttribute('aria-pressed', String(ob.goals.has(g.id)));
              cont.disabled = !ob.goals.size;
              sound.flip();
            },
          }, h('span.glyph', {}, g.glyph), h('b', {}, t(g.name)), h('span', {}, t(g.note))),
        ),
      ),
      h('div.row', {}, cont),
    );
  }

  // ---------- pick a language ----------
  function pick() {
    const best = ob.ranked[0];
    const choose = async (id) => {
      ob.course = id;
      await api(window.fluent.saveOnboarding({ goals: [...ob.goals], course: id }));
      go('experience');
    };
    return h(
      'div.ob-card.wide',
      {},
      step(2),
      h('h1.h1', {}, t('Which language?')),
      h(
        'div.lang-cards',
        {},
        ob.ranked.map((r, i) => {
          const c = course(r.id);
          return h(
            `button.lang-card.lang-${c.id}${i === 0 ? '.best' : ''}`,
            { type: 'button', onclick: () => choose(c.id), onfocus: () => canSpeak(c.id) && say(c.hello, c.id), autofocus: i === 0 },
            i === 0 ? h('span.ribbon', {}, t('Suggested for you')) : null,
            h('span.hello', { lang: c.id }, c.hello),
            h('h2.h2', {}, c.name),
            h('span.native', { lang: c.id }, c.native),
            h('p.small', {}, t(r.reason)),
            h('span.small.count', {}, t('{n} lessons · {w} words', { n: c.lessons, w: c.words })),
          );
        }),
      ),
      h('p.small', {}, t('You can add another language later, or learn two at once.')),
      h('div.row', {}, h('button.btn.ghost', { onclick: () => go('goals') }, iconEl('back'), t('Back'))),
    );
  }

  // ---------- experience ----------
  function experience() {
    const c = course();
    return h(
      'div.ob-card',
      {},
      step(3),
      h('h1.h1', {}, t('How much {lang} do you know?', { lang: c.name })),
      h(
        'div.choices',
        {},
        EXPERIENCE.map((x) =>
          h('button.choice', {
            type: 'button',
            'aria-pressed': String(ob.experience === x.id),
            onclick: async () => {
              ob.experience = x.id;
              await api(window.fluent.saveOnboarding({ experience: x.id }));
              ob.quiz = null;
              go(x.id === 'none' ? 'minutes' : 'placement');
            },
          }, h('b', {}, t(x.name)), h('span', {}, t(x.note))),
        ),
      ),
      h('div.row', {}, h('button.btn.ghost', { onclick: () => go('pick') }, iconEl('back'), t('Back'))),
    );
  }

  // ---------- placement ----------
  function placement() {
    const card = h('div.ob-card', {}, h('p.small', {}, t('Loading…')));
    (async () => {
      ob.quiz ??= { data: await api(window.fluent.placement(ob.course)), answers: [] };
      askOne();
    })().catch((e) => toast(e.message));

    const askOne = async () => {
      const q = ob.quiz;
      const index = await api(window.fluent.placementNext(ob.course, q.answers));
      if (index == null) return finish();
      const item = q.data.questions[index];
      const feedback = h('div');
      const options = h(
        'div.options',
        {},
        item.options.map((o, i) =>
          h('button.option', {
            type: 'button',
            onclick: (e) => {
              const right = i === item.answer;
              for (const b of options.children) b.disabled = true;
              e.currentTarget.classList.add(right ? 'right' : 'wrong');
              options.children[item.answer].classList.add('right');
              (right ? sound.right : sound.wrong)();
              q.answers.push({ right });
              feedback.replaceChildren(h(`div.callout${right ? '.good' : ''}`, {}, h('b', {}, right ? t('Right.') : t('Not quite.')), item.why), h('div.row', { style: 'margin-top: var(--s3)' }, h('button.btn', { onclick: askOne }, t('Next'), iconEl('arrow'))));
              feedback.querySelector('button').focus();
            },
          }, h('b', {}, String.fromCharCode(65 + i)), h('span', {}, o)),
        ),
      );
      card.replaceChildren(
        h('p.label', {}, t('Quick check · question {n}', { n: q.answers.length + 1 })),
        h('h2.h2', {}, item.question),
        h('p.small', {}, t('No pressure: this only decides where you start. Guess if you are not sure.')),
        options,
        feedback,
      );
    };
    const finish = async () => {
      ob.placed = await api(window.fluent.placementFinish(ob.course, ob.quiz.answers));
      ctx.setProfile(ob.placed.profile);
      const right = ob.quiz.answers.filter((a) => a.right).length;
      card.replaceChildren(
        h('p.label', {}, t('Your starting point')),
        h('h1.h1', {}, ob.placed.unit === 0 ? t('Start at the beginning.') : t('Skip ahead to unit {n}.', { n: ob.placed.unit + 1 })),
        h('p.lede', {}, t('You answered {right} of {total} correctly.', { right, total: ob.quiz.answers.length }), ' ', ob.placed.unit === 0 ? t('The first unit moves quickly when you already know it.') : t('You start in "{unit}". The words you skipped go into your review, so you can check you still know them.', { unit: ob.placed.unitTitle })),
        h('div.row', {}, h('button.btn.lg', { onclick: async () => {
          if (!only) return go('minutes');
          await ctx.refreshCourses();
          ob.stage = 'intro';
          ctx.go({ name: 'course', id: ob.course });
        }, autofocus: true }, t('Continue'), iconEl('arrow'))),
      );
    };
    return card;
  }

  // ---------- daily goal ----------
  function minutes() {
    return h(
      'div.ob-card',
      {},
      step(4),
      h('h1.h1', {}, t('How much time a day?')),
      h('p.lede', {}, t('Little and often is how languages stick. You can change this in Settings.')),
      h(
        'div.choices',
        {},
        MINUTES.map((m) =>
          h('button.choice', {
            type: 'button',
            'aria-pressed': String(ob.minutes === m.id),
            onclick: async () => {
              ob.minutes = m.id;
              const r = await api(window.fluent.saveOnboarding({ minutes: m.id }));
              ctx.applySettings(r.settings);
              go('voice');
            },
          }, h('b', {}, t(m.name)), h('span', {}, t(m.note))),
        ),
      ),
    );
  }

  // ---------- can you hear it? ----------
  function voice() {
    const c = course();
    const card = h('div.ob-card');
    const drawVoice = () => {
      const ok = canSpeak(c.id);
      card.replaceChildren(
        step(5),
        h('h1.h1', {}, t('Can you hear it?')),
        ok
          ? h(
              'div.stack',
              {},
              h('p.lede', {}, t('Every {lang} word and sentence in Fluent is read aloud by a recorded voice. It works offline. Turn your sound on and press play.', { lang: c.name })),
              h('div.hear', {}, h('button.speak.huge', { type: 'button', onclick: () => say(c.hello, c.id), title: t('Play') }, iconEl('speaker')), h('span.hello', { lang: c.id }, c.hello)),
              h('div.row', {}, h('button.btn.lg.accent', { onclick: () => go('firstwords'), autofocus: true }, t('I can hear it'), iconEl('arrow')), h('button.btn.lg.ghost', { onclick: async () => { ctx.applySettings(await api(window.fluent.setSettings({ listening: false }))); go('firstwords'); } }, t('Continue without sound'))),
            )
          : h(
              'div.stack',
              {},
              h('p.lede', {}, t('To hear {lang}, Windows needs its free {lang} voice. It takes about a minute to add, and works offline.', { lang: c.name })),
              h(
                'ol.voice-steps',
                {},
                h('li', {}, t('Press Open speech settings below.')),
                h('li', {}, t('Next to Manage voices, choose Add voices.')),
                h('li', {}, t('Search for {lang}, tick {native}, and choose Add.', { lang: c.name, native: { es: 'Spanish (Spain)', fr: 'French (France)', de: 'German (Germany)' }[c.id] })),
                h('li', {}, t('When it has installed, come back here and press Check again.')),
              ),
              h('div.row', {}, h('button.btn.lg.accent', { onclick: () => window.fluent.openVoices() }, t('Open speech settings')), h('button.btn.lg.secondary', { onclick: async () => { await loadVoices(); drawVoice(); if (canSpeak(c.id)) say(c.hello, c.id); else toast(t('No {lang} voice yet. It can take a minute after installing.', { lang: c.name })); } }, t('Check again'))),
              h('button.link.quiet', { onclick: async () => { ctx.applySettings(await api(window.fluent.setSettings({ listening: false }))); go('firstwords'); } }, t('Skip for now: listening exercises are left out until a voice is added')),
            ),
      );
      if (ok) setTimeout(() => card.isConnected && say(c.hello, c.id), 350);
    };
    drawVoice();
    return card;
  }

  // ---------- the first words ----------
  function firstwords() {
    const c = course();
    const card = h('div.ob-card.wide');
    const stage = h('div.ob-run');
    card.append(step(6), h('h1.h1', {}, t('Your first {lang} words.', { lang: c.name })), stage);
    api(window.fluent.words(c.id))
      .then((units) => {
        const first = units[0].lessons[0].words.filter((w) => w.target !== 'no').slice(0, 4);
        const steps = [
          { kind: 'learn', words: first.map((w) => ({ target: w.target, en: w.en, key: w.key })) },
          { kind: 'match', pairs: first.map((w) => ({ target: w.target, en: w.en })) },
        ];
        stop = runner(stage, {
          steps,
          course: c.id,
          S,
          retry: false,
          onDone: async () => {
            stop?.();
            stop = null;
            sound.done();
            const p = await api(window.fluent.firstWin()).catch(() => null);
            if (p) ctx.setProfile(p);
            stage.replaceChildren(h('div.celebrate', {}, h('p.big', {}, '+10 XP'), h('p.lede', {}, t('Four words, matched. Every lesson works like this: meet a few words, use them, then put them into sentences.')), h('button.btn.lg.accent', { onclick: () => go('ready'), autofocus: true }, t('Continue'), iconEl('arrow'))));
            stage.querySelector('button').focus();
          },
        });
      })
      .catch((e) => toast(e.message));
    card.append(h('button.link.quiet', { onclick: () => go('ready') }, t('Skip this')));
    return card;
  }

  // ---------- ready ----------
  function ready() {
    const c = course();
    const finish = async (toLesson) => {
      await api(window.fluent.saveOnboarding({ done: true, course: ob.course }));
      S.onboarding.done = true;
      S.course = ob.course;
      await ctx.refreshCourses();
      await ctx.refreshProfile();
      const fresh = S.courses.find((x) => x.id === ob.course);
      ob.stage = 'intro';
      if (toLesson && fresh.next) ctx.go({ name: 'lesson', id: fresh.next });
      else ctx.enter();
    };
    return h(
      'div.ob-card',
      {},
      step(7),
      h('h1.h1', {}, t('Your route is ready.')),
      h(
        'div.grid3',
        {},
        h('div.panel', {}, h('p.label', {}, t('Course')), h('p.h3', {}, c.name), h('p.small', {}, t('{n} lessons in {u} units', { n: c.lessons, u: c.units.length }))),
        h('div.panel', {}, h('p.label', {}, t('Daily goal')), h('p.h3', {}, t('{n} minutes', { n: ob.minutes })), h('p.small', {}, t('{xp} XP a day', { xp: Math.max(20, ob.minutes * 4) }))),
        h('div.panel', {}, h('p.label', {}, t('How it works')), h('p.small', {}, t('Meet new words, hear them, then build and write sentences with them. Every answer is checked as you go, and words come back for review before you forget them.'))),
      ),
      h('div.row', {}, h('button.btn.lg.accent', { onclick: () => finish(true), autofocus: true }, t('Start the first lesson'), iconEl('arrow')), h('button.btn.lg.secondary', { onclick: () => finish(false) }, t('Look around first'))),
    );
  }

  const stages = { intro, account, goals, pick, experience, placement, minutes, voice, firstwords, ready };
  draw();
  return () => {
    stop?.();
    hush();
  };
}
