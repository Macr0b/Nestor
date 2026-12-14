// Échelle d'une pièce : cadenas des proportions (largeur et longueur ensemble ou chacune de son côté). Lancement : npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  isStretched,
  partScale,
  partScaleY,
  resizePartScale,
  scaledPart,
  setAllScale,
  toggleScaleLock
} from "../../src/project/part-scale.js";
import { turnPart } from "../../src/project/turn-part.js";

// pièce 300 × 200 : un carré de 100 et un rond (8 points) de rayon 50 centré en 150, 100
const piece = (extra) =>
  Object.assign(
    {
      w: 300,
      h: 200,
      paths: [
        {
          closed: true,
          pts: [
            [0, 0],
            [300, 0],
            [300, 200],
            [0, 200]
          ]
        },
        {
          closed: true,
          pts: Array.from({ length: 8 }, (_, i) => [
            150 + 50 * Math.cos((i * Math.PI) / 4),
            100 + 50 * Math.sin((i * Math.PI) / 4)
          ])
        }
      ]
    },
    extra
  );
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + " ≠ " + b);

describe("échelle et cadenas des proportions", () => {
  test("cadenas fermé (par défaut) : la largeur entraîne la longueur, et l'inverse ; un seul % gardé", () => {
    const p = piece();
    assert.equal(resizePartScale(p, "w", 450), true);
    assert.deepEqual([partScale(p), partScaleY(p), "scaleY" in p], [150, 150, false]);
    assert.equal(resizePartScale(p, "h", 100), true);
    near(partScale(p), 50);
    assert.equal(isStretched(p), false);
    resizePartScale(p, "x", 80);
    assert.deepEqual([p.scale, partScaleY(p)], [80, 80]);
    resizePartScale(p, "y", 40);
    near(partScale(p), 40);
  });

  test("cadenas ouvert : chaque côté change seul ; la pièce mise à l'échelle est étirée (le rond devient ovale)", () => {
    const p = piece();
    toggleScaleLock(p);
    assert.equal(p.free, true);
    resizePartScale(p, "w", 450);
    assert.deepEqual([partScale(p), partScaleY(p)], [150, 100]);
    assert.equal(isStretched(p), true);
    resizePartScale(p, "y", 50);
    assert.deepEqual([partScale(p), partScaleY(p)], [150, 50]);
    const s = scaledPart(p);
    assert.deepEqual([s.w, s.h], [450, 100]);
    const xs = s.paths[1].pts.map((q) => q[0]),
      ys = s.paths[1].pts.map((q) => q[1]);
    near(Math.max(...xs) - Math.min(...xs), 150);
    near(Math.max(...ys) - Math.min(...ys), 50);
    // l'original ne bouge pas ; le résultat suit un nouveau changement (pas de vieux cache)
    assert.deepEqual(p.paths[0].pts[2], [300, 200]);
    resizePartScale(p, "h", 200);
    assert.deepEqual([scaledPart(p).w, scaledPart(p).h], [450, 200]);
    // revenu aux mêmes % : plus étirée, plus de scaleY
    resizePartScale(p, "y", 150);
    assert.equal("scaleY" in p, false);
    assert.equal(isStretched(p), false);
  });

  test("cadenas refermé : la forme étirée est gardée, les deux côtés suivent ensuite dans le même rapport", () => {
    const p = piece({ free: true });
    resizePartScale(p, "x", 150);
    toggleScaleLock(p);
    assert.equal("free" in p, false);
    assert.deepEqual([partScale(p), partScaleY(p)], [150, 100]);
    resizePartScale(p, "w", 900);
    assert.deepEqual([partScale(p), partScaleY(p)], [300, 200]);
    resizePartScale(p, "h", 100);
    assert.deepEqual([partScale(p), partScaleY(p)], [75, 50]);
  });

  test("« Échelle de toutes les pièces » : chaque pièce garde ses proportions", () => {
    const a = piece(),
      b = piece({ scale: 150, scaleY: 100 });
    setAllScale(a, 120);
    setAllScale(b, 120);
    assert.deepEqual([partScale(a), "scaleY" in a], [120, false]);
    near(partScale(b), 120);
    near(partScaleY(b), 80);
  });

  test("valeurs refusées : vide, zéro, négatif, infini, champ inconnu", () => {
    const p = piece({ scale: 150, scaleY: 100, free: true });
    for (const [f, v] of [
      ["w", NaN],
      ["w", 0],
      ["h", -3],
      ["x", Infinity],
      ["z", 50]
    ])
      assert.equal(resizePartScale(p, f, v), false);
    assert.deepEqual([p.scale, p.scaleY], [150, 100]);
    // échelle de longueur abîmée : la longueur suit la largeur
    assert.equal(partScaleY({ scale: 70, scaleY: "x" }), 70);
    assert.equal(partScaleY({ scaleY: -1 }), 100);
    assert.equal(isStretched({ scale: "50" }), false);
  });

  test("quart de tour d'une pièce étirée : largeur et longueur échangent aussi leurs échelles", () => {
    const p = piece({ scale: 150, scaleY: 50 });
    const before = scaledPart(p);
    turnPart(p, 1);
    assert.deepEqual([p.scale, p.scaleY], [50, 150]);
    const after = scaledPart(p);
    near(after.w, before.h);
    near(after.h, before.w);
    // pièce non étirée : rien d'ajouté
    const q = piece({ scale: "50" });
    turnPart(q, -1);
    assert.deepEqual([q.scale, "scaleY" in q], ["50", false]);
  });
});
