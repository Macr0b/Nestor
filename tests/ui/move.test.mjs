/* Déménagement vers la nouvelle adresse : l'ancienne sert toujours l'appli (une appli installée là se met donc à
   jour et garde ses données), qui y dit « Nestor a déménagé » et emporte les données à la nouvelle en un clic.
   Les deux adresses sont servies ici en local, en HTTPS (certificat de test fait à la volée par openssl, jeté
   ensuite), et le navigateur les fait pointer sur ces serveurs (--host-resolver-rules). L'ancienne adresse
   sert l'appli sous /Nestor/, la nouvelle à la racine. */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:https";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { createRequire } from "node:module";
import { ROOT } from "../helpers.mjs";

let chromium = null;
try {
  chromium = createRequire(import.meta.url)("playwright").chromium;
} catch {
  /* Playwright absent : tests sautés */
}
let openssl = true;
try {
  execFileSync("openssl", ["version"], { stdio: "ignore" });
} catch {
  openssl = false;
}
const skip = !chromium ? "Playwright non installé" : !openssl ? "openssl absent" : false;

const OLD = "https://macr0b.github.io/Nestor/",
  NEW = "https://nestor.rophistudio.fr/";
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2"
};

let oldServer, newServer, browser, certDir;

function handler(prefix) {
  return async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, "https://x").pathname);
    if (prefix) {
      if (!path.startsWith(prefix)) {
        res.writeHead(404);
        return res.end();
      }
      path = "/" + path.slice(prefix.length);
    } else if (path === "/index.html") {
      // comme Cloudflare Pages : « index.html » est renvoyé vers « / »
      res.writeHead(308, { Location: "/" });
      return res.end();
    }
    if (path.endsWith("/")) path += "index.html";
    try {
      const body = await readFile(join(ROOT, path));
      res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  };
}

before(async () => {
  if (skip) return;
  // certificat pour les deux adresses, valable un jour, gardé le temps des tests
  certDir = await mkdtemp(join(tmpdir(), "nestor-move-"));
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=nestor-test",
      "-addext",
      "subjectAltName=DNS:macr0b.github.io,DNS:nestor.rophistudio.fr",
      "-keyout",
      join(certDir, "key.pem"),
      "-out",
      join(certDir, "cert.pem")
    ],
    { stdio: "ignore" }
  );
  const tls = { key: await readFile(join(certDir, "key.pem")), cert: await readFile(join(certDir, "cert.pem")) };
  oldServer = createServer(tls, handler("/Nestor/"));
  newServer = createServer(tls, handler(null));
  await new Promise((ok) => oldServer.listen(0, "127.0.0.1", ok));
  await new Promise((ok) => newServer.listen(0, "127.0.0.1", ok));
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  browser = await chromium.launch({
    args: [
      `--host-resolver-rules=MAP macr0b.github.io:443 127.0.0.1:${oldServer.address().port}, MAP nestor.rophistudio.fr:443 127.0.0.1:${newServer.address().port}`,
      "--ignore-certificate-errors"
    ],
    // un proxy éventuel est contourné pour ces deux adresses, servies en local
    proxy: proxy ? { server: proxy, bypass: "macr0b.github.io,nestor.rophistudio.fr" } : undefined
  });
});
after(async () => {
  await browser?.close();
  oldServer?.close();
  newServer?.close();
  if (certDir) await rm(certDir, { recursive: true, force: true });
});

async function context() {
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    locale: "fr-FR",
    viewport: { width: 1280, height: 900 }
  });
  // compteur d'exports : pas de réseau
  await ctx.route("https://stats.nestor.rophistudio.fr/**", (route) => route.fulfill({ status: 204, body: "" }));
  return ctx;
}

/** Appli ouverte à l'ancienne adresse, service worker en place, langue anglaise choisie (réglage à emporter). */
async function installedOldApp(ctx) {
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.goto(OLD);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
  await page.waitForSelector(".sheet", { timeout: 20000 });
  await page.click("#btnSettings");
  await page.selectOption("#langSel", "en");
  await page.click("#btnCloseSet");
  return page;
}

