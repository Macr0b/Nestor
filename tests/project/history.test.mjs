// Annuler / Rétablir : photos du projet. Lancement : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyPhoto, createHistory, photoKey, takePhoto } from "../../src/project/history.js";

function project() {
  const paths = [
    [
      [0, 0],
      [10, 0],
      [10, 10]
    ]
  ];
  return {
    name: "Boîte",
    example: false,
    source: "boite.dxf",
    info: { size: [10, 10] },
    files: [{ id: 1, name: "boite.dxf", data: new ArrayBuffer(4) }],
    sheet: { panels: [{ L: 600, W: 400, qty: "" }], gap: 2, margin: 5, mode: "nest" },
    types: [{ name: "", qty: 2, w: 10, h: 10, paths, _xf: { cache: true }, fill: { row: 0, how: "all" } }],
    locks: [],
    rotAll: "quarter",
    kits: [],
    sort: "file"
  };
}
const options = () => ({ includeBoard: false, partNumbers: true });

test("photo : copie indépendante, tracés partagés, caches laissés de côté", () => {
  const state = project();
  const photo = takePhoto(state, options());
  state.types[0].qty = 9;
  state.types[0].fill.how = "one";
  state.sheet.panels[0].L = 1;
  assert.equal(photo.types[0].qty, 2);
  assert.equal(photo.types[0].fill.how, "all");
  assert.equal(photo.sheet.panels[0].L, 600);
  assert.equal(photo.types[0].paths, state.types[0].paths, "tracés partagés, pas copiés");
  assert.equal("_xf" in photo.types[0], false);
  assert.equal(photo.files[0], state.files[0]);
});

test("empreinte : même projet = même empreinte ; nouveaux tracés ou autre fichier = autre empreinte", () => {
  const state = project();
  const a = takePhoto(state, options());
  assert.equal(photoKey(a), photoKey(takePhoto(state, options())));
  state.types[0].paths = state.types[0].paths.map((p) => p.slice());
  assert.notEqual(photoKey(a), photoKey(takePhoto(state, options())), "pièce tournée");
  const b = takePhoto(project(), options());
  b.files = [{ id: 2 }];
  assert.notEqual(photoKey(b), photoKey(takePhoto(project(), options())));
});

test("remettre une photo : l'état revient, la photo reste intacte", () => {
  const state = project(),
    opts = options();
  const photo = takePhoto(state, opts);
  state.types.push({ name: "copie", qty: 1, paths: state.types[0].paths });
  state.rotAll = "fix";
  opts.partNumbers = false;
  applyPhoto(photo, state, opts);
  assert.equal(state.types.length, 1);
  assert.equal(state.rotAll, "quarter");
  assert.equal(opts.partNumbers, true);
  state.types[0].qty = 50;
  assert.equal(photo.types[0].qty, 2, "la photo n'est pas touchée par la suite");
});

test("historique : annuler, rétablir, nouvelle modification efface le rétablir", () => {
  const h = createHistory(),
    state = project(),
    snap = () => takePhoto(state, options());
  h.reset(snap());
  assert.equal(h.canUndo(), false);
  assert.equal(h.undo(), null);
  state.types[0].qty = 3;
  assert.equal(h.record(snap(), null, 0), true);
  assert.equal(h.record(snap(), null, 10), false, "rien n'a changé : pas d'étape");
  state.rotAll = "fix";
  h.record(snap(), null, 5000);
  assert.equal(h.undo().rotAll, "quarter");
  const first = h.undo();
  assert.equal(first.types[0].qty, 2);
  assert.equal(h.undo(), null);
  assert.equal(h.redo().types[0].qty, 3);
  assert.equal(h.canRedo(), true);
  state.types[0].qty = 7;
  state.rotAll = "quarter";
  h.record(snap(), null, 9000);
  assert.equal(h.canRedo(), false);
  assert.equal(h.redo(), null);
});

test("historique : frappes d'un même champ en moins d'une seconde = une étape", () => {
  const h = createHistory(),
    state = project(),
    snap = () => takePhoto(state, options());
  h.reset(snap());
  for (const [qty, time] of [
    [3, 0],
    [30, 300],
    [300, 700]
  ]) {
    state.types[0].qty = qty;
    h.record(snap(), "0:qty", time);
  }
  state.types[0].qty = 4;
  h.record(snap(), "0:qty", 2500);
  assert.equal(h.undo().types[0].qty, 300, "après une pause : étape à part");
  assert.equal(h.undo().types[0].qty, 2, "les trois frappes rapides : une seule étape");
  assert.equal(h.undo(), null);
  // autre champ, même instant : deux étapes
  h.reset(snap());
  state.sheet.gap = 3;
  h.record(snap(), "sG", 0);
  state.sheet.margin = 9;
  h.record(snap(), "sM", 100);
  assert.equal(h.undo().sheet.margin, 5);
  assert.equal(h.undo().sheet.gap, 2);
});

test("historique : le calcul fait en quittant le champ rejoint ses frappes, même après une pause", () => {
  const h = createHistory(),
    state = project(),
    snap = () => takePhoto(state, options());
  h.reset(snap());
  // « 4 + 3 » tapé : le « 4 » vaut déjà quelque chose, puis 7 en quittant le champ, 3 s plus tard
  state.sheet.gap = 4;
  h.record(snap(), "sG", 0);
  state.sheet.gap = 7;
  h.record(snap(), "sG", 3000, true);
  assert.equal(h.undo().sheet.gap, 2, "une seule étape : retour à avant la saisie");
  assert.equal(h.undo(), null);
  // revenu plus tard dans le même champ (cut) : sa fin de saisie est une nouvelle étape
  h.reset(snap());
  h.cut();
  state.sheet.gap = 9;
  h.record(snap(), "sG", 9000, true);
  assert.equal(h.undo().sheet.gap, 7);
  assert.equal(h.undo(), null);
  state.sheet.gap = 7;
  // la fin de saisie d'un autre champ reste une étape à part
  h.reset(snap());
  state.sheet.gap = 3;
  h.record(snap(), "sG", 0);
  state.sheet.margin = 9;
  h.record(snap(), "sM", 100, true);
  assert.equal(h.undo().sheet.margin, 5);
  assert.equal(h.undo().sheet.gap, 7);
});

test("historique : 100 étapes au plus, et un projet ouvert repart de zéro", () => {
  const h = createHistory(),
    state = project(),
    snap = () => takePhoto(state, options());
  h.reset(snap());
  for (let i = 1; i <= 130; i++) {
    state.types[0].qty = i + 2;
    h.record(snap(), null, i * 2000);
  }
  let n = 0;
  while (h.undo()) n++;
  assert.equal(n, 100);
  h.reset(snap());
  assert.equal(h.canUndo(), false);
  assert.equal(h.canRedo(), false);
});
