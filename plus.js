// Calosport+ : qui a accès à quoi. Chargé dans le <head> des pages de l'appli, juste après display-prefs.js.
//
// L'état du compte vient de la base (my_plus, schema_v92) et est copié sur l'appareil (localStorage calosport-plus-<id> = { s, at }) :
// affichage immédiat, et hors ligne. Tant que Calosport+ n'est pas lancé, ou si l'état est inconnu, tout est ouvert et rien n'est affiché.
//
// Pour réserver une fonction à Calosport+ :
//   if (plusLocked("plan")) { boite.innerHTML = plusLockHtml("plan"); return; }   carte à la place du contenu
//   if (plusLocked("plan")) return plusAsk("plan");                               fenêtre quand on touche un bouton
// et l'ajouter à PLUS_FEATURES (+ i18n-en.js, plus.html). La page se redessine sur l'événement « calosport-plus » si elle l'écoute,
// sinon elle est relue. Ne jamais supprimer ni cacher une donnée de la personne : seul l'outil se ferme.
// Ces verrous sont un affichage ; les seules limites vérifiées par la base sont les photos et « Mes repas » (5 en gratuit).
(function(){
  const F = window.PLUS_FEATURES = {
    plan:        { t: "Ta semaine de repas, prête en un appui", d: "Sept jours de repas ajustés à ton objectif, et la liste de courses qui se remplit toute seule." },
    recipes:     { t: "Cette recette fait partie de Calosport+", d: "En gratuit, tu choisis 12 recettes, et toutes les tiennes restent ouvertes. Avec Calosport+, tu les as toutes." },
    programs:    { t: "Ce programme fait partie de Calosport+", d: "Le programme Full body reste gratuit. Avec Calosport+, tu ouvres tous les autres." },
    generator:   { t: "Un programme créé pour toi", d: "Réponds à 4 questions : tes séances des 4 à 8 prochaines semaines se planifient toutes seules." },
    progression: { t: "La bonne charge, à chaque série", d: "Calosport+ te propose les charges et les répétitions à viser, d'après ta dernière séance." },
    autogoal:    { t: "Un objectif qui suit tes vrais résultats", d: "Tes repas et tes pesées sont comparés toutes les 2 semaines, et l'ajustement utile t'est proposé." },
    daycal:      { t: "Plus de calories les jours de séance", d: "Un peu plus quand tu t'entraînes, un peu moins au repos : la moyenne de la semaine ne change pas." },
    stats:       { t: "Comprends ce qui te fait progresser", d: "Prévision de ton poids, effet de tes habitudes, volume par muscle et records par nombre de répétitions." },
    report:      { t: "Ton bilan complet du mois", d: "Exercice le plus amélioré, répartition par muscle, et un PDF à garder ou à montrer." },
    photos:      { t: "Tes photos, sans limite", d: "En gratuit, tu peux garder 5 photos de progression. Avec Calosport+, autant que tu veux." },
    meals:       { t: "Tes repas enregistrés, sans limite", d: "En gratuit, tu peux garder 5 repas enregistrés. Avec Calosport+, autant que tu veux." },
    coach:       { t: "Ton coach de la semaine", d: "Trois conseils simples, tirés de tes repas, de tes séances et de ton sommeil des 7 derniers jours." },
    short:       { t: "Ta séance, même sans le temps", d: "Dis combien de minutes tu as : Calosport garde les exercices les plus importants." },
    batch:       { t: "Cuisine ta semaine en une fois", d: "Un guide mélange les étapes de tes plats, lance les minuteurs et range les portions à la fin." },
    resto:       { t: "Le resto sans calculer", d: "Réserve des calories pour ce soir : tes autres repas du jour s'adaptent, sans rien sauter." },
    balance:     { t: "Aucun muscle oublié", d: "Calosport repère le muscle que tu travailles trop peu et te propose l'exercice à ajouter." },
    adapt:       { t: "Un programme qui s'adapte à toi", d: "Séances manquées ou fatigue : la suite de ton programme est recalculée en un appui." },
    swap:        { t: "Remplace un ingrédient", d: "Il t'en manque un ou tu ne l'aimes pas ? Choisis-en un autre, les calories sont recalculées." },
    compare:     { t: "Compare tes séances et tes mois", d: "Deux séances ou deux mois côte à côte, pour voir ce qui a vraiment changé." },
    running:     { t: "De 0 à 5 km, puis 10 km", d: "Un programme de course semaine par semaine, avec des séances guidées placées dans ton calendrier." },
    colors:      { t: "L'appli à tes couleurs", d: "Océan, Prune, Terracotta ou Ardoise : choisis l'ambiance qui te plaît." },
  };
  window.PLUS_FREE_LIMIT = 5;                                   // photos et « Mes repas » : même nombre que dans schema_v92
  window.PLUS_PRICES = { month: 2.99, year: 19.99, life: 49.99 }; // affichage seulement : le vrai prix est dans supabase/functions/plus
  const DAY = 864e5, FRESH = 10 * 60e3, opened = Date.now(), html = document.documentElement;
  let S = null, at = 0, uid = null, shown = null, busy = null;

  const tr = (s, v) => typeof window.t === "function" ? window.t(s, v) : s;
  const key = () => "calosport-plus-" + uid;
  function findUid(){
    try { if (typeof currentUser !== "undefined" && currentUser) return currentUser.id; } catch (e){}
    try { const s = JSON.parse(localStorage.getItem("sb-chudgiyvesnjftggbpyx-auth-token")); return ((s.currentSession || s).user || {}).id || null; } catch (e){ return null; }
  }
  function load(){
    uid = findUid(); S = null; at = 0;
    try { const c = uid && JSON.parse(localStorage.getItem(key())); if (c && c.s && typeof c.s.launched === "boolean"){ S = c.s; at = c.at || 0; } } catch (e){}
  }
  // L'essai et l'abonnement ont une fin : vérifiée aussi sans réseau (abonnement : 7 jours de marge, le renouvellement se fait en ligne)
  function active(){
    if (!S || !S.launched) return true;
    if (!S.active) return false;
    if (S.source === "trial") return Date.parse(S.until) > Date.now();
    if (S.source === "sub") return Date.parse(S.until) + 7 * DAY > Date.now();
    return true;
  }
  const mode = () => !S || !S.launched ? "off" : active() ? "on" : "free";
  function paint(){
    const m = mode();
    html.classList.toggle("plus-ready", m !== "off");           // les mentions de Calosport+ ne s'affichent qu'une fois lancé
    html.classList.toggle("plus-free", m === "free");
    html.classList.toggle("plus-on", m === "on");
    if (m === shown) return;
    const before = shown; shown = m;
    if (before === null) return;
    const e = new CustomEvent("calosport-plus", { cancelable: true, detail: { mode: m } });
    document.dispatchEvent(e);
    // La page a été dessinée avec l'ancien état : on la relit, seulement si rien n'est en cours (sinon ce sera à la page suivante)
    if (!e.defaultPrevented && (before === "free") !== (m === "free") && Date.now() - opened < 10000 && !document.querySelector("dialog[open], .modal-overlay.open, .more-overlay.open, [data-plus-stay]")
        && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "") && !(typeof live !== "undefined" && live && live.exercises) && onceReload()) location.reload();
  }
  // Jamais deux fois de suite : si l'état ne peut pas être gardé (stockage plein ou bloqué), la page se relirait sans fin
  function onceReload(){
    try {
      const k = "calosport-plus-reload", last = +sessionStorage.getItem(k) || 0;
      if (Date.now() - last < 60e3) return false;
      sessionStorage.setItem(k, Date.now()); return sessionStorage.getItem(k) !== null;
    } catch (e){ return false; }
  }
  async function refresh(force){
    if (busy) return busy;
    if (!uid || navigator.onLine === false || (!force && S && Date.now() - at < FRESH)) return S;
    const who = uid, was = at;
    busy = (async () => {
      try {
        const { data, error } = await supabaseClient.rpc("my_plus");
        if (at !== was){}   // état reçu entre-temps (choix d'une recette, essai) : le plus récent gagne
        else if (!error && data && typeof data.launched === "boolean" && who === uid) set(data);
        else if (error && !S && /my_plus/.test(error.message || "")) set({ launched: false, active: true });   // base sans schema_v92
      } catch (e){} finally { busy = null; }
      return S;
    })();
    return busy;
  }
  function set(s){
    const picks = o => JSON.stringify(o ? [o.picks, o.swap_on] : null), moved = picks(S) !== picks(s);
    S = s; at = Date.now();
    try { localStorage.setItem(key(), JSON.stringify({ s, at })); } catch (e){}
    paint();
    if (moved) document.dispatchEvent(new CustomEvent("calosport-picks"));   // recipe-picks.js
  }

  window.plusState = () => S;
  window.plusReady = () => mode() !== "off";
  window.plusActive = active;
  window.plusLocked = () => mode() === "free";
  window.plusRefresh = refresh;
  window.plusSet = set;
  const mark = '<span class="plus-mark" aria-hidden="true">✦</span>';
  window.plusTag = () => plusLocked() ? '<span class="plus-tag" role="img" aria-label="Calosport+" title="Calosport+">✦</span>' : "";
  // Carte affichée à la place d'une fonction réservée. opts.text remplace la phrase, opts.small = une ligne.
  window.plusLockHtml = (f, opts = {}) => opts.small
    ? `<a class="plus-line" href="plus.html?de=${f}">${mark}<span>${escHtml(tr(opts.text || F[f].t))}</span></a>`
    : `<div class="plus-lock">${mark}<div class="plus-lock-t">${escHtml(tr(opts.title || F[f].t))}</div><p>${escHtml(tr(opts.text || F[f].d))}</p><a class="plus-go" href="plus.html?de=${f}">Découvrir Calosport+</a></div>`;
  window.plusAsk = async (f) => {
    if (await appConfirm("✦ " + tr(F[f].t) + "\n\n" + tr(F[f].d), { ok: "Découvrir Calosport+", cancel: "Plus tard" })) location.href = "plus.html?de=" + f;
    return false;
  };

  const st = document.createElement("style");
  st.id = "plus-style";
  st.textContent = `
    :root{ --plus: #E9C46A; } :root[data-theme="light"]{ --plus: #7A560F; }
    html:not(.plus-ready) .plus-only{ display:none !important; }
    html:not(.plus-free) .plus-free-only{ display:none !important; }
    .plus-mark, .plus-tag{ color: var(--plus); font-weight:700; }
    .plus-tag{ display:inline-block; margin-left:5px; font-size:.9em; line-height:1; }
    [aria-selected="true"] > .plus-tag, .active > .plus-tag{ color:inherit; }
    .plus-lock{ display:flex; flex-direction:column; align-items:flex-start; gap:6px; padding:18px; border:1.5px dashed color-mix(in srgb, var(--plus) 60%, transparent); border-radius:18px; background:color-mix(in srgb, var(--plus) 7%, transparent); color:var(--text); text-align:left; }
    .plus-lock .plus-mark{ font-size:20px; line-height:1; }
    .plus-lock-t{ font-family:'Fraunces', serif; font-weight:700; font-size:17px; line-height:1.3; }
    .plus-lock p{ margin:0; font-size:14px; line-height:1.5; color:var(--text-muted); }
    .plus-go{ display:inline-flex; align-items:center; justify-content:center; min-height:44px; margin-top:8px; padding:0 20px; border:1.5px solid var(--plus); border-radius:999px; color:var(--text); font-weight:700; font-size:14px; text-decoration:none; }
    .plus-line{ display:inline-flex; align-items:center; gap:7px; min-height:36px; color:var(--text-muted); font-size:13px; font-weight:600; text-decoration:underline; text-decoration-color:color-mix(in srgb, var(--plus) 60%, transparent); text-underline-offset:3px; }
    .plus-go:hover{ background:color-mix(in srgb, var(--plus) 14%, transparent); }
    .plus-go:focus-visible, .plus-line:focus-visible{ outline:2px solid var(--plus); outline-offset:2px; }
    .plus-count{ font-size:12.5px; color:var(--text-muted); font-weight:600; }`;
  (document.head || html).appendChild(st);

  load(); paint();
  document.addEventListener("calosport-auth-ready", () => { if (findUid() !== uid || !S) load(); paint(); refresh(); });
  window.addEventListener("online", () => refresh());
  document.addEventListener("visibilitychange", () => { if (!document.hidden && uid){ paint(); refresh(); } });
})();
