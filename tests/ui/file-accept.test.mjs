/* Téléphone ou tablette : reconnu d'après le navigateur (iPadOS se présente comme un Mac tactile). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { isMobileDevice, relaxFileTypes } from "../../src/ui/file-accept.js";

test("téléphones et tablettes reconnus, ordinateurs non", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile";
  const android = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_1) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15";
  assert.equal(isMobileDevice(iphone, "iPhone", 5), true);
  assert.equal(isMobileDevice(android, "Linux armv8l", 5), true);
  assert.equal(isMobileDevice(mac, "MacIntel", 5), true, "iPad (iPadOS se dit Mac, mais tactile)");
  assert.equal(isMobileDevice(mac, "MacIntel", 0), false, "Mac");
  assert.equal(isMobileDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Win32", 10), false, "PC à écran tactile");
});

test("sur ordinateur, rien n'est touché", () => {
  assert.equal(relaxFileTypes(null, false), 0);
});
