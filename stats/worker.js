/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Compteur anonyme des exports de Nestor (Cloudflare Worker + base D1).

   Sommaire
   1. Réglages : sites autorisés, formats comptés, limites
   2. Réception d'un export (POST /e) : vérifié, puis +1 dans la base (ou +n au jour d'exports faits hors
      connexion, envoyés au retour du réseau) ; total public (GET /e), seul chiffre public
   3. Lecture des stats (/, /counts.csv) : réservée au propriétaire (Cloudflare Access)
   4. Page de stats (HTML sans script)
   5. Aiguillage des requêtes

   Ce qui est gardé : le jour, le format et la version de Nestor, avec un nombre. Rien d'autre :
   ni adresse IP, ni cookie, ni fichier, ni nom de projet. */

// 1. Réglages ---------------------------------------------------------------------------------------------------------

export const ALLOWED_ORIGINS = ["https://macr0b.github.io", "https://nestor.rophistudio.fr"];
export const EXPORT_KINDS = ["svg", "dxf", "pdf", "pdfall", "dxfall"];
const MAX_BODY_BYTES = 256;
const VERSION_PATTERN = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// export fait hors connexion, envoyé plus tard : accepté jusqu'à 30 jours, au plus 500 d'un coup
export const LATE_DAYS = 30;
export const LATE_MAX = 500;
// jours affichés sur la page de stats
const DAYS_SHOWN = 30;

function textResponse(status, text, headers) {
  return new Response(text, {
    status: status,
    headers: Object.assign({ "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }, headers)
  });
}

// 2. Réception d'un export --------------------------------------------------------------------------------------------

/* Message attendu : {"e":"export","f":"dxf","v":"1.9.9"} (export du moment), ou, pour des exports faits hors
   connexion et envoyés au retour du réseau, {"e":"export","f":"dxf","v":"1.9.9","d":"2026-12-12","n":3}
   (jour UTC de l'export, nombre). Rend { kind, version, day, n } (day null : le jour de réception) ou null.
   now : date de réception, pour refuser un jour dans le futur (plus d'un jour d'avance) ou trop ancien. */
export function readExportMessage(text, now) {
  if (typeof text !== "string" || text.length > MAX_BODY_BYTES) return null;
  var data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  var keys = Object.keys(data).sort().join(",");
  if ((keys !== "e,f,v" && keys !== "d,e,f,n,v") || data.e !== "export") return null;
  if (!EXPORT_KINDS.includes(data.f)) return null;
  if (typeof data.v !== "string" || !VERSION_PATTERN.test(data.v)) return null;
  if (keys === "e,f,v") return { kind: data.f, version: data.v, day: null, n: 1 };
  if (!Number.isInteger(data.n) || data.n < 1 || data.n > LATE_MAX) return null;
  if (typeof data.d !== "string" || !DAY_PATTERN.test(data.d) || !validLateDay(data.d, now || new Date())) return null;
  return { kind: data.f, version: data.v, day: data.d, n: data.n };
}

// jour réel du calendrier, entre il y a LATE_DAYS jours et demain (décalage d'horloge ou de fuseau)
function validLateDay(day, now) {
  var date = new Date(day + "T00:00:00Z");
  if (isNaN(date.getTime()) || dayOf(date) !== day) return false;
  var ms = 86400000,
    today = new Date(dayOf(now) + "T00:00:00Z").getTime();
  return date.getTime() >= today - LATE_DAYS * ms && date.getTime() <= today + ms;
}

// jour UTC « AAAA-MM-JJ »
export function dayOf(date) {
  return date.toISOString().slice(0, 10);
}

async function receiveExport(request, env, now) {
  var origin = request.headers.get("Origin");
  // seul le site officiel de Nestor compte (une copie du code installée ailleurs n'envoie rien ici)
  if (!ALLOWED_ORIGINS.includes(origin)) return textResponse(403, "origine refusée");
  var cors = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  var declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > MAX_BODY_BYTES) return textResponse(413, "trop long", cors);
  var message = readExportMessage(await request.text(), now);
  if (!message) return textResponse(400, "message refusé", cors);
  await env.DB.prepare(
    "INSERT INTO counts (day, kind, version, n) VALUES (?1, ?2, ?3, ?4) " +
      "ON CONFLICT (day, kind, version) DO UPDATE SET n = n + ?4"
  )
    .bind(message.day || dayOf(now), message.kind, message.version, message.n)
    .run();
  return new Response(null, { status: 204, headers: cors });
}

/* Total de tous les exports, pour la ligne « N nestorisations » en bas de l'appli : le seul chiffre public, sans
   détail (ni jour, ni format, ni version). Seul le site officiel le demande ; gardé 5 minutes en cache. */
async function readTotal(request, env) {
  var origin = request.headers.get("Origin");
  if (!ALLOWED_ORIGINS.includes(origin)) return textResponse(403, "origine refusée");
  var row = await env.DB.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM counts").first();
  return new Response(JSON.stringify({ n: Number((row && row.n) || 0) }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": origin,
      Vary: "Origin"
    }
  });
}

