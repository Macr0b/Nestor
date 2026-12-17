/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* « + Nouveau » dans le cadre Projet d'Imbrication : une confirmation dans le cadre (pas de fenêtre), qui dit ce
   qui arrive au projet en cours : gardé dans tes projets, ou changements perdus (avec « Enregistrer puis nouveau »).
   Le nouveau projet est vide (sans pièces), avec les panneaux habituels ; le curseur va dans son nom. */

import { byId, escapeHtml } from "../util/dom.js";
import { translate } from "../i18n/i18n.js";
import { projectStatus, saveCurrentProject, startNewProject } from "./projects-dialog.js";

function button(act, key, primary) {
  return (
    '<button type="button" class="btn sm' +
    (primary ? " primary" : "") +
    '" data-new="' +
    act +
    '">' +
    escapeHtml(translate(key)) +
    "</button>"
  );
}

function ask() {
  var box = byId("newProjAsk"),
    status = projectStatus(),
    text = escapeHtml(translate("proj.newAsk")),
    buttons;
  if (status.dirty) {
    text += " <b>" + escapeHtml(translate("proj.newLost")) + "</b>";
    buttons =
      button("save", "proj.saveThenNew", true) + button("go", "proj.newNoSave", false) + button("cancel", "nb.cancel");
  } else {
    if (status.kept && status.name) text += " " + escapeHtml(translate("proj.newKept", { n: status.name }));
    buttons = button("go", "proj.new", true) + button("cancel", "nb.cancel");
  }
  box.classList.toggle("warn", status.dirty);
  box.innerHTML = "<p>" + text + '</p><div class="new-proj-btns">' + buttons + "</div>";
  box.hidden = false;
  byId("btnNewProj").setAttribute("aria-expanded", "true");
  box.querySelector("[data-new]").focus();
}

function close(focusButton) {
  byId("newProjAsk").hidden = true;
  byId("btnNewProj").setAttribute("aria-expanded", "false");
  if (focusButton) byId("btnNewProj").focus();
}

function startFresh() {
  close(false);
  return startNewProject().then(function () {
    byId("projName").focus();
  });
}

export function bindNewProject() {
  byId("btnNewProj").addEventListener("click", function () {
    if (byId("newProjAsk").hidden) ask();
    else close(true);
  });
  byId("newProjAsk").addEventListener("click", function (e) {
    var b = e.target.closest("[data-new]");
    if (!b) return;
    if (b.dataset.new === "cancel") return close(true);
    if (b.dataset.new === "go") return startFresh();
    // enregistrer d'abord ; si ça n'a pas pris (changements toujours là), la question reste
    saveCurrentProject(false).then(function () {
      if (projectStatus().dirty) ask();
      else startFresh();
    });
  });
  byId("newProjAsk").addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      e.stopPropagation();
      close(true);
    }
  });
}
