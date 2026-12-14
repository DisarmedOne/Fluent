// window.fluent for the browser: the same calls the desktop window makes over IPC (src/main/preload.js), answered
// here with the real engine. Progress is saved in this browser; the sign-in is shared with Margin and Indent.
import catalogCore from './courses-core.js';
import engineCore from './engine-core.js';
import learn from './learn-core.js';
import errors from './errors-core.js';
import paywall from './paywall-core.js';
import plan from './plan-core.js';
import { makeAccount } from './auth.js';
import { syncControl } from './appsync.js';

const { FluentError, friendly } = errors;
const KEY = 'fluent.state';

const fresh = () => ({
  version: 1,
  settings: { sound: true, motion: 'full', theme: 'system', dailyGoal: 60, textSize: 'm', rate: 0.9, autoplay: true, listening: true, voices: {} },
  onboarding: { done: false, goals: [], experience: null, course: null, minutes: 15, firstWin: false },
  profile: { xp: 0, streak: { count: 0, last: null }, daily: {}, answered: 0, firstTry: 0, lessonsDone: 0, reviewsDone: 0, challenges: {}, lightningBest: 0 },
  course: null,
  started: {},
  progress: {},
  position: {},
  words: {},
});

function load() {
  const base = fresh();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (!saved) return base;
    return { ...base, ...saved, settings: { ...base.settings, ...saved.settings }, onboarding: { ...base.onboarding, ...saved.onboarding }, profile: { ...base.profile, ...saved.profile } };
  } catch {
    return base;
  }
}
let state = load();
const S = () => state;
let sync = null; // the switch in Settings (appsync.js), set up below
const write = () => localStorage.setItem(KEY, JSON.stringify(state));
const save = async () => {
  try {
    write();
    sync?.touch();
  } catch {
    throw new FluentError('STORAGE', 'This browser has no room left to save your progress.');
  }
};

const catalog = catalogCore.load();
const engine = engineCore.createEngine(S, catalog);
const L = learn;

const acct = makeAccount({ Err: FluentError, state: S, save, describe: plan.describe });
sync = syncControl({
  app: 'fluent',
  local: S,
  apply: async (merged) => {
    Object.assign(state, merged);
    write();
  },
  token: acct.accessToken,
});
sync.now();
const publicAccount = () => {
  const a = acct.current();
  return a ? { email: a.email, name: S().account?.name ?? '' } : null;
};

const syncAccount = async () => {
  const result = await acct.handlers.sync();
  if (result.state === 'ok') {
    S().pro = result.plans;
    await save();
  }
  return result;
};
// Asks the server once more before saying no, so a plan bought a minute ago opens straight away.
async function proLocked() {
  if (!paywall.locked(S(), 'fluent')) return false;
  if (acct.current()) await syncAccount().catch(() => {});
  return paywall.locked(S(), 'fluent');
}
const lockedLesson = async (view) => view.pro && !view.done && (await proLocked());

const SETTINGS = { sound: 'boolean', motion: 'string', theme: 'string', dailyGoal: 'number', textSize: 'string', rate: 'number', autoplay: 'boolean', listening: 'boolean' };
const publicSettings = () => ({ ...S().settings });
const saving = (fn) => async (...args) => {
  const r = await fn(...args);
  await save();
  return r;
};

// A link from the home page can open a course: /app/fluent/?course=es
{
  const want = new URLSearchParams(location.search).get('course');
  if (want && catalog.byId[want] && S().onboarding.done) {
    engine.setCourse(want);
    save().catch(() => {});
  }
  if (want) history.replaceState(null, '', location.pathname);
}