// 3. Lecture réservée au propriétaire ---------------------------------------------------------------------------------

function base64UrlToBytes(text) {
  var base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) base64 += "=";
  var binary = atob(base64);
  var bytes = new Uint8Array(binary.length);
  for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64UrlToJson(text) {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(text)));
}

/* Jeton « Cf-Access-Jwt-Assertion » posé par Cloudflare Access après connexion du propriétaire :
   signature RS256 vérifiée avec les clés publiques de l'équipe Access, audience et dates contrôlées.
   fetchKeys(url) rend la liste de clés JWK (injectable pour les tests). Rend true seulement si tout est bon. */
export async function verifyAccessToken(token, env, fetchKeys, nowSeconds) {
  if (!token || !env.ACCESS_TEAM || !env.ACCESS_AUD) return false;
  var parts = token.split(".");
  if (parts.length !== 3) return false;
  var header, payload;
  try {
    header = base64UrlToJson(parts[0]);
    payload = base64UrlToJson(parts[1]);
  } catch (e) {
    return false;
  }
  if (header.alg !== "RS256" || !header.kid) return false;
  var audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(env.ACCESS_AUD)) return false;
  if (payload.iss !== "https://" + env.ACCESS_TEAM + ".cloudflareaccess.com") return false;
  if (!(payload.exp > nowSeconds) || (payload.nbf && payload.nbf > nowSeconds + 60)) return false;
  var keys = await fetchKeys("https://" + env.ACCESS_TEAM + ".cloudflareaccess.com/cdn-cgi/access/certs");
  var jwk = (keys || []).find(function (k) {
    return k.kid === header.kid;
  });
  if (!jwk) return false;
  var key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, [
    "verify"
  ]);
  return crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64UrlToBytes(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
}

async function fetchAccessKeys(url) {
  var response = await fetch(url);
  if (!response.ok) return [];
  var body = await response.json();
  return body.keys || [];
}

// 4. Page de stats ----------------------------------------------------------------------------------------------------

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

const KIND_LABELS = {
  svg: "SVG (un panneau)",
  dxf: "DXF (un panneau)",
  pdf: "PDF (un panneau)",
  pdfall: "PDF (tout le plan)",
  dxfall: "DXF (tout le plan)"
};

/* rows : [{ day, kind, version, n }] → totaux par format, par version et par jour (les DAYS_SHOWN derniers). */
export function summarize(rows) {
  var byKind = {},
    byVersion = {},
    byDay = {},
    total = 0;
  rows.forEach(function (r) {
    byKind[r.kind] = (byKind[r.kind] || 0) + r.n;
    byVersion[r.version] = (byVersion[r.version] || 0) + r.n;
    var day = byDay[r.day] || (byDay[r.day] = {});
    day[r.kind] = (day[r.kind] || 0) + r.n;
    total += r.n;
  });
  var days = Object.keys(byDay).sort().reverse().slice(0, DAYS_SHOWN);
  return { total: total, byKind: byKind, byVersion: byVersion, byDay: byDay, days: days };
}

function table(head, lines) {
  return (
    "<table><thead><tr>" +
    head
      .map(function (h) {
        return "<th>" + escapeHtml(h) + "</th>";
      })
      .join("") +
    "</tr></thead><tbody>" +
    lines
      .map(function (cells) {
        return (
          "<tr>" +
          cells
            .map(function (c) {
              return "<td>" + escapeHtml(c) + "</td>";
            })
            .join("") +
          "</tr>"
        );
      })
      .join("") +
    "</tbody></table>"
  );
}

