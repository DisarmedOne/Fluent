const { contextBridge, ipcRenderer } = require('electron');

const call = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('fluent', {
  boot: () => call('boot'),
  skipSignIn: () => call('account:skip'),
  sendCode: (email) => call('account:send', email),
  verifyCode: (email, code) => call('account:verify', email, code),
  signInWithGoogle: () => call('account:google'),
  cancelGoogle: () => call('account:google-cancel'),
  onGoogleReturn: (cb) => {
    ipcRenderer.removeAllListeners('google-return');
    ipcRenderer.once('google-return', () => cb());
  },
  signOut: () => call('account:signout'),
  sync: () => call('account:sync'),
  saveName: (name) => call('account:name', name),
  toggleFullScreen: () => call('window:fullscreen'),
  onFullScreen: (cb) => {
    ipcRenderer.on('fullscreen', (_e, on) => cb(on));
  },
  deleteAccount: () => call('account:delete'),

  recommend: (goals) => call('onboarding:recommend', goals),
  saveOnboarding: (patch) => call('onboarding:save', patch),
  firstWin: () => call('onboarding:first-win'),

  courses: () => call('courses:list'),
  setCourse: (id) => call('course:set', id),
  lesson: (id) => call('lesson:get', id),
  stepDone: (lessonId, index, outcome) => call('step:done', lessonId, index, outcome),
  lessonDone: (lessonId) => call('lesson:done', lessonId),
  savePosition: (lessonId, index) => call('lesson:position', lessonId, index),
  check: (input, answers, lang, opts) => call('answer:check', input, answers, lang, opts),

  placement: (courseId) => call('placement:get', courseId),
  placementNext: (courseId, answers) => call('placement:next', courseId, answers),
  placementFinish: (courseId, answers) => call('placement:finish', courseId, answers),

  home: () => call('home:get'),
  practice: (opts) => call('practice:get', opts),
  rate: (key, rating) => call('practice:rate', key, rating),
  drill: (kind, opts) => call('drill:get', kind, opts),
  drillDone: (keys, right) => call('drill:done', keys, right),
  challenge: () => call('challenge:get'),
  challengeDone: (right) => call('challenge:done', right),
  lightning: () => call('lightning:get'),
  lightningDone: (pairs) => call('lightning:done', pairs),
  words: (courseId) => call('words:get', courseId),
  progress: () => call('progress:get'),
  profile: () => call('profile:get'),

  setSettings: (patch) => call('settings:set', patch),
  resetProgress: () => call('data:reset-progress'),
  reload: () => call('app:reload'),
  checkUpdate: () => call('update:check'),
  installUpdate: () => call('update:install'),
  onUpdate: (cb) => {
    ipcRenderer.on('update-ready', (_e, update) => cb(update));
    call('update:pending').then((r) => r.ok && r.data && cb(r.data));
  },
  openData: () => call('open:data'),
  openVoices: () => call('open:voices'),
  openPricing: () => call('open:pricing'),
  proCheck: (route) => call('pro:check', route),
  openWebsite: () => call('open:website'),
  openSupport: () => call('open:support'),
  openTerms: () => call('open:terms'),
  openPrivacy: () => call('open:privacy'),
});
