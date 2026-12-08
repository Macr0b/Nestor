/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Mises à jour : service worker, bandeau « nouvelle version disponible », vérification manuelle. */

import { translate } from "../i18n/i18n.js";
import { byId } from "../util/dom.js";
import { host } from "../util/host.js";
import { APP_VERSION } from "../version.js";

let swRegistration = null;

function showUpdateBanner() {
  byId("updBanner").hidden = false;
}

/* Le service worker d'une nouvelle version prend la main tout seul dès qu'il est prêt (voir sw.js). La page, elle,
   n'est jamais rechargée en plein travail : si la version qui vient de prendre la main n'est pas celle de la page,
   on affiche le bandeau, et « Mettre à jour » recharge. Avant, le bandeau attendait un service worker « en attente »
   qu'on réveillait par message : sur certains navigateurs le réveil ne se faisait pas et le bandeau revenait sans fin. */
function versionMessage(e) {
  if (e.data && e.data.type === "version" && e.data.version !== APP_VERSION) showUpdateBanner();
}

function askControllerVersion() {
  var c = navigator.serviceWorker.controller;
  if (c) c.postMessage("version");
}

export function bindUpdates() {
  if (host && host.noInstall) {
    byId("updGrp").hidden = true;
  } else if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.addEventListener("message", versionMessage);
    navigator.serviceWorker.addEventListener("controllerchange", askControllerVersion);
    navigator.serviceWorker
      .register("sw.js")
      .then(function (r) {
        swRegistration = r;
        // reste d'une ancienne version : un service worker resté « en attente » est libéré tout de suite
        if (r.waiting) r.waiting.postMessage("skipWaiting");
        r.update().catch(function () {});
      })
      .catch(function () {});
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && swRegistration) swRegistration.update().catch(function () {});
    });
  }
  byId("btnUpdate").addEventListener("click", function () {
    location.reload();
  });
  byId("btnCheck").addEventListener("click", function () {
    var m = byId("checkMsg");
    if (!("serviceWorker" in navigator)) {
      m.textContent = translate("upd.unavailable");
      return;
    }
    if (!navigator.onLine) {
      m.textContent = translate("upd.offline");
      return;
    }
    m.textContent = translate("upd.checking");
    (swRegistration ? Promise.resolve(swRegistration) : navigator.serviceWorker.getRegistration())
      .then(function (r) {
        if (!r) {
          m.textContent = translate("upd.unavailable");
          return;
        }
        if (!swRegistration) swRegistration = r;
        return r.update().then(function () {
          setTimeout(function () {
            if (r.waiting || r.installing || !byId("updBanner").hidden) m.textContent = translate("upd.found");
            else m.textContent = translate("upd.latest");
          }, 1500);
        });
      })
      .catch(function () {
        m.textContent = translate("upd.offline");
      });
  });
}
