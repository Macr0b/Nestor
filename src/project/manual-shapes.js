/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Formes saisies à la main : rectangle, coins arrondis, cercle, anneau, ellipse, oblong, losange, triangle,
   polygone régulier, demi-cercle. Chaque forme donne des contours fermés en mm (le premier est le contour extérieur,
   les suivants sont des trous), posés à partir de (0, 0), avec leur encombrement (w, h). Les courbes sont faites
   de petits segments : au plus 0,05 mm d'écart avec la vraie courbe. */

export const SHAPES = ["rect", "round", "circle", "ring", "ellipse", "slot", "diamond", "tri", "poly", "half"];

// écart maximal toléré entre la corde et l'arc (mm)
const CHORD_ERROR = 0.05;

/* Nombre de segments pour un arc de rayon r et d'angle a (radians). */
export function arcSegments(r, angle) {
  if (!(r > 0)) return 1;
  const step = 2 * Math.acos(Math.max(-1, 1 - CHORD_ERROR / r));
  return Math.max(4, Math.min(720, Math.ceil(angle / (step || angle))));
}

// points d'un arc de centre (cx, cy), rayons rx / ry, de a1 à a2 (sans le dernier point si full)
function arc(cx, cy, rx, ry, a1, a2, closeLoop) {
  // multiple de 4 : les points tombent sur les axes, l'encombrement est exact (Ø 100 → 100 × 100, pas 99,95)
  const k = Math.ceil(arcSegments(Math.max(rx, ry), Math.abs(a2 - a1)) / 4) * 4,
    pts = [];
  for (let i = 0; i < (closeLoop ? k : k + 1); i++) {
    const t = a1 + ((a2 - a1) * i) / k;
    pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  return pts;
}

function closed(pts) {
  return { closed: true, layer: "", color: "", pts: pts };
}

function rect(w, h) {
  return [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h]
  ];
}

function rounded(w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (!(r > 0)) return rect(w, h);
  const q = Math.PI / 2;
  return []
    .concat(arc(w - r, r, r, r, -q, 0))
    .concat(arc(w - r, h - r, r, r, 0, q))
    .concat(arc(r, h - r, r, r, q, 2 * q))
    .concat(arc(r, r, r, r, 2 * q, 3 * q));
}

function ellipse(w, h) {
  return arc(w / 2, h / 2, w / 2, h / 2, 0, 2 * Math.PI, true);
}

// oblong : deux demi-cercles reliés, le long du plus grand côté
function slot(w, h) {
  if (w >= h) {
    const r = h / 2;
    return arc(w - r, r, r, r, -Math.PI / 2, Math.PI / 2).concat(arc(r, r, r, r, Math.PI / 2, (3 * Math.PI) / 2));
  }
  const r = w / 2;
  return arc(r, h - r, r, r, 0, Math.PI).concat(arc(r, r, r, r, Math.PI, 2 * Math.PI));
}

function diamond(w, h) {
  return [
    [w / 2, 0],
    [w, h / 2],
    [w / 2, h],
    [0, h / 2]
  ];
}

function triangle(w, h, right) {
  return right
    ? [
        [0, 0],
        [w, 0],
        [0, h]
      ]
    : [
        [0, 0],
        [w, 0],
        [w / 2, h]
      ];
}

// polygone régulier de n côtés inscrit dans un cercle de diamètre d, un côté à plat en bas
function polygon(n, d) {
  const r = d / 2,
    start = -Math.PI / 2 - Math.PI / n,
    pts = [];
  for (let i = 0; i < n; i++) {
    const t = start + (2 * Math.PI * i) / n;
    pts.push([r * Math.cos(t), r * Math.sin(t)]);
  }
  const minX = Math.min(...pts.map((p) => p[0])),
    minY = Math.min(...pts.map((p) => p[1]));
  return pts.map((p) => [p[0] - minX, p[1] - minY]);
}

function half(d) {
  const r = d / 2;
  return arc(r, 0, r, r, 0, Math.PI);
}

function size(pts) {
  return {
    w: Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])),
    h: Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]))
  };
}

const ok = (v) => typeof v === "number" && isFinite(v) && v > 0;

/* Forme : { kind, length, width, radius, hole, sides, right } (mm).
   Rend { paths, w, h } ou { error: "size" | "hole" | "sides" }. */
export function shapeGeometry(shape) {
  const kind = SHAPES.includes(shape.kind) ? shape.kind : "rect",
    L = Number(shape.length),
    W = Number(shape.width);
  let outer,
    holes = [];
  switch (kind) {
    case "circle":
    case "half":
    case "ring":
    case "poly":
      if (!ok(L)) return { error: "size" };
      break;
    default:
      if (!ok(L) || !ok(W)) return { error: "size" };
  }
  switch (kind) {
    case "round":
      outer = rounded(W, L, Number(shape.radius) || 0);
      break;
    case "circle":
      outer = ellipse(L, L);
      break;
    case "ring": {
      outer = ellipse(L, L);
      const d = Number(shape.hole) || 0;
      if (d < 0 || !isFinite(d)) return { error: "hole" };
      if (d >= L) return { error: "hole" };
      if (d > 0) {
        const off = (L - d) / 2;
        holes = [ellipse(d, d).map((p) => [p[0] + off, p[1] + off])];
      }
      break;
    }
    case "ellipse":
      outer = ellipse(W, L);
      break;
    case "slot":
      outer = slot(W, L);
      break;
    case "diamond":
      outer = diamond(W, L);
      break;
    case "tri":
      outer = triangle(W, L, !!shape.right);
      break;
    case "poly": {
      const n = Math.round(Number(shape.sides));
      if (!(n >= 3 && n <= 64)) return { error: "sides" };
      outer = polygon(n, L);
      break;
    }
    case "half":
      outer = half(L);
      break;
    default:
      outer = rect(W, L);
  }
  const box = size(outer);
  return { paths: [closed(outer)].concat(holes.map(closed)), w: box.w, h: box.h };
}

/* Contours mis à une nouvelle taille (w, h) : utile quand on change la taille d'une pièce saisie dans la liste. */
export function scalePaths(paths, fromW, fromH, toW, toH) {
  const kx = toW / fromW,
    ky = toH / fromH;
  return paths.map((p) => Object.assign({}, p, { pts: p.pts.map((q) => [q[0] * kx, q[1] * ky]) }));
}
