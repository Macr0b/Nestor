/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Un clic sur le logo : ses pièces se rangent (logo-layouts.js), puis reviennent former le nom. Trois rangements
   différents, un par clic ; au quatrième, le logo refuse en tremblant. 30 s plus tard, tout recommence.
   Pendant un mouvement, les clics sont ignorés ; avec « moins d'animations » demandé, rien ne glisse. */

import { logoLayouts } from "./logo-layouts.js";

export const MOVE_MS = 650;
export const HOLD_MS = 1300;
export const SHAKE_MS = 650;
export const REST_MS = 30000;

export function bindLogoPlay() {
  var svg = document.querySelector("header.top .wordmark");
  if (!svg) return;
  var pieces = Array.prototype.slice.call(svg.querySelectorAll("path, polygon")),
    layouts = null,
    played = 0,
    busy = false,
    resting = null;

  // centres et tailles d'origine, au premier clic (le dessin doit être affiché pour être mesuré)
  function measure() {
    var boxes = pieces.map(function (p) {
      var b = p.getBBox();
      return { w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
    });
    return { boxes: boxes, spots: logoLayouts(boxes) };
  }

  function place(spots) {
    pieces.forEach(function (p, i) {
      var b = layouts.boxes[i],
        s = spots[i];
      p.style.transform =
        "translate(" + (s.x - b.cx) + "px, " + (s.y - b.cy) + "px) rotate(" + s.r + "deg) scale(" + s.k + ")";
    });
  }

  function home() {
    pieces.forEach(function (p) {
      p.style.transform = "";
    });
  }

  function later(fn, ms) {
    return new Promise(function (resolve) {
      setTimeout(function () {
        fn();
        resolve();
      }, ms);
    });
  }

  function arrange() {
    if (!layouts) layouts = measure();
    svg.classList.add("logo-moving");
    place(layouts.spots[played]);
    played++;
    return later(home, MOVE_MS + HOLD_MS).then(function () {
      return later(function () {
        svg.classList.remove("logo-moving");
      }, MOVE_MS);
    });
  }

  function refuse() {
    svg.classList.add("logo-nope");
    // 30 s après le premier refus, on peut recommencer
    if (!resting)
      resting = setTimeout(function () {
        played = 0;
        resting = null;
      }, REST_MS);
    return later(function () {
      svg.classList.remove("logo-nope");
    }, SHAKE_MS);
  }

  svg.closest("h1").addEventListener("click", function () {
    if (busy) return;
    busy = true;
    (played < 3 ? arrange() : refuse()).then(function () {
      busy = false;
    });
  });
}
