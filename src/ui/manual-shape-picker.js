/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* « Saisir à la main » : choix de la forme (pictos) ; les champs et leurs libellés suivent la forme choisie. */

import { translate } from "../i18n/i18n.js";
import { SHAPES } from "../project/manual-shapes.js";
import { byId, escapeHtml } from "../util/dom.js";
import { readLengthField } from "./lengths.js";

const ICONS = {
  rect: '<rect x="3" y="6" width="18" height="12"/>',
  round: '<rect x="3" y="6" width="18" height="12" rx="4"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  ring: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="9" ry="5.5"/>',
  slot: '<rect x="3" y="8" width="18" height="8" rx="4"/>',
  diamond: '<path d="M12 3 21 12 12 21 3 12Z"/>',
  tri: '<path d="M12 4 21 19H3Z"/>',
  poly: '<path d="M7.5 4h9l4.5 8-4.5 8h-9L3 12Z"/>',
  half: '<path d="M3 16a9 9 0 0 1 18 0Z"/>'
};

// libellés des deux champs de cote, et champs en plus, pour chaque forme (null : champ caché)
const FIELDS = {
  rect: { L: "panel.L", W: "panel.W" },
  round: { L: "panel.L", W: "panel.W", radius: true },
  circle: { L: "manual.diam", W: null },
  ring: { L: "manual.diamOut", W: "manual.diamIn" },
  ellipse: { L: "panel.L", W: "panel.W" },
  slot: { L: "panel.L", W: "panel.W" },
  diamond: { L: "manual.diagL", W: "manual.diagW" },
  tri: { L: "manual.height", W: "manual.base", tri: true },
  poly: { L: "manual.diamCorners", W: null, sides: true },
  half: { L: "manual.diam", W: null }
};

let current = "rect";

/* Forme et cotes en plus, prêtes pour newManualPart. */
export function shapeEntry() {
  return {
    kind: current,
    radius: readLengthField(byId("manR")),
    hole: current === "ring" ? readLengthField(byId("manW")) || 0 : 0,
    sides: Number(byId("manSides").value),
    right: byId("manTri").value === "right"
  };
}

/* Le deuxième champ de cote compte-t-il (sinon : caché, ou trou facultatif) ? */
export function needsWidth() {
  return FIELDS[current].W !== null && current !== "ring";
}

function renderFields() {
  const f = FIELDS[current];
  byId("manLLbl").textContent = translate(f.L);
  byId("manWWrap").hidden = f.W === null;
  if (f.W) byId("manWLbl").textContent = translate(f.W);
  byId("manRWrap").hidden = !f.radius;
  byId("manSidesWrap").hidden = !f.sides;
  byId("manTriWrap").hidden = !f.tri;
}

export function renderShapePicker() {
  byId("manShapes").innerHTML = SHAPES.map(function (k) {
    const name = escapeHtml(translate("manual.shape." + k));
    return (
      '<button type="button" role="radio" data-shape="' +
      k +
      '" aria-checked="' +
      (k === current) +
      '" tabindex="' +
      (k === current ? 0 : -1) +
      '" title="' +
      name +
      '" aria-label="' +
      name +
      '"><svg viewBox="0 0 24 24" aria-hidden="true">' +
      ICONS[k] +
      "</svg></button>"
    );
  }).join("");
  renderFields();
}

function choose(kind, focus) {
  current = kind;
  renderShapePicker();
  if (focus)
    byId("manShapes")
      .querySelector('[data-shape="' + kind + '"]')
      .focus();
}

export function bindShapePicker() {
  byId("manShapes").addEventListener("click", function (e) {
    const b = e.target.closest("[data-shape]");
    if (b) choose(b.dataset.shape, false);
  });
  // flèches du clavier : forme suivante / précédente (groupe de boutons radio)
  byId("manShapes").addEventListener("keydown", function (e) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = SHAPES.indexOf(current);
    choose(SHAPES[(i + step + SHAPES.length) % SHAPES.length], true);
  });
  renderShapePicker();
}
