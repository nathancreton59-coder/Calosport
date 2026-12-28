// Tuto des nouveaux inscrits : quelques écrans de présentation, puis des bulles
// posées sur les vrais éléments de l'appli, d'une page à l'autre.
// Vu une fois par compte (profiles.tutorial_done_at), relançable depuis Réglages → « Revoir le tuto ».
// L'étape en cours est gardée dans sessionStorage pour passer d'une page à l'autre.

(function(){
  const KEY = "calosport-tuto";        // étape en cours (sessionStorage)
  // Choix de l'usage (app-mode.js, chantier 46) : « only » = bulle ou écran seulement si cette partie est utilisée
  const has = (part) => typeof appModeHas !== "function" || appModeHas(part);
  const keep = (x) => !x.only || has(x.only);
  // Écrans et bulles recalculés au démarrage (build) : le choix peut arriver du compte juste avant
  let MODE = "both", INTRO = [], STEPS = [];
  function build(){
  MODE = typeof appMode === "function" ? appMode() : "both";
  INTRO = [
    { icon: "🌿", title: "Bienvenue sur Calosport", text: MODE === "sport"
        ? "Ton carnet pour suivre tes séances de sport et tes progrès."
        : MODE === "nutrition"
        ? "Ton carnet pour suivre ce que tu manges et tes progrès."
        : "Ton carnet pour suivre ce que tu manges, tes séances de sport et tes progrès, au même endroit." },
    { only: "nutrition", icon: "🍽️", title: "Nutrition", text: "Note tes repas en quelques secondes : recherche d'aliments, code-barres, repas favoris. Tes calories et macros se calculent toutes seules." },
    { only: "sport", icon: "🏋️", title: "Sport", text: "Prépare tes séances ou pars d'un programme tout prêt, puis suis-les en direct : séries, repos, records." },
    { icon: "📈", title: "Progrès et amis", text: "Poids, mensurations, photos, niveau… et tes amis pour se motiver ensemble. On fait le tour ?" },
  ].filter(keep);
  STEPS = [
    { page: "index.html",     sel: ".quick-fab",        title: "Le bouton « + »", text: MODE === "sport"
        ? "Ajoute ton poids, ta nuit ou une séance depuis n'importe où."
        : MODE === "nutrition"
        ? "Ajoute un repas, de l'eau, ton poids ou ta nuit depuis n'importe où."
        : "Ajoute un repas, de l'eau, ton poids ou une séance depuis n'importe où." },
    { only: "nutrition", page: "index.html", sel: ".today-card", title: "Aujourd'hui", text: MODE === "nutrition"
        ? "Ton résumé du jour : calories restantes et petites habitudes."
        : "Ton résumé du jour : calories restantes, séance prévue et petites habitudes." },
    { only: "sport", page: "index.html", sel: "#next-workout-card", title: "Prochaine séance", text: "Ta prochaine séance prévue, à lancer en un appui.", alone: true },
    { only: "nutrition", page: "calories.html",  sel: ".suggest-btn",      title: "Que manger ?", text: "Pas d'idée ? L'appli te propose des repas qui rentrent dans ce qu'il te reste pour la journée." },
    { only: "sport", page: "sport.html",     sel: ".goal-btn",         title: "Nouvelle séance", text: "Crée ta séance, puis lance-la en direct : l'appli compte tes séries et ton temps de repos." },
    { only: "sport", page: "sport.html",     sel: ".programs-btn",     title: "Programmes", text: "Pas envie de tout préparer ? Prends une séance toute prête en un clic." },
    { page: "objectifs.html", sel: ".page-head",        title: "Objectifs", text: MODE === "sport"
        ? "Ton poids, ton objectif de séances par semaine et ton sommeil : tout se règle ici."
        : "Ton poids, ton activité et ton objectif (perdre du poids, le garder, prendre du muscle) : tes calories et macros sont recalculées ici." },
    { page: "social.html",    sel: "#social-tab-amis",  title: "Amis", text: "Ajoute tes amis pour voir leurs séances, réagir et vous comparer au classement de la semaine." },
  ].filter(keep).filter(x => !x.alone || MODE === "sport");   // « Prochaine séance » : seulement pour le carnet de sport seul (en « Les deux », la carte Aujourd'hui suffit)
  }
  build();

  const here = () => (location.pathname.split("/").pop() || "index.html");
  const getStep = () => { try { const v = sessionStorage.getItem(KEY); return v === null ? null : v; } catch(e){ return null; } };
  const setStep = (v) => { try { v === null ? sessionStorage.removeItem(KEY) : sessionStorage.setItem(KEY, String(v)); } catch(e){} };

  // ---------- Styles (injectés : le tuto sert sur plusieurs pages) ----------
  function injectStyles(){
    if (document.getElementById("tuto-style")) return;
    const st = document.createElement("style");
    st.id = "tuto-style";
    st.textContent = `
      .tuto-intro{ position:fixed; inset:0; z-index:9000; background: var(--overlay, rgba(10,14,11,.7)); display:flex; align-items:center; justify-content:center; padding:16px; }
      .tuto-card{ background: var(--surface, #F8F4EB); color: var(--text, #20291F); border:1px solid var(--line, #DDD3BF); border-radius:24px; max-width:400px; width:100%; padding:28px 24px 20px; text-align:center; box-shadow:0 20px 60px rgba(0,0,0,.3); }
      .tuto-icon{ font-size:44px; line-height:1; margin-bottom:12px; }
      .tuto-card h2{ font-family:'Fraunces', serif; font-size:24px; margin:0 0 10px; }
      .tuto-card p{ color: var(--text-muted, #555D4E); font-size:15px; line-height:1.5; margin:0 0 20px; }
      .tuto-dots{ display:flex; gap:6px; justify-content:center; margin-bottom:18px; }
      .tuto-dots span{ width:8px; height:8px; border-radius:50%; background: var(--line, #DDD3BF); }
      .tuto-dots span.on{ background: var(--lime, #2F5A3E); width:20px; border-radius:4px; }
      .tuto-actions{ display:flex; gap:10px; justify-content:space-between; align-items:center; }
      .tuto-skip{ font:inherit; background:none; border:0; color: var(--text-muted, #555D4E); text-decoration:underline; cursor:pointer; padding:10px 6px; min-height:44px; }
      .tuto-next{ font:inherit; font-weight:700; background: var(--lime, #2F5A3E); color: var(--on-accent, #F5F0E4); border:0; border-radius:999px; padding:12px 22px; min-height:44px; cursor:pointer; }
      .tuto-next:focus-visible, .tuto-skip:focus-visible{ outline:2px solid var(--lime, #2F5A3E); outline-offset:2px; }
      .tuto-spot{ position:fixed; z-index:9000; border-radius:16px; box-shadow:0 0 0 9999px var(--overlay, rgba(10,14,11,.7)); outline:3px solid var(--gold, #E9C46A); pointer-events:none; transition: all .2s ease; }
      .tuto-block{ position:fixed; inset:0; z-index:8999; }
      .tuto-bubble{ position:fixed; z-index:9001; background: var(--surface, #F8F4EB); color: var(--text, #20291F); border:1px solid var(--line, #DDD3BF); border-radius:18px; padding:16px 16px 10px; width:min(320px, calc(100vw - 32px)); box-shadow:0 12px 40px rgba(0,0,0,.3); }
      .tuto-bubble h3{ font-family:'Fraunces', serif; font-size:18px; margin:0 0 6px; }
      .tuto-bubble p{ font-size:14px; line-height:1.45; color: var(--text-muted, #555D4E); margin:0 0 8px; }
      .tuto-count{ font-size:12px; color: var(--text-muted, #555D4E); }
    `;
    document.head.appendChild(st);
  }

  let follow = null;   // recalage régulier : la page peut encore bouger (polices, données qui arrivent)
  function clear(){ clearInterval(follow); follow = null; document.querySelectorAll(".tuto-intro, .tuto-spot, .tuto-bubble, .tuto-block").forEach(e => e.remove()); window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); document.removeEventListener("keydown", onKey); }
  function onKey(e){ if (e.key === "Escape") finish(); }

  // Enregistre « tuto vu » sur le compte (et en local si la colonne n'existe pas encore)
  async function markDone(){
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) return;
      try { localStorage.setItem("calosport-tuto-done-" + session.user.id, "1"); } catch(e){}
      await supabaseClient.from("profiles").update({ tutorial_done_at: new Date().toISOString() }).eq("id", session.user.id);
    } catch(e){}
  }
  // Promesse résolue quand le tuto est fini (ou s'il n'y en a pas sur cette page) :
  // les autres fenêtres (ex. objectif ajusté, goal-auto.js) l'attendent pour ne pas le bloquer.
  let tutoDone; window.tutoFinished = new Promise(r => { tutoDone = r; });
  function finish(){ clear(); setStep(null); markDone(); tutoDone(); }

  // ---------- Écrans de présentation ----------
  function showIntro(i = 0){
    clear(); injectStyles();
    const s = INTRO[i], last = i === INTRO.length - 1;
    const wrap = document.createElement("div");
    wrap.className = "tuto-intro";
    wrap.innerHTML = `
      <div class="tuto-card" role="dialog" aria-modal="true" aria-labelledby="tuto-title">
        <div class="tuto-icon" aria-hidden="true">${s.icon}</div>
        <h2 id="tuto-title">${s.title}</h2>
        <p>${s.text}</p>
        <div class="tuto-dots" aria-hidden="true">${INTRO.map((_, k) => `<span class="${k === i ? "on" : ""}"></span>`).join("")}</div>
        <div class="tuto-actions">
          <button type="button" class="tuto-skip">Passer</button>
          <button type="button" class="tuto-next">${last ? "Faire le tour" : "Suivant"}</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    wrap.querySelector(".tuto-skip").onclick = finish;
    wrap.querySelector(".tuto-next").onclick = () => last ? goStep(0) : showIntro(i + 1);
    document.addEventListener("keydown", onKey);
    wrap.querySelector(".tuto-next").focus();
  }

  // ---------- Bulles ----------
  let target = null, spot = null, bubble = null;
  function place(){
    if (!target || !spot || !bubble) return;
    // « Version mobile forcée » (pwa.js) et taille du texte (display-prefs.js) zooment la page : on ramène les mesures à son échelle
    const { rect: z, view } = contentScale();
    const b = target.getBoundingClientRect(), pad = 6;
    const r = { left: b.left / z, top: b.top / z, width: b.width / z, height: b.height / z, bottom: b.bottom / z };
    Object.assign(spot.style, { left: (r.left - pad) + "px", top: (r.top - pad) + "px", width: (r.width + pad * 2) + "px", height: (r.height + pad * 2) + "px" });
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight, vw = innerWidth / view, vh = innerHeight / view;
    let top = r.bottom + 14;
    if (top + bh > vh - 8) top = Math.max(8, r.top - bh - 14);   // pas de place dessous : au-dessus
    let left = Math.min(Math.max(16, r.left + r.width / 2 - bw / 2), vw - bw - 16);
    Object.assign(bubble.style, { top: top + "px", left: left + "px" });
  }

  // Élément visible ? (certains n'existent qu'en version ordinateur ou mobile)
  const visible = (el) => el && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden";

  function goStep(n){
    if (n >= STEPS.length){ showEnd(); return; }
    setStep(n);
    if (STEPS[n].page !== here()){ location.href = STEPS[n].page; return; }
    showStep(n);
  }

  // Attend que l'élément apparaisse (la page charge ses données), sinon passe à la suite
  function showStep(n, tries = 0){
    if (tries === 0 && document.fonts && document.fonts.status !== "loaded"){ document.fonts.ready.then(() => showStep(n, 1)); return; }
    const st = STEPS[n], el = document.querySelector(st.sel);
    if (el && window.pageReveal) pageReveal(el);   // élément rangé dans un onglet (page-tabs.js)
    if (!visible(el)){
      if (tries < 25){ setTimeout(() => showStep(n, tries + 1), 120); return; }
      goStep(n + 1); return;
    }
    clear(); injectStyles();
    target = el;
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const block = document.createElement("div"); block.className = "tuto-block";   // empêche les clics à côté pendant le tour
    spot = document.createElement("div"); spot.className = "tuto-spot";
    bubble = document.createElement("div"); bubble.className = "tuto-bubble";
    bubble.setAttribute("role", "dialog"); bubble.setAttribute("aria-labelledby", "tuto-b-title");
    const last = n === STEPS.length - 1;
    bubble.innerHTML = `
      <h3 id="tuto-b-title">${st.title}</h3>
      <p>${st.text}</p>
      <div class="tuto-actions">
        <button type="button" class="tuto-skip">Passer</button>
        <span class="tuto-count">${n + 1} / ${STEPS.length}</span>
        <button type="button" class="tuto-next">${last ? "Terminer" : "Suivant"}</button>
      </div>`;
    document.body.append(block, spot, bubble);
    bubble.querySelector(".tuto-skip").onclick = finish;
    bubble.querySelector(".tuto-next").onclick = () => goStep(n + 1);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("keydown", onKey);
    place();
    follow = setInterval(place, 200);
    bubble.querySelector(".tuto-next").focus({ preventScroll: true });
  }

  function showEnd(){
    if (here() !== "index.html"){ setStep("end"); location.href = "index.html"; return; }
    clear(); injectStyles(); setStep(null); markDone();
    const wrap = document.createElement("div");
    wrap.className = "tuto-intro";
    wrap.innerHTML = `
      <div class="tuto-card" role="dialog" aria-modal="true" aria-labelledby="tuto-title">
        <div class="tuto-icon" aria-hidden="true">🎉</div>
        <h2 id="tuto-title">C'est parti !</h2>
        <p>Tu connais l'essentiel. Tu pourras revoir ce tuto à tout moment dans Réglages.</p>
        <div class="tuto-actions" style="justify-content:center;"><button type="button" class="tuto-next">Commencer</button></div>
      </div>`;
    document.body.appendChild(wrap);
    wrap.querySelector(".tuto-next").onclick = () => { clear(); tutoDone(); };
    document.addEventListener("keydown", onKey);
    wrap.querySelector(".tuto-next").focus();
  }

  // ---------- Démarrage ----------
  // Relancer depuis Réglages
  window.restartTuto = function(){ setStep("intro"); location.href = "index.html"; };

  async function start(){  // renvoie true si le tuto s'affiche sur cette page
    build();
    const step = getStep();
    if (step === "intro"){ if (here() === "index.html"){ showIntro(0); return true; } return false; }
    if (step === "end"){ showEnd(); return true; }
    if (step !== null){
      const n = parseInt(step, 10);
      if (!isNaN(n) && STEPS[n] && STEPS[n].page === here()){ showStep(n); return true; }
      if (!isNaN(n) && STEPS[n]) setStep(null);
      return false;
    }
    // Première visite de l'accueil : le compte a-t-il déjà vu le tuto ?
    if (here() !== "index.html") return false;
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) return false;
      try { if (localStorage.getItem("calosport-tuto-done-" + session.user.id)) return false; } catch(e){}
      const { data, error } = await supabaseClient.from("profiles").select("onboarding_completed, tutorial_done_at, app_mode").eq("id", session.user.id).single();
      if (error || !data || !data.onboarding_completed || data.tutorial_done_at) return false;
      if (typeof appModeFromProfile === "function"){ appModeFromProfile(session.user.id, data.app_mode); build(); }
      showIntro(0);
      return true;
    } catch(e){ return false; }
  }

  // Laisser la page se charger (et auth-guard rediriger si besoin) avant d'afficher quoi que ce soit
  const go = () => setTimeout(async () => { if (!await start()) tutoDone(); }, 600);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
