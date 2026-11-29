// Words and notes: every word of a course, how strong it is now, and each lesson's grammar note. Searchable.
import { h, iconEl, api, toast, prose } from '../ui.js';
import { t, tn } from '../i18n.js';
import { say, canSpeak } from '../voice.js';
import { genderOf } from '../lang.js';

const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').toLowerCase();

export default function words(root, S, ctx) {
  let courseId = S.route.course ?? S.course ?? S.courses[0].id;
  let filter = 'all';
  let query = '';
  let data = null;
  const page = h('div.page');
  const list = h('div.word-list');
  root.append(page);

  const tabs = () =>
    h('div.seg', {}, S.courses.map((c) => h(`button.lang-${c.id}`, { 'aria-pressed': String(c.id === courseId), onclick: () => { courseId = c.id; load(); } }, c.name)));
  const filters = () =>
    h('div.seg', {}, [['all', t('All')], ['learned', t('Learned')], ['shaky', t('Fading')], ['new', t('Not yet')]].map(([k, label]) => h('button', { 'aria-pressed': String(filter === k), onclick: () => { filter = k; drawHead(); drawList(); } }, label)));
  const search = h('input.input.search', { type: 'search', placeholder: t('Search in both languages'), 'aria-label': t('Search words'), oninput: (e) => { query = fold(e.target.value.trim()); drawList(); } });
  const head = h('div.word-tools');

  function drawHead() {
    head.replaceChildren(tabs(), h('div.row', {}, h('div.search-wrap', {}, iconEl('search'), search), filters()));
  }

  function drawList() {
    if (!data) return;
    const keep = (w) =>
      (filter === 'all' || (filter === 'learned' && w.learned) || (filter === 'shaky' && w.learned && w.strength < 0.5) || (filter === 'new' && !w.learned)) &&
      (!query || fold(w.target).includes(query) || w.ens.some((e) => fold(e).includes(query)));
    let shown = 0;
    const units = data
      .map((u) => {
        const lessons = u.lessons
          .map((l) => {
            const ws = l.words.filter(keep);
            shown += ws.length;
            if (!ws.length && (query || filter !== 'all')) return null;
            return h(
              'section.word-lesson',
              {},
              h(
                'div.spread',
                {},
                h('h3.h3', {}, l.title, l.done ? h('span.pill.good', { style: 'margin-left: 10px' }, t('Done')) : null),
                l.note ? h('details.note-inline', {}, h('summary', {}, iconEl('note'), t('Grammar note')), prose(l.note)) : null,
              ),
              h(
                'ul.words',
                {},
                ws.map((w) => {
                  const g = genderOf(courseId, w.target);
                  return h(
                    `li${w.learned ? '' : '.unlearned'}`,
                    {},
                    canSpeak(courseId) ? h('button.speak.tiny', { type: 'button', title: t('Play'), onclick: () => say(w.target, courseId) }, iconEl('speaker')) : h('span'),
                    h('b', { lang: courseId }, w.reading ? h('span.ruby', {}, w.target, h('span.reading', {}, w.reading)) : w.target),
                    h('span.en', {}, w.ens.join(', '), g ? h('span.gender-tag', {}, t(g)) : null),
                    w.learned ? h('div.track', { title: t('Strength {n}%', { n: Math.round(w.strength * 100) }) }, h('i', { style: `width:${Math.round(w.strength * 100)}%` })) : h('span.small', {}, t('not yet')),
                    w.learned ? h(`span.level-chip.${w.level}`, {}, t(w.level)) : h('span'),
                  );
                }),
              ),
            );
          })
          .filter(Boolean);
        return lessons.length ? h('div.word-unit', {}, h('p.label', {}, u.title), ...lessons) : null;
      })
      .filter(Boolean);
    list.replaceChildren(...(shown || units.length ? units : [h('div.empty', {}, h('p.h3', {}, t('No words match.')), h('p.body', {}, t('Try another spelling, or search in English.')))]));
  }

  async function load() {
    try {
      data = await api(window.fluent.words(courseId));
      const c = S.courses.find((x) => x.id === courseId);
      page.className = `page lang-${courseId}`;
      page.replaceChildren(
        h('div.page-head', {}, h('p.label', {}, t('Words and notes')), h('h1.h1', {}, c.name), h('p.lede', {}, tn(c.learned, '{n} word learned so far, out of {all} in the course.|{n} words learned so far, out of {all} in the course.', { all: c.words }))),
        head,
        list,
      );
      drawHead();
      drawList();
    } catch (e) {
      toast(e.message);
    }
  }
  load();
}
