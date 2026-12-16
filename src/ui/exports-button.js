/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Bouton « Derniers exports », à gauche des Réglages, sur ordinateur : il paraît après un premier export, un point
   bleu signale un nouveau fichier. Son petit panneau liste les derniers fichiers et dit où ils sont partis : le
   dossier d'export (Chrome, Edge), ou les Téléchargements avec le raccourci du navigateur pour les ouvrir (une page
   web ne peut pas ouvrir un dossier elle-même). Il se ferme d'un clic ailleurs ou avec Échap. */

import { byId, escapeHtml } from "../util/dom.js";
import { currentLanguage, languageLocale, translate } from "../i18n/i18n.js";
import { downloadsShortcut, readRecent, timeAgo } from "../export/recent-exports.js";
import {
  allowExportFolder,
  chooseExportFolder,
  exportFolderState,
  onExportsChange,
  stopExportFolder
} from "../export/export-folder.js";

let wrap, button, panel, dot;

function keys(list) {
  return list
    .map(function (k) {
      return "<kbd>" + escapeHtml(k) + "</kbd>";
    })
    .join("");
}

async function render() {
  var list = readRecent(),
    where = await exportFolderState(),
    locale = languageLocale(currentLanguage),
    now = Date.now();
  var rows = list
    .map(function (x, i) {
      return (
        '<li><span class="exp-name">' +
        (i === 0 ? "<b>" + escapeHtml(x.name) + "</b>" : escapeHtml(x.name)) +
        '</span><span class="exp-time">' +
        escapeHtml(timeAgo(x.at, now, locale)) +
        "</span></li>"
      );
    })
    .join("");
  var place;
  if (where.name && where.waiting)
    place =
      escapeHtml(translate("exp.waiting", { f: where.name })) +
      ' <button type="button" class="linkbtn" data-exp="allow">' +
      escapeHtml(translate("exp.allow")) +
      "</button>";
  else if (where.name)
    place =
      escapeHtml(translate("exp.inFolder", { f: where.name })) +
      ' · <button type="button" class="linkbtn" data-exp="choose">' +
      escapeHtml(translate("exp.change")) +
      '</button> · <button type="button" class="linkbtn" data-exp="stop">' +
      escapeHtml(translate("exp.stop")) +
      "</button>";
  else
    place =
      escapeHtml(translate("exp.inDownloads")) +
      ' · <span class="exp-keys">' +
      escapeHtml(translate("exp.openWith")) +
      " " +
      keys(downloadsShortcut(navigator.userAgent, navigator.platform)) +
      "</span>" +
      (where.supported
        ? '<br><button type="button" class="linkbtn" data-exp="choose">' +
          escapeHtml(translate("exp.choose")) +
          '</button> <span class="exp-hint">' +
          escapeHtml(translate("exp.chooseHint")) +
          "</span>"
        : "");
  panel.innerHTML =
    '<p class="exp-h" id="expH">' +
    escapeHtml(translate("exp.title")) +
    '</p><ul class="exp-list">' +
    rows +
    '</ul><p class="exp-where">' +
    place +
    "</p>";
}

function open() {
  dot.hidden = true;
  panel.hidden = false;
  button.setAttribute("aria-expanded", "true");
  return render();
}

export function closeExportsPanel(focusButton) {
  if (!panel || panel.hidden) return;
  panel.hidden = true;
  button.setAttribute("aria-expanded", "false");
  if (focusButton) button.focus();
}

function refresh(fresh) {
  if (!readRecent().length) return;
  wrap.hidden = false;
  if (fresh && panel.hidden) dot.hidden = false;
  if (!panel.hidden) render();
}

/* mobile : l'export passe par la feuille de partage, pas de bouton. */
export function bindExportsButton(mobile) {
  wrap = byId("expWrap");
  button = byId("btnExports");
  panel = byId("expPanel");
  dot = wrap.querySelector(".exp-dot");
  if (mobile) return;
  refresh(false);
  onExportsChange(refresh);
  button.addEventListener("click", function () {
    if (panel.hidden) open();
    else closeExportsPanel(false);
  });
  panel.addEventListener("click", function (e) {
    var b = e.target.closest("[data-exp]");
    if (!b) return;
    var act = b.dataset.exp;
    var done = act === "choose" ? chooseExportFolder() : act === "allow" ? allowExportFolder() : stopExportFolder();
    done
      .catch(function () {})
      .then(function () {
        if (!panel.hidden) button.focus();
      });
  });
  // clic ailleurs : fermé. Le chemin du clic est celui du moment du clic (le panneau peut s'être redessiné depuis)
  document.addEventListener("click", function (e) {
    if (!e.composedPath().includes(wrap)) closeExportsPanel(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !panel.hidden) closeExportsPanel(true);
  });
}
