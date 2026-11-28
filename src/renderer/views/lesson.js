// A lesson: a short note, new words, then exercises that use them. Ends with a summary of what was learned.
import { h, iconEl, api, toast, sound } from '../ui.js';
import { t, tn } from '../i18n.js';
import { runner } from '../exercise.js';
import { say, canSpeak } from '../voice.js';

export default function lesson(root, S, ctx) {
  const id = S.route.id;
  const shell = h('div.lesson');
  root.append(shell);
  let stop = null;
  let earned = 0;
  const started = Date.now();

  const xpChip = h('span.xp-chip', {}, '0 XP');
  const gain = (xp) => {
    if (!xp) return;
    earned += xp;
    xpChip.textContent = `+${earned} XP`;
    xpChip.classList.remove('bump');
    void xpChip.offsetWidth;
    xpChip.classList.add('bump');
  };

  api(window.fluent.lesson(id))
    .then((L) => {
      shell.classList.add(`lang-${L.course.id}`);
      const segs = h('div.segments', { role: 'img' });
      const leave = () => ctx.go({ name: 'course', id: L.course.id });
      const top = h(
        'header.lesson-top',
        {},
        h('button.btn.ghost.sm', { onclick: leave, title: t('Leave the lesson. Your place is saved.') }, iconEl('back')),
        h('div.title', {}, h('span.dot'), h('b', {}, L.title), h('span.small', {}, t('Lesson {n} of {of}', { n: L.number, of: L.of })), segs),
        xpChip,
      );
      const stage = h('div.lesson-body');
      shell.append(top, stage);
      stop = runner(stage, {
        steps: L.steps,
        course: L.course.id,
        S,
        start: L.position,
        progressEl: segs,
        onAnswer: async (step, index, r, { retry }) => {
          const res = await api(window.fluent.stepDone(id, index, { right: !!r.right, advance: !!r.right || r.passive || retry }));
          gain(res.xp);
          ctx.setProfile(res.profile);
          return res;
        },
        onDone: (tally) => finish(L, tally),
      });
    })
    .catch((e) => {
      toast(e.message);
      ctx.go({ name: 'courses' });
    });

  async function finish(L, tally) {
    stop?.();
    stop = null;
    try {
      const r = await api(window.fluent.lessonDone(id));
      gain(r.xp);
      ctx.setProfile(r.profile);
      await ctx.refreshCourses();
      sound.done();
      const minutes = Math.max(1, Math.round((Date.now() - started) / 60e3));
      const accuracy = tally.answered ? Math.round((tally.firstTry / tally.answered) * 100) : 100;
      shell.replaceChildren(
        h(
          'div.finish',
          {},
          h(
            'div.inner',
            {},
            h('p.label', {}, r.perfect ? t('Perfect lesson') : t('Lesson complete')),
            h('p.big', {}, `+${earned} XP`),
            h('h1.h2', {}, L.title),
            h(
              'div.tally',
              {},
              h('div', {}, h('span.label', {}, t('First try')), h('b', {}, `${accuracy}%`)),
              h('div', {}, h('span.label', {}, t('New words')), h('b', {}, String(r.newWords || L.words.length))),
              h('div', {}, h('span.label', {}, t('Time')), h('b', {}, tn(minutes, '{n} min|{n} min'))),
            ),
            h(
              'div.learned',
              {},
              L.words.map((w) => h('button.chip-word', { type: 'button', onclick: () => say(w.target, L.course.id), disabled: !canSpeak(L.course.id) }, h('b', {}, w.target), h('span', {}, w.en))),
            ),
            h('p.body', {}, L.done ? t('A good refresher. These words are already in your practice.') : t('These words join your practice. They come back tomorrow, then less and less often as you remember them.')),
            h(
              'div.row',
              {},
              r.next ? h('button.btn.lg.accent', { onclick: () => ctx.go({ name: 'lesson', id: r.next }), autofocus: true }, t('Next lesson'), iconEl('arrow')) : null,
              h('button.btn.lg.secondary', { onclick: () => ctx.go({ name: 'home' }), autofocus: !r.next }, t('Back to today')),
            ),
          ),
        ),
      );
      shell.querySelector('[autofocus]')?.focus();
    } catch (e) {
      toast(e.message);
    }
  }

  return () => stop?.();
}
