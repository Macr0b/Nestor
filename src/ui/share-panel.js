/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Réglages › Partager Nestor : l'adresse à copier, le menu de partage de l'appareil, des liens tout prêts
   (e-mail, WhatsApp, SMS, Messenger, Telegram) et un QR code à scanner, fait sur place (hors ligne). */

import { APP_URL } from "../app-url.js";
import { translate } from "../i18n/i18n.js";
import { byId } from "../util/dom.js";
import { qrSvg } from "../util/qr-code.js";

function message() {
  return translate("share.message", { url: APP_URL });
}

/* Liens de partage, avec le message déjà écrit. */
export function shareLinks(text, url) {
  const t = encodeURIComponent(text),
    u = encodeURIComponent(url);
  return {
    mail: "mailto:?subject=" + encodeURIComponent("Nestor") + "&body=" + t,
    whatsapp: "https://wa.me/?text=" + t,
    sms: "sms:?&body=" + t,
    messenger: "fb-messenger://share/?link=" + u,
    telegram: "https://t.me/share/url?url=" + u + "&text=" + encodeURIComponent(text.replace(url, "").trim())
  };
}

/* Remplit la partie (à l'ouverture des Réglages et au changement de langue). */
export function renderSharePanel() {
  const links = shareLinks(message(), APP_URL);
  byId("shareUrl").value = APP_URL;
  Object.keys(links).forEach(function (k) {
    byId("share-" + k).href = links[k];
  });
  byId("shareQr").innerHTML = qrSvg(APP_URL, translate("share.qrLabel"));
  byId("shareMsg").textContent = "";
  // menu de partage de l'appareil : seulement s'il existe
  byId("shareNative").hidden = typeof navigator.share !== "function";
  // Messenger n'a de lien de partage que dans son appli : sur téléphone ou tablette
  byId("share-messenger").hidden = !(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
}

async function copyAddress() {
  const field = byId("shareUrl"),
    msg = byId("shareMsg");
  try {
    await navigator.clipboard.writeText(APP_URL);
    msg.textContent = translate("share.copied");
  } catch (e) {
    // presse-papiers refusé (cadre, ancien navigateur) : l'adresse est sélectionnée, prête à copier
    field.focus();
    field.select();
    msg.textContent = translate("share.copyFail");
  }
}

export function bindSharePanel() {
  byId("shareCopy").addEventListener("click", copyAddress);
  byId("shareUrl").addEventListener("focus", function (e) {
    e.target.select();
  });
  byId("shareNative").addEventListener("click", function () {
    navigator.share({ title: "Nestor", text: message().replace(APP_URL, "").trim(), url: APP_URL }).catch(function () {
      /* partage annulé : rien à faire */
    });
  });
}
