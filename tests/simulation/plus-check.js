// Test des écrans de Calosport+ (plus.js, plus-page.js, coach.js, theme-colors.js et les verrous dans les pages), avec la fausse base.
//  lancement : pas lancé, base sans schema_v92 ou état inconnu = tout ouvert, aucune mention ; données au complet
//  verrous   : version gratuite, chaque fonction réservée se ferme sans rien cacher des données ; ouverte en essai, abonné, fondateur
//  recettes  : 12 recettes gratuites au choix, échange, sans réseau, deux appareils
//  offre     : page plus.html dans chaque état, essai, paiement, retour de Stripe, résiliation, reprise, erreurs
//  coach     : règles du calcul (santé, données absentes, pause), carte de l'accueil, masquage
//  couleurs  : contrastes des 5 palettes, réglage, fin de l'abonnement, contrastes renforcés
//  ecran320, ecran390, ecran1280 : rien ne déborde, boutons assez grands ; anglais : rien n'est resté en français, aide, recherche
// La base et la fonction serveur : plus-base-check.js.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/plus-check.js (parties en parallèle, 3 à la fois ; PART=… pour une seule)
const fs = require("fs"), path = require("path"), vm = require("vm");
const { chromium } = require("playwright");
const F = require("./fake-api.js"), { BASE, SB, UID, db, RPC, api, session, writes } = F;
const ROOT = path.join(__dirname, "../.."), read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
let fails = 0; const ok = (c, m, more) => { console.log((c ? "OK    " : "ÉCHEC ") + m + (!c && more ? " → " + JSON.stringify(more).slice(0, 400) : "")); if (!c) fails++; };
const PART = process.env.PART;
const D = 864e5, day = (n) => new Date(Date.now() + n * D).toISOString();

const STATE = {
  off: { launched: false, active: true, source: null, billing: false },
  free: { launched: true, active: false, source: null, until: null, trial_until: null, trial_used: false, cancel: false, billing: false },
  full: { launched: true, active: false, source: null, until: null, trial_until: null, trial_used: false, cancel: false, billing: false, swap_on: null, picks: ["porridge-banane", "pancakes-proteines", "overnight-oats", "poulet-curry", "chili", "wraps-poulet", "dahl", "poelee-dinde", "saumon-patate-douce", "energy-balls", "fromage-blanc-cacao", "banana-bread"] },
  ended: { launched: true, active: false, source: null, until: null, trial_until: day(-2), trial_used: true, cancel: false, billing: false },
  trial: { launched: true, active: true, source: "trial", until: day(9.5), trial_until: day(9.5), trial_used: true, cancel: false, billing: false },
  sub: { launched: true, active: true, source: "sub", plan: "year", status: "active", until: day(200), trial_used: true, cancel: false, billing: true },
  late: { launched: true, active: true, source: "sub", plan: "month", status: "past_due", until: day(5), trial_used: true, cancel: false, billing: true },
  canceled: { launched: true, active: true, source: "sub", plan: "month", status: "active", until: day(12), trial_used: true, cancel: true, billing: true },
  founder: { launched: true, active: true, source: "founder", until: null, trial_used: false, cancel: false, billing: false },
  life: { launched: true, active: true, source: "life", until: null, trial_used: true, cancel: false, billing: true },
  fresh: { launched: true, active: true, source: "sub", plan: "year", status: "active", until: day(363), trial_used: true, cancel: false, billing: true, withdraw: true, withdrawn: false, bought: day(-2) },
};

// ---------- cinq semaines de données ----------
function seed(){
  const at = (n, h = 12) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
  const key = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString("sv"); }, id = () => require("crypto").randomUUID();
  Object.assign(db.profiles[0], { calorie_goal: 2300, protein_goal_g: 150, carbs_goal_g: 260, fat_goal_g: 70, water_goal_ml: 2200, sleep_goal_hours: 8, weekly_workout_goal: 4, goal: "seche", goal_adjustment_kcal: 400,
    age: 31, sex: "homme", target_weight_kg: 71, calorie_cycling: true, activity_level: "modere", app_mode: "both" });
  for (const t of ["meals", "water_logs", "sleep_logs", "weight_logs", "progress_photos", "recipes", "recipe_items", "workouts", "exercises", "workout_sets", "meal_plans"]) db[t] = [];
  for (let n = 0; n < 35; n++){
    for (const [name, type, k, p, h] of [["Porridge", "petit-dejeuner", 420, 12, 9], ["Poulet riz", "dejeuner", 780, 46, 13], ["Saumon légumes", "diner", 690, 38, 20]])
      if (n || h < 13) db.meals.push({ id: id(), user_id: UID, name, meal_type: type, calories: k + n % 4 * 10, protein_g: p, carbs_g: 50, fat_g: 15, weight_g: 300, logged_at: at(n, h) });
    if (n % 2 === 0) db.weight_logs.push({ id: id(), user_id: UID, weight_kg: +(74 + n * 0.045 + (n % 3) * 0.1).toFixed(1), logged_at: at(n, 7) });
    if (n % 3) db.sleep_logs.push({ id: id(), user_id: UID, sleep_date: key(n), duration_min: 400 + n % 5 * 10 });
    db.water_logs.push({ id: id(), user_id: UID, amount_ml: 1400, logged_at: at(n, 11) });
  }
  const EX = [["Développé couché", "Pectoraux"], ["Tirage vertical", "Dos"], ["Squat", "Jambes"], ["Développé militaire", "Épaules"]];
  db.exercise_library = EX.map(([name, muscle_group]) => ({ id: id(), user_id: null, name, muscle_group }));
  for (let n = 2; n < 35; n += 3){
    const w = { id: id(), user_id: UID, name: "Haut du corps", scheduled_at: at(n, 18), completed: true, created_at: at(n, 18), duration_min: 55, is_deload: false }; db.workouts.push(w);
    EX.forEach(([name, g], i) => {
      if (g === "Jambes" && n < 16) return;
      const x = { id: id(), workout_id: w.id, name, position: i, sets: 3, reps: 10, rest_seconds: 90, exercise_library_id: db.exercise_library[i].id }; db.exercises.push(x);
      for (let s = 0; s < 3; s++) db.workout_sets.push({ id: id(), exercise_id: x.id, set_number: s + 1, weight_kg: 60 - Math.floor(n / 6) * 2.5 + i * 5, reps: 10 - s, is_warmup: false, completed: true, created_at: at(n, 18) });
    });
  }
  for (let i = 0; i < 7; i++) db.progress_photos.push({ id: id(), user_id: UID, storage_path: `${UID}/${i}.jpg`, taken_at: key(i * 5), weight_kg: 74, created_at: at(i * 5) });
  for (let i = 0; i < 7; i++) db.recipes.push({ id: id(), user_id: UID, name: "Repas enregistré " + (i + 1), kind: "repas", created_at: at(i) });
  db.meal_plans = [{ user_id: UID, plan: { start: key(0), veg: false, diet: [], days: Array.from({ length: 7 }, () => ({ dej: { id: "poulet-curry", portions: 1 } })) }, shopping: [], updated_at: at(0) }];
}

