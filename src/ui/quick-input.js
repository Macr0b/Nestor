/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Saisie rapide des nombres :
   - dans un champ de cote (attribut data-len), un calcul tapé (« 600-2*5 », « 1220/3 ») est remplacé par son résultat
     en quittant le champ ou avec Entrée ;
     (le calcul est gardé : il revient quand on retourne dans le champ, voir field-formulas.js) ;
   - flèches ↑ ↓ : +1 / −1, et ×10 avec Maj (dans les champs de cote, et dans les champs nombre où Maj multiplie le pas).
   Le champ reçoit ensuite un évènement « input » puis « change », comme une saisie à la main. */

import { evaluateExpression, looksLikeExpression } from "../util/expression.js";
import { lengthFieldValue, lengthUnits, MM_PER_INCH, parseLength } from "../util/units.js";
import { parseNumber } from "../util/numbers.js";
import { forgetFormula, formulaOf, rememberFormula, sameFormula } from "./field-formulas.js";

function isLengthField(el) {
  return !!(el && el.tagName === "INPUT" && el.dataset && "len" in el.dataset);
}

function notify(field) {
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.dispatchEvent(new Event("change", { bubbles: true }));
}

/* Calcul du champ remplacé par son résultat (rien si le calcul est faux). En pouces, une cote déjà lisible
   (« 3/4 », « 1-1/2 ») reste telle quelle : la barre et le tiret y sont des fractions, pas des opérations. */
export function resolveExpression(field) {
  const text = field.value;
  if (!looksLikeExpression(text) || (lengthUnits().system !== "mm" && !Number.isNaN(parseLength(text)))) {
    // simple nombre tapé : l'ancien calcul ne vaut plus (sauf si le champ montre encore son résultat)
    if (!formulaOf(field)) forgetFormula(field);
    return false;
  }
  const value = evaluateExpression(text);
  if (!Number.isFinite(value)) return false;
  const shown = lengthFieldValue(parseLength(String(Math.round(value * 10000) / 10000)));
  // calcul revu sans le changer : on remet le résultat, sans refaire le plan
  const unchanged = sameFormula(field, text, shown);
  field.value = shown;
  rememberFormula(field, text, shown);
  if (!unchanged) notify(field);
  return true;
}

function clampToMin(field, value) {
  const min = field.min === "" ? NaN : parseFloat(field.min);
  return Number.isFinite(min) ? Math.max(min, value) : value;
}

/* ↑ ↓ dans un champ de cote : la cote lue (ou le calcul), ± 1 ou ± 10 dans l'unité affichée (mm ou pouce). */
function stepLengthField(field, direction, big) {
  let mm = parseLength(field.value);
  if (Number.isNaN(mm)) mm = parseLength(String(evaluateExpression(field.value)));
  const perUnit = lengthUnits().system === "mm" ? 1 : MM_PER_INCH;
  const shown = Number.isFinite(mm) ? mm / perUnit : 0;
  const next = clampToMin(field, Math.round((shown + direction * (big ? 10 : 1)) * 10000) / 10000);
  field.value = lengthFieldValue(next * perUnit);
}

/* Maj + ↑ ↓ dans un champ nombre : dix pas d'un coup (un pas = l'attribut step, 1 s'il vaut « any »). */
function stepNumberField(field, direction) {
  const step = field.step && field.step !== "any" ? parseFloat(field.step) : 1;
  const current = parseNumber(field.value, 0);
  let next = clampToMin(field, current + direction * 10 * (step > 0 ? step : 1));
  const max = field.max === "" ? NaN : parseFloat(field.max);
  if (Number.isFinite(max)) next = Math.min(max, next);
  field.value = String(Math.round(next * 10000) / 10000);
}

export function bindQuickInput() {
  // capture : le calcul est fait avant qu'Entrée envoie un formulaire ou serve de raccourci
  document.addEventListener(
    "keydown",
    function (e) {
      const field = e.target;
      if (!field || field.tagName !== "INPUT" || field.disabled || field.readOnly) return;
      if (e.key === "Enter" && isLengthField(field)) {
        resolveExpression(field);
        return;
      }
      if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.altKey || e.ctrlKey || e.metaKey) return;
      const direction = e.key === "ArrowUp" ? 1 : -1;
      if (isLengthField(field)) {
        e.preventDefault();
        stepLengthField(field, direction, e.shiftKey);
        forgetFormula(field);
        notify(field);
      } else if (field.type === "number" && e.shiftKey) {
        e.preventDefault();
        stepNumberField(field, direction);
        notify(field);
      }
    },
    true
  );
  document.addEventListener(
    "blur",
    function (e) {
      if (isLengthField(e.target)) resolveExpression(e.target);
    },
    true
  );
}
