// One course as a route: units in order, each lesson a stop with its words. Finished stops are filled in.
import { h, iconEl, api, toast, prose } from '../ui.js';
import { t, tn } from '../i18n.js';

const LEVEL_NAMES = { A1: 'Beginner', A2: 'Elementary', B1: 'Intermediate', B2: 'Upper intermediate' };

export default function course(root, S, ctx) {
  const c = S.courses.find((x) => x.id === S.route.id);
  if (!c) return ctx.go({ name: 'courses' });
  const page = h(`div.page.lang-${c.id}`);
  root.append(page);

  const open = async (lessonId) => {
    if (S.course !== c.id) {
      await api(window.fluent.setCourse(c.id)).catch((e) => toast(e.message));
      S.course = c.id;
    }
    ctx.go({ name: 'lesson', id: lessonId });
  };

  const showNote = (l) => {
    const dialog = h(
      'dialog.note-dialog',
      { 'aria-label': l.title, onclose: () => dialog.remove() },
      h('p.label', {}, t('Grammar note')),
      h('h2.h2', {}, l.title),
      prose(l.note),
      h('div.row', {}, h('button.btn', { autofocus: true, onclick: () => dialog.close() }, t('Close'))),
    );
    document.body.append(dialog);
    dialog.showModal();
  };

  page.append(
    h('div', {}, h('button.btn.ghost.sm', { onclick: () => ctx.go({ name: 'courses' }) }, iconEl('back'), t('All courses'))),
    h(
      'div.page-head',
      {},
      h('div.kicker', {}, h('span.dot'), h('span.label', {}, t('{done} of {all} lessons done', { done: c.done, all: c.lessons }))),
      h('h1.h1', {}, c.name, ' ', h('span.native', { lang: c.id }, c.native)),
      h('p.lede', {}, c.about),
      h(
        'div.row',
        { style: 'margin-top: var(--s2)' },
        c.next ? h('button.btn.accent', { onclick: () => open(c.next) }, c.done ? t('Continue') : t('Start the course'), iconEl('arrow')) : h('span.pill.good', {}, t('Complete')),
        h('button.btn.secondary', { onclick: () => ctx.go({ name: 'words', course: c.id }) }, iconEl('words'), t('Words and notes')),
        c.done < c.lessons ? h('button.btn.ghost', { onclick: () => ctx.go({ name: 'onboarding', stage: 'placement-only', course: c.id }) }, t('Already know some? Take the quick check')) : null,
      ),
    ),
    h(
      'div.units',
      {},
      c.units.map((u, ui) =>
        h(
          'section',
          {},
          u.level !== c.units[ui - 1]?.level ? h('div.level-head', {}, h('b', {}, u.level), h('span', {}, t(LEVEL_NAMES[u.level]))) : null,
          h(
            'div.unit-head',
            {},
            h('span.num', {}, String(ui + 1).padStart(2, '0')),
            h('div.stack', { style: '--gap: 2px' }, h('h2.h3', {}, u.title), h('p.small', {}, u.summary)),
            u.pro ? h('span.pill.pro', { title: t('Pro is not for sale yet, so these lessons are open to everyone for now.') }, 'Pro') : h('span.pill', {}, t('Free')),
          ),
          h(
            'ol.route',
            {},
            u.lessons.map((l) => {
              const state = l.done || l.placed ? 'done' : l.id === c.next ? 'next' : '';
              return h(
                `li.stop${state ? '.' + state : ''}`,
                {},
                h(
                  'button',
                  { disabled: !l.open && !l.placed, onclick: () => open(l.id) },
                  h('b', {}, l.title),
                  h('span.small', {}, l.done ? t('{xp} XP', { xp: l.xp }) : l.placed ? t('Skipped by quick check') : l.open ? t('{n} min', { n: l.minutes }) : iconEl('lock')),
                  h('span.stop-words', { lang: c.id }, l.words.slice(0, 6).join(' · ')),
                ),
                l.note && (l.done || l.placed || l.open) ? h('button.link.quiet.note-link', { type: 'button', onclick: () => showNote(l) }, iconEl('note'), t('Grammar note')) : null,
              );
            }),
          ),
        ),
      ),
    ),
  );
}