let browser, edge = null; const errors = [], calls = [];
// La fonction Supabase « plus » : edge(action, corps) → [statut, réponse]
async function route(r){
  const req = r.request(), u = new URL(req.url());
  if (u.pathname === "/functions/v1/plus"){
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (req.method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors, body: "ok" });
    const b = JSON.parse(req.postData() || "{}"); calls.push(b);
    const [status, body] = edge ? await edge(b) : [500, {}];
    return r.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
  }
  return api(r);
}
async function open(url, st, { w = 390, h = 844, lang, theme = "light", cached = true, store = {}, wait = 1400, offline } = {}){
  if (st) RPC.my_plus = STATE[st]; else delete RPC.my_plus;
  db.profiles[0].theme_preference = theme;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block", reducedMotion: "reduce" });
  await ctx.route(SB + "/**", route);
  await ctx.addInitScript(o => { if (sessionStorage.getItem("t")) return; sessionStorage.setItem("t", "1"); for (const k in o) localStorage.setItem(k, o[k]); }, {
    "sb-chudgiyvesnjftggbpyx-auth-token": JSON.stringify(session(3600)), "calosport-entry-ok": UID, ["calosport-consent-ok-" + UID]: "1", "calosport-theme-resolved": theme, "calosport-install-later": JSON.stringify({ n: 9, at: Date.now() }),
    ...(lang ? { "calosport-lang": lang } : {}), ...(st && cached ? { ["calosport-plus-" + UID]: JSON.stringify({ s: STATE[st], at: Date.now() }) } : {}), ...store });
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(`${url} (${st}) : ${e.message}`));
  page.on("console", m => { if (/Content Security Policy/i.test(m.text())) errors.push(url + " : " + m.text()); });
  await page.goto(BASE + url); await page.waitForTimeout(wait);
  if (offline) await ctx.setOffline(true);
  return { ctx, page };
}
const txt = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.trim() : null; }, sel);
const shown = (page, sel) => page.evaluate(s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length > 0), sel);
const PLUS_SEEN = () => { const o = [...document.querySelectorAll(".plus-lock, .plus-line, .plus-tag, .plus-mark, .plus-count, a[href^='plus.html']")].filter(e => e.getClientRects().length); return o.map(e => e.outerHTML.slice(0, 90)); };
const openAll = (page) => page.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
const PAGES = ["index.html", "calories.html", "sport.html", "progress.html", "progress.html?tab=sport", "progress.html?tab=habitudes", "objectifs.html", "recettes.html", "recettes.html?tab=plan", "monthly-report.html", "settings.html", "social.html", "calendar.html", "library.html"];

