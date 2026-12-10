/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Annuler / Rétablir : photos successives du projet de l'onglet Imbrication (pièces, panneaux, groupes, panneaux
   figés, réglages de calcul et options d'export). Les tracés des pièces ne sont pas copiés : ils ne changent jamais
   sur place (une pièce tournée reçoit de nouveaux tracés), la photo garde donc une simple référence ; les caches
   (clés commençant par « _ ») sont laissés de côté et se refont tout seuls. */

const LIMIT = 100;

// identité des tableaux de tracés, pour voir qu'une pièce a reçu de nouveaux tracés sans les comparer point par point
const pathIds = new WeakMap();
let nextPathId = 1;

function pathId(paths) {
  if (!paths || typeof paths !== "object") return 0;
  if (!pathIds.has(paths)) pathIds.set(paths, nextPathId++);
  return pathIds.get(paths);
}

function copyPart(part) {
  const copy = {};
  for (const key of Object.keys(part)) {
    if (key.startsWith("_")) continue;
    copy[key] = key === "paths" ? part.paths : structuredClone(part[key]);
  }
  return copy;
}

/* Photo du projet (state) et des options d'export. */
export function takePhoto(state, exportOptions) {
  return {
    name: state.name,
    example: state.example,
    source: state.source,
    info: structuredClone(state.info),
    files: (state.files || []).slice(),
    sheet: structuredClone(state.sheet),
    types: state.types.map(copyPart),
    locks: structuredClone(state.locks || []),
    rotAll: state.rotAll,
    kits: structuredClone(state.kits || []),
    sort: state.sort,
    exportOptions: structuredClone(exportOptions)
  };
}

/* Empreinte d'une photo : deux photos de même empreinte décrivent le même projet. */
export function photoKey(photo) {
  return JSON.stringify(photo, function (key, value) {
    if (key === "paths") return pathId(value);
    if (key === "files") return value.map((f) => f.id);
    return value;
  });
}

/* Remet une photo dans le projet (les objets de la photo sont recopiés : la photo reste intacte dans l'historique). */
export function applyPhoto(photo, state, exportOptions) {
  const copy = takePhoto(photo, photo.exportOptions);
  state.name = copy.name;
  state.example = copy.example;
  state.source = copy.source;
  state.info = copy.info;
  state.files = copy.files;
  state.sheet = copy.sheet;
  state.types = copy.types;
  state.locks = copy.locks;
  state.rotAll = copy.rotAll;
  state.kits = copy.kits;
  state.sort = copy.sort;
  Object.assign(exportOptions, copy.exportOptions);
}

/* Historique : la photo actuelle, les photos d'avant (annuler) et d'après (rétablir). */
export function createHistory() {
  let current = null,
    currentKey = "",
    undoStack = [],
    redoStack = [],
    lastGroup = null,
    lastTime = 0;
  return {
    /* Point de départ (nouveau projet ouvert) : plus rien à annuler. */
    reset(photo) {
      current = photo;
      currentKey = photoKey(photo);
      undoStack = [];
      redoStack = [];
      lastGroup = null;
    },
    /* Nouvelle photo après une modification. group : la même saisie (un champ) dans la seconde qui suit ne fait
       qu'une seule étape. Rend vrai si le projet a changé. */
    record(photo, group, now, closing) {
      const key = photoKey(photo);
      if (key === currentKey) return false;
      // closing : fin de saisie du champ (on le quitte, son calcul est fait) : même étape que ses frappes, sans délai
      const sameBurst = group && group === lastGroup && (closing || now - lastTime < 1000) && undoStack.length;
      if (!sameBurst) {
        undoStack.push(current);
        if (undoStack.length > LIMIT) undoStack.shift();
      }
      current = photo;
      currentKey = key;
      redoStack = [];
      lastGroup = group;
      lastTime = now;
      return true;
    },
    undo() {
      if (!undoStack.length) return null;
      redoStack.push(current);
      current = undoStack.pop();
      currentKey = photoKey(current);
      lastGroup = null;
      return current;
    },
    redo() {
      if (!redoStack.length) return null;
      undoStack.push(current);
      current = redoStack.pop();
      currentKey = photoKey(current);
      lastGroup = null;
      return current;
    },
    /* On revient dans un champ : ce qu'on y tape maintenant est une nouvelle étape. */
    cut() {
      lastGroup = null;
    },
    canUndo() {
      return undoStack.length > 0;
    },
    canRedo() {
      return redoStack.length > 0;
    }
  };
}
