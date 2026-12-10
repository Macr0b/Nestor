/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Déménagement de Nestor vers sa nouvelle adresse.
   - À l'ancienne adresse : si elle renvoie maintenant ailleurs, l'appli (gardée en cache par sw.js) affiche
     « Nestor a déménagé » et propose d'emporter les données (profil, matières, projets) en un clic : la nouvelle
     adresse s'ouvre et les reçoit par message, puis demande confirmation avant de les ajouter.
   - À la nouvelle adresse (ouverte avec #transfert) : elle se signale à l'ancienne, reçoit le profil, et l'ouvre
     comme un fichier de profil (Ajouter / Tout remplacer).
   Si la nouvelle fenêtre ne répond pas (fenêtre séparée, bloquée), on propose d'enregistrer le profil en fichier. */

import { NEW_ORIGIN, NEW_URL, OLD_ORIGIN } from "../app-url.js";
import { translate } from "../i18n/i18n.js";
import { byId } from "../util/dom.js";
import { host } from "../util/host.js";

const WAIT_MS = 20000;

/* L'adresse de cette page renvoie-t-elle ailleurs ? (vrai seulement en ligne, et une fois le déménagement fait) */
async function hasMoved() {
  try {
    const r = await fetch("./index.html?moved-check=" + Date.now(), {
      redirect: "manual",
      cache: "no-store"
    });
    return r.type === "opaqueredirect" || (r.status >= 300 && r.status < 400);
  } catch (e) {
    return false;
  }
}

function showBanner(state) {
  const text = {
    ask: translate("move.text", { url: NEW_URL.replace(/^https:\/\//, "").replace(/\/$/, "") }),
    sending: translate("move.sending"),
    sent: translate("move.sent"),
    alone: translate("move.noLink")
  }[state];
  byId("moveText").textContent = text;
  byId("moveGo").hidden = state !== "ask";
  byId("moveOpen").hidden = state !== "sent" && state !== "alone";
  byId("moveOpen").href = NEW_URL;
  byId("moveSave").hidden = state !== "alone";
  byId("moveBanner").hidden = false;
}

/* Ancienne adresse : envoyer le profil à la nouvelle fenêtre. profileText : () => Promise<texte du profil>. */
async function sendProfile(profileText) {
  showBanner("sending");
  const text = await profileText();
  const target = window.open(NEW_URL + "#transfert", "_blank");
  let done = false;
  return new Promise(function (resolve) {
    const timer = setTimeout(function () {
      if (done) return;
      done = true;
      window.removeEventListener("message", onMessage);
      showBanner("alone");
      resolve(false);
    }, WAIT_MS);
    function onMessage(e) {
      if (e.origin !== NEW_ORIGIN || !e.data || !target || e.source !== target) return;
      if (e.data.type === "nestor-ready") target.postMessage({ type: "nestor-profile", text: text }, NEW_ORIGIN);
      else if (e.data.type === "nestor-received" && !done) {
        done = true;
        clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        showBanner("sent");
        resolve(true);
      }
    }
    window.addEventListener("message", onMessage);
    if (!target) {
      clearTimeout(timer);
      done = true;
      window.removeEventListener("message", onMessage);
      showBanner("alone");
      resolve(false);
    }
  });
}

/* Nouvelle adresse : recevoir le profil envoyé par l'ancienne. onProfile(texte) l'ouvre. */
function receiveProfile(onProfile) {
  if (location.hash !== "#transfert" || !window.opener) return false;
  history.replaceState(null, "", location.pathname + location.search);
  window.addEventListener("message", function onMessage(e) {
    if (e.origin !== OLD_ORIGIN || e.source !== window.opener || !e.data || e.data.type !== "nestor-profile") return;
    if (typeof e.data.text !== "string") return;
    window.removeEventListener("message", onMessage);
    e.source.postMessage({ type: "nestor-received" }, OLD_ORIGIN);
    onProfile(e.data.text);
  });
  window.opener.postMessage({ type: "nestor-ready" }, OLD_ORIGIN);
  return true;
}

/* Au démarrage. profileText : texte du profil de cet appareil ; saveProfile : l'enregistrer en fichier ;
   openReceived : ouvrir un profil reçu (texte). */
export function bindMoveNotice(profileText, saveProfile, openReceived) {
  if (host && host.noInstall) return;
  byId("moveGo").addEventListener("click", function () {
    sendProfile(profileText);
  });
  byId("moveSave").addEventListener("click", saveProfile);
  if (location.origin === NEW_ORIGIN) receiveProfile(openReceived);
  if (location.origin === OLD_ORIGIN)
    hasMoved().then(function (moved) {
      if (moved) showBanner("ask");
    });
}