const handlers = {
  boot: () => ({ settings: publicSettings(), onboarding: S().onboarding, profile: engine.profile(), courses: engine.courses(), course: S().course, version: 'web', account: publicAccount() }),
  sendCode: acct.handlers.sendCode,
  verifyCode: acct.handlers.verifyCode,
  signInWithGoogle: acct.handlers.signInWithGoogle,
  signOut: acct.handlers.signOut,
  sync: syncAccount,
  saveName: acct.handlers.saveName,
  deleteAccount: acct.handlers.deleteAccount,

  recommend: (goals) => L.recommend(Array.isArray(goals) ? goals : [], catalog.courses.map((c) => c.id)),
  saveOnboarding: saving((patch = {}) => {
    const o = S().onboarding;
    if (Array.isArray(patch.goals)) o.goals = patch.goals.filter((g) => typeof g === 'string').slice(0, 7);
    if (typeof patch.experience === 'string') o.experience = patch.experience;
    if (catalog.byId[patch.course]) {
      o.course = patch.course;
      engine.setCourse(patch.course);
    }
    if (typeof patch.minutes === 'number') {
      o.minutes = Math.max(5, Math.min(60, patch.minutes));
      S().settings.dailyGoal = Math.max(20, Math.round(o.minutes * 4));
    }
    if (patch.done) o.done = true;
    return { onboarding: o, settings: publicSettings() };
  }),
  firstWin: saving(() => {
    if (!S().onboarding.firstWin) {
      S().onboarding.firstWin = true;
      engine.award(10);
    }
    return engine.profile();
  }),

  courses: () => engine.courses(),
  setCourse: saving(engine.setCourse),
  lesson: async (id) => {
    const view = engine.lesson(id);
    if (await lockedLesson(view)) throw new FluentError('PRO', 'This lesson is part of Steelfable Pro.');
    return view;
  },
  stepDone: saving(engine.stepDone),
  lessonDone: saving(engine.lessonDone),
  savePosition: saving((id, index) => {
    engine.lesson(id);
    S().position[id] = Math.max(0, index | 0);
    return true;
  }),
  check: engine.mark,

  placement: (id) => {
    const c = engine.findCourse(id);
    return { questions: c.placement, units: c.units.map((u) => ({ id: u.id, title: u.title })) };
  },
  placementNext: (id, answers) => L.placementNext(engine.findCourse(id).placement, Array.isArray(answers) ? answers : []),
  placementFinish: saving((id, answers) => engine.placementFinish(id, Array.isArray(answers) ? answers : [])),

  home: engine.home,
  practice: engine.practice,
  rate: saving(engine.rate),
  drill: async (kind, opts) => {
    if (kind === 'listen' && (await proLocked())) throw new FluentError('PRO', 'Listening practice is part of Steelfable Pro.');
    return engine.drill(kind, opts);
  },
  drillDone: saving(engine.drillDone),
  challenge: engine.challenge,
  challengeDone: saving(engine.challengeDone),
  lightning: async (...args) => {
    if (await proLocked()) throw new FluentError('PRO', 'The lightning round is part of Steelfable Pro.');
    return engine.lightning(...args);
  },
  lightningDone: saving(engine.lightningDone),
  words: engine.words,
  progress: engine.progress,
  profile: engine.profile,

  setSettings: saving((patch = {}) => {
    for (const [k, v] of Object.entries(patch)) if (typeof v === SETTINGS[k]) S().settings[k] = v;
    if (patch.voices && typeof patch.voices === 'object') {
      for (const [lang, name] of Object.entries(patch.voices)) if (catalog.byId[lang] && (typeof name === 'string' || name === null)) S().settings.voices[lang] = name ? name.slice(0, 200) : null;
    }
    S().settings.dailyGoal = Math.min(500, Math.max(20, Math.round(S().settings.dailyGoal) || 60));
    S().settings.rate = Math.min(1.2, Math.max(0.5, S().settings.rate || 0.9));
    return publicSettings();
  }),
  syncStatus: () => sync.status(),
  setSync: (on) => sync.set(!!on),
  syncNow: () => sync.now().then(() => sync.status()),
  resetProgress: saving(async () => {
    const keep = { settings: S().settings, account: S().account };
    state = { ...fresh(), ...keep };
    await sync.set(false); // otherwise the saved copy would bring the progress straight back
    return true;
  }),
  reload: () => location.reload(),
  checkUpdate: () => ({ state: 'none' }),
  installUpdate: () => null,
  openData: () => null,
  openVoices: () => null,
  openPricing: () => window.open('/pricing/', '_blank', 'noopener'),
  proCheck: async (route) => {
    if (route.name === 'session' && ['listen', 'lightning'].includes(route.kind)) return proLocked();
    if (route?.name !== 'lesson') return false;
    try {
      return await lockedLesson(engine.lesson(route.id));
    } catch {
      return false;
    }
  },
  openWebsite: () => window.open('/fluent/', '_blank', 'noopener'),
  openSupport: () => window.open('/contact/', '_blank', 'noopener'),
  openTerms: () => window.open('/terms/', '_blank', 'noopener'),
  openPrivacy: () => window.open('/privacy/', '_blank', 'noopener'),
};

// Every handler answers { ok, data } or { ok: false, error }, as the desktop IPC does.
const api = {};
for (const [name, fn] of Object.entries(handlers)) {
  api[name] = async (...args) => {
    try {
      return { ok: true, data: await fn(...args) };
    } catch (e) {
      return { ok: false, error: friendly(e) };
    }
  };
}

// Calls with no answer to wait for.
Object.assign(api, {
  cancelGoogle: () => {},
  onGoogleReturn: () => {},
  toggleFullScreen: () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  },
  onFullScreen: (cb) => document.addEventListener('fullscreenchange', () => cb(!!document.fullscreenElement)),
  onUpdate: () => {},
});

paywall.refresh(S(), save).catch(() => {});
window.fluent = api;
