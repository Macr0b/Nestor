/* Formes saisies à la main : taille, trous, sens, finesse des courbes, erreurs, mise à l'échelle. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { arcSegments, scalePaths, shapeGeometry, SHAPES } from "../../src/project/manual-shapes.js";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

// aire signée (formule du lacet)
function area(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i],
      [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}

// plus grand écart entre une corde et le cercle de rayon r autour de (cx, cy)
function chordError(pts, cx, cy, r) {
  let worst = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    const mx = (a[0] + b[0]) / 2,
      my = (a[1] + b[1]) / 2;
    worst = Math.max(worst, r - Math.hypot(mx - cx, my - cy));
  }
  return worst;
}

function box(pts) {
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

test("chaque forme : contour fermé posé en (0, 0), encombrement exact, sans point invalide", () => {
  const cases = {
    rect: [{ length: 300, width: 200 }, 200, 300],
    round: [{ length: 300, width: 200, radius: 20 }, 200, 300],
    circle: [{ length: 100 }, 100, 100],
    ring: [{ length: 100, hole: 40 }, 100, 100],
    ellipse: [{ length: 60, width: 150 }, 150, 60],
    slot: [{ length: 30, width: 120 }, 120, 30],
    diamond: [{ length: 80, width: 50 }, 50, 80],
    tri: [{ length: 70, width: 90 }, 90, 70],
    poly: [{ length: 100, sides: 6 }, 100, 100 * Math.cos(Math.PI / 6)],
    half: [{ length: 100 }, 100, 50]
  };
  assert.deepEqual(Object.keys(cases).sort(), SHAPES.slice().sort());
  for (const [kind, [input, w, h]] of Object.entries(cases)) {
    const g = shapeGeometry(Object.assign({ kind }, input));
    assert.ok(!g.error, kind);
    near(g.w, w, 1e-6);
    near(g.h, h, 1e-6);
    const outer = g.paths[0];
    assert.equal(outer.closed, true, kind);
    assert.ok(outer.pts.length >= 3, kind);
    assert.ok(
      outer.pts.every((p) => p.every(Number.isFinite)),
      kind
    );
    const b = box(outer.pts);
    near(b.x0, 0, 1e-9);
    near(b.y0, 0, 1e-9);
    // pas de point doublé (le contour se ferme tout seul)
    for (let i = 0; i < outer.pts.length; i++) {
      const a = outer.pts[i],
        c = outer.pts[(i + 1) % outer.pts.length];
      assert.ok(Math.hypot(a[0] - c[0], a[1] - c[1]) > 1e-9, `${kind} : point doublé en ${i}`);
    }
  }
});

test("aires : proches des vraies (courbes à 0,05 mm près)", () => {
  near(Math.abs(area(shapeGeometry({ kind: "rect", length: 300, width: 200 }).paths[0].pts)), 60000);
  near(
    Math.abs(area(shapeGeometry({ kind: "circle", length: 100 }).paths[0].pts)),
    Math.PI * 2500,
    0.05 * Math.PI * 100
  );
  near(
    Math.abs(area(shapeGeometry({ kind: "ellipse", length: 60, width: 150 }).paths[0].pts)),
    Math.PI * 75 * 30,
    0.05 * 400
  );
  near(Math.abs(area(shapeGeometry({ kind: "diamond", length: 80, width: 50 }).paths[0].pts)), 2000);
  near(Math.abs(area(shapeGeometry({ kind: "tri", length: 70, width: 90 }).paths[0].pts)), 3150);
  near(Math.abs(area(shapeGeometry({ kind: "tri", length: 70, width: 90, right: true }).paths[0].pts)), 3150);
  near(Math.abs(area(shapeGeometry({ kind: "half", length: 100 }).paths[0].pts)), (Math.PI * 2500) / 2, 0.05 * 200);
  near(
    Math.abs(area(shapeGeometry({ kind: "slot", length: 30, width: 120 }).paths[0].pts)),
    90 * 30 + Math.PI * 225,
    0.05 * 300
  );
  near(
    Math.abs(area(shapeGeometry({ kind: "round", length: 300, width: 200, radius: 20 }).paths[0].pts)),
    60000 - (4 - Math.PI) * 400,
    0.05 * 1000
  );
  // hexagone de 100 mm entre les coins
  near(
    Math.abs(area(shapeGeometry({ kind: "poly", length: 100, sides: 6 }).paths[0].pts)),
    (3 * Math.sqrt(3) * 2500) / 2
  );
});

test("courbes : jamais plus de 0,05 mm d'écart, petits ou grands rayons", () => {
  for (const d of [2, 10, 100, 1000, 3000]) {
    const pts = shapeGeometry({ kind: "circle", length: d }).paths[0].pts;
    assert.ok(chordError(pts, d / 2, d / 2, d / 2) <= 0.05 + 1e-9, `Ø ${d}`);
  }
  assert.equal(arcSegments(0, Math.PI), 1);
  assert.equal(arcSegments(0.01, 2 * Math.PI), 4, "au moins 4 segments");
  assert.equal(arcSegments(1e7, 2 * Math.PI), 720, "au plus 720 segments");
  assert.ok(arcSegments(50, Math.PI) < arcSegments(50, 2 * Math.PI));
});

test("anneau : le trou est un second contour, centré", () => {
  const g = shapeGeometry({ kind: "ring", length: 100, hole: 40 });
  assert.equal(g.paths.length, 2);
  const b = box(g.paths[1].pts);
  near(b.x0, 30, 1e-6);
  near(b.x1, 70, 1e-6);
  near(b.y0, 30, 1e-6);
  near(b.y1, 70, 1e-6);
  // sans trou : un disque
  assert.equal(shapeGeometry({ kind: "ring", length: 100, hole: 0 }).paths.length, 1);
  assert.equal(shapeGeometry({ kind: "ring", length: 100 }).paths.length, 1);
});

test("triangle : isocèle (pointe au milieu) ou rectangle (angle droit en bas à gauche)", () => {
  assert.deepEqual(shapeGeometry({ kind: "tri", length: 70, width: 90 }).paths[0].pts, [
    [0, 0],
    [90, 0],
    [45, 70]
  ]);
  assert.deepEqual(shapeGeometry({ kind: "tri", length: 70, width: 90, right: true }).paths[0].pts, [
    [0, 0],
    [90, 0],
    [0, 70]
  ]);
});

test("polygone : un côté à plat en bas, de 3 à 64 côtés", () => {
  for (const n of [3, 4, 5, 6, 8, 12, 64]) {
    const g = shapeGeometry({ kind: "poly", length: 100, sides: n });
    assert.equal(g.paths[0].pts.length, n);
    const bottom = g.paths[0].pts.filter((p) => Math.abs(p[1]) < 1e-9);
    assert.equal(bottom.length, 2, `${n} côtés : un côté posé à plat`);
    // tous les coins sur le cercle de Ø 100
    const cx = g.paths[0].pts.reduce((s, p) => s + p[0], 0) / n,
      cy = g.paths[0].pts.reduce((s, p) => s + p[1], 0) / n;
    for (const p of g.paths[0].pts) near(Math.hypot(p[0] - cx, p[1] - cy), 50, 1e-6);
  }
  assert.equal(shapeGeometry({ kind: "poly", length: 100, sides: 5.6 }).paths[0].pts.length, 6, "arrondi");
});

test("oblong : en long ou en haut, selon le plus grand côté", () => {
  const wide = shapeGeometry({ kind: "slot", length: 30, width: 120 });
  near(wide.w, 120);
  near(wide.h, 30);
  const tall = shapeGeometry({ kind: "slot", length: 120, width: 30 });
  near(tall.w, 30);
  near(tall.h, 120);
  // carré : un cercle
  const sq = shapeGeometry({ kind: "slot", length: 40, width: 40 });
  near(Math.abs(area(sq.paths[0].pts)), Math.PI * 400, 0.05 * 130);
});

test("coins arrondis : rayon borné à la moitié du petit côté ; rayon nul = rectangle", () => {
  const big = shapeGeometry({ kind: "round", length: 100, width: 40, radius: 500 });
  near(big.w, 40, 1e-6);
  near(big.h, 100, 1e-6);
  assert.equal(shapeGeometry({ kind: "round", length: 100, width: 40, radius: 0 }).paths[0].pts.length, 4);
  assert.equal(shapeGeometry({ kind: "round", length: 100, width: 40 }).paths[0].pts.length, 4);
});

test("erreurs : taille manquante ou fausse, trou trop grand, côtés hors limites", () => {
  for (const kind of SHAPES) {
    assert.deepEqual(shapeGeometry({ kind, length: 0, width: 10, sides: 6 }), { error: "size" }, kind);
    assert.deepEqual(shapeGeometry({ kind, length: -5, width: 10, sides: 6 }), { error: "size" }, kind);
    assert.deepEqual(shapeGeometry({ kind, length: NaN, width: 10, sides: 6 }), { error: "size" }, kind);
  }
  // les formes à une seule mesure n'ont pas besoin de la largeur
  for (const kind of ["circle", "ring", "poly", "half"])
    assert.ok(!shapeGeometry({ kind, length: 50, sides: 6 }).error, kind);
  for (const kind of ["rect", "round", "ellipse", "slot", "diamond", "tri"])
    assert.deepEqual(shapeGeometry({ kind, length: 50 }), { error: "size" }, kind);
  assert.deepEqual(shapeGeometry({ kind: "ring", length: 50, hole: 50 }), { error: "hole" });
  assert.deepEqual(shapeGeometry({ kind: "ring", length: 50, hole: 60 }), { error: "hole" });
  assert.deepEqual(shapeGeometry({ kind: "ring", length: 50, hole: -1 }), { error: "hole" });
  for (const sides of [2, 65, 0, NaN, undefined])
    assert.deepEqual(shapeGeometry({ kind: "poly", length: 50, sides }), { error: "sides" }, String(sides));
  // forme inconnue : rectangle
  assert.equal(shapeGeometry({ kind: "étoile", length: 10, width: 20 }).paths[0].pts.length, 4);
});

test("mise à l'échelle : chaque contour suit, sans toucher à l'original", () => {
  const g = shapeGeometry({ kind: "ring", length: 100, hole: 40 });
  const before = JSON.stringify(g.paths);
  const s = scalePaths(g.paths, 100, 100, 200, 50);
  assert.equal(JSON.stringify(g.paths), before);
  const outer = box(s[0].pts),
    hole = box(s[1].pts);
  near(outer.x1, 200, 1e-6);
  near(outer.y1, 50, 1e-6);
  near(hole.x0, 60, 1e-6);
  near(hole.y0, 15, 1e-6);
  assert.equal(s[1].closed, true);
});
