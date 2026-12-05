// Builds the web version of Fluent into D:\Steelfable\website\app\fluent (steelfable.com/app/fluent/).
// Run from D:\Fluent:  node build/make-web.mjs      Needs the Margin repo beside it (D:\Margin) for the shared sign-in.
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

const OUT = 'D:/Steelfable/website/app/fluent/';
const R = 'src/renderer/';
const SHARED = 'D:/Margin/src/web/';
for (const n of existsSync(OUT) ? readdirSync(OUT) : []) rmSync(OUT + n, { recursive: true, force: true });
mkdirSync(OUT + 'audio', { recursive: true });
for (const f of readdirSync(R).filter((n) => n.endsWith('.js'))) if (f !== 'app.js') cpSync(R + f, OUT + f);
cpSync(R + 'styles.css', OUT + 'styles.css');
cpSync(R + 'views', OUT + 'views', { recursive: true });
for (const f of ['auth.js', 'session.js', 'apps.js', 'apps.css', 'appsync.js', 'shared.js', 'syncrow.js']) cpSync(SHARED + f, OUT + f);
for (const f of ['shim.js', 'web.css']) cpSync('src/web/' + f, OUT + f);
// The recordings are on R2 (build/upload-audio.mjs); the page plays them from there.
cpSync(R + 'audio/manifest.js', OUT + 'audio/manifest.js');
writeFileSync(OUT + 'voice.js', readFileSync(R + 'voice.js', 'utf8').replace('new Audio(`audio/${file}`)', 'new Audio(`https://downloads.steelfable.com/fluent-audio/${file}`)'));
// session.js in Margin imports nothing; auth.js imports it from the same folder.

const patch = (text, edits) => edits.reduce((out, [from, to]) => {
  if (!out.includes(from)) throw new Error('make-web: no longer found: ' + from.slice(0, 60));
  return out.replace(from, to);
}, text);
writeFileSync(
  OUT + 'app.js',
  patch(readFileSync(R + 'app.js', 'utf8'), [
    ["import { t, tn, setLang } from './i18n.js';", "import { t, tn, setLang } from './i18n.js';\nimport { appSwitcher } from './apps.js';"],
    ["h('span.ver', {}, 'v' + S.version)", "h('span.ver', {}, 'web')"],
    ['        h(`span.streak${p.streak ? \'\' : \'.cold\'}`', '        h(`span.streak${p.streak ? \'\' : \'.cold\'}`'],
  ]).replace(/(\n  \);\n}\n\nfunction showUpdate)/, "\n    appSwitcher('Fluent'),$1"),
);

