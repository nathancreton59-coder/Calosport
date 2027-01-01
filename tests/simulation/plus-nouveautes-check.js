// Test des 8 nouveautés de Calosport+ (1er janv. 2027) : vrai code, fausse API Supabase.
//  court | cuisine | resto | muscles | recalcul | remplacer | comparer | course | verrous | ecrans | anglais
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/plus-nouveautes-check.js
// (parties en parallèle, 4 à la fois ; PART=… pour une seule ; SHOTS=dossier pour des captures)
const { spawn } = require("child_process");
const { chromium } = require("playwright");
const { BASE, SB, UID, db, RPC, api, session, writes } = require("./fake-api");
const PART = process.env.PART;
let fails = 0; const ok = (c, m, more) => { console.log((c ? "OK    " : "ÉCHEC ") + m + (!c && more !== undefined ? " → " + JSON.stringify(more).slice(0, 500) : "")); if (!c) fails++; };
const id = () => require("crypto").randomUUID();
const at = (n, h = 18, m = 0) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, m, 0, 0); return d.toISOString(); };
const key = iso => new Date(iso).toLocaleDateString("sv");
const FREE = { launched: true, active: false, source: null, until: null, trial_used: false, cancel: false, billing: false, picks: ["poulet-curry", "porridge-banane"] };
const ON = { launched: true, active: true, source: "founder", until: null, trial_used: false, cancel: false, billing: false };
const LIB = [["Développé couché", "Pectoraux"], ["Développé incliné haltères", "Pectoraux"], ["Rowing barre", "Dos"], ["Tirage vertical", "Dos"], ["Squat", "Jambes"], ["Extension des jambes", "Quadriceps"], ["Leg curl allongé", "Ischios"], ["Hip thrust barre", "Fessiers"],
  ["Mollets debout", "Mollets"], ["Développé militaire", "Épaules"], ["Élévations latérales", "Épaules"], ["Curl biceps barre", "Biceps"], ["Extensions triceps poulie", "Triceps"], ["Crunch", "Abdominaux"], ["Tapis de course", "Cardio"]];
function reset(){
  for (const t of Object.keys(db)) if (t !== "profiles") db[t] = [];
  db.exercise_library = LIB.map(([name, muscle_group]) => ({ id: id(), user_id: null, name, muscle_group }));
  Object.assign(db.profiles[0], { calorie_goal: 2200, protein_goal_g: 150, carbs_goal_g: 250, fat_goal_g: 70, age: 31, sex: "homme", height_cm: 178, weight_kg: 75, goal: "maintien", app_mode: "both", diet_prefs: [], pause_periods: [], theme_preference: "light", calorie_cycling: false });
  writes.length = 0;
}
// exos : [nom, nombre de séries, reps, kg, options de l'exercice]
function workout(name, n, exos, o = {}){
  const done = o.completed !== undefined ? o.completed : n < 0;
  const w = { id: id(), user_id: UID, name, workout_type: "Force", duration_min: 60, scheduled_at: at(n, o.h), created_at: at(n), completed: done, is_deload: false, notes: null };
  db.workouts.push(Object.assign(w, o.w || {}));
  exos.forEach(([nm, c, reps, kg, eo = {}], i) => {
    const e = { id: id(), workout_id: w.id, name: nm, sets: c, reps, rest_seconds: 90, position: i, done: false, block_id: null, exercise_library_id: (db.exercise_library.find(l => l.name === nm) || {}).id || null, ...eo };
    db.exercises.push(e);
    for (let s = 0; s < c; s++) db.workout_sets.push({ id: id(), exercise_id: e.id, set_number: s + 1, weight_kg: kg ?? null, reps, is_warmup: false, no_rest_before: false, completed: done && !o.skip, created_at: at(n) });
  });
  return w;
}
const meal = (n, type, kcal, h = 12, o = {}) => db.meals.push({ id: id(), user_id: UID, name: "Repas", meal_type: type, calories: kcal, protein_g: 30, carbs_g: 50, fat_g: 15, weight_g: 300, logged_at: at(n, h), ...o });

