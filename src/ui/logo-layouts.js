/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Trois rangements des pièces du logo, dans le repère du dessin (viewBox) : pour chaque pièce, le centre où elle va,
   son quart de tour et sa réduction (k, pour que le rangement tienne dans le dessin). Calcul seul, sans page (logo-play.js anime). */

const GAP = 60;

function footprint(box, turned) {
  return turned ? { w: box.h, h: box.w } : { w: box.w, h: box.h };
}

/* « Plaque » : rangées serrées dans une largeur donnée, les pièces hautes couchées d'un quart de tour. */
export function plateLayout(boxes, width) {
  var order = boxes
    .map(function (b, i) {
      var turned = b.h > b.w * 1.15;
      return { i: i, turned: turned, f: footprint(b, turned) };
    })
    .sort(function (a, b) {
      return b.f.h - a.f.h;
    });
  var out = [],
    x = 0,
    y = 0,
    row = 0,
    rows = [];
  order.forEach(function (p) {
    if (x > 0 && x + p.f.w > width) {
      rows.push(x - GAP);
      y += row + GAP;
      x = 0;
      row = 0;
    }
    out[p.i] = { x: x + p.f.w / 2, y: y + p.f.h / 2, r: p.turned ? 90 : 0, line: rows.length };
    x += p.f.w + GAP;
    row = Math.max(row, p.f.h);
  });
  rows.push(x - GAP);
  return center(
    out.map(function (o) {
      // chaque rangée centrée dans la plaque
      return { x: o.x + (width - rows[o.line]) / 2, y: o.y, r: o.r };
    }),
    width,
    y + row
  );
}

/* « Étalé » : trois rangées aérées, les pièces couchées à plat, prises à tour de rôle (les lettres se mélangent). */
export function spreadLayout(boxes) {
  var lines = [[], [], []];
  boxes.forEach(function (b, i) {
    var turned = b.h > b.w * 1.15;
    lines[i % 3].push({ i: i, turned: turned, f: footprint(b, turned) });
  });
  var space = GAP * 4,
    out = [],
    widths = lines.map(function (line) {
      return (
        line.reduce(function (sum, p) {
          return sum + p.f.w + space;
        }, 0) - space
      );
    }),
    width = Math.max.apply(null, widths),
    y = 0;
  lines.forEach(function (line, k) {
    var x = (width - widths[k]) / 2,
      h = Math.max.apply(
        null,
        line.map(function (p) {
          return p.f.h;
        })
      );
    line.forEach(function (p) {
      out[p.i] = { x: x + p.f.w / 2, y: y + h / 2, r: p.turned ? 90 : 0 };
      x += p.f.w + space;
    });
    y += h + space;
  });
  return center(out, width, y - space);
}

/* « Deux rangées » : de la plus grande à la plus petite, partagées en deux rangées de même longueur. */
export function rowsLayout(boxes) {
  var order = boxes
    .map(function (b, i) {
      return { i: i, b: b };
    })
    .sort(function (a, b) {
      return b.b.w * b.b.h - a.b.w * a.b.h;
    });
  var lines = [
    { items: [], w: 0, h: 0 },
    { items: [], w: 0, h: 0 }
  ];
  order.forEach(function (p) {
    var line = lines[0].w <= lines[1].w ? lines[0] : lines[1];
    line.items.push(p);
    line.w += p.b.w + GAP;
    line.h = Math.max(line.h, p.b.h);
  });
  var out = [],
    width = Math.max(lines[0].w, lines[1].w) - GAP,
    y = 0;
  lines.forEach(function (line) {
    var x = (width - (line.w - GAP)) / 2;
    line.items.forEach(function (p) {
      out[p.i] = { x: x + p.b.w / 2, y: y + line.h - p.b.h / 2, r: 0 };
      x += p.b.w + GAP;
    });
    y += line.h + GAP;
  });
  return center(out, width, y - GAP);
}

/* Le rangement est centré sur le dessin d'origine (5295 × 1400) ; il peut en déborder un peu (6300 × 1800 au
   plus), plus grand il est réduit (k), les pièces avec. */
function center(spots, width, height) {
  var k = Math.min(1, 6300 / width, 1800 / height);
  return spots.map(function (s) {
    return { x: 5295 / 2 + (s.x - width / 2) * k, y: 700 + (s.y - height / 2) * k, r: s.r, k: k };
  });
}

/* Les trois rangements, dans l'ordre des clics. */
export function logoLayouts(boxes) {
  return [plateLayout(boxes, 4600), spreadLayout(boxes), rowsLayout(boxes)];
}