// On the web the data is in the browser: no folder to open, nothing to update, and progress can follow the account.
const settingsSrc = readFileSync(R + 'views/settings.js', 'utf8');
writeFileSync(
  OUT + 'views/settings.js',
  patch(settingsSrc, [
    ["import { h", "import { syncControl } from '../syncrow.js';\nimport { h"],
    [
      "row(t('Your data'), t('Progress and words are stored on this computer only.'), button(t('Open data folder'), () => window.fluent.openData())),",
      "row(t('Sync across devices'), t('Keep your progress on your account so it follows you to other browsers. Off until you turn it on, on each device.'), syncControl(h, t, window.fluent)),\n    row(t('Your data'), t('Progress and words are saved in this browser.'), h('span')),",
    ],
    [/ {4}row\(t\('Updates'\),.*\r?\n/.exec(settingsSrc)[0], ''],
  ]),
);

const wrap = (src, out, { head = '', uses = {} } = {}) => {
  let code = readFileSync(src, 'utf8');
  for (const [from, to] of Object.entries(uses)) {
    if (!code.includes(from)) throw new Error('make-web: no longer found in ' + src + ': ' + from);
    code = code.replaceAll(from, to);
  }
  writeFileSync(OUT + out, `${head}\nconst module = { exports: {} };\n${code}\nexport default module.exports;\n`);
};
const M = 'src/main/';
wrap('src/courses/langs.js', 'langs-core.js');
wrap(M + 'errors.js', 'errors-core.js');
wrap(M + 'srs.js', 'srs-core.js');
wrap(M + 'plan.js', 'plan-core.js');
wrap(M + 'paywall.js', 'paywall-core.js', { uses: { 'https://steelfable.com/paywall.json': '/paywall.json' } });
wrap(M + 'check.js', 'check-core.js', { head: "import langsDep from './langs-core.js';", uses: { "require('../courses/langs')": 'langsDep' } });
wrap(M + 'learn.js', 'learn-core.js', { head: "import langsDep from './langs-core.js';", uses: { "require('../courses/langs')": 'langsDep' } });
wrap(M + 'engine.js', 'engine-core.js', {
  head: "import srsDep from './srs-core.js'; import learnDep from './learn-core.js'; import checkDep from './check-core.js'; import errorsDep from './errors-core.js';",
  uses: { "require('./srs')": 'srsDep', "require('./learn')": 'learnDep', "require('./check')": 'checkDep', "require('./errors')": 'errorsDep' },
});
wrap('src/courses/parse.js', 'parse-core.js');
// The course files travel inside the page; fs and path are small stand-ins that read them.
const courses = {};
for (const f of readdirSync('src/courses').filter((n) => n.endsWith('.course'))) courses[f] = readFileSync('src/courses/' + f, 'utf8');
writeFileSync(OUT + 'courses-data.js', 'export default ' + JSON.stringify(courses) + ';\n');
wrap('src/courses/index.js', 'courses-core.js', {
  head: `import COURSES from './courses-data.js'; import parseDep from './parse-core.js'; import langsDep from './langs-core.js'; import checkDep from './check-core.js';
const fsFake = { existsSync: (p) => p in COURSES, readFileSync: (p) => COURSES[p] };
const pathFake = { join: (...a) => a.filter(Boolean).join('/') };
const __dirname = '';`,
  uses: { "require('node:fs')": 'fsFake', "require('node:path')": 'pathFake', "require('./parse')": 'parseDep', "require('./langs')": 'langsDep', "require('../main/check')": 'checkDep' },
});

const face = (family, file, weight, style = 'normal') => `@font-face { font-family: '${family}'; src: url('/assets/fonts/${file}.woff2') format('woff2'); font-weight: ${weight}; font-style: ${style}; font-display: swap; }`;
writeFileSync(
  OUT + 'fonts.css',
  [
    face('Source Serif 4', 'source-serif-4-latin-400-normal', 400),
    face('Source Serif 4', 'source-serif-4-latin-400-italic', 400, 'italic'),
    face('Source Serif 4', 'source-serif-4-latin-700-normal', '600 700'),
    face('IBM Plex Sans', 'ibm-plex-sans-latin-400-normal', '400 500'),
    face('IBM Plex Sans', 'ibm-plex-sans-latin-600-normal', 600),
    face('IBM Plex Mono', 'ibm-plex-mono-latin-400-normal', '400 500'),
    face('IBM Plex Mono', 'ibm-plex-mono-latin-600-normal', 600),
  ].join('\n') + '\n',
);

writeFileSync(
  OUT + 'index.html',
  `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Fluent</title>
    <meta name="description" content="Fluent in your browser: learn a language with short lessons and spaced review." />
    <link rel="icon" href="/assets/favicon-fluent.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="fonts.css" />
    <link rel="stylesheet" href="styles.css" />
    <link rel="stylesheet" href="apps.css" />
    <link rel="stylesheet" href="web.css" />
  </head>
  <body>
    <header class="titlebar" id="topbar"></header>
    <div class="shell" id="shell">
      <aside class="sidebar" id="sidebar"></aside>
      <main class="view" id="view"></main>
    </div>
    <button type="button" class="exit-full" id="exit-full">Exit full screen · F11</button>
    <div class="toast" id="toast" role="status"></div>
    <script type="module" src="shim.js"></script>
    <script type="module" src="app.js"></script>
  </body>
</html>
`,
);
console.log('built', readdirSync(OUT).length, 'files');
