// Derniers exports et raccourci du navigateur pour ouvrir ses téléchargements. Lancement : npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { addRecent, cleanRecent, downloadsShortcut, timeAgo, RECENT_MAX } from "../../src/export/recent-exports.js";

const MAC = "MacIntel",
  WIN = "Win32",
  LINUX = "Linux x86_64";
const UA = {
  chrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0",
  firefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.7; rv:133.0) Gecko/20100101 Firefox/133.0",
  safari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15"
};

describe("derniers exports", () => {
  test("le plus récent en tête, le même nom remonte au lieu de se répéter, 5 au plus", () => {
    let list = [];
    for (let i = 1; i <= 7; i++) list = addRecent(list, `p-${i}.dxf`, i % 2 ? "downloads" : "folder", i);
    assert.equal(list.length, RECENT_MAX);
    assert.deepEqual(
      list.map((x) => x.name),
      ["p-7.dxf", "p-6.dxf", "p-5.dxf", "p-4.dxf", "p-3.dxf"]
    );
    list = addRecent(list, "p-4.dxf", "folder", 9);
    assert.deepEqual(list.map((x) => [x.name, x.where, x.at]).slice(0, 2), [
      ["p-4.dxf", "folder", 9],
      ["p-7.dxf", "downloads", 7]
    ]);
    assert.equal(list.length, RECENT_MAX);
    // rien d'ajouté : nom vide, lieu inconnu (partagé sur téléphone)
    assert.equal(addRecent(list, "", "folder", 1), list);
    assert.equal(addRecent(list, "x.pdf", "shared", 1), list);
  });

  test("liste relue : lignes abîmées écartées", () => {
    assert.deepEqual(cleanRecent("x"), []);
    assert.deepEqual(
      cleanRecent([
        { name: "a.dxf", where: "folder", at: 1 },
        { name: 3, where: "folder", at: 1 },
        { name: "b.dxf", where: "ailleurs", at: 1 },
        { name: "c.dxf", where: "downloads", at: "hier" },
        null,
        { name: "x".repeat(201), where: "folder", at: 1 },
        { name: "d.svg", where: "downloads", at: 2 }
      ]).map((x) => x.name),
      ["a.dxf", "d.svg"]
    );
  });

  test("raccourci des téléchargements selon le navigateur et le système", () => {
    assert.deepEqual(downloadsShortcut(UA.chrome, MAC), ["⌘", "⇧", "J"]);
    assert.deepEqual(
      downloadsShortcut(UA.chrome.replace("Macintosh; Intel Mac OS X 10_15_7", "Windows NT 10.0"), WIN),
      ["Ctrl", "J"]
    );
    assert.deepEqual(downloadsShortcut(UA.edge, WIN), ["Ctrl", "J"]);
    assert.deepEqual(downloadsShortcut(UA.edge.replace("Windows NT 10.0; Win64; x64", "Macintosh"), MAC), [
      "⌘",
      "⇧",
      "J"
    ]);
    assert.deepEqual(downloadsShortcut(UA.firefox, MAC), ["⌘", "J"]);
    assert.deepEqual(downloadsShortcut(UA.firefox.replace("Macintosh; Intel Mac OS X 14.7", "Windows NT 10.0"), WIN), [
      "Ctrl",
      "J"
    ]);
    assert.deepEqual(
      downloadsShortcut(UA.firefox.replace("Macintosh; Intel Mac OS X 14.7", "X11; Linux x86_64"), LINUX),
      ["Ctrl", "⇧", "Y"]
    );
    assert.deepEqual(downloadsShortcut(UA.safari, MAC), ["⌥", "⌘", "L"]);
    assert.deepEqual(downloadsShortcut("Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0 Safari/537.36", LINUX), [
      "Ctrl",
      "J"
    ]);
  });

  test("il y a combien de temps, dans la langue choisie", () => {
    const now = Date.UTC(2026, 11, 16, 12);
    assert.equal(timeAgo(now - 5000, now, "fr-FR"), "maintenant");
    assert.equal(timeAgo(now - 3 * 60000, now, "fr-FR"), "il y a 3 minutes");
    assert.equal(timeAgo(now - 2 * 3600000, now, "fr-FR"), "il y a 2 heures");
    assert.equal(timeAgo(now - 26 * 3600000, now, "fr-FR"), "hier");
    assert.equal(timeAgo(now - 3 * 60000, now, "en-US"), "3 minutes ago");
  });
});
