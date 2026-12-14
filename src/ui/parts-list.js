/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Liste des pièces : tri, rotation, échelle, quantités, copies, sélection. */

import { languageLocale, translate } from "../i18n/i18n.js";
import { refreshPartHover } from "./part-hover.js";
import { tipPartRows } from "./row-tips.js";
import { resizeManualPart } from "../project/manual-parts.js";
import { isNamedLayer, partDisplayName, rotationChoice, rotationFromChoice } from "../project/parts.js";
import {
  isStretched,
  partScale,
  partScaleY,
  resizePartScale,
  setAllScale,
  toggleScaleLock
} from "../project/part-scale.js";
import { turnPart } from "../project/turn-part.js";
import { focusKitName, kitName, renderKitBox } from "./kit-box.js";
import { fillPickerHtml, readFillPicker } from "./fill-picker.js";
import { addKit, kitOf } from "../project/kits.js";
import { schedulePreferencesSave } from "../project/preferences.js";
import { state } from "../project/state.js";
import { session } from "../session.js";
import { renderResult } from "./result-view.js";
import { partThumbnail } from "./sheet-drawing.js";
import { allowChangeOf } from "./lock-guard.js";
import { lockedCounts } from "../project/locks.js";
import { markUnplacedParts } from "./unplaced-marks.js";
import { byId, escapeHtml } from "../util/dom.js";
import { parseNumber, round1, round2 } from "../util/numbers.js";
import { lengthFieldValue } from "../util/units.js";
import { lengthInputAttributes, readLengthField } from "./lengths.js";

function hasLayers() {
  return state.types.some(function (t) {
    return isNamedLayer(t.layer);
  });
}

function hasManualParts() {
  return state.types.some(function (t) {
    return t.manual;
  });
}

// plusieurs origines : plusieurs fichiers, ou un fichier et des pièces saisies à la main
function hasSeveralFiles() {
  return (state.files || []).length + (hasManualParts() ? 1 : 0) > 1;
}

function sourceNameOf(part) {
  return part.manual ? translate("manual.source") : fileNameOf(part.fid);
}

function fileNameOf(fid) {
  var f = (state.files || []).filter(function (x) {
    return x.id === fid;
  })[0];
  return f ? f.name : "";
}

function sortedPartIndexes() {
  var idx = state.types.map(function (_, i) {
      return i;
    }),
    mode =
      (state.sort === "layer" && !hasLayers()) || (state.sort === "src" && !hasSeveralFiles()) ? "file" : state.sort,
    loc = languageLocale().replace(/-u-.*$/, "");
  function nm(i) {
    return partDisplayName(state.types[i], i);
  }
  if (mode === "name")
    idx.sort(function (a, b) {
      return nm(a).localeCompare(nm(b), loc, { numeric: true, sensitivity: "base" }) || a - b;
    });
  else if (mode === "layer")
    idx.sort(function (a, b) {
      var la = isNamedLayer(state.types[a].layer) ? state.types[a].layer : "",
        lb = isNamedLayer(state.types[b].layer) ? state.types[b].layer : "";
      if (!la !== !lb) return la ? -1 : 1;
      return la.localeCompare(lb, loc, { numeric: true, sensitivity: "base" }) || a - b;
    });
  else if (mode === "src") {
    var ord = {};
    (state.files || []).forEach(function (f, k) {
      ord[f.id] = k;
    });
    // pièces saisies à la main après les fichiers
    var rank = function (t) {
      return t.manual ? Infinity : ord[t.fid] || 0;
    };
    idx.sort(function (a, b) {
      return rank(state.types[a]) - rank(state.types[b]) || a - b;
    });
  }
  return { idx: idx, mode: mode };
}

function renderSortMenu() {
  var sel = byId("sortSel");
  if (!sel) return;
  var lay = hasLayers();
  sel.innerHTML = [
    ["file", "sort.file"],
    ["name", "sort.name"]
  ]
    .concat(lay ? [["layer", "sort.layer"]] : [])
    .concat(hasSeveralFiles() ? [["src", "sort.byFile"]] : [])
    .map(function (o) {
      return '<option value="' + o[0] + '">' + escapeHtml(translate(o[1])) + "</option>";
    })
    .join("");
  sel.value =
    (state.sort === "layer" && !lay) || (state.sort === "src" && !hasSeveralFiles()) ? "file" : state.sort || "file";
}

