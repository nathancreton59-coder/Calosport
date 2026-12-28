// Test « Texte plus grand et contrastes renforcés » (chantier 82, display-prefs.js), avec la fausse base :
//  usage     : réglages, aperçu immédiat, posé avant le premier affichage, prefers-contrast, impression, image partagée, anglais, recherche
//  affichage : toutes les pages et les principales fenêtres en « Grand » et « Très grand » à 320, 390, 768 et 1280 px, comparées à la
//              taille normale : pas de défilement horizontal, rien de coupé ni sorti de son cadre, chaque bouton atteignable
//  contraste : contrastes renforcés, thèmes clair et sombre : 4,5:1 (texte), 3:1 (grand texte, bordure des champs et des boutons)
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/texte-contraste-check.js
// PART=usage | affichage | contraste ; W=320 ; VIEW=chrono (nom d'une vue) ; SHOT=dossier (captures de chaque vue)
const { chromium } = require("playwright");
const fs = require("fs");
const DIR = __dirname;
const P = require(DIR + "/personas.js");
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(DIR + "/schema.json", "utf8"));
const BASE = process.env.BASE || "http://localhost:8765/";
const { PART, W, VIEW, SHOT } = process.env;
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };

function buildDb(){
  const p = P.all().find(x => !x.fresh && x.food && x.sport && x.type === "intensif");
  const db = P.buildDb(p), uid = p.id, now = new Date(), iso = now.toISOString(), key = (d) => d.toLocaleDateString("sv");
  db.profiles.forEach(x => { x.tutorial_done_at = iso; x.diet_prefs = ["lactose"]; x.weekly_workout_goal = 3; });
  db.prepared_meals = [{ id: "prep-1", user_id: uid, name: "Chili con carne aux haricots rouges", name_en: null, source: "aliments", portions_total: 4, portions_left: 3, calories: 520, protein_g: 38, carbs_g: 45, fat_g: 18, weight_g: 350, prepared_on: key(now), created_at: iso }];
  db.recurring_meals = [{ id: "rec-1", user_id: uid, recipe_id: null, food_library_id: null, name: "Skyr nature", weight_g: 150, calories: 90, protein_g: 15, carbs_g: 6, fat_g: 0, meal_type: "collation", days: [0, 1, 2, 3, 4, 5, 6], created_at: iso }];
  db.workouts = (db.workouts || []).filter(w => w.completed || !w.scheduled_at || key(new Date(w.scheduled_at)) !== key(now));
  db.workouts.push({ id: "w-new", user_id: uid, name: "Haut du corps (force)", workout_type: "musculation", scheduled_at: iso, created_at: iso, completed: false, is_deload: false });
  db.exercises.push({ id: "e-1", workout_id: "w-new", name: "Développé couché haltères incliné", sets: 4, reps: 8, weight_kg: 100, position: 0, rest_seconds: 90 },
    { id: "e-2", workout_id: "w-new", name: "Course à pied", sets: 1, reps: 1, position: 1, rest_seconds: 0, muscle_group: "Cardio" });
  db.meal_plans = [{ user_id: uid, plan: {}, updated_at: iso, shopping: [{ k: "n:riz", n: "Riz basmati", g: 500, r: "🥫 Épicerie", c: false },
    { k: "n:oeuf", n: "Œufs", g: 330, r: "🥩 Viandes, poissons, œufs", pc: 55, c: true }, { k: "m:1", n: "Papier cuisson", g: null, r: "📝 Autres", m: true, c: false }] }];
  db.__friends = [{ friendship_id: "f1", friend_id: "ami-1", username: "lea", full_name: "Léa", status: "accepted", xp_total: 10 }];
  // réglages et données des chantiers 64, 71 à 73, 75, 77 à 79
  const day = (n) => { const d = new Date(now); d.setDate(d.getDate() - n); return d; };
  db.profiles.forEach(x => Object.assign(x, { steps_enabled: true, steps_goal: 12000, mood_enabled: true, mood_consent_at: iso, friend_sees: ["workouts", "loads", "records", "level"] }));
  db.workouts.forEach(w => { w.friends_hidden = false; });
  db.step_logs = [0, 1, 2, 3].map(n => ({ id: "st-" + n, user_id: uid, step_date: key(day(n)), steps: 11200 - n * 900, updated_at: iso }));
  db.mood_logs = [0, 1, 2].map(n => ({ id: "mo-" + n, user_id: uid, mood_date: key(day(n)), mood: 1, updated_at: iso }));   // trois « Très bas » : message de soutien affiché
  db.self_letters = [{ id: "33333333-0000-4000-8000-000000000001", user_id: uid, body: "Tiens bon, tu le fais pour toi.\nEt sois fier de ce que tu as déjà fait.", kind: "date", open_on: key(day(1)), target_kg: null, goal_dir: null, goal_since: null, created_at: day(60).toISOString(), opened_at: null },
    { id: "33333333-0000-4000-8000-000000000002", user_id: uid, body: "Plus tard.", kind: "date", open_on: key(day(-90)), target_kg: null, goal_dir: null, goal_since: null, created_at: day(30).toISOString(), opened_at: null }];
  db.food_reports = [];
  db.__cheers = { received: ["courage", "repos", "bravo"].map((phrase, n) => ({ id: "c" + n, friend_id: "ami-1", name: "Léa Martin-Dubois", phrase, created_at: day(n).toISOString(), seen: n > 0 })), sent: [] };
  db.__teams = teams(key(day(3)), key(day(-3)));
  return db;
}
function teams(start_date, end_date){
  const base = { start_date, end_date, metric: "workouts", planned: 4, is_creator: false, creator_name: "Léa Martin-Dubois", my_status: "accepted", my_team: null, accepted_count: 4, invited_count: 0, strangers: 1, final: false, goal: null };
  const p = (name, score, team = null, is_me = false) => ({ is_me, team, status: "accepted", name, score });
  return [
    { ...base, id: "g-run", mode: "group", title: "Objectif commun", metric: "water_ml", goal: 60000, summary: { n: 4, total: 41500, goal: 60000, valid: true, reached: false }, people: [p("Léa Martin-Dubois", 18000), p("Moi", 12500, null, true), p("Tom", 11000), p(null, 0)] },
    { ...base, id: "g-inv", mode: "group", title: "Janvier à nous", goal: 24, my_status: "invited", accepted_count: 2, invited_count: 2, summary: null, people: null },
    { ...base, id: "d-run", mode: "duo", title: "2 contre 2", my_team: 2, summary: { n1: 2, n2: 2, total1: 5, total2: 7, value1: 5, value2: 7, average: false, valid: true, winner: 2 }, people: [p("Léa Martin-Dubois", 5, 1), p("Tom", 0, 1), p("Moi", 4, 2, true), p("Eva", 3, 2)] },
  ];
}
const DB = JSON.stringify(buildDb()), UID = JSON.parse(DB).profiles[0].id;
const LIVE = "sport.html?start=1";
// [nom, page, action (texte JS exécuté dans la page), élément qui doit être affiché]
const VIEWS = [
  ["bienvenue", "bienvenue.html"], ["calculateur", "calculateur-calories.html"], ["recettes-publiques", "recettes-sportives.html"], ["1rm", "calcul-1rm.html"], ["allures", "allures-course.html"], ["carnet", "carnet-musculation.html"], ["programmes", "programmes-musculation.html"], ["etirements", "etirements.html"], ["chrono-public", "chrono-intervalles.html"], ["introuvable", "404.html"], ["accueil", "index.html"], ["ajout-rapide-accueil", "index.html", "openQuickAdd()", "#quick-overlay.open"],
  ["signaler", "settings.html", "openReport(); document.querySelector(\"[name=rep-kind]\").click()", "#report-overlay.open"], ["signaler-personne", "social.html", "openReport({ userId: \"x\", name: \"Léa\" })", "#report-overlay.open"],
  ["menu-plus", "index.html", "openMoreMenu()", "#more-overlay.open"], ["recherche", "index.html", "openSearch()", ".srch[open]"],
  ["bilan-semaine", "index.html?bilan=1", "", ".bilan-card"], ["annee", "index.html?annee=1", "", ".yr-card, .yr-overlay"],
  ["nutrition", "calories.html"], ["aliment", "calories.html", "openModal()", "#modal-overlay.open"],
  ["ajout-rapide", "calories.html", "openModal(); openQuickAdd()", "#modal-overlay.open"],
  ["preparer", "calories.html", "openPrepareModal()", "#prep-overlay.open"], ["repas-habituel", "calories.html", "openRecurringModal()", "#recurring-overlay.open"],
  ["mon-repas", "calories.html", "openCreateRecipeModal()", "#recipe-overlay.open"],
  ["complements", "calories.html?tab=supplements"], ["complement", "calories.html?tab=supplements", "openAddSupplementModal()", "#supp-overlay.open"],
  ["recettes", "recettes.html"], ["recette", "recettes.html", "openRecipe(RECIPES[0].id)", "#rec-overlay.open"],
  ["creer-recette", "recettes.html", "openRecipeForm()", "#rf-overlay.open"], ["frigo", "recettes.html?tab=frigo"], ["ma-semaine", "recettes.html?tab=plan"], ["courses", "recettes.html?tab=courses"],
  ["sport", "sport.html"], ["nouvelle-seance", "sport.html", "openWorkoutModal()", "#workout-modal-overlay.open"],
  ["programmes", "sport.html", "openProgramsOverlay()", "#programs-overlay.open"], ["generateur", "sport.html", "openProgramGenerator()", "#programs-overlay.open"],
  ["records", "sport.html", "openRecords()", "#records-overlay.open"], ["douleur", "sport.html", "openPainModal()", "#pain-overlay"],
  ["zones-course", "sport.html?tab=resultats", "document.querySelector('#rz-toggle').click()"],
  ["chrono", "sport.html", "openIntervalTimer()", "#it-overlay"], ["chrono-lance", "sport.html", "openIntervalTimer(); document.querySelector('#it-overlay .it-start, #it-overlay [onclick*=\"Start\"]').click()", "#it-overlay .it-time"],
  ["etirements", "sport.html", "openMobility()", "#mob-overlay"], ["etirements-lance", "sport.html", "openMobility(); document.querySelector('.mob-routine').click()", "#mob-overlay"],
  ["seance", LIVE, "", "#live-overlay.open"], ["seance-repos", LIVE, "document.querySelector('.set-row.current .set-validate').click()", "#live-overlay.open"],
  ["fiche-exercice", LIVE, "openGuide('Squat')", ".eg-dialog .eg-draw"], ["choisir-exercice", "sport.html", "openExoPicker(null, {}); pickerFilter = 'Tous'; drawExoPicker()", "#exo-picker-overlay .eg-pick"],
  ["tempo", LIVE, "document.querySelector('[onclick^=\"openTempo\"], [onclick^=\"tempoOpen\"]').click()", "#tempo-overlay"],
  ["tests-forme", "sport.html", "openFitnessTests()", "#ft-overlay"], ["test-forme", "sport.html", "openFitnessTests(); document.querySelector('[data-test]').click()", "#ft-overlay"],
  ["test-forme-noter", "sport.html", "openFitnessTests(); document.querySelector('[data-test]').click(); ftForm()", "#ft-overlay"],
  ["prix", "recettes.html?tab=courses", "document.querySelector('.sp-btn').click()", "#sp-dialog[open]"],
  ["progression", "progress.html"], ["objectifs", "objectifs.html"], ["calendrier", "calendar.html"], ["calendrier-jour", "calendar.html", "{ const d = new Date(); openDayModal(d.toLocaleDateString('sv'), d.getFullYear(), d.getMonth(), d.getDate()); }", "#day-overlay.open"],
  // onglets (chantier 86)
  ["nutrition-raccourcis", "calories.html?tab=raccourcis", "drinksShowAll()"], ["sport-programmes", "sport.html?tab=programmes"], ["sport-resultats", "sport.html?tab=resultats"], ["carte-corps", "sport.html", "document.getElementById('body-map').open = true"],
  ["progression-sport", "progress.html?tab=sport"], ["progression-habitudes", "progress.html?tab=habitudes"], ["progression-succes", "progress.html?tab=succes", "toggleAllBadges()"], ["progression-ouvert", "progress.html", "document.querySelectorAll('details.fold').forEach(d => { d.open = true; }); 0"],
  ["reglages-ouvert", "settings.html", "document.querySelectorAll('details').forEach(d => { d.open = true; }); 0"], ["objectifs-avances", "objectifs.html", "document.getElementById('adv').open = true"], ["accueil-ouvert", "index.html", "document.querySelectorAll('.water-more, .wr-more').forEach(d => { d.open = true; }); 0"],
  ["bibliotheque", "library.html"], ["flux", "social.html"], ["amis", "social.html?tab=amis", "document.querySelector('#social-tab-amis').click()"], ["defis", "social.html?tab=defis"],
  ["bilan-mensuel", "monthly-report.html"], ["bilan-pdf", "monthly-report.html", "openPdfDialog()", "#pdf-overlay.open"],
  ["reglages", "settings.html"], ["profil", "settings.html", "openEditProfileModal()", "#edit-profile-overlay.open"], ["importer", "settings.html", "openImportModal()", "#import-overlay.open"],
  ["confidentialite", "settings.html", "openPolicyModal()", "#policy-overlay.open"], ["message", "settings.html", "appConfirm('Supprimer cette séance ? Cette action est définitive.', { ok: 'Supprimer', danger: true }); 0", ".app-dialog[open]"],
  ["connexion", "login.html"], ["mdp-demande", "mot-de-passe.html"], ["mdp-choisir", "mot-de-passe.html", "location.hash = 'jeton=' + 'a1b2'.repeat(14)", "#choose #pw"], ["legal", "legal.html"], ["aide", "aide.html", "document.querySelectorAll('details').forEach(d => d.open = true)", "#signaler"], ["accord", "consent.html"], ["inscription", "onboarding.html"],
  // chantiers 64, 71 à 73, 75, 77 à 79
  ["pas-humeur", "index.html", "document.querySelector('#block-mood').scrollIntoView(); moodHelpToggle()", "#block-mood"], ["pas-objectif", "index.html", "stepsChangeGoal()", ".app-dialog[open]"],
  ["signaler", "calories.html", "openModal(); selectFood(FOOD_LIBRARY.find(f => !f.user_id && f.id)); setTimeout(() => document.querySelector('#food-report-row button').click(), 300)", "#food-report-overlay"],
  ["cycle", "progress.html#cycle-card", "document.getElementById('cycle-details').open = true; cyForm('')", "#cycle-card #cy-s"], ["lettre", "progress.html", "document.querySelector('#letter-card').scrollIntoView()", "#letter-card"],
  ["lettre-ecrire", "progress.html", "ltLetters.length = 0; letterWrite()", ".lt-dialog[open]"], ["lettre-ouverte", "progress.html", "letterOpen('33333333-0000-4000-8000-000000000001')", ".lt-dialog[open]"],
  ["encourager", "social.html?tab=amis", "document.querySelector('#social-tab-amis').click(); cheerOpen(document.querySelector('#friends-list button[onclick^=\"cheerOpen\"], button[onclick^=\"cheerOpen\"]'))", ".cheer-dialog[open]"],
  ["defi-equipe", "social.html?tab=defis", "chToggleForm(true); tcSetMode('duo')", "#ch-form"], ["amis-voient", "settings.html", "fvPreview()", "dialog[open]"], ["seances-cachees", "settings.html", "fvPast()", "dialog[open]"],
].filter(v => !VIEW || VIEW.split(",").includes(v[0]));

