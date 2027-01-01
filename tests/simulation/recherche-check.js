// Test « Recherche partout » (chantier 80) : chaque ligne de search-index.js mène à une cible qui existe et s'affiche,
// puis recherche, clavier, mode d'usage, hors ligne, texte piégé, nombre de demandes au serveur.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/recherche-check.js
// (les trois parties en même temps ; une seule : « … recherche-check.js cibles », « fenetre » ou « usage »)
const PART = process.argv[2];
if (!PART){
  const { spawn } = require("child_process");
  Promise.all(["cibles", "fenetre", "usage"].map(p => new Promise(r => { let out = ""; const c = spawn(process.execPath, [__filename, p]); c.stdout.on("data", d => out += d); c.stderr.on("data", d => out += d); c.on("close", code => { console.log(`--- ${p}\n${out}`); r(code); }); })))
    .then(codes => { console.log(codes.some(Boolean) ? "ÉCHEC" : "Tout est bon."); process.exit(codes.some(Boolean) ? 1 : 0); });
  return;
}
const fs = require("fs"), path = require("path"), vm = require("vm");
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api");
require("./fake-api").RPC.get_news_mail = { on: false };   // mails de conseils (schema_v91)
const ROOT = path.join(__dirname, "../..");
Object.assign(db.profiles[0], { steps_enabled: true, steps_goal: 8000 }); // carte des pas (chantier 64) activée
Object.assign(db.profiles[0], { mood_enabled: true, mood_consent_at: "2026-12-01T00:00:00Z" }); // carte de l'humeur (chantier 72) activée
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const load = (f) => { const w = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(ROOT, f), "utf8"), w); return w.window; };
const INDEX = load("search-index.js").SEARCH_INDEX, NAMES = load("names-en.js").NAMES_EN;

