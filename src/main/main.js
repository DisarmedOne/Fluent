const { app, BrowserWindow, ipcMain, shell, safeStorage, nativeTheme, Menu } = require('electron');
const path = require('node:path');
const store = require('./store');
const L = require('./learn');
const { FluentError, friendly } = require('./errors');
const { createEngine } = require('./engine');
const updater = require('./updater');
const account = require('./account');
const accountCheck = require('./sync');
const paywall = require('./paywall');
const catalog = require('../courses').load();

const BAR = { light: { color: '#F1EEF2', symbolColor: '#4A424E' }, dark: { color: '#161317', symbolColor: '#BEB3C2' } };

let win;
const S = () => store.state;
const engine = createEngine(S, catalog);

function isDark() {
  const t = S().settings.theme;
  return t === 'dark' || (t === 'system' && nativeTheme.shouldUseDarkColors);
}

function paintTitleBar() {
  if (!win) return;
  const c = BAR[isDark() ? 'dark' : 'light'];
  win.setTitleBarOverlay({ ...c, height: 39 });
  win.setBackgroundColor(c.color);
}

const toggleFullScreen = () => win?.setFullScreen(!win.isFullScreen());

function createWindow() {
  const c = BAR[isDark() ? 'dark' : 'light'];
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1000,
    minHeight: 660,
    show: false,
    backgroundColor: c.color,
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...c, height: 39 },
    icon: path.join(__dirname, '../../build/icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  win.once('ready-to-show', () => win.show());
  // There is no menu, so F11 is wired up here.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown' || input.key !== 'F11') return;
    e.preventDefault();
    if (!input.isAutoRepeat) toggleFullScreen();
  });
  win.on('enter-full-screen', () => emit('fullscreen', true));
  win.on('leave-full-screen', () => emit('fullscreen', false));
  win.webContents.on('did-finish-load', () => emit('fullscreen', win.isFullScreen()));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('will-attach-webview', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
}

const emit = (channel, payload) => win?.webContents.send(channel, payload);

// ---------- account (the shared Steelfable account; optional) ----------
const publicAccount = () => (S().account ? { email: S().account.email, name: S().account.name ?? '' } : null);
async function saveAccount(r) {
  delete S().pro;
  S().account = { email: r.email, session: safeStorage.encryptString(JSON.stringify(r.session)).toString('base64') };
  await store.save();
  return publicAccount();
}
const readSession = (saved) => JSON.parse(safeStorage.decryptString(Buffer.from(saved.session, 'base64')));

// Renewing replaces the saved sign-in, so only one renewal may run at a time.
let renewing = null;
async function accessToken() {
  const expired = () => new FluentError('SIGNIN', 'Your sign-in has expired. Sign out, then sign in again.');
  const saved = S().account;
  if (!saved) throw expired();
  let session;
  try {
    session = readSession(saved);
  } catch {
    throw expired();
  }
  if (session.expires_at * 1000 > Date.now() + 60e3) return session.access_token;
  renewing ??= (async () => {
    try {
      const fresh = await account.refresh(session);
      saved.session = safeStorage.encryptString(JSON.stringify(fresh)).toString('base64');
      await store.save();
      return fresh.access_token;
    } catch (e) {
      if (e.code === 'OFFLINE' || e.code === 'SERVER' || e.code === 'RATE') throw e;
      throw Object.assign(expired(), { ended: !!e.ended });
    } finally {
      renewing = null;
    }
  })();
  return renewing;
}

const checkAccount = () =>
  accountCheck.check({
    current: () => S().account ?? null,
    token: accessToken,
    user: account.me,
    plans: account.myPlans,
    save: () => store.save(),
    forget: async () => {
      delete S().pro;
      delete S().account;
      S().guest = false;
      await store.save();
    },
  });

async function accountGoogle() {
  const r = await account.signInWithGoogle((url) => shell.openExternal(url), {
    onReturn: () => {
      emit('google-return');
      win?.focus();
    },
  });
  return saveAccount(r);
}

