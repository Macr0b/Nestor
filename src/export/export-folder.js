/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Dossier d'export, choisi une fois (Chrome et Edge sur ordinateur) : les DXF, SVG et PDF y vont directement.
   Sans dossier (ou sans accord du navigateur pour y écrire), l'export part comme avant dans les Téléchargements.
   Chaque export est noté dans les derniers exports (recent-exports.js). */

import { saveFile } from "./export-files.js";
import { addRecent, readRecent, writeRecent } from "./recent-exports.js";
import { folderPermission, folderSupported, forgetFolder, pickFolder, savedFolder } from "../project/folder-store.js";

const SLOT = "exports";
const listeners = [];
// le dossier choisi attend l'accord du navigateur : le dernier fichier est parti dans les Téléchargements
let waiting = false;

export function onExportsChange(fn) {
  listeners.push(fn);
}

function changed(fresh) {
  listeners.forEach(function (fn) {
    fn(fresh);
  });
}

function note(name, where) {
  writeRecent(addRecent(readRecent(), name, where, Date.now()));
  changed(true);
}

async function writeBlob(folder, name, blob) {
  var file = await folder.getFileHandle(name, { create: true });
  var writable = await file.createWritable();
  await writable.write(blob);
  await writable.close();
}

/* Export d'un fichier : dans le dossier d'export s'il y en a un et que le navigateur l'autorise, sinon téléchargé
   (ou partagé sur téléphone). Rend "folder", "saved" ou "shared" ; un partage annulé rejette (AbortError). */
export async function saveExport(name, blob) {
  var folder = folderSupported() ? await savedFolder(SLOT) : null;
  if (folder) {
    var allowed = await folderPermission(folder, true).catch(function () {
      return "denied";
    });
    if (allowed === "granted") {
      try {
        await writeBlob(folder, name, blob);
        waiting = false;
        note(name, "folder");
        return "folder";
      } catch (e) {
        // dossier déplacé, supprimé ou plein : le fichier part quand même, dans les Téléchargements
      }
    }
    waiting = true;
  }
  var result = await saveFile(name, blob);
  if (result !== "shared") note(name, "downloads");
  return result;
}

/* État pour le panneau : dossier possible ici, son nom, et s'il attend un accord. */
export async function exportFolderState() {
  var supported = folderSupported(),
    folder = supported ? await savedFolder(SLOT) : null;
  return { supported: supported, name: folder ? folder.name : "", waiting: !!folder && waiting };
}

/* « Choisir un dossier d'export… » / « Changer » : rend true si un dossier a été choisi. */
export async function chooseExportFolder() {
  var current = await savedFolder(SLOT);
  var folder = await pickFolder(SLOT, current || "downloads");
  if (folder) waiting = false;
  changed(false);
  return !!folder;
}

/* « Autoriser » : redemande au navigateur d'écrire dans le dossier (après un clic). */
export async function allowExportFolder() {
  var folder = await savedFolder(SLOT);
  if (folder && (await folderPermission(folder, true).catch(function () {})) === "granted") waiting = false;
  changed(false);
}

/* « Ne plus utiliser » : les exports repartent dans les Téléchargements. */
export async function stopExportFolder() {
  await forgetFolder(SLOT);
  waiting = false;
  changed(false);
}
