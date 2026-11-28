// Reading aloud. Every word and sentence in the courses is recorded ahead of time with Piper, an open-source voice
// (build/make-audio.py), so it sounds the same on every computer, offline, with nothing to install. A voice built
// into Windows is only a fallback for text that has no recording.
import recordings from './audio/manifest.js';

let voices = [];
let chosen = {}; // course id -> Windows voice name, for the fallback
let rate = 0.9;
let playing = null;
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

export const voicesFor = (course) => voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(LANG[course].slice(0, 2)));
const windowsVoice = (course) => {
  const list = voicesFor(course);
  return list.find((v) => v.name === chosen[course]) ?? list.find((v) => v.lang.replace('_', '-') === LANG[course]) ?? list[0] ?? null;
};
const recordingOf = (text, course) => recordings[course]?.[text] ?? recordings[course]?.[String(text).trim()] ?? null;

export const hasRecordings = (course) => !!recordings[course];
export const canSpeak = (course) => hasRecordings(course) || !!windowsVoice(course);

export function hush() {
  if (playing) {
    playing.pause();
    playing = null;
  }
  speechSynthesis.cancel();
}

// Says the text, stopping anything already playing. Resolves when it has finished (or could not start).
export function say(text, course, { slow = false } = {}) {
  if (!text) return Promise.resolve(false);
  hush();
  const file = recordingOf(text, course);
  if (file) {
    const audio = new Audio(`audio/${file}`);
    audio.preservesPitch = true;
    audio.playbackRate = (rate / 0.9) * (slow ? 0.7 : 1);
    playing = audio;
    return new Promise((resolve) => {
      audio.onended = () => resolve(true);
      audio.onerror = () => resolve(false);
      audio.play().catch(() => resolve(false));
    });
  }
  const voice = windowsVoice(course);
  if (!voice) return Promise.resolve(false);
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
