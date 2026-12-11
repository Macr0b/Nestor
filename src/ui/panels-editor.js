/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Panneaux (taille, stock, origine), écart, marge, méthode et options. */

import { sawKerf } from "../export/export-files.js";
import { tipPanelRows } from "./row-tips.js";
import { exportOptions } from "../export/export-options.js";
import { translate } from "../i18n/i18n.js";
import { validOrigin } from "../placement/origin.js";
import { schedulePreferencesSave } from "../project/preferences.js";
import { state } from "../project/state.js";
import { session } from "../session.js";
import { scheduleCalculation } from "./parts-list.js";
import { drawResult, renderResult } from "./result-view.js";
import { byId, escapeHtml } from "../util/dom.js";
import { parseNumber } from "../util/numbers.js";
import { lengthFieldValue } from "../util/units.js";
import { lengthInputAttributes, readLengthField, setLengthField, showLength } from "./lengths.js";
import { loadMillingInput } from "../machining/milling-store.js";
import { onProjectMaterialChange, setProjectMaterial } from "../library/library-store.js";
import { fillMaterialSelect, libraryItem, onLibraryChange } from "./materials-tab.js";
import {
  applyMaterialFormat,
  insertBought,
  insertOffcut,
  isOffcutPanel,
  markHandSized,
  materialPanelIndex,
  offMaterialFormat,
  restoreMaterialFormat,
  setMaterialFormat
} from "../project/material-panels.js";
import { movePanelPrice } from "./cost-tab.js";
import { lockCount, panelRowLocked } from "../project/locks.js";
import { remapPanelRows } from "../project/panel-rows.js";

// lignes de panneau dont le champ « nom » est ouvert (l'objet de la ligne suit ses déplacements)
const namesOpen = new WeakSet();

/* Numéro de la ligne (s'il y en a plusieurs) et flèche qui ouvre le champ du nom. */
function rowNumberCell(p, i, numbered) {
  if (!numbered) return '<span class="pcol"></span>';
  var open = namesOpen.has(p);
  return (
    '<span class="pcol"><span class="pnum">' +
    (i + 1) +
    '</span><button type="button" class="pname-toggle" data-act="name" aria-expanded="' +
    open +
    '" aria-controls="pl' +
    i +
    '-name" aria-label="' +
    escapeHtml(translate("panel.nameToggle", { n: i + 1 })) +
    '" title="' +
    escapeHtml(translate("panel.nameToggle", { n: i + 1 })) +
    '">' +
    (open ? "▾" : "▸") +
    "</button></span>"
  );
}

// sous la ligne : le champ du nom (ouvert), sinon le nom donné
function rowNameCell(p, i, numbered) {
  if (numbered && namesOpen.has(p))
    return (
      '<label class="pname"><span>' +
      escapeHtml(translate("panel.name")) +
      '</span><input type="text" id="pl' +
      i +
      '-name" data-k="name" maxlength="60" value="' +
      escapeHtml(p.name || "") +
      '" placeholder="' +
      escapeHtml(translate("panel.namePh")) +
      '"></label>'
    );
  return p.name ? '<span class="pnl-name">' + escapeHtml(p.name) + "</span>" : "";
}

