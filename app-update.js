// Calosport — mises à jour de l'appli (chargé juste après pwa.js par les pages de l'appli, avec sw.js).
// Une appli installée reste souvent ouverte en arrière-plan plusieurs jours : sans ceci, elle garde l'ancienne version.
//  - à l'ouverture et au retour dans l'appli, on demande à sw.js s'il y a une version plus récente ;
//  - rien en cours (page tout juste ouverte ou retrouvée, aucun appui, aucune fenêtre, aucune saisie) : la page se recharge seule ;
//  - sinon : petit bandeau « Nouvelle version prête · Mettre à jour » ;
//  - pendant une séance, un repos ou un chrono : rien, la mise à jour attend la fin. Jamais plus d'un rechargement seul par version.
// Les appareils comparent le numéro ?v= de ce fichier ; la version lisible (V1.0.1) ne sert qu'à l'affichage. Les deux : node outils/version.js
(function(){
  const APP_VERSION = "1.4.7";   // affichée dans les Réglages ; augmentée par outils/version.js à chaque mise en ligne
  const MINE = (document.currentScript.src.match(/\?v=(\w+)/) || [])[1] || "", DONE = "calosport-update-tried";
  const T = s => (typeof window.t === "function" ? window.t(s) : s);
  const AWAY_MS = 5 * 60000, EVERY_MS = 30 * 60000, QUIET_MS = 10000;
  let touched = false, typed = false, freshAt = Date.now(), hiddenAt = 0, askedAt = 0, ready = "", bar = null, waiting = null, shut = false;

  const label = document.getElementById("app-version");
  if (label) label.textContent = (typeof window.t === "function" ? window.t("Version actuelle : {x}", { x: "V" + APP_VERSION }) : "V" + APP_VERSION);

  ["pointerdown", "keydown"].forEach(k => addEventListener(k, () => { touched = true; }, true));
  document.addEventListener("input", () => { typed = true; }, true);

  // Séance, repos, tempo, chrono, test ou étirement en cours : ne jamais toucher à la page
  const inSession = () => !!document.querySelector("#live-overlay.open, #it-overlay, #mob-overlay, #tempo-overlay, #ft-overlay, dialog.bc[open]");
  const open = () => inSession() || !!document.querySelector("dialog[open], .modal-overlay.open, .more-overlay.open, .quick-overlay.open, .undo-bar:not(.off), .tuto-intro, .tuto-bubble")
    || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
  const busy = () => typed || open();
  const tried = () => { try { return sessionStorage.getItem(DONE) === ready; } catch (e) { return true; } };

  function apply(){
    try { sessionStorage.setItem(DONE, ready); } catch (e) {}
    location.reload();
  }
  function decide(){
    if (!ready || ready === MINE || inSession()) return;
    // ?eau=1, ?start=1… : recharger pourrait refaire l'action, on propose seulement
    if (!busy() && !touched && !location.search && !tried() && Date.now() - freshAt < QUIET_MS) return apply();
    if (!shut) show();
  }
  function show(){
    if (bar || open()) return;
    const st = document.createElement("style");
    st.textContent = `#update-bar{ position:fixed; z-index:46; left:12px; right:12px; bottom:calc(84px + env(safe-area-inset-bottom, 0px)); max-width:460px; margin:0 auto; display:flex; align-items:center; gap:6px; padding:8px 8px 8px 16px;
        border:1px solid var(--line); border-radius:18px; background:var(--surface); color:var(--text); box-shadow:0 14px 36px rgba(0,0,0,.28); font:600 14px/1.35 'Work Sans',sans-serif; }
      #update-bar span{ flex:1; min-width:0; }
      #update-bar button{ min-height:44px; min-width:44px; border:0; border-radius:999px; background:none; color:inherit; font:700 14px 'Work Sans',sans-serif; cursor:pointer; }
      #update-bar .ok{ padding:0 16px; background:var(--lime); color:var(--on-accent); }
      @media (min-width:769px){ #update-bar{ left:auto; right:24px; bottom:24px; margin:0; } }`;
    document.head.appendChild(st);
    bar = document.createElement("div");
    bar.id = "update-bar"; bar.setAttribute("role", "status"); bar.setAttribute("translate", "no");
    bar.innerHTML = `<span></span><button type="button" class="ok"></button><button type="button" class="no">✕</button>`;
    bar.querySelector("span").textContent = T("Nouvelle version prête");
    bar.querySelector(".ok").textContent = T("Mettre à jour");
    bar.querySelector(".no").setAttribute("aria-label", T("Plus tard"));
    bar.querySelector(".ok").onclick = apply;
    bar.querySelector(".no").onclick = () => { shut = true; bar.remove(); bar = null; };
    document.body.appendChild(bar);
  }

  async function ask(){
    if (!("serviceWorker" in navigator) || navigator.onLine === false) return false;
    askedAt = Date.now();
    try { sessionStorage.setItem("calosport-update-asked", askedAt); } catch (e) {}
    const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
    if (!reg || !reg.active) return false;
    reg.update().catch(() => {});
    reg.active.postMessage({ type: "update-check" });
    return true;
  }
  if ("serviceWorker" in navigator){
    navigator.serviceWorker.addEventListener("message", e => {
      const m = e.data || {};
      if (m.type !== "app-version") return;
      if (waiting){ const w = waiting; waiting = null; w(m); }
      if (!m.version) return;
      if (m.version !== ready) shut = false;
      ready = m.version;
      decide();
    });
    // D'une page à l'autre : une vérification toutes les 5 minutes suffit (sw.js relit déjà chaque page ouverte)
    addEventListener("load", () => setTimeout(() => { let last = 0; try { last = +sessionStorage.getItem("calosport-update-asked") || 0; } catch (e) {} if (Date.now() - last > AWAY_MS) ask(); }, 1500));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden){ hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > AWAY_MS){ touched = false; freshAt = Date.now(); }   // on revient dans l'appli : comme une ouverture
      if (Date.now() - askedAt > AWAY_MS) ask(); else decide();
    });
    setInterval(() => { if (!document.hidden && Date.now() - askedAt > EVERY_MS) ask(); else if (ready && !document.hidden) decide(); }, 60000);
  }

  // Réglages → « Chercher une mise à jour »
  window.checkForUpdate = async function(){
    if (label) label.textContent = T("Recherche…");
    const answer = new Promise(r => { waiting = r; setTimeout(() => { if (waiting === r){ waiting = null; r(null); } }, 25000); });
    const sent = await ask();
    if (!sent && navigator.onLine !== false){ location.reload(); return; }   // navigateur sans copie de l'appli : recharger suffit
    const m = sent ? await answer : null;
    if (m && m.version && m.version !== MINE){ apply(); return; }
    if (label) label.textContent = (m && m.version ? T("Tu as la dernière version.") : T("Impossible de vérifier. Réessaie avec du réseau.")) + " V" + APP_VERSION;
  };
})();
