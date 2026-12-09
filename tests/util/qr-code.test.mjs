// QR code fait sur place (Réglages › Partager Nestor). Lancement : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { penalty, qrCode, qrSvg } from "../../src/util/qr-code.js";

const fingerprint = (modules) =>
  createHash("sha256")
    .update(modules.map((r) => r.map((d) => (d ? 1 : 0)).join("")).join("\n"))
    .digest("hex");

// codes vérifiés avec un lecteur de QR codes (OpenCV) au moment de leur fabrication, puis figés
const VERIFIED = [
  ["https://macr0b.github.io/Nestor/", 3, 2, "7ad1d7985b5a4bdba383bcc917d2435a5b9320cf05fa7c17527054944279dded"],
  ["https://nestor.rophistudio.fr/", 3, 1, "f66f34be3a40f7e838609d08d5fd54464ef2ae4fbb653bdc3da3534f05af80f3"],
  ["A", 1, 3, "bc9009ae87ca68f1d256b69eb26362086d73d9f0b95f1e9f3dccae752626c3b6"],
  ["é".repeat(60), 7, 2, "bcc8f366ecec4c08b3e8139425fdc29d3ef90fec46c1919571825f13e21b7881"],
  ["x".repeat(213), 10, 0, "f8a692e420006d88c10e55f6fb2f048c68ad07db0d7c3f134adf4ff3fc04aae2"],
  [
    "Nestor – imbrication : https://nestor.rophistudio.fr/",
    4,
    7,
    "f53e1f2f5f53158bf9c2c51ebebd9c90df05858708ee7d0fc960eaf1f71fa3ce"
  ]
];

test("codes lus par un vrai lecteur : version, masque et grille inchangés", () => {
  for (const [text, version, mask, hash] of VERIFIED) {
    const q = qrCode(text);
    assert.equal(q.version, version, text.slice(0, 20));
    assert.equal(q.mask, mask, text.slice(0, 20));
    assert.equal(fingerprint(q.modules), hash, text.slice(0, 20));
  }
});

test("taille de la grille et limites de la version", () => {
  // correction M en octets : 14, 26, 42, 62, 84, 106, 122, 152, 180, 213 octets
  const limits = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
  limits.forEach((max, i) => {
    assert.equal(qrCode("x".repeat(max)).version, i + 1, `${max} octets`);
    if (i < 9) assert.equal(qrCode("x".repeat(max + 1)).version, i + 2, `${max + 1} octets`);
    assert.equal(qrCode("x".repeat(max)).modules.length, 21 + 4 * i);
  });
  assert.throws(() => qrCode("x".repeat(214)), RangeError);
  // UTF-8 : « é » compte deux octets
  assert.equal(qrCode("é".repeat(7)).version, 1);
  assert.equal(qrCode("é".repeat(8)).version, 2);
});

test("motifs fixes : repères aux trois coins, synchronisation, module toujours noir", () => {
  for (const text of ["A", "https://macr0b.github.io/Nestor/", "x".repeat(150)]) {
    const m = qrCode(text).modules,
      n = m.length;
    const finderAt = (x0, y0) => {
      for (let y = 0; y < 7; y++)
        for (let x = 0; x < 7; x++) {
          const d = Math.max(Math.abs(x - 3), Math.abs(y - 3));
          assert.equal(m[y0 + y][x0 + x], d !== 2, `repère ${x0},${y0}`);
        }
    };
    finderAt(0, 0);
    finderAt(n - 7, 0);
    finderAt(0, n - 7);
    for (let i = 8; i < n - 8; i++) {
      assert.equal(m[6][i], i % 2 === 0, "ligne de synchronisation");
      assert.equal(m[i][6], i % 2 === 0, "colonne de synchronisation");
    }
    assert.equal(m[n - 8][8], true);
  }
});

test("masque : le moins pénalisé est choisi, et chaque masque imposé est respecté", () => {
  const text = "https://nestor.rophistudio.fr/";
  const all = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => qrCode(text, k));
  all.forEach((q, k) => assert.equal(q.mask, k));
  const best = qrCode(text);
  assert.equal(penalty(best.modules), Math.min(...all.map((q) => penalty(q.modules))));
  // même texte, même code
  assert.equal(fingerprint(qrCode(text).modules), fingerprint(best.modules));
});

test("SVG : marge de 4 modules, fond blanc, libellé échappé", () => {
  const svg = qrSvg("A", 'QR "Nestor" <adresse>');
  assert.match(svg, /viewBox="0 0 29 29"/);
  assert.match(svg, /<rect width="100%" height="100%" fill="#fff"\/>/);
  assert.match(svg, /aria-label="QR &#34;Nestor&#34; &#60;adresse&#62;"/);
  assert.equal((svg.match(/h1v1h-1z/g) || []).length, qrCode("A").modules.flat().filter(Boolean).length);
});
