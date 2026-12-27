// Couleurs de l'appli (Calosport+) : Réglages → Apparence. Chargé dans le <head> des pages de l'appli, juste après plus.js.
// Réglage propre à l'appareil : localStorage « calosport-colors » = ocean, prune, terracotta, ardoise (rien = Forêt, gratuit).
// Pose html[data-colors] seulement si Calosport+ est actif et sans « Contrastes renforcés » (qui a ses propres couleurs) ;
// le choix est gardé si l'abonnement s'arrête. Seulement à l'écran : l'impression et les images partagées gardent la couleur Calosport.
// Ajouter une couleur : une entrée dans COLORS (clair et sombre, contrastes vérifiés par plus-check.js) + son nom dans i18n-en.js.
(function(){
  const KEY = "calosport-colors", html = document.documentElement;
  // bg, surface, surface-2, line, text-muted, accent (lime), accent clair (lime-dim), bandeau (hero) ; swap = couleur trop proche de l'accent, remplacée
  const COLORS = window.THEME_COLORS = {
    foret:      { name: "Forêt", dot: ["#2F5A3E", "#A8CC93"] },
    ocean:      { name: "Océan", dot: ["#1F5673", "#8EC3DE"], swap: "volt",
      light: ["#E4EBEE", "#F4F8F9", "#DBE5E9", "#C7D4DA", "#48545C", "#1F5673", "#D1E2EA", "#1F5673"],
      dark:  ["#11181D", "#18222A", "#213039", "#2D404C", "#A3B2BB", "#8EC3DE", "#21363F", "#1C4860"] },
    prune:      { name: "Prune", dot: ["#6A3556", "#DCA6C6"], swap: "grape",
      light: ["#EEE6EA", "#F9F3F6", "#E7DBE1", "#D8C8D0", "#5B4E56", "#6A3556", "#ECD8E3", "#6A3556"],
      dark:  ["#1A1318", "#241B21", "#32252D", "#45333D", "#B9A8B1", "#DCA6C6", "#3B2833", "#5C2E4B"] },
    terracotta: { name: "Terracotta", dot: ["#8A3F24", "#F0A988"], swap: "flame",
      light: ["#F1E5DB", "#FBF4ED", "#EBDBCD", "#DDC9B8", "#5F5047", "#8A3F24", "#F3D9CC", "#7D3820"],
      dark:  ["#1B1411", "#261C18", "#352720", "#48362D", "#BBA99E", "#F0A988", "#3F2A21", "#6B321E"] },
    ardoise:    { name: "Ardoise", dot: ["#37424A", "#C9D3D6"],
      light: ["#E8E9E7", "#F7F7F5", "#DEE0DD", "#CBCECA", "#50565A", "#37424A", "#D7DDE0", "#2D363D"],
      dark:  ["#121414", "#1B1E1E", "#272B2B", "#383E3E", "#AAB1B1", "#C9D3D6", "#2D3437", "#2A3236"] },
  };
  const VARS = ["bg", "surface", "surface-2", "line", "text-muted", "lime", "lime-dim", "hero"];
  // Terracotta : le rouge des boutons « Supprimer » (flame) reste un rouge, bien séparé de l'accent
  const SWAP = { flame: { light: ["#9E2430", "#F4D8D8"], dark: ["#F19191", "#452527"] }, other: { light: ["#2F5A3E", "#DCE6D3"], dark: ["#A8CC93", "#2A3A2C"] } };
  const get = () => { try { const v = localStorage.getItem(KEY); return Object.hasOwn(COLORS, v) ? v : "foret"; } catch (e){ return "foret"; } };

  let css = "";
  for (const [id, c] of Object.entries(COLORS)) for (const m of ["dark", "light"]){
    if (!c[m]) continue;
    css += `html[data-colors="${id}"]${m === "light" ? '[data-theme="light"]' : ""}{ ${VARS.map((v, i) => `--${v}:${c[m][i]};`).join(" ")}${c.swap ? ` --${c.swap}:${(SWAP[c.swap] || SWAP.other)[m][0]}; --${c.swap}-dim:${(SWAP[c.swap] || SWAP.other)[m][1]};` : ""}${m === "dark" ? ` --on-accent:${c.dark[0]};` : ""} }\n`;
  }
  const st = document.createElement("style");
  st.id = "theme-colors-style";
  st.textContent = "@media screen{\n" + css + "}";
  (document.head || html).appendChild(st);

  function apply(){
    const v = get(), on = v !== "foret" && !(window.plusLocked && plusLocked("colors")) && !html.classList.contains("contrast-more");
    const now = html.getAttribute("data-colors") || "";
    if ((on ? v : "") === now) return;
    if (on) html.setAttribute("data-colors", v); else html.removeAttribute("data-colors");
    document.dispatchEvent(new Event("calosport-theme"));
  }
  window.themeColorsPref = get;
  window.setThemeColors = (v) => {
    if (v !== "foret" && window.plusLocked && plusLocked("colors")){ plusAsk("colors"); return false; }
    try { if (v === "foret") localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch (e){}
    apply();
    return true;
  };
  apply();
  document.addEventListener("calosport-plus", apply);
  new MutationObserver(apply).observe(html, { attributes: true, attributeFilter: ["class"] });
})();
