/* 1.10.10 : formes dans « Saisir à la main », calculs gardés dans les champs (on retrouve « 200 + 2 » en y
   revenant), bulles d'aide au survol. */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { createRequire } from "node:module";
import { ROOT } from "../helpers.mjs";

let chromium = null;
try {
  chromium = createRequire(import.meta.url)("playwright").chromium;
} catch {
  /* Playwright absent : tests sautés */
}
const skip = chromium ? false : "Playwright non installé";

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2"
};

let server, base, browser;

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path.endsWith("/")) path += "index.html";
    try {
      const body = await readFile(join(ROOT, path));
      res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function idle(page) {
  await page.waitForTimeout(600);
  await page.waitForFunction(() => !document.querySelector("#result.busy"), null, { timeout: 60000 });
  await page.waitForTimeout(100);
}

/** Appli neuve, exemple calculé (4 pièces : Façade ×2, Équerre ×2, Disque ×4, Taquet ×6). */
async function open(viewport = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ locale: "fr-FR", viewport, serviceWorkers: "block" });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.goto(base);
  await page.waitForSelector(".sheet", { timeout: 20000 });
  await idle(page);
  return page;
}

const row = (i) => `#types .trow[data-i="${i}"]`;
const qty = (i) => `${row(i)} [data-k=qty]`;
const placedCount = (page, i) => page.locator(`#result .svg-piece[data-part="${i}"]`).count();
const hlPieces = (page) => page.$$eval("#result .svg-piece.part-hl", (v) => v.map((p) => +p.dataset.part));
const hlRows = (page) => page.$$eval("#types .trow.part-hl", (v) => v.map((r) => +r.dataset.i));
const blank = (page) => page.mouse.click(5, 450);
const mod = process.platform === "darwin" ? "Meta" : "Control";

// ligne de la pièce nommée (index dans la liste), ou -1
const rowOf = (page, name) =>
  page.$$eval("#types .trow", (v, n) => v.findIndex((r) => r.querySelector("[data-k=name]")?.value === n), name);
const sizes = (page, i) => page.$$eval(`${row(i)} .sz`, (v) => v.map((x) => x.value));