/* Nom d'une ligne de panneau dans les choix « Remplir » : son numéro (s'il y a plusieurs lignes), puis son nom ou
   sa taille. */

/* Choix « Remplir » d'une pièce : nombre fixe, ou pour chaque ligne de panneau, remplir son dernier panneau du plan,
   tous ses panneaux, ou un nouveau. */

export function renderPartsList() {
  var sortedIndexes = sortedPartIndexes(),
    lastL = null;
  renderSortMenu();
  byId("types").innerHTML = state.types.length
    ? sortedIndexes.idx
        .map(function (i) {
          var t = state.types[i],
            head = "";
          if (sortedIndexes.mode === "layer") {
            var L = isNamedLayer(t.layer) ? t.layer : "";
            if (L !== lastL) {
              lastL = L;
              head = '<div class="lhead">' + escapeHtml(L || translate("layer.none")) + "</div>";
            }
          }
          if (sortedIndexes.mode === "src") {
            var F = sourceNameOf(t);
            if (F !== lastL) {
              lastL = F;
              head = '<div class="lhead">' + escapeHtml(F) + "</div>";
            }
          }
          return (
            head +
            '<div class="trow' +
            (t.on === false ? " off" : "") +
            '" data-i="' +
            i +
            '"><label class="pick"><input type="checkbox" id="t' +
            i +
            '-on" data-k="on"' +
            (t.on !== false ? " checked" : "") +
            ' aria-label="' +
            escapeHtml(translate("piece.include", { n: i + 1 })) +
            '"></label><div class="thumb"><span class="n">' +
            (i + 1) +
            "</span>" +
            partThumbnail(t) +
            "</div>" +
            '<div class="tline"><input class="nm" type="text" id="t' +
            i +
            '-n" data-k="name" value="' +
            escapeHtml(t.name) +
            '" placeholder="' +
            escapeHtml(partDisplayName({ nameKey: t.nameKey }, i)) +
            '" aria-label="' +
            escapeHtml(translate("piece.nameLbl", { n: i + 1 })) +
            '">' +
            quantityInput(t, i) +
            '<button class="mini tb" type="button" data-act="dup" title="' +
            escapeHtml(translate("piece.dup")) +
            '" aria-label="' +
            escapeHtml(translate("piece.dup")) +
            '">⧉</button>' +
            (t.copy || t.manual
              ? '<button class="mini tb" type="button" data-act="del" title="' +
                escapeHtml(translate("piece.del")) +
                '" aria-label="' +
                escapeHtml(translate("piece.del")) +
                '">×</button>'
              : "") +
            "</div>" +
            '<div class="tline opts">' +
            quantityMode(t, i) +
            '<label class="rot" title="' +
            escapeHtml(translate("pieces.keepHint")) +
            '"><select id="t' +
            i +
            '-r" data-k="rot" aria-label="' +
            escapeHtml(translate("piece.rotLbl", { n: i + 1 })) +
            '">' +
            ROTATION_CHOICES.map(function (o) {
              var cur = rotationChoice(t);
              return (
                '<option value="' +
                o[0] +
                '"' +
                (o[0] === cur ? " selected" : "") +
                ">" +
                escapeHtml(translate(o[1])) +
                "</option>"
              );
            }).join("") +
            "</select></label>" +
            turnButtons(t, i) +
            "</div>" +
            sizeLine(t) +
            ((sortedIndexes.mode !== "layer" && isNamedLayer(t.layer)) ||
            (sortedIndexes.mode !== "src" && hasSeveralFiles())
              ? '<div class="tline lay">' +
                (sortedIndexes.mode !== "layer" && isNamedLayer(t.layer)
                  ? '<span class="laytag">' + escapeHtml(translate("piece.layer", { l: t.layer })) + "</span>"
                  : "") +
                (sortedIndexes.mode !== "src" && hasSeveralFiles()
                  ? '<span class="laytag">' + escapeHtml(translate("piece.file", { f: sourceNameOf(t) })) + "</span>"
                  : "") +
                "</div>"
              : "") +
            "</div>"
          );
        })
        .join("")
    : '<p class="hint">' + escapeHtml(translate("pieces.empty")) + "</p>";
  updateSelectionCount();
  markUnplacedParts();
  refreshPartHover();
  tipPartRows(byId("types"));
}

