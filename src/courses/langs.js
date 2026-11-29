// Everything about each language that is not a lesson. A language is live once its <id>.course file exists, so this
// list can hold languages whose courses are still being written. The order here is the order learners see.
//
// colour: [light theme, dark theme]. keys: letters offered under the answer box. gender: article -> what it tells
// you. articles: words a noun may be typed without. goals: how well it suits each onboarding goal (0-3).
// piper: the offline voice build/make-audio.py records it with.
const LANGS = {
  es: {
    colour: ['#b4462f', '#e8876a'], keys: 'á é í ó ú ñ ü ¿ ¡', articles: 'el la los las un una unos unas',
    gender: { el: 'masculine', un: 'masculine', la: 'feminine', una: 'feminine' }, piper: 'es_ES-davefx-medium',
    goals: { travel: 3, work: 2, people: 2, culture: 2, school: 3, moving: 2, brain: 3 },
    reason: 'Spanish is spoken in more than twenty countries and sounds the way it is written, so it rewards you quickly. A great first language.',
  },
  fr: {
    colour: ['#2f5ea8', '#8fb0e6'], keys: 'à â ç é è ê ë î ï ô ù û œ', articles: "l' le la les un une des",
    gender: { le: 'masculine', un: 'masculine', la: 'feminine', une: 'feminine' }, piper: 'fr_FR-siwis-medium',
    goals: { travel: 2, work: 2, people: 2, culture: 3, school: 3, moving: 2, brain: 2 },
    reason: 'French opens up film, food, books and five continents. A third of English words come from French, so much of it will feel familiar.',
  },
  de: {
    colour: ['#8a6a00', '#e0c36a'], keys: 'ä ö ü ß', articles: 'der die das den dem des ein eine einen einem einer',
    gender: { der: 'masculine', die: 'feminine', das: 'neuter', ein: 'masculine or neuter', eine: 'feminine' }, piper: 'de_DE-thorsten-high',
    goals: { travel: 1, work: 3, people: 1, culture: 1, school: 2, moving: 3, brain: 1 },
    reason: 'German is the most spoken first language in the EU and a strong asset at work. It is a close cousin of English, and its rules are reliable.',
  },
  nl: {
    colour: ['#b35c00', '#f0a35a'], keys: 'é ë ï ó ö ü', articles: "de het een",
    gender: { de: 'common gender', het: 'neuter' }, piper: 'nl_NL-pim-medium',
    goals: { travel: 1, work: 2, people: 1, culture: 1, school: 0, moving: 3, brain: 1 },
    reason: 'Dutch is about as close to English as a big language gets, so you make progress fast. It is the key to life in the Netherlands and Flanders.',
  },
  it: {
    colour: ['#24704a', '#7fcfa0'], keys: 'à è é ì ò ù', articles: "il lo la l' i gli le un uno una",
    gender: { il: 'masculine', lo: 'masculine', un: 'masculine', uno: 'masculine', la: 'feminine', una: 'feminine' }, piper: 'it_IT-paola-medium',
    goals: { travel: 2, work: 1, people: 1, culture: 3, school: 1, moving: 1, brain: 2 },
    reason: 'Italian is the language of food, art, music and some of the best holidays there are. It sounds the way it is written.',
  },
  pt: {
    colour: ['#00707a', '#6fd0d8'], keys: 'á à â ã é ê í ó ô õ ú ç', articles: 'o a os as um uma uns umas',
    gender: { o: 'masculine', um: 'masculine', a: 'feminine', uma: 'feminine' }, piper: 'pt_BR-faber-medium',
    goals: { travel: 2, work: 2, people: 1, culture: 2, school: 1, moving: 2, brain: 1 },
    reason: 'Portuguese is spoken by more than 250 million people, most of them in Brazil. Fluent teaches the Brazilian kind.',
  },
  sv: {
    colour: ['#1f6f9e', '#7cc4ee'], keys: 'å ä ö é', articles: 'en ett',
    gender: { en: 'common gender', ett: 'neuter' }, piper: 'sv_SE-nst-medium',
    goals: { travel: 1, work: 2, people: 1, culture: 1, school: 0, moving: 2, brain: 1 },
    reason: 'Swedish opens the door to the Nordics: once you know it, much of Norwegian and Danish makes sense too.',
  },
  no: {
    colour: ['#a3343f', '#ee8a93'], keys: 'æ ø å é', articles: 'en ei et',
    gender: { en: 'masculine or feminine', ei: 'feminine', et: 'neuter' }, piper: 'no_NO-talesyntese-medium',
    goals: { travel: 1, work: 2, people: 1, culture: 1, school: 0, moving: 2, brain: 1 },
    reason: 'Norwegian is one of the easiest languages for English speakers, and it lets you read Danish and follow Swedish too.',
  },
  da: {
    colour: ['#8c3b6e', '#e391c4'], keys: 'æ ø å é', articles: 'en et',
    gender: { en: 'common gender', et: 'neuter' }, piper: 'da_DK-talesyntese-medium',
    goals: { travel: 1, work: 2, people: 1, culture: 1, school: 0, moving: 2, brain: 1 },
    reason: 'Danish is the key to life in Denmark, and once you can read it, Norwegian and much of Swedish follow.',
  },
  fi: {
    colour: ['#2d5f8a', '#86b8e6'], keys: 'ä ö å', articles: '',
    gender: {}, piper: 'fi_FI-harri-medium',
    goals: { travel: 1, work: 1, people: 1, culture: 1, school: 0, moving: 2, brain: 3 },
    reason: 'Finnish is unlike any language you know, which makes it a great workout for the brain. It is spelled exactly as it sounds.',
  },
  ru: {
    colour: ['#7a4a1f', '#d9a77a'], keys: 'а б в г д е ё ж з и й к л м н о п р с т у ф х ц ч ш щ ъ ы ь э ю я', articles: '',
    gender: {}, piper: 'ru_RU-denis-medium',
    goals: { travel: 1, work: 2, people: 2, culture: 3, school: 1, moving: 1, brain: 2 },
    reason: 'Russian opens up great literature and is understood across much of Eastern Europe and Central Asia. The alphabet takes a few days.',
  },
  zh: {
    colour: ['#b02a2a', '#f08a8a'], keys: 'ü', articles: '',
    gender: {}, piper: 'zh_CN-chaowen-medium',
    goals: { travel: 1, work: 3, people: 2, culture: 3, school: 1, moving: 1, brain: 3 },
    reason: 'Mandarin is the most spoken first language in the world. Its grammar is simple: no tenses, no genders, no verb endings.',
  },
  ar: {
    colour: ['#2e6b3f', '#86d39c'], keys: '', articles: '', rtl: true,
    gender: {}, piper: 'ar_JO-clartts-medium',
    goals: { travel: 2, work: 2, people: 2, culture: 3, school: 1, moving: 1, brain: 3 },
    reason: 'Arabic is spoken across more than twenty countries and opens up a rich history, faith and literature. The script takes a week or two.',
  },
};

module.exports = { LANGS };