const SCREENS = [...["free", "trial", "sub", "founder", "ended", "canceled"].map(s => ["plus.html", s]), ...["recettes.html", "recettes.html?tab=plan", "progress.html", "progress.html?tab=sport", "objectifs.html", "monthly-report.html", "settings.html", "index.html", "calories.html", "sport.html"].map(u => [u, "free"]), ["index.html", "sub"], ["settings.html", "sub"]];
async function screens(w, theme){
  const bad = [];
    for (const [url, st] of SCREENS){ const { ctx, page } = await open(url, st, { w, theme, wait: 1100 }); await openAll(page); await page.waitForTimeout(150);
      const o = await page.evaluate(() => { const W = document.documentElement.clientWidth; const out = [...document.querySelectorAll(".plus-lock, .plus-row, .coach-card, .plus-line, .plus-go, .px-btn, .px-line, .color-pill, .more-plus, .px-table, .plus-count")].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > W + 1 || b.left < -1 || (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline")); }).map(e => e.className);
        return { x: document.documentElement.scrollWidth > W + 1, out, small: [...document.querySelectorAll(".plus-go, .px-btn, .px-line, .color-pill, .plus-line, .coach-card a, .coach-x")].filter(e => { const b = e.getBoundingClientRect(); return b.height && b.height < 35.5; }).map(e => e.className + e.textContent) }; });
      if (o.x || o.out.length || o.small.length) bad.push([url, st, o]); await ctx.close(); }
    ok(!bad.length, `${w} px, ${theme} : rien ne déborde, boutons assez grands (${SCREENS.length} écrans)`, bad);
}

// Les 12 recettes au choix, avec une imitation de pick_recipe (la vraie est vérifiée par plus-base-check.js)
async function choices(page){
  let state = { ...STATE.free, picks: [], swap_on: null }, asked = [], reply = null;
  await page.route(SB + "/rest/v1/rpc/pick_recipe*", async r => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors, body: "ok" });
    const b = JSON.parse(r.request().postData()); asked.push(b); if (reply === "coupure") return r.abort();
    if (!reply) state = b.p_drop ? { ...state, picks: state.picks.map(x => x === b.p_drop ? b.p_recipe : x), swap_on: "2099-02-01" } : { ...state, picks: [...state.picks, b.p_recipe] };
    RPC.my_plus = state; return r.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(reply ? { ok: false, error: reply, state } : { ok: true, error: null, state }) });
  });
  const see = async () => page.evaluate(() => ({ open: RECIPES.filter(r => !recipeLocked(r)).map(r => r.id), bar: document.getElementById("pick-bar").innerText, tags: document.querySelectorAll("#rec-list .plus-tag").length, first: document.querySelector("#rec-list .rec-name").textContent }));
  const click = async sel => { await page.locator(sel).first().click(); await page.waitForTimeout(350); };
  let v = await see(); ok(!v.open.length && /^0 recettes gratuites choisies sur 12/.test(v.bar) && !v.tags, "au départ : aucune choisie, toutes les recettes proposées sans cadenas", v);
  await page.evaluate(() => openRecipe("chili"));
  ok(await shown(page, "#pick-btn") && await shown(page, "#rec-detail .rec-macros") && await shown(page, "#rec-detail .rec-allergens") && !(await shown(page, "#rec-detail .rec-steps, #rec-eat-btn")), "avant de choisir : calories, macros et allergènes visibles, pas les étapes");
  reply = "coupure"; await click("#pick-btn"); ok(/Vérifie ta connexion/.test(await txt(page, "#pick-msg")) && !(await page.locator("#pick-btn").isDisabled()), "sans réseau : message, on peut réessayer"); reply = null;
  await click("#pick-btn"); v = await see();
  ok(v.open.join() === "chili" && await shown(page, "#rec-detail .rec-steps") && await shown(page, "#rec-eat-btn") && /Choisie/.test(v.first), "recette choisie : ouverte en entier, en haut de la liste", v);
  await page.reload(); await page.waitForTimeout(1200); ok((await see()).open.join() === "chili", "le choix est gardé après rechargement");
  await page.evaluate(() => setCat("picks")); ok(await page.locator("#rec-list .rec-card").count() === 1, "filtre « Mes choix »"); await page.evaluate(() => setCat("all"));
  await page.evaluate(() => frigoAddMissing("dahl")); ok(await shown(page, "#pick-btn"), "Mon frigo : une recette pas encore choisie propose de la choisir");
  // un autre appareil a choisi les 11 autres
  state = { ...STATE.full, picks: [...STATE.full.picks] }; RPC.my_plus = state; await page.evaluate(() => plusRefresh(true)); await page.waitForTimeout(400); v = await see();
  ok(v.open.length === 12 && /12 recettes gratuites choisies sur 12/.test(v.bar), "choix faits sur un autre appareil : la page suit", v);
  const other = await page.evaluate(() => RECIPES.find(recipeLocked).id); await page.evaluate(id => openRecipe(id), other);
  ok(await shown(page, "#rec-detail .plus-lock") && !(await shown(page, "#pick-btn")), "12 choisies : les autres proposent Calosport+");
  await click("#pick-swap-btn"); ok(await page.locator(".pick-item").count() === 12, "échange : les 12 recettes proposées");
  asked = []; await click('.pick-item[data-id="dahl"]'); ok(!asked.length && /Échanger «/.test(await txt(page, "dialog.app-dialog[open]")), "échange : rien n'est envoyé avant de confirmer");
  await page.locator("dialog.app-dialog[open]").getByRole("button", { name: "Échanger" }).click(); await page.waitForTimeout(400); v = await see();
  ok(asked.length === 1 && v.open.includes(other) && !v.open.includes("dahl") && v.open.length === 12 && await shown(page, "#rec-detail .rec-steps") && /1er février/.test(v.bar), "échange fait : l'une s'ouvre, l'autre se ferme, date du prochain", v);
  await page.evaluate(() => openRecipe("dahl")); ok(!(await shown(page, "#pick-swap-btn")) && /Prochain échange possible le 1er février/.test(await txt(page, "#rec-detail")), "deuxième échange : pas avant le mois suivant");
}

