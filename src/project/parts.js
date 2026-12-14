/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Outils sur les types de pièces : rotation autorisée, nom affiché, surface (l'échelle : part-scale.js). */

import { translate } from "../i18n/i18n.js";

export function rotationFromChoice(choice) {
  return choice === "free" || choice === "free1" ? choice : choice !== "fix";
}

export function rotationChoice(part) {
  return part.rot === "free" || part.rot === "free1" ? part.rot : part.rot ? "quarter" : "fix";
}

/* Calque nommé dans le fichier d'origine (le calque « 0 » des DXF ne compte pas). */
export function isNamedLayer(layer) {
  return !!layer && layer !== "0";
}

export function partDisplayName(part, index) {
  return part.name || (part.nameKey ? translate(part.nameKey) : translate("piece.default", { n: index + 1 }));
}

export function partArea(part) {
  var area = part.paths
    .filter(function (p) {
      return p.closed && p.pts.length > 2;
    })
    .map(function (p) {
      var a = 0,
        P = p.pts;
      for (var i = 0; i < P.length; i++) {
        var q = P[i],
          r = P[(i + 1) % P.length];
        a += q[0] * r[1] - r[0] * q[1];
      }
      return Math.abs(a / 2);
    })
    .sort(function (a, b) {
      return b - a;
    });
  if (!area.length) return part.w * part.h;
  var s = area[0];
  for (var i = 1; i < area.length; i++) s -= area[i];
  return Math.max(s, 0);
}
