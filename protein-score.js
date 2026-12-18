/* =====================================================================
   protein-score.js — Score protéines des aliments (chantier 40)
   ---------------------------------------------------------------------
   Protéines pour 100 kcal : plus le chiffre est haut, plus l'aliment
   apporte de protéines pour peu de calories.
     ★★★ ≥ 10 g / 100 kcal (blanc de poulet, thon, skyr, blanc d'œuf…)
     ★★  ≥ 6 g             (œuf, lentilles, lait, fromage blanc…)
     ★   ≥ 3 g             (pain, pâtes, fromage…)
     sans étoile < 3 g     (fruits, huile, sucre…)
   Pas de score sous 10 kcal / 100 g (eau, café, épices : chiffre sans sens).
   Rien n'est enregistré : calculé à l'affichage depuis food_library.
   Utilisé par calories.html (recherche, aliment choisi, nouvel aliment /
   scan) et library.html (Bibliothèque).
   ===================================================================== */

/* { value: g de protéines pour 100 kcal, stars: 0 à 3 } ou null */
function proteinScore(kcalPer100, protPer100) {
  const kcal = Number(kcalPer100), prot = Number(protPer100);
  if (!(kcal >= 10) || !(prot >= 0) || !isFinite(kcal) || !isFinite(prot)) return null;
  const value = prot * 100 / kcal;
  const stars = value >= 10 ? 3 : value >= 6 ? 2 : value >= 3 ? 1 : 0;
  return { value, stars };
}

/* Chiffre affiché : entier à partir de 10, sinon une décimale (virgule en français) */
function proteinScoreNum(v) {
  const r = v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
  return window.i18nLang === "en" ? String(r) : String(r).replace(".", ",");
}

/* Pastille HTML (vide si pas de score). Les étoiles sont décoratives. */
function proteinScoreHtml(kcalPer100, protPer100) {
  const s = proteinScore(kcalPer100, protPer100);
  if (!s) return "";
  const label = { 3: "Très riche en protéines", 2: "Riche en protéines", 1: "Un peu de protéines", 0: "Peu de protéines" }[s.stars];
  const stars = s.stars ? `<span class="pscore-stars" aria-hidden="true">${"★".repeat(s.stars)}</span> ` : "";
  return `<span class="pscore pscore-${s.stars}" title="${t(label)}">${stars}<span>${t("{n} g prot. / 100 kcal", { n: proteinScoreNum(s.value) })}</span></span>`;
}

/* Styles communs (un seul petit bloc, injecté une fois) */
(function () {
  if (document.getElementById("pscore-style")) return;
  const st = document.createElement("style");
  st.id = "pscore-style";
  st.textContent =
    ".pscore{display:inline-flex;align-items:center;gap:2px;font-size:11px;font-weight:600;line-height:1.3;" +
    "padding:1px 7px;border-radius:999px;background:var(--surface-2,rgba(127,127,127,.12));color:var(--text-muted);white-space:nowrap;}" +
    ".pscore-stars{color:var(--gold,#c9a227);letter-spacing:-1px;}" +
    ".pscore-3{color:var(--text,inherit);}";
  (document.head || document.documentElement).appendChild(st);
})();
