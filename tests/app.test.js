const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadScripts, createStorage } = require('./helpers/fake-env');
const { masteredDummy, STORAGE_RUSAK } = require('./fixtures/dummy');

const ROOT = path.join(__dirname, '..');
const FILES = [path.join(ROOT, 'data.js'), path.join(ROOT, 'app.js')];

function boot(opts) {
  const env = loadScripts(FILES, opts);
  env.window.dispatchWindow('DOMContentLoaded');
  return env;
}

const el = (env, id) => env.document.getElementById(id);
const buttons = (env, id) => el(env, id).children;

// ---------- utilitas ----------

test('shuffleArray tidak mengubah array asli dan isinya tetap sama', () => {
  const env = boot();
  const asli = [1, 2, 3, 4, 5, 6];
  const hasil = env.ctx.shuffleArray(asli);
  assert.deepEqual(asli, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual([...hasil].sort(), [1, 2, 3, 4, 5, 6]);
});

test('getDistractors: 2 pengecoh unik, setipe (vokal/konsonan), bukan jawaban', () => {
  const env = boot();
  const VOWELS = env.get('VOWELS');
  for (let ulang = 0; ulang < 20; ulang++) {
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      const d = env.ctx.getDistractors(ch);
      assert.equal(d.length, 2, `huruf ${ch}`);
      assert.notEqual(d[0], d[1]);
      assert.ok(!d.includes(ch));
      d.forEach(x => assert.equal(VOWELS.includes(x), VOWELS.includes(ch), `${x} beda tipe dengan ${ch}`));
    }
  }
});

test('getDistractors mengutamakan huruf yang mirip (B selalu dapat dari D/P/Q)', () => {
  const env = boot();
  for (let i = 0; i < 30; i++) {
    const d = env.ctx.getDistractors('b');
    d.forEach(x => assert.ok(['D', 'P', 'Q'].includes(x), `pengecoh B dapat ${x}`));
  }
});

test('getShuffledLettersForWord tidak pernah sama dengan kata asli, huruf tetap sama', () => {
  const env = boot();
  for (const word of ['BOLA', 'KUKU', 'APEL', 'MAIN', 'KUDA', 'GAJAH']) {
    for (let i = 0; i < 50; i++) {
      const s = env.ctx.getShuffledLettersForWord(word);
      assert.notEqual(s.join(''), word);
      assert.deepEqual([...s].sort(), word.split('').sort());
    }
  }
});

// ---------- Kenalan Huruf ----------

test('Kenalan: rentang terbalik (Z ke A) otomatis ditukar', () => {
  const env = boot();
  el(env, 'kenalan-select-start').value = '25';
  el(env, 'kenalan-select-end').value = '0';
  env.ctx.onKenalanRangeChange();
  assert.equal(el(env, 'kenalan-range-badge').textContent, 'A - Z');
});

test('Kenalan: rentang akhir A (nilai 0) tidak berubah jadi Z', () => {
  const env = boot();
  el(env, 'kenalan-select-start').value = '0';
  el(env, 'kenalan-select-end').value = '0';
  env.ctx.onKenalanRangeChange();
  assert.equal(el(env, 'kenalan-range-badge').textContent, 'A - A');
  assert.equal(el(env, 'kenalan-indicator').textContent, 'Huruf ke-1 dari 1');
});

test('Kenalan: tombol panah berputar di dalam rentang', () => {
  const env = boot();
  el(env, 'kenalan-select-start').value = '2'; // C
  el(env, 'kenalan-select-end').value = '4';   // E
  env.ctx.onKenalanRangeChange();
  assert.equal(el(env, 'kenalan-big-letter').textContent, 'C');
  env.ctx.navigateLetter(-1);
  assert.equal(el(env, 'kenalan-big-letter').textContent, 'E');
  env.ctx.navigateLetter(1);
  assert.equal(el(env, 'kenalan-big-letter').textContent, 'C');
  assert.equal(buttons(env, 'kenalan-pill-scroll').length, 3);
});

// ---------- Tebak Huruf ----------

test('Tebak: soal punya 3 pilihan unik termasuk jawaban', () => {
  const env = boot();
  for (let i = 0; i < 30; i++) {
    env.ctx.generateQuizQuestion();
    const pilihan = buttons(env, 'tebak-options-grid').map(b => b.textContent);
    assert.equal(pilihan.length, 3);
    assert.equal(new Set(pilihan).size, 3);
    assert.ok(pilihan.includes(env.get('currentTebakItem').char));
  }
});

