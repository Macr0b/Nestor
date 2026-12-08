/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Explications repliées : chaque paragraphe d'explication est caché derrière un petit « ? » posé à côté de ce qu'il
   explique ; un clic l'ouvre sur place (pas de fenêtre), un autre le referme. Les avertissements et les consignes de
   sécurité, eux, restent toujours affichés. Ce qui est ouvert le reste quand le plan ou une liste est redessiné. */

import { translate } from "../i18n/i18n.js";
import { escapeHtml } from "../util/dom.js";

const opened = new Set();

/* Bouton « ? » pour le paragraphe d'identifiant id (pour les morceaux d'interface écrits en JS). */
export function explainButton(id) {
  var label = escapeHtml(translate("xp.btn"));
  return (
    '<button type="button" class="xp-btn" aria-controls="' +
    id +
    '" aria-expanded="' +
    opened.has(id) +
    '" aria-label="' +
    label +
    '" title="' +
    label +
    '">?</button>'
  );
}

/* Remet chaque « ? » et son paragraphe dans l'état voulu (après un nouveau dessin ou un changement de langue). */
export function refreshExplanations() {
  var label = translate("xp.btn");
  document.querySelectorAll(".xp-btn").forEach(function (button) {
    var id = button.getAttribute("aria-controls"),
      open = opened.has(id),
      text = document.getElementById(id);
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", label);
    button.title = label;
    if (text) text.hidden = !open;
  });
}

export function bindExplanations() {
  document.addEventListener("click", function (e) {
    var button = e.target.closest(".xp-btn");
    if (!button) return;
    // dans un <label>, le clic ne doit pas aussi agir sur le champ
    e.preventDefault();
    var id = button.getAttribute("aria-controls");
    if (opened.has(id)) opened.delete(id);
    else opened.add(id);
    refreshExplanations();
  });
  refreshExplanations();
}
