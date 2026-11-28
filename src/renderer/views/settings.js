// Settings: look and sound, voices, the daily goal, the account, updates and your data.
import { h, api, toast, ask, iconEl } from '../ui.js';
import { t } from '../i18n.js';
import { loadVoices, voicesFor, voiceFor, say } from '../voice.js';

export default function settings(root, S, ctx) {
  const set = async (patch) => {
    try {
      ctx.applySettings(await api(window.fluent.setSettings(patch)));
      draw();
    } catch (e) {
      toast(e.message);
    }
  };
  const seg = (key, options) =>
    h('div.seg', {}, options.map(([value, label]) => h('button', { 'aria-pressed': String(S.settings[key] === value), onclick: () => set({ [key]: value }) }, label)));
  const toggle = (key) => h('button.toggle', { role: 'switch', 'aria-checked': String(!!S.settings[key]), 'aria-label': key, onclick: () => set({ [key]: !S.settings[key] }) });
  const row = (title, note, control) => h('div.setting', {}, h('div.stack', {}, h('b', {}, title), note ? h('p.small', {}, note) : null), control);

  const page = h('div.page');
  root.append(page);

  // One row per course: which voice reads it aloud, or how to add one.
  const voiceRow = (c) => {
    const list = voicesFor(c.id);
    const current = voiceFor(c.id);
    if (!list.length) {
      return row(
        t('{lang} voice', { lang: c.name }),
        t('No {lang} voice is installed. In Windows, choose Add voices and install {lang}. It is free and works offline.', { lang: c.name }),
        h('div.row', {}, h('button.btn.sm', { onclick: () => window.fluent.openVoices() }, t('Add voices')), h('button.btn.sm.ghost', { onclick: async () => { await loadVoices(); draw(); } }, t('Check again'))),
      );
    }
    return row(
      t('{lang} voice', { lang: c.name }),
      t('Used for every {lang} word and sentence.', { lang: c.name }),
      h(
        'div.row',
        {},
        list.length > 1
          ? h('div.seg', {}, list.map((v) => h('button', { 'aria-pressed': String(v === current), onclick: () => set({ voices: { [c.id]: v.name } }) }, v.name.replace(/^Microsoft /, '').replace(/ - .*$/, ''))))
          : h('span.small', {}, current.name.replace(/^Microsoft /, '')),
        h('button.btn.sm.secondary', { onclick: () => say(c.hello, c.id) }, iconEl('speaker'), t('Test')),
      ),
    );
  };

  function draw() {
    const update = h('button.btn.sm.secondary', {
      onclick: async () => {
        try {
          const r = await api(window.fluent.checkUpdate());
          toast(r.status === 'current' ? t('Fluent is up to date.') : r.status === 'dev' ? t('Updates only work in the installed app.') : r.status === 'ready' ? t('An update is ready.') : t('Downloading version {v}…', { v: r.version }));
        } catch (e) {
          toast(e.message);
        }
      },
    }, t('Check for updates'));

    page.replaceChildren(
      h('div.page-head', {}, h('p.label', {}, t('Settings')), h('h1.h1', {}, t('Settings'))),
      h(
        'section.stack',
        {},
        h('p.label', {}, t('Look and feel')),
        h(
          'div.settings-list',
          {},
          row(t('Theme'), null, seg('theme', [['system', t('System')], ['light', t('Light')], ['dark', t('Dark')]])),
          row(t('Text size'), t('Size of the words and sentences in exercises.'), seg('textSize', [['s', 'S'], ['m', 'M'], ['l', 'L']])),
          row(t('Sounds'), t('Quiet tones for right answers and finished lessons.'), toggle('sound')),
          row(t('Motion'), null, seg('motion', [['full', t('Full')], ['system', t('System')], ['reduced', t('Reduced')]])),
          row(t('Daily goal'), t('XP to earn each day. A lesson is usually 100 to 200 XP.'), seg('dailyGoal', [[20, '20'], [40, '40'], [60, '60'], [100, '100'], [160, '160']])),
        ),
      ),
      h(
        'section.stack',
        {},
        h('p.label', {}, t('Listening')),
        h(
          'div.settings-list',
          {},
          ...S.courses.map(voiceRow),
          row(t('Speed'), t('How fast words and sentences are read. The slow button in exercises is slower still.'), seg('rate', [[0.75, t('Slow')], [0.9, t('Normal')], [1.05, t('Fast')]])),
          row(t('Play automatically'), t('Read words and sentences aloud as soon as they appear.'), toggle('autoplay')),
          row(t('Listening exercises'), t('Turn off to replace them with other exercises, for example in a quiet place.'), toggle('listening')),
        ),
      ),
      h(
        'section.stack',
        {},
        h('p.label', {}, t('Account and plan')),
        h(
          'div.settings-list',
          {},
          S.account
            ? row(t('Signed in'), S.account.email, h('div.row', {}, h('button.btn.sm.secondary', { onclick: async () => { await api(window.fluent.signOut()); S.account = null; S.guest = false; ctx.go({ name: 'onboarding', stage: 'account' }); } }, t('Sign out'))))
            : row(t('Not signed in'), t('An account is optional. It is the same free Steelfable account as Margin and Indent.'), h('button.btn.sm.secondary', { onclick: () => { S.guest = false; ctx.go({ name: 'onboarding', stage: 'account' }); } }, t('Sign in'))),
          row(t('Your plan'), t('Free plan. The first unit of every course is free; Pro lessons are open to everyone while Pro is not for sale.'), h('button.btn.sm', { onclick: () => window.fluent.openPricing() }, t('Upgrade'))),
          S.account
            ? row(t('Delete account'), t('Deletes your Steelfable account, also for Margin and Indent. Your progress on this computer stays.'), h('button.btn.sm.secondary', {
                onclick: async () => {
                  if (!(await ask(t('Delete your account?'), t('Your Steelfable account is deleted for good, also for Margin and Indent. This cannot be undone.'), { ok: t('Delete account'), danger: true }))) return;
                  try {
                    await api(window.fluent.deleteAccount());
                    S.account = null;
                    S.guest = false;
                    toast(t('Your account is deleted.'));
                    ctx.go({ name: 'onboarding', stage: 'account' });
                  } catch (e) {
                    toast(e.message);
                  }
                },
              }, t('Delete')))
            : null,
        ),
      ),
      h(
        'section.stack',
        {},
        h('p.label', {}, t('Fluent')),
        h(
          'div.settings-list',
          {},
          row(t('Version {v}', { v: S.version }), t('Fluent updates itself when a new version is out.'), update),
          row(t('Your data'), t('Progress and words are stored on this computer only.'), h('button.btn.sm.secondary', { onclick: () => window.fluent.openData() }, t('Open folder'))),
          row(t('Start over'), t('Erases all progress, XP and words on this computer, and shows onboarding again.'), h('button.btn.sm.secondary', {
            onclick: async () => {
              if (!(await ask(t('Erase all your progress?'), t('All progress, XP and learned words in Fluent are erased. This cannot be undone.'), { ok: t('Erase progress'), danger: true }))) return;
              await api(window.fluent.resetProgress());
              window.fluent.reload();
            },
          }, t('Erase progress'))),
          row(t('Help and feedback'), t('Questions, mistakes in a lesson, or ideas: we read everything.'), h('div.row', {}, h('button.btn.sm.secondary', { onclick: () => window.fluent.openSupport() }, t('Contact us')), h('button.btn.sm.ghost', { onclick: () => window.fluent.openWebsite() }, t('Website')))),
          row(t('Legal'), null, h('div.row', {}, h('button.link.quiet', { onclick: () => window.fluent.openPrivacy() }, t('Privacy policy')), h('button.link.quiet', { onclick: () => window.fluent.openTerms() }, t('Terms')))),
        ),
      ),
    );
  }
  draw();
}
