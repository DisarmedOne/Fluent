const test = require('node:test');
const assert = require('node:assert/strict');
const { check, words } = require('./check');

const es = words(['hablo habla hablas español el la café leche quiero un una'], 'es');
const v = (input, answers, lang, opts) => check(input, answers, lang, opts).verdict;

test('exact answers ignore case, punctuation and Spanish question marks', () => {
  assert.equal(v('quiero un cafe por favor', ['Quiero un café, por favor.'], 'es'), 'accent');
  assert.equal(v('Quiero un café por favor', ['Quiero un café, por favor.'], 'es'), 'exact');
  assert.equal(v('como te llamas', ['¿Cómo te llamas?'], 'es'), 'accent');
  assert.equal(v("what's your name", ['What is your name?'], 'en'), 'exact');
  assert.equal(v("I don't like tea", ['I do not like tea.'], 'en'), 'exact');
});

test('a small typo is forgiven, but not when it makes another real word', () => {
  assert.equal(v('quiero un cafe con lechee', ['Quiero un café con leche.'], 'es', { lexicon: es }), 'typo');
  const wrong = check('yo habla español', ['Yo hablo español.'], 'es', { lexicon: es });
  assert.equal(wrong.verdict, 'wrong');
  assert.match(wrong.note, /hablo/);
});

test('German umlauts can be typed as ae, oe, ue and ss', () => {
  assert.equal(v('ich moechte einen kaffee', ['Ich möchte einen Kaffee.'], 'de'), 'accent');
  assert.equal(v('ich heisse lena', ['Ich heiße Lena.'], 'de'), 'accent');
  assert.match(check('ich mochte einen kaffee', ['Ich möchte einen Kaffee.'], 'de').note, /umlaut/);
});

test('French elisions and hyphens match however they are spaced', () => {
  assert.equal(v("je m'appelle lea", ["Je m'appelle Léa."], 'fr'), 'accent');
  assert.equal(v('allons y', ['Allons-y !'], 'fr'), 'exact');
  assert.equal(v('ma soeur', ['ma sœur'], 'fr'), 'accent');
});

test('nouns without their article count, with a reminder', () => {
  const r = check('café', ['el café'], 'es', { noun: true });
  assert.equal(r.verdict, 'article');
  assert.ok(r.right);
  assert.equal(v('café', ['el café'], 'es'), 'wrong');
});

test('wrong answers say what went wrong', () => {
  assert.match(check('la café', ['el café'], 'es', { noun: true }).note, /article/);
  assert.match(check('café un quiero', ['Quiero un café.'], 'es').note, /order/);
  assert.match(check('quiero café', ['Quiero un café.'], 'es').note, /left out/);
  assert.equal(v('', ['hola'], 'es'), 'empty');
});

test('tiles are marked strictly', () => {
  assert.equal(v('quiero un cafe', ['Quiero un café.'], 'es', { strict: true }), 'wrong');
  assert.equal(v('Quiero un café', ['Quiero un café.'], 'es', { strict: true }), 'exact');
});

test('optional and alternative answers are all accepted', () => {
  const { expand } = require('../courses/parse');
  assert.deepEqual(expand('I want (a) coffee'), ['I want a coffee', 'I want coffee']);
});
