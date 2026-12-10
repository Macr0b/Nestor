/* Nestor — Copyright 2026 Robin Philippe (Macr0b) — Licence Nestor 1.0 (voir LICENSE). Nom et logos réservés (voir TRADEMARK.md). */
/* Sélecteur de fichiers sur téléphone et tablette : iOS et Android ne connaissent pas nos extensions à nous
   (.nestorprofil, .nestor). Avec accept, ces fichiers y sont grisés et ne peuvent pas être choisis. On y retire donc le
   filtre de ces champs : tout fichier peut être choisi, et Nestor dit lui-même si ce n'est pas un profil ou un projet.
   Sur ordinateur, le filtre reste. */

// téléphone ou tablette (iPadOS se présente comme un Mac, mais tactile)
export function isMobileDevice(agent, platform, touchPoints) {
  return /Android|iPhone|iPad|iPod/i.test(agent) || (platform === "MacIntel" && touchPoints > 1);
}

export function relaxFileTypes(doc, mobile) {
  if (!mobile) return 0;
  var inputs = doc.querySelectorAll('input[type="file"][accept*=".nestor"]');
  inputs.forEach(function (input) {
    input.removeAttribute("accept");
  });
  return inputs.length;
}
