/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Annuler / Rétablir (⌘Z / ⇧⌘Z, Ctrl+Z / Ctrl+Y) dans l'onglet Imbrication. Après chaque action de l'utilisateur
   (saisie, choix, clic, fichier déposé), le projet est comparé à la dernière photo : s'il a changé, une étape est
   gardée. Les frappes dans un même champ, à moins d'une seconde d'écart, ne font qu'une étape. */

import { exportOptions } from "../export/export-options.js";
import { applyPhoto, createHistory, takePhoto } from "../project/history.js";
import { schedulePreferencesSave } from "../project/preferences.js";
import { state } from "../project/state.js";
import { session } from "../session.js";
import { renderAll } from "./render-all.js";

const history = createHistory();
let restoring = false;
let checkTimer = null;

function photo() {
  return takePhoto(state, exportOptions);
}

/* Nouveau point de départ (au lancement, ou quand un projet enregistré est ouvert). */
export function resetHistory() {
  history.reset(photo());
}

/* Garde une étape si le projet a changé depuis la dernière photo. */
export function noteChange(group) {
  if (restoring) return false;
  return history.record(photo(), group || null, Date.now());
}

function restore(target) {
  if (!target) return false;
  restoring = true;
  try {
    applyPhoto(target, state, exportOptions);
    // l'ancien plan parle d'autres pièces : il est refait
    session.lastResult = null;
    renderAll();
    schedulePreferencesSave();
  } finally {
    restoring = false;
  }
  return true;
}

// une modification pas encore notée (vérification en attente) est d'abord gardée : elle passe avant
function flushPending() {
  clearTimeout(checkTimer);
  noteChange(null);
}

export function undo() {
  flushPending();
  return restore(history.undo());
}

export function redo() {
  flushPending();
  return restore(history.redo());
}

/* Même champ = même groupe : son identifiant, ou le champ (data-k) de la ligne (data-i) qui le contient. */
function groupOf(target) {
  if (!target || !target.closest) return null;
  if (target.id) return target.id;
  const row = target.closest("[data-i]");
  const key = target.dataset && (target.dataset.k || target.dataset.fp);
  return row && key ? row.dataset.i + ":" + key : null;
}

export function bindUndo() {
  ["input", "change", "click", "drop"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      // les frappes gardent leur groupe ; un clic ou un choix est une étape à lui seul
      const group = type === "input" ? groupOf(e.target) : null;
      clearTimeout(checkTimer);
      checkTimer = setTimeout(function () {
        noteChange(group);
      }, 0);
    });
  });
}