test('Tebak: rentang A-E tidak mengulang 2 jawaban terakhir', () => {
  const env = boot();
  el(env, 'tebak-select-start').value = '0';
  el(env, 'tebak-select-end').value = '4';
  env.ctx.onTebakRangeChange();
  const riwayat = [env.get('currentTebakItem').char];
  for (let i = 0; i < 40; i++) {
    env.ctx.generateQuizQuestion();
    const now = env.get('currentTebakItem').char;
    assert.ok('ABCDE'.includes(now));
    assert.ok(!riwayat.slice(-2).includes(now), `${now} muncul lagi terlalu cepat`);
    riwayat.push(now);
  }
});

test('Tebak: rentang akhir A (nilai 0) tetap satu huruf A saja', () => {
  const env = boot();
  el(env, 'tebak-select-start').value = '0';
  el(env, 'tebak-select-end').value = '0';
  env.ctx.onTebakRangeChange();
  assert.equal(el(env, 'tebak-range-badge').textContent, 'A - A');
  assert.equal(env.get('currentTebakItem').char, 'A');
});

test('Tebak: ganti rentang saat jeda jawaban benar tidak menimpa soal baru', () => {
  const env = boot();
  env.ctx.generateQuizQuestion();
  const benar = env.get('currentTebakItem').char;
  buttons(env, 'tebak-options-grid').find(b => b.textContent === benar).click();
  // Guru ganti rentang sebelum 1,5 detik
  el(env, 'tebak-select-start').value = '0';
  el(env, 'tebak-select-end').value = '0';
  env.ctx.onTebakRangeChange();
  env.timers.advance(2000);
  assert.equal(env.get('currentTebakItem').char, 'A');
  assert.equal(el(env, 'tebak-score-val').textContent, '1');
});

// ---------- Baca Kata Level 1 (localStorage) ----------

test('Level 1: suku kata yang masih dikuasai disembunyikan, yang kedaluwarsa muncul lagi', () => {
  const storage = createStorage();
  storage.setItem('syllable_mastered', JSON.stringify(masteredDummy(Date.now())));
  const env = boot({ localStorage: storage });
  env.ctx.setSessionLength(20);
  env.run('sessionLength = 999');
  env.ctx.initLevel1Session();
  const tampil = env.get('sessionQuestions').map(q => q.syllable);
  assert.ok(!tampil.includes('BA'));
  assert.ok(!tampil.includes('BI'));
  assert.ok(tampil.includes('BU'));
  assert.ok(tampil.includes('BE'));
  assert.equal(tampil.length, env.get('SYLLABLE_DATA').length - 2);
});

test('Level 1: isi localStorage rusak tidak bikin aplikasi error', () => {
  for (const raw of STORAGE_RUSAK) {
    const storage = createStorage();
    storage.setItem('syllable_mastered', raw);
    const env = boot({ localStorage: storage });
    assert.doesNotThrow(() => env.ctx.switchBacaLevel(1));
    assert.ok(env.get('sessionQuestions').length > 0, `gagal untuk isi ${raw}`);
  }
});

test('Level 1: "Sudah Paham" menyimpan suku kata selama 2 jam', () => {
  const storage = createStorage();
  const env = boot({ localStorage: storage });
  env.ctx.switchBacaLevel(1);
  const pertama = env.get('sessionQuestions')[0].syllable;
  const sebelum = Date.now();
  env.ctx.markCurrentSyllableUnderstood();
  const simpan = JSON.parse(storage.getItem('syllable_mastered'));
  assert.ok(simpan[pertama] >= sebelum + 2 * 3600 * 1000 - 1000);
});

// ---------- Baca Kata Level 2-4 (lengkapi huruf) ----------

function jawabQuiz(env, benar) {
  const target = env.get('currentQuizItem').correctLetter;
  const tombol = buttons(env, 'lvl-quiz-options-grid');
  const pilih = benar ? tombol.find(b => b.textContent === target) : tombol.find(b => b.textContent !== target);
  pilih.click();
}

test('Level 3: jawab benar semua dapat bintang penuh', () => {
  const env = boot();
  env.ctx.switchBacaLevel(3);
  const total = env.get('sessionQuestions').length;
  for (let i = 0; i < total; i++) {
    jawabQuiz(env, true);
    env.timers.advance(1900);
  }
  assert.equal(env.get('sessionScore'), total);
  assert.equal(el(env, 'result-score-ratio').textContent, `${total} / ${total}`);
});

