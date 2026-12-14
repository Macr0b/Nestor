/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Compteur anonyme d'exports : à chaque plan téléchargé, un message { e: "export", f: format, v: version } part vers
   le compteur de Nestor. Rien d'autre : ni fichier, ni pièce, ni nom de projet, ni cookie, ni identifiant.
   Seul le site officiel envoie (une copie installée ailleurs, ou la version dans Claude, n'envoie rien) ; l'envoi
   se coupe dans les Réglages ; l'export n'attend jamais le compteur. Le compteur : dossier stats/ du dépôt.
   Hors connexion, ou si l'envoi échoue : l'appareil note seulement « jour, format, version : nombre » et l'envoie
   au retour du réseau (au démarrage ou dès que la connexion revient), compté au jour de l'export. */

import { APP_VERSION } from "../version.js";

export const STATS_URL = "https://stats.nestor.rophistudio.fr/e";
export const OFFICIAL_ORIGINS = ["https://macr0b.github.io", "https://nestor.rophistudio.fr"];
export const EXPORT_KINDS = ["svg", "dxf", "pdf", "pdfall", "dxfall"];

const STATS_KEY = "nestor.stats";
const QUEUE_KEY = "nestor.statsQueue";
// en attente : 30 jours au plus (le compteur refuse au-delà), 500 exports au plus
export const QUEUE_DAYS = 30;
export const QUEUE_MAX = 500;

/* Texte du message, ou null si le format n'est pas un export du plan. */
export function exportMessage(kind, version) {
  if (!EXPORT_KINDS.includes(kind)) return null;
  return JSON.stringify({ e: "export", f: kind, v: version });
}

/* On envoie seulement depuis le site officiel, si l'usager ne l'a pas coupé, et si l'appareil est en ligne. */
export function mayCount(origin, enabled, online) {
  return OFFICIAL_ORIGINS.includes(origin) && enabled && online !== false;
}

export function statsEnabled() {
  try {
    return localStorage.getItem(STATS_KEY) !== "off";
  } catch (e) {
    return true;
  }
}

export function setStatsEnabled(on) {
  try {
    if (on) localStorage.removeItem(STATS_KEY);
    else {
      localStorage.setItem(STATS_KEY, "off");
      // comptage coupé : ce qui attendait d'être envoyé est oublié
      localStorage.removeItem(QUEUE_KEY);
    }
  } catch (e) {}
}

// jour UTC « AAAA-MM-JJ » (celui du compteur)
export function dayOf(date) {
  return date.toISOString().slice(0, 10);
}

/* File d'attente : { "jour|format|version": nombre }. Ajoute un export ; rend la file (inchangée si pleine). */
export function queueAdd(queue, day, kind, version) {
  var total = Object.keys(queue).reduce(function (sum, k) {
    return sum + queue[k];
  }, 0);
  if (total >= QUEUE_MAX || !EXPORT_KINDS.includes(kind)) return queue;
  var key = day + "|" + kind + "|" + version;
  queue[key] = (queue[key] || 0) + 1;
  return queue;
}

/* Entrées à envoyer : bien formées, du jour d'aujourd'hui ou des QUEUE_DAYS derniers (les autres sont oubliées). */
export function queueEntries(queue, now) {
  var oldest = dayOf(new Date(now.getTime() - QUEUE_DAYS * 86400000));
  return Object.keys(queue)
    .map(function (key) {
      var p = key.split("|");
      return { key: key, day: p[0], kind: p[1], version: p[2], n: queue[key] };
    })
    .filter(function (x) {
      return (
        /^\d{4}-\d{2}-\d{2}$/.test(x.day) &&
        x.day >= oldest &&
        EXPORT_KINDS.includes(x.kind) &&
        /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(x.version) &&
        Number.isInteger(x.n) &&
        x.n >= 1 &&
        x.n <= QUEUE_MAX
      );
    });
}

/* Message d'exports envoyés en retard : jour de l'export et nombre en plus. */
export function lateMessage(entry) {
  return JSON.stringify({ e: "export", f: entry.kind, v: entry.version, d: entry.day, n: entry.n });
}

function readQueue() {
  try {
    var queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || "{}");
    return queue && typeof queue === "object" && !Array.isArray(queue) ? queue : {};
  } catch (e) {
    return {};
  }
}

function writeQueue(queue) {
  try {
    if (Object.keys(queue).length) localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    else localStorage.removeItem(QUEUE_KEY);
  } catch (e) {}
}

// envoi d'un message ; rend une promesse vraie si le compteur l'a pris (204)
function post(message) {
  return fetch(STATS_URL, {
    method: "POST",
    body: message,
    keepalive: true,
    credentials: "omit",
    referrerPolicy: "no-referrer"
  }).then(
    function (response) {
      return response.status === 204;
    },
    function () {
      return false;
    }
  );
}

/* Total de tout le monde lu dans la réponse du compteur (GET), ou null s'il n'est pas un entier positif. */
export function readTotal(data) {
  var n = data && data.n;
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/* Compte un export (sans jamais bloquer l'export ni signaler d'erreur). Hors connexion ou envoi raté : mis en attente. */
export function countExport(kind) {
  try {
    var message = exportMessage(kind, APP_VERSION);
    if (!message || !OFFICIAL_ORIGINS.includes(location.origin) || !statsEnabled()) return Promise.resolve();
    var day = dayOf(new Date());
    var later = function () {
      writeQueue(queueAdd(readQueue(), day, kind, APP_VERSION));
    };
    if (navigator.onLine === false) {
      later();
      return Promise.resolve();
    }
    return post(message).then(function (sent) {
      if (!sent) return later();
      // le réseau répond : ce qui attendait part aussi
      return sendQueue();
    });
  } catch (e) {
    return Promise.resolve();
  }
}

let sending = null;

/* Envoie ce qui attend (au démarrage et quand la connexion revient) ; chaque ligne prise par le compteur est retirée,
   les autres restent pour la fois suivante (jusqu'à QUEUE_DAYS jours). */
export function sendQueue() {
  if (sending) return sending;
  if (!mayCount(location.origin, statsEnabled(), navigator.onLine)) return Promise.resolve();
  var entries = queueEntries(readQueue(), new Date());
  // lignes trop anciennes ou abîmées : oubliées tout de suite
  writeQueue(
    entries.reduce(function (queue, x) {
      queue[x.key] = x.n;
      return queue;
    }, {})
  );
  sending = entries
    .reduce(function (chain, entry) {
      return chain.then(function () {
        return post(lateMessage(entry)).then(function (sent) {
          if (!sent) return;
          var queue = readQueue();
          // retire ce qui vient de partir (un export ajouté entre-temps reste)
          queue[entry.key] = (queue[entry.key] || 0) - entry.n;
          if (!(queue[entry.key] > 0)) delete queue[entry.key];
          writeQueue(queue);
        });
      });
    }, Promise.resolve())
    .then(function () {
      sending = null;
    });
  return sending;
}

/* Au démarrage et à chaque retour du réseau. */
export function bindExportQueue() {
  window.addEventListener("online", function () {
    sendQueue();
  });
  sendQueue();
}
