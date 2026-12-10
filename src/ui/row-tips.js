/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Bulles d'aide des lignes redessinées (pièces, panneaux) : posées après chaque dessin de la liste. */

import { translate } from "../i18n/i18n.js";
import { markField } from "./field-formulas.js";

// sélecteur dans la ligne → clé de la bulle
const PART_TIPS = {
  '[data-k="qty"]': "tip.partQty",
  '[data-fp="mode"]': "tip.partMode",
  '[data-k="kit"]': "tip.partKit",
  '[data-k="sp"]': "tip.partScale"
};
const PANEL_TIPS = {
  '[data-k="L"]': "tip.panelL",
  '[data-k="W"]': "tip.panelW",
  '[data-k="qty"]': "tip.panelStock",
  ".origin": "tip.panelOrigin"
};

function apply(root, tips) {
  if (!root) return;
  Object.keys(tips).forEach(function (selector) {
    const text = translate(tips[selector]);
    root.querySelectorAll(selector).forEach(function (el) {
      el.dataset.help = text;
      el.title = text;
      if ("len" in el.dataset) markField(el);
    });
  });
}

export function tipPartRows(root) {
  apply(root, PART_TIPS);
}

export function tipPanelRows(root) {
  apply(root, PANEL_TIPS);
}