async function accountDelete() {
  const saved = S().account;
  if (!saved) return null;
  let session;
  try {
    session = readSession(saved);
  } catch {
    throw new FluentError('SIGNIN', 'Sign out, sign in again, then delete your account.');
  }
  await account.deleteAccount(session, async (renewed) => {
    saved.session = safeStorage.encryptString(JSON.stringify(renewed)).toString('base64');
    await store.save();
  });
  delete S().account;
  S().guest = false;
  await store.save();
  return null;
}

// Plans are saved on every look, so Pro works offline until it ends.
async function syncAccount() {
  const result = await checkAccount();
  if (result.state === 'ok') {
    S().pro = result.plans;
    await store.save();
  }
  return result;
}

// Asks the server once more before saying no, so a plan bought a minute ago opens straight away.
async function proLocked() {
  if (!paywall.locked(S(), 'fluent')) return false;
  if (S().account) await syncAccount().catch(() => {});
  return paywall.locked(S(), 'fluent');
}
// A lesson after the first unit that has not been finished. Finished lessons stay open.
const lockedLesson = async (view) => view.pro && !view.done && (await proLocked());

async function accountSignOut() {
  const saved = S().account;
  delete S().pro;
  delete S().account;
  S().guest = false;
  await store.save();
  try {
    await account.signOut(readSession(saved));
  } catch {
    /* nothing saved, or it can no longer be read */
  }
  return null;
}

// ---------- IPC ----------
function handle(channel, fn) {
  ipcMain.handle(channel, async (_e, ...args) => {
    try {
      return { ok: true, data: await fn(...args) };
    } catch (e) {
      return { ok: false, error: friendly(e) };
    }
  });
}
// Handlers that change progress save it before answering.
const saving = (fn) => async (...args) => {
  const r = await fn(...args);
  await store.save();
  return r;
};

const publicSettings = () => ({ ...S().settings });
const SETTINGS = { sound: 'boolean', motion: 'string', theme: 'string', dailyGoal: 'number', textSize: 'string', rate: 'number', autoplay: 'boolean', listening: 'boolean' };

