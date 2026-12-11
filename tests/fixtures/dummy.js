// Data dummy buat tes: catatan suku kata yang sudah dikuasai di localStorage
const JAM = 60 * 60 * 1000;

function masteredDummy(now) {
  return {
    BA: now + 2 * JAM,   // masih berlaku, harus disembunyikan
    BI: now + 10 * 1000, // masih berlaku (10 detik lagi)
    BU: now - 1,         // sudah kedaluwarsa, harus muncul lagi
    BE: now - 3 * JAM,   // sudah kedaluwarsa
  };
}

// Isi localStorage rusak / aneh yang pernah kejadian di HP lama
const STORAGE_RUSAK = ['{bukan json', 'null', '"teks"', '[]', '12'];

module.exports = { masteredDummy, STORAGE_RUSAK, JAM };
