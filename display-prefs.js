// Taille du texte et contrastes renforcés (chantier 82) : Réglages → Apparence. Réglages propres à l'appareil :
//   localStorage « calosport-text-size » = "large" ou "xlarge" (rien = normal)
//   localStorage « calosport-contrast »  = "on" ou "off" (rien = suivre le réglage de l'appareil, prefers-contrast)
// Chargé dans le <head> de chaque page juste APRÈS sa feuille de style : tout est posé avant le premier affichage.
//
// Taille : les feuilles de style sont écrites en px, on agrandit donc tout le contenu (zoom sur <body>), textes en ligne,
// graphiques et fenêtres créées par le JS compris. Un zoom seul casserait deux choses, corrigées ici sans toucher aux feuilles :
//  1. les règles @media (max-width / max-height) regardent la largeur réelle : on multiplie leurs seuils par le zoom, la page
//     agrandie prend ainsi la mise en page de la largeur qu'il lui reste (tablette → mobile, petit téléphone → règles serrées) ;
//  2. les tailles en vh / vw / dvh seraient agrandies elles aussi : elles sont divisées par --dp-vz.
// Le zoom est sur <body> et pas sur <html>, déjà utilisé par la « version mobile forcée » (pwa.js) : les deux se multiplient.
// Tout est limité à l'écran (@media screen) : le bilan imprimé / PDF ne change pas.
// Couleurs d'une image partagée : lire plainThemeColor(), qui ignore les contrastes renforcés.
(function(){
  const SIZE_KEY = "calosport-text-size", CONTRAST_KEY = "calosport-contrast";
  const ZOOMS = { normal: 1, large: 1.15, xlarge: 1.3 };
  const html = document.documentElement;
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  const moreContrast = window.matchMedia ? window.matchMedia("(prefers-contrast: more)") : null;
  const canZoom = !!(window.CSS && CSS.supports && CSS.supports("zoom", "1.3"));

  window.textSizeSupported = canZoom;
  window.textSizePref = () => { const v = get(SIZE_KEY); return canZoom && Object.hasOwn(ZOOMS, v || "") ? v : "normal"; };
  window.contrastOn = () => { const v = get(CONTRAST_KEY); return v === "on" || (v !== "off" && !!(moreContrast && moreContrast.matches)); };

  // ---------- feuilles de style : seuils mobiles et hauteurs d'écran ----------
  const medias = [];             // { rule, text } : règle @media à seuil, texte d'origine
  const seen = new WeakSet();
  let zoom = 1;
  const VIEW = /(-?\d*\.?\d+)(d?vh|d?vw|svh|lvh)\b/g;

  function scaleMedia(m){
    // « screen » pour le seuil agrandi, l'ancien seuil reste vrai partout : la mise en page imprimée ne bouge pas
    const big = m.text.replace(/(max-(?:width|height):\s*)([\d.]+)px/g, (x, p, n) => p + Math.round(n * zoom * 100) / 100 + "px");
    m.rule.media.mediaText = zoom === 1 ? m.text : `screen and ${big}, ${m.text}`;
  }
  function readRules(rules){
    for (const rule of rules){
      if (rule.media && rule.cssRules && !/min-|print|screen/.test(rule.media.mediaText) && /max-(width|height):\s*[\d.]+px/.test(rule.media.mediaText)){
        const m = { rule, text: rule.media.mediaText };
        medias.push(m); scaleMedia(m);
      }
      if (rule.style && /\d(d?vh|d?vw|svh|lvh)\b/.test(rule.style.cssText)){
        const st = rule.style;
        for (const p of [...st]){
          const v = st.getPropertyValue(p);
          if (!v.includes("--dp-vz") && v.search(VIEW) >= 0) st.setProperty(p, v.replace(VIEW, "calc($1$2 / var(--dp-vz, 1))"), st.getPropertyPriority(p));
        }
      }
      if (rule.cssRules && rule.cssRules.length && !rule.style) readRules(rule.cssRules);
    }
  }
  function readSheets(){
    for (const sheet of document.styleSheets){
      if (seen.has(sheet)) continue;
      let rules = null;
      try { rules = sheet.cssRules; } catch (e) {}
      if (!rules) continue;
      seen.add(sheet); readRules(rules);
    }
  }

  // Selon le navigateur, le zoom agrandit ou non les tailles en vh : on le mesure (100vh comparé à la fenêtre, dans un bloc zoomé)
  let vhZoomed = null;
  function viewportUnitsZoomed(){
    if (vhZoomed !== null) return vhZoomed;
    const d = document.createElement("div");
    d.style.cssText = "position:fixed;top:0;left:0;width:1px;height:100vh;visibility:hidden;zoom:2";
    html.appendChild(d);
    const h = d.offsetHeight; d.remove();
    return (vhZoomed = !h || h > innerHeight * 0.75);
  }

  // ---------- application ----------
  function apply(){
    const size = window.textSizePref();
    zoom = ZOOMS[size];
    html.classList.toggle("text-large", size === "large");
    html.classList.toggle("text-xlarge", size === "xlarge");
    html.classList.toggle("contrast-more", window.contrastOn());
    if (zoom !== 1){
      html.style.setProperty("--dp-view", viewportUnitsZoomed() ? zoom : 1);
      readSheets();
    }
    for (const m of medias) scaleMedia(m);
  }

  window.setTextSize = function(v){
    put(SIZE_KEY, ZOOMS[v] && v !== "normal" ? v : null);
    // Version mobile forcée (pwa.js) : ses règles ont été recopiées pour l'ancienne taille, on recharge
    if (html.classList.contains("force-mobile")){ location.reload(); return; }
    apply();
    window.dispatchEvent(new Event("resize"));
  };
  window.setContrast = function(on){ put(CONTRAST_KEY, on ? "on" : "off"); apply(); };

  // Échelles pour placer un élément d'après getBoundingClientRect (tuto.js) : rect = mesures → px du contenu ; view = fenêtre → px du contenu
  window.contentScale = function(){
    const outer = parseFloat(html.style.zoom) || 1;
    if (zoom === 1) return { rect: outer, view: outer };
    const d = document.createElement("div");
    d.style.cssText = "position:fixed;top:0;left:0;width:100px;height:1px;visibility:hidden";
    document.body.appendChild(d);
    const rect = d.getBoundingClientRect().width / 100; d.remove();
    return { rect: rect || 1, view: outer * zoom };
  };

  // Couleur du thème sans les contrastes renforcés (images à partager)
  window.plainThemeColor = function(name){
    const on = html.classList.contains("contrast-more");
    html.classList.remove("contrast-more");
    try { return themeColor(name); } finally { if (on) html.classList.add("contrast-more"); }
  };

  const st = document.createElement("style");
  st.id = "display-prefs-style";
  st.textContent = `
  @media screen{
    html.text-large{ --dp-vz: var(--dp-view); } html.text-large body{ zoom: 1.15; }
    html.text-xlarge{ --dp-vz: var(--dp-view); } html.text-xlarge body{ zoom: 1.3; }

    html.contrast-more{
      --text: #FBF7EE; --text-muted: #D3D9CA; --line: #8A9E8B; --dp-track: #314032;
      --lime: #B9DBA6; --flame: #F2B08C; --volt: #AECBE5; --grape: #D8C0E8; --gold: #F2D285;
      --on-accent: #0C100D; --hero: #1D3827; --on-hero: #FFFFFF; --hero-muted: #DDE8D6;
    }
    html.contrast-more[data-theme="light"]{
      --text: #151C14; --text-muted: #3B4335; --line: #7D735E; --dp-track: #DDD3BF;
      --lime: #24492F; --flame: #73371F; --volt: #24405A; --grape: #573C66; --gold: #6B4A0C;
      --on-accent: #FFFFFF; --hero: #24492F; --on-hero: #FFFFFF; --hero-muted: #E6EEE0;
    }
    html.contrast-more ::placeholder{ color: var(--text-muted); opacity: 1; }
    /* Jauges : le fond reste discret (sinon la partie remplie ne ressort plus), avec un contour net */
    html.contrast-more :is(.big-ring, .macro-ring, .score-ring, .score-mini) .bg, html.contrast-more .ring-bg{ stroke: var(--dp-track); }
    html.contrast-more :is(.day-water-track, .stat-bar, .water-bar-track, .sleep-bar-track, .rest-bar-track, .sg-bar, .heatmap-cell.reg-l0){
      background-color: var(--dp-track); box-shadow: inset 0 0 0 1px var(--line); }
    html.contrast-more .cal-badge.more{ background: var(--surface-2); }
    html.contrast-more .switch .slider:before{ background: var(--bg); }
  }`;
  document.head.appendChild(st);

  apply();
  // Styles ajoutés plus tard par le JS (bandeaux, fenêtres) : mêmes corrections, avant qu'ils ne s'affichent
  new MutationObserver(() => { if (zoom !== 1) readSheets(); }).observe(document.head, { childList: true });
  if (moreContrast && moreContrast.addEventListener) moreContrast.addEventListener("change", apply);
  window.addEventListener("storage", (e) => { if (e.key === SIZE_KEY || e.key === CONTRAST_KEY) apply(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) apply(); });   // retour en arrière depuis les Réglages
})();
