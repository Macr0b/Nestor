/* Ergonomie de l'onglet Imbrication (1.10.8) : plan qui reste à côté, lignes de pièces compactes, lien pièce ↔ plan,
   calcul et flèches dans les champs, Annuler / Rétablir, barre « Exporter », explications derrière « ? »,
   espace sous le minimum de la fraise, chute partout, rappel de la matière en Fraisage, prix manquant en Coût. */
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

describe("Ergonomie", { skip }, () => {
  test("plan collant sur grand écran, normal sur petit écran ; aucun débordement", async () => {
    const page = await open();
    await page.locator(row(3)).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const box = await page.locator("#result .sheet").first().boundingBox();
    assert.ok(box.y < 900 && box.y + box.height > 0, `plan visible en bas de page (${box.y})`);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".result-col")).position), "sticky");
    await page.context().close();
    const small = await open({ width: 700, height: 900 });
    assert.equal(
      await small.evaluate(() => getComputedStyle(document.querySelector(".result-col")).position),
      "static"
    );
    assert.ok(await small.evaluate(() => document.documentElement.scrollWidth <= 700), "pas de défilement horizontal");
    await small.context().close();
  });

  test("Fraisage : réglages conseillés collants sur grand écran (comme le plan), normaux sur petit écran", async () => {
    const page = await open({ width: 1280, height: 600 });
    await page.click("#tabMill");
    const res = "#pageMill .mill-main > .mill-results";
    assert.equal(await page.evaluate((sel) => getComputedStyle(document.querySelector(sel)).position, res), "sticky");
    // le formulaire est plus haut que l'écran : en bas du formulaire, les réglages sont toujours là, en entier
    const form = await page.locator("#pageMill .mill-main > .mill-form").boundingBox();
    assert.ok(form.height > 600, `formulaire plus haut que l'écran (${form.height})`);
    await page.evaluate(() => {
      const f = document.querySelector("#pageMill .mill-main > .mill-form").getBoundingClientRect();
      window.scrollTo(0, window.scrollY + f.bottom - window.innerHeight);
    });
    await page.waitForTimeout(100);
    const box = await page.locator(res).boundingBox();
    assert.ok(box.y >= 0 && box.y <= 20, `réglages en haut de l'écran (${box.y})`);
    assert.ok(box.y + box.height <= 600, "réglages entiers à l'écran (ou défilant dans leur colonne)");
    assert.match(await page.textContent("#millValues"), /\d/);
    // « Comprendre le calcul » en dessous : on y arrive, les réglages s'en vont avec la ligne du formulaire
    await page.locator("#h-millTheory").scrollIntoViewIfNeeded();
    const theory = await page.locator("#pageMill > .mill-theory").boundingBox();
    const after = await page.locator(res).boundingBox();
    assert.ok(after.y + after.height <= theory.y + 1, "pas de chevauchement avec « Comprendre le calcul »");
    assert.deepEqual(page.errors, []);
    await page.context().close();
    const small = await open({ width: 700, height: 900 });
    await small.click("#tabMill");
    assert.equal(await small.evaluate((sel) => getComputedStyle(document.querySelector(sel)).position, res), "static");
    assert.ok(await small.evaluate(() => document.documentElement.scrollWidth <= 700), "pas de défilement horizontal");
    await small.context().close();
  });

  test("lignes de pièces : 3 lignes, quantité à côté du nom, options sur toute la largeur", async () => {
    const page = await open();
    for (let i = 0; i < 4; i++) {
      const h = (await page.locator(row(i)).boundingBox()).height;
      assert.ok(h < 150, `ligne ${i} : ${h} px`);
      // la quantité est sur la ligne du nom
      const name = await page.locator(`${row(i)} .nm`).boundingBox();
      const q = await page.locator(qty(i)).boundingBox();
      assert.ok(Math.abs(name.y + name.height / 2 - (q.y + q.height / 2)) < 4, "même ligne");
      // aucun champ ne dépasse de la ligne
      const r = await page.locator(row(i)).boundingBox();
      for (const el of await page.locator(`${row(i)} input, ${row(i)} select`).all()) {
        const b = await el.boundingBox();
        if (b) assert.ok(b.x + b.width <= r.x + r.width + 1, "champ dans la ligne");
      }
    }
    const opts = await page.locator(`${row(0)} .opts`).boundingBox();
    const r0 = await page.locator(row(0)).boundingBox();
    assert.ok(opts.width > r0.width * 0.9, "options sur toute la largeur");
    // remplir un panneau : la quantité disparaît, les choix du remplissage apparaissent sur la ligne des options
    await page.selectOption(`${row(0)} [data-fp="mode"]`, "fill");
    assert.equal(await page.isVisible(qty(0)), false);
    assert.equal(await page.isVisible(`${row(0)} .opts [data-fp="how"]`), true);
    await page.selectOption(`${row(0)} [data-fp="mode"]`, "");
    assert.equal(await page.isVisible(qty(0)), true);
    // pièce d'un groupe : « Qté / groupe » reste à côté du nom
    await page.selectOption(`${row(1)} [data-k="kit"]`, "+");
    await page.keyboard.type("Boîte");
    assert.equal(await page.textContent(`${row(1)} .qlbl`), "Qté / groupe");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("survol : ligne → ses exemplaires sur le plan, plan → sa ligne ; clic sur le plan → sa ligne", async () => {
    const page = await open();
    for (let i = 0; i < 4; i++) {
      await page.hover(`${row(i)} .thumb`);
      const lit = await hlPieces(page);
      assert.equal(lit.length, await placedCount(page, i), `pièce ${i}`);
      assert.ok(lit.every((p) => p === i));
      assert.deepEqual(await hlRows(page), [i]);
    }
    // les autres pièces s'effacent, la pièce survolée garde toute sa force (après le fondu)
    await page.waitForTimeout(250);
    const opacity = (sel) => page.$eval(sel, (e) => +getComputedStyle(e).opacity);
    assert.ok((await opacity('#result .svg-piece[data-part="0"]')) < 0.5, "autres pièces effacées");
    assert.equal(await opacity('#result .svg-piece[data-part="3"]'), 1);
    // sortie de la liste : plus rien
    await page.mouse.move(1270, 5);
    assert.deepEqual(await hlPieces(page), []);
    assert.deepEqual(await hlRows(page), []);
    assert.equal(await page.evaluate(() => document.getElementById("result").classList.contains("hl-on")), false);
    await page.waitForTimeout(200);
    assert.equal(await opacity('#result .svg-piece[data-part="0"]'), 1, "tout revient");
    // survol d'une pièce du plan (le numéro posé dessus laisse passer la souris)
    // le disque a un trou au centre : on vise l'anneau
    const disc = page.locator('#result .svg-piece[data-part="2"]').first();
    const ring = await disc.boundingBox();
    const onRing = { x: ring.width * 0.15, y: ring.height / 2 };
    await disc.hover({ force: true, position: onRing });
    assert.deepEqual(await hlRows(page), [2]);
    assert.equal((await hlPieces(page)).length, await placedCount(page, 2));
    await page.locator("#result .svg-num").first().hover({ force: true });
    assert.equal((await hlRows(page)).length, 1, "sous un numéro, c'est la pièce qui compte");
    // clic : la ligne de la pièce prend le focus
    await disc.click({ force: true, position: onRing });
    assert.equal(await page.evaluate(() => document.activeElement.closest(".trow")?.dataset.i), "2");
    // au clavier (souris posée ailleurs, sortie du plan bien passée) : parcourir une ligne la met en valeur
    await page.mouse.move(5, 450);
    await page.waitForFunction(() => !document.querySelector("#result .svg-piece.part-hl"));
    await page.focus(qty(3));
    assert.deepEqual(await hlRows(page), [3]);
    // après un nouveau calcul, la pièce survolée reste en valeur
    await page.hover(`${row(1)} .thumb`);
    await page.fill(qty(1), "3");
    await idle(page);
    await page.hover(`${row(1)} .thumb`);
    assert.equal((await hlPieces(page)).length, 3);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("calcul dans les champs de cote : en quittant le champ ou avec Entrée ; faux = inchangé", async () => {
    const page = await open();
    const sw = `${row(0)} [data-k=sw]`;
    // la taille garde ses proportions : 200 × 120 devient 190 × 114
    await page.fill(sw, "200-2*5");
    await page.press(sw, "Tab");
    assert.equal(await page.inputValue(sw), "190");
    await idle(page);
    assert.match(await page.locator('#result .svg-piece[data-part="0"] title').first().textContent(), /190 × 114/);
    await page.fill(sw, "(400-20)/2");
    await page.press(sw, "Enter");
    assert.equal(await page.inputValue(sw), "190");
    // espace et marge : virgule et × acceptés
    await page.fill("#sG", "2,5×2");
    await page.press("#sG", "Enter");
    assert.equal(await page.inputValue("#sG"), "5");
    // faux : le texte reste, la valeur gardée ne change pas
    await page.fill("#sM", "5+");
    await page.press("#sM", "Tab");
    assert.equal(await page.inputValue("#sM"), "5+");
    await page.fill("#sM", "5");
    // panneau
    await page.fill("#pl0-L", "1220/2");
    await page.press("#pl0-L", "Tab");
    assert.equal(await page.inputValue("#pl0-L"), "610");
    // saisie à la main : Entrée calcule avant d'ajouter la pièce
    await page.click('[data-src="manual"]');
    await page.fill("#manName", "Côté");
    await page.fill("#manL", "300-2*9");
    await page.fill("#manW", "100+50");
    await page.press("#manW", "Enter");
    await idle(page);
    assert.equal(await page.locator('.trow .sz[value="282"]').count(), 1);
    assert.equal(await page.locator('.trow .sz[value="150"]').count(), 1);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("flèches : ±1, Maj ±10, jamais sous le minimum ; pouces et fractions", async () => {
    const page = await open();
    const sw = `${row(0)} [data-k=sw]`;
    await page.focus(sw);
    await page.keyboard.press("ArrowUp");
    assert.equal(await page.inputValue(sw), "201");
    await page.keyboard.press("Shift+ArrowUp");
    assert.equal(await page.inputValue(sw), "211");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("ArrowDown");
    assert.equal(await page.inputValue(sw), "200");
    // un calcul en cours est d'abord résolu
    await page.fill(sw, "100+5");
    await page.keyboard.press("ArrowUp");
    assert.equal(await page.inputValue(sw), "106");
    // minimum 0 : la marge ne passe pas en négatif
    await page.fill("#sM", "3");
    await page.focus("#sM");
    await page.keyboard.press("Shift+ArrowDown");
    assert.equal(await page.inputValue("#sM"), "0");
    // champ nombre (quantité) : flèche seule = navigateur (+1), Maj = dix pas
    await page.focus(qty(0));
    await page.keyboard.press("Shift+ArrowUp");
    assert.equal(await page.inputValue(qty(0)), "12");
    await page.keyboard.press("ArrowUp");
    assert.equal(await page.inputValue(qty(0)), "13");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+ArrowDown");
    assert.equal(await page.inputValue(qty(0)), "0", "jamais sous min=0");
    // pouces : un pouce par flèche, et « 3/4 » reste une fraction (pas une division)
    await page.click("#btnSettings");
    await page.selectOption("#unitsSel", "fraction");
    await page.click("#btnCloseSet");
    await page.fill("#sG", "3/4");
    await page.press("#sG", "Tab");
    assert.equal(await page.inputValue("#sG"), "3/4");
    await page.focus("#sG");
    await page.keyboard.press("ArrowUp");
    assert.equal(await page.inputValue("#sG"), "1 3/4");
    await page.click("#btnSettings");
    await page.selectOption("#unitsSel", "mm");
    await page.click("#btnCloseSet");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("Annuler / Rétablir : quantités, cases, duplication, panneaux, options d'export ; frappes groupées", async () => {
    const page = await open();
    const checked = (i) => page.isChecked(`${row(i)} [data-k=on]`);
    // trois frappes rapides dans le même champ = une étape
    await page.fill(qty(0), "5");
    await page.fill(qty(0), "57");
    await page.fill(qty(0), "7");
    await page.waitForTimeout(1200);
    await page.click(`${row(1)} [data-k=on]`);
    await page.click(`${row(0)} [data-act=dup]`);
    await page.fill("#pl0-W", "500");
    await page.click("#dlNumbers");
    await idle(page);
    await blank(page);
    const rows0 = await page.locator("#types .trow").count();
    assert.equal(rows0, 5);
    await page.keyboard.press(`${mod}+z`);
    assert.equal(await page.isChecked("#dlNumbers"), false);
    await page.keyboard.press(`${mod}+z`);
    assert.equal(await page.inputValue("#pl0-W"), "400");
    await page.keyboard.press(`${mod}+z`);
    assert.equal(await page.locator("#types .trow").count(), 4);
    await page.keyboard.press(`${mod}+z`);
    assert.equal(await checked(1), true);
    await page.keyboard.press(`${mod}+z`);
    assert.equal(await page.inputValue(qty(0)), "2");
    await page.keyboard.press(`${mod}+z`);
    assert.equal(await page.inputValue(qty(0)), "2", "plus rien à annuler");
    await idle(page);
    assert.equal((await page.$$eval(".stat .v", (v) => v.map((x) => x.innerText)))[1], "14 / 14");
    // rétablir, dans l'ordre (⇧⌘Z et Ctrl+Y)
    await page.keyboard.press(`${mod}+Shift+z`);
    assert.equal(await page.inputValue(qty(0)), "7");
    await page.keyboard.press("Control+y");
    assert.equal(await checked(1), false);
    // une nouvelle modification efface ce qu'il restait à rétablir
    await page.fill(qty(2), "1");
    await blank(page);
    await page.keyboard.press(`${mod}+Shift+z`);
    assert.equal(await page.locator("#types .trow").count(), 4, "rien à rétablir");
    await page.keyboard.press(`${mod}+z`);
    assert.equal(await page.inputValue(qty(2)), "4");
    await idle(page);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("Annuler : dans un champ, c'est la saisie qui s'annule ; hors de l'onglet Imbrication, rien", async () => {
    const page = await open();
    await page.fill(qty(0), "9");
    await page.waitForTimeout(1200);
    await page.focus(`${row(1)} .nm`);
    await page.keyboard.type("Côté");
    await page.keyboard.press(`${mod}+z`);
    // le navigateur annule la frappe ; la quantité de la pièce 1, elle, n'a pas bougé
    assert.equal(await page.inputValue(qty(0)), "9");
    await blank(page);
    await page.click("#tabMill");
    await page.keyboard.press(`${mod}+z`);
    await page.click("#tabNest");
    assert.equal(await page.inputValue(qty(0)), "9", "⌘Z dans Fraisage ne touche pas l'imbrication");
    // dans l'onglet Imbrication, hors champ : on remonte jusqu'à la quantité d'origine
    await blank(page);
    for (let n = 0; n < 3 && (await page.inputValue(qty(0))) === "9"; n++) await page.keyboard.press(`${mod}+z`);
    assert.equal(await page.inputValue(qty(0)), "2");
    // aide des raccourcis : les deux nouvelles lignes
    await page.click("#btnSettings");
    await page.click("#btnShortcuts");
    assert.match(await page.textContent("#scTable"), /Annuler la dernière modification/);
    assert.match(await page.textContent("#scTable"), /Rétablir/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("barre « Exporter » : sous les chiffres, options gardées d'un calcul à l'autre, cachée sans plan", async () => {
    const page = await open();
    const order = await page.evaluate(() => {
      const r = document.getElementById("result");
      const kids = [...r.children];
      return {
        bar: kids.indexOf(document.getElementById("exportBar")),
        summary: kids.indexOf(r.querySelector(".summary")),
        sheet: kids.indexOf(r.querySelector(".sheet"))
      };
    });
    assert.ok(order.summary < order.bar && order.bar < order.sheet, JSON.stringify(order));
    for (const id of ["#dlBoard", "#dlNumbers", "#dlNames", "#dlPdfLayers"])
      assert.equal(await page.isVisible(`#exportBar ${id}`), true, id);
    await page.check("#dlNumbers");
    await page.fill(qty(0), "3");
    await idle(page);
    assert.equal(await page.isChecked("#dlNumbers"), true, "case gardée après un nouveau calcul");
    assert.equal(await page.locator("#exportBar").count(), 1);
    // l'option agit toujours sur le plan : calque « Numéros » dans le SVG exporté
    const [download] = await Promise.all([page.waitForEvent("download"), page.click('[data-dl="svg"][data-s="0"]')]);
    const svg = await readFile(await download.path(), "utf8");
    assert.match(svg, /Num/);
    // plus aucune pièce : pas de plan, pas de barre
    await page.click("#btnAll");
    await idle(page);
    assert.equal(await page.isVisible("#exportBar"), false);
    await page.click("#btnAll");
    await idle(page);
    assert.equal(await page.isVisible("#exportBar"), true);
    // ⌘P (tout le plan en PDF) passe toujours par le bouton de la barre
    assert.equal(await page.locator('#result [data-dl="pdfall"]').count(), 1);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("explications : chaque « ? » ouvre et ferme la sienne sur place ; avertissements toujours visibles", async () => {
    const page = await open();
    const tabs = { tabNest: [], tabMill: [], tabLaser: [], tabCost: [], tabMaterials: [] };
    for (const tab of Object.keys(tabs)) {
      await page.click("#" + tab);
      const ids = await page.$$eval(".xp-btn", (b) =>
        b.filter((x) => x.offsetParent).map((x) => x.getAttribute("aria-controls"))
      );
      tabs[tab] = ids;
      for (const id of ids) {
        const button = `.xp-btn[aria-controls="${id}"]`;
        assert.equal(await page.isVisible("#" + id), false, `${id} fermée au départ`);
        assert.equal(await page.getAttribute(button, "aria-expanded"), "false");
        await page.click(button);
        assert.equal(await page.isVisible("#" + id), true, `${id} ouverte`);
        assert.equal(await page.getAttribute(button, "aria-expanded"), "true");
        assert.ok((await page.textContent("#" + id)).trim().length > 10, `${id} a un texte`);
        await page.click(button);
        assert.equal(await page.isVisible("#" + id), false, `${id} refermée`);
      }
    }
    assert.ok(tabs.tabNest.length >= 7, tabs.tabNest.join());
    assert.ok(tabs.tabMill.includes("millSpindleHint") && tabs.tabCost.includes("xpCostLast"));
    // un « ? » dans un libellé n'agit pas sur le champ
    await page.click("#tabNest");
    await page.click('.xp-btn[aria-controls="xpCuts"]');
    assert.equal(await page.inputValue("#cutSel"), "");
    // ouverte, elle le reste quand le plan est refait (note du temps de découpe)
    await page.click('.xp-btn[aria-controls="xpTime"]');
    await page.fill(qty(0), "3");
    await idle(page);
    assert.equal(await page.isVisible("#xpTime"), true);
    // consignes et avertissements, eux, ne sont jamais cachés
    assert.equal(await page.isVisible('[data-i18n="file.unitsHint"]'), true);
    await page.click("#tabMill");
    assert.equal(await page.isVisible('[data-i18n="mill.prudent"]'), true);
    await page.click("#tabLaser");
    assert.equal(await page.isVisible('[data-i18n="lz.prudent"]'), true);
    // autre langue : le libellé du « ? » suit
    await page.click("#btnSettings");
    await page.selectOption("#langSel", "en");
    await page.click("#btnCloseSet");
    assert.equal(await page.getAttribute('.xp-btn[aria-controls="xpCuts"]', "aria-label"), "Show the explanation");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("espace et marge sous le minimum de la fraise : bord orange, qui part avec la bonne valeur", async () => {
    const page = await open();
    const under = (id) => page.evaluate((x) => document.getElementById(x).classList.contains("under-min"), id);
    // fraise Ø 6 : espace minimal 13, marge minimale 7 ; l'exemple a 2 et 5
    assert.equal(await under("sG"), true);
    assert.equal(await under("sM"), true);
    // une ligne sous chaque champ dit pourquoi, et les deux champs restent alignés
    assert.equal(await page.textContent("#sGUnder"), "Trop juste pour la fraise (13 mm min.)");
    assert.equal(await page.textContent("#sMUnder"), "Trop juste pour la fraise (7 mm min.)");
    assert.equal((await page.locator("#sG").boundingBox()).y, (await page.locator("#sM").boundingBox()).y);
    await page.click("#btnGapFromTool");
    await page.click("#btnMarginFromTool");
    assert.equal(await under("sG"), false);
    assert.equal(await under("sM"), false);
    assert.equal(await page.isVisible("#sGUnder"), false);
    assert.equal(await page.isVisible("#sMUnder"), false);
    await page.fill("#sG", "12.9");
    assert.equal(await page.isVisible("#sGUnder"), true);
    assert.equal(await under("sG"), true);
    await page.fill("#sG", "13");
    assert.equal(await under("sG"), false);
    // fraise plus fine dans l'onglet Fraisage : 2 mm redevient assez
    await page.fill("#sG", "2");
    await page.click("#tabMill");
    await page.fill("#millDiameter", "0.5");
    await page.click("#tabNest");
    assert.equal(await under("sG"), false);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("chute partout : en-tête de chaque panneau = 100 − matière utilisée, comme la case du haut", async () => {
    const page = await open();
    const card = parseFloat((await page.$$eval(".stat .v", (v) => v[2].innerText)).replace(",", "."));
    const head = await page.textContent(".sheet h3 small");
    assert.match(head, /chute matière : [\d,]+ %/);
    assert.doesNotMatch(head, /utilisée/);
    const sheetWaste = parseFloat(head.split(":").pop().replace(",", "."));
    assert.ok(Math.abs(sheetWaste - card) < 0.11, `${sheetWaste} / ${card}`);
    // plusieurs panneaux : chacun la sienne, toutes entre 0 et 100
    await page.fill(qty(0), "8");
    await idle(page);
    const all = await page.$$eval(".sheet h3 small", (v) =>
      v.map((x) => parseFloat(x.innerText.split(":").pop().replace(",", ".")))
    );
    assert.ok(all.length > 1 && all.every((w) => w >= 0 && w <= 100), all.join());
    await page.context().close();
  });

  test("rappels : matière du projet en tête de Fraisage, « Saisir le prix → » dans Coût", async () => {
    const page = await open();
    await page.click("#tabMill");
    assert.equal(await page.textContent("#millProjectText"), "Matière du projet : aucune");
    // une matière de la bibliothèque, sans prix
    await page.click("#tabMaterials");
    await page.click("#btnLibNew");
    await page.fill("#libName", "MDF");
    await page.selectOption("#libMill", "mdf");
    await page.fill("#libThickness", "18");
    await page.fill("#libL", "2440");
    await page.fill("#libW", "1220");
    await page.click("#libForm [type=submit]");
    await page.click("#tabNest");
    await page.selectOption("#nestMaterial", { index: 1 });
    await idle(page);
    await page.click("#tabMill");
    assert.match(await page.textContent("#millProjectText"), /Matière du projet : MDF 18 mm/);
    // « Changer dans Imbrication » : retour à l'onglet, sur le choix de la matière
    await page.click("#millProjectGo");
    assert.equal(await page.isVisible("#pageNest"), true);
    assert.equal(await page.evaluate(() => document.activeElement.id), "nestMaterial");
    // Coût : prix manquant de la matière → sa fiche s'ouvre dans Matières
    await page.click("#tabCost");
    await page.click("[data-goto-price]");
    assert.equal(await page.isVisible("#pageMaterials"), true);
    assert.equal(await page.isVisible("#libFormBox"), true);
    assert.equal(await page.inputValue("#libName"), "MDF");
    // prix saisi à la main : le lien va au premier prix vide
    await page.click("#tabCost");
    await page.selectOption("#costMaterial", "");
    await page.click("[data-goto-price]");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.size != null), true);
    await page.fill("#costPanels input[data-size]", "30");
    assert.equal(await page.locator("[data-goto-price]").count(), 0, "plus de prix manquant");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("guide : fiche « Saisie rapide » dans Imbrication ; « Me montrer » désigne la liste des pièces", async () => {
    const page = await open();
    await page.click("#btnGuide");
    await page.fill("#guideSearch", "Saisie rapide");
    await page.click(".guide-item");
    assert.equal(await page.textContent("#guideTopicTitle"), "Saisie rapide");
    assert.equal(await page.locator(".guide-steps li").count(), 4);
    assert.match(await page.textContent("#guide"), /600-2\*5/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("cartouche : « Fonctionne · Sur ton appareil, hors ligne » ; NESTOR ouvre « Qu’est-ce que Nestor ? »", async () => {
    const page = await open();
    const text = await page.textContent(".cartouche");
    assert.match(text, /Fonctionne\s*Sur ton appareil, hors ligne/);
    assert.doesNotMatch(text, /Alimenté|Claude/);
    // rien de coupé dans la case
    assert.ok(
      await page.$eval(
        '.cartouche [data-i18n="cart.runsValue"]',
        (s) => s.parentElement.scrollWidth <= s.parentElement.clientWidth + 1
      )
    );
    await page.click(".cart-name");
    assert.equal(await page.isVisible("#guide"), true);
    assert.equal(await page.textContent("#guideTopicTitle"), "Qu’est-ce que Nestor ?");
    const sheet = await page.textContent("#guide");
    for (const words of [
      "sur ton appareil",
      "sans connexion",
      "Pas d’IA dedans",
      "Claude",
      "fabmanager",
      "Tes données"
    ])
      assert.ok(sheet.includes(words), words);
    // au clavier aussi
    await page.keyboard.press("Escape");
    await page.focus(".cart-name");
    await page.keyboard.press("Enter");
    assert.equal(await page.isVisible("#guide"), true);
    // en anglais
    await page.keyboard.press("Escape");
    await page.click("#btnSettings");
    await page.selectOption("#langSel", "en");
    await page.click("#btnCloseSet");
    assert.match(await page.textContent(".cartouche"), /Runs\s*On your device, offline/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("Partager Nestor : adresse, copier, liens prêts, QR code, autre langue", async () => {
    const page = await open();
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.click("#btnSettings");
    assert.equal(await page.inputValue("#shareUrl"), "https://nestor.rophistudio.fr/");
    await page.click("#shareCopy");
    await page.waitForFunction(() => document.getElementById("shareMsg").textContent === "Copié !");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "https://nestor.rophistudio.fr/");
    const href = (id) => page.getAttribute("#share-" + id, "href");
    const message =
      "Nestor – imbrication de pièces sur panneaux, fichiers CNC, laser et scie. Gratuit, sur ton appareil, hors ligne : https://nestor.rophistudio.fr/";
    assert.equal(await href("mail"), "mailto:?subject=Nestor&body=" + encodeURIComponent(message));
    assert.equal(await href("whatsapp"), "https://wa.me/?text=" + encodeURIComponent(message));
    assert.equal(await href("sms"), "sms:?&body=" + encodeURIComponent(message));
    assert.match(
      await href("telegram"),
      /^https:\/\/t\.me\/share\/url\?url=https%3A%2F%2Fnestor\.rophistudio\.fr%2F&text=Nestor/
    );
    assert.equal(
      await href("messenger"),
      "fb-messenger://share/?link=" + encodeURIComponent("https://nestor.rophistudio.fr/")
    );
    // Messenger : seulement sur écran tactile ; menu de l'appareil : seulement s'il existe
    assert.equal(await page.isVisible("#share-messenger"), false);
    assert.equal(
      await page.isVisible("#shareNative"),
      await page.evaluate(() => typeof navigator.share === "function")
    );
    // QR code : celui de l'adresse, vérifié par ailleurs avec un lecteur
    assert.equal(await page.locator("#shareQr svg").count(), 1);
    assert.match(await page.getAttribute("#shareQr svg", "viewBox"), /0 0 37 37/);
    // presse-papiers refusé : l'adresse est sélectionnée, prête à copier
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("refusé"));
    });
    await page.click("#shareCopy");
    await page.waitForFunction(() => /Sélectionne/.test(document.getElementById("shareMsg").textContent));
    assert.equal(await page.evaluate(() => document.activeElement.id), "shareUrl");
    assert.deepEqual(
      await page.evaluate(() => [document.activeElement.selectionStart, document.activeElement.selectionEnd]),
      [0, 30],
      "toute l'adresse sélectionnée"
    );
    // en anglais
    await page.selectOption("#langSel", "en");
    await page.waitForFunction(() => /Free%2C%20on%20your%20device/.test(document.getElementById("share-mail").href));
    assert.match(decodeURIComponent(await href("mail")), /Free, on your device, offline: https:/);
    assert.equal(await page.textContent(".share h2"), "Share Nestor");
    assert.deepEqual(page.errors, []);
    await page.context().close();
    // téléphone : Messenger apparaît, la partie tient sur l'écran
    const ctx = await browser.newContext({
      locale: "fr-FR",
      viewport: { width: 390, height: 800 },
      hasTouch: true,
      isMobile: true,
      serviceWorkers: "block"
    });
    const phone = await ctx.newPage();
    await phone.goto(base);
    await phone.waitForSelector(".sheet", { timeout: 20000 });
    await phone.click("#btnSettings");
    await phone.locator(".share").scrollIntoViewIfNeeded();
    assert.equal(await phone.isVisible("#share-messenger"), true);
    assert.ok(
      await phone.evaluate(
        () => document.querySelector(".share").scrollWidth <= document.querySelector(".share").clientWidth + 1
      )
    );
    await ctx.close();
  });
});
