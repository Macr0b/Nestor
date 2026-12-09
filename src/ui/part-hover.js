/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Lien entre la liste des pièces et le plan : survoler (ou parcourir au clavier) une ligne fait ressortir tous ses
   exemplaires sur le plan, survoler une pièce du plan fait ressortir sa ligne et ses autres exemplaires.
   Le clic sur une pièce du plan, qui ouvre sa ligne, est dans result-view.js (attribut data-part). */

import { byId } from "../util/dom.js";

let current = null;

function setHighlight(i) {
  if (i === current) return;
  current = i;
  document.querySelectorAll(".part-hl").forEach(function (el) {
    el.classList.remove("part-hl");
  });
  // pendant un survol, les autres pièces du plan s'effacent
  byId("result").classList.toggle("hl-on", i !== null);
  if (i === null) return;
  document
    .querySelectorAll('#types .trow[data-i="' + i + '"], #result .svg-piece[data-part="' + i + '"]')
    .forEach(function (el) {
      el.classList.add("part-hl");
    });
}

function partFromRow(target) {
  var row = target.closest && target.closest("#types .trow");
  return row ? +row.dataset.i : null;
}

function partFromPlan(target) {
  var piece = target.closest && target.closest(".svg-piece[data-part]");
  return piece ? +piece.dataset.part : null;
}

export function bindPartHover() {
  var list = byId("types"),
    plan = byId("result");
  list.addEventListener("mouseover", function (e) {
    setHighlight(partFromRow(e.target));
  });
  list.addEventListener("focusin", function (e) {
    setHighlight(partFromRow(e.target));
  });
  plan.addEventListener("mouseover", function (e) {
    setHighlight(partFromPlan(e.target));
  });
  [list, plan].forEach(function (zone) {
    zone.addEventListener("mouseleave", function () {
      setHighlight(null);
    });
  });
  list.addEventListener("focusout", function (e) {
    if (!list.contains(e.relatedTarget)) setHighlight(null);
  });
}

/* Après un nouveau dessin du plan ou de la liste, la pièce survolée garde son surlignage. */
export function refreshPartHover() {
  var i = current;
  current = null;
  setHighlight(i);
}