function registerIpc() {
  handle('boot', () => ({
    settings: publicSettings(),
    onboarding: S().onboarding,
    profile: engine.profile(),
    courses: engine.courses(),
    course: S().course,
    version: app.getVersion(),
    account: publicAccount(),
    guest: S().guest,
  }));
  handle('account:skip', saving(() => (S().guest = true)));
  handle('account:send', account.sendCode);
  handle('account:verify', async (email, code) => saveAccount(await account.verifyCode(email, code)));
  handle('account:google', accountGoogle);
  handle('account:google-cancel', () => account.cancelGoogle());
  handle('account:signout', accountSignOut);
  handle('account:sync', syncAccount);
  // null means skipped.
  handle('account:name', async (value) => {
    const first = value === null ? null : accountCheck.cleanName(value);
    if (first === '') throw new FluentError('NAME', 'Type your first name using letters only.');
    await account.saveName(await accessToken(), first);
    return true;
  });
  handle('window:fullscreen', () => {
    toggleFullScreen();
  });
  handle('account:delete', accountDelete);

  handle('onboarding:recommend', (goals) => L.recommend(Array.isArray(goals) ? goals : [], catalog.courses.map((c) => c.id)));
  handle('onboarding:save', saving((patch = {}) => {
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
  }));
  // The first words matched during onboarding earn a little XP, once.
  handle('onboarding:first-win', saving(() => {
    if (!S().onboarding.firstWin) {
      S().onboarding.firstWin = true;
      engine.award(10);
    }
    return engine.profile();
  }));

  handle('courses:list', engine.courses);
  handle('course:set', saving(engine.setCourse));
  handle('lesson:get', async (id) => {
    const view = engine.lesson(id);
    if (await lockedLesson(view)) throw new FluentError('PRO', 'This lesson is part of Fluent Pro.');
    return view;
  });
  handle('step:done', saving(engine.stepDone));
  handle('lesson:done', saving(engine.lessonDone));
  handle('lesson:position', saving((id, index) => {
    engine.lesson(id);
    S().position[id] = Math.max(0, index | 0);
    return true;
  }));
  handle('answer:check', engine.mark);

  handle('placement:get', (id) => {
    const c = engine.findCourse(id);
    return { questions: c.placement, units: c.units.map((u) => ({ id: u.id, title: u.title })) };
  });
  handle('placement:next', (id, answers) => L.placementNext(engine.findCourse(id).placement, Array.isArray(answers) ? answers : []));
  handle('placement:finish', saving((id, answers) => engine.placementFinish(id, Array.isArray(answers) ? answers : [])));

  handle('home:get', engine.home);
  handle('practice:get', engine.practice);
  handle('practice:rate', saving(engine.rate));
  handle('drill:get', async (kind, opts) => {
    if (kind === 'listen' && (await proLocked())) throw new FluentError('PRO', 'Listening practice is part of Fluent Pro.');
    return engine.drill(kind, opts);
  });
  handle('drill:done', saving(engine.drillDone));
  handle('challenge:get', engine.challenge);
  handle('challenge:done', saving(engine.challengeDone));
  handle('lightning:get', async (...args) => {
    if (await proLocked()) throw new FluentError('PRO', 'The lightning round is part of Fluent Pro.');
    return engine.lightning(...args);
  });
  handle('lightning:done', saving(engine.lightningDone));
  handle('words:get', engine.words);
  handle('progress:get', engine.progress);
  handle('profile:get', engine.profile);

  handle('settings:set', saving((patch = {}) => {
    for (const [k, v] of Object.entries(patch)) if (typeof v === SETTINGS[k]) S().settings[k] = v;
    if (patch.voices && typeof patch.voices === 'object') {
      for (const [lang, name] of Object.entries(patch.voices)) if (catalog.byId[lang] && (typeof name === 'string' || name === null)) S().settings.voices[lang] = name ? name.slice(0, 200) : null;
    }
    S().settings.dailyGoal = Math.min(500, Math.max(20, Math.round(S().settings.dailyGoal) || 60));
    S().settings.rate = Math.min(1.2, Math.max(0.5, S().settings.rate || 0.9));
    paintTitleBar();
    return publicSettings();
  }));
  handle('data:reset-progress', saving(() => {
    const keep = { settings: S().settings, account: S().account, guest: S().guest };
    store.state = { ...store.fresh(), ...keep };
    return true;
  }));

  // The window cannot reload itself: will-navigate blocks it, on purpose.
  handle('app:reload', () => win?.webContents.reload());
  handle('update:check', () => updater.check());
  handle('update:pending', () => updater.pending());
  handle('update:install', () => updater.install());
  handle('open:data', () => shell.openPath(store.root()));
  // Windows' own page for adding speech voices (Settings > Time & language > Speech).
  handle('open:voices', () => shell.openExternal('ms-settings:speech'));
  handle('pro:check', async (route) => {
    if (route.name === 'session' && ['listen', 'lightning'].includes(route.kind)) return proLocked();
    if (route?.name !== 'lesson') return false;
    try {
      return await lockedLesson(engine.lesson(route.id));
    } catch {
      return false; // the lesson screen itself says what is wrong
    }
  });
  handle('open:pricing', () => shell.openExternal('https://steelfable.com/pricing/'));
  handle('open:website', () => shell.openExternal('https://steelfable.com/fluent/'));
  handle('open:support', () => shell.openExternal('https://steelfable.com/contact/'));
  handle('open:terms', () => shell.openExternal('https://steelfable.com/terms/'));
  handle('open:privacy', () => shell.openExternal('https://steelfable.com/privacy/'));
}

// One copy at a time: a second start brings the first window forward.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    app.setAppUserModelId(app.isPackaged ? 'app.fluent.languages' : process.execPath);
    await store.load();
    registerIpc();
    const askSale = () => paywall.refresh(S(), () => store.save());
    askSale();
    setInterval(askSale, 3 * 3600e3).unref();
    nativeTheme.on('updated', paintTitleBar);
    createWindow();
    updater.start();
  });
  app.on('window-all-closed', () => app.quit());
}