/* Mode de quantité d'une pièce : [Nombre fixe | Remplir au maximum] ou les menus du remplissage (caché pour une
   pièce d'un kit), puis le kit de la pièce. Le nombre lui-même est sur la ligne du nom (quantityInput). */
function quantityMode(t, i) {
  var kit = kitOf(t),
    fill = !kit && t.fill ? t.fill : null;
  return (
    '<span class="fp" data-fp-box' +
    (kit ? " hidden" : "") +
    ">" +
    fillPickerHtml("t" + i + "-f", fill, translate("piece.fillNone"), translate("piece.fillLbl", { n: i + 1 })) +
    "</span>" +
    kitSelect(t, i)
  );
}

/* Nombre d'exemplaires (« Qté / kit » pour une pièce d'un kit), caché quand la pièce remplit un panneau */
function quantityInput(t, i) {
  var kit = kitOf(t),
    fill = !kit && t.fill ? t.fill : null;
  return (
    '<label class="qty"' +
    (fill ? " hidden" : "") +
    '><span class="qlbl">' +
    escapeHtml(translate(kit ? "piece.qtyKit" : "piece.qty")) +
    "</span>" +
    '<input type="number" id="t' +
    i +
    '-q" data-k="qty" inputmode="numeric" min="0" step="1" value="' +
    escapeHtml(t.qty) +
    '"></label>'
  );
}

/* Kit de la pièce : « Aucun kit », les kits du projet, « + Nouveau kit ». */
function kitSelect(t, i) {
  var cur = t.kit || "";
  return (
    '<label class="kitsel"><select id="t' +
    i +
    '-k" data-k="kit" aria-label="' +
    escapeHtml(translate("piece.kitLbl", { n: i + 1 })) +
    '">' +
    '<option value="">' +
    escapeHtml(translate("kit.none")) +
    "</option>" +
    state.kits
      .map(function (kit, n) {
        return (
          '<option value="' +
          kit.id +
          '"' +
          (kit.id === cur ? " selected" : "") +
          ">" +
          escapeHtml(kitName(kit, n)) +
          "</option>"
        );
      })
      .join("") +
    '<option value="+">' +
    escapeHtml(translate("kit.new")) +
    "</option></select></label>"
  );
}

/* ↺ ↻ en sens fixe : pivoter la pièce d'un quart de tour ; l'angle choisi s'affiche à côté */
// taille et échelle d'une pièce ; cadenas entre largeur et longueur (sauf pièce saisie à la main, déjà libre) :
// fermé, les deux côtés changent ensemble ; ouvert, chacun de son côté, avec une échelle pour chacun
function sizeLine(t) {
  var stretched = isStretched(t),
    two = !t.manual && (t.free || stretched),
    scaleLabel = translate(two ? "piece.scaleW" : "piece.scale");
  function percentInput(key, value, label) {
    return (
      '<input type="number" class="pc" data-k="' +
      key +
      '" inputmode="decimal" min="1" step="any" value="' +
      round2(value) +
      '" aria-label="' +
      escapeHtml(label) +
      '">'
    );
  }
  return (
    '<div class="tline size"><span class="grp"><span class="slbl">' +
    escapeHtml(translate("piece.size")) +
    "</span>" +
    "<input " +
    lengthInputAttributes(round1((t.w * partScale(t)) / 100)) +
    ' class="sz" data-k="sw" min="0" aria-label="' +
    escapeHtml(translate("panel.W")) +
    '">' +
    (t.manual ? '<span class="x">×</span>' : ratioButton(t)) +
    "<input " +
    lengthInputAttributes(round1((t.h * partScaleY(t)) / 100)) +
    ' class="sz" data-k="sh" min="0" aria-label="' +
    escapeHtml(translate("panel.L")) +
    '"><span class="u">' +
    escapeHtml(translate("mill.unitLength")) +
    "</span></span>" +
    '<span class="grp"><span class="slbl">' +
    escapeHtml(translate("piece.scale")) +
    "</span>" +
    percentInput("sp", partScale(t), scaleLabel) +
    (t.manual
      ? ""
      : '<span class="sy"' +
        (two ? "" : " hidden") +
        '><span class="x">×</span>' +
        percentInput("sy", partScaleY(t), translate("piece.scaleL")) +
        "</span>") +
    "</span>" +
    (t.manual
      ? ""
      : '<span class="stretch-note"' +
        (stretched ? "" : " hidden") +
        ">" +
        escapeHtml(translate("piece.stretched")) +
        "</span>") +
    "</div>"
  );
}

