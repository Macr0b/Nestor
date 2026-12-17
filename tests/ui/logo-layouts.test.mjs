// Rangements des pièces du logo : chaque pièce a sa place, sans chevauchement, dans les limites. Lancement : npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { logoLayouts, plateLayout, rowsLayout, spreadLayout } from "../../src/ui/logo-layouts.js";

// 18 pièces de tailles variées (le logo en a 13 : une grande, des moyennes, des petites, une ronde)
const BOXES = [
  [1110, 1180],
  [540, 740],
  [190, 190],
  [630, 490],
  [680, 490],
  [680, 490],
  [230, 1070],
  [420, 640],
  [810, 470],
  [610, 790],
  [570, 690],
  [480, 490],
  [190, 190],
  [370, 1070],
  [380, 380],
  [150, 650],
  [610, 660],
  [370, 750]
].map(([w, h]) => ({ w, h }));

// emprise d'une pièce à sa place : tournée d'un quart de tour, largeur et hauteur s'échangent ; réduite de k
function rect(box, s) {
  const turned = Math.abs(s.r % 180) === 90,
    w = (turned ? box.h : box.w) * s.k,
    h = (turned ? box.w : box.h) * s.k;
  return { x0: s.x - w / 2, x1: s.x + w / 2, y0: s.y - h / 2, y1: s.y + h / 2 };
}

describe("rangements du logo", () => {
  test("trois rangements différents, une place par pièce, sans chevauchement, dans 6300 × 1800 autour du logo", () => {
    const layouts = logoLayouts(BOXES);
    assert.equal(layouts.length, 3);
    for (const spots of layouts) {
      assert.equal(spots.length, BOXES.length);
      const rects = spots.map((s, i) => {
        assert.ok([0, 90].includes(s.r) && s.k > 0 && s.k <= 1 && isFinite(s.x) && isFinite(s.y));
        return rect(BOXES[i], s);
      });
      for (let a = 0; a < rects.length; a++) {
        const r = rects[a];
        assert.ok(r.x0 >= 5295 / 2 - 3150 - 1 && r.x1 <= 5295 / 2 + 3150 + 1, "dans la largeur");
        assert.ok(r.y0 >= 700 - 900 - 1 && r.y1 <= 700 + 900 + 1, "dans la hauteur");
        for (let b = a + 1; b < rects.length; b++) {
          const o = rects[b];
          const overlap =
            Math.min(r.x1, o.x1) - Math.max(r.x0, o.x0) > 1 && Math.min(r.y1, o.y1) - Math.max(r.y0, o.y0) > 1;
          assert.equal(overlap, false, `pièces ${a} et ${b} l'une sur l'autre`);
        }
      }
    }
    // différents : pas deux fois les mêmes places
    const key = (spots) => spots.map((s) => `${Math.round(s.x)},${Math.round(s.y)},${s.r}`).join(";");
    assert.equal(new Set(layouts.map(key)).size, 3);
  });

  test("plaque : les pièces hautes couchées ; deux rangées : de longueurs proches", () => {
    const plate = plateLayout(BOXES, 4600);
    assert.equal(plate[6].r, 90, "pièce haute et fine couchée");
    assert.equal(plate[3].r, 0, "pièce large laissée à plat");
    const rows = rowsLayout(BOXES);
    const ys = [...new Set(rows.map((s) => Math.round(s.y)))];
    assert.ok(ys.length >= 2);
    assert.ok(rows.every((s) => s.r === 0));
    assert.ok(spreadLayout(BOXES).some((s) => s.r === 90));
  });
});
