// Practice: word review when words are due, plus drills that use the sentences of finished lessons.
import { h, iconEl, api, toast } from '../ui.js';
import { t, tn } from '../i18n.js';
import { canSpeak } from '../voice.js';

export default function practice(root, S, ctx) {
  const page = h('div.page', {}, h('p.small', {}, t('Loading…')));
  root.append(page);
  const voice = ['es', 'fr', 'de'].some(canSpeak);

  Promise.all([api(window.fluent.home()), api(window.fluent.profile())])
    .then(([home, p]) => {
      const started = S.courses.some((c) => c.done > 0);
      const tile = (ic, title, note, kind, { disabled = false, accent = false, count = null } = {}) =>
        h(
          `button.tile-big${accent ? '.accent' : ''}`,
          { type: 'button', disabled, onclick: () => ctx.go({ name: 'session', kind }) },
          h('span.ic', {}, iconEl(ic)),
          h('span.txt', {}, h('b', {}, title), h('span.small', {}, note)),
          count != null ? h('span.count-big', {}, String(count)) : iconEl('arrow'),
        );
      page.replaceChildren(
        h('div.page-head', {}, h('p.label', {}, t('Practice')), h('h1.h1', {}, p.due ? tn(p.due, '{n} word is ready for review.|{n} words are ready for review.') : t('Keep it fresh.')), h('p.lede', {}, t('Words come back just before you would forget them. A few minutes a day keeps them for good.'))),
        h(
          'div.tiles-big',
          {},
          tile('review', t('Word review'), p.due ? t('The words that are due now, then the weakest ones.') : p.words ? t('Nothing is due. Practise your weakest words instead.') : t('Finish a lesson to start your deck.'), 'review', { disabled: !p.words, accent: p.due > 0, count: p.due || null }),
          tile('bolt', t('Daily challenge'), home.challenge ? (home.challenge.done ? t('Done for today. A new one appears tomorrow.') : t('Five sentences to write yourself, picked for your weakest words. +40 XP.')) : t('Finish your first lesson to unlock it.'), 'challenge', { disabled: !home.challenge || home.challenge.done }),
          tile('ear', t('Listening'), voice ? t('Hear sentences from your lessons and type what you hear.') : t('Needs a Windows voice for your language. Add one in Settings.'), 'listen', { disabled: !started || !voice }),
          tile('pen', t('Write sentences'), t('Translate sentences from your lessons, typing every word.'), 'translate', { disabled: !started }),
          tile('courses', t('Build sentences'), t('Put words in order to make sentences you have learned. Good on a tired day.'), 'build', { disabled: !started }),
          tile('target', t('Lightning round'), p.lightningBest ? t('Match as many pairs as you can in a minute. Your best: {n}.', { n: p.lightningBest }) : t('Match as many pairs as you can in a minute.'), 'lightning', { disabled: p.words < 5 }),
        ),
        h(
          'div.grid3',
          {},
          h('div.panel', {}, h('div.stat', {}, h('span.label', {}, t('Words learned')), h('b', {}, String(p.words)), h('span.small', {}, t('{n} of them strong', { n: p.strongWords })))),
          h('div.panel', {}, h('div.stat', {}, h('span.label', {}, t('Reviews')), h('b', {}, String(p.reviewsDone)), h('span.small', {}, t('answered since you started')))),
          h('div.panel', {}, h('div.stat', {}, h('span.label', {}, t('First try')), h('b', {}, p.answered ? `${Math.round((p.firstTry / p.answered) * 100)}%` : '–'), h('span.small', {}, t('of lesson exercises')))),
        ),
      );
    })
    .catch((e) => toast(e.message));
}