// ---------- contrôles faits dans la page ----------
function measure(W){   // W = vraie largeur de l'écran : en mode téléphone, innerWidth grandit avec ce qui déborde
  for (const e of [document.scrollingElement, ...document.querySelectorAll("*")]) if (e.scrollTop) e.scrollTop = 0;   // Range mesure mal un texte zoomé dans une page défilée
  const vis = (e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 0.5 && b.height > 0.5 && s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0; };
  const nm = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/).join(".") : "") + " « " + (e.innerText || e.value || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 30) + " »";
  const key = (e) => e.tagName + "#" + e.id + "." + (typeof e.className === "string" ? e.className : "");
  const out = [], add = (type, e) => { if (out.length < 400) out.push({ k: type + " " + key(e), m: type + " : " + nm(e) }); };
  if (document.documentElement.scrollWidth > W + 1) out.push({ k: "scroll", m: "défilement horizontal de la page (" + document.documentElement.scrollWidth + ")" });
  // éléments qui élargissent la page (les premiers responsables)
  for (const e of document.body.querySelectorAll("*")){ const b = e.getBoundingClientRect(); if (b.width && b.right > W + 1 && b.left < W && getComputedStyle(e).position !== "fixed" && !e.closest("svg *") && !(function(p){ for (; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX !== "visible" || s.position === "fixed") return true; } })(e.parentElement)) add("élargit la page", e); }
  // défile en largeur (liste, tableau) : ce qui dépasse y reste accessible
  const scroller = (e) => { for (let p = e; p && p !== document.body; p = p.parentElement){ const s = getComputedStyle(p); if (/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1 && p.scrollHeight <= p.clientHeight + 1) return true; } return false; };
  const root = document.body, all = [...root.querySelectorAll("*")].filter(e => !e.closest("svg") && !e.closest("details:not([open]) > :not(summary)") && vis(e));
  for (const e of all){
    const s = getComputedStyle(e), texts = [...e.childNodes].filter(n => n.nodeType === 3 && n.nodeValue.trim());
    if (e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(s.overflowY) && /auto|scroll/.test(s.overflowX) && e.scrollHeight > e.clientHeight + 1) add("défile en largeur", e);
    if (!texts.length || scroller(e)) continue;
    const r = document.createRange(); let R = -1, L = 1e9, T = 1e9, B = -1;
    for (const t of texts){ r.selectNodeContents(t); for (const b of r.getClientRects()) if (b.width){ R = Math.max(R, b.right); L = Math.min(L, b.left); T = Math.min(T, b.top); B = Math.max(B, b.bottom); } }
    if (R < 0) continue;
    if (s.textOverflow === "ellipsis" && s.overflowX === "hidden") R = Math.min(R, e.getBoundingClientRect().right);   // texte raccourci exprès : la partie masquée ne sort pas de l'écran
    if (R > W + 1 || L < -1) add("sort de l'écran", e);
    // recouvert par un bouton ou un champ voisin (même ligne, deux niveaux au plus)
    for (let p = e, i = 0; i < 3 && p.parentElement && p !== document.body; p = p.parentElement, i++) for (const c of p.parentElement.children){
      if (c === p || !/^(BUTTON|SELECT|INPUT|A)$/.test(c.tagName) || !vis(c) || /absolute|fixed|sticky/.test(getComputedStyle(c).position)) continue;
      const b = c.getBoundingClientRect();
      if (Math.min(R, b.right) - Math.max(L, b.left) > 4 && Math.min(B, b.bottom) - Math.max(T, b.top) > 4) add("recouvert par " + c.tagName.toLowerCase(), e);
    }
    for (let p = e; p && p !== document.body; p = p.parentElement){
      const ps = getComputedStyle(p), b = p.getBoundingClientRect();
      const boxed = ps.borderRightWidth !== "0px" || ps.backgroundColor !== "rgba(0, 0, 0, 0)" || ps.overflowX !== "visible";
      if (!boxed || ps.display === "inline") continue;
      if (ps.textOverflow === "ellipsis"){ if (p.scrollWidth > p.clientWidth + 1 && p.clientWidth < 45) add("coupé très court", p); break; }
      if (R > b.right + 2 || L < b.left - 2) add("sort de son cadre", e);
      else if ((B > b.bottom + 3 || T < b.top - 3) && !/auto|scroll/.test(ps.overflowY)) add("dépasse en hauteur", e);
      break;
    }
  }
  // boutons, liens et champs : amenés à l'écran, leur centre doit être touchable
  const layers = [...document.querySelectorAll("dialog[open], .tempo-overlay, [id$='overlay'], [class*='overlay']")].filter(e => vis(e) && getComputedStyle(e).position === "fixed");
  const top = layers.sort((a, b) => (a.tagName === "DIALOG") - (b.tagName === "DIALOG") || (+getComputedStyle(a).zIndex || 0) - (+getComputedStyle(b).zIndex || 0)).pop() || document.body;
  for (const e of top.querySelectorAll("button, a[href], select, input:not([type=hidden]):not([type=file]), textarea, summary")){
    const lab = /checkbox|radio/.test(e.type || "") ? e.closest("label") || e : e;
    if (!vis(lab) || e.disabled || lab.closest("details:not([open]) > :not(summary)")) continue;
    lab.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    const b = [...lab.getClientRects()].find(x => x.width) || lab.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const hit = document.elementFromPoint(x, y);
    if (!hit || !(lab.contains(hit) || hit.contains(lab) && hit !== document.body && hit !== document.documentElement && hit.tagName === "LABEL")) add("pas atteignable", lab);
    else if (b.left < -1 || b.right > W + 1) add("bouton coupé", lab);
  }
  return out;
}
function contrast(){
  const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (c) => { const m = c.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  // fonds possibles derrière un élément (plusieurs si dégradé), en remontant ses parents
  const backs = (e) => {
    if (!e) return [rgba(getComputedStyle(document.body).backgroundColor) || [255, 255, 255, 1]].map(c => c[3] ? c : [255, 255, 255, 1]);
    const s = getComputedStyle(e);
    if (/url\(/.test(s.backgroundImage) || /IMG|CANVAS|VIDEO/.test(e.tagName)) return null;
    const own = rgba(s.backgroundColor) || [0, 0, 0, 0], grads = (s.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(rgba);
    if (own[3] === 1 && !grads.length) return [own];
    const under = own[3] === 1 ? [own] : (e === document.documentElement ? [[255, 255, 255, 1]] : (s.position === "fixed" || e.tagName === "DIALOG") && !e.parentElement ? backs(null) : backs(e.parentElement));
    if (!under) return null;
    const base = under.map(u => over(own, u));
    return grads.length ? grads.flatMap(g => base.map(u => over(g, u))) : base;
  };
  const alpha = (e) => { let a = 1; for (let p = e; p; p = p.parentElement) a *= +getComputedStyle(p).opacity; return a; };
  const nm = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/).join(".") : "");
  const vis = (e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 0.5 && b.height > 0.5 && s.visibility !== "hidden" && alpha(e) > 0.02; };
  const off = (e) => e.closest(":disabled, [aria-disabled=true], .disabled, label:has(:disabled)");
  const out = [], seen = new Set(); let n = 0;
  const test = (e, color, need, what) => {
    // Étiquette d'une courbe (charts.js) : son fond est la pastille dessinée juste avant elle
    const pill = e.closest(".cc-val") && e.closest(".cc-val").previousElementSibling;
    const bg = pill ? [rgba(getComputedStyle(pill).fill)] : backs(e.closest("svg") ? e.closest("svg").parentElement : what === "bordure" ? e.parentElement : e); if (!bg || !color) return;
    n++;
    const c = [...color.slice(0, 3), color[3] * alpha(e)];
    const r = Math.min(...bg.map(b => ratio(over(c, b), b)));
    if (r < need - 0.005){ const m = `${what} ${r.toFixed(2)} (il faut ${need}) : ${nm(e)}`; if (!seen.has(m)){ seen.add(m); out.push(m + " « " + (e.textContent || e.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 25) + " »"); } }
  };
  for (const e of document.body.querySelectorAll("*")){
    if (!vis(e) || off(e) || e.closest("#splash")) continue;
    const s = getComputedStyle(e), px = parseFloat(s.fontSize), need = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700) ? 3 : 4.5;
    const txt = [...e.childNodes].filter(x => x.nodeType === 3).map(x => x.nodeValue).join("");
    if (/[\p{L}\p{N}]/u.test(txt) && !/SCRIPT|STYLE|OPTION/.test(e.tagName)) test(e, rgba(e.closest("svg") ? s.fill : s.color), need, "texte");
    if (/INPUT|SELECT|TEXTAREA/.test(e.tagName) && !/checkbox|radio|range|color|file/.test(e.type)){
      if (e.placeholder && !e.value) test(e, rgba(getComputedStyle(e, "::placeholder").color), 4.5, "texte d'exemple");
      else if (e.value) test(e, rgba(s.color), need, "texte saisi");
    }
    // bordure utile : champs, et boutons dessinés par leur contour (sauf si le fond suffit à les distinguer)
    if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.tagName) && parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== "none" && parseFloat(s.borderBottomWidth) > 0 && parseFloat(s.borderLeftWidth) > 0){
      const bc = rgba(s.borderTopColor), own = backs(e), par = backs(e.parentElement);
      if (bc && bc[3] > 0 && !(own && par && ratio(own[0], par[0]) >= 3)) test(e, bc, 3, "bordure");
    }
  }
  return { out, n };
}

