// Calcul tapé dans un champ de cote (« 600-2*5 »). Lancement : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateExpression, looksLikeExpression } from "../../src/util/expression.js";

test("opérations : priorités, parenthèses, signes", () => {
  const cases = {
    "600-2*5": 590,
    "1220/3": 1220 / 3,
    "(2440 - 10) / 2": 1215,
    "3*(2+1)": 9,
    "2+3*4-6/2": 11,
    "((1+1)*(2+2))": 8,
    "-5+3": -2,
    "+5": 5,
    "1--1": 2,
    "2*-3": -6,
    "-(2+3)": -5,
    "10-2-3": 5,
    "100/10/2": 5
  };
  for (const [text, value] of Object.entries(cases)) assert.equal(evaluateExpression(text), value, text);
});

test("écritures d'atelier : virgule, ×, ÷, x, −, espaces", () => {
  assert.equal(evaluateExpression("2,5 × 4"), 10);
  assert.equal(evaluateExpression("1,5+1,5"), 3);
  assert.equal(evaluateExpression("10÷4"), 2.5);
  assert.equal(evaluateExpression("2x5"), 10);
  assert.equal(evaluateExpression("600 − 12"), 588);
  assert.equal(evaluateExpression(".5+.5"), 1);
  assert.equal(evaluateExpression("  7  "), 7);
});

test("calcul incomplet ou faux : NaN, jamais d'exécution de code", () => {
  for (const text of [
    "",
    " ",
    "600-",
    "*5",
    "2**3",
    "(1+2",
    "1+2)",
    "()",
    "5/0",
    "abc",
    "12 mm",
    "1e3",
    "alert(1)",
    "2+",
    "1,2,3"
  ])
    assert.ok(Number.isNaN(evaluateExpression(text)), text);
});

test("calcul ou simple nombre : seul un calcul est transformé", () => {
  for (const text of ["600-2*5", "1220/3", "(2)", "-5+3", "2 x 5"]) assert.equal(looksLikeExpression(text), true, text);
  for (const text of ["600", "-5", "2,5", "", "abc", "12 mm"]) assert.equal(looksLikeExpression(text), false, text);
});
