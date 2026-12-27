// « Recherche partout » (chantier 80) : une seule barre pour trouver une page, un réglage, un exercice, une recette
// ou un aliment, et y aller directement. Ouverte par la barre de l'accueil, le menu « Plus » et le menu latéral.
// Pages et réglages : liste de search-index.js. Le reste est lu UNE FOIS à l'ouverture (jamais pendant la frappe),
// avec les mêmes demandes que les pages Nutrition et Sport : hors ligne, leur copie (offline.js) sert donc ici aussi.
// Tout le tri se fait sur l'appareil. Ce qui est tapé n'est ni enregistré ni envoyé, et la cible passe dans l'adresse
// après « # » (page.html#go=…), une partie que le navigateur n'envoie pas au serveur.
(function(){
  const EN = window.i18nLang === "en";
  const T = (s, v) => (typeof window.t === "function" ? window.t(s, v) : s);
  const VERSION = (document.currentScript && document.currentScript.src.match(/\?v=[0-9a-z]+/) || [""])[0];
  const here = () => location.pathname.split("/").pop() || "index.html";
  const hasMode = (m) => !m || typeof appModeHas !== "function" || appModeHas(m);
  const DEBOUNCE_MS = 120, PER_GROUP = 5, MORE_STEP = 20, REFRESH_MS = 30000;
  const GROUPS = [["page", "Pages"], ["setting", "Réglages"], ["exo", "Exercices"], ["rec", "Recettes et repas"], ["food", "Aliments"]];

  // Compte et unités connus (événement envoyé par requireAuth, auth-guard.js)
  const authReady = new Promise(r => document.addEventListener("calosport-auth-ready", r, { once: true }));

  // ---------- comparaison des mots ----------
  const norm = (s) => String(s || "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9%]+/g, " ").trim();
  const SMALL = new Set("a au aux d de des du en et l la le les ma mes mon un une the my of to and for".split(" "));

  // Nombre de fautes entre deux mots (lettre en trop, manquante, changée ou deux lettres inversées)
  function typos(a, b){
    let prev2 = [], prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++){
      const cur = [i];
      for (let j = 1; j <= b.length; j++){
        const same = a[i - 1] === b[j - 1];
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (same ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }
  function wordScore(q, w, fuzzy){
    if (w === q) return 10;
    if (w.startsWith(q)) return 8;
    if (q.length > 3 && q.startsWith(w) && w.length === q.length - 1 && /[sx]$/.test(q)) return 7; // pluriel tapé
    if (q.length >= 3 && w.includes(q)) return 4;
    if (!fuzzy || q.length < 4 || /\d/.test(q)) return 0;
    const max = q.length >= 8 ? 2 : 1;
    // le mot entier, ou son début (mot pas encore fini de taper)
    const tries = [w, w.slice(0, q.length), w.slice(0, q.length + 1), w.slice(0, q.length - 1)];
    const best = Math.min(...tries.filter(x => x.length >= 3 && Math.abs(x.length - q.length) <= max).map(x => typos(q, x)));
    return best <= max ? 3 - best : 0;
  }
  // Un résultat : noms (français, anglais) et autres mots, préparés une seule fois
  function makeItem(o){
    const names = [...new Set((o.names || []).filter(Boolean).map(norm))];
    return { ...o, _names: names, _nw: names.join(" ").split(" "), _ow: norm(o.words).split(" ").filter(Boolean) };
  }
  function score(it, q, words, fuzzy){
    let total = 0;
    for (const w of words){
      let best = 0;
      for (const n of it._nw) best = Math.max(best, wordScore(w, n, fuzzy));
      for (const n of it._ow) best = Math.max(best, wordScore(w, n, fuzzy) * 0.5);
      if (!best) return 0;
      total += best;
    }
    total /= words.length;
    if (it._names.includes(q)) total += 20;
    else if (it._names.some(n => n.startsWith(q))) total += 5;
    return total + (it.own ? 0.5 : 0) - Math.min(it._names[0].length, 80) / 100;
  }
  function searchAll(items, query){
    const q = norm(query);
    let words = q.split(" ").filter(w => w && !SMALL.has(w));
    if (!words.length) words = q.split(" ").filter(Boolean);
    const run = (list, fuzzy) => list.map(it => ({ it, s: score(it, q, words, fuzzy) })).filter(x => x.s > 0).sort((a, b) => b.s - (b.it.low ? 6 : 0) - a.s + (a.it.low ? 6 : 0));
    const by = {};
    GROUPS.forEach(([g]) => { by[g] = run(items.filter(i => i.group === g), false); });
    // Fautes de frappe : seulement si rien ne correspond bien tel quel
    const good = Object.values(by).some(l => l.length && l[0].s >= 6);
    if (!good) GROUPS.forEach(([g]) => { if (!by[g].length) by[g] = run(items.filter(i => i.group === g), true); });
    const out = GROUPS.map(([g, label]) => ({ g, label, list: by[g].map(x => x.it), top: by[g].length ? by[g][0].s : 0 }))
      .filter(x => x.list.length).sort((a, b) => b.top - a.top);
    out.approx = !!out.length && out[0].top < 3; // rien d'exact, seulement des mots proches
    return out;
  }

  // ---------- ce qu'on peut trouver ----------
  const pageItems = () => window.SEARCH_INDEX.filter(e => hasMode(e.mode) && (!e.plus || (window.plusReady && plusReady()))).map(e => makeItem({
    group: e.kind, key: "p:" + e.id, page: e.page, icon: e.mi || (e.kind === "setting" ? "settings" : menuIconForPage(e.page)), short: EN ? e.shortEn : e.short, label: EN ? e.en : e.name, names: [e.name, e.en], words: e.words, top: e.top,
  }));

  let data = [], loadedAt = 0, loading = null, partial = false, dietHidden = [];

  // Recettes Calosport : fichier chargé à part (module : ses noms ne se mélangent pas à ceux de la page)
  function loadScript(file){
    return new Promise(res => {
      const s = document.createElement("script");
      s.type = "module"; s.src = file + VERSION; s.onload = () => res(true); s.onerror = () => res(false);
      document.head.appendChild(s);
    });
  }
  async function caloRecipes(){
    if (!window.CALO_RECIPES) await loadScript("recettes-data.js");
    if (!window.CALO_RECIPES_EN) await loadScript("recettes-data-en.js");
    return window.CALO_RECIPES || null;
  }
  function localDiet(){
    try { return JSON.parse(localStorage.getItem("calosport-diet-" + currentUser.id) || "[]") || []; } catch (e) { return []; }
  }
  async function dietPrefs(){
    if (navigator.onLine === false) return localDiet();
    const { data: p } = await supabaseClient.from("profiles").select("diet_prefs").eq("id", currentUser.id).single();
    return p ? p.diet_prefs || [] : localDiet();
  }
  const enName = (row, kind) => row.user_id ? "" : row.name_en || ((window.NAMES_EN || {})[kind] || {})[row.name] || "";
  const safe = (p, fallback) => p.catch(e => { console.warn("Recherche :", e); partial = true; return fallback; });

  async function getFoods(){
    const all = [];
    for (let from = 0; ; from += 1000){
      const { data: rows, error } = await supabaseClient.from("food_library").select("*").order("name", { ascending: true }).order("id", { ascending: true }).range(from, from + 999);
      if (error || !rows){ partial = true; break; }
      all.push(...rows);
      if (rows.length < 1000) break;
    }
    return all.filter(f => f.name).map(f => {
      const en = enName(f, "foods");
      return makeItem({ group: "food", key: "food:" + f.id, page: "calories.html", icon: "food", label: EN && en ? en : f.name, names: [f.name, en], own: !!f.user_id, low: f.source === "ciqual", // après les aliments courants
        sub: f.calories_per_100g == null ? "" : `${Math.round(kcalToDisplayEnergy(f.calories_per_100g))} ${energyUnitLabel()} / 100 g` });
    });
  }
  async function getExercises(){
    const { data: rows, error } = await supabaseClient.from("exercise_library").select("*")
      .order("muscle_group", { ascending: true }).order("name", { ascending: true });
    if (error || !rows){ partial = true; return []; }
    return rows.filter(e => e.name).map(e => {
      const en = enName(e, "exercises");
      return makeItem({ group: "exo", key: "exo:" + e.id, page: "sport.html", icon: "sport", label: EN && en ? en : e.name, names: [e.name, en], own: !!e.user_id,
        words: `${e.muscle_group || ""} ${e.equipment || ""}`, sub: e.muscle_group ? T(e.muscle_group) : "" });
    });
  }
  async function getCaloRecipes(){
    const [calo, prefs] = await Promise.all([caloRecipes(), safe(dietPrefs(), localDiet())]);
    if (!calo) partial = true;
    dietHidden = [];
    return (calo ? calo.list : []).map(r => {
      const en = (window.CALO_RECIPES_EN || {})[r.id] || [], fr = r.nomFr || r.nom;
      const it = makeItem({ group: "rec", key: "rec:" + r.id, page: "recettes.html", icon: "recipes", label: EN && en[0] ? en[0] : fr, names: [fr, en[0]],
        words: [...r.ing.map(i => i[2]), ...(en[1] || [])].join(" "), sub: T("Recette Calosport") });
      if (calo.fits(r, prefs)) return it;
      dietHidden.push(it); // allergies et régimes : même tri que la page Recettes
      return null;
    }).filter(Boolean);
  }
  async function getOwnRecipes(){
    const { data: rows, error } = await supabaseClient.from("recipes").select("*").eq("user_id", currentUser.id).order("created_at", { ascending: false });
    if (error) partial = true;
    return (rows || []).filter(r => r.name).map(r => {
      const rec = r.kind === "recette";
      return makeItem({ group: "rec", key: rec ? "rec:u-" + r.id : "meal:" + r.id, page: rec ? "recettes.html" : "calories.html", icon: rec ? "star" : "nutrition", own: true,
        label: EN && r.name_en ? r.name_en : r.name, names: [r.name, r.name_en], sub: T(rec ? "Ma recette" : "Mes repas") });
    });
  }
  // Une seule lecture à la fois, au plus une toutes les 30 secondes
  function loadData(){
    if (loading || Date.now() - loadedAt < REFRESH_MS) return loading;
    loading = authReady.then(async () => {
      partial = false;
      const nut = hasMode("nutrition"), sport = hasMode("sport");
      // Chaque partie s'affiche dès qu'elle arrive (hors ligne, une lecture sans copie met plusieurs secondes à échouer)
      const part = async (name, wanted, get) => {
        const list = wanted ? await safe(get(), []) : [];
        data = data.filter(i => i.part !== name).concat(list.map(i => ({ ...i, part: name })));
        if (dlg && dlg.open) render();
      };
      await Promise.all([part("exo", sport, getExercises), part("rec", nut, getCaloRecipes), part("mine", nut, getOwnRecipes), part("food", nut, getFoods)]);
      loadedAt = partial ? 0 : Date.now();
      loading = null;
      if (dlg && dlg.open) render();
    });
    return loading;
  }

  // ---------- fenêtre ----------
  const st = document.createElement("style");
  st.id = "search-style";
  st.textContent = `
    .srch{ border:1px solid var(--line); border-radius:22px; padding:0; margin:8vh auto auto; width:min(620px, calc(100% - 32px)); max-width:none; height:min(640px, 80%); max-height:none;
      background:var(--bg); color:var(--text); font-family:'Work Sans', system-ui, sans-serif; box-shadow:0 20px 50px rgba(0,0,0,.25); overflow:hidden; }
    .srch[open]{ display:flex; flex-direction:column; }
    .srch::backdrop{ background:var(--overlay, rgba(20,26,21,.55)); }
    .srch-head{ display:flex; align-items:center; gap:8px; padding:14px 14px 10px; }
    .srch-input{ flex:1; min-width:0; min-height:48px; padding:0 18px; border:1px solid var(--line); border-radius:999px; background:var(--surface); color:var(--text); font:inherit; font-size:16px; }
    .srch-input:focus-visible{ outline:2px solid var(--lime); outline-offset:1px; }
    .srch-close{ flex-shrink:0; min-height:44px; padding:0 10px; border:0; background:none; color:var(--text); font:inherit; font-size:14px; font-weight:700; cursor:pointer; }
    .srch-info{ padding:0 20px; font-size:13px; line-height:1.45; color:var(--text-muted); }
    .srch-info:empty{ display:none; }
    .srch-list{ flex:1; overflow-y:auto; overscroll-behavior:contain; padding:4px 10px calc(20px + env(safe-area-inset-bottom)); }
    .srch-group{ padding:14px 10px 6px; font-size:12.5px; font-weight:700; color:var(--text-muted); }
    .srch-opt{ display:flex; align-items:center; gap:12px; min-height:50px; padding:7px 10px; border-radius:14px; cursor:pointer; }
    .srch-opt[aria-selected="true"]{ background:var(--lime-dim); }
    .srch-tiles{ display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; padding:0 6px; }
    .srch-tiles .srch-group{ grid-column:1 / -1; padding:14px 4px 0; }
    .srch-tiles .srch-opt{ min-height:64px; padding:10px 12px; border:1px solid var(--line); border-radius:18px; background:var(--surface); }
    .srch-tiles .srch-txt{ font-size:14px; line-height:1.25; }
    .srch-txt{ flex:1; min-width:0; font-size:15px; font-weight:600; line-height:1.3; overflow-wrap:anywhere; }
    .srch-sub{ display:block; margin-top:2px; font-size:12.5px; font-weight:500; color:var(--text-muted); }
    .srch-more{ color:var(--lime); font-weight:700; font-size:14px; padding-left:60px; min-height:44px; }
    .srch-empty{ padding:18px 10px; font-size:14.5px; line-height:1.5; color:var(--text-muted); }
    .srch-hit{ outline:3px solid var(--lime) !important; outline-offset:-3px; border-radius:16px; }
    .more-item.srch-open{ width:100%; font-family:inherit; text-align:left; cursor:pointer; }
    .sidebar-link.srch-open{ width:100%; background:none; border:0; font-family:inherit; text-align:left; cursor:pointer; }
    @media (max-width: 768px){
      .srch{ margin:0; width:100%; height:100%; border:0; border-radius:0; }
      .srch-head{ padding-top:calc(14px + env(safe-area-inset-top)); }
    }`;
  document.head.appendChild(st);

  let dlg = null, input, listEl, infoEl, options = [], active = -1, shown = {}, timer = null, opener = null;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function build(){
    dlg = el("dialog", "srch");
    dlg.setAttribute("aria-label", T("Rechercher dans Calosport"));
    const head = el("div", "srch-head");
    input = el("input", "srch-input");
    Object.entries({ type: "text", inputmode: "search", id: "srch-input", role: "combobox", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "go", maxlength: "60",
      "aria-label": T("Rechercher dans Calosport"), "aria-autocomplete": "list", "aria-expanded": "true", "aria-controls": "srch-list",
      placeholder: T("Que cherches-tu ?"),
    }).forEach(([k, v]) => input.setAttribute(k, v));
    const close = el("button", "srch-close", T("Fermer"));
    close.type = "button"; close.onclick = () => dlg.close();
    head.append(input, close);
    infoEl = el("div", "srch-info"); infoEl.setAttribute("role", "status");
    listEl = el("div", "srch-list"); listEl.id = "srch-list"; listEl.setAttribute("role", "listbox"); listEl.setAttribute("aria-label", T("Résultats"));
    listEl.setAttribute("translate", "no"); // textes déjà traduits ici, noms saisis laissés tels quels
    dlg.append(head, infoEl, listEl);
    document.body.appendChild(dlg);

    input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { shown = {}; active = -1; render(); }, DEBOUNCE_MS); });
    dlg.addEventListener("keydown", onKey);
    listEl.addEventListener("click", e => { const o = e.target.closest("[role=option]"); if (o) choose(options.findIndex(x => x.node === o)); });
    listEl.addEventListener("mousemove", e => { const o = e.target.closest("[role=option]"); if (o) setActive(options.findIndex(x => x.node === o), false); });
    dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("close", () => { clearTimeout(timer); input.value = ""; if (opener && opener.isConnected && opener.offsetParent) opener.focus(); opener = null; });
  }

  function onKey(e){
    if (e.isComposing || e.target !== input) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp"){
      e.preventDefault();
      if (options.length) setActive((active + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length, true);
    } else if (e.key === "Enter"){
      e.preventDefault();
      if (timer){ clearTimeout(timer); timer = null; shown = {}; active = -1; render(); } // Entrée juste après la frappe
      choose(active);
    }
  }
  function setActive(i, scroll){
    if (i < 0 || !options[i]) return;
    if (options[active]) options[active].node.setAttribute("aria-selected", "false");
    active = i;
    options[i].node.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", options[i].node.id);
    if (scroll) options[i].node.scrollIntoView({ block: "nearest" });
  }
  function choose(i){
    const o = options[i];
    if (!o) return;
    if (o.more){ shown[o.more] = (shown[o.more] || PER_GROUP) + MORE_STEP; render(); input.focus(); return; }
    go(o.it);
  }

  function render(){
    timer = null;
    const q = norm(input.value), typed = q.length >= 2;
    const all = [...pageItems(), ...data];
    const groups = typed ? searchAll(all, input.value)
      : [{ g: "top", label: "Raccourcis", list: all.filter(i => i.top) }];
    // Un résultat choisi aux flèches le reste quand d'autres résultats arrivent
    const keep = active > 0 && options[active] ? options[active].it ? options[active].it.key : options[active].more : null;
    options = []; active = -1;
    listEl.textContent = ""; input.removeAttribute("aria-activedescendant");
    const addOption = (box, node, o) => { node.id = "srch-o" + options.length; node.setAttribute("role", "option"); node.setAttribute("aria-selected", "false"); options.push({ ...o, node }); box.appendChild(node); };
    let total = 0;
    groups.forEach(({ g, label, list }) => {
      total += list.length;
      const box = el("div", g === "top" ? "srch-tiles" : ""), title = el("div", "srch-group", T(label));
      title.id = "srch-g-" + g; box.setAttribute("role", "group"); box.setAttribute("aria-labelledby", title.id);
      box.appendChild(title);
      const max = g === "top" ? list.length : shown[g] || PER_GROUP;
      list.slice(0, max).forEach(it => {
        const row = el("div", "srch-opt"), ico = el("span", "mi"), txt = el("span", "srch-txt", g === "top" && it.short || it.label);
        ico.innerHTML = menuIcon(it.icon); // menu-icons.js
        if (it.sub) txt.appendChild(el("span", "srch-sub", it.sub));
        row.append(ico, txt);
        addOption(box, row, { it });
      });
      if (list.length > max) addOption(box, el("div", "srch-opt srch-more", T("Voir plus de résultats ({n})", { n: list.length - max })), { more: g });
      listEl.appendChild(box);
    });
    const hidden = typed && dietHidden.length && searchAll(dietHidden, input.value).length;
    if (typed && !loading && (!total || groups.approx) || typed && !total){
      const msg = el("div", "srch-empty", total ? "" : T(loading ? "Recherche en cours…" : "Aucun résultat. Essaie un autre mot.") + " ");
      const mode = typeof appMode === "function" ? appMode() : "both";
      if (!loading && mode !== "both") msg.append(document.createTextNode(T(mode === "sport"
        ? "La nutrition n'est pas proposée ici : tu utilises Calosport comme carnet de sport (Réglages → Mon usage)."
        : "Le sport n'est pas proposé ici : tu utilises Calosport comme compteur de calories (Réglages → Mon usage).")));
      if (msg.textContent.trim()) listEl.appendChild(msg);
    }
    const info = [];
    if (typed && total) info.push(T(total > 1 ? "{n} résultats" : "{n} résultat", { n: total }));
    if (typed && groups.approx) info.push(T("Rien d'exact : voici ce qui s'en rapproche."));
    if (typed && loading && total) info.push(T("Recherche en cours…"));
    if (typed && hidden) info.push(T("Des recettes sont masquées à cause de tes allergies et régimes."));
    if (!loading && partial) info.push(T("Connexion impossible : seuls les pages, les réglages et ce qui est déjà en copie sur l'appareil sont proposés."));
    infoEl.textContent = info.join(" · ");
    const kept = keep ? options.findIndex(o => (o.it ? o.it.key : o.more) === keep) : -1;
    if (kept > 0) setActive(kept, true);
    else { if (typed) setActive(0, false); listEl.scrollTop = 0; }
  }

  window.openSearch = function(){
    if (!dlg) build();
    if (dlg.open) return;
    opener = document.activeElement;
    if (typeof closeMoreMenu === "function") closeMoreMenu();
    shown = {}; active = -1; input.value = "";
    loadData();
    dlg.showModal();
    render();
    input.focus();
  };

  // ---------- aller à la cible ----------
  function go(it){
    opener = null; // ne pas rendre le focus au bouton : on part
    dlg.close();
    if (it.page === here()) run(it.key);
    else location.href = it.page + "#go=" + it.key;
  }

  const visible = (sel) => { const e = document.querySelector(sel); return e && e.getClientRects().length ? e : null; };
  async function until(fn, ms){
    for (const end = Date.now() + ms; ; ){
      let v = null;
      try { v = fn(); } catch (e) {}
      if (v || Date.now() > end) return v || null;
      await new Promise(r => setTimeout(r, 100));
    }
  }
  // Élément cherché : dès qu'il existe, l'onglet et les blocs repliés qui le contiennent s'ouvrent (page-tabs.js), une seule fois
  function finder(sel){
    let done = false;
    return () => {
      const e = document.querySelector(sel);
      if (e && !done && window.pageReveal){ done = true; window.pageReveal(e); }
      return visible(sel);
    };
  }
  // Données à attendre avant d'appuyer (champ « wait » de search-index.js)
  const WAITS = {
    steps: () => typeof stepsReady !== "undefined" && stepsReady, // carte affichée seulement une fois le compte lu (steps.js)
    mood: () => typeof moodReady !== "undefined" && moodReady, // carte affichée seulement une fois le compte lu (mood.js)
    coach: () => typeof coachReady !== "undefined" && coachReady,
    foods: () => typeof FOOD_LIBRARY !== "undefined" && FOOD_LIBRARY.length > 0,
    settings: () => document.getElementById("profile-name-preview").textContent.trim() !== "—",
  };

  // Amène l'élément à l'écran et le met en valeur ; il est suivi quelques secondes, car la page finit de se remplir
  function highlight(e){
    if (e.tagName === "DETAILS") e.open = true;
    const target = e.closest(".settings-row, .card") || e;
    const place = () => { target.scrollIntoView({ block: target.offsetHeight > innerHeight * 0.6 ? "start" : "center" }); return target.getBoundingClientRect().top; };
    if (!target.hasAttribute("tabindex") && target.tabIndex < 0) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.style.scrollMarginTop = "16px";
    target.classList.add("srch-hit");
    let top = place(), stop = false;
    const EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"], end = () => { stop = true; };
    EVENTS.forEach(n => addEventListener(n, end, { passive: true, once: true }));
    const t0 = Date.now(), iv = setInterval(() => {
      if (!stop && Math.abs(target.getBoundingClientRect().top - top) > 4) top = place();
      if (stop || Date.now() - t0 > 4000){ clearInterval(iv); EVENTS.forEach(n => removeEventListener(n, end)); setTimeout(() => target.classList.remove("srch-hit"), stop ? 600 : 0); }
    }, 200);
  }

  async function openPage(id){
    const e = window.SEARCH_INDEX.find(x => x.id === id && x.page === here());
    if (!e) return;
    if (e.wait) await until(WAITS[e.wait], 5000);
    if (e.click){
      const b = await until(finder(e.click), 8000);
      if (!b) return;
      b.click();
    }
    if (e.show){
      const block = () => { const s = document.querySelector(e.show); return s && s.closest("[data-block][hidden]"); };
      const find = finder(e.show);
      await until(() => find() || block(), 8000);
      const s = visible(e.show);
      if (s) highlight(s);
      else if (block()) appAlert(T("Ce bloc est masqué sur ton accueil. Tu peux le réafficher dans Réglages → Accueil."));
    } else if (!e.click) window.scrollTo(0, 0);
  }

  const OPEN = {
    async food(id){
      await until(WAITS.foods, 8000);
      const f = FOOD_LIBRARY.find(x => x.id === id);
      if (!f) return false;
      openModal(mealTypeNow());
      selectFood(f);
    },
    async exo(id){
      await until(() => EXERCISE_LIBRARY.length > 0, 8000);
      const e = EXERCISE_LIBRARY.find(x => x.id === id);
      if (!e) return false;
      openExerciseHistory(e.name);
    },
    async rec(id){
      if (!await until(() => ALL().some(r => r.id === id), 8000)) return false;
      openRecipe(id);
    },
    async meal(id){
      const b = await until(finder(`[onclick="logRecipe('${id}')"]`), 8000);
      if (!b) return false;
      highlight(b.closest(".recipe-row") || b);
    },
  };

  async function run(key){
    const m = String(key).match(/^(p|food|exo|rec|meal):([\w-]+)$/);
    if (!m) return;
    await authReady;
    if (document.readyState === "loading") await new Promise(r => document.addEventListener("DOMContentLoaded", r, { once: true })); // tous les scripts de la page sont là
    await new Promise(r => setTimeout(r, 0)); // laisse la page faire son premier affichage
    if (m[1] === "p") return openPage(m[2]);
    if (await OPEN[m[1]](m[2]) === false) appAlert(T("Introuvable : cet élément a été supprimé, ou n'est pas disponible sans connexion."));
  }

  // Arrivée depuis une autre page
  const arrived = location.hash.match(/^#go=([\w:-]+)$/);
  if (arrived){
    history.replaceState(null, "", location.pathname + location.search);
    run(arrived[1]);
  }

  // ---------- entrées dans les menus ----------
  const ICON = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>`;
  function menuButton(cls, html){
    const b = el("button", cls + " srch-open");
    b.type = "button"; b.setAttribute("aria-haspopup", "dialog"); b.innerHTML = html; b.onclick = () => window.openSearch();
    return b;
  }
  const more = document.querySelector(".more-sheet-title"), side = document.querySelector(".sidebar-nav");
  if (more) more.after(menuButton("more-item", `${ICON} Rechercher`));
  if (side) side.prepend(menuButton("sidebar-link", `<div class="dot"></div>${ICON} Rechercher`));
})();
