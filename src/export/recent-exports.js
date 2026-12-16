/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Derniers exports (nom du fichier, heure, où il est parti) et raccourci du navigateur pour ouvrir ses
   téléchargements. Rien d'autre n'est gardé : ni le contenu du fichier, ni le chemin complet. */

const RECENT_KEY = "nestor.recentExports";
export const RECENT_MAX = 5;
const PLACES = ["folder", "downloads"];

/* Ajoute un export en tête ; le même nom remonte en tête au lieu de se répéter. where : "folder" ou "downloads". */
export function addRecent(list, name, where, at) {
  if (typeof name !== "string" || !name || !PLACES.includes(where)) return list;
  return [{ name: name, where: where, at: at }]
    .concat(
      list.filter(function (x) {
        return x.name !== name;
      })
    )
    .slice(0, RECENT_MAX);
}

// liste relue : seulement des lignes bien formées
export function cleanRecent(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(function (x) {
      return (
        x && typeof x.name === "string" && x.name.length <= 200 && PLACES.includes(x.where) && Number.isFinite(x.at)
      );
    })
    .slice(0, RECENT_MAX);
}

export function readRecent() {
  try {
    return cleanRecent(JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"));
  } catch (e) {
    return [];
  }
}

export function writeRecent(list) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch (e) {}
}

/* Touches qui ouvrent la liste des téléchargements du navigateur (une page web ne peut pas l'ouvrir elle-même) :
   Firefox ⌘J (Mac), Ctrl+J (Windows), Ctrl+Maj+Y (Linux) ; Safari ⌥⌘L ; Chrome, Edge et les autres ⌘⇧J (Mac),
   Ctrl+J ailleurs. */
export function downloadsShortcut(agent, platform) {
  var mac = /Mac/i.test(platform || "") || /Macintosh/i.test(agent || ""),
    linux = !mac && /Linux/i.test(platform || "") && !/Android/i.test(agent || "");
  if (/Firefox\//.test(agent)) return mac ? ["⌘", "J"] : linux ? ["Ctrl", "⇧", "Y"] : ["Ctrl", "J"];
  if (mac && /Safari\//.test(agent) && !/Chrome\/|Chromium\/|Edg\//.test(agent)) return ["⌥", "⌘", "L"];
  return mac ? ["⌘", "⇧", "J"] : ["Ctrl", "J"];
}

// « à l'instant », « il y a 3 min », « hier »… dans la langue choisie
export function timeAgo(at, now, locale) {
  var seconds = Math.round((at - now) / 1000),
    format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (seconds > -45) return format.format(0, "second");
  var minutes = Math.round(seconds / 60);
  if (minutes > -60) return format.format(minutes, "minute");
  var hours = Math.round(minutes / 60);
  if (hours > -24) return format.format(hours, "hour");
  return format.format(Math.round(hours / 24), "day");
}