const TESTS = {
  async recettes(){ const { ctx, page } = await open("recettes.html", "free"); await choices(page); await ctx.close(); },
  // ========== pas lancé ==========
  async lancement(){
    for (const [name, st, set] of [["pas lancé", "off"], ["base sans schema_v92", null], ["réponse illisible", null, () => { RPC.my_plus = { hello: 1 }; }]]){
      const bad = [];
      for (const url of PAGES){
        const { ctx, page } = await open(url, st); if (set) set();
        await openAll(page); await page.waitForTimeout(150);
        const seen = await page.evaluate(PLUS_SEEN); if (seen.length) bad.push([url, seen[0]]);
        if (url === "index.html" && await shown(page, "#block-coach")) bad.push("coach");
        await ctx.close();
      }
      ok(!bad.length, `${name} : aucune mention de Calosport+ sur ${PAGES.length} écrans`, bad);
    }
    const { ctx, page } = await open("aide.html", "off");
    ok(!(await page.locator("#plus").count()), "pas lancé : pas de thème Calosport+ dans l'aide");
    await page.goto(BASE + "plus.html"); await page.waitForTimeout(1200);
    ok(/Tout est ouvert/.test(await txt(page, "main")) && !(await shown(page, "#px-offers")), "pas lancé : plus.html ne propose rien à acheter");
    await ctx.close();
    // Lancé pendant que l'appli est ouverte : la copie de l'appareil suit
    const o = await open("recettes.html?tab=plan", "free", { cached: false, wait: 2500 });
    ok(/prête en un appui/.test(await txt(o.page, "#tab-plan") || ""), "premier passage après le lancement : la page se met à jour toute seule");
    ok(await o.page.evaluate(u => JSON.parse(localStorage.getItem("calosport-plus-" + u)).s.launched, UID), "l'état est gardé sur l'appareil");
    await o.ctx.close();
    // Mémoire du navigateur pleine : l'état ne peut pas être gardé, la page ne doit pas se relire sans fin
    RPC.my_plus = STATE.free; let loads = 0;
    const z = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", serviceWorkers: "block" }); await z.route(SB + "/**", route);
    await z.addInitScript(([k, s, u]) => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function(n, v){ if (/^calosport-plus-1/.test(n)) throw new DOMException("plein", "QuotaExceededError"); return set.call(this, n, v); };
      localStorage.setItem(k, s); localStorage.setItem("calosport-entry-ok", u); localStorage.setItem("calosport-consent-ok-" + u, "1"); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), UID]);
    const y = await z.newPage(); y.on("domcontentloaded", () => loads++); await y.goto(BASE + "recettes.html?tab=plan"); await y.waitForTimeout(6000);
    ok(loads <= 2, "mémoire du navigateur pleine : la page ne se recharge pas en boucle", loads); await z.close();
  },

  // ========== verrous ==========
  async verrous(){
    const views = [
      ["semaine de repas", "recettes.html?tab=plan", p => shown(p, "#tab-plan .plus-lock"), async p => await shown(p, "#mp-days .mp-day") && !(await shown(p, "#mp-days .mp-mini"))],
      ["prévision (Progression)", "progress.html", p => shown(p, "#forecast-sub .plus-line"), async p => /71/.test(await txt(p, "#forecast-main")) && await shown(p, "#target-weight, [id*=target]")],
      ["volume par muscle", "progress.html?tab=sport", p => shown(p, "#muscle-card .plus-lock"), p => shown(p, "#prog-sport cal-chart, #prog-sport svg")],
      ["poids et habitudes", "progress.html?tab=habitudes", async p => { await openAll(p); await p.evaluate(() => document.getElementById("habit-card").scrollIntoView()); await p.waitForTimeout(500); return shown(p, "#habit-card .plus-lock"); }, async () => true],
      ["objectif ajusté, calories selon le jour", "objectifs.html", async p => await shown(p, "#adaptive-body .plus-lock") && await p.evaluate(() => document.getElementById("pill-cycle-off").classList.contains("active")), async p => /23|24|2\s?\d{3}/.test(await txt(p, "main, .main"))],
      ["bilan du mois", "monthly-report.html", async p => await shown(p, "#report-lock .plus-lock") && !(await shown(p, "#report-improve, #report-muscles")), async p => { if (new Date().getDate() < 8){ await p.evaluate(() => changeMonth(-1)); await p.waitForTimeout(900); } /* début de mois : mois d'avant */ return +(await txt(p, "#stat-sets")).replace(/\D/g, "") > 0; }],
      ["photos : 7 gardées, plus d'ajout", "progress.html", async p => { await openAll(p); return /7 photos sur 5/.test(await txt(p, "#photo-count")); }, p => p.evaluate(() => document.querySelectorAll("#photo-select-a option").length === 7)],
      ["repas enregistrés : 7 gardés", "calories.html", async p => /7 repas sur 5/.test(await p.evaluate(() => document.getElementById("recipes-count").textContent)), p => p.evaluate(() => document.querySelectorAll("#recipes-list .recipe-row").length === 7)],
      ["coach", "index.html", p => shown(p, "#block-coach .coach-offer"), p => shown(p, "#ring-pct")],
      ["couleurs", "settings.html", async p => { await openAll(p); return shown(p, "#couleurs .plus-tag"); }, p => shown(p, "#calosport-plus")],
    ];
    for (const [name, url, locked, kept] of views){
      const a = await open(url, "free"); const l = await locked(a.page), k = await kept(a.page); await a.ctx.close();
      ok(l, `gratuit, ${name} : fermé`); ok(k, `gratuit, ${name} : les données restent visibles`);
    }
    for (const st of ["trial", "sub", "founder"]){
      const bad = [];
      for (const url of PAGES){
        const { ctx, page } = await open(url, st); await openAll(page); await page.waitForTimeout(250);
        const s = await page.evaluate(() => [...document.querySelectorAll(".plus-lock, .plus-line, .plus-tag, .plus-count, .coach-offer")].filter(e => e.getClientRects().length).length);
        if (s) bad.push(url); await ctx.close();
      }
      ok(!bad.length, `${st} : tout est ouvert sur ${PAGES.length} écrans`, bad);
    }

    // Recettes
    let { ctx, page } = await open("recettes.html", "free");
    await page.evaluate(() => openRecipe('chili')); ok(await shown(page, '#pick-btn'), 'recettes : à choisir (détail : partie recettes)');
    await page.evaluate(() => { closeRecipe(); showTab("courses"); document.getElementById("sh-new").value = "Éponges"; addManualItem(); });
    ok(/Éponges/.test(await txt(page, "#sh-list")), "liste de courses : toujours gratuite");
    const before = writes.length; await page.evaluate(() => { newPlan(); }); await page.waitForTimeout(200);
    ok(/prête en un appui/.test(await txt(page, "body")) && !writes.slice(before).some(w => w.table === "meal_plans" && w.n === 0), "créer un plan : la fenêtre explique, rien n'est changé");
    await ctx.close();

    // Limites : bouton, puis refus de la base
    ({ ctx, page } = await open("calories.html", "free"));
    await page.evaluate(() => { openCreateRecipeModal(); }); await page.waitForTimeout(200);
    ok(/sans limite/.test(await txt(page, "body")) && !(await shown(page, "#recipe-overlay.open")), "6e repas enregistré : la fenêtre explique la limite");
    await ctx.close();
    ({ ctx, page } = await open("progress.html", "free"));
    const up = await page.evaluate(async () => { let sent = 0; const f = supabaseClient.storage.from; supabaseClient.storage.from = (...a) => { sent++; return f.apply(supabaseClient.storage, a); }; const input = { files: [new File(["x"], "a.jpg")], value: "x" }; uploadProgressPhoto(input); await new Promise(r => setTimeout(r, 200)); return { sent, value: input.value }; });
    ok(up.sent === 0 && up.value === "", "6e photo : arrêtée avant l'envoi", up);
    await ctx.close();

    // Séance : séries de la dernière fois, sans proposition
    for (const [st, want] of [["free", "same"], ["sub", null]]){
      ({ ctx, page } = await open("sport.html", st));
      const p = await page.evaluate(() => { const set = (kg, reps) => ({ kg, reps }), se = (n, sets) => ({ date: Date.now() - n * 864e5, sets });
        const r = computeProgression([se(3, [set(60, 10), set(60, 9), set(55, 8)]), se(6, [set(60, 9), set(60, 8), set(55, 8)])], "Pectoraux", 3, "Développé couché"); return { type: r.type, sets: r.sets.map(s => s.kg + "x" + s.reps).join(" "), text: r.text }; });
      ok(st === "free" ? p.type === "same" && p.sets === "60x10 60x9 55x8" && !p.text : p.type !== "same" && p.sets !== "60x10 60x9 55x8" && p.text, `${st} : ${st === "free" ? "séries de la dernière fois, sans proposition" : "charge et répétitions proposées"}`, p);
      const gen = await page.evaluate(async () => { openProgramGenerator(); await new Promise(r => setTimeout(r, 200)); return document.body.innerText.includes("Un programme créé pour toi"); });
      ok(gen === (st === "free"), `${st} : « Créer mon programme » ${st === "free" ? "explique Calosport+" : "s'ouvre"}`);
      await ctx.close();
    }
  },

  // ========== page d'offre ==========
  async offre(){
    const want = {
      free: [/Va plus loin/, true, false, /Essayer 14 jours gratuitement/], ended: [/Reprends là où/, true, false, /Voir les formules/], trial: [/essai est en cours/, true, false, /10 jours/],
      sub: [/Tu as Calosport\+/, false, true, /Résilier mon abonnement/], late: [/Tu as Calosport\+/, false, true, /Mettre à jour ma carte/], canceled: [/est résilié/, false, true, /Reprendre mon abonnement/],
      founder: [/membre fondateur/, false, false, /Aller à l'accueil/], life: [/à toi, à vie/, false, true, /Factures/] };
    for (const [st, [title, offers, manage, has]] of Object.entries(want)){
      const { ctx, page } = await open("plus.html", st); const t = await txt(page, "main");
      ok(title.test(t) && has.test(t) && await shown(page, "#px-offers") === offers && await shown(page, "#px-manage") === manage, `${st} : bon message, bons boutons`, t.slice(0, 200));
      await ctx.close();
    }
    // Essai
    let { ctx, page } = await open("plus.html?de=coach", "free");
    ok(/Ton coach de la semaine/.test(await txt(page, "#px-title")) && await shown(page, "tr.hit"), "arrivée depuis une fonction : elle est mise en avant");
    RPC.start_plus_trial = { ok: true, state: STATE.trial }; RPC.my_plus = STATE.trial;
    await page.click("text=Essayer 14 jours gratuitement"); await page.waitForTimeout(400);
    ok(/essai est en cours/.test(await txt(page, "main")) && /Tout est ouvert pendant 14 jours/.test(await txt(page, "#px-msg")) && await page.evaluate(() => !plusLocked("coach")), "essai : ouvert tout de suite");
    ok(!calls.length, "essai : aucun appel au service de paiement");
    await ctx.close();
    // Prix et formules
    ({ ctx, page } = await open("plus.html", "ended")); const o = await txt(page, "#px-offers");
    ok(/19,99 €/.test(o) && /2,99 €/.test(o) && /49,99 €/.test(o) && /1,67 €/.test(o) && /44 %/.test(o), "prix affichés, formule annuelle choisie au départ", o);
    ok(/19,99 € par an/.test(await txt(page, "#px-pay")) && /renouvelé automatiquement chaque année/.test(await txt(page, "#px-terms")), "le bouton dit combien on paie et à quelle fréquence");
    await page.check('input[name=plan][value=life]'); ok(/Acheter pour 49,99 €/.test(await txt(page, "#px-pay")) && !/résilies/.test(await txt(page, "#px-terms")), "à vie : un seul paiement");
    ok(new RegExp(`month: +\\{[^}]*299`).test(read("supabase/functions/plus/index.ts")) && /year: +\{[^}]*1999/.test(read("supabase/functions/plus/index.ts")) && /life: +\{[^}]*4999/.test(read("supabase/functions/plus/index.ts")), "mêmes prix que dans la fonction de paiement");
    // Paiement
    calls.length = 0; edge = async () => [200, { url: "https://evil.example/checkout.stripe.com/" }];
    await page.click("#px-pay"); await page.waitForTimeout(400);
    ok(calls.length === 1 && calls[0].action === "checkout" && calls[0].plan === "life" && !("price" in calls[0]) && page.url().startsWith(BASE) && /ne répond pas/.test(await txt(page, "#px-msg")), "seul le choix part, jamais un prix ; une adresse qui n'est pas Stripe est refusée");
    edge = async () => [400, { error: "Tu as déjà Calosport+." }]; await page.click("#px-pay"); await page.waitForTimeout(300);
    ok(/Tu as déjà Calosport\+/.test(await txt(page, "#px-msg")), "refus du serveur : message affiché");
    await page.route("https://checkout.stripe.com/**", r => r.fulfill({ status: 200, contentType: "text/html", body: "<title>stripe</title>" }));
    calls.length = 0; edge = async () => { await new Promise(r => setTimeout(r, 300)); return [200, { url: "https://checkout.stripe.com/c/pay/x" }]; };
    await page.evaluate(() => { const b = document.getElementById("px-pay"); b.click(); b.click(); }); await page.waitForTimeout(1200);
    ok(/checkout\.stripe\.com/.test(page.url()) && calls.length === 1, "départ vers la page de Stripe, une seule demande même en double appui");
    await ctx.close();
    // Retours
    ({ ctx, page } = await open("plus.html?paiement=annule", "ended"));
    ok(/rien n'a été débité/.test(await txt(page, "#px-msg")) && !page.url().includes("paiement"), "paiement annulé : dit clairement");
    await ctx.close();
    let n = 0; edge = async b => { if (b.action === "sync" && ++n === 2) RPC.my_plus = STATE.sub; return [200, { ok: true }]; };
    ({ ctx, page } = await open("plus.html?paiement=ok", "ended", { wait: 900 }));
    ok(/On vérifie ton paiement/.test(await txt(page, "main")) && !(await shown(page, "#px-offers")), "retour de Stripe : vérification, impossible de repayer pendant ce temps");
    await page.waitForFunction(() => /confirmé et tout est ouvert/.test(document.querySelector("main").innerText), null, { timeout: 12000 }).catch(() => {});
    ok(/confirmé et tout est ouvert/.test(await txt(page, "#px-msg")) && await shown(page, "#px-manage"), "paiement confirmé par le serveur : tout s'ouvre");
    // Résilier, reprendre
    calls.length = 0; edge = async b => { RPC.my_plus = b.action === "cancel" ? { ...STATE.sub, cancel: true } : STATE.sub; return [200, { ok: true }]; };
    await page.click("text=Résilier mon abonnement"); await page.waitForTimeout(250);
    ok(!calls.length && /jusqu'au/.test(await page.evaluate(() => document.body.innerText)), "résilier : une seule confirmation, avec la date de fin");
    await page.evaluate(() => { [...document.querySelectorAll("button")].filter(b => b.textContent.trim() === "Résilier" && b.getClientRects().length).pop().click(); }); await page.waitForTimeout(500);
    ok(calls.some(c => c.action === "cancel") && /est résilié/.test(await txt(page, "main")) && /Reprendre mon abonnement/.test(await txt(page, "#px-manage")), "résilié : l'accès reste jusqu'à la date");
    await page.click("text=Reprendre mon abonnement"); await page.waitForTimeout(500);
    ok(calls.some(c => c.action === "resume") && /continue comme avant/.test(await txt(page, "#px-msg")), "reprise possible avant la fin");
    // Renoncer au contrat : libellés demandés par la loi, contrat rappelé, une confirmation
    ok(!(await page.getByText("Renoncer au contrat ici", { exact: true }).count()), "délai de rétractation passé : pas de bouton");
    RPC.my_plus = STATE.fresh; await page.reload(); await page.waitForTimeout(1200); calls.length = 0;
    edge = async () => { RPC.my_plus = { ...STATE.ended, billing: true }; return [200, { ok: true }]; };
    await page.getByRole("button", { name: "Renoncer au contrat ici" }).click(); await page.waitForTimeout(250); const dlg = await txt(page, "dialog.app-dialog[open]");
    ok(!calls.length && /formule annuelle, achat du \d+/.test(dlg) && /Accusé de réception envoyé à : \S+@/.test(dlg) && /remboursé en entier/.test(dlg), "renoncer : contrat, date et adresse rappelés avant de confirmer", dlg);
    await page.getByRole("button", { name: "Confirmer la rétractation" }).click(); await page.waitForTimeout(500);
    ok(calls.length === 1 && calls[0].action === "withdraw" && /rétractation est enregistrée/.test(await txt(page, "#px-msg")) && await page.evaluate(() => plusLocked("coach")) && await shown(page, "#px-manage"), "rétractation envoyée : dit, version gratuite, factures toujours là");
    RPC.my_plus = { ...STATE.fresh, withdraw: false, withdrawn: true }; await page.reload(); await page.waitForTimeout(1200);
    ok(/remboursement est en cours/.test(await txt(page, "#px-manage")) && !/Résilier|Renoncer au contrat/.test(await txt(page, "#px-manage")), "remboursement en cours : dit, plus de bouton");
    await ctx.setOffline(true); await page.click("text=Factures et moyen de paiement"); await page.waitForTimeout(200);
    ok(/connexion internet/.test(await txt(page, "#px-msg")), "sans réseau : message clair");
    await ctx.close(); edge = null;
    // Hors ligne : fin de l'essai respectée, abonnement avec 7 jours de marge
    for (const [name, s, open_] of [["essai fini hier", { ...STATE.trial, until: day(-1) }, false], ["abonnement échu depuis 3 jours", { ...STATE.sub, until: day(-3) }, true], ["abonnement échu depuis 9 jours", { ...STATE.sub, until: day(-9) }, false], ["fondateur", STATE.founder, true]]){
      STATE.tmp = s; ({ ctx, page } = await open("settings.html", "tmp", { wait: 500 }));
      ok(await page.evaluate(() => !plusLocked("plan")) === open_, `sans réseau, ${name} : ${open_ ? "ouvert" : "fermé"}`); await ctx.close();
    }
    // Suppression du compte
    for (const [st, re] of [["sub", /s'arrête aussi/], ["founder", /à vie/], ["free", null]]){
      ({ ctx, page } = await open("settings.html", st)); await page.evaluate(() => openDeleteAccountModal()); await page.waitForTimeout(150);
      const s = await shown(page, "#delete-plus-note"), v = await txt(page, "#delete-plus-note");
      ok(re ? s && re.test(v) : !s, `suppression du compte (${st}) : ${re ? "conséquence annoncée" : "rien à dire"}`); await ctx.close();
    }
  },

  // ========== coach ==========
  async coach(){
    const { ctx, page } = await open("index.html", "founder");
    const run = (over) => page.evaluate(o => {
      const today = localISODate(), k = n => { const d = new Date(today + "T12:00:00"); d.setDate(d.getDate() - n); return d; };
      const p = { calorie_goal: 2200, protein_goal_g: 140, weekly_workout_goal: 3, water_goal_ml: 2000, sleep_goal_hours: 8, goal: "seche", age: 30, weight_kg: 75, height_cm: 178, ...o.profile };
      const days = o.days ?? 7, meals = [];
      for (let n = 1; n <= days; n++) [["petit-dejeuner", .25, 9], ["dejeuner", .4, 13], ["diner", .35, 20]].forEach(([meal_type, f, h]) => { const d = k(n); d.setHours(h); const we = [0, 6].includes(d.getDay()) ? (o.weekend || 1) : 1; meals.push({ meal_type, calories: (o.kcal ?? 2200) * f * we, protein_g: (o.prot ?? 140) * f, logged_at: d.toISOString() }); });
      const data = { meals, workouts: Array.from({ length: o.done ?? 3 }, (_, i) => ({ scheduled_at: k(1 + i).toISOString() })), planned: o.planned || 0, pain: !!o.pain,
        sleep: Array.from({ length: o.nights ?? 5 }, (_, i) => ({ sleep_date: localISODate(k(i + 1)), duration_min: (o.sleep ?? 8) * 60 })), water: Array.from({ length: o.wdays ?? 5 }, (_, i) => ({ logged_at: k(i + 1).toISOString(), amount_ml: o.water ?? 2000 })),
        muscles: (o.muscles || []).map(([group, n]) => ({ group, day: localISODate(k(n)) })) };
      const r = coachCompute(p, data, { today, has: x => !o.only || o.only === x, short: !!o.short });
      return { ids: (r.tips || []).map(t => t.id), texts: (r.tips || []).map(t => t.text), good: r.good, empty: !!r.empty };
    }, over || {});
    const has = async (name, over, id, yes = true) => { const r = await run(over); ok(r.ids.includes(id) === yes, name, r); return r; };
    let r = await run({}); ok(!r.ids.length && r.good, "semaine réussie : un point positif, aucun conseil inventé", r);
    r = await has("peu de protéines : conseil sur le repas qui en apporte le moins", { prot: 90 }, "protein"); ok(/petit-déjeuner/.test(r.texts.join()), "… il nomme le petit-déjeuner", r);
    r = await has("végétarien sans lactose ni œuf : idées adaptées", { prot: 90, profile: { diet_prefs: ["vegetarien", "lactose", "oeuf"] } }, "protein"); ok(!/skyr|œuf|jambon|poulet|thon/.test(r.texts.join()), "… ni skyr, ni œufs, ni viande", r);
    await has("au-dessus de l'objectif", { kcal: 2700, prot: 160 }, "high"); await has("écart dû au week-end", { kcal: 2150, weekend: 1.9 }, "weekend");
    await has("14 ans : jamais « mange moins »", { kcal: 2700, profile: { age: 15 } }, "high", false); await has("IMC de 17 : jamais « mange moins »", { kcal: 2700, profile: { weight_kg: 54 } }, "high", false);
    await has("prise de masse : dépasser n'est pas un problème", { kcal: 2700, profile: { goal: "prise_masse" } }, "high", false);
    r = await has("très en dessous pendant une sèche : manger plus", { kcal: 1500, prot: 140 }, "low"); ok(/perdre du muscle/.test(r.texts.join()), "… avec la raison", r);
    await has("deux jours notés : rien sur les calories", { days: 2, kcal: 3500 }, "high", false); await has("deux jours notés : commencer par un repas", { days: 2 }, "log"); await has("compte récent ou pause : pas de reproche sur ce qui manque", { days: 2, done: 0, short: true }, "log", false);
    await has("séances en retard, rien de prévu", { done: 1 }, "workouts"); await has("séances en retard, mais la prochaine est prévue", { done: 1, planned: 1 }, "workouts", false); await has("six jours d'entraînement : repos", { done: 6 }, "rest");
    await has("sommeil court", { sleep: 6.5 }, "sleep"); await has("deux nuits notées : rien", { sleep: 5, nights: 2 }, "sleep", false); await has("eau", { water: 1200 }, "water");
    const M = [["Dos", 2], ["Dos", 5], ["Pectoraux", 8], ["Pectoraux", 2], ["Quadriceps", 25]];
    await has("jambes oubliées depuis plus de 14 jours", { muscles: M }, "muscle"); await has("douleur signalée : pas de conseil sur les muscles", { muscles: M, pain: true }, "muscle", false); await has("groupe jamais travaillé : pas de reproche", { muscles: M.slice(0, 4) }, "muscle", false);
    r = await run({ days: 0, done: 0, nights: 0, wdays: 0, short: true }); ok(r.empty, "compte vide : message d'accueil", r);
    r = await run({ days: 1, done: 0, sleep: 5, water: 800, kcal: 1000 }); ok(r.ids.length === 3, "trois conseils au plus", r);
    r = await run({ only: "sport", days: 0, done: 1 }); ok(!r.ids.some(i => ["log", "protein", "water"].includes(i)), "usage « sport seul » : rien sur les repas", r);
    r = await run({ only: "nutrition", done: 0 }); ok(!r.ids.includes("workouts"), "usage « calories seules » : rien sur les séances", r);
    ok(await shown(page, "#block-coach details") && /conseil/.test(await txt(page, "#block-coach .s")), "carte sur l'accueil, repliée, avec le nombre de conseils");
    await page.evaluate(() => { document.querySelector("#block-coach details").open = true; });
    ok(await page.evaluate(() => [...document.querySelectorAll("#block-coach a")].every(a => a.getAttribute("href")[0] === "#" ? document.querySelector(a.getAttribute("href")) : /^[a-z-]+\.html/.test(a.getAttribute("href")))), "chaque bouton mène quelque part");
    await ctx.close();
    // Pause, blocs de l'accueil, masquage en gratuit
    const key = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv"); };
    db.profiles[0].pause_periods = [{ start: key(-1), end: key(3) }]; let o = await open("index.html", "sub"); ok(!(await shown(o.page, "#block-coach")), "pendant une pause : rien"); await o.ctx.close(); db.profiles[0].pause_periods = [];
    o = await open("index.html", "sub", { store: { "calosport-home-blocks": JSON.stringify({ order: ["week"], hidden: ["coach"] }) } }); ok(!(await shown(o.page, "#block-coach")), "bloc masqué dans Réglages → Accueil : rien"); await o.ctx.close();
    o = await open("index.html", "free"); await o.page.click("#block-coach .coach-x"); ok(!(await shown(o.page, "#block-coach")), "gratuit : la carte se masque"); await o.page.reload(); await o.page.waitForTimeout(1300);
    ok(!(await shown(o.page, "#block-coach")), "… et ne revient pas à la visite suivante");
    await o.page.evaluate(k => localStorage.setItem(k, String(Date.now() - 31 * 864e5)), "calosport-coach-hide-" + UID); await o.page.reload(); await o.page.waitForTimeout(1300); ok(await shown(o.page, "#block-coach"), "… avant 30 jours"); await o.ctx.close();
  },

  // ========== couleurs ==========
  async couleurs(){
    const lum = (r) => { const c = r.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const PAIRS = [["text", "bg"], ["text", "surface"], ["text", "surface-2"], ["text-muted", "bg"], ["text-muted", "surface"], ["text-muted", "surface-2"], ["lime", "surface"], ["lime", "bg"], ["lime", "lime-dim"], ["on-accent", "lime"], ["on-hero", "hero"], ["hero-muted", "hero"], ["flame", "surface"], ["flame", "flame-dim"], ["volt", "surface"], ["volt", "volt-dim"], ["grape", "surface"], ["grape", "grape-dim"], ["plus", "surface"]];
    for (const theme of ["light", "dark"]){
      const { ctx, page } = await open("index.html", "sub", { theme }); const res = {};
      for (const id of ["foret", "ocean", "prune", "terracotta", "ardoise"]) res[id] = await page.evaluate(([c, pairs]) => { setThemeColors(c); const x = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        const px = v => { x.clearRect(0, 0, 1, 1); x.fillStyle = v; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); }, g = n => getComputedStyle(document.documentElement).getPropertyValue("--" + n).trim();
        return pairs.map(([a, b]) => g(a) && g(b) ? [a + "/" + b, px(g(a)), px(g(b))] : null).filter(Boolean); }, [id, PAIRS]);
      for (const id in res){ const base = Object.fromEntries(res.foret.map(([n, a, b]) => [n, cr(a, b)])), bad = res[id].filter(([n, a, b]) => cr(a, b) < Math.min(4.5, base[n])).map(([n, a, b]) => n + " " + cr(a, b).toFixed(2)); ok(res[id].length > 14 && !bad.length, `${theme}, ${id} : textes lisibles (4,5 au moins)`, bad); }
      await ctx.close();
    }
    let { ctx, page } = await open("settings.html", "sub"); await openAll(page);
    await page.click('#color-group button:has-text("Océan")');
    ok(await page.evaluate(() => document.documentElement.dataset.colors) === "ocean" && await page.locator('#color-group [aria-checked="true"]').innerText() === "Océan", "réglage : la couleur change tout de suite");
    await page.evaluate(() => { document.getElementById("contrast-pref").click(); }); await page.waitForTimeout(100);
    ok(!(await page.evaluate(() => document.documentElement.dataset.colors)) && /plus lisibles/.test(await txt(page, "#couleurs-sub")), "contrastes renforcés : prioritaires sur la couleur"); await page.evaluate(() => { document.getElementById("contrast-pref").click(); });
    await page.goto(BASE + "calories.html"); ok(await page.evaluate(() => document.documentElement.dataset.colors) === "ocean", "gardée sur les autres pages, dès le premier affichage");
    await page.emulateMedia({ media: "print" }); ok(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--lime").trim()) !== "#1F5673", "impression : couleurs Calosport"); await page.emulateMedia({ media: "screen" });
    await page.evaluate(s => plusSet(s), STATE.ended); await page.waitForTimeout(1500);
    ok(!(await page.evaluate(() => document.documentElement.dataset.colors)) && await page.evaluate(() => localStorage.getItem("calosport-colors")) === "ocean", "abonnement terminé : retour au vert, le choix est gardé");
    await ctx.close();
    ({ ctx, page } = await open("settings.html", "free")); await openAll(page); await page.click('#color-group button:has-text("Prune")'); await page.waitForTimeout(200);
    ok(!(await page.evaluate(() => document.documentElement.dataset.colors)) && /L'appli à tes couleurs/.test(await page.evaluate(() => document.body.innerText)), "gratuit : la fenêtre explique Calosport+"); await ctx.close();
  },

  // ========== affichage ==========
  ecran320: () => screens(320, "light"), ecran390: () => screens(390, "dark"), ecran1280: () => screens(1280, "light"),

  // ========== anglais, aide, recherche ==========
  async anglais(){
    // Anglais : aucun mot français dans ce qui appartient à Calosport+
    const FR = /[éèêàçùœ]|\b(le|la|les|des|une|tes|ton|ta|pour|avec|sur|jours|séances|repas|dans|par|est|sans|vie)\b/i, bad = [];
    for (const [url, st] of [...SCREENS, ["plus.html", "off"], ["plus.html", "late"], ["plus.html", "life"], ["plus.html", "fresh"], ["plus.html?de=stats", "free"], ["plus.html?paiement=annule", "free"], ["progress.html?tab=habitudes", "free"]]){
      const { ctx, page } = await open(url, st, { lang: "en", wait: 1300 }); await openAll(page); await page.waitForTimeout(300);
      const lines = await page.evaluate(u => (u.startsWith("plus.html") ? [document.querySelector("main")] : [...document.querySelectorAll(".plus-lock, .plus-line, .plus-count, .plus-row, #block-coach, #couleurs, .home-block-row[data-key=coach]")]).filter(e => e && e.getClientRects().length).flatMap(e => e.innerText.split("\n")), url);
      lines.filter(l => FR.test(l.replace(/Calosport\S*/g, ""))).forEach(l => bad.push([url, st, l])); await ctx.close();
    }
    ok(!bad.length, "anglais : rien n'est resté en français", bad);
    const { ctx, page } = await open("plus.html", "ended", { lang: "en" }); ok(/€19\.99/.test(await txt(page, "#px-offers")) && !/19,99/.test(await txt(page, "main")), "anglais : prix écrits à l'anglaise"); await ctx.close();
    // Aide et recherche, une fois lancé
    const a = await open("aide.html", "free"); ok(await a.page.locator("#plus .aide-q").count() === 14, "aide : thème Calosport+ une fois lancé"); await a.ctx.close();
    const s = await open("index.html", "free"); const names = await s.page.evaluate(async () => { openSearch(); await new Promise(r => setTimeout(r, 600)); const i = document.getElementById("srch-input"); i.value = "resilier"; i.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => setTimeout(r, 400)); return document.querySelector(".srch[open]").innerText; });
    ok(/Calosport\+ : formules et abonnement/.test(names), "recherche : « résilier » mène à l'abonnement"); await s.ctx.close();
  },
};

async function one(n){
  seed(); browser = await chromium.launch();
  try { await TESTS[n](); } catch (e){ ok(false, n + " : " + e.message.split("\n")[0]); }
  ok(!errors.length, "aucune erreur dans les pages", [...new Set(errors)]);
  await browser.close(); process.exit(fails ? 1 : 0);
}
// Sans PART : chaque partie dans son propre programme (la fausse base garde un état), 3 à la fois
async function all(){
  const { spawn } = require("child_process"), left = Object.keys(TESTS); let bad = 0;
  const next = async () => { for (let n; (n = left.shift()); ) await new Promise(res => { let out = ""; const c = spawn(process.execPath, [__filename], { env: { ...process.env, PART: n } });
    c.stdout.on("data", d => out += d); c.stderr.on("data", d => out += d); c.on("close", code => { if (code) bad++; console.log(`\n— ${n}\n${out.trim()}`); res(); }); }); };
  await Promise.all([next(), next(), next()]);
  console.log(bad ? `\n${bad} partie(s) en échec` : "\nTout est bon"); process.exit(bad ? 1 : 0);
}
PART ? one(PART) : all();
