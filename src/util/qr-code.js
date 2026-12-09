/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* QR code, fait sur place (hors ligne) : mode octets (UTF-8), correction d'erreur M, versions 1 à 10 (jusqu'à
   213 octets, bien assez pour une adresse). Suit la norme ISO/IEC 18004 : blocs Reed-Solomon, motifs de repérage,
   d'alignement et de synchronisation, choix du masque le moins pénalisé. Rend une grille de booléens (vrai = noir). */

// par version (1 à 10), correction M : octets de correction par bloc, puis les groupes [nombre de blocs, octets de données]
const ECC_M = [
  [10, [[1, 16]]],
  [16, [[1, 28]]],
  [26, [[1, 44]]],
  [18, [[2, 32]]],
  [24, [[2, 43]]],
  [16, [[4, 27]]],
  [18, [[4, 31]]],
  [
    22,
    [
      [2, 38],
      [2, 39]
    ]
  ],
  [
    22,
    [
      [3, 36],
      [2, 37]
    ]
  ],
  [
    26,
    [
      [4, 43],
      [1, 44]
    ]
  ]
];
// centres des motifs d'alignement (version 2 à 10)
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

/* ---------- Reed-Solomon sur GF(256), polynôme 0x11D ---------- */
const EXP = new Uint8Array(512),
  LOG = new Uint8Array(256);
(function () {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function multiply(a, b) {
  return a && b ? EXP[LOG[a] + LOG[b]] : 0;
}

function generator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= multiply(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function correction(data, degree) {
  const gen = generator(degree),
    rest = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift();
    rest.push(0);
    for (let i = 0; i < degree; i++) rest[i] ^= multiply(gen[i + 1], factor);
  }
  return rest;
}

/* ---------- données : en-tête, longueur, octets, remplissage, blocs entrelacés ---------- */
function capacity(version) {
  return ECC_M[version - 1][1].reduce((sum, [n, size]) => sum + n * size, 0);
}

function codewords(bytes, version) {
  const bits = [];
  const put = (value, length) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  const total = capacity(version) * 8;
  put(0, Math.min(4, total - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((v, b) => (v << 1) | b, 0));
  for (let pad = 0; data.length < capacity(version); pad++) data.push(pad % 2 ? 0x11 : 0xec);
  // blocs, correction de chaque bloc, puis entrelacement
  const [eccSize, groups] = ECC_M[version - 1];
  const blocks = [];
  let at = 0;
  groups.forEach(([count, size]) => {
    for (let k = 0; k < count; k++) {
      const block = data.slice(at, at + size);
      at += size;
      blocks.push({ data: block, ecc: correction(block, eccSize) });
    }
  });
  const out = [];
  const longest = Math.max(...blocks.map((b) => b.data.length));
  for (let i = 0; i < longest; i++) blocks.forEach((b) => i < b.data.length && out.push(b.data[i]));
  for (let i = 0; i < eccSize; i++) blocks.forEach((b) => out.push(b.ecc[i]));
  return out;
}

/* ---------- grille ---------- */
function emptyGrid(size) {
  return {
    dark: Array.from({ length: size }, () => new Array(size).fill(false)),
    fixed: Array.from({ length: size }, () => new Array(size).fill(false))
  };
}

function setFixed(grid, x, y, dark) {
  grid.dark[y][x] = dark;
  grid.fixed[y][x] = true;
}

function finder(grid, cx, cy) {
  const size = grid.dark.length;
  for (let dy = -4; dy <= 4; dy++)
    for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx,
        y = cy + dy;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      setFixed(grid, x, y, d !== 2 && d !== 4);
    }
}

function functionPatterns(grid, version) {
  const size = grid.dark.length;
  for (let i = 0; i < size; i++) {
    setFixed(grid, 6, i, i % 2 === 0);
    setFixed(grid, i, 6, i % 2 === 0);
  }
  finder(grid, 3, 3);
  finder(grid, size - 4, 3);
  finder(grid, 3, size - 4);
  const centers = ALIGN[version - 1],
    last = centers.length - 1;
  centers.forEach((cy, i) =>
    centers.forEach((cx, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) setFixed(grid, cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    })
  );
  // places réservées des infos de format (remplies plus tard) et du module toujours noir
  formatBits(grid, 0);
  setFixed(grid, 8, size - 8, true);
  if (version >= 7) versionBits(grid, version);
}

function bch(value, poly, shift) {
  let rest = value << shift;
  const top = Math.floor(Math.log2(poly));
  for (let i = Math.floor(Math.log2(rest || 1)); i >= top; i--) if ((rest >>> i) & 1) rest ^= poly << (i - top);
  return (value << shift) | rest;
}

function formatBits(grid, mask) {
  const size = grid.dark.length;
  // correction M = 00
  const bits = bch((0b00 << 3) | mask, 0b10100110111, 10) ^ 0b101010000010010;
  const bit = (i) => ((bits >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) setFixed(grid, 8, i, bit(i));
  setFixed(grid, 8, 7, bit(6));
  setFixed(grid, 8, 8, bit(7));
  setFixed(grid, 7, 8, bit(8));
  for (let i = 9; i < 15; i++) setFixed(grid, 14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) setFixed(grid, size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) setFixed(grid, 8, size - 15 + i, bit(i));
}

function versionBits(grid, version) {
  const size = grid.dark.length,
    bits = bch(version, 0b1111100100101, 12);
  for (let i = 0; i < 18; i++) {
    const dark = ((bits >>> i) & 1) === 1,
      a = size - 11 + (i % 3),
      b = Math.floor(i / 3);
    setFixed(grid, a, b, dark);
    setFixed(grid, b, a, dark);
  }
}

function placeData(grid, words) {
  const size = grid.dark.length;
  let bit = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j,
          upward = ((right + 1) & 2) === 0,
          y = upward ? size - 1 - vert : vert;
        if (grid.fixed[y][x]) continue;
        grid.dark[y][x] = bit < words.length * 8 && ((words[bit >>> 3] >>> (7 - (bit & 7))) & 1) === 1;
        bit++;
      }
  }
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
];

function applyMask(grid, mask) {
  const size = grid.dark.length;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (!grid.fixed[y][x] && MASKS[mask](x, y)) grid.dark[y][x] = !grid.dark[y][x];
}

/* Pénalité de la norme : suites de même couleur, carrés 2×2, motifs semblables aux repères, équilibre noir/blanc. */
export function penalty(dark) {
  const size = dark.length;
  let score = 0;
  const lines = [];
  for (let i = 0; i < size; i++) {
    lines.push(dark[i]);
    lines.push(dark.map((row) => row[i]));
  }
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    const s = line.map((d) => (d ? "1" : "0")).join("");
    for (const pattern of ["10111010000", "00001011101"])
      for (let at = s.indexOf(pattern); at !== -1; at = s.indexOf(pattern, at + 1)) score += 40;
  }
  for (let y = 0; y < size - 1; y++)
    for (let x = 0; x < size - 1; x++) {
      const c = dark[y][x];
      if (c === dark[y][x + 1] && c === dark[y + 1][x] && c === dark[y + 1][x + 1]) score += 3;
    }
  const black = dark.reduce((n, row) => n + row.filter(Boolean).length, 0);
  score += Math.floor(Math.abs((black * 20) / (size * size) - 10)) * 10;
  return score;
}

