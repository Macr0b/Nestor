/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Petit calcul tapé dans un champ de cote : « 600-2*5 », « 1220/3 », « (2440 - 10) / 2 », « 2,5 × 4 ».
   Nombres (point ou virgule), + − × ÷ (aussi * / x), parenthèses, moins devant un nombre. Lu sans eval :
   rien d'autre n'est accepté, et le résultat est NaN si l'écriture est incomplète ou fausse. */

const TOKEN = /\s*(\d+(?:[.,]\d*)?|[.,]\d+|[-+*/×÷x()−])/y;

function tokenize(text) {
  const tokens = [];
  TOKEN.lastIndex = 0;
  const source = String(text).trim();
  while (TOKEN.lastIndex < source.length) {
    const match = TOKEN.exec(source);
    if (!match) return null;
    let t = match[1];
    if (t === "×" || t === "x") t = "*";
    else if (t === "÷") t = "/";
    else if (t === "−") t = "-";
    tokens.push(t);
  }
  return tokens;
}

export function evaluateExpression(text) {
  const tokens = tokenize(text);
  if (!tokens || !tokens.length) return NaN;
  let at = 0;
  // somme : produit (± produit)*
  function sum() {
    let value = product();
    while (tokens[at] === "+" || tokens[at] === "-") {
      const op = tokens[at++];
      const right = product();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  }
  // produit : facteur (×÷ facteur)*
  function product() {
    let value = factor();
    while (tokens[at] === "*" || tokens[at] === "/") {
      const op = tokens[at++];
      const right = factor();
      value = op === "*" ? value * right : value / right;
    }
    return value;
  }
  // facteur : nombre, (somme), ou ± facteur
  function factor() {
    const t = tokens[at++];
    if (t === "-") return -factor();
    if (t === "+") return factor();
    if (t === "(") {
      const value = sum();
      if (tokens[at++] !== ")") return NaN;
      return value;
    }
    if (t !== undefined && /^[\d.,]/.test(t)) return parseFloat(t.replace(",", "."));
    return NaN;
  }
  const value = sum();
  return at === tokens.length && isFinite(value) ? value : NaN;
}

/* Vrai si le texte contient un calcul (une opération entre deux nombres), pas seulement un nombre signé. */
export function looksLikeExpression(text) {
  const tokens = tokenize(text);
  if (!tokens) return false;
  return tokens.slice(1).some(function (t) {
    return /^[-+*/()]$/.test(t);
  });
}