function renderPanels() {
  var ps = state.sheet.panels,
    linked = materialPanelIndex(ps),
    numbered = ps.length > 1;
  byId("panelRows").classList.toggle("numbered", numbered);
  byId("btnAddPanel").textContent = translate(linked >= 0 ? "panel.addOffcut" : "panel.add");
  byId("btnAddBought").hidden = linked < 0;
  byId("panels").innerHTML = ps
    .map(function (p, i) {
      // ligne d'un panneau figé : sa taille ne peut plus changer, elle ne peut ni monter ni partir
      var locked = panelRowLocked(i),
        fixedSize = locked ? " disabled" : "";
      return (
        '<div class="pnl" data-i="' +
        i +
        '">' +
        rowNumberCell(p, i, numbered) +
        "<input " +
        lengthInputAttributes(p.L) +
        ' id="pl' +
        i +
        '-L" data-k="L" min="1"' +
        fixedSize +
        ' aria-label="' +
        escapeHtml(translate("panel.L")) +
        '">' +
        '<span class="x" aria-hidden="true">×</span>' +
        "<input " +
        lengthInputAttributes(p.W) +
        ' id="pl' +
        i +
        '-W" data-k="W" min="1"' +
        fixedSize +
        ' aria-label="' +
        escapeHtml(translate("panel.W")) +
        '">' +
        '<input type="number" id="pl' +
        i +
        '-q" data-k="qty" inputmode="numeric" min="0" step="1" value="' +
        escapeHtml(p.qty) +
        '" placeholder="∞" aria-label="' +
        escapeHtml(translate("panel.qty")) +
        '">' +
        '<div class="origin sm" role="radiogroup" aria-label="' +
        escapeHtml(translate("origin.title")) +
        '">' +
        ORIGIN_CHOICES.map(function (o) {
          var on = o[0] === validOrigin(p.origin);
          return (
            '<button type="button" role="radio" aria-checked="' +
            on +
            '" data-o="' +
            o[0] +
            '" aria-label="' +
            escapeHtml(translate("origin.title")) +
            " " +
            o[1] +
            '" title="' +
            escapeHtml(translate("origin.title")) +
            " " +
            o[1] +
            '"><span></span></button>'
          );
        }).join("") +
        "</div>" +
        '<button class="mini" type="button" data-act="up"' +
        (i === 0 || locked || panelRowLocked(i - 1) ? " disabled" : "") +
        ' aria-label="' +
        escapeHtml(translate("panel.up")) +
        '" title="' +
        escapeHtml(translate("panel.up")) +
        '">↑</button>' +
        '<button class="mini" type="button" data-act="del"' +
        (ps.length < 2 || locked ? " disabled" : "") +
        ' aria-label="' +
        escapeHtml(translate("panel.remove")) +
        '" title="' +
        escapeHtml(translate("panel.remove")) +
        '">×</button>' +
        rowTag(p, i, linked) +
        (locked ? '<span class="pnl-tag pnl-locked">' + escapeHtml(translate("lock.rowHint")) + "</span>" : "") +
        rowNameCell(p, i, numbered) +
        "</div>"
      );
    })
    .join("");
  tipPanelRows(byId("panels"));
}

function materialTag() {
  var item = libraryItem(byId("nestMaterial").value);
  return translate("panel.fromMaterial", { m: item && item.name ? item.name : "" });
}

// lien qui met la ligne au format de la matière choisie (2440 × 1220)
function toMaterialLink(item) {
  return (
    '<button type="button" class="linkbtn" data-act="reformat">' +
    escapeHtml(translate("panel.toMaterial", { f: showLength(item.L) + " × " + showLength(item.W) })) +
    "</button>"
  );
}

// étiquette sous la ligne quand une matière est choisie : sa ligne, une chute ou un panneau acheté ;
// une ligne qui n'a pas le format de la matière (et qui n'est pas figée) propose de le prendre
function rowTag(p, i, linked) {
  var item = linked >= 0 ? libraryItem(byId("nestMaterial").value) : null;
  if (i === linked)
    return (
      '<span class="pnl-tag">' +
      escapeHtml(materialTag()) +
      (p.handSized && !panelRowLocked(i)
        ? " · " + escapeHtml(translate("panel.handSized")) + " · " + toMaterialLink(item)
        : "") +
      "</span>"
    );
  if (linked < 0) return "";
  var link = offMaterialFormat(p, item) && !panelRowLocked(i) ? " · " + toMaterialLink(item) : "";
  if (p.bought) return '<span class="pnl-tag">' + escapeHtml(translate("panel.boughtTag")) + link + "</span>";
  return isOffcutPanel(state.sheet.panels, i)
    ? '<span class="pnl-tag pnl-offcut">' + escapeHtml(translate("panel.offcutTag")) + link + "</span>"
    : "";
}

// taille de la ligne changée : rendue à l'appareil, l'étiquette de sa ligne suit
function refreshRowTag(row, p, i) {
  var tag = row.querySelector(".pnl-tag:not(.pnl-locked)"),
    html = rowTag(p, i, materialPanelIndex(state.sheet.panels));
  if (tag) tag.outerHTML = html;
}

// nouvelle ligne : dessinée, gardée, le curseur dans sa longueur
function panelAdded(at) {
  renderPanels();
  schedulePreferencesSave();
  scheduleCalculation();
  var el = byId("pl" + at + "-L");
  if (el) el.focus();
}

function followMaterial(id) {
  // la ligne qui suit la matière sert à un panneau figé : sa taille ne bouge pas, elle ne suit plus la matière
  var linked = materialPanelIndex(state.sheet.panels);
  if (linked >= 0 && panelRowLocked(linked)) {
    delete state.sheet.panels[linked].fromMaterial;
    delete state.sheet.panels[linked].handSized;
  }
  // une seule ligne, figée : elle garde sa taille (sinon la matière la prendrait)
  if (materialPanelIndex(state.sheet.panels) < 0 && state.sheet.panels.length === 1 && panelRowLocked(0))
    return renderPanels();
  if (!applyMaterialFormat(state.sheet.panels, libraryItem(id))) return renderPanels();
  renderPanels();
  schedulePreferencesSave();
  scheduleCalculation();
}

