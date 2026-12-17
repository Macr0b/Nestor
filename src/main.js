/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Point d'entrée : branche chaque partie de l'interface, puis démarre (langue, réglages mémorisés, premier
   calcul). */

import { applyLanguage, detectLanguage, fillLanguageSelect, languageSelect } from "./i18n/i18n.js";
import { bindPreferences, loadPreferences } from "./project/preferences.js";
import { startBlueprintDecor } from "./ui/blueprint-decor.js";
import { bindFilesPanel } from "./ui/files-panel.js";
import { bindManualPartsPanel } from "./ui/manual-parts-panel.js";
import { bindInstall, refreshInstallButton } from "./ui/install.js";
import { bindMillingTab, renderMilling } from "./ui/milling-tab.js";
import { bindLaserTab, renderLaser } from "./ui/laser-tab.js";
import { bindNotebookTab, renderNotebook } from "./ui/notebook-tab.js";
import { bindMaterialsTab, renderLibrary } from "./ui/materials-tab.js";
import { bindCostTab, refreshCostTab } from "./ui/cost-tab.js";
import { bindPanelsEditor } from "./ui/panels-editor.js";
import { bindPartsList } from "./ui/parts-list.js";
import { renderAll } from "./ui/render-all.js";
import { bindResultView } from "./ui/result-view.js";
import { bindPartHover } from "./ui/part-hover.js";
import { bindSettingsDialog } from "./ui/settings-dialog.js";
import {
  bindProfilePanel,
  deviceProfileText,
  openReceivedProfile,
  saveProfileNow,
  showLoadedProfile
} from "./ui/profile-panel.js";
import { loadExportTotal } from "./ui/export-total.js";
import { bindExportQueue } from "./stats/export-stats.js";
import { bindProjectsDialog } from "./ui/projects-dialog.js";
import { bindShortcuts } from "./ui/shortcuts.js";
import { bindModalFocusTrap } from "./ui/modal.js";
import { bindGuide } from "./ui/guide-dialog.js";
import { bindKitBox } from "./ui/kit-box.js";
import { bindFoldBlocks } from "./ui/fold-blocks.js";
import { bindExplanations } from "./ui/explain.js";
import { bindQuickInput } from "./ui/quick-input.js";
import { bindFieldFormulas } from "./ui/field-formulas.js";
import { bindUndo, resetHistory } from "./ui/undo.js";
import { bindSharePanel } from "./ui/share-panel.js";
import { isMobileDevice, relaxFileTypes } from "./ui/file-accept.js";
import { bindExportsButton } from "./ui/exports-button.js";
import { bindNewProject } from "./ui/new-project.js";
import { bindLogoPlay } from "./ui/logo-play.js";
import { bindMoveNotice } from "./ui/move-notice.js";
import { bindTabs } from "./ui/tabs.js";
import { bindUpdates } from "./ui/updates.js";
import { APP_VERSION } from "./version.js";
// démarrage : chaque partie de l'interface branche ses boutons et ses champs, puis la langue est chargée avant le
// premier dessin (tous les textes en dépendent), puis viennent les réglages mémorisés et le premier calcul
async function start() {
  startBlueprintDecor();
  bindTabs();
  fillLanguageSelect();
  bindFilesPanel();
  bindManualPartsPanel();
  bindResultView();
  bindPartHover();
  bindPartsList();
  bindPanelsEditor();
  bindPreferences();
  bindSettingsDialog();
  bindProfilePanel();
  bindProjectsDialog();
  bindShortcuts();
  bindModalFocusTrap();
  bindGuide();
  bindKitBox();
  bindFoldBlocks();
  bindExplanations();
  bindQuickInput();
  bindFieldFormulas();
  bindUndo();
  bindSharePanel();
  bindInstall();
  bindUpdates();
  bindMaterialsTab();
  bindCostTab();
  bindMillingTab();
  bindLaserTab();
  bindNotebookTab();

  const startLanguage = detectLanguage();
  languageSelect.value = startLanguage;
  await applyLanguage(startLanguage);
  loadPreferences();
  renderAll();
  renderMilling();
  renderLaser();
  renderNotebook();
  renderLibrary();
  refreshCostTab();
  refreshInstallButton();
  showLoadedProfile();
  // déménagement : emporter les données de l'ancienne adresse, ou les recevoir à la nouvelle
  bindMoveNotice(deviceProfileText, saveProfileNow, openReceivedProfile);
  // téléphone : nos fichiers (.nestorprofil, .nestor) choisissables dans le sélecteur
  var mobile = isMobileDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  relaxFileTypes(document, mobile);
  // derniers exports et dossier d'export (ordinateur)
  bindExportsButton(mobile);
  // « + Nouveau » dans le cadre Projet
  bindNewProject();
  bindLogoPlay();
  // point de départ d'Annuler : le projet tel qu'il s'ouvre
  resetHistory();
  const versionLabel = document.getElementById("cartVer");
  if (versionLabel) versionLabel.textContent = APP_VERSION;
  loadExportTotal();
  // exports faits hors connexion : envoyés maintenant, ou dès que le réseau revient
  bindExportQueue();
}

start();