// second % et ligne « les ronds deviennent ovales » : montrés selon le cadenas et la forme de la pièce
function refreshStretch(part, row) {
  if (part.manual) return;
  var stretched = isStretched(part),
    two = !!part.free || stretched;
  row.querySelector(".tline.size .sy").hidden = !two;
  row.querySelector(".tline.size .stretch-note").hidden = !stretched;
  row.querySelector('[data-k="sp"]').setAttribute("aria-label", translate(two ? "piece.scaleW" : "piece.scale"));
}

// cadenas des proportions : dessin fermé ou ouvert, l'état dans le libellé
function ratioButton(t) {
  var label = escapeHtml(translate(t.free ? "piece.ratioFree" : "piece.ratioLocked"));
  return (
    '<button class="mini ratio" type="button" data-act="ratio" aria-pressed="' +
    String(!!t.free) +
    '" title="' +
    label +
    '" aria-label="' +
    label +
    '"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="' +
    (t.free ? "M8 11V7a4 4 0 0 1 7.5-2" : "M8 11V7a4 4 0 0 1 8 0v4") +
    '"/></svg></button>'
  );
}

function turnButtons(t, i) {
  var name = partDisplayName(t, i);
  function btn(act, key, d) {
    var label = escapeHtml(translate(key, { n: name }));
    return (
      '<button class="mini tb" type="button" data-act="' +
      act +
      '" title="' +
      label +
      '" aria-label="' +
      label +
      '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      d +
      '"/></svg></button>'
    );
  }
  return (
    '<span class="turn"' +
    (rotationChoice(t) === "fix" ? "" : " hidden") +
    ">" +
    btn("turnL", "piece.turnLeft", "M9 4L5 8l4 4M5 8h9a5 5 0 0 1 0 10h-3") +
    btn("turnR", "piece.turnRight", "M15 4l4 4-4 4M19 8h-9a5 5 0 0 0 0 10h3") +
    (t.turn ? '<span class="turn-a">' + t.turn * 90 + "°</span>" : "") +
    "</span>"
  );
}

const ROTATION_CHOICES = [
  ["fix", "piece.rotFix"],
  ["quarter", "piece.rotQuarter"],
  ["free", "piece.rotFree"],
  ["free1", "piece.rotFree1"]
];

function renderRotationMenu() {
  var sel = byId("rotAll");
  if (!sel) return;
  var keys = {};
  state.types.forEach(function (t) {
    keys[rotationChoice(t)] = 1;
  });
  var ks = Object.keys(keys),
    mixed = ks.length > 1;
  var cur = mixed ? "mixed" : ks[0] || state.rotAll;
  sel.innerHTML =
    ROTATION_CHOICES.map(function (o) {
      return '<option value="' + o[0] + '">' + escapeHtml(translate(o[1])) + "</option>";
    }).join("") +
    (mixed ? '<option value="mixed" disabled>' + escapeHtml(translate("pieces.rotMixed")) + "</option>" : "");
  sel.value = cur;
  byId("rotAllWrap").hidden = !state.types.length;
  byId("sortWrap").hidden = !state.types.length;
}

function updateSelectionCount() {
  var n = state.types.length,
    on = state.types.filter(function (t) {
      return t.on !== false;
    }).length;
  byId("pcount").textContent = n ? "(" + on + "/" + n + ")" : "";
  var b = byId("btnAll");
  b.hidden = !n;
  b.textContent = on === n ? translate("pieces.none") : translate("pieces.all");
  renderRotationMenu();
  renderScaleMenu();
}

let calculationTimer = null;

export function scheduleCalculation() {
  clearTimeout(calculationTimer);
  calculationTimer = setTimeout(renderResult, 250);
}

// taille ou échelle saisie : l'autre côté suit si le cadenas est fermé ; les champs non touchés sont remis à jour
function setPartScale(part, row, field, value, source) {
  if (!resizePartScale(part, field, value)) return;
  var q = function (k) {
    return row.querySelector('[data-k="' + k + '"]');
  };
  var values = {
    sw: lengthFieldValue(round1((part.w * partScale(part)) / 100)),
    sh: lengthFieldValue(round1((part.h * partScaleY(part)) / 100)),
    sp: round2(partScale(part)),
    sy: round2(partScaleY(part))
  };
  Object.keys(values).forEach(function (k) {
    if (k !== source && q(k)) q(k).value = values[k];
  });
  refreshStretch(part, row);
  renderScaleMenu();
  scheduleCalculation();
}