const ORIGIN_CHOICES = [
  ["tl", "↖"],
  ["tc", "↑"],
  ["tr", "↗"],
  ["ml", "←"],
  ["mc", "·"],
  ["mr", "→"],
  ["bl", "↙"],
  ["bc", "↓"],
  ["br", "↘"]
];

// minimums d'après la fraise de l'onglet Fraisage (doc. Vectric) : entre deux pièces, la fraise passe deux fois
// (2 × Ø) ; au bord, une fois (Ø) ; plus un peu de matière qui tient dans les deux cas
const GAP_EXTRA_MM = 1;

function toolGap() {
  var diameter = loadMillingInput().diameter;
  return diameter > 0
    ? { gap: 2 * diameter + GAP_EXTRA_MM, margin: diameter + GAP_EXTRA_MM, diameter: diameter }
    : null;
}

/* Liens « Espace minimal » et « Marge minimale » d'après la fraise (refaits quand la fraise change). */
export function renderToolGap() {
  var tool = toolGap(),
    button = byId("btnGapFromTool"),
    extra = showLength(GAP_EXTRA_MM, { digits: 2 });
  button.closest("p").hidden = !tool;
  if (!tool) return markToolMinimum();
  byId("toolIntro").textContent = translate("panel.toolIntro", { d: showLength(tool.diameter, { digits: 2 }) });
  button.textContent = translate("panel.gapMin", { g: showLength(tool.gap, { digits: 2 }) });
  byId("gapFromToolHow").textContent = translate("panel.gapMinHow", { m: extra });
  byId("btnMarginFromTool").textContent = translate("panel.marginMin", { g: showLength(tool.margin, { digits: 2 }) });
  byId("marginFromToolHow").textContent = translate("panel.marginMinHow", { m: extra });
  markToolMinimum();
}

/* Espace ou marge sous le minimum de la fraise : bord orange sur le champ (la raison est écrite juste dessous), et
   le lien qui met le minimum ressort, pour qu'on le voie et clique dessus. */
function markToolMinimum() {
  var tool = toolGap();
  [
    ["sG", state.sheet.gap, tool && tool.gap, "btnGapFromTool"],
    ["sM", state.sheet.margin, tool && tool.margin, "btnMarginFromTool"]
  ].forEach(function (f) {
    var under = !!f[2] && parseNumber(f[1], 0) < f[2] - 1e-6,
      message = byId(f[0] + "Under");
    byId(f[0]).classList.toggle("under-min", under);
    byId(f[3]).classList.toggle("suggest", under);
    message.hidden = !under;
    message.textContent = under ? translate("panel.underMin", { v: showLength(f[2], { digits: 2 }) }) : "";
  });
}

/* Épaisseur de lame : champ (vide = espace entre pièces), et alerte si l'espace est plus fin que la lame. */
function renderSawBlade() {
  var rect = state.sheet.mode === "rect",
    field = byId("sawKerf"),
    gap = Math.max(0, parseNumber(state.sheet.gap, 0)),
    kerf = sawKerf();
  byId("sawOrderWrap").hidden = !rect;
  byId("sawBladeWrap").hidden = !rect || !exportOptions.sawOrder;
  if (document.activeElement !== field) setLengthField(field, exportOptions.sawKerf);
  field.placeholder = lengthFieldValue(gap);
  var tooThin = exportOptions.sawKerf > 0 && kerf > gap + 1e-6;
  byId("sawKerfWarn").hidden = !tooThin;
  if (!tooThin) return;
  byId("sawKerfWarnText").textContent = translate("saw.kerfWarn", {
    g: showLength(gap, { digits: 2 }),
    k: showLength(kerf, { digits: 2 })
  });
  byId("btnGapFromKerf").textContent = translate("saw.gapFromKerf", { k: showLength(kerf, { digits: 2 }) });
}

/* Panneaux figés : l'espace et la marge ne peuvent plus changer (les pièces figées les respectent déjà). */
export function renderLockedFields() {
  var locked = lockCount() > 0;
  ["sG", "sM", "btnGapFromTool", "btnMarginFromTool"].forEach(function (id) {
    byId(id).disabled = locked;
  });
  byId("lockHint").hidden = !locked;
  renderPanels();
}

