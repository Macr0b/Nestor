/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Calculs gardés : un champ de cote où l'on a tapé « 200 + 2 » affiche 202, et retrouve « 200 + 2 » quand on y
   revient, pour le corriger. Le calcul est rangé par champ (son identifiant, ou la ligne et la donnée de la ligne) ;
   il ne revient que si le champ montre toujours le même résultat (sinon la valeur a changé ailleurs : il est oublié).
   Un champ qui garde un calcul est souligné en pointillé, et sa bulle d'aide montre le calcul. */

const formulas = new Map();

function keyOf(field) {
  if (field.id) return field.id;
  const row = field.closest && field.closest("[data-i]"),
    data = field.dataset && (field.dataset.k || field.dataset.fp);
  return row && data ? row.dataset.i + ":" + data : null;
}

/* Calcul du champ, s'il est encore valable (le champ affiche le résultat gardé). */
export function formulaOf(field) {
  const key = keyOf(field),
    entry = key && formulas.get(key);
  return entry && entry.shown === field.value ? entry.formula : null;
}

/* Le champ montrait-il ce calcul et ce résultat avant qu'on y entre ? (rien n'a changé : pas de nouveau calcul) */
export function sameFormula(field, formula, shown) {
  const key = keyOf(field),
    entry = key && formulas.get(key);
  return !!entry && entry.formula === formula && entry.shown === shown;
}

export function rememberFormula(field, formula, shown) {
  const key = keyOf(field);
  if (!key) return;
  formulas.set(key, { formula: formula.trim(), shown: shown });
  markField(field);
}

export function forgetFormula(field) {
  const key = keyOf(field);
  if (key) formulas.delete(key);
  markField(field);
}

/* Pointillé et bulle « = 200 + 2 » (à la suite de l'aide du champ, s'il en a une). */
export function markField(field) {
  const formula = formulaOf(field),
    help = field.dataset.help || "";
  field.classList.toggle("has-formula", !!formula);
  const title = formula ? "= " + formula + (help ? "\n" + help : "") : help;
  if (title) field.title = title;
  else field.removeAttribute("title");
}

function markAll(root) {
  if (root.querySelectorAll) root.querySelectorAll("input[data-len]").forEach(markField);
}

export function bindFieldFormulas() {
  // en entrant dans le champ : le calcul revient à la place du résultat, tout sélectionné
  document.addEventListener("focusin", function (e) {
    const field = e.target;
    if (!field || field.tagName !== "INPUT" || !("len" in field.dataset)) return;
    const formula = formulaOf(field);
    if (!formula) return;
    field.value = formula;
    field.select();
  });
  // champs redessinés (liste des pièces, panneaux) : pointillé remis
  let pending = false;
  new MutationObserver(function () {
    if (pending) return;
    pending = true;
    queueMicrotask(function () {
      pending = false;
      markAll(document);
    });
  }).observe(document.body, { childList: true, subtree: true });
  markAll(document);
}