(async () => {
  const browser = await chromium.launch();
  const jsErrors = [];
  async function open(view, { w = 390, h = w >= 1000 ? 800 : w === 320 ? 568 : 844, size, contrast: ctr, theme = "light", lang, media = {} } = {}){
    const phone = w < 1000;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: h }, hasTouch: phone, isMobile: phone && w < 700, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris", reducedMotion: "reduce", deviceScaleFactor: 1, ...media });
    const db = JSON.parse(DB); db.profiles.forEach(x => { x.theme_preference = theme; if (view[1] === "consent.html") x.health_consent_at = null; if (view[1] === "onboarding.html") x.onboarding_completed = false; });
    if (view[1] === "login.html") db.__session = null;
    await ctx.addInitScript(({ s, size, ctr, theme, lang }) => {
      if (localStorage.getItem("simdb")) return;
      localStorage.setItem("simdb", s); localStorage.setItem("calosport-theme-pref", theme); localStorage.setItem("calosport-theme-resolved", theme);
      localStorage.setItem("calosport-readiness-skip-w-new", "1"); localStorage.setItem("calosport-rest-notif-asked", "1");
      const d = new Date(), k = (n) => { const x = new Date(d); x.setDate(x.getDate() - n); return x.toLocaleDateString("sv"); };
      localStorage.setItem("calosport-cycle-" + JSON.parse(s).profiles[0].id, JSON.stringify({ on: true, est: true, p: [90, 61, 33, 4].map(n => ({ s: k(n), e: k(n - 4) })) }));
      if (size) localStorage.setItem("calosport-text-size", size); if (ctr) localStorage.setItem("calosport-contrast", ctr); if (lang) localStorage.setItem("calosport-lang", lang);
    }, { s: JSON.stringify(db), size, ctr, theme, lang });
    await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const page = await ctx.newPage();
    page.on("pageerror", e => jsErrors.push(view[0] + " : " + e.message.slice(0, 150)));
    await page.goto(BASE + view[1], { waitUntil: "load" });
    await page.waitForTimeout(1300);
    let err = "";
    if (view[2]) await page.evaluate(s => { (0, eval)(s); }, view[2]).catch(e => err = e.message.split("\n")[0]);
    if (view[3] && !await page.waitForSelector(view[3], { timeout: 4000, state: "visible" }).then(() => true, () => false)) err = err || "pas affiché";
    await page.evaluate(() => document.querySelectorAll(".celebrate-banner").forEach(e => e.remove()));   // bandeau passager, posé sur le haut de la page
    await page.waitForTimeout(350);
    return { ctx, page, err };
  }
  async function pool(jobs, run){ const todo = [...jobs]; await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, async () => { for (let j; (j = todo.shift()); ) await run(j).catch(e => ok(false, JSON.stringify(j).slice(0, 80) + " : " + e.message.split("\n")[0])); })); }
  const shot = async (page, name) => { if (SHOT){ fs.mkdirSync(SHOT, { recursive: true }); await page.screenshot({ path: `${SHOT}/${name}.png` }); } };

  if (!PART || PART === "affichage"){
    await pool((W ? [+W] : [320, 390, 768, 1280]).flatMap(w => VIEWS.map(v => ({ w, v }))), async ({ w, v }) => {
      const res = {};
      // « Grand » : aperçu immédiat, fenêtre déjà ouverte ; « Très grand » : page chargée avec le réglage
      for (const size of [undefined, "xlarge"]){
        const { ctx, page, err } = await open(v, { w, size });
        if (err) ok(false, `${v[0]} ${w} px : ${err}`);
        const read = async (s) => { await shot(page, `${v[0]}-${w}-${s}`); res[s] = await page.evaluate(measure, w); };
        if (size) await read(size);
        else { await read("normal"); await page.evaluate(() => setTextSize("large")); await page.waitForTimeout(200); await read("large"); }
        await ctx.close();
      }
      const base = new Set(res.normal.map(x => x.k).filter(k => k !== "scroll"));
      const bad = ["large", "xlarge"].flatMap(s => [...new Map(res[s].filter(x => !base.has(x.k)).map(x => [x.k, x.m])).values()].map(m => `[${s}] ${m}`));
      ok(!bad.length, `${v[0]} à ${w} px${bad.length ? "\n        " + bad.slice(0, 12).join("\n        ") : ""}`);
    });
  }

  if (!PART || PART === "contraste"){
    let n = 0;
    await pool(["light", "dark"].flatMap(theme => VIEWS.map(v => ({ theme, v }))), async ({ theme, v }) => {
      const { ctx, page, err } = await open(v, { w: +W || 390, theme, contrast: "on" });
      if (err) ok(false, `${v[0]} : ${err}`);
      await shot(page, `${v[0]}-contraste-${theme}`);
      const r = await page.evaluate(contrast); await ctx.close(); n += r.n;
      ok(!r.out.length, `${v[0]}, thème ${theme === "light" ? "clair" : "sombre"} : ${r.n} mesures${r.out.length ? "\n        " + r.out.slice(0, 12).join("\n        ") : ""}`);
    });
    console.log(`      ${n} contrastes mesurés`);
  }

  if (!PART || PART === "usage"){
    const set = ["reglages", "settings.html", "document.querySelectorAll('details.settings-group').forEach(d => { d.open = true; }); 0"], home = ["accueil", "index.html"];
    const zoomOf = (page) => page.evaluate(() => +getComputedStyle(document.body).zoom);
    const css = (page, v) => page.evaluate(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim(), v);
    // ---------- réglages : aperçu immédiat, gardé sur l'appareil ----------
    {
      const { ctx, page } = await open(set);
      ok(await zoomOf(page) === 1 && !await page.evaluate(() => contrastOn()), "par défaut : taille normale, contrastes normaux");
      ok(await page.locator("#text-size-row .active").innerText() === "Normal", "« Normal » est coché");
      const grey = await css(page, "--text-muted");
      await page.locator("#text-size-row").scrollIntoViewIfNeeded();
      const top = () => page.evaluate(() => document.querySelector("#text-size-row").getBoundingClientRect().top);
      const before = await top(); await page.locator("[data-size=xlarge]").click(); await page.waitForTimeout(200);
      ok(await zoomOf(page) === 1.3 && await page.locator("[data-size=xlarge][aria-pressed=true]").count() === 1, "« Très grand » : aperçu immédiat, bouton coché");
      ok(Math.abs(await top() - before) < 3, "les boutons de taille restent sous le doigt");
      await page.locator("label:has(#contrast-pref)").click();
      ok(await css(page, "--text-muted") !== grey && await page.isChecked("#contrast-pref"), "contrastes renforcés : effet immédiat");
      // autre page : posé dès l'analyse de l'en-tête, avant tout affichage
      await page.addInitScript(() => { const o = new MutationObserver(() => { if (document.body){ o.disconnect(); window.__first = [document.documentElement.className, getComputedStyle(document.body).zoom, getComputedStyle(document.body).minHeight]; } }); o.observe(document, { childList: true, subtree: true }); });
      for (const f of fs.readdirSync(DIR + "/../..").filter(f => f.endsWith(".html"))){
        await page.goto(BASE + f, { waitUntil: "domcontentloaded" });
        const r = await page.evaluate(() => window.__first).catch(() => null) || [];
        ok(/text-xlarge/.test(r[0]) && /contrast-more/.test(r[0]) && r[1] === "1.3", `${f} : taille et contrastes posés avant le premier affichage`);
      }
      await page.goto(BASE + "settings.html"); await page.waitForTimeout(1200);
      ok(await page.locator("[data-size=xlarge].active").count() === 1 && await page.isChecked("#contrast-pref"), "réglages retrouvés au retour");
      await page.locator("[data-size=normal]").click(); await page.locator("label:has(#contrast-pref)").click();
      ok(await zoomOf(page) === 1 && await css(page, "--text-muted") === grey && await page.evaluate(() => localStorage.getItem("calosport-text-size") === null && ![...document.styleSheets].some(s => [...s.cssRules].some(r => r.media && /^screen and/.test(r.media.mediaText)))), "retour à la normale complet");
      await ctx.close();
    }
    // ---------- réglage de l'appareil ----------
    {
      const media = { contrast: "more" };
      let { ctx, page } = await open(set, { media });
      ok(await page.evaluate(() => contrastOn()) && await page.isChecked("#contrast-pref"), "appareil en contraste élevé, rien choisi : contrastes renforcés");
      await page.locator("label:has(#contrast-pref)").click(); await page.reload(); await page.waitForTimeout(800);
      ok(!await page.evaluate(() => document.documentElement.classList.contains("contrast-more")), "le choix de la personne passe avant l'appareil");
      await ctx.close();
    }
    // ---------- hauteurs d'écran, seuils, version mobile forcée ----------
    {
      let { ctx, page } = await open(home, { w: 900, size: "xlarge" });
      ok(await page.locator(".bottom-nav").isVisible() && !await page.locator(".sidebar").isVisible(), "900 px en « Très grand » : mise en page mobile");
      await ctx.close();
      ({ ctx, page } = await open(home, { w: 1280, size: "xlarge" }));
      const h = await page.evaluate(() => document.querySelector(".sidebar").getBoundingClientRect().height);
      ok(Math.abs(h - 800) < 2, `menu latéral à la hauteur de la fenêtre (${Math.round(h)} px)`);
      await ctx.close();
      ({ ctx, page } = await open(home, { w: 980, h: 2120, size: "large", media: { screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true } }));
      const f = await page.evaluate(() => ({ force: document.documentElement.classList.contains("force-mobile"), nav: document.querySelector(".bottom-nav").getBoundingClientRect(), over: document.documentElement.scrollWidth - innerWidth }));
      ok(f.force && f.over <= 1 && Math.abs(f.nav.right - 980) < 2, "version mobile forcée + « Grand » : les deux agrandissements se combinent, rien ne déborde");
      await page.evaluate(() => { appAlert("Une phrase assez longue pour remplir toute la largeur de la fenêtre."); }); await page.waitForTimeout(200);
      const d = await page.evaluate(() => { const b = document.querySelector(".app-dialog[open]").getBoundingClientRect(); return [b.left, b.right]; });
      ok(d[0] >= 0 && d[1] <= 981 && d[1] - d[0] > 600, `une fenêtre y tient en largeur (${d.map(Math.round).join(" → ")})`);
      await ctx.close();
    }
    // ---------- impression et image partagée inchangées ----------
    {
      const out = {};
      for (const on of [false, true]){
        const { ctx, page } = await open(["bilan", "monthly-report.html"], { w: 1280, size: on ? "xlarge" : undefined, contrast: on ? "on" : undefined });
        await page.setViewportSize({ width: 700, height: 990 }); await page.emulateMedia({ media: "print" });
        out[on] = await page.evaluate(() => [getComputedStyle(document.body).zoom, ...["--text-muted", "--line", "--lime"].map(v => getComputedStyle(document.documentElement).getPropertyValue(v)), document.body.scrollHeight, ...[...document.querySelectorAll(".card, .stat-card")].map(e => Math.round(e.getBoundingClientRect().width))].join());
        await ctx.close();
        const p2 = await open(["progression", "progress.html"], { size: on ? "xlarge" : undefined, contrast: on ? "on" : undefined });
        out["img" + on] = await p2.page.evaluate(async () => {
          const blob = await new Promise(r => { HTMLCanvasElement.prototype.toBlob = function(){ r(this.toDataURL()); }; shareProgressImage(); });
          const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(blob)); return [...new Uint8Array(h)].join();
        });
        await p2.ctx.close();
      }
      ok(out.false === out.true, "impression : mêmes tailles et mêmes couleurs" + (out.false === out.true ? "" : `\n        ${out.false}\n        ${out.true}`));
      ok(out.imgfalse === out.imgtrue, "image « Ma progression » identique au pixel près");
    }
    // ---------- anglais, recherche ----------
    {
      const { ctx, page } = await open(set, { lang: "en" });
      ok(/Text size[\s\S]*Large[\s\S]*Extra large[\s\S]*Higher contrast/.test(await page.locator("body").innerText()), "réglages traduits en anglais");
      await page.goto(BASE + "legal.html"); await page.goto(BASE + "settings.html#go=p:contrastes"); await page.waitForSelector(".srch-hit", { timeout: 6000 }).catch(() => {});
      ok(await page.locator(".srch-hit").count() === 1, "« Contrastes renforcés » trouvé par la recherche");
      await ctx.close();
    }
  }

  ok(!jsErrors.length, "aucune erreur JavaScript" + (jsErrors.length ? " : " + [...new Set(jsErrors)].join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est bon.");
  process.exit(fails ? 1 : 0);
})();