describe("Formes, calculs gardés, bulles d'aide", { skip }, () => {
  test("chaque forme : bons champs, bons libellés, pièce ajoutée à la bonne taille et placée", async () => {
    const page = await open();
    await page.click('[data-src="manual"]');
    assert.equal(await page.locator("#manShapes [role=radio]").count(), 10);
    const cases = [
      ["rect", { manL: "300", manW: "200" }, ["200", "300"], ["Longueur", "Largeur"]],
      ["round", { manL: "300", manW: "200", manR: "20" }, ["200", "300"], ["Longueur", "Largeur"]],
      ["circle", { manL: "100" }, ["100", "100"], ["Ø", null]],
      ["ring", { manL: "120", manW: "40" }, ["120", "120"], ["Ø extérieur", "Ø intérieur"]],
      ["ellipse", { manL: "60", manW: "150" }, ["150", "60"], ["Longueur", "Largeur"]],
      ["slot", { manL: "30", manW: "120" }, ["120", "30"], ["Longueur", "Largeur"]],
      ["diamond", { manL: "80", manW: "50" }, ["50", "80"], ["Diagonale (↑)", "Diagonale (→)"]],
      ["tri", { manL: "70", manW: "90", manTri: "right" }, ["90", "70"], ["Hauteur (↑)", "Base (→)"]],
      ["poly", { manL: "100", manSides: "6" }, ["100", "87"], ["Ø sur les angles", null]],
      ["half", { manL: "100" }, ["100", "50"], ["Ø", null]]
    ];
    for (const [kind, fields, size, labels] of cases) {
      await page.click(`#manShapes [data-shape="${kind}"]`);
      assert.equal(await page.getAttribute(`#manShapes [data-shape="${kind}"]`, "aria-checked"), "true");
      assert.match(await page.textContent("#manLLbl"), new RegExp("^" + labels[0].replace(/[()]/g, "\\$&")), kind);
      assert.equal(await page.isVisible("#manWWrap"), labels[1] !== null, kind);
      if (labels[1])
        assert.match(await page.textContent("#manWLbl"), new RegExp("^" + labels[1].replace(/[()]/g, "\\$&")), kind);
      assert.equal(await page.isVisible("#manRWrap"), kind === "round", kind);
      assert.equal(await page.isVisible("#manSidesWrap"), kind === "poly", kind);
      assert.equal(await page.isVisible("#manTriWrap"), kind === "tri", kind);
      await page.fill("#manName", kind);
      for (const [id, value] of Object.entries(fields)) {
        if (id === "manTri") await page.selectOption("#manTri", value);
        else await page.fill("#" + id, value);
      }
      await page.press("#manL", "Enter");
      await idle(page);
      const i = await rowOf(page, kind);
      assert.ok(i >= 0, kind + " dans la liste");
      const got = (await sizes(page, i)).map((v) => String(Math.round(parseFloat(v.replace(",", ".")))));
      assert.deepEqual(got, size, kind);
      assert.ok((await page.locator(`#result .svg-piece[data-part="${i}"]`).count()) >= 1, kind + " placée");
    }
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("formes : erreurs dites sur place, rien n'est ajouté ; flèches du clavier dans les pictos", async () => {
    const page = await open();
    await page.click('[data-src="manual"]');
    await page.click('#manShapes [data-shape="ring"]');
    await page.fill("#manName", "Trop");
    await page.fill("#manL", "50");
    await page.fill("#manW", "60");
    await page.press("#manL", "Enter");
    await page.waitForTimeout(300);
    assert.match(await page.textContent("#manualMsg"), /trou doit être plus petit/);
    await page.click('#manShapes [data-shape="poly"]');
    await page.fill("#manSides", "2");
    await page.press("#manL", "Enter");
    await page.waitForTimeout(300);
    assert.match(await page.textContent("#manualMsg"), /3 à 64 côtés/);
    assert.equal(await rowOf(page, "Trop"), -1, "rien d'ajouté");
    // clavier : une seule forme dans l'ordre de tabulation, flèches pour changer
    assert.equal(await page.locator('#manShapes [tabindex="0"]').count(), 1);
    await page.focus('#manShapes [data-shape="poly"]');
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.shape), "half");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.shape), "rect", "fait le tour");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await page.getAttribute('#manShapes [data-shape="half"]', "aria-checked"), "true");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("calcul gardé : revient dans le champ, se corrige ; un nombre tapé ou les flèches l'oublient", async () => {
    const page = await open();
    const sw = `${row(0)} [data-k=sw]`;
    await page.fill("#sG", "4 + 2");
    await page.press("#sG", "Tab");
    assert.equal(await page.inputValue("#sG"), "6");
    assert.equal(await page.evaluate(() => document.getElementById("sG").classList.contains("has-formula")), true);
    assert.match(await page.getAttribute("#sG", "title"), /^= 4 \+ 2/);
    await page.focus("#sG");
    assert.equal(await page.inputValue("#sG"), "4 + 2", "le calcul revient");
    // corrigé, un peu plus tard (des frappes à moins d'une seconde ne font qu'une étape)
    await page.waitForTimeout(1100);
    await page.fill("#sG", "4 + 3");
    await page.press("#sG", "Tab");
    assert.equal(await page.inputValue("#sG"), "7");
    // quitté sans rien changer : pas de nouveau calcul (une seule étape à annuler)
    await idle(page);
    await page.focus("#sG");
    await page.press("#sG", "Tab");
    assert.equal(await page.inputValue("#sG"), "7");
    await blank(page);
    await page.keyboard.press(mod + "+z");
    await idle(page);
    assert.equal(await page.inputValue("#sG"), "6", "Annuler revient au calcul d'avant");
    // un nombre tapé remplace le calcul
    await page.fill("#sG", "5");
    await page.press("#sG", "Tab");
    await page.focus("#sG");
    assert.equal(await page.inputValue("#sG"), "5");
    assert.equal(await page.evaluate(() => document.getElementById("sG").classList.contains("has-formula")), false);
    await page.press("#sG", "Tab");
    // les flèches aussi
    await page.fill("#sM", "2 * 5");
    await page.press("#sM", "Tab");
    await page.focus("#sM");
    await page.press("#sM", "ArrowUp");
    await page.press("#sM", "Tab");
    await page.focus("#sM");
    assert.equal(await page.inputValue("#sM"), "11");
    await page.press("#sM", "Tab");
    // dans la liste des pièces : gardé même après un nouveau calcul du plan
    await page.fill(sw, "200 - 2*5");
    await page.press(sw, "Tab");
    await idle(page);
    assert.equal(await page.inputValue(sw), "190");
    await page.focus(sw);
    assert.equal(await page.inputValue(sw), "200 - 2*5");
    await page.press(sw, "Tab");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("bulles d'aide : réglages, lignes de pièces et de panneaux, en français puis en anglais", async () => {
    const page = await open();
    const tips = async () => ({
      gap: await page.getAttribute("#sG", "title"),
      qty: await page.getAttribute(qty(0), "title"),
      panelL: await page.getAttribute("#pl0-L", "title")
    });
    let t = await tips();
    assert.match(t.gap, /Distance entre deux pièces/);
    assert.match(t.qty, /Nombre d’exemplaires/);
    assert.match(t.panelL, /flèche ↑/);
    // tous les champs marqués ont leur bulle, sans clé brute
    const raw = await page.$$eval(
      "[data-i18n-tip]",
      (v) => v.filter((e) => !e.title || e.title.startsWith("tip.")).length
    );
    assert.equal(raw, 0);
    assert.ok((await page.locator("[data-i18n-tip]").count()) >= 30);
    await page.click("#btnSettings");
    await page.selectOption("#langSel", "en");
    await page.click("#btnCloseSet");
    await idle(page);
    t = await tips();
    assert.match(t.gap, /^Distance between two parts/);
    assert.match(t.qty, /copies/);
    assert.match(t.panelL, /↑ arrow/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
  test("guide : fiche « Pièces saisies à la main » ; « Me montrer » désigne les formes (ou le bouton qui les ouvre)", async () => {
    const page = await open();
    await page.click("#btnGuide");
    await page.fill("#guideSearch", "losange");
    await page.click(".guide-item");
    assert.equal(await page.textContent("#guideTopicTitle"), "Pièces saisies à la main");
    assert.equal(await page.locator(".guide-steps li").count(), 4);
    assert.match(await page.textContent("#guide"), /Ouvre « Saisir à la main » dans « Fichier des pièces »/);
    await page.click('[data-show="shapes"]');
    assert.equal(await page.locator('[data-src="manual"].guide-flash').count(), 1);
    // formes ouvertes : ce sont elles qui sont désignées
    await page.click('[data-src="manual"]');
    await page.click("#btnGuide");
    await page.click('[data-show="shapes"]');
    assert.equal(await page.locator("#manShapes.guide-flash").count(), 1);
    // et la fiche « Saisie rapide » parle du calcul gardé
    await page.click("#btnGuide");
    await page.fill("#guideSearch", "Saisie rapide");
    await page.click(".guide-item");
    assert.match(await page.textContent("#guide"), /le calcul réapparaît/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
  test("nouveautés : par version, rangées en nouveau / amélioré / corrigé, toutes traduites ; la première est la version en cours", async () => {
    const page = await open();
    const version = (await readFile(join(ROOT, "src/version.js"), "utf8")).match(/APP_VERSION = "([^"]+)"/)[1];
    await page.click("#btnSettings");
    assert.equal(await page.textContent("#newsList > li:first-child .nv"), version);
    assert.ok((await page.locator("#newsList > li").count()) > 40);
    const tags = await page.$$eval("#newsList .ntag", (v) => [...new Set(v.map((t) => t.textContent))].sort());
    assert.deepEqual(tags, ["Amélioré", "Corrigé", "Nouveau"]);
    // chaque catégorie présente a au moins une ligne, et aucune clé brute ne s'affiche
    assert.equal(await page.locator("#newsList .ncat:not(:has(li))").count(), 0);
    assert.doesNotMatch(await page.textContent("#newsList"), /rn\.|news\./);
    // les versions sans contenu propre sont regroupées sous un seul titre
    assert.ok((await page.$$eval("#newsList .nv", (v) => v.map((x) => x.textContent))).includes("1.0.1 – 1.0.4"));
    // en arabe : les trois catégories traduites, sans clé brute
    await page.selectOption("#langSel", "ar");
    await page.waitForFunction(() => document.documentElement.dir === "rtl");
    assert.deepEqual(await page.$$eval("#newsList .ntag", (v) => [...new Set(v.map((t) => t.textContent))].sort()), [
      "إصلاح",
      "تحسين",
      "جديد"
    ]);
    assert.doesNotMatch(await page.textContent("#newsList"), /rn\.|news\./);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
  test("au doigt, un « ? » touché pour fermer ne reste pas en bleu ; à la souris, le survol l'éclaire toujours", async () => {
    const accent = async (page) =>
      page.$eval("#exportBar .xp-btn", (b) => getComputedStyle(b).backgroundColor === getComputedStyle(b).borderColor);
    // téléphone : écran tactile, pas de survol
    const ctx = await browser.newContext({
      locale: "fr-FR",
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: "block"
    });
    const phone = await ctx.newPage();
    await phone.goto(base);
    await phone.waitForSelector(".sheet", { timeout: 20000 });
    await phone.locator("#exportBar .xp-btn").scrollIntoViewIfNeeded();
    await phone.tap("#exportBar .xp-btn");
    assert.equal(await phone.getAttribute("#exportBar .xp-btn", "aria-expanded"), "true");
    assert.equal(await accent(phone), true, "ouvert : bleu");
    await phone.tap("#exportBar .xp-btn");
    assert.equal(await phone.getAttribute("#exportBar .xp-btn", "aria-expanded"), "false");
    // sur iPhone, le bouton touché reste « survolé » : on le reproduit en forçant l'état de survol
    const cdp = await ctx.newCDPSession(phone);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument");
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#exportBar .xp-btn" });
    await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["hover"] });
    assert.equal(await phone.$eval("#exportBar .xp-btn", (b) => b.matches(":hover")), true);
    assert.equal(await accent(phone), false, "refermé : plus bleu, même encore « survolé » sous le doigt");
    await ctx.close();
    // ordinateur : le survol reste visible
    const page = await open();
    await page.hover("#exportBar .xp-btn");
    assert.equal(await accent(page), true);
    await page.context().close();
  });
  test("téléphone : profil et projet choisissables dans le sélecteur de fichiers (filtre retiré), puis lus", async () => {
    const ctx = await browser.newContext({
      locale: "fr-FR",
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1",
      serviceWorkers: "block"
    });
    const phone = await ctx.newPage();
    phone.errors = [];
    phone.on("pageerror", (e) => phone.errors.push(e.message));
    await phone.goto(base);
    await phone.waitForSelector(".sheet", { timeout: 20000 });
    assert.equal(await phone.getAttribute("#profFile", "accept"), null);
    assert.equal(await phone.getAttribute("#projFile", "accept"), null);
    // les fichiers .json (carnet, matières) gardent leur filtre : iOS les connaît
    assert.equal(await phone.getAttribute("#nbImport", "accept"), ".json,application/json");
    // un profil choisi est bien lu
    await phone.click("#btnProfile");
    const text = await phone.evaluate(async () => (await import("./src/ui/profile-panel.js")).deviceProfileText());
    await phone.setInputFiles("#profFile", {
      name: "Profil Nestor 2026-12-11.nestorprofil",
      mimeType: "",
      buffer: Buffer.from(text)
    });
    await phone.waitForSelector("#profPreview:not([hidden])", { timeout: 10000 });
    // un fichier qui n'est pas un profil est refusé avec un message, sans planter
    await phone.click("#profCancel");
    await phone.setInputFiles("#profFile", {
      name: "photo.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("pas un profil")
    });
    await phone.waitForFunction(() => /profil/i.test(document.getElementById("profMsg")?.textContent || ""));
    assert.equal(await phone.isVisible("#profPreview"), false);
    assert.deepEqual(phone.errors, []);
    await ctx.close();
    // ordinateur : le filtre reste
    const page = await open();
    assert.equal(await page.getAttribute("#profFile", "accept"), ".nestorprofil,application/json");
    assert.equal(await page.getAttribute("#projFile", "accept"), ".nestor,.json,application/json");
    await page.context().close();
  });
  test("espace trop juste pour la fraise : le lien « Espace minimal » ressort ; un clic met le minimum et l'éteint", async () => {
    const page = await open();
    const lit = (id) => page.$eval(id, (b) => b.classList.contains("suggest"));
    await page.fill("#sM", "10");
    await page.press("#sM", "Tab");
    await page.fill("#sG", "2");
    await page.press("#sG", "Tab");
    await page.waitForSelector("#sG.under-min");
    assert.equal(await lit("#btnGapFromTool"), true);
    assert.equal(await lit("#btnMarginFromTool"), false, "la marge, elle, est bonne");
    await page.click("#btnGapFromTool");
    assert.equal(await page.$eval("#sG", (e) => e.classList.contains("under-min")), false);
    assert.equal(await lit("#btnGapFromTool"), false);
    // la marge aussi
    await page.fill("#sM", "1");
    await page.press("#sM", "Tab");
    assert.equal(await lit("#btnMarginFromTool"), true);
    await page.click("#btnMarginFromTool");
    assert.equal(await lit("#btnMarginFromTool"), false);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("matière choisie : « Au format de la matière » sur une chute ou un panneau acheté hors format, pas sur une ligne figée", async () => {
    const page = await open();
    const tag = (i) => page.textContent(`.pnl[data-i="${i}"] .pnl-tag:not(.pnl-locked)`);
    const link = (i) => `.pnl[data-i="${i}"] [data-act="reformat"]`;
    const size = async (i) => [await page.inputValue(`#pl${i}-L`), await page.inputValue(`#pl${i}-W`)];
    await page.click("#tabMaterials");
    await page.click("#btnLibNew");
    await page.fill("#libName", "CP peuplier");
    await page.fill("#libThickness", "18");
    await page.fill("#libL", "2500");
    await page.fill("#libW", "1220");
    await page.click("#libForm [type=submit]");
    await page.click("#tabNest");
    await page.selectOption("#nestMaterial", { label: "CP peuplier 18 mm — 2 500 × 1 220" });
    assert.equal(await page.locator('[data-act="reformat"]').count(), 0, "ligne de la matière au format : rien");
    // panneau acheté : au format pour commencer, rien ; plus court, le lien paraît aussitôt (en cours de frappe)
    await page.click("#btnAddBought");
    assert.deepEqual(await size(1), ["2500", "1220"]);
    assert.equal(await page.locator(link(1)).count(), 0);
    await page.fill("#pl1-L", "1800");
    assert.match(await tag(1), /Panneau acheté.* · ↺ Au format de la matière \(2\s?500 × 1\s?220\)/);
    // remis à la main au format : le lien s'en va
    await page.fill("#pl1-L", "2500");
    assert.equal(await page.locator(link(1)).count(), 0);
    await page.fill("#pl1-L", "1800");
    await page.fill('.pnl[data-i="1"] [data-k=qty]', "4");
    await page.click(link(1));
    assert.deepEqual(await size(1), ["2500", "1220"]);
    assert.equal(await page.inputValue('.pnl[data-i="1"] [data-k=qty]'), "4", "stock gardé");
    assert.match(await tag(1), /Panneau acheté/, "toujours un panneau acheté");
    assert.equal(await page.locator(link(1)).count(), 0);
    // chute (placée devant) : retaillée, le lien paraît ; un clic la met au format, elle reste une chute
    await page.click("#btnAddPanel");
    await page.fill("#pl0-L", "900");
    await page.fill("#pl0-W", "300");
    assert.match(await tag(0), /Chute.* · ↺ Au format de la matière/);
    await page.click(link(0));
    assert.deepEqual(await size(0), ["2500", "1220"]);
    assert.match(await tag(0), /^Chute/);
    // gardé après un rechargement
    await idle(page);
    await page.reload();
    await idle(page);
    assert.deepEqual(await size(0), ["2500", "1220"]);
    // chute hors format figée (pièces posées dessus) : sa taille ne bouge plus, pas de lien
    await page.fill("#pl0-L", "1200");
    await page.fill("#pl0-W", "800");
    await idle(page);
    assert.equal(await page.locator(link(0)).count(), 1);
    await page.click('[data-lock="0"]');
    await idle(page);
    assert.ok(await page.isDisabled("#pl0-L"));
    assert.equal(await page.locator(link(0)).count(), 0, "ligne figée : pas de lien");
    // en anglais, avec le format
    await page.click('[data-lock="0"]');
    await idle(page);
    await page.click("#btnSettings");
    await page.selectOption("#langSel", "en");
    await page.click("#btnCloseSet");
    assert.match(await tag(0), /↺ To the material format \(2,500 × 1,220\)/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
  test("échelle : cadenas des proportions — fermé les côtés suivent, ouvert chacun le sien, ronds ovales signalés", async () => {
    const page = await open();
    const row = '.trow[data-i="0"]';
    const f = (k) => `${row} [data-k="${k}"]`;
    const num = async (k) => parseFloat((await page.inputValue(f(k))).replace(",", "."));
    const lock = `${row} [data-act="ratio"]`;
    // la taille affichée est arrondie au dixième : les % qui en découlent, à un dixième près
    const approx = async (k, v) =>
      assert.ok(Math.abs((await num(k)) - v) < 0.1, k + " = " + (await num(k)) + ", attendu " + v);
    const w0 = await num("sw"),
      h0 = await num("sh");
    // fermé au départ : un seul %, pas d'avertissement
    assert.equal(await page.getAttribute(lock, "aria-pressed"), "false");
    assert.equal(
      await page.getAttribute(lock, "aria-label"),
      "Proportions gardées : la largeur et la longueur changent ensemble"
    );
    assert.equal(await page.isVisible(f("sy")), false);
    assert.equal(await page.isVisible(`${row} .stretch-note`), false);
    // fermé : la largeur doublée double la longueur
    await page.fill(f("sw"), String(w0 * 2));
    assert.ok(Math.abs((await num("sh")) - h0 * 2) < 0.11);
    await approx("sp", 200);
    // ouvert : second %, libellés précis ; la largeur revient seule, tapée chiffre par chiffre (le curseur reste)
    await page.click(lock);
    assert.equal(await page.getAttribute(lock, "aria-pressed"), "true");
    assert.ok(await page.evaluate((sel) => document.activeElement === document.querySelector(sel), lock));
    assert.equal(await page.isVisible(f("sy")), true);
    assert.equal(await page.getAttribute(f("sp"), "aria-label"), "Échelle de la largeur (%)");
    assert.equal(await page.getAttribute(f("sy"), "aria-label"), "Échelle de la longueur (%)");
    assert.equal(await page.isVisible(`${row} .stretch-note`), false, "pas encore étirée");
    await page.fill(f("sw"), "");
    await page.type(f("sw"), String(w0));
    assert.equal(await num("sw"), w0);
    assert.ok(Math.abs((await num("sh")) - h0 * 2) < 0.11, "la longueur n'a pas bougé");
    await approx("sp", 100);
    await approx("sy", 200);
    assert.equal(await page.textContent(`${row} .stretch-note`), "Proportions changées : les ronds deviennent ovales");
    assert.equal(await page.isVisible(`${row} .stretch-note`), true);
    // longueur par son % : 50 %
    await page.fill(f("sy"), "50");
    assert.ok(Math.abs((await num("sh")) - h0 / 2) < 0.11);
    assert.equal(await num("sw"), w0, "la largeur n'a pas bougé");
    // refermé : la forme reste étirée (deux % visibles), puis les deux suivent ensemble
    await page.click(lock);
    assert.equal(await page.getAttribute(lock, "aria-pressed"), "false");
    assert.equal(await page.isVisible(f("sy")), true);
    await page.fill(f("sp"), "200");
    await approx("sy", 100);
    assert.ok(Math.abs((await num("sh")) - h0) < 0.11);
    // fermé, par le % de longueur : 100 → 200, la largeur double aussi (200 → 400)
    await page.fill(f("sy"), "200");
    await approx("sp", 400);
    // revenue aux mêmes % : plus d'avertissement, un seul %
    await page.fill(f("sp"), "100");
    await page.click(lock);
    await page.fill(f("sy"), "100");
    await page.click(lock);
    assert.equal(await page.isVisible(`${row} .stretch-note`), false);
    assert.equal(await page.isVisible(f("sy")), false);
    // étirée, cadenas ouvert : le calcul se refait sans erreur (garder dans le projet : project-snapshot.test)
    await page.click(lock);
    await page.fill(f("sy"), "60");
    await idle(page);
    assert.equal(await page.getAttribute(lock, "aria-pressed"), "true");
    await approx("sp", 100);
    await approx("sy", 60);
    assert.equal(await page.isVisible(`${row} .stretch-note`), true);
    // « Échelle de toutes les pièces » : chacune garde ses proportions
    await page.fill("#scaleAll", "50");
    assert.equal(await num("sp"), 50);
    await approx("sy", 30);
    assert.equal(await page.inputValue('.trow[data-i="1"] [data-k="sp"]'), "50");
    assert.equal(await page.isVisible('.trow[data-i="1"] [data-k="sy"]'), false);
    // en anglais
    await page.click("#btnSettings");
    await page.selectOption("#langSel", "en");
    await page.click("#btnCloseSet");
    assert.equal(
      await page.getAttribute(lock, "aria-label"),
      "Proportions free: width and length change independently"
    );
    assert.equal(await page.textContent(`${row} .stretch-note`), "Proportions changed: circles become ovals");
    // pièce saisie à la main (l'exemple laisse la place) : déjà libre, pas de cadenas
    await page.click('[data-src="manual"]');
    await page.fill("#manL", "720");
    await page.fill("#manW", "560");
    await page.press("#manW", "Enter");
    await idle(page);
    assert.equal(await page.locator(".trow").count(), 1);
    assert.equal(await page.locator('.trow [data-act="ratio"], .trow [data-k="sy"], .stretch-note').count(), 0);
    await idle(page);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("logo : trois rangements, un par clic, puis refus en tremblant ; 30 s plus tard, ça recommence", async () => {
    const page = await open();
    await page.clock.install();
    const logo = "header.top h1";
    const moved = () =>
      page.$$eval("header.top .wordmark path, header.top .wordmark polygon", (v) => v.map((p) => p.style.transform));
    const nope = () => page.$eval("header.top .wordmark", (s) => s.classList.contains("logo-nope"));
    assert.equal((await moved()).length, 13);
    assert.ok(
      (await moved()).every((t) => t === ""),
      "au repos"
    );
    const seen = [];
    for (let k = 1; k <= 3; k++) {
      await page.click(logo);
      const spots = await moved();
      assert.ok(
        spots.every((t) => /^translate\(.+\) rotate\((0|90)deg\) scale\(/.test(t)),
        `rangement ${k}`
      );
      seen.push(spots.join("|"));
      // un clic pendant le mouvement est ignoré
      await page.click(logo);
      assert.equal((await moved()).join("|"), spots.join("|"));
      await page.clock.runFor(650 + 1300);
      assert.ok(
        (await moved()).every((t) => t === ""),
        `retour au nom après le rangement ${k}`
      );
      await page.clock.runFor(650);
    }
    assert.equal(new Set(seen).size, 3, "trois rangements différents");
    // quatrième clic : il refuse, en tremblant, sans bouger ses pièces
    await page.click(logo);
    assert.equal(await nope(), true);
    assert.ok((await moved()).every((t) => t === ""));
    await page.clock.runFor(650);
    assert.equal(await nope(), false);
    // toujours non tant que 30 s ne sont pas passées
    await page.clock.runFor(20000);
    await page.click(logo);
    assert.equal(await nope(), true);
    assert.ok((await moved()).every((t) => t === ""));
    await page.clock.runFor(10000);
    // 30 s après le premier refus : le premier rangement revient
    await page.click(logo);
    assert.equal((await moved()).join("|"), seen[0]);
    // « moins d'animations » demandé : rien ne glisse, le refus est une pulsation
    const piece = "header.top .wordmark polygon";
    assert.notEqual(await page.$eval(piece, (p) => getComputedStyle(p).transitionDuration), "0s");
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await page.$eval(piece, (p) => getComputedStyle(p).transitionDuration), "0s");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
});
