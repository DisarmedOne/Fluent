// Progress: rank, twenty weeks of activity, and each course with how strong its words are right now.
import { h, api, toast } from '../ui.js';
import { t, tn } from '../i18n.js';

export default function progress(root, S, ctx) {
  const page = h('div.page', {}, h('p.small', {}, t('Loading…')));
  root.append(page);
  api(window.fluent.progress())
    .then((d) => {
      const p = d.profile;
      const days = [];
      const now = new Date();
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const start = new Date(end);
      start.setDate(start.getDate() - (7 * 20 - 1) - end.getDay());
      for (const d0 = new Date(start); d0 <= end; d0.setDate(d0.getDate() + 1)) {
        const key = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`;
        const xp = p.daily[key] || 0;
        const level = xp === 0 ? '' : xp < 20 ? '.l1' : xp < 50 ? '.l2' : xp < 100 ? '.l3' : '.l4';
        days.push(h(`i${level}`, { title: `${d0.toLocaleDateString()}: ${xp} XP` }));
      }
      const active = Object.values(p.daily).filter((x) => x > 0).length;
      const accuracy = p.answered ? Math.round((p.firstTry / p.answered) * 100) : 0;
      const started = d.courses.filter((c) => c.started || c.done);

      page.replaceChildren(
        h('div.page-head', {}, h('p.label', {}, t('Progress')), h('h1.h1', {}, t(p.rank.name)), h('p.lede', {}, p.rank.next ? t('{n} XP to {rank}.', { n: p.rank.next.xp - p.xp, rank: t(p.rank.next.name) }) : t('The top rank. Well earned.'))),
        h(
          'div.grid3',
          {},
          h('div.panel', {}, h('div.stat', {}, h('span.label', {}, t('Total XP')), h('b', {}, p.xp.toLocaleString()), h('span.small', {}, tn(active, 'Active on {n} day|Active on {n} days')))),
          h('div.panel', {}, h('div.stat', {}, h('span.label', {}, t('Words learned')), h('b', {}, String(p.words)), h('span.small', {}, t('{n} strong right now', { n: p.strongWords })))),
          h('div.panel', {}, h('div.stat', {}, h('span.label', {}, t('Lessons')), h('b', {}, String(p.lessonsDone)), h('span.small', {}, t('{n}% of exercises right first time', { n: accuracy })))),
        ),
        h('section.panel', {}, h('div.spread', {}, h('p.label', {}, t('Activity')), h('span.small', {}, tn(p.streak, 'Streak: {n} day|Streak: {n} days'))), h('div.heat', { 'aria-label': t('XP per day over the last twenty weeks') }, days)),
        h('section.stack', {}, h('p.label', {}, t('Ranks')), h('ol.ranks', {}, d.ranks.map((r) => h(`li${p.xp >= r.xp ? '.reached' : ''}`, {}, h('b', {}, t(r.name)), h('span.small', {}, `${r.xp.toLocaleString()} XP`))))),
        ...started.map((c) => {
          const total = Math.max(1, c.learned);
          const part = (k) => `${Math.round((c.levels[k] / total) * 100)}%`;
          return h(
            `section.panel.lang-${c.id}`,
            {},
            h('div.spread', {}, h('div.kicker', {}, h('span.dot'), h('h2.h3', {}, c.name)), h('span.small', {}, t('{done} of {all} lessons · {xp} XP', { done: c.done, all: c.lessons, xp: c.xp }))),
            h('div.track', {}, h('i', { style: `width:${Math.round((c.done / c.lessons) * 100)}%; background: var(--lang)` })),
            h('p.small', {}, t('{n} of {all} words learned', { n: c.learned, all: c.words })),
            c.learned
              ? h('div.strength-bar', { 'aria-label': t('How strong your words are') }, h('i.strong', { style: `width:${part('strong')}` }), h('i.good', { style: `width:${part('good')}` }), h('i.shaky', { style: `width:${part('shaky')}` }))
              : null,
            c.learned
              ? h('div.row.legend', {}, h('span.level-chip.strong', {}, t('{n} strong', { n: c.levels.strong })), h('span.level-chip.good', {}, t('{n} good', { n: c.levels.good })), h('span.level-chip.shaky', {}, t('{n} fading', { n: c.levels.shaky })), h('button.link.quiet', { onclick: () => ctx.go({ name: 'words', course: c.id }) }, t('See every word')))
              : null,
          );
        }),
        ...(started.length ? [] : [h('div.empty', {}, h('p.h3', {}, t('Nothing here yet.')), h('p.body', {}, t('Finish a lesson and your courses and words appear here.')))]),
        h('p.small', {}, t('Strength is worked out from your answers: it rises when you get a word right, drops when you miss it, and fades a little each day without practice. The more often you get a word right, the slower it fades.')),
      );
    })
    .catch((e) => toast(e.message));
}