describe("déménagement", { skip }, () => {
  test("à la nouvelle adresse : pas de bandeau", async () => {
    const ctx = await context();
    const page = await ctx.newPage();
    page.errors = [];
    page.on("pageerror", (e) => page.errors.push(e.message));
    await page.goto(NEW);
    await page.waitForSelector(".sheet", { timeout: 20000 });
    await page.waitForTimeout(800);
    assert.equal(await page.isVisible("#moveBanner"), false);
    assert.deepEqual(page.errors, []);
    await ctx.close();
  });

  test("nouvelle adresse installée : marche hors ligne, même si « index.html » y renvoie vers « / »", async () => {
    const ctx = await context();
    const page = await ctx.newPage();
    page.errors = [];
    page.on("pageerror", (e) => page.errors.push(e.message));
    await page.goto(NEW);
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
    await page.waitForSelector(".sheet", { timeout: 20000 });
    // installation finie (tout le cache rempli)
    await page.waitForFunction(
      async () => (await caches.keys()).length > 0 && (await navigator.serviceWorker.ready).active
    );
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector(".sheet", { timeout: 20000 });
    assert.ok((await page.evaluate(() => document.styleSheets.length)) > 5, "styles chargés");
    assert.deepEqual(page.errors, []);
    await ctx.close();
  });

  test("à l'ancienne : l'appli marche avec ses données, dit le déménagement et les emporte en un clic", async () => {
    const ctx = await context();
    const page = await installedOldApp(ctx);
    await page.reload();
    await page.waitForSelector(".sheet", { timeout: 20000 });
    assert.equal(page.url(), OLD);
    await page.waitForSelector("#moveBanner:not([hidden])", { timeout: 10000 });
    assert.match(await page.textContent("#moveText"), /moved to nestor\.rophistudio\.fr/);
    // l'appli de l'ancienne adresse marche toujours, avec son réglage
    assert.equal(await page.evaluate(() => document.documentElement.lang), "en");
    const [fresh] = await Promise.all([ctx.waitForEvent("page"), page.click("#moveGo")]);
    await fresh.waitForLoadState();
    assert.equal(new URL(fresh.url()).origin, "https://nestor.rophistudio.fr");
    // la nouvelle adresse montre ce qui arrive, et demande avant d'ajouter
    await fresh.waitForSelector("#profPreview:not([hidden])", { timeout: 15000 });
    assert.equal(new URL(fresh.url()).hash, "", "l'adresse est nettoyée");
    assert.match(await fresh.textContent("#profName"), /ancienne adresse/);
    // ici encore vierge : tout reprendre, réglages compris, en un seul clic
    assert.equal(await fresh.isChecked('#profPreview [value="replace"]'), true);
    await page.waitForFunction(() => /C’est fait|Done/.test(document.getElementById("moveText").textContent));
    assert.equal(await page.isVisible("#moveOpen"), true);
    assert.equal(await page.getAttribute("#moveOpen", "href"), NEW);
    // « Ajouter » : la nouvelle adresse relit tout, avec le réglage emporté
    await Promise.all([fresh.waitForNavigation(), fresh.click("#profApply")]);
    await fresh.waitForSelector(".sheet", { timeout: 20000 });
    assert.equal(await fresh.evaluate(() => document.documentElement.lang), "en");
    assert.deepEqual(page.errors, []);
    await ctx.close();
  });

  test("la nouvelle adresse a déjà ses propres projets : « Ajouter » est proposé, rien n'est remplacé d'office", async () => {
    const ctx = await context();
    // un projet déjà enregistré à la nouvelle adresse
    const there = await ctx.newPage();
    await there.goto(NEW);
    await there.waitForSelector(".sheet", { timeout: 20000 });
    await there.evaluate(async () => {
      const store = await import("./src/project/projects-store.js");
      await store.storeProject({ id: store.newProjectId(), name: "Déjà là", savedAt: 1 }, { name: "Déjà là" });
    });
    await there.close();
    const page = await installedOldApp(ctx);
    await page.reload();
    await page.waitForSelector("#moveBanner:not([hidden])", { timeout: 15000 });
    const [fresh] = await Promise.all([ctx.waitForEvent("page"), page.click("#moveGo")]);
    await fresh.waitForSelector("#profPreview:not([hidden])", { timeout: 15000 });
    assert.equal(await fresh.isChecked('#profPreview [value="add"]'), true);
    await ctx.close();
  });

  test("nouvelle fenêtre impossible (fenêtre bloquée) : proposer d'enregistrer le profil en fichier", async () => {
    const ctx = await context();
    const page = await installedOldApp(ctx);
    await page.reload();
    await page.waitForSelector("#moveBanner:not([hidden])", { timeout: 15000 });
    await page.evaluate(() => {
      window.open = () => null;
    });
    await page.click("#moveGo");
    await page.waitForSelector("#moveSave:not([hidden])", { timeout: 10000 });
    assert.match(await page.textContent("#moveText"), /did not answer|n’a pas répondu/);
    assert.equal(await page.isVisible("#moveOpen"), true);
    await ctx.close();
  });

  test("la nouvelle adresse n'accepte que l'ancienne : un message d'ailleurs est ignoré", async () => {
    const ctx = await context();
    const page = await ctx.newPage();
    // ouverte par une page d'ailleurs, avec #transfert
    await page.goto(NEW);
    await page.waitForSelector(".sheet", { timeout: 20000 });
    const opened = await Promise.all([
      ctx.waitForEvent("page"),
      page.evaluate((url) => window.open(url + "#transfert", "_blank"), NEW)
    ]);
    const fresh = opened[0];
    await fresh.waitForSelector(".sheet", { timeout: 20000 });
    // la page qui l'a ouverte n'est pas l'ancienne adresse : un faux profil envoyé n'ouvre rien
    await fresh.evaluate(() =>
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: location.origin,
          source: window.opener,
          data: { type: "nestor-profile", text: "{}" }
        })
      )
    );
    await fresh.waitForTimeout(500);
    assert.equal(await fresh.isVisible("#profPreview"), false);
    await ctx.close();
  });
});
