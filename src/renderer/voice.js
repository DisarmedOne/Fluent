// Reading aloud with the voices built into Windows (Settings > Time & language > Speech). Free and offline.
// Each course names its language (es-ES, fr-FR, de-DE); a voice from another region of the same language is the
// fallback, and the learner can pick a voice in Settings.
let voices = [];
let chosen = {}; // course id -> voice name
let rate = 0.9;
const LANG = { es: 'es-ES', fr: 'fr-FR', de: 'de-DE' };

export function loadVoices() {
  return new Promise((resolve) => {
    const read = () => {
      voices = speechSynthesis.getVoices();
      return voices.length > 0;
    };
    if (read()) return resolve(voices);
    const done = () => {
      read();
      resolve(voices);
    };
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
}

export function configureVoice(settings) {
  chosen = settings.voices ?? {};
  rate = settings.rate ?? 0.9;
}

export const voicesFor = (course) => {
  const prefix = LANG[course].slice(0, 2);
  return voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(prefix));
};

export function voiceFor(course) {
  const list = voicesFor(course);
  return list.find((v) => v.name === chosen[course]) ?? list.find((v) => v.lang.replace('_', '-') === LANG[course]) ?? list[0] ?? null;
}

export const canSpeak = (course) => !!voiceFor(course);

// Says the text, stopping anything already speaking. Resolves when it has finished (or could not start).
export function say(text, course, { slow = false } = {}) {
  const voice = voiceFor(course);
  if (!voice || !text) return Promise.resolve(false);
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text).replace(/…/g, ''));
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = slow ? rate * 0.62 : rate;
  return new Promise((resolve) => {
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    speechSynthesis.speak(u);
  });
}

export const hush = () => speechSynthesis.cancel();