/* QR code du texte (UTF-8). mask : imposer un masque (0 à 7), sinon le moins pénalisé. */
export function qrCode(text, mask) {
  const bytes = Array.from(new TextEncoder().encode(String(text)));
  let version = 1;
  // en-tête 4 bits + longueur 8 ou 16 bits + données
  while (version <= 10 && 4 + (version < 10 ? 8 : 16) + bytes.length * 8 > capacity(version) * 8) version++;
  if (version > 10) throw new RangeError("texte trop long pour le QR code");
  const words = codewords(bytes, version),
    size = 17 + 4 * version;
  let best = null;
  for (let m = 0; m < 8; m++) {
    if (mask !== undefined && m !== mask) continue;
    const grid = emptyGrid(size);
    functionPatterns(grid, version);
    placeData(grid, words);
    applyMask(grid, m);
    formatBits(grid, m);
    const score = penalty(grid.dark);
    if (!best || score < best.score) best = { score, mask: m, version, modules: grid.dark };
  }
  return { version: best.version, mask: best.mask, modules: best.modules };
}

/* Dessin SVG (marge de 4 modules, exigée par les lecteurs). */
export function qrSvg(text, label) {
  const { modules } = qrCode(text),
    size = modules.length,
    full = size + 8;
  let path = "";
  modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += "M" + (x + 4) + " " + (y + 4) + "h1v1h-1z";
    })
  );
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    full +
    " " +
    full +
    '" shape-rendering="crispEdges" role="img"' +
    (label ? ' aria-label="' + String(label).replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";") + '"' : "") +
    '><rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="' +
    path +
    '"/></svg>'
  );
}