export function statsPage(summary) {
  var kindLines = EXPORT_KINDS.map(function (k) {
    return [KIND_LABELS[k], summary.byKind[k] || 0];
  });
  var versionLines = Object.keys(summary.byVersion)
    .sort(function (a, b) {
      return b.localeCompare(a, "en", { numeric: true });
    })
    .map(function (v) {
      return [v, summary.byVersion[v]];
    });
  var dayLines = summary.days.map(function (d) {
    return [d].concat(
      EXPORT_KINDS.map(function (k) {
        return summary.byDay[d][k] || 0;
      })
    );
  });
  return (
    '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
    "<title>Nestor · stats d'export</title><style>" +
    "body{font:15px/1.5 system-ui,sans-serif;margin:24px auto;max-width:860px;padding:0 16px;color:#1d2b33;background:#eef3f6}" +
    "h1{font-size:22px}h2{font-size:16px;margin-top:28px}table{border-collapse:collapse;width:100%;background:#fff}" +
    "th,td{padding:6px 10px;border-bottom:1px solid #d5e0e6;text-align:end}th:first-child,td:first-child{text-align:start}" +
    "p.big{font-size:28px;margin:4px 0}a{color:#0b4f71}" +
    '</style></head><body><h1>Nestor · exports</h1><p class="big">' +
    escapeHtml(summary.total) +
    ' exports au total</p><p><a href="/counts.csv">Télécharger les chiffres (CSV)</a></p>' +
    "<h2>Par format</h2>" +
    table(["Format", "Exports"], kindLines) +
    "<h2>Par jour (" +
    DAYS_SHOWN +
    " derniers jours actifs)</h2>" +
    table(
      ["Jour"].concat(
        EXPORT_KINDS.map(function (k) {
          return KIND_LABELS[k];
        })
      ),
      dayLines
    ) +
    "<h2>Par version de Nestor</h2>" +
    table(["Version", "Exports"], versionLines) +
    "</body></html>"
  );
}

export function countsCsv(rows) {
  return (
    "jour,format,version,exports\n" +
    rows
      .map(function (r) {
        return [r.day, r.kind, r.version, r.n].join(",");
      })
      .join("\n") +
    "\n"
  );
}

const PAGE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff"
};

async function readStats(request, env, fetchKeys, nowSeconds) {
  var allowed = await verifyAccessToken(request.headers.get("Cf-Access-Jwt-Assertion"), env, fetchKeys, nowSeconds);
  if (!allowed) return textResponse(403, "accès réservé", PAGE_HEADERS);
  var result = await env.DB.prepare("SELECT day, kind, version, n FROM counts ORDER BY day, kind, version").all();
  var rows = result.results || [];
  var path = new URL(request.url).pathname;
  if (path === "/counts.csv")
    return new Response(countsCsv(rows), {
      headers: Object.assign({}, PAGE_HEADERS, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="nestor-exports.csv"'
      })
    });
  return new Response(statsPage(summarize(rows)), {
    headers: Object.assign({}, PAGE_HEADERS, { "Content-Type": "text/html; charset=utf-8" })
  });
}

// 5. Aiguillage -------------------------------------------------------------------------------------------------------

/* Point d'entrée commun (Cloudflare et tests) ; deps : { now, fetchKeys } remplaçables dans les tests. */
export async function handleRequest(request, env, deps) {
  var now = (deps && deps.now) || new Date();
  var fetchKeys = (deps && deps.fetchKeys) || fetchAccessKeys;
  var path = new URL(request.url).pathname;
  if (path === "/e") {
    if (request.method === "POST") return receiveExport(request, env, now);
    if (request.method === "GET") return readTotal(request, env);
    return textResponse(405, "méthode refusée", { Allow: "GET, POST" });
  }
  if ((path === "/" || path === "/counts.csv") && request.method === "GET")
    return readStats(request, env, fetchKeys, Math.floor(now.getTime() / 1000));
  return textResponse(404, "introuvable");
}

export default {
  fetch: function (request, env) {
    return handleRequest(request, env);
  }
};
