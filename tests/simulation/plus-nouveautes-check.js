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
