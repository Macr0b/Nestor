// Envoi du compteur d'exports depuis Nestor : message et conditions d'envoi. Lancement : npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  exportMessage,
  mayCount,
  readTotal,
  queueAdd,
  queueEntries,
  lateMessage,
  dayOf,
  EXPORT_KINDS,
  QUEUE_DAYS,
  QUEUE_MAX
} from "../../src/stats/export-stats.js";
import {
  readExportMessage,
  ALLOWED_ORIGINS,
  EXPORT_KINDS as COUNTED,
  LATE_DAYS,
  LATE_MAX,
  dayOf as serverDay
} from "../../stats/worker.js";

describe("Envoi du compteur d'exports", () => {
  test("le message ne contient que le format et la version, et le compteur l'accepte", () => {
    for (const kind of EXPORT_KINDS) {
      const text = exportMessage(kind, "1.9.9");
      assert.deepEqual(Object.keys(JSON.parse(text)), ["e", "f", "v"]);
      assert.deepEqual(readExportMessage(text), { kind, version: "1.9.9", day: null, n: 1 });
    }
    assert.equal(exportMessage("nestor", "1.9.9"), null);
  });

  test("Nestor et le compteur sont d'accord sur les formats et les sites officiels", () => {
    assert.deepEqual(EXPORT_KINDS, COUNTED);
    for (const origin of ALLOWED_ORIGINS) assert.equal(mayCount(origin, true, true), true);
  });

  test("total lu : seulement un entier positif", () => {
    assert.equal(readTotal({ n: 56 }), 56);
    assert.equal(readTotal({ n: 0 }), 0);
    for (const bad of [null, {}, { n: -1 }, { n: 1.5 }, { n: "56" }, { n: null }, []])
      assert.equal(readTotal(bad), null);
  });

  test("rien n'est envoyé ailleurs que sur le site officiel, ni si l'usager l'a coupé, ni hors ligne", () => {
    assert.equal(mayCount("https://macr0b.github.io", false, true), false);
    assert.equal(mayCount("https://macr0b.github.io", true, false), false);
    for (const origin of ["http://localhost:8080", "null", "https://claude.ai", "https://exemple.github.io"])
      assert.equal(mayCount(origin, true, true), false, origin);
  });
  test("hors connexion : la file garde jour, format et version avec un nombre, rien d'autre ; 500 au plus", () => {
    const q = {};
    queueAdd(q, "2026-12-14", "dxf", "1.10.16");
    queueAdd(q, "2026-12-14", "dxf", "1.10.16");
    queueAdd(q, "2026-12-14", "pdfall", "1.10.16");
    queueAdd(q, "2026-12-13", "dxf", "1.10.16");
    queueAdd(q, "2026-12-14", "nestor", "1.10.16");
    assert.deepEqual(q, { "2026-12-14|dxf|1.10.16": 2, "2026-12-14|pdfall|1.10.16": 1, "2026-12-13|dxf|1.10.16": 1 });
    const full = { "2026-12-14|svg|1.10.16": QUEUE_MAX - 1 };
    queueAdd(full, "2026-12-14", "dxf", "1.10.16");
    queueAdd(full, "2026-12-14", "dxf", "1.10.16");
    assert.deepEqual(
      full,
      { "2026-12-14|svg|1.10.16": QUEUE_MAX - 1, "2026-12-14|dxf|1.10.16": 1 },
      "pleine : plus rien"
    );
  });

  test("file envoyée : seulement des lignes bien formées des 30 derniers jours, et le compteur les accepte", () => {
    const now = new Date("2026-12-14T23:30:00Z");
    const entries = queueEntries(
      {
        "2026-12-14|dxf|1.10.16": 3,
        "2026-11-14|pdf|1.10.15": 1,
        "2026-11-13|pdf|1.10.15": 4,
        "2026-12-14|exe|1.10.16": 1,
        "2026-12-14|dxf|abc": 1,
        "pas une clé": 1,
        "2026-12-14|svg|1.10.16": 0,
        "2026-12-14|svg|1.10.15": "2",
        "2026-12-14|svg|1.10.14": QUEUE_MAX + 1
      },
      now
    );
    assert.deepEqual(
      entries.map((x) => x.key),
      ["2026-12-14|dxf|1.10.16", "2026-11-14|pdf|1.10.15"]
    );
    for (const entry of entries) {
      const text = lateMessage(entry);
      assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ["d", "e", "f", "n", "v"]);
      assert.deepEqual(readExportMessage(text, now), {
        kind: entry.kind,
        version: entry.version,
        day: entry.day,
        n: entry.n
      });
    }
    // même jour UTC, mêmes limites des deux côtés
    assert.equal(dayOf(now), serverDay(now));
    assert.deepEqual([QUEUE_DAYS, QUEUE_MAX], [LATE_DAYS, LATE_MAX]);
  });
});
