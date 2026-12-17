/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Nouveautés de chaque version, affichées dans les réglages, rangées par catégorie : n nouveau, a amélioré,
   c corrigé. Chaque nouvelle version ajoute une ligne en tête : [version, date, id, catégories]. Ses textes sont les
   clés rn.<id>.1, rn.<id>.2… (traduites dans toutes les langues), une par lettre de « catégories », dans l'ordre.
   Des versions sans contenu propre sont regroupées sous un seul titre (« 1.0.1 – 1.0.4 »). */

import { translate } from "../i18n/i18n.js";
import { byId, escapeHtml } from "../util/dom.js";

// ordre d'affichage des catégories
const CATEGORIES = ["n", "a", "c"];

const RELEASE_NOTES = [
  ["1.10.18", "2026-12-16", "11018", "nn"],
  ["1.10.17", "2026-12-16", "11017", "a"],
  ["1.10.16", "2026-12-14", "11016", "a"],
  ["1.10.15", "2026-12-14", "11015", "na"],
  ["1.10.14", "2026-12-11", "11014", "nacc"],
  ["1.10.13", "2026-12-10", "11013", "a"],
  ["1.10.12", "2026-12-10", "11012", "nnc"],
  ["1.10.10", "2026-12-10", "11010", "nnnaac"],
  ["1.10.9", "2026-12-09", "1109", "naa"],
  ["1.10.8", "2026-12-08", "1108", "nnnaaaa"],
  ["1.10.7", "2026-12-08", "1107", "c"],
  ["1.10.6", "2026-11-25", "1106", "na"],
  ["1.10.5", "2026-11-25", "1105", "ac"],
  ["1.10.4", "2026-11-25", "1104", "nnaaa"],
  ["1.10.3", "2026-11-25", "1103", "nnna"],
  ["1.10.2", "2026-11-24", "1102", "n"],
  ["1.10.1", "2026-11-23", "1101", "nnaa"],
  ["1.10.0", "2026-11-23", "1100", "nnna"],
  ["1.9.9", "2026-11-23", "199", "nna"],
  ["1.9.8", "2026-11-21", "198", "nn"],
  ["1.9.7", "2026-11-20", "197", "nacc"],
  ["1.9.6", "2026-11-20", "196", "nnc"],
  ["1.9.5", "2026-11-20", "195", "cccc"],
  ["1.9.4", "2026-11-19", "194", "c"],
  ["1.9.3", "2026-11-19", "193", "nnnnnaaac"],
  ["1.9.2", "2026-11-19", "192", "aa"],
  ["1.9.1", "2026-11-17", "191", "aa"],
  ["1.9.0", "2026-11-17", "190", "nnnc"],
  ["1.8.1", "2026-11-17", "181", "c"],
  ["1.8.0", "2026-11-17", "180", "nnnn"],
  ["1.7.0", "2026-11-16", "170", "nna"],
  ["1.6.0", "2026-11-16", "160", "nac"],
  ["1.5.0", "2026-11-16", "150", "nna"],
  ["1.4.1", "2026-11-16", "141", "nna"],
  ["1.4.0", "2026-11-15", "140", "n"],
  ["1.3.0", "2026-11-15", "130", "aac"],
  ["1.2.6", "2026-11-12", "126", "na"],
  ["1.2.5", "2026-11-12", "125", "ac"],
  ["1.2.4", "2026-11-12", "124", "c"],
  ["1.2.3", "2026-11-12", "123", "na"],
  ["1.2.2", "2026-11-10", "122", "a"],
  ["1.2.1", "2026-11-10", "121", "na"],
  ["1.2.0", "2026-11-08", "120", "nnna"],
  ["1.1.2", "2026-11-04", "112", "n"],
  ["1.1.1", "2026-11-04", "111", "n"],
  ["1.1.0", "2026-11-04", "110", "nn"],
  ["1.0.9", "2026-11-02", "109", "a"],
  ["1.0.8", "2026-11-02", "108", "nc"],
  ["1.0.6 – 1.0.7", "2026-11-02", "106", "c"],
  ["1.0.5", "2026-11-02", "105", "n"],
  ["1.0.1 – 1.0.4", "2026-11-02", "101", "n"],
  ["1.0.0", "2026-11-02", "100", "n"]
];

export function renderReleaseNotes(loc) {
  var list = byId("newsList");
  if (!list) return;
  var dateFormat;
  try {
    dateFormat = new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", year: "numeric" });
  } catch (e) {
    dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });
  }
  list.innerHTML = RELEASE_NOTES.map(function (n) {
    var d = new Date(n[1] + "T12:00:00");
    return (
      '<li><span class="nv">' +
      escapeHtml(n[0]) +
      '</span><span class="nd">' +
      escapeHtml(dateFormat.format(d)) +
      "</span>" +
      CATEGORIES.map(function (cat) {
        var lines = [];
        n[3].split("").forEach(function (c, i) {
          if (c === cat) lines.push("<li>" + escapeHtml(translate("rn." + n[2] + "." + (i + 1))) + "</li>");
        });
        if (!lines.length) return "";
        return (
          '<div class="ncat ncat-' +
          cat +
          '"><span class="ntag">' +
          escapeHtml(translate("rn.cat." + cat)) +
          "</span><ul>" +
          lines.join("") +
          "</ul></div>"
        );
      }).join("") +
      "</li>"
    );
  }).join("");
}
