const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadScripts } = require('./helpers/fake-env');

const ROOT = path.join(__dirname, '..');
const env = loadScripts([path.join(ROOT, 'data.js')]);
const ALPHABET_DATA = env.get('ALPHABET_DATA');
const SYLLABLE_DATA = env.get('SYLLABLE_DATA');
const WORDS_4 = env.get('WORDS_4');
const WORDS_LONG = env.get('WORDS_LONG');
const VOWELS = env.get('VOWELS');
const CONSONANTS = env.get('CONSONANTS');
const CONFUSING_GROUPS = env.get('CONFUSING_GROUPS');

test('ALPHABET_DATA lengkap A-Z berurutan dan nama diawali hurufnya', () => {
  assert.equal(ALPHABET_DATA.length, 26);
  ALPHABET_DATA.forEach((item, i) => {
    assert.equal(item.char, String.fromCharCode(65 + i));
    assert.equal(item.name[0].toUpperCase(), item.char, `nama ${item.name} harus diawali ${item.char}`);
    assert.ok(item.emoji, `emoji ${item.char} kosong`);
  });
});

test('VOWELS + CONSONANTS = 26 huruf tanpa tumpang tindih', () => {
  const all = [...VOWELS, ...CONSONANTS];
  assert.equal(new Set(all).size, 26);
  assert.equal(all.length, 26);
});

test('CONFUSING_GROUPS hanya berisi huruf A-Z', () => {
  CONFUSING_GROUPS.forEach(g => g.forEach(c => assert.match(c, /^[A-Z]$/)));
});

test('SYLLABLE_DATA minimal 40, suku kata 2 huruf kapital, unik, kata diawali suku katanya', () => {
  assert.ok(SYLLABLE_DATA.length >= 40);
  const seen = new Set();
  SYLLABLE_DATA.forEach(s => {
    assert.match(s.syllable, /^[A-Z]{2}$/);
    assert.ok(!seen.has(s.syllable), `suku kata dobel: ${s.syllable}`);
    seen.add(s.syllable);
    assert.ok(s.word.toUpperCase().startsWith(s.syllable), `${s.word} tidak diawali ${s.syllable}`);
  });
});

test('WORDS_4 semuanya 4 huruf kapital A-Z dan tidak dobel', () => {
  const seen = new Set();
  WORDS_4.forEach(w => {
    assert.match(w.word, /^[A-Z]{4}$/, `kata tidak valid: ${w.word}`);
    assert.ok(!seen.has(w.word), `kata dobel: ${w.word}`);
    seen.add(w.word);
  });
});

test('WORDS_LONG semuanya huruf kapital A-Z, panjang 5-6, tidak dobel', () => {
  const seen = new Set();
  WORDS_LONG.forEach(w => {
    assert.match(w.word, /^[A-Z]{5,6}$/, `kata tidak valid: ${w.word}`);
    assert.ok(!seen.has(w.word), `kata dobel: ${w.word}`);
    seen.add(w.word);
  });
});

test('bank soal Level 5 (4-5 huruf) cukup untuk sesi 20 soal', () => {
  const combined = [...WORDS_4, ...WORDS_LONG].filter(i => i.word.length >= 4 && i.word.length <= 5);
  assert.ok(combined.length >= 20);
});
