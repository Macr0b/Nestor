/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Échelle d'une pièce : largeur et longueur, cadenas des proportions, géométrie mise à l'échelle. */

import { parseNumber } from "../util/numbers.js";

/* échelle par pièce : la géométrie mise à l'échelle sert au calcul, au dessin et aux exports.
   « scale » : échelle de la largeur (et des deux tant que la pièce garde ses proportions) ;
   « scaleY » : échelle de la longueur quand elle diffère (cadenas ouvert) ; « free » : cadenas ouvert. */
export function partScale(part) {
  var percent = parseNumber(part.scale, 100);
  return percent > 0 ? percent : 100;
}

export function partScaleY(part) {
  var percent = parseNumber(part.scaleY, NaN);
  return percent > 0 ? percent : partScale(part);
}

// largeur et longueur à des échelles différentes : les ronds deviennent ovales
export function isStretched(part) {
  return Math.abs(partScale(part) - partScaleY(part)) > 1e-9;
}

function storeScales(part, x, y) {
  part.scale = x;
  if (Math.abs(x - y) > 1e-9) part.scaleY = y;
  else delete part.scaleY;
}

/* Nouvelle taille ou échelle saisie sur la ligne d'une pièce.
   field : « w » ou « h » (taille en mm), « x » ou « y » (échelle en %).
   Cadenas fermé : les deux côtés suivent dans la même proportion ; ouvert : seul le côté touché change.
   Rend true si l'échelle a changé (valeur positive et finie). */
export function resizePartScale(part, field, value) {
  if (!(value > 0) || !isFinite(value)) return false;
  var x = partScale(part),
    y = partScaleY(part),
    nx = x,
    ny = y;
  if (field === "w") nx = (value / part.w) * 100;
  else if (field === "h") ny = (value / part.h) * 100;
  else if (field === "x") nx = value;
  else if (field === "y") ny = value;
  else return false;
  if (!(nx > 0) || !(ny > 0) || !isFinite(nx) || !isFinite(ny)) return false;
  if (!part.free) {
    if (field === "w" || field === "x") ny = y * (nx / x);
    else nx = x * (ny / y);
  }
  storeScales(part, nx, ny);
  return true;
}

/* « Échelle de toutes les pièces » : la largeur prend la valeur, la longueur suit en gardant les proportions de la pièce. */
export function setAllScale(part, value) {
  storeScales(part, value, value * (partScaleY(part) / partScale(part)));
}

/* Cadenas : ouvert, les côtés changent chacun de leur côté ; refermé, la pièce garde sa forme. */
export function toggleScaleLock(part) {
  if (part.free) delete part.free;
  else part.free = true;
}

export function scaledPart(part) {
  var kx = partScale(part) / 100,
    ky = partScaleY(part) / 100;
  if (kx === 1 && ky === 1) return part;
  var key = kx + "×" + ky;
  if (!part._eff || part._effK !== key) {
    part._effK = key;
    part._eff = Object.assign({}, part, {
      w: part.w * kx,
      h: part.h * ky,
      paths: part.paths.map(function (p) {
        return {
          closed: p.closed,
          layer: p.layer,
          color: p.color,
          pts: p.pts.map(function (q) {
            return [q[0] * kx, q[1] * ky];
          })
        };
      })
    });
  }
  var scaled = part._eff;
  scaled.qty = part.qty;
  scaled.on = part.on;
  scaled.rot = part.rot;
  scaled.name = part.name;
  return scaled;
}