export function renderSheetInputs() {
  fillMaterialSelect(byId("nestMaterial"), "lib.none");
  renderToolGap();
  setLengthField(byId("sG"), state.sheet.gap);
  setLengthField(byId("sM"), state.sheet.margin);
  markToolMinimum();
  renderLockedFields();
  byId("projName").value = state.name || "";
  byId("sMode").value = state.sheet.mode === "rect" ? "rect" : "nest";
  byId("dlBoard").checked = exportOptions.includeBoard;
  byId("dlNumbers").checked = exportOptions.partNumbers;
  byId("dlNames").checked = exportOptions.partNames;
  byId("dlPdfLayers").checked = exportOptions.pdfLayers;
  byId("cutSel").value = exportOptions.offcutMode;
  byId("sawOrder").checked = exportOptions.sawOrder;
  byId("sawFirst").value = exportOptions.sawFirst || "";
  renderSawBlade();
}

export function bindPanelsEditor() {
  byId("panels").addEventListener("input", function (e) {
    var row = e.target.closest(".pnl");
    if (!row) return;
    var p = state.sheet.panels[+row.dataset.i],
      k = e.target.dataset.k;
    if (!p || !k) return;
    if (k === "name") {
      // le nom suit la ligne : titres du plan et choix « Remplir » des pièces, sans recalculer
      p.name = e.target.value.slice(0, 60);
      schedulePreferencesSave();
      if (session.lastResult) drawResult(session.lastResult);
      return;
    }
    if (k === "qty") p[k] = e.target.value === "" ? "" : Math.max(0, Math.floor(parseNumber(e.target.value, 0)));
    else {
      // longueur dans les unités choisies, gardée en mm ; saisie en cours illisible (« 48 1/ ») : on attend
      var length = readLengthField(e.target);
      if (Number.isNaN(length)) return;
      var before = { L: p.L, W: p.W };
      p[k] = length;
      // le prix saisi pour l'ancienne taille suit la ligne
      movePanelPrice(
        before,
        p,
        state.sheet.panels.some(function (o) {
          return o !== p && o.L === before.L && o.W === before.W;
        })
      );
      // taille de la ligne de la matière changée à la main : elle la garde (payée au prorata)
      if (p.fromMaterial && !p.handSized) markHandSized(p);
      // l'étiquette suit : « taille changée à la main », lien « Au format de la matière » qui paraît ou s'en va
      refreshRowTag(row, p, +row.dataset.i);
    }
    schedulePreferencesSave();
    scheduleCalculation();
  });
  byId("panels").addEventListener("click", function (e) {
    var ob = e.target.closest("[data-o]");
    if (ob) {
      var p = state.sheet.panels[+ob.closest(".pnl").dataset.i];
      if (p) {
        p.origin = ob.dataset.o;
        renderPanels();
        schedulePreferencesSave();
        renderResult();
      }
      return;
    }
    var b = e.target.closest("[data-act]");
    if (!b) return;
    var i = +b.closest(".pnl").dataset.i,
      ps = state.sheet.panels;
    if (b.dataset.act === "reformat") {
      // « Au format de la matière » : la ligne de la matière le reprend, une autre ligne le prend
      // (le prix saisi pour l'ancienne taille reste à cette taille : ce n'est pas une correction de saisie)
      var item = libraryItem(byId("nestMaterial").value),
        changed = ps[i].fromMaterial ? restoreMaterialFormat(ps, item) : setMaterialFormat(ps[i], item);
      if (changed) {
        renderPanels();
        schedulePreferencesSave();
        scheduleCalculation();
      }
      return;
    }
    if (b.dataset.act === "name") {
      // flèche du nom : ouvre ou ferme le champ, et y met le curseur
      if (namesOpen.has(ps[i])) namesOpen.delete(ps[i]);
      else namesOpen.add(ps[i]);
      renderPanels();
      var field = byId("pl" + i + "-name");
      (field || document.querySelector('.pnl[data-i="' + i + '"] [data-act="name"]')).focus();
      return;
    }
    if (b.dataset.act === "up" && i > 0) {
      var x = ps[i];
      ps[i] = ps[i - 1];
      ps[i - 1] = x;
      remapPanelRows(function (pi) {
        return pi === i ? i - 1 : pi === i - 1 ? i : pi;
      });
    } else if (b.dataset.act === "del" && ps.length > 1) {
      ps.splice(i, 1);
      remapPanelRows(function (pi) {
        return pi === i ? -1 : pi > i ? pi - 1 : pi;
      });
    }
    renderPanels();
    schedulePreferencesSave();
    scheduleCalculation();
  });
  // « Ajouter une chute » quand une ligne suit la matière : la chute passe devant elle
  byId("btnAddPanel").addEventListener("click", function () {
    var at = insertOffcut(state.sheet.panels);
    remapPanelRows(function (pi) {
      return pi >= at ? pi + 1 : pi;
    });
    panelAdded(at);
  });
  // « Ajouter un panneau acheté » : même matière, payé comme elle, utilisé après sa ligne
  byId("btnAddBought").addEventListener("click", function () {
    panelAdded(insertBought(state.sheet.panels));
  });
  [
    ["sG", "gap"],
    ["sM", "margin"]
  ].forEach(function (a) {
    byId(a[0]).addEventListener("input", function (e) {
      var length = readLengthField(e.target);
      if (Number.isNaN(length)) return;
      state.sheet[a[1]] = length;
      markToolMinimum();
      renderSawBlade();
      schedulePreferencesSave();
      scheduleCalculation();
    });
  });
  byId("sawKerf").addEventListener("input", function (e) {
    var length = readLengthField(e.target);
    if (Number.isNaN(length)) return;
    exportOptions.sawKerf = length > 0 && length <= 50 ? length : "";
    renderSawBlade();
    schedulePreferencesSave();
    if (session.lastResult) drawResult(session.lastResult);
  });
  // espace entre pièces mis à l'épaisseur de la lame : les pièces gardent leurs cotes
  byId("btnGapFromKerf").addEventListener("click", function () {
    state.sheet.gap = sawKerf();
    setLengthField(byId("sG"), state.sheet.gap);
    markToolMinimum();
    renderSawBlade();
    schedulePreferencesSave();
    scheduleCalculation();
  });
  // matière de la bibliothèque, choisie ici ou dans un autre onglet : son format va sur la ligne qui la suit
  byId("nestMaterial").addEventListener("change", function () {
    setProjectMaterial(this.value, "nest");
    followMaterial(this.value);
  });
  // un projet ouvert garde ses panneaux tels qu'enregistrés
  onProjectMaterialChange("nest", function (id, source) {
    fillMaterialSelect(byId("nestMaterial"), "lib.none");
    if (source === "projects") renderPanels();
    else followMaterial(id);
  });
  onLibraryChange(function () {
    fillMaterialSelect(byId("nestMaterial"), "lib.none");
    followMaterial(byId("nestMaterial").value);
  });
  byId("btnMarginFromTool").addEventListener("click", function () {
    var tool = toolGap();
    if (!tool) return;
    state.sheet.margin = Math.round(tool.margin * 1000) / 1000;
    setLengthField(byId("sM"), state.sheet.margin);
    markToolMinimum();
    schedulePreferencesSave();
    scheduleCalculation();
  });
  byId("btnGapFromTool").addEventListener("click", function () {
    var tool = toolGap();
    if (!tool) return;
    state.sheet.gap = Math.round(tool.gap * 1000) / 1000;
    setLengthField(byId("sG"), state.sheet.gap);
    markToolMinimum();
    renderSawBlade();
    schedulePreferencesSave();
    scheduleCalculation();
  });
  byId("projName").addEventListener("input", function (e) {
    state.name = e.target.value;
    schedulePreferencesSave();
  });
  byId("sMode").addEventListener("change", function (e) {
    state.sheet.mode = e.target.value;
    renderSawBlade();
    schedulePreferencesSave();
    renderResult();
  });
  // options d'export et de coupe (sous « Méthode ») : elles ne changent pas le calcul, seulement le dessin
  byId("dlBoard").addEventListener("change", function (e) {
    exportOptions.includeBoard = e.target.checked;
    schedulePreferencesSave();
  });
  byId("dlNumbers").addEventListener("change", function (e) {
    exportOptions.partNumbers = e.target.checked;
    schedulePreferencesSave();
  });
  byId("dlNames").addEventListener("change", function (e) {
    exportOptions.partNames = e.target.checked;
    schedulePreferencesSave();
  });
  byId("dlPdfLayers").addEventListener("change", function (e) {
    exportOptions.pdfLayers = e.target.checked;
    schedulePreferencesSave();
  });
  byId("sawOrder").addEventListener("change", function (e) {
    exportOptions.sawOrder = e.target.checked;
    renderSawBlade();
    schedulePreferencesSave();
    if (session.lastResult) drawResult(session.lastResult);
  });
  byId("sawFirst").addEventListener("change", function (e) {
    exportOptions.sawFirst = e.target.value;
    schedulePreferencesSave();
    if (session.lastResult) drawResult(session.lastResult);
  });
  byId("cutSel").addEventListener("change", function (e) {
    exportOptions.offcutMode = e.target.value;
    schedulePreferencesSave();
    if (session.lastResult) drawResult(session.lastResult);
  });
}