test('Level 2: salah dulu baru benar tidak dapat bintang dan tercatat di evaluasi', () => {
  const env = boot();
  env.ctx.switchBacaLevel(2);
  const teks = env.get('currentQuizItem').targetText;
  jawabQuiz(env, false);
  env.timers.advance(1000);
  jawabQuiz(env, true);
  assert.equal(env.get('sessionScore'), 0);
  assert.deepEqual([...env.get('sessionErrors')], [teks]);
});

test('Level 3: jawaban benar cepat setelah salah tidak terhapus lagi jadi "_"', () => {
  const env = boot();
  env.ctx.switchBacaLevel(3);
  const target = env.get('currentQuizItem').correctLetter;
  jawabQuiz(env, false);
  env.timers.advance(300); // anak langsung klik yang benar
  jawabQuiz(env, true);
  env.timers.advance(700); // timer reset salah jatuh tempo
  const slot = el(env, 'quiz-missing-slot');
  assert.equal(slot.textContent, target);
  assert.ok(slot.classList.contains('filled-correct'));
});

test('Level 3: tekan Lanjut lalu cepat jawab benar tidak melompati soal', () => {
  const env = boot();
  env.ctx.switchBacaLevel(3);
  jawabQuiz(env, true);          // soal 1 benar, timer auto-lanjut 1,8 dtk jalan
  env.timers.advance(500);
  env.ctx.advanceQuizQuestion(); // anak tekan Lanjut sendiri -> soal 2
  jawabQuiz(env, true);          // soal 2 langsung benar
  env.timers.advance(1400);      // timer soal 1 jatuh tempo
  assert.equal(env.get('sessionIndex'), 1, 'harus masih di soal 2 sebelum timer soal 2 habis');
  env.timers.advance(1000);
  assert.equal(env.get('sessionIndex'), 2);
});

// ---------- Baca Kata Level 5 (susun huruf) ----------

function susun(env, kata) {
  const pool = env.get('scramblePool');
  const dipakai = new Set();
  for (const ch of kata) {
    const idx = pool.findIndex((p, i) => p.letter === ch && !dipakai.has(i));
    dipakai.add(idx);
    env.ctx.slotLetter(idx);
  }
}

test('Level 5: susunan benar dapat bintang lalu pindah soal', () => {
  const env = boot();
  env.ctx.switchBacaLevel(5);
  const kata = env.get('sessionQuestions')[0].word;
  susun(env, kata);
  assert.equal(env.get('sessionScore'), 1);
  env.timers.advance(1700);
  assert.equal(env.get('sessionIndex'), 1);
});

test('Level 5: susunan salah dikosongkan lagi dan dicatat di evaluasi', () => {
  const env = boot();
  env.ctx.switchBacaLevel(5);
  const kata = env.get('sessionQuestions')[0].word;
  susun(env, env.get('scramblePool').map(p => p.letter).join('')); // urutan acak = pasti salah
  assert.ok(env.get('isScrambleLocked'));
  env.timers.advance(1200);
  assert.ok(!env.get('isScrambleLocked'));
  assert.ok(env.get('scrambleSlots').every(s => s === null));
  assert.deepEqual([...env.get('sessionErrors')], [kata]);
  susun(env, kata);
  assert.equal(env.get('sessionScore'), 0, 'sudah pernah salah, tidak dapat bintang');
});

test('Level 5: ganti level saat jeda jawaban benar tidak melompati soal di sesi baru', () => {
  const env = boot();
  env.ctx.switchBacaLevel(5);
  susun(env, env.get('sessionQuestions')[0].word);
  env.ctx.switchBacaLevel(3); // pindah level sebelum 1,6 detik
  env.timers.advance(2000);
  assert.equal(env.get('currentBacaLevel'), 3);
  assert.equal(env.get('sessionIndex'), 0);
});

// ---------- Audio ----------

test('playBeep memakai ulang satu AudioContext (browser membatasi jumlahnya)', () => {
  let dibuat = 0;
  const node = () => ({
    connect() {}, start() {}, stop() {},
    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    gain: { setValueAtTime() {}, linearRampToValueAtTime() {} },
  });
  function AudioContext() {
    dibuat++;
    this.state = 'running';
    this.currentTime = 0;
    this.destination = {};
    this.createOscillator = node;
    this.createGain = node;
    this.resume = () => Promise.resolve();
  }
  const env = boot({ AudioContext });
  for (let i = 0; i < 25; i++) env.ctx.playBeep(i % 2 ? 'success' : 'try-again');
  assert.equal(dibuat, 1);
});
