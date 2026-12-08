/* Mises à jour : le bandeau « Nouvelle version disponible » ne revient plus sans fin.
   Un petit serveur sert l'appli et peut changer sw.js à la volée (nouvelle version, autre numéro, ou un ancien
   service worker « bloqué » qui reste en attente et ignore le réveil, comme celui qui faisait boucler le bandeau). */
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

// ce que le serveur met dans sw.js : un repère (change les octets), un autre numéro de version, ou l'ancien
// comportement bloqué (pas de prise de main automatique, réveil par message ignoré)
const sw = { tag: "1", version: "", stuck: false };

function swSource(text) {
  let t = text + "\n// " + sw.tag;
  if (sw.version) t = t.replace(/const VERSION = "[^"]+"/, `const VERSION = "${sw.version}"`);
  if (sw.stuck) {
    t = t.replace(".then(() => self.skipWaiting())", "");
    t = t.replace('if (e.data === "skipWaiting") self.skipWaiting();', "");
  }
  return t;
}

let server, base, browser;

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path.endsWith("/")) path += "index.html";
    try {
      let body = await readFile(join(ROOT, path));
      if (path === "/sw.js") body = swSource(body.toString());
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

/** Ouvre l'appli dans un profil neuf et attend que le service worker contrôle la page. */
async function open() {
  const ctx = await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.loads = 0;
  page.on("load", () => page.loads++);
  await page.goto(base);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
  return page;
}

function swState(page) {
  return page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    return { waiting: !!r.waiting, installing: !!r.installing, banner: !document.getElementById("updBanner").hidden };
  });
}

/** Attend que l'état du service worker vérifie la condition (interrogé toutes les 200 ms, une minute au plus). */
async function waitSw(page, ok, what) {
  const end = Date.now() + 60000;
  for (;;) {
    const st = await swState(page);
    if (ok(st)) return st;
    if (Date.now() > end) throw new Error("service worker jamais " + what + " : " + JSON.stringify(st));
    await page.waitForTimeout(200);
  }
}

/** Attend que plus aucun service worker ne soit en cours d'installation ni en attente. */
function settled(page) {
  return waitSw(page, (st) => !st.installing && !st.waiting, "posé");
}

function checkForUpdate(page) {
  return page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
}

function controllerVersion(page) {
  return page.evaluate(
    () =>
      new Promise((res) => {
        navigator.serviceWorker.addEventListener("message", (e) => res(e.data.version), { once: true });
        navigator.serviceWorker.controller.postMessage("version");
      })
  );
}

describe("mises à jour", { skip }, () => {
  test("première visite : ni bandeau ni rechargement", async () => {
    Object.assign(sw, { tag: "first", version: "", stuck: false });
    const page = await open();
    await settled(page);
    assert.deepEqual(await swState(page), { waiting: false, installing: false, banner: false });
    assert.equal(page.loads, 1);
    await page.context().close();
  });

  test("même version republiée : prise de main discrète, page jamais rechargée", async () => {
    Object.assign(sw, { tag: "same-a", version: "", stuck: false });
    const page = await open();
    sw.tag = "same-b";
    await checkForUpdate(page);
    await settled(page);
    assert.equal((await swState(page)).banner, false);
    assert.equal(page.loads, 1);
    await page.context().close();
  });

  test("autre version : bandeau sans rechargement, puis « Mettre à jour » recharge et le bandeau s'en va", async () => {
    Object.assign(sw, { tag: "next-a", version: "", stuck: false });
    const page = await open();
    Object.assign(sw, { tag: "next-b", version: "99.0.0" });
    await checkForUpdate(page);
    await page.waitForSelector("#updBanner:not([hidden])", { timeout: 60000 });
    assert.equal(page.loads, 1, "pas de rechargement en plein travail");
    assert.equal(await controllerVersion(page), "99.0.0", "la nouvelle version a pris la main seule");
    assert.equal((await swState(page)).waiting, false);
    await page.click("#btnUpdate");
    await page.waitForFunction(() => document.readyState === "complete" && navigator.serviceWorker.controller);
    await page.waitForTimeout(500);
    assert.equal(page.loads, 2);
    assert.equal((await swState(page)).banner, false);
    await page.context().close();
  });

  test("ancien service worker bloqué en attente (réveil ignoré) : la version suivante répare tout", async () => {
    Object.assign(sw, { tag: "stuck-a", version: "", stuck: true });
    const page = await open();
    sw.tag = "stuck-b";
    await checkForUpdate(page);
    await waitSw(page, (st) => st.waiting && !st.installing, "en attente");
    // l'ancien blocage : recharger ne change rien, le worker reste en attente
    await page.reload();
    assert.equal((await swState(page)).waiting, true);
    // nouvelle version publiée avec le correctif
    Object.assign(sw, { tag: "stuck-c", stuck: false });
    await page.reload();
    await settled(page);
    assert.deepEqual(await swState(page), { waiting: false, installing: false, banner: false });
    await page.reload();
    await settled(page);
    assert.equal((await swState(page)).banner, false, "le bandeau ne revient pas");
    await page.context().close();
  });

  test("Vérifier maintenant : « à jour », puis nouvelle version trouvée avec le bandeau", async () => {
    Object.assign(sw, { tag: "check-a", version: "", stuck: false });
    const page = await open();
    await settled(page);
    await page.evaluate(() => document.getElementById("btnCheck").click());
    await page.waitForFunction(() => /à jour/.test(document.getElementById("checkMsg").textContent), null, {
      timeout: 10000
    });
    Object.assign(sw, { tag: "check-b", version: "99.0.0" });
    await page.evaluate(() => document.getElementById("btnCheck").click());
    await page.waitForFunction(() => /prête/.test(document.getElementById("checkMsg").textContent), null, {
      timeout: 10000
    });
    await page.waitForSelector("#updBanner:not([hidden])", { timeout: 60000 });
    await page.context().close();
  });
});
