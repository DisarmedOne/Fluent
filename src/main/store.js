// Everything Fluent remembers, in one JSON file under userData. Writes go to a temp file first, so a crash
// never leaves half a file.
const { app } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const root = () => path.join(app.getPath('userData'), 'data');
const file = () => path.join(root(), 'state.json');

const fresh = () => ({
  version: 1,
  settings: { sound: true, motion: 'full', theme: 'system', dailyGoal: 60, textSize: 'm', rate: 0.9, autoplay: true, listening: true, voices: {} },
  onboarding: { done: false, goals: [], experience: null, course: null, minutes: 15, firstWin: false },
  profile: {
    xp: 0,
    streak: { count: 0, last: null },
    daily: {},
    answered: 0,
    firstTry: 0,
    lessonsDone: 0,
    reviewsDone: 0,
    challenges: {},
    lightningBest: 0,
  },
  course: null, // the course being followed now
  started: {}, // courseId -> first opened
  progress: {}, // lessonId -> { done, xp, steps: { [i]: { right, first } }, placed }
  position: {}, // lessonId -> step index to resume at
  words: {}, // "course:word" -> strength { m, s, n, last } and, once learned, review { due, ease, interval, reps }
  guest: false,
});

const store = {
  state: null,

  async load() {
    await fs.mkdir(root(), { recursive: true });
    try {
      const saved = JSON.parse(await fs.readFile(file(), 'utf8'));
      const base = fresh();
      this.state = {
        ...base,
        ...saved,
        settings: { ...base.settings, ...saved.settings },
        onboarding: { ...base.onboarding, ...saved.onboarding },
        profile: { ...base.profile, ...saved.profile },
      };
    } catch (e) {
      if (e.code !== 'ENOENT') await fs.rename(file(), `${file()}.broken-${Date.now()}`).catch(() => {});
      this.state = fresh();
    }
    return this.state;
  },

  _queue: Promise.resolve(),
  save() {
    this._queue = this._queue.then(async () => {
      const tmp = `${file()}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(this.state));
      await fs.rename(tmp, file());
    });
    return this._queue;
  },

  root,
  fresh,
};

module.exports = store;