// Calosport+ lancé, compte fondateur : toutes les lignes existent
require("./fake-api.js").RPC.my_plus = { launched: true, active: true, source: "founder", until: null, trial_used: false, cancel: false, billing: false };
// Vrais noms communs + lignes personnelles, dont des noms piégés (venus d'une recette ou d'une séance d'un ami)
const BAD = `Piège "><img src=x onerror="window.__hack=1">`;
const uid = (p, i) => `${p}0000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
db.food_library = Object.keys(NAMES.foods).map((name, i) => ({ id: uid("a", i), user_id: null, name, name_en: NAMES.foods[name], calories_per_100g: 100, protein_per_100g: 5, carbs_per_100g: 10, fat_per_100g: 2 }));
db.food_library.push({ id: uid("a", 9999), user_id: UID, name: BAD + " aliment", calories_per_100g: 10, protein_per_100g: 1, carbs_per_100g: 1, fat_per_100g: 1 });
db.exercise_library = Object.keys(NAMES.exercises).map((name, i) => ({ id: uid("b", i), user_id: null, name, name_en: NAMES.exercises[name], muscle_group: "Pectoraux" }));
db.exercise_library.push({ id: uid("b", 9999), user_id: UID, name: BAD + " exo", muscle_group: BAD });
db.recipes = [{ id: uid("c", 1), user_id: UID, kind: "recette", name: "Gratin de mamie", name_en: "Granny's bake", parts: 2, category: "plat", steps: "Cuire" },
  { id: uid("c", 2), user_id: UID, kind: "repas", name: "Petit-déj du lundi" }, { id: uid("c", 3), user_id: UID, kind: "recette", name: BAD + " recette", parts: 1, category: "plat" }];
db.recipe_items = [{ id: uid("d", 1), recipe_id: uid("c", 1), name: "Riz blanc cuit", weight_g: 100, calories: 130, protein_g: 3, carbs_g: 28, fat_g: 0 },
  { id: uid("d", 2), recipe_id: uid("c", 2), name: "Banane", weight_g: 100, calories: 90, protein_g: 1, carbs_g: 20, fat_g: 0 }];
const foodId = (n) => db.food_library.find(f => f.name === n).id;

(async () => {
  if (PART === "cibles"){
  // ---------- la liste elle-même ----------
  ok(new Set(INDEX.map(e => e.id)).size === INDEX.length && INDEX.every(e => /^[a-z0-9-]+$/.test(e.id)), `${INDEX.length} lignes, identifiants uniques`);
  ok(INDEX.every(e => e.name && e.en && e.words && ["page", "setting"].includes(e.kind) && fs.existsSync(path.join(ROOT, e.page)) && [undefined, "nutrition", "sport"].includes(e.mode)), "tous les champs sont remplis, les pages existent");
  ok(INDEX.every(e => !e.click || e.opens || e.show), "une ligne qui appuie sur un bouton dit ce qui doit s'ouvrir");
  ok(!INDEX.some(e => /logout|signout|delete|export|withdraw|tuto|theme/i.test(e.click || "")), "aucune ligne ne lance une action sensible");
  }
  const recSrc = (fs.readFileSync(path.join(ROOT, "recettes-data.js"), "utf8").match(/^  \{ id: "/gm) || []).length;

  const browser = await chromium.launch();
  const errors = [], reads = [];
  async function open(opts = {}){
    const ctx = await browser.newContext({ viewport: opts.viewport || { width: 390, height: 800 }, serviceWorkers: opts.sw || "block", locale: "fr-FR" });
    await ctx.route(SB + "/**", (r) => { if (r.request().method() === "GET") reads.push(r.request().url()); return api(r); });
    await ctx.addInitScript(([k, s, lang]) => { localStorage.setItem(k, s); if (lang) localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-plus-" + JSON.parse(s).user.id, JSON.stringify({ s: { launched: true, active: true, source: "founder" }, at: Date.now() })); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), opts.lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(page.url() + " : " + e.message));
    page.on("console", m => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
    return { ctx, page };
  }
  const search = async (page, text) => { await page.fill("#srch-input", text); await page.waitForTimeout(250); };
  const labels = (page, group) => page.evaluate(g => [...document.querySelectorAll((g ? `[aria-labelledby="srch-g-${g}"] ` : "") + ".srch-opt:not(.srch-more) .srch-txt")].map(e => e.firstChild.textContent), group);
  const ready = (page) => page.waitForFunction(() => document.querySelector(".srch[open]") && !document.querySelector(".srch-info").textContent.includes("impossible"), null, { timeout: 5000 });
  const seen = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight; }, sel);

  // ---------- chaque ligne : arrivée depuis une autre page ----------
  if (PART === "cibles") for (const viewport of [{ width: 390, height: 800 }, { width: 1280, height: 800 }]){
    const todo = [...INDEX], bad = [];
    await Promise.all([1, 2, 3, 4, 5, 6].map(async () => {
      for (let e; (e = todo.shift()); ){
        const { ctx, page } = await open({ viewport });
        await page.goto(`${BASE}${e.page}#go=p:${e.id}`);
        const target = e.opens || (e.show && ".srch-hit") || ".page-title, .page-head, #px-title";
        const shown = await page.waitForFunction(s => { const x = document.querySelector(s); return x && x.getClientRects().length; }, target, { timeout: 12000 }).then(() => true, () => false);
        await page.waitForTimeout(e.show ? 700 : 100);
        let inView = false; // la page finit de se remplir : la cible doit revenir à l'écran
        for (let i = 0; i < 10 && !(inView = await seen(page, target)); i++) await page.waitForTimeout(200);
        if (!shown || !inView) bad.push(`${e.id} (${target})`);
        else if (e.show && !await page.evaluate(s => { const h = document.querySelector(".srch-hit"), x = document.querySelector(s); return h && x && (h.contains(x) || x.contains(h)); }, e.show)) bad.push(e.id + " (autre élément)");
        if (page.url().includes("#go")) bad.push(e.id + " (adresse non nettoyée)");
        await ctx.close();
      }
    }));
    ok(!bad.length, `${INDEX.length} pages et réglages ouvrent leur cible en ${viewport.width} px ${bad.join(", ")}`);
  }

  let ctx, page;
  if (PART === "fenetre"){
  // ---------- recherche depuis l'accueil ----------
  ({ ctx, page } = await open());
  await page.goto(BASE + "index.html"); await page.waitForTimeout(1500);
  await page.click(".home-search"); await ready(page); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => document.activeElement.id === "srch-input"), "accueil : la fenêtre s'ouvre, le curseur est dans la barre");
  ok(await page.evaluate(() => { const b = document.querySelector(".srch").getBoundingClientRect(); return b.width === innerWidth && b.height === innerHeight; }), "téléphone : plein écran");
  ok((await labels(page, "top")).length >= 8, "rien de tapé : raccourcis proposés");
  const before = reads.length;
  await page.type("#srch-input", "developpe couche", { delay: 30 }); await page.waitForTimeout(300);
  ok(reads.length === before, "aucune demande au serveur pendant la frappe");
  ok((await labels(page, "exo"))[0].startsWith("Développé couché"), "sans accents : Développé couché");
  await search(page, "DÉVELOPÉ COUCHER"); ok((await labels(page, "exo")).some(x => x.startsWith("Développé couché")), "fautes de frappe : « dévelopé coucher »");
  await search(page, "bench press"); ok((await labels(page, "exo")).some(x => x.startsWith("Développé couché")), "nom anglais dans l'appli en français : bench press");
  await search(page, "chicken"); ok((await labels(page, "food")).some(x => /poulet/i.test(x)) && (await labels(page, "rec")).some(x => /poulet/i.test(x)), "nom anglais : chicken trouve aliments et recettes au poulet");
  await search(page, "bananne"); ok((await labels(page)).some(x => /^Banane/.test(x)), "faute de frappe : « bananne »");
  ok(/rapproche/.test(await page.textContent(".srch-info")), "résultats approchés : c'est dit");
  await search(page, "mdp"); ok((await labels(page, "setting"))[0] === "Modifier mon mot de passe", "mot proche : mdp");
  await search(page, "courses"); ok((await labels(page))[0] === "Liste de courses", "courses : la liste de courses en premier");
  await search(page, "zzzzqqq"); ok(await page.locator(".srch-empty").count() === 1 && !(await labels(page)).length, "aucun résultat : message");
  await search(page, "gratin mamie"); ok((await labels(page, "rec"))[0] === "Gratin de mamie", "une de mes recettes");
  const recCount = await page.evaluate(() => window.CALO_RECIPES.list.length);
  ok(recCount === recSrc && recCount > 40, `${recCount} recettes Calosport chargées depuis l'accueil`);
  await search(page, "poulet");
  const n1 = (await labels(page)).length; await page.locator(".srch-more").first().click(); await page.waitForTimeout(100);
  ok((await labels(page)).length > n1, "« Voir plus de résultats » en montre davantage");
  await search(page, "piege"); ok((await labels(page)).length === 3 && !await page.evaluate(() => window.__hack || document.querySelector(".srch img")), "noms piégés affichés comme du texte");
  ok(!await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes("gratin mamie")), "rien de tapé n'est enregistré");
  // clavier et lecteur d'écran
  await search(page, "chrono");
  const aria = await page.evaluate(() => { const i = document.getElementById("srch-input"), o = document.getElementById(i.getAttribute("aria-activedescendant")); return i.getAttribute("role") === "combobox" && document.getElementById(i.getAttribute("aria-controls")).getAttribute("role") === "listbox" && o && o.getAttribute("role") === "option" && o.getAttribute("aria-selected") === "true" && !!document.querySelector(".srch-info[role=status]").textContent; });
  ok(aria, "lecteur d'écran : résultat actif et nombre de résultats annoncés");
  await search(page, "sport"); const a1 = await page.getAttribute("#srch-input", "aria-activedescendant"); await page.keyboard.press("ArrowDown");
  ok(await page.getAttribute("#srch-input", "aria-activedescendant") !== a1, "flèche bas : résultat suivant");
  await page.keyboard.press("Escape"); await page.waitForTimeout(100);
  ok(!await page.locator(".srch[open]").count() && await page.evaluate(() => document.activeElement.className === "home-search"), "Échap ferme et rend le curseur au bouton");
  // même page
  await page.click(".home-search", { timeout: 5000 }); await search(page, "nuit"); await page.locator(".srch-opt", { hasText: "Sommeil : noter ma nuit" }).click(); await page.waitForTimeout(500);
  ok(await seen(page, "#block-sleep.srch-hit") && page.url().endsWith("index.html"), "cible sur la même page : montrée sans recharger");
  // Entrée tout de suite après la frappe
  await page.click(".home-search"); await page.fill("#srch-input", "mot de passe"); await page.keyboard.press("Enter");
  await page.waitForSelector("#password-overlay.open", { timeout: 8000 }).catch(() => {});
  ok(page.url().endsWith("settings.html") && await seen(page, "#password-overlay.open"), "Entrée : va aux Réglages et ouvre la fenêtre du mot de passe");

  // ---------- éléments ----------
  const pick = async (from, text, group, name) => {
    await page.goto(BASE + from); await page.waitForTimeout(1200);
    await page.evaluate(() => openSearch()); await page.waitForTimeout(900); await search(page, text);
    await page.locator(`[aria-labelledby="srch-g-${group}"] .srch-opt`, { hasText: name }).first().click();
  };
  await pick("index.html", "banane", "food", "Banane"); await page.waitForSelector("#selected-food-name", { state: "visible", timeout: 8000 }).catch(() => {});
  ok(await seen(page, "#weight-section") && /^Banane/.test(await page.textContent("#selected-food-name")), "aliment : fenêtre d'ajout ouverte, aliment choisi");
  await pick("calories.html", "poke bowl", "rec", "Poke bowl"); await page.waitForSelector("#rec-overlay.open", { timeout: 8000 }).catch(() => {});
  ok(/Poke bowl/.test(await page.textContent("#rec-detail")), "recette Calosport depuis Nutrition : fiche ouverte");
  await pick("sport.html", "gratin", "rec", "Gratin de mamie"); await page.waitForSelector("#rec-overlay.open", { timeout: 8000 }).catch(() => {});
  ok(/Gratin de mamie/.test(await page.textContent("#rec-detail")), "une de mes recettes : fiche ouverte");
  await pick("index.html", "lundi", "rec", "Petit-déj du lundi"); await page.waitForSelector(".recipe-row.srch-hit", { timeout: 8000 }).catch(() => {});
  ok(await seen(page, ".recipe-row.srch-hit"), "un de mes repas : montré dans Nutrition");
  await pick("index.html", "squat", "exo", "Squat"); await page.waitForSelector("#exo-history-overlay.open", { timeout: 8000 }).catch(() => {});
  ok(/squat/i.test(await page.textContent("#exo-history-title")), "exercice : son historique s'ouvre");
  await pick("sport.html", "piege", "exo", "Piège"); await page.waitForTimeout(500);
  ok(/onerror/.test(await page.textContent("#exo-history-title")) && !await page.evaluate(() => window.__hack), "exercice au nom piégé : ouvert, rien ne s'exécute");
  await page.goto(BASE + "calories.html#go=food:" + uid("a", 123456)); await page.waitForSelector(".app-dialog", { timeout: 12000 }).catch(() => {});
  ok(/Introuvable/.test(await page.textContent(".app-dialog").catch(() => "")), "aliment supprimé : message clair");
  // bloc masqué
  await page.evaluate(() => localStorage.setItem("calosport-home-blocks", JSON.stringify({ order: [], hidden: ["sleep"] })));
  await page.goto(BASE + "index.html#go=p:sommeil"); await page.waitForSelector(".app-dialog", { timeout: 9000 }).catch(() => {});
  ok(/masqué sur ton accueil/.test(await page.textContent(".app-dialog").catch(() => "")), "bloc masqué de l'accueil : expliqué");
  // menu Plus
  await page.goto(BASE + "social.html"); await page.waitForTimeout(1000);
  await page.click(".bn-item[onclick='openMoreMenu()']"); await page.click(".more-item.srch-open");
  ok(await page.locator(".srch[open]").count() === 1 && !await page.locator(".more-overlay.open").count(), "menu Plus : ouvre la recherche et se ferme");
  // allergies et régimes
  db.profiles[0].diet_prefs = ["poisson"];
  await page.goto(BASE + "index.html"); await page.waitForTimeout(1000); await page.click(".home-search"); await page.waitForTimeout(900); await search(page, "poke bowl saumon");
  ok(!(await labels(page, "rec")).length, "allergie au poisson : recette au saumon non proposée");
  await search(page, "saumon"); ok(/masquées/.test(await page.textContent(".srch-info")), "allergies : c'est dit");
  delete db.profiles[0].diet_prefs;

  await ctx.close();
  }
  if (PART === "usage"){
  ({ ctx, page } = await open());
  // ---------- choix de l'usage ----------
  for (const [mode, hid, vis] of [["nutrition", "sport", "nutrition"], ["sport", "nutrition", "sport"]]){
    db.profiles[0].app_mode = mode; reads.length = 0;
    await page.goto(BASE + "index.html"); await page.waitForTimeout(1200); await page.click(".home-search"); await page.waitForTimeout(900);
    const names = await page.evaluate(() => SEARCH_INDEX.filter(e => !appModeHas(e.mode || appMode())).map(e => e.name));
    let leak = [];
    for (const w of ["seance", "squat", "poulet", "recette", "aliment", "exercice", "ma"]){ await search(page, w); leak.push(...(await labels(page)).filter(x => names.includes(x))); if (await page.locator(mode === "sport" ? "#srch-g-food, #srch-g-rec" : "#srch-g-exo").count()) leak.push(w); }
    ok(names.length > 5 && !leak.length, `usage « ${vis} » seul : rien de la partie ${hid} ${leak.join(", ")}`);
    ok(!reads.some(u => u.includes(mode === "sport" ? "food_library" : "exercise_library")), `usage « ${vis} » seul : la bibliothèque inutile n'est pas lue`);
    await search(page, mode === "sport" ? "banane" : "squat"); ok(/Mon usage/.test(await page.textContent("#srch-list")), `usage « ${vis} » seul : l'absence est expliquée`);
  }
  delete db.profiles[0].app_mode;
  await ctx.close();

  // ---------- anglais ----------
  ({ ctx, page } = await open({ lang: "en", viewport: { width: 1280, height: 800 } }));
  await page.goto(BASE + "index.html"); await page.waitForTimeout(1200);
  await page.click(".sidebar-link.srch-open"); await page.waitForTimeout(900);
  await search(page, "poulet"); ok((await labels(page, "food")).some(x => /chicken/i.test(x)), "anglais : « poulet » trouve chicken, nom anglais affiché");
  await search(page, "password"); ok((await labels(page))[0] === "Change my password", "anglais : réglage en anglais");
  const fr = await page.evaluate(() => (document.querySelector(".srch").innerText + document.getElementById("srch-input").placeholder).match(/résultat|Réglages|Fermer|aliment/));
  ok(!fr, "anglais : aucun texte français dans la fenêtre");
  await ctx.close();

  // ---------- hors ligne ----------
  ({ ctx, page } = await open({ sw: "allow" }));
  await page.goto(BASE + "calories.html"); await page.waitForTimeout(1500);
  await page.waitForFunction(async () => (await caches.keys()).length && !!(await (await caches.open((await caches.keys())[0])).match("search.js", { ignoreSearch: true })) && !!(await (await caches.open((await caches.keys())[0])).match("recettes-data.js", { ignoreSearch: true })), null, { timeout: 20000 });
  await page.goto(BASE + "index.html"); await page.waitForTimeout(1500);
  await ctx.setOffline(true); await ctx.unroute(SB + "/**"); await ctx.route(SB + "/**", r => r.abort());
  await page.reload(); await page.waitForTimeout(1500);
  await page.click(".home-search"); await page.waitForTimeout(1500);
  await search(page, "banane"); ok((await labels(page, "food")).length > 0, "hors ligne : aliments déjà en copie (Nutrition ouverte avant) trouvés");
  await search(page, "poke"); ok((await labels(page, "rec")).length > 0, "hors ligne : recettes Calosport trouvées");
  await page.waitForFunction(() => /impossible/.test(document.querySelector(".srch-info").textContent), null, { timeout: 15000 }).catch(() => {});
  ok(/Connexion impossible/.test(await page.textContent(".srch-info")), "hors ligne : exercices jamais lus, c'est dit");
  await search(page, "langue"); await page.keyboard.press("Enter"); await page.waitForSelector(".srch-hit", { timeout: 9000 }).catch(() => {});
  ok(page.url().endsWith("settings.html") && await seen(page, ".srch-hit #lang-pref"), "hors ligne : réglage ouvert");
  await ctx.close();

  }

  ok(!writes.some(w => !["profiles", "award_xp"].includes(w.table) && w.method !== "RPC"), "la recherche n'écrit rien");
  ok(!errors.length, "aucune erreur dans les pages " + [...new Set(errors)].slice(0, 5).join(" | "));
  await browser.close();
  console.log(fails ? `\n${fails} échec(s)` : "Partie réussie.");
  process.exit(fails ? 1 : 0);
})();