async function route(r){
  const req = r.request(), u = new URL(req.url()), t = u.pathname.split("/").pop(), o = u.searchParams.get("order") || "";
  if (db[t] && o && req.method() === "GET"){ const l = o.split(",").map(x => x.split("."));
    db[t].sort((a, b) => { for (const [c, dir] of l){ const x = a[c] ?? "", y = b[c] ?? ""; if (x !== y) return (x < y ? -1 : 1) * (dir === "desc" ? -1 : 1); } return 0; }); }
  if (req.method() === "POST" && db[t]){ const b = JSON.parse(req.postData() || "[]"); if (Array.isArray(b) && new Set(b.map(x => Object.keys(x).sort().join())).size > 1) ok(false, "colonnes différentes dans un même envoi : " + t); }
  return api(r);
}
let browser; const errors = [];
async function open(url, { st = ON, w = 390, h = 844, lang, theme = "light", store = {}, clock } = {}){
  if (st) RPC.my_plus = st; else delete RPC.my_plus;
  db.profiles[0].theme_preference = theme;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block", reducedMotion: "reduce" });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  await ctx.route(SB + "/**", route);
  await ctx.addInitScript(o => { if (sessionStorage.getItem("t")) return; sessionStorage.setItem("t", "1"); for (const k in o) localStorage.setItem(k, o[k]); }, {
    "sb-chudgiyvesnjftggbpyx-auth-token": JSON.stringify(session(36000)), "calosport-entry-ok": UID, ["calosport-consent-ok-" + UID]: "1", "calosport-theme-resolved": theme, "calosport-install-later": JSON.stringify({ n: 9, at: Date.now() }),
    ["calosport-rappels-ask-" + UID]: JSON.stringify({ n: 9, at: Date.now() }), ...(lang ? { "calosport-lang": lang } : {}), ...(st ? { ["calosport-plus-" + UID]: JSON.stringify({ s: st, at: Date.now() }) } : {}), ...store });
  const page = await ctx.newPage();
  if (clock) await page.clock.install({ time: new Date(clock) });
  page.on("pageerror", e => errors.push(`${url} : ${e.message}`));
  page.on("console", m => { if (/Content Security Policy/i.test(m.text())) errors.push(url + " : " + m.text()); });
  await page.goto(BASE + url); await page.waitForLoadState("networkidle"); await page.waitForTimeout(500);
  return { ctx, page };
}
const dlg = page => page.locator("dialog.pd");
const txt = async l => (await l.innerText()).replace(/\s+/g, " ").trim();
const shot = async (page, n) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
const parts = {};

// ---------- « J'ai peu de temps » ----------
const DAY = [["Développé couché", 4, 8, 60], ["Élévations latérales", 4, 15, 8], ["Rowing barre", 4, 8, 50], ["Curl biceps barre", 3, 12, 25], ["Squat", 4, 8, 80], ["Tapis de course", 1, null, null]];
parts.court = async () => {
  reset(); const w = workout("Full body", 0, DAY, { completed: false });
  const run = db.exercises.find(e => e.name === "Tapis de course"); db.workout_sets.find(s => s.exercise_id === run.id).duration_sec = 1200;
  const snap = () => JSON.stringify([db.workouts, db.exercises, db.workout_sets].map(l => l.map(x => JSON.stringify(x)).sort())), before = snap();
  const { ctx, page } = await open("sport.html");
  const calc = await page.evaluate(() => {
    const e = (id, main, sets, o = {}) => ({ id, main, cardio: false, sets, warm: 0, work: 40, rest: 90, sec: 0, block: null, ...o });
    const list = [e("a", true, 4), e("b", false, 4), e("c", true, 4), e("d", false, 3), e("r", false, 1, { cardio: true, sec: 1200 })];
    return { r: [20, 30, 45, 200].map(m => { const p = ssPlan(list, m); return { m, keep: p.keep, sec: p.sec, full: p.full }; }),
      sup: ssPlan([e("x", true, 3, { block: "k" }), e("y", false, 3, { block: "k" }), e("z", false, 3)], 12).keep, tiny: ssPlan([e("a", true, 5, { rest: 300 })], 1).keep };
  });
  ok(calc.r.slice(0, 3).every(x => x.sec <= x.m * 60), "la séance courte tient dans le temps choisi", calc.r);
  ok(calc.r[0].keep.a >= 3 && calc.r[0].keep.c >= 3 && !calc.r[0].keep.d, "20 min : les mouvements principaux d'abord", calc.r[0]);
  ok(calc.r[3].sec === calc.r[3].full, "assez de temps : rien n'est retiré");
  ok(calc.sup.x === calc.sup.y && calc.sup.x > 0, "un superset reste entier", calc.sup);
  ok(calc.tiny.a >= 1, "toujours au moins un exercice");
  await page.click("#short-btn"); await dlg(page).waitFor();
  await page.click("[data-min='20']"); await shot(page, "court-choix");
  ok(/pas aujourd'hui/.test(await txt(dlg(page))) && /Environ \d+ min, repos compris/.test(await txt(dlg(page))), "ce qui est gardé et laissé de côté est montré");
  await page.click("[data-a=go]"); await page.waitForTimeout(300);
  const rd = page.locator("dialog.rd-dialog [data-act=skip]"); if (await rd.count()) await rd.click();
  await page.locator("#live-overlay.open").waitFor(); await shot(page, "court-seance");
  const live = () => page.evaluate(() => live.exercises.map(e => [e.name, e.loggedSets.length]));
  const l1 = await live();
  ok(l1.length < 6 && l1.some(x => x[0] === "Développé couché") && l1.some(x => x[0] === "Squat") && !l1.some(x => x[0] === "Tapis de course"), "séance en cours raccourcie", l1);
  ok(snap() === before, "rien n'a changé dans la séance enregistrée");
  await page.reload(); await page.waitForTimeout(1500); await page.evaluate(() => launchLiveSession()); await page.waitForTimeout(300); if (await rd.count()) await rd.click();
  await page.locator("#live-overlay.open").waitFor();
  ok(JSON.stringify(await live()) === JSON.stringify(l1), "même séance courte après un rechargement");
  await page.evaluate(() => { goToSummary(); return finishWorkout(); }); await page.waitForTimeout(500);
  ok(await page.evaluate(() => pdRead("short") === null), "choix oublié une fois la séance terminée");
  await ctx.close();
};

// ---------- remplacer un ingrédient ----------
parts.remplacer = async () => {
  reset(); db.profiles[0].diet_prefs = ["lactose"];
  const { ctx, page } = await open("recettes.html");
  const c = await page.evaluate(() => {
    const keys = new Set(RECIPES.flatMap(r => r.ing.map(i => i[0])));
    return { bad: SWAP_GROUPS.flatMap(g => Object.keys(g)).filter(k => !NUTRI[k] || !ingName(k)), milk: swapOptions("lait", []).map(x => x[0]), cheese: swapOptions("feta", []).length,
      covered: [...keys].filter(k => k && swapOptions(k, []).length).length, n: keys.size, veg: (() => { DIET_PREFS = ["vegetarien"]; const o = swapOptions("tofu", []); DIET_PREFS = ["lactose"]; return o.length; })() };
  });
  ok(!c.bad.length, "tous les remplaçants existent", c.bad); ok(c.milk.join() === "boisson_soja" && c.cheese === 0 && c.veg === 0, "allergies et régimes respectés", c);
  const rec = await page.evaluate(() => { const r = RECIPES.find(x => x.id === "poulet-curry"); return { kcal: perPortion(r), ing: r.ing }; });
  await page.evaluate(() => openRecipe("poulet-curry")); await page.waitForTimeout(200);
  const i = rec.ing.findIndex(x => x[0] === "poulet");
  await page.locator(".swap-btn").first().waitFor(); await page.evaluate(i => swapOpen(i), i); await dlg(page).waitFor(); await shot(page, "remplacer");
  await dlg(page).locator("[data-k=tofu]").click(); await page.waitForTimeout(200); await shot(page, "remplacer-fiche");
  const after = await page.evaluate(i => { const r = ALL().find(x => x.id === "poulet-curry"); return { m: perPortion(r), ing: r.ing[i], nom: r.nom, same: RECIPES.find(x => x.id === "poulet-curry").ing[i][0] }; }, i);
  ok(after.ing[0] === "tofu" && after.m.kcal !== rec.kcal.kcal && after.same === "poulet", "ingrédient remplacé, calories recalculées, recette d'origine intacte", after);
  ok(/tofu/i.test(await page.locator("#rec-detail").innerText()) && /Les étapes parlent encore/.test(await page.locator("#rec-detail").innerText()), "fiche : tofu affiché et rappel sur les étapes");
  await page.evaluate(() => rpSetCook(3, "rp-more")); ok(/tofu/i.test(await page.locator(".rec-ing").innerText()), "suit le nombre de personnes");
  await page.evaluate(() => logRecipeMeal()); await page.waitForTimeout(400);
  ok(db.meals.length === 1 && db.meals[0].calories === (await page.evaluate(() => Math.round(perPortion(rpCurrent()).kcal * portions))) && /tofu/.test(db.meals[0].name), "« J'ai mangé ça » note les bonnes calories", db.meals);
  await page.reload(); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => /tofu/.test(ALL().find(x => x.id === "poulet-curry").nom)), "choix gardé après un rechargement");
  await page.evaluate(() => { openRecipe("poulet-curry"); swapReset(); });
  ok(await page.evaluate(() => ALL().find(x => x.id === "poulet-curry").ing.some(x => x[0] === "poulet") && pdRead("swap") === null), "retour à la recette d'origine");
  await ctx.close();
};

// ---------- session cuisine ----------
parts.cuisine = async () => {
  reset();
  const days = Array.from({ length: 7 }, (_, i) => ({ dejeuner: { id: i % 2 ? "poulet-curry" : "chili-boeuf", portions: 1.5 }, diner: { id: "lasagnes", portions: 1 } }));
  const { ctx, page } = await open("recettes.html?tab=plan");
  const c = await page.evaluate(() => {
    const p = s => bcParse(s), all = RECIPES.flatMap(r => r.etapes), timed = all.map(x => bcParse(x));
    const d = (...s) => ({ steps: s.map(([min, alone, o = {}]) => ({ min, alone, oven: false, temp: null, ...o })) });
    return { a: p("Enfourne 18 min à 180 °C."), b: p("Cuis les crêpes dans une poêle, 1 à 2 min par face."), c: p("Laisse au frigo toute la nuit."), d: p("Répartis dans 2 verres et laisse 1 h au frigo."), e: p("Cuis 4-5 min à feu moyen en remuant."), f: p("Couvre et cuis 18 min à feu doux."),
      max: Math.max(...timed.map(x => x.min)), alone: timed.filter(x => x.alone).length,
      mix: bcEstimate([d([5, false], [30, true]), d([10, false], [15, true])]), oven: bcEstimate([d([20, true, { oven: true, temp: 200 }]), d([20, true, { oven: true, temp: 150 }])]), ids: RECIPES.filter(r => r.cat === "plat").map(r => r.id).slice(0, 400) };
  });
  ok(c.a.min === 18 && c.a.alone && c.a.temp === 180 && !c.b.alone && c.b.min === 2 && c.c.night && !c.c.alone && c.d.min === 60 && c.d.alone && c.e.min === 5 && !c.e.alone && c.f.alone, "temps lus dans les étapes", c);
  ok(c.max <= 240 && c.alone > 80, "étapes de toutes les recettes lues", [c.max, c.alone]);
  ok(c.mix < 63 && c.mix >= 36, "deux plats se mélangent", c.mix); ok(c.oven > 40, "deux températures de four : l'un après l'autre", c.oven);
  const two = c.ids.filter(x => x).slice(0, 60);
  const pick = await page.evaluate(ids => { const f = k => ids.find(id => { const d = bcDish(id, 2); return d && d.steps.length >= 3 && d.steps.slice(0, -1).some(s => s.alone) === k; }); return [f(true), f(false)]; }, two);
  await page.evaluate(([a, b]) => { MP.plan = { start: localISODate(), veg: false, diet: [], days: Array.from({ length: 7 }, (_, i) => ({ dejeuner: { id: i % 2 ? a : b, portions: 1.5 } })) }; renderPlan(); }, pick);
  await page.click("#mp-cook-btn"); await dlg(page).waitFor(); await shot(page, "cuisine-choix");
  ok((await dlg(page).locator(".bc-pick").count()) === 2 && /Environ/.test(await txt(dlg(page))), "plats du plan proposés, durée estimée");
  ok((await txt(dlg(page).locator(".bc-pick").first().locator("b"))) === "6", "parts additionnées (4 × 1,5)", await txt(dlg(page).locator(".bc-pick").first()));
  await page.click("[data-a=go]"); await shot(page, "cuisine-ingredients"); await page.click("[data-a=cook]");
  let n = 0, timers = 0, seen = new Set();
  for (; n < 60; n++){
    if (await dlg(page).locator("[data-a=save]").count()) break;
    const tm = dlg(page).locator("[data-a=timer]"), dn = dlg(page).locator("[data-a=done]");
    if (await tm.count()){ timers++; if (timers === 1) await shot(page, "cuisine-etape"); await tm.click(); if (timers === 1) await shot(page, "cuisine-minuteur"); }
    else if (await dn.count()) await dn.click();
    else {
      if (timers === 1 && !seen.has("r")){ seen.add("r"); await page.reload(); await page.waitForTimeout(1200); await page.evaluate(() => bcOpen()); await page.click("dialog.pd [data-a=go]"); ok(await dlg(page).locator(".bc-timer").count() > 0, "minuteur retrouvé après un rechargement"); }
      await page.evaluate(() => { bc.st.forEach(x => { if (x.until > Date.now()) x.until = Date.now() - 1; }); bcTime(); });
      const st = dlg(page).locator("[data-stop]"); while (await st.count()) await st.first().click();
    }
  }
  ok(n < 60 && timers > 0, "guide parcouru jusqu'au bout", [n, timers]); await shot(page, "cuisine-fin");
  await dlg(page).locator("[data-pless='0']").click(); await page.click("[data-a=save]"); await page.waitForTimeout(500);
  ok(db.prepared_meals.length === 2 && db.prepared_meals.some(x => x.portions_total === 5) && db.prepared_meals.every(x => x.calories > 50 && x.source === "recette"), "portions rangées dans les plats préparés", db.prepared_meals);
  ok(await page.evaluate(() => pdRead("cook") === null), "session terminée"); await ctx.close();
};

// ---------- resto ----------
parts.resto = async () => {
  reset(); meal(0, "petit-dejeuner", 450, 8);
  const day = new Date().toLocaleDateString("sv");
  const { ctx, page } = await open("calories.html", { clock: day + "T09:30:00" });
  const c = await page.evaluate(() => {
    const f = o => restoPlan({ goal: 2200, eaten: { "petit-dejeuner": 450 }, hour: 9, meal: "diner", kcal: 1000, ...o });
    return { a: f({}), big: f({ kcal: 3000 }), kid: f({ kcal: 3000, protect: true }), small: f({ kcal: 300 }), late: f({ hour: 19 }), young: [rsYoung({ age: 16 }), rsYoung({ age: 30, weight_kg: 50, height_cm: 178 }), rsYoung({ age: 30, weight_kg: 75, height_cm: 178 })] };
  });
  ok(c.a.meals.length === 2 && c.a.total >= 2190 && c.a.total <= 2260, "autres repas ajustés autour de l'objectif", c.a);
  ok(c.big.meals.every(m => m.kcal >= m.usual * .74) && c.big.over > 1000, "jamais sous 75 % d'un repas normal", c.big); ok(c.kid.meals.every(m => Math.abs(m.kcal - m.usual) <= 5), "moins de 18 ans ou poids bas : rien n'est réduit", c.kid);
  ok(c.small.meals.every(m => m.kcal <= m.usual + 5) && !c.late.meals.length && c.young.join() === "true,true,false", "petit resto, soir, profils à protéger", c);
  await page.click("#resto-box button"); await dlg(page).waitFor(); await shot(page, "resto");
  await page.fill("[data-kcal]", "50"); ok(await page.locator("[data-ok]").isDisabled(), "nombre trop petit refusé");
  await page.click("[data-size='1300']"); await page.click("[data-ok]"); await page.waitForTimeout(200);
  ok(/1[\s  ]?300 kcal réservés/.test(await txt(page.locator("#resto-box"))) && (await page.evaluate(() => restoTarget("diner"))) === 1300 && (await page.evaluate(() => mealTarget({ goal: 2200, cal: 1750, protein: 100, carbs: 150, fat: 50 }).cal)) < 800, "réservation affichée, suggestions adaptées", await txt(page.locator("#resto-box")));
  await page.locator("#resto-box").scrollIntoViewIfNeeded(); await shot(page, "resto-carte"); ok(!writes.some(w => w.table !== "profiles"), "rien n'est envoyé", writes);
  await page.evaluate(() => dayGo(localISODate(new Date(Date.now() - 864e5)))); await page.waitForTimeout(400); ok(!await page.locator("#resto-box").isVisible(), "caché un jour passé");
  meal(0, "diner", 1200, 21); await page.evaluate(() => dayGo(null)); await page.waitForTimeout(600);
  ok(await page.evaluate(() => pdRead("resto") === null) && !/réservés/.test(await page.locator("#resto-box").innerText()), "s'arrête quand le repas est noté"); await ctx.close();
};

// ---------- équilibre des muscles ----------
const SPLIT = [["Développé couché", 4, 8, 60], ["Tirage vertical", 4, 10, 50], ["Développé militaire", 4, 8, 30], ["Curl biceps barre", 3, 12, 25], ["Extensions triceps poulie", 3, 12, 20], ["Extension des jambes", 4, 12, 40], ["Crunch", 3, 20, null], ["Hip thrust barre", 3, 10, 60]];
const tab = async (page, n) => { await page.evaluate(n => pageTabShow(n), n); await page.waitForTimeout(500); };
parts.muscles = async () => {
  reset(); for (let i = 1; i <= 5; i++) workout("Full", -i * 3, SPLIT);
  const next = workout("Full", 2, [["Squat", 3, 8, 80]], { completed: false });
  let { ctx, page } = await open("sport.html"); await tab(page, "resultats");
  const card = page.locator("#balance-card");
  ok(/Encore 1 séances?/.test(await txt(card)), "moins de 6 séances : aucun constat", await txt(card)); await ctx.close();
  workout("Full", -18, SPLIT);
  ({ ctx, page } = await open("sport.html")); await tab(page, "resultats");
  ok(/Ischios : seulement/.test(await page.locator("#balance-card").innerText()), "ischios repérés", await txt(page.locator("#balance-card"))); await shot(page, "muscles-carte");
  await page.click("#balance-card .ok"); await dlg(page).locator("[data-ok]").waitFor(); await shot(page, "muscles-ajout"); await page.click("[data-ok]"); await page.waitForTimeout(900);
  const added = db.exercises.filter(e => e.workout_id === next.id).sort((a, b) => a.position - b.position);
  ok(added.length === 2 && added[1].name === "Leg curl allongé" && added[1].position === 1 && db.workout_sets.filter(x => x.exercise_id === added[1].id).length === 3, "exercice ajouté à la prochaine séance", added);
  ok(await page.evaluate(w => mbAdd(EXERCISE_LIBRARY.find(e => e.name === "Leg curl allongé"), w), next.id) === "same", "pas deux fois le même exercice");
  await page.locator(".undo-btn").click(); await page.waitForTimeout(500); ok(db.exercises.filter(e => e.workout_id === next.id).length === 1, "« Annuler » le retire");
  await page.evaluate(() => mbOpen()); await dlg(page).waitFor(); await shot(page, "muscles-detail"); ok(await dlg(page).locator("li").count() === 10, "détail des 10 muscles");
  const day = new Date().toLocaleDateString("sv"); db.pain_reports = [{ id: id(), user_id: UID, zone: "Cuisse", intensity: 2, start_date: day, end_date: day, created_at: at(0) }];
  await ctx.close(); ({ ctx, page } = await open("sport.html")); await tab(page, "resultats");
  const pain = await page.evaluate(() => [PAIN_ACTIVE.length, mbPicks("Ischios", new Set()).length]); ok(pain.join() === "1,0" && /signalé une douleur/.test(await page.locator("#balance-card").innerText()), "muscle douloureux : rien de proposé", pain);
  await ctx.close();
};

// ---------- programme recalculé ----------
parts.recalcul = async () => {
  reset();
  // 3 séances par semaine ; les 3 dernières ratées
  const wd = d => (new Date(at(d)).getDay() + 6) % 7, days = []; for (let i = -7; i < 21; i++) if ([0, 2, 4].includes(wd(i))) days.push(i);
  workout("Prog. Muscle — Push A", -12, SPLIT.slice(0, 2), {});
  const ws = days.map((d, i) => workout("Prog. Muscle — Séance " + (i + 1), d, [["Squat", 3, 8, 80]], { completed: false })), other = workout("Yoga", days.find(d => d > 0), [["Crunch", 1, 10, null]], { completed: false });
  const before = JSON.stringify(ws.map(w => [w.id, w.scheduled_at]));
  let { ctx, page } = await open("sport.html"); await page.waitForTimeout(600);
  const missed = ws.filter(w => key(w.scheduled_at) < key(at(0))).length;
  ok(/Adapter la suite/.test(await page.locator("#adapt-card").innerText()) && !await page.locator("#missed-card").isVisible(), "proposé sur la page Sport, sans doubler la carte « séance manquée »", [missed, await page.locator("#adapt-card").innerText()]);
  await shot(page, "recalcul-carte"); await page.click("#adapt-card .ok"); await dlg(page).locator("[data-ok]").waitFor(); await shot(page, "recalcul"); await page.click("[data-ok]"); await page.waitForTimeout(1500);
  const now = ws.map(w => db.workouts.find(x => x.id === w.id)), ks = now.map(w => key(w.scheduled_at));
  ok(ks.every((k, i) => (!i || k > ks[i - 1]) && k >= key(at(0))) && now.every(w => [1, 3, 5].includes(new Date(w.scheduled_at).getDay())), "même ordre, jours habituels, à partir d'aujourd'hui", ks);
  ok(!ks.includes(key(other.scheduled_at)) && key(db.workouts.find(w => w.id === other.id).scheduled_at) === key(at(days.find(d => d > 0))), "autre séance prévue : intacte, jamais le même jour");
  ok(db.workouts.length === ws.length + 2 && now.some(w => w.is_deload) && !now[now.length - 1].is_deload, "10 jours d'arrêt : reprise allégée, rien supprimé", now.map(w => w.is_deload));
  await page.click("#adapt-card button"); await page.waitForTimeout(1500);
  ok(JSON.stringify(ws.map(w => [w.id, new Date(db.workouts.find(x => x.id === w.id).scheduled_at).toISOString()])) === before && db.workouts.every(w => !w.is_deload), "retour en arrière complet"); await ctx.close();
  // à jour, puis fatigue
  reset(); [2, 4, 6, 9].forEach((d, i) => workout("Prog. Muscle — S" + i, d, [["Squat", 3, 8, 80]], { completed: false }));
  ({ ctx, page } = await open("sport.html")); ok(!(await page.locator("#adapt-card").innerText()), "à jour : aucune carte"); await page.evaluate(() => paOpen()); await page.waitForTimeout(500); ok(/à jour/.test(await dlg(page).innerText()), "« rien à recalculer »"); await ctx.close();
  db.readiness_logs = [-1, -3].map(d => ({ id: id(), user_id: UID, sleep: 1, energy: 1, soreness: 5, logged_at: at(d) }));
  ({ ctx, page } = await open("sport.html")); await page.waitForTimeout(500); ok(/forme est basse/.test(await page.locator("#adapt-card").innerText()), "forme basse deux fois : semaine allégée proposée");
  await page.evaluate(() => paOpen()); await dlg(page).locator("[data-ok]").click(); await page.waitForTimeout(900); ok(db.workouts.filter(w => w.is_deload).length === 3, "7 jours allégés, dates inchangées", db.workouts.map(w => w.is_deload)); await ctx.close();
  db.profiles[0].pause_periods = [{ start: key(at(-1)), end: key(at(3)) }]; db.workouts.forEach(w => { w.is_deload = false; });
  ({ ctx, page } = await open("sport.html")); await page.waitForTimeout(500); ok(!(await page.locator("#adapt-card").innerText()), "rien pendant une pause"); await ctx.close();
};

// ---------- programme de course ----------
parts.course = async () => {
  reset(); const { ctx, page } = await open("sport.html?tab=programmes");
  const c = await page.evaluate(() => [5, 10].map(g => Array.from({ length: 24 }, (_, i) => { const s = rpgSteps(g, Math.floor(i / 3) + 1, i % 3 + 1); return { min: rpgSec(s) / 60, run: s.filter(x => x.k !== "warm" && x.k !== "cool" && x.k !== "w").reduce((n, x) => n + x.sec, 0) / 60, last: s[s.length - 2].k }; })));
  ok(c[0].every((x, i) => i < 3 || x.run <= c[0][i - 3].run * 1.75) && c[0][0].run === 8 && c[0][23].run === 35 && c.flat().every(x => x.min >= 25 && x.min <= 85 && x.last !== "w"), "progression douce sur 8 semaines", c.map(l => l.map(x => x.run + "/" + x.min + x.last).join()));
  await page.click("#rpg-btn"); await dlg(page).waitFor(); await shot(page, "course");
  await dlg(page).locator("[data-day='0']").click(); ok(await dlg(page).locator("[data-ok]").isDisabled(), "3 jours obligatoires"); await dlg(page).locator("[data-day='0']").click();
  await dlg(page).locator("summary").click(); ok(await dlg(page).locator("li").count() === 24, "24 séances visibles");
  await dlg(page).locator("[data-ok]").click(); await page.waitForTimeout(1200);
  ok(db.workouts.length === 24 && db.exercises.length === 24 && db.workout_sets.length === 24 && db.workouts.every(w => [1, 3, 5].includes(new Date(w.scheduled_at).getDay()) && w.notes) && db.workout_sets[0].duration_sec === 1920 + 0 * 1, "24 séances placées dans le calendrier", [db.workouts.length, db.workouts[0], db.workout_sets[0]]);
  await page.locator(".undo-btn").click(); await page.waitForTimeout(600); ok(!db.workouts.length, "« Annuler » retire tout"); await ctx.close();
  // séance guidée
  reset(); const w = workout("Course 5 km — S1 · séance 1", 0, [["Tapis de course", 1, null, null]], { completed: false }); db.workout_sets[0].duration_sec = 1920;
  const o = await open("sport.html"), p = o.page; await p.evaluate(() => { launchLiveSession(); }); await p.waitForTimeout(700); if (await p.locator("dialog[open] button", { hasText: "Passer" }).count()) await p.locator("dialog[open] button", { hasText: "Passer" }).first().click();
  await p.waitForTimeout(400); await shot(p, "course-seance"); await p.click(".rpg-live button"); await shot(p, "course-chrono"); await p.click(".it-start"); await p.click(".it-actions button:last-child"); await p.waitForTimeout(300);
  ok(/Échauffement/.test(await p.locator("#it-phase").innerText()), "commence par l'échauffement"); await p.click(".it-actions button:last-child"); await p.waitForTimeout(200); ok(await p.locator("#it-phase").innerText() === "Course" && /Tour 1\/8/.test(await p.locator("#it-round").innerText()), "puis course, 1 sur 8", await p.locator("#it-round").innerText()); await shot(p, "course-tour");
  await p.evaluate(() => { it.idx = it.segs.length - 1; it.workDone = 1900; it.segEndAt = Date.now(); itTick(); }); ok(/Noter/.test(await p.locator(".it-start").innerText()), "durée à noter dans la séance"); await o.ctx.close();
};

// ---------- comparer ----------
parts.comparer = async () => {
  reset(); workout("Push", -9, [["Développé couché", 3, 8, 60], ["Dips", 3, 10, null]]); workout("Jambes", -5, [["Squat", 3, 8, 80]]); workout("Push", -2, [["Développé couché", 4, 8, 65], ["Crunch", 3, 20, null]], { w: { name: "Push" } });
  const now = new Date(), m = n => { const d = new Date(now.getFullYear(), now.getMonth() - n, 10, 12); return Math.round((d - now) / 864e5); };
  meal(m(1), "dejeuner", 2000); meal(m(1) + 1, "dejeuner", 1000); meal(m(2), "dejeuner", 2200); workout("A", m(2), [["Squat", 2, 8, 70]]); db.weight_logs = [{ id: id(), user_id: UID, weight_kg: 76, logged_at: at(m(2)) }, { id: id(), user_id: UID, weight_kg: 75, logged_at: at(m(1)) }];
  const { ctx, page } = await open("progress.html?tab=sport"); await page.click("#cmp-btn"); await dlg(page).locator("table").first().waitFor(); await shot(page, "comparer-seances");
  const x = await txt(dlg(page)); ok(/Développé couché/.test(x) && /\+ 5 kg/.test(x) && !/Squat/.test(x), "dernière séance comparée à la précédente du même nom", x);
  await dlg(page).locator("[data-mode=m]").click(); await page.waitForTimeout(700); const a = new Date(now.getFullYear(), now.getMonth() - 2, 15), k = d => d.toLocaleDateString("sv").slice(0, 7);
  await dlg(page).locator("[data-k=ma]").selectOption(k(a)); await page.waitForTimeout(400); await dlg(page).locator("[data-k=mb]").selectOption(k(new Date(now.getFullYear(), now.getMonth() - 1, 15))); await page.waitForTimeout(700); await shot(page, "comparer-mois");
  const y = await txt(dlg(page)); ok(/1\s?500 kcal/.test(y) && /− 1 kg/.test(y) && /Jours avec repas notés 1 2/.test(y), "deux mois : moyennes et écarts justes", y);
  ok(!writes.some(w => !["profiles", "award_xp"].includes(w.table)), "lecture seule", writes); await ctx.close();
};

// ---------- gratuit : verrous ----------
parts.verrous = async () => {
  reset(); workout("Full", 0, DAY, { completed: false }); for (let i = 1; i <= 7; i++) workout("Full", -i * 2, SPLIT);
  const asked = async (url, fns) => { const { ctx, page } = await open(url, { st: FREE });
    for (const f of fns){ await page.evaluate(f => { window._a = null; window._l = plusLocked; eval(f); }, f).catch(e => console.log("INFO ", f, e.message)); await page.waitForTimeout(250);
      const own = await dlg(page).count(), any = await page.locator("dialog[open], .plus-ask, [role=dialog]:visible").count(); ok(!own && any > 0, "gratuit, " + f + " : présentation de Calosport+", [own, any]); await page.keyboard.press("Escape"); await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach(d => d.close())); }
    return { ctx, page }; };
  let o = await asked("sport.html", ["ssOpen()", "paOpen()", "rpgOpen()", "mbOpen()"]); await tab(o.page, "resultats"); ok(/Aucun muscle oublié/.test(await o.page.locator("#balance-card").innerText()), "carte fermée expliquée"); await o.ctx.close();
  o = await asked("calories.html", ["rsOpenResto()"]); await o.ctx.close(); o = await asked("progress.html", ["cmpOpen()"]); await o.ctx.close();
  o = await asked("recettes.html", ["bcOpen()"]); await o.page.evaluate(() => openRecipe("poulet-curry")); await o.page.evaluate(() => { swapOpen(0); }); await o.page.waitForTimeout(250); ok(!await dlg(o.page).count(), "gratuit : remplacement fermé"); await o.ctx.close();
  const p = await open("sport.html", { st: { launched: false, active: false } }); await p.page.evaluate(() => { rpgOpen(); }); ok(await dlg(p.page).count() === 1 && !await p.page.locator(".plus-tag:visible").count(), "pas lancé : tout ouvert, aucun signe"); await p.ctx.close();
};

// ---------- écrans et langue ----------
const VIEWS = { "sport.html": ["ssOpen()", "rpgOpen()", "mbOpen()", "mbOpen('add')", "paOpen()"], "calories.html": ["rsOpenResto()"], "progress.html": ["cmpOpen()", "cmpOpen('m')"], "recettes.html": ["bcOpen()", "openRecipe('poulet-curry');swapOpen(0)"] };
async function screens(w, h, o = {}){
  reset(); workout("Full", 0, DAY, { completed: false }); workout("Full", 2, DAY, { completed: false }); for (let i = 1; i <= 7; i++) workout("Full", -i * 2, SPLIT);
  for (const [url, fns] of Object.entries(VIEWS)){
    const { ctx, page } = await open(url, { w, h, ...o }); if (url === "sport.html") await tab(page, "resultats");
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(wide <= 1, `${w} px, ${url} : rien ne dépasse`, wide);
    for (const f of fns){
      await page.evaluate(f => { const d = document.querySelector("dialog.pd"); if (d) d.close(); eval(f); }, f); await page.waitForTimeout(500); if (!await dlg(page).count()){ ok(false, f + " ne s'ouvre pas"); continue; }
      const r = await page.evaluate(() => { const d = document.querySelector("dialog.pd"), b = d.getBoundingClientRect(); return { over: d.scrollWidth - d.clientWidth, out: b.right > innerWidth + 1 || b.left < -1 || b.bottom > innerHeight + 1, small: [...d.querySelectorAll("button, select, input:not([type=checkbox])")].filter(e => e.offsetParent && e.getBoundingClientRect().height < 35).map(e => e.outerHTML.slice(0, 80)),
        noname: [...d.querySelectorAll("button, select, input")].filter(e => !(e.textContent.trim() || e.getAttribute("aria-label") || (e.labels && e.labels.length))).length,
        fr: [...new Set([...d.querySelectorAll("*:not(option):not(script):not(style)")].flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue.trim())))].filter(x => /[éèàçêù]|\b(le|la|les|des|une|ton|ta|tes|pour|dans|séance|avec|jours?)\b/i.test(x)) }; });
      ok(r.over <= 1 && !r.out && !r.small.length && !r.noname, `${w} px, ${f} : tient dans l'écran, boutons assez grands`, r); if (o.lang) ok(!r.fr.length, "anglais, " + f + " : aucun texte français", r.fr); await shot(page, `e${w}${o.lang || ""}${o.theme || ""}-${f.replace(/\W/g, "")}`);
    }
    await ctx.close();
  }
}
parts.ecrans = async () => { await screens(320, 640); await screens(1280, 800, { theme: "dark" }); };
parts.anglais = async () => { await screens(390, 844, { lang: "en" }); };

// ---------- lancement ----------
(async () => {
  const names = Object.keys(parts);
  if (!PART){
    let bad = 0; const list = names.slice();
    const one = () => new Promise(res => { const n = list.shift(); if (!n) return res(); let out = "";
      const p = spawn(process.execPath, [__filename], { env: { ...process.env, PART: n } }); p.stdout.on("data", d => out += d); p.stderr.on("data", d => out += d);
      p.on("close", c => { console.log("== " + n + "\n" + out.trim()); if (c) bad++; res(one()); }); });
    await Promise.all([one(), one(), one(), one()]);
    console.log(bad ? `\n${bad} partie(s) en échec` : "\nTout est bon"); process.exit(bad ? 1 : 0);
  }
  browser = await chromium.launch();
  try { await parts[PART](); } catch (e){ ok(false, "arrêt : " + e.message.slice(0, 600)); }
  ok(!errors.length, "aucune erreur dans la page", errors);
  await browser.close(); process.exit(fails ? 1 : 0);
})();
