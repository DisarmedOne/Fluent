// Today: the next lesson, words to review, today's challenge, and the words that are fading.
import { h, iconEl, api, toast } from '../ui.js';
import { t, tn } from '../i18n.js';
import { say, canSpeak } from '../voice.js';

export default function home(root, S, ctx) {
  const page = h('div.page', {}, h('p.small', {}, t('Loading…')));
  root.append(page);

  api(window.fluent.home())
    .then((d) => {
      const c = d.course;
      const hour = new Date().getHours();
      const hello = hour < 12 ? t('Good morning.') : hour < 18 ? t('Good afternoon.') : t('Good evening.');
      const pct = Math.round((c.done / c.lessons) * 100);

      const next = d.next
        ? h(
            `section.hero-next.lang-${c.id}`,
            {},
            h(
              'div.stack',
              { style: '--gap: 10px' },
              h('div.kicker', {}, h('span.dot'), h('span.label', {}, `${c.name} · ${d.next.unit}`), d.next.pro ? h('span.pill.pro', {}, 'Pro') : null),
              h('h1.h1', {}, d.next.title),
              h('div.meta', {}, h('span.small', {}, t('About {n} minutes', { n: d.next.minutes })), h('span.small', {}, tn(d.next.steps, '{n} exercise|{n} exercises')), d.next.position ? h('span.pill', {}, t('In progress')) : null),
              h('div.word-preview', {}, d.next.words.map((w) => h('span', { lang: c.id }, w))),
            ),
            h('button.btn.lg.accent', { onclick: () => ctx.go({ name: 'lesson', id: d.next.id }), autofocus: true }, d.next.position ? t('Continue') : t('Start lesson'), iconEl('arrow')),
          )
        : h(
            `section.hero-next.lang-${c.id}`,
            {},
            h('div.stack', { style: '--gap: 10px' }, h('span.label', {}, c.name), h('h1.h1', {}, t('Course complete.')), h('p.body', {}, t('Every lesson in {name} is done. Keep your words fresh with practice, or start another language.', { name: c.name }))),
            h('button.btn.lg', { onclick: () => ctx.go({ name: 'courses' }) }, t('Choose a course')),
          );

      const task = (ic, title, note, done, onclick) =>
        h(`button.task${done ? '.done' : ''}`, { onclick, disabled: done }, h('span.ic', {}, iconEl(done ? 'check' : ic)), h('span.txt', {}, h('b', {}, title), h('span.small', {}, note)), done ? null : iconEl('arrow'));

      const tasks = h(
        'div.stack',
        { style: '--gap: var(--s2)' },
        h('p.label', {}, t("Today's practice")),
        task('review', d.due ? tn(d.due, '{n} word to review|{n} words to review') : t('No words due'), d.due ? t('A few minutes now saves relearning them later.') : t('Words come back here when it is time to see them again.'), !d.due, () => ctx.go({ name: 'session', kind: 'review' })),
        d.challenge
          ? task('bolt', t('Daily challenge'), d.challenge.done ? t('Done for today. A new one tomorrow.') : t('Five sentences picked for your weakest words. +40 XP.'), d.challenge.done, () => ctx.go({ name: 'session', kind: 'challenge' }))
          : task('bolt', t('Daily challenge'), t('Finish your first lesson to unlock daily challenges.'), true),
        task('target', t('Lightning round'), t('One minute, as many pairs as you can.'), S.profile.words < 5, () => ctx.go({ name: 'session', kind: 'lightning' })),
      );

      const weak = d.weak.length
        ? h(
            'div.panel',
            {},
            h('p.label', {}, t('Fading words')),
            h(
              'div.weak',
              {},
              d.weak.map((w) =>
                h(
                  `div.weak-row.lang-${w.course}`,
                  {},
                  canSpeak(w.course) ? h('button.speak.tiny', { type: 'button', title: t('Play'), onclick: () => say(w.target, w.course) }, iconEl('speaker')) : h('span.dot'),
                  h('span', {}, h('b', { lang: w.course }, w.target), ' ', h('span.small', {}, w.en)),
                  h('div.track', {}, h('i', { style: `width:${Math.round(w.strength * 100)}%` })),
                ),
              ),
            ),
            h('p.small', {}, t('Words fade unless you use them. Reviews bring them back.')),
          )
        : h('div.panel', {}, h('p.label', {}, t('Fading words')), h('p.small', {}, t('Nothing yet. As you learn, the words that are fading show up here.')));

      const p = S.profile;
      page.replaceChildren(
        ...[
          h('div.page-head', {}, h('p.label', {}, new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })), h('h1.h1', {}, hello, ' ', h('span.hello', { lang: c.id }, c.hello))),
          next,
          h('div.grid2', {}, tasks, weak),
          h(
            'div.grid3',
            {},
            h('div.panel', {}, h('div.stat', {}, h('span.label', {}, t('Course progress')), h('b', {}, `${pct}%`), h('span.small', {}, t('{done} of {all} lessons in {name}', { done: c.done, all: c.lessons, name: c.name })))),
            h('div.panel', {}, h('div.stat', {}, h('span.label', {}, t('Words learned')), h('b', {}, String(c.learned)), h('span.small', {}, t('of {n} in this course', { n: c.words })))),
            h('div.panel', {}, h('div.stat', {}, h('span.label', {}, t('Streak')), h('b', {}, tn(p.streak, '{n} day|{n} days')), h('span.small', {}, p.streak ? t('One exercise a day keeps it going.') : t('Practise today to start one.')))),
          ),
          d.others.length
            ? h(
                'div.stack',
                { style: '--gap: var(--s2)' },
                h('p.label', {}, t('Your other courses')),
                h('div.row', {}, d.others.map((o) => h(`button.btn.secondary.lang-${o.id}`, { onclick: async () => { await api(window.fluent.setCourse(o.id)); S.course = o.id; ctx.go({ name: 'home' }); } }, h('span.dot'), `${o.name} · ${o.done}/${o.lessons}`))),
              )
            : null,
        ].filter(Boolean),
      );
    })
    .catch((e) => toast(e.message));
}
