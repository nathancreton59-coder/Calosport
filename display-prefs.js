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
// Réponses du calculateur de calories (calc-keep.js) : effacées ici après 24 heures, ce fichier étant chargé sur toutes les pages
(function(){ try { const v = localStorage.getItem("calosport-calc"); if (v && !(Date.now() - (JSON.parse(v) || {}).at < 86400000)) localStorage.removeItem("calosport-calc"); } catch (e){ try { localStorage.removeItem("calosport-calc"); } catch (x){} } })();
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
  function setView(){   // zoom total : texte agrandi × version mobile forcée
    const v = String(viewportUnitsZoomed() ? +(zoom * (parseFloat(html.style.zoom) || 1)).toFixed(4) : 1);
    if (html.style.getPropertyValue("--dp-view") !== v) html.style.setProperty("--dp-view", v);
  }
  function apply(){
    const size = window.textSizePref();
    zoom = ZOOMS[size];
    html.classList.toggle("text-large", size === "large");
    html.classList.toggle("text-xlarge", size === "xlarge");
    html.classList.toggle("contrast-more", window.contrastOn());
    if (zoom !== 1){ setView(); readSheets(); }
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
    html.contrast-more .cal-day.other-month{ opacity: .8; border-style: dashed; }
    html.contrast-more :is(.sh-item.done .sh-name, .sh-item.done .sh-qty, .it-run.paused .it-time, .cd-meal.full, .drink-size .ds-kcal){ opacity: 1; }
    html.contrast-more .level-chip{ background: transparent !important; color: var(--text); border: 1px solid var(--line); }
    html.contrast-more .google-btn{ border-color: #747775; }
    /* Sur le bandeau vert et l'écran « Ton année », le doré doit rester clair dans les deux thèmes */
    html.contrast-more :is(.greeting, .streak-chip, .bilan-ready-btn){ --gold: #F2D285; }
    html.contrast-more :is(.yr-eyebrow, .yr-list small){ color: #FFE9B8; }
    html.contrast-more :is(.yr-sub, .yr-hint, .yr-loading){ color: #EAF1E4; }
  }

  /* Texte agrandi sur petit écran : lignes trop serrées, on passe à la ligne et on réduit les marges (presque jamais le texte).
     Largeur = celle qui reste à la page une fois agrandie (390 px en « Très grand » → 300 px). */
  @media (max-width: 440px){
    BIG .settings-row:has(.theme-pill-group){ flex-wrap: wrap; }
    BIG .page-head:has(.pdf-btn){ flex-wrap: wrap; }
    BIG .theme-pill-group{ flex-wrap: wrap; flex-shrink: 1; }
  }
  @media (max-width: 340px){
    BIG .bottom-nav{ padding-left: 0; padding-right: 0; }
    BIG .bn-item{ flex: 1 1 0; min-width: 0; padding-left: 0; padding-right: 0; }
    BIG :is(.pill-group, .modal-actions, .page-header, .history-item, .workout-actions, .sleep-inputs, .dw-actions, .live-exo-head, .stat-row, .settings-row:has(select)){ flex-wrap: wrap; }
    BIG .page-header{ gap: 14px; }
    BIG :is(.pill, .modal-btn){ padding-left: 8px; padding-right: 8px; flex-basis: auto; }
    BIG .modal-overlay{ padding: 12px; }
    BIG .modal-sheet{ padding: 18px 16px; }
    BIG .settings-row:has(> select, > .theme-pill, > .order-btn, > .pause-date){ flex-wrap: wrap; }
    BIG .settings-row:has(> select, > .theme-pill, > .order-btn, > .pause-date) > .settings-row-body{ flex: 1 1 100%; }
    BIG .workout-cta{ flex: 1 1 100%; justify-content: center; }
    BIG :is(.water-top, .water-head, .home-fold > summary){ gap: 10px; }
    BIG .reminder-row{ flex-wrap: wrap; justify-content: flex-end; }
    BIG .reminder-row .rt{ flex: 1 1 calc(100% - 40px); }
    BIG .sh-item{ flex-wrap: wrap; justify-content: flex-end; }
    BIG .sh-item .sh-check{ flex: 1 1 100%; }
    BIG .rec-d-title{ padding-right: 30px; }
    BIG .settings-row select{ max-width: 100%; }
    BIG :is(.stat-row, .macro-row, .month-bar){ gap: 8px; }
    BIG :is(.stat-card, .macro-card){ min-width: 0; padding: 14px 8px; }
    BIG .history-actions{ margin-left: auto; }
    BIG :is(.home-blocks, .dashboard-grid) > *, BIG :is(.col-stack, .home-block) > *{ min-width: 0; }
    BIG .sleep-quality-btn{ min-width: 0; }
    BIG .month-label{ min-width: 0; flex: 1 1 0; font-size: 15px; }
    BIG .month-nav{ flex: 1 1 100%; flex-wrap: wrap; }
    BIG .month-nav .month-label{ order: -1; flex-basis: 100%; }
    BIG :is(.month-bar, .month-nav){ min-width: 0; }
    BIG .month-btn{ flex-shrink: 0; }
    BIG .today-btn{ flex: 1 0 auto; }
    BIG .cal-card{ padding: 12px 8px; }
    BIG :is(.cal-grid, .cal-weekdays){ gap: 3px; }
    BIG .cal-day{ padding: 4px 2px; border-radius: 9px; }
    BIG .cal-weekdays div{ font-size: 9px; letter-spacing: 0; }
    BIG .today-stats{ grid-template-columns: 1fr; }
    BIG .month-bar{ padding-left: 10px; padding-right: 10px; }
    BIG .food-item{ flex-wrap: wrap; }
    BIG .trends-grid{ grid-template-columns: minmax(0, 1fr); }
    BIG .rpe-row{ gap: 4px; }
    BIG .rpe-btn{ min-width: 0; flex: 1 1 0; }
    BIG .it-field{ flex-wrap: wrap; gap: 6px; }
    BIG .it-stepper{ margin-left: auto; }
    BIG .add-meal-header-btn{ padding-left: 14px; padding-right: 14px; }
    BIG :is(.quick-log, .forecast-goal-row, .mob-li-top, .modal-row, .field-row, .selected-food-box){ flex-wrap: wrap; }
    BIG :is(.modal-field, .modal-field input){ min-width: 0; }
    BIG .fr-results{ grid-template-columns: minmax(0, 1fr); }
    .page-head:has(.pdf-btn){ flex-wrap: wrap; }   /* débordait déjà en taille normale à 320 px */
    BIG .exo-row .exo-pick{ flex: 1 1 100%; order: -1; }
    BIG .tab{ padding-left: 2px; padding-right: 2px; font-size: 12.5px; }
    BIG :is(.quick-log button, .forecast-goal-row button){ margin-left: auto; }
    BIG .quick-log input{ min-width: 0; flex-basis: 100%; }
  }`.replaceAll("BIG", "html:is(.text-large, .text-xlarge)");
  document.head.appendChild(st);

  apply();
  // Styles ajoutés plus tard par le JS (bandeaux, fenêtres) : mêmes corrections, avant qu'ils ne s'affichent
  new MutationObserver(() => { if (zoom !== 1) readSheets(); }).observe(document.head, { childList: true });
  // La version mobile forcée (pwa.js) pose ou change son zoom plus tard, sur <html>
  new MutationObserver(() => { if (zoom !== 1) setView(); }).observe(html, { attributes: true, attributeFilter: ["style"] });
  if (moreContrast && moreContrast.addEventListener) moreContrast.addEventListener("change", apply);
  window.addEventListener("storage", (e) => { if (e.key === SIZE_KEY || e.key === CONTRAST_KEY) apply(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) apply(); });   // retour en arrière depuis les Réglages
})();
