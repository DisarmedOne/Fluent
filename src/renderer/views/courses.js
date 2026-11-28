// The three courses, with how far you are in each.
import { h, iconEl } from '../ui.js';
import { t, tn } from '../i18n.js';

export default function courses(root, S, ctx) {
  root.append(
    h(
      'div.page',
      {},
      h('div.page-head', {}, h('p.label', {}, t('Courses')), h('h1.h1', {}, t('Pick a language.')), h('p.lede', {}, t('Every course starts from zero and teaches from English. The first unit is free; the rest is Pro, and open to everyone while Pro is not for sale.'))),
      h(
        'div.course-cards',
        {},
        S.courses.map((c) =>
          h(
            `button.course-card.lang-${c.id}`,
            { onclick: () => ctx.go({ name: 'course', id: c.id }) },
            h('span.hello', { lang: c.id }, c.hello),
            h('h2.h2', {}, c.name),
            h('p.small', {}, c.about),
            h('div.track', {}, h('i', { style: `width:${Math.round((c.done / c.lessons) * 100)}%; background: var(--lang)` })),
            h(
              'div.foot',
              {},
              h('span.small', {}, c.done ? t('{done} of {all} lessons · {w} words', { done: c.done, all: c.lessons, w: c.learned }) : t('{n} lessons · {w} words', { n: c.lessons, w: c.words })),
              c.id === S.course ? h('span.pill.good', {}, t('Current')) : h('span.small', {}, iconEl('arrow')),
            ),
          ),
        ),
      ),
      h('p.small', {}, t('More languages are planned. Each course is written by hand and checked exercise by exercise before it is added.')),
    ),
  );
}