// échelle de toutes les pièces
function renderScaleMenu() {
  var inp = byId("scaleAll");
  if (!inp) return;
  var vals = {};
  state.types.forEach(function (t) {
    vals[round2(partScale(t))] = 1;
  });
  var ks = Object.keys(vals);
  if (document.activeElement !== inp) {
    if (ks.length === 1) {
      inp.value = ks[0];
      inp.placeholder = "";
    } else {
      inp.value = "";
      inp.placeholder = translate("pieces.rotMixed");
    }
  }
  byId("scaleAllWrap").hidden = !state.types.length;
}

export function bindPartsList() {
  byId("types").addEventListener("input", function (e) {
    var row = e.target.closest(".trow");
    if (!row) return;
    var t = state.types[+row.dataset.i],
      k = e.target.dataset.k;
    // cases et listes : traitées à l'événement « change »
    if (!t || !k || k === "on" || k === "rot" || k === "kit" || e.target.dataset.fp) return;
    // pièce sur un panneau figé : changer sa taille, ou descendre sous le nombre figé, demande de déverrouiller
    var i = +row.dataset.i,
      shrinks = k === "qty" && e.target.value !== "" && parseNumber(e.target.value, 0) < lockedCounts()[i];
    if ((k === "sw" || k === "sh" || k === "sp" || k === "sy" || shrinks) && !allowChangeOf([i])) {
      renderPartsList();
      return;
    }
    if (k === "sw" || k === "sh" || k === "sp" || k === "sy") {
      // taille dans les unités choisies (gardée en mm) ou échelle en %
      var v = k === "sp" || k === "sy" ? parseNumber(e.target.value, NaN) : readLengthField(e.target);
      // pièce saisie à la main : longueur et largeur changent chacune de leur côté
      if (t.manual && k !== "sp") {
        var k100 = partScale(t) / 100;
        if (resizeManualPart(t, k === "sw" ? v / k100 : t.w, k === "sh" ? v / k100 : t.h)) {
          row.querySelector(".thumb").innerHTML =
            '<span class="n">' + (+row.dataset.i + 1) + "</span>" + partThumbnail(t);
          schedulePreferencesSave();
          scheduleCalculation();
        }
        return;
      }
      setPartScale(t, row, { sw: "w", sh: "h", sp: "x", sy: "y" }[k], v, k);
      return;
    }
    if (k === "name") t.name = e.target.value;
    else t.qty = e.target.value === "" ? 0 : Math.max(0, Math.floor(parseNumber(e.target.value, 0)));
    schedulePreferencesSave();
    if (k !== "name") scheduleCalculation();
  });
  byId("types").addEventListener("change", function (e) {
    var k = e.target.dataset.k,
      row = e.target.closest(".trow");
    if (!row) return;
    var t = state.types[+row.dataset.i];
    if (e.target.dataset.fp) {
      // choix « Remplir » : la quantité ne compte plus, le nombre posé s'affiche après le calcul
      var box = e.target.closest("[data-fp-box]");
      var fill = readFillPicker(box);
      if (fill) t.fill = fill;
      else delete t.fill;
      box.querySelector(".fp-fill").hidden = !fill;
      row.querySelector("label.qty").hidden = !!fill;
      if (e.target.dataset.fp === "mode" && fill) box.querySelector('[data-fp="how"]').focus();
      schedulePreferencesSave();
      scheduleCalculation();
    } else if (k === "kit") {
      // kit de la pièce ; « + » crée un nouveau kit et l'y met
      if (e.target.value === "+") {
        t.kit = addKit("").id;
        renderPartsList();
        renderKitBox();
        focusKitName(t.kit);
      } else {
        if (e.target.value) t.kit = e.target.value;
        else delete t.kit;
        var inKit = !!kitOf(t);
        row.querySelector("[data-fp-box]").hidden = inKit;
        row.querySelector(".qlbl").textContent = translate(inKit ? "piece.qtyKit" : "piece.qty");
        row.querySelector("label.qty").hidden = !inKit && !!t.fill;
        renderKitBox();
      }
      schedulePreferencesSave();
      scheduleCalculation();
    } else if (k === "rot") {
      t.rot = rotationFromChoice(e.target.value);
      row.querySelector(".turn").hidden = rotationChoice(t) !== "fix";
      renderRotationMenu();
      schedulePreferencesSave();
      scheduleCalculation();
    } else if (k === "on") {
      if (!e.target.checked && !allowChangeOf([+row.dataset.i])) {
        e.target.checked = true;
        return;
      }
      t.on = e.target.checked;
      row.classList.toggle("off", !t.on);
      updateSelectionCount();
      schedulePreferencesSave();
      scheduleCalculation();
    }
  });
  byId("types").addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]");
    if (!b) return;
    var row = b.closest(".trow"),
      i = +row.dataset.i,
      t = state.types[i];
    if (!t) return;
    if (b.dataset.act === "dup") {
      var c = Object.assign({}, t, {
        copy: true,
        qty: 1,
        name: translate("piece.copyName", { n: partDisplayName(t, i) }),
        _eff: null,
        _effK: null
      });
      // la copie est une autre pièce : pas le même identifiant (cadenas)
      delete c.uid;
      state.types.splice(i + 1, 0, c);
    } else if (b.dataset.act === "ratio") {
      // cadenas : rien ne change de taille, seule la façon dont les côtés se suivent
      toggleScaleLock(t);
      schedulePreferencesSave();
      b.outerHTML = ratioButton(t);
      refreshStretch(t, row);
      row.querySelector('[data-act="ratio"]').focus();
      return;
    } else if (b.dataset.act === "turnL" || b.dataset.act === "turnR") {
      if (!allowChangeOf([i])) return;
      turnPart(t, b.dataset.act === "turnR" ? 1 : -1);
    } else if (b.dataset.act === "del" && (t.copy || t.manual)) {
      if (!allowChangeOf([i])) return;
      state.types.splice(i, 1);
    } else return;
    session.lastResult = null;
    renderPartsList();
    // après un quart de tour, le focus reste sur le même bouton (on peut cliquer plusieurs fois)
    var again =
      b.dataset.act.startsWith("turn") &&
      byId("types").querySelector('.trow[data-i="' + i + '"] [data-act="' + b.dataset.act + '"]');
    if (again) again.focus();
    schedulePreferencesSave();
    scheduleCalculation();
  });
  byId("scaleAll").addEventListener("input", function (e) {
    var v = parseNumber(e.target.value, NaN);
    if (!(v > 0)) return;
    if (
      !allowChangeOf(
        state.types.map(function (t, i) {
          return i;
        })
      )
    ) {
      renderPartsList();
      return;
    }
    // chaque pièce garde ses proportions (largeur à la valeur, longueur dans le même rapport)
    state.types.forEach(function (t) {
      setAllScale(t, v);
    });
    document.querySelectorAll("#types .trow").forEach(function (row) {
      var t = state.types[+row.dataset.i];
      if (t) {
        row.querySelector('[data-k="sw"]').value = lengthFieldValue(round1((t.w * partScale(t)) / 100));
        row.querySelector('[data-k="sh"]').value = lengthFieldValue(round1((t.h * partScaleY(t)) / 100));
        row.querySelector('[data-k="sp"]').value = round2(partScale(t));
        var sy = row.querySelector('[data-k="sy"]');
        if (sy) sy.value = round2(partScaleY(t));
      }
    });
    scheduleCalculation();
  });
  byId("scaleAll").addEventListener("blur", renderScaleMenu);
  byId("sortSel").addEventListener("change", function (e) {
    state.sort = e.target.value;
    renderPartsList();
    schedulePreferencesSave();
  });
  byId("rotAll").addEventListener("change", function (e) {
    var v = e.target.value;
    if (v === "mixed") return;
    state.rotAll = v;
    state.types.forEach(function (t) {
      t.rot = rotationFromChoice(v);
    });
    renderPartsList();
    schedulePreferencesSave();
    scheduleCalculation();
  });
  byId("btnAll").addEventListener("click", function () {
    var all = state.types.every(function (t) {
      return t.on !== false;
    });
    state.types.forEach(function (t) {
      t.on = !all;
    });
    renderPartsList();
    schedulePreferencesSave();
    scheduleCalculation();
  });
}
