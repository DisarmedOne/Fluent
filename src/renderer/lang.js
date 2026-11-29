// What the window knows about each language, filled from the courses at start-up.
const langs = {};

export function setLangs(courses) {
  let css = '';
  for (const c of courses) {
    langs[c.id] = c;
    css += `.lang-${c.id} { --lang: light-dark(${c.colour[0]}, ${c.colour[1]}); }\n`;
  }
  const style = document.getElementById('lang-colours') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'lang-colours' }));
  style.textContent = css;
}

export const langName = (id) => (id === 'en' ? 'English' : langs[id]?.name ?? id);
export const langKeys = (id) => langs[id]?.keys?.filter(Boolean) ?? [];
export const genderOf = (id, target) => langs[id]?.gender?.[target.split(' ')[0].toLowerCase()] ?? null;
export const dirOf = (id) => (langs[id]?.rtl ? 'rtl' : null);
export const langIds = () => Object.keys(langs);
