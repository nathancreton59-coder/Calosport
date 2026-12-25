// Test des jours passés (chantier 57) : vrai code des pages Nutrition, Calendrier, Sport, Progression et accueil, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/jours-passes-check.js
// Quatre parties indépendantes lancées en même temps (chacune sa fausse base) ; une seule : PART=nutrition|liens|horsligne|autres
// SHOT_DIR=dossier : enregistre aussi des captures d'écran.
const PARTS = ["nutrition", "liens", "horsligne", "autres"], PART = process.env.PART;
if (!PART){
  const { spawn } = require("child_process");
  Promise.all(PARTS.map(p => new Promise(done => {
    let out = ""; const c = spawn(process.execPath, [__filename], { env: { ...process.env, PART: p } });
    c.stdout.on("data", d => { out += d; }); c.stderr.on("data", d => { out += d; });
    c.on("close", code => { console.log(`--- ${p}\n${out.trim()}`); done(code); });
  }))).then(codes => { const bad = codes.filter(Boolean).length; console.log(bad ? `${bad} partie(s) en échec` : "Tout est bon"); process.exit(bad ? 1 : 0); });
  return;
}
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, RPC, api, session } = require("./fake-api.js");
const TZ = "Europe/Paris";
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const local = iso => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, dateStyle: "short", timeStyle: "medium" }).format(new Date(iso));
const keyOf = d => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, dateStyle: "short" }).format(d);
const shift = (key, n) => { const d = new Date(key + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TODAY = keyOf(new Date()), YEST = shift(TODAY, -1), BEFORE = shift(TODAY, -2), OLD = shift(TODAY, -40);
const RICE = db.food_library[0].id, SUPP = "77777777-7777-4777-8777-777777777777", REC = "88888888-8888-4888-8888-888888888888", PREP = "99999999-9999-4999-8999-999999999999", HAB = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const meal = (id, name, type, kcal, at) => ({ id, user_id: UID, name, meal_type: type, calories: kcal, protein_g: 10, carbs_g: 20, fat_g: 5, weight_g: 100, food_library_id: RICE, logged_at: at });
const profile0 = { ...db.profiles[0], calorie_goal: 2200, water_goal_ml: 2000, height_cm: 178, age: 31, weight_kg: 75, sex: "homme", activity_level: "moderate" };
function reset(){
  db.profiles = [{ ...profile0 }];
  db.meals = [
    meal("66666666-0000-4000-8000-000000000001", "Riz blanc cuit", "dejeuner", 130, new Date(YEST + "T11:30:00Z").toISOString()),
    meal("66666666-0000-4000-8000-000000000002", "Riz blanc cuit", "diner", 260, new Date(BEFORE + "T19:00:00Z").toISOString()),
  ];
  db.water_logs = [{ id: "66666666-0000-4000-8000-00000000000a", user_id: UID, amount_ml: 500, logged_at: new Date(YEST + "T17:00:00Z").toISOString() }];
  db.user_supplements = [{ id: SUPP, user_id: UID, name: "Créatine", dosage: "5 g", times: ["08:00"], active: true, stock_pot: 300, stock_qty: 100, stock_dose: 5, stock_unit: "g", stock_since: new Date(YEST + "T00:00:00Z").toISOString() }];
  db.supplement_logs = []; db.xp_events = []; db.sleep_logs = []; db.weight_logs = []; db.body_measurements = [];
  db.recipes = [{ id: REC, user_id: UID, name: "Bol du soir", kind: "repas", created_at: "2026-12-01T00:00:00Z" }];
  db.recipe_items = [1, 2].map(i => ({ id: `bbbbbbbb-0000-4000-8000-00000000000${i}`, recipe_id: REC, food_library_id: RICE, name: "Riz blanc cuit", weight_g: 100 * i, calories: 130 * i, protein_g: 3, carbs_g: 28, fat_g: 0 }));
  db.prepared_meals = [{ id: PREP, user_id: UID, name: "Chili", source: "aliments", portions_total: 4, portions_left: 3, calories: 500, protein_g: 30, carbs_g: 50, fat_g: 10, weight_g: 400, prepared_on: BEFORE }];
  db.recurring_meals = [{ id: HAB, user_id: UID, recipe_id: null, food_library_id: null, name: "Skyr", weight_g: 150, calories: 90, protein_g: 15, carbs_g: 6, fat_g: 0, meal_type: "petit-dejeuner", days: [0, 1, 2, 3, 4, 5, 6], done_on: null, skipped_on: null, created_at: "2026-12-01T00:00:00Z" }];
  writes.length = 0;
}
const added = name => db.meals.filter(m => m.name === name && !m.id.startsWith("66666666"));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (path, o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: o.width || 390, height: 844 }, locale: "fr-FR", timezoneId: TZ, colorScheme: o.dark ? "dark" : "light", serviceWorkers: "block" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l, dark]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); if (dark) localStorage.setItem("calosport-theme-resolved", "dark"); },
      ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(360000)), o.lang || "fr", !!o.dark]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(path + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::|Failed to fetch/.test(m.text())) errors.push(path + " " + m.text()); });
    if (o.clock) await page.clock.install({ time: o.clock });
    await page.goto(BASE + path); await page.waitForTimeout(2200);
    return { ctx, page };
  };
  const shot = async (page, name) => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/jours-${name}.png` }); };
  const wait = (page, ms = 900) => page.waitForTimeout(ms);
  const num = async (page, id) => (await page.locator(id).innerText()).replace(/\s/g, "");

  let ctx, page, r, l;
  if (PART === "nutrition"){
  // ---- Nutrition : aujourd'hui, puis hier ----
  reset();
  ({ ctx, page } = await open("calories.html"));
  ok(await page.locator("#day-label").innerText() === "Aujourd'hui" && await page.locator("#day-next").isDisabled(), "aujourd'hui : libellé, pas de jour suivant");
  ok(!(await page.locator("#day-banner").isVisible()) && await page.locator(".suggest-card").isVisible() && !(await page.locator("#day-water").isVisible()), "aujourd'hui : pas de bandeau, suggestions visibles");
  await page.evaluate(() => { pageTabShow("raccourcis"); drinksShowAll(); }); await page.locator('.drink-chip[data-drink="soda"]').click(); await page.locator('.drink-size[data-size="canette"]').click(); await wait(page); await page.evaluate(() => pageTabShow("jour"));
  ok(added("Soda (canette 33 cl)").length === 1 && Math.abs(new Date(added("Soda (canette 33 cl)")[0].logged_at) - Date.now()) < 60000, "aujourd'hui : ajout à l'heure actuelle");
  await page.locator("#day-prev").click(); await wait(page);
  ok(await page.locator("#day-label").innerText() === "Hier" && await page.locator("#day-banner").isVisible(), "hier : bandeau visible");
  ok(await num(page, "#consumed-v") === "130kcal", "hier : total " + await num(page, "#consumed-v"));
  ok(!(await page.locator(".suggest-card").isVisible()) && !(await page.locator("#protein-gap").isVisible()), "hier : suggestions et protéines du soir masquées");
  ok((await page.locator("#meals-container").innerText()).includes("Comme la veille"), "hier : « Comme la veille »");
  ok((await page.locator("#day-water-total").innerText()).startsWith("0.50 L"), "hier : eau lue");
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "hier : pas de débordement à 390 px");
  await shot(page, "hier-390");
  // Recherche
  await page.evaluate(() => { openModal("petit-dejeuner"); selectFood(FOOD_LIBRARY[0]); document.getElementById("m-weight").value = 200; updateComputedPreview(); });
  await page.locator("#submit-meal-btn").click(); await wait(page);
  r = added("Riz blanc cuit")[0];
  ok(r && local(r.logged_at) === YEST + " 08:00:00", "recherche : " + (r && local(r.logged_at)));
  // Ajout rapide
  await page.evaluate(() => { openModal("diner"); openQuickAdd(); document.getElementById("q-cal").value = 400; updateQuickBtn(); });
  await page.locator("#submit-meal-btn").click(); await wait(page);
  r = added("Ajout rapide")[0]; ok(r && local(r.logged_at) === YEST + " 20:00:00", "ajout rapide : " + (r && local(r.logged_at)));
  // Boisson (repas choisi dans le bandeau)
  await page.locator("#day-meal").selectOption("collation");
  await page.evaluate(() => { pageTabShow("raccourcis"); drinksShowAll(); }); await page.locator('.drink-chip[data-drink="biere"]').click(); await page.locator('.drink-size[data-size="pinte"]').click(); await wait(page); await page.evaluate(() => pageTabShow("jour"));
  r = added("Bière (pinte 50 cl)")[0]; ok(r && r.meal_type === "collation" && local(r.logged_at) === YEST + " 16:00:00", "boisson : " + (r && r.meal_type + " " + local(r.logged_at)));
  // Mes repas, plat préparé, repas habituel, comme la veille
  await page.evaluate(id => logRecipe(id), REC); await wait(page);
  const bowl = db.meals.filter(m => m.calories === 260 && m.meal_type === "collation");
  ok(bowl.length === 1 && local(bowl[0].logged_at).startsWith(YEST + " 16:00"), "repas enregistré sur hier");
  await page.evaluate(() => pageTabShow("raccourcis")); await page.locator(".prep-eat-btn").click(); await page.evaluate(() => pageTabShow("jour")); await wait(page);
  r = db.meals.find(m => m.name.startsWith("Chili")); ok(r && local(r.logged_at).startsWith(YEST + " 16:00") && db.prepared_meals[0].portions_left === 2, "plat préparé sur hier, stock 3 → 2");
  ok(await page.locator(".rp-eat").count() === 1 && await page.locator(".rp-skip").count() === 0, "repas habituel proposé hier, sans « Pas aujourd'hui »");
  await page.locator(".rp-eat").click(); await wait(page);
  r = added("Skyr")[0]; ok(r && local(r.logged_at).startsWith(YEST + " 08:00") && db.recurring_meals[0].done_on === null, "repas habituel sur hier, celui d'aujourd'hui pas coché");
  ok(await page.locator(".rp-eat").count() === 0, "repas habituel plus proposé hier");
  // Modifier, supprimer
  await page.locator(".food-item", { hasText: "Skyr" }).locator(".food-meta").click();
  await page.locator("#me-qty").fill("300"); await page.locator("#me-type").selectOption("diner"); await shot(page, "modifier"); await page.locator("#me-save").click(); await wait(page);
  r = added("Skyr")[0]; ok(r.calories === 180 && r.weight_g === 300 && r.protein_g === 30 && r.meal_type === "diner" && local(r.logged_at).startsWith(YEST + " 20:00"), "modifier : quantité, macros et repas");
  await page.locator(".food-item", { hasText: "Skyr" }).locator(".food-delete").click(); await wait(page, 300);
  if (await page.locator("dialog[open] .ok").count()) await page.locator("dialog[open] .ok").click(); await wait(page);
  ok(!added("Skyr").length, "supprimer sur hier");
  // Eau
  await page.locator("#day-water button", { hasText: "+250 ml" }).click(); await wait(page, 500);
  await page.locator("#day-water-input").fill("330"); await page.locator("#day-water-form button, .day-water-form button[type=submit]").first().click(); await wait(page, 500);
  ok(db.water_logs.length === 3 && db.water_logs.every(w => local(w.logged_at).startsWith(YEST)), "eau : 2 ajouts sur hier");
  await page.locator("#day-water-undo").click(); await wait(page, 500);
  ok(db.water_logs.length === 2 && !db.water_logs.some(w => w.amount_ml === 330), "eau : annule le dernier ajout, pas l'eau déjà notée");
  ok(!writes.some(w => w.method === "RPC" && w.table === "award_xp"), "aucun XP demandé en remplissant hier");
  // Compléments + stock : prise d'hier après le début du pot (compte), prise d'avant-hier avant (ne compte pas)
  await page.locator("#tab-supplements-btn").click();
  ok(await page.locator("#supp-day-title").innerText().then(x => /ce jour-là/i.test(x)), "compléments : titre du jour passé");
  await page.locator(".dose-check").click(); await wait(page, 700);
  l = db.supplement_logs[0]; ok(l && l.log_date === YEST && local(l.taken_at) === YEST + " 08:00:00", "prise oubliée : " + (l && l.log_date + " / " + local(l.taken_at)));
  ok((await page.locator(".supp-stock").innerText()).includes("95"), "stock : 100 → 95 g");
  await page.locator("#day-prev").click(); await wait(page);
  ok(await page.locator(".dose-check.done").count() === 0, "avant-hier : prise pas cochée");
  await page.locator(".dose-check").click(); await wait(page, 700);
  ok(db.supplement_logs.length === 2 && (await page.locator(".supp-stock").innerText()).includes("95"), "prise d'avant le pot : stock inchangé");
  await page.locator(".dose-check").click(); await wait(page, 700);
  ok(db.supplement_logs.length === 1 && db.supplement_logs[0].log_date === YEST, "décocher avant-hier ne touche pas hier");
  await shot(page, "complements");
  await page.locator(".db-today").click(); await wait(page);
  ok(await page.locator("#day-label").innerText() === "Aujourd'hui" && !(await page.locator("#day-banner").isVisible()), "revenir à aujourd'hui");
  // Changements rapides : la dernière demande gagne
  await page.evaluate(() => { dayMove(-1); dayMove(-1); }); await wait(page, 1200);
  await page.locator("#tab-suivi-btn").click();
  ok(await num(page, "#consumed-v") === "260kcal", "deux jours d'un coup : bon total");
  // Calendrier : futur et date impossible refusés
  await page.evaluate(k => { const i = document.getElementById("day-input"); i.value = k; i.dispatchEvent(new Event("change")); }, shift(TODAY, 3)); await wait(page, 400);
  ok(await page.evaluate(() => dayViewKey()) === BEFORE, "date future refusée");
  ok((await page.evaluate(() => [dayValid("2026-02-30"), dayValid("2026-2-3"), dayValid("x"), dayValid("2026-10-25")])).join() === ",,,2026-10-25", "dates strictes");
  // Changements d'heure
  const dst = await page.evaluate(() => ["2026-10-25", "2026-03-29"].map(k => { DAY_KEY = k; TODAYS_MEALS = []; return [dayStamp("petit-dejeuner"), dayStamp("diner"), dayStart().toISOString(), dayEnd().toISOString()]; }));
  ok(dst.every((d, i) => { const k = ["2026-10-25", "2026-03-29"][i]; return d.map(local).join() === [k + " 08:00:00", k + " 20:00:00", k + " 00:00:00", k + " 23:59:59"].join(); }), "changements d'heure : heures locales justes");
  await ctx.close();

  }
  if (PART === "liens"){
  reset();
  // ---- Lien direct ----
  for (const [q, want] of [["?jour=" + BEFORE, BEFORE], ["?jour=" + shift(TODAY, 1), TODAY], ["?jour=2026-02-31", TODAY], ["?jour=%3Cimg%20src%3Dx%3E", TODAY]]){
    ({ ctx, page } = await open("calories.html" + q));
    ok(await page.evaluate(() => dayViewKey()) === want && !page.url().includes("jour"), `lien ${q} → ${want}`);
    if (want === BEFORE){ await page.reload(); await wait(page, 2000); ok(await page.evaluate(() => dayViewKey()) === TODAY, "rechargée : retour à aujourd'hui"); }
    await ctx.close();
  }

  // ---- Après minuit / retour après une longue absence ----
  ({ ctx, page } = await open("calories.html?jour=" + YEST, { clock: new Date(TODAY + "T22:58:30Z") }));
  ok(await page.evaluate(() => dayIsPast()), "23 h 58 : jour passé affiché");
  await page.evaluate(() => openModal("diner")); await page.clock.runFor(120000); await wait(page, 500);
  ok(await page.evaluate(() => dayIsPast()), "minuit avec une fenêtre ouverte : le jour ne change pas pendant la saisie");
  await page.evaluate(() => closeModal()); await page.clock.runFor(31000); await wait(page, 800);
  ok(await page.evaluate(() => !dayIsPast() && dayViewKey()) === shift(TODAY, 1), "après minuit : nouveau jour affiché");
  await ctx.close();

  }
  if (PART === "horsligne"){
  // ---- Hors ligne ----
  reset();
  ({ ctx, page } = await open("calories.html"));
  await page.locator("#day-prev").click(); await wait(page, 1200); await page.locator(".db-today").click(); await wait(page, 1200);
  await ctx.setOffline(true);
  await page.locator("#day-prev").click(); await wait(page, 1200);
  ok(await num(page, "#consumed-v") === "130kcal" && await page.locator(".db-warn").count() === 0, "hors ligne : jour déjà vu relu");
  await page.evaluate(() => { pageTabShow("raccourcis"); drinksShowAll(); }); await page.locator('.drink-chip[data-drink="spirit"]').click(); await page.locator('.drink-size[data-size="shot"]').click(); await wait(page, 1200); await page.evaluate(() => pageTabShow("jour"));
  await page.locator("#day-water button", { hasText: "+500 ml" }).click(); await wait(page, 700);
  ok((await page.locator("#meals-container").innerText()).includes("Spiritueux") && (await page.locator("#day-water-total").innerText()).startsWith("1.00 L") && !added("Spiritueux (4 cl)").length, "hors ligne : ajouts affichés, pas encore envoyés");
  await page.evaluate(k => dayGo(k), OLD); await wait(page, 1500);
  ok(await page.locator(".db-warn").count() === 1, "hors ligne : jour jamais vu signalé");
  await shot(page, "hors-ligne");
  await ctx.setOffline(false); await page.evaluate(() => dispatchEvent(new Event("online"))); await wait(page, 3000);
  r = added("Spiritueux (4 cl)"); ok(r.length === 1 && local(r[0].logged_at).startsWith(YEST + " 20:00"), `retour du réseau : boisson envoyée une fois sur hier (${r.length})`);
  ok(db.water_logs.filter(w => local(w.logged_at).startsWith(YEST)).length === 2, "retour du réseau : eau envoyée une fois");
  ok(await page.locator(".db-warn").count() === 0, "retour du réseau : avertissement retiré");
  await ctx.close();

  // ---- Anglais, sombre, petit écran ----
  db.profiles[0].theme_preference = "dark";
  ({ ctx, page } = await open("calories.html?jour=" + YEST, { lang: "en", dark: true, width: 320 }));
  const en = await page.locator("#day-banner").innerText() + await page.locator("#day-water").innerText() + await page.locator("#meals-container").innerText();
  ok(/Back to today/.test(en) && /Undo/i.test(en) && !/Revenir|Tes ajouts|Boissons|veille|Modifier/.test(en), "anglais traduit");
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "pas de débordement à 320 px");
  ok(await page.evaluate(() => document.documentElement.dataset.theme) === "dark", "thème sombre appliqué");
  await shot(page, "en-sombre-320"); await ctx.close();
  db.profiles[0].theme_preference = "light";
  ({ ctx, page } = await open("calories.html?jour=" + YEST, { width: 1280 })); await shot(page, "ordinateur"); await ctx.close();

  }
  if (PART === "autres"){
  // ---- Calendrier → nutrition et séance déjà faite ----
  reset();
  ({ ctx, page } = await open("calendar.html"));
  const dayModal = k => page.evaluate(k => { const [y, m, d] = k.split("-").map(Number); openDayModal(k, y, m - 1, d); }, k);
  await dayModal(shift(TODAY, 1));
  ok(!(await page.locator("#day-nut-link").isVisible()) && !(await page.locator("#day-done-btn").isVisible()) && await page.locator("#day-add-btn").isVisible(), "calendrier, demain : comme avant");
  await dayModal(YEST);
  ok(await page.locator("#day-nut-link").getAttribute("href") === "calories.html?jour=" + YEST && !(await page.locator("#day-add-btn").isVisible()), "calendrier, hier : lien nutrition");
  await shot(page, "calendrier");
  const saveOld = async k => { await dayModal(k); await page.locator("#day-done-btn").click(); await wait(page, 2500);
    const f = await page.evaluate(() => ["w-date", "w-time"].map(i => document.getElementById(i).value).concat(document.getElementById("w-completed").checked)); await shot(page, "seance");
    await page.evaluate(() => { document.getElementById("w-name").value = "Oubliée"; const row = document.querySelector(".exo-row"), s = row.querySelector(".exo-select"); s.value = EXERCISE_LIBRARY[0].id; s.dispatchEvent(new Event("change"));
      const p = plannedSetsByRow[row.id]; p.working.forEach(x => { x.weight = "80"; x.reps = "8"; }); });
    await page.locator("#workout-modal-submit").click(); await wait(page, 1500); return f.join(); };
  ok(await saveOld(YEST) === YEST + ",18:00,true", "formulaire de séance prérempli");
  let w = db.workouts.find(x => x.name === "Oubliée"); const ex = w && db.exercises.find(e => e.workout_id === w.id);
  ok(w && w.completed && local(w.scheduled_at) === YEST + " 18:00:00" && ex && db.workout_sets.some(s => s.exercise_id === ex.id && s.weight_kg === 80 && s.reps === 8 && s.completed), "séance passée enregistrée, terminée, avec ses séries");
  ok(writes.filter(x => x.table === "award_xp").length === 1, "séance de la veille : XP demandé une fois");
  await page.goto(BASE + "calendar.html"); await wait(page, 2000); writes.length = 0; await saveOld(OLD);
  ok(db.workouts.filter(x => x.name === "Oubliée").length === 2 && !writes.some(x => x.table === "award_xp"), "séance d'il y a 40 jours : pas d'XP");
  await ctx.close();

  // ---- Progression : pesée et mesure oubliées, calendrier de régularité ----
  reset(); db.workouts = [];
  db.weight_logs = [{ id: "66666666-0000-4000-8000-0000000000f1", user_id: UID, weight_kg: 75, logged_at: new Date(YEST + "T08:00:00Z").toISOString() }];
  ({ ctx, page } = await open("progress.html"));
  await page.locator("#weight-input").fill("77"); await page.locator("#weight-date").fill(BEFORE); await page.evaluate(() => logWeight()); await wait(page);
  ok(db.weight_logs.length === 2 && local(db.weight_logs[1].logged_at) === BEFORE + " 12:00:00" && db.profiles[0].weight_kg === 75 && db.profiles[0].calorie_goal === 2200, "pesée oubliée : poids et objectif actuels inchangés");
  await page.evaluate(() => pageReveal(document.getElementById("measure-input"))); await page.locator("#measure-input").fill("82"); await page.locator("#measure-date").fill(BEFORE); await page.evaluate(() => logMeasure()); await wait(page);
  ok(db.body_measurements.length === 1 && local(db.body_measurements[0].measured_at).startsWith(BEFORE), "mesure oubliée sur son jour");
  await page.locator("#weight-date").scrollIntoViewIfNeeded(); await shot(page, "pesee");
  await page.evaluate(k => selectRegDay(k), YEST);
  ok(await page.locator(".reg-day-link").getAttribute("href") === "calories.html?jour=" + YEST, "régularité : lien nutrition");
  // Séries : palier payé une fois, pas regagné en remplissant la veille du début ou en effaçant le premier jour
  RPC.award_xp = true;
  const steps = (cur, start) => page.evaluate(async ([c, s]) => (await awardStreakSteps({ mealCur: c, mealStart: s, weekCur: 0 })).map(x => x.n).join(), [cur, start]);
  db.xp_events = [];
  ok(await steps(7, shift(TODAY, -6)) === "3,7", "série de 7 jours : paliers 3 et 7");
  db.xp_events = [3, 7].map(n => ({ id: "e" + n, user_id: UID, source: "meal_streak_" + n, related_key: shift(TODAY, -6), created_at: new Date().toISOString() }));
  ok(await steps(8, shift(TODAY, -7)) === "" && await steps(6, shift(TODAY, -5)) === "", "série rallongée ou raccourcie : rien de regagné");
  ok(await steps(14, shift(TODAY, -13)) === "14", "palier suivant toujours gagné");
  db.xp_events.forEach(e => { e.created_at = new Date(shift(TODAY, -20) + "T10:00:00Z").toISOString(); });
  ok(await steps(3, shift(TODAY, -2)) === "3", "nouvelle série après une coupure : palier regagné comme avant");
  await ctx.close();

  // ---- Accueil : nuit oubliée ----
  reset();
  ({ ctx, page } = await open("index.html"));
  ok(await page.locator("#sleep-day").inputValue() === TODAY, "sommeil : aujourd'hui par défaut");
  await page.evaluate(k => { const i = document.getElementById("sleep-day"); i.value = k; i.dispatchEvent(new Event("change")); }, BEFORE); await wait(page, 600);
  await page.evaluate(() => logSleep()); await wait(page, 1000);
  l = db.sleep_logs[0]; ok(l && l.sleep_date === BEFORE && l.duration_min === 480 && local(l.wake_time) === BEFORE + " 07:00:00", "nuit oubliée sur son jour");
  await page.locator("#block-sleep").scrollIntoViewIfNeeded(); await shot(page, "sommeil");
  await ctx.close();
  }

  await browser.close();
  [...new Set(errors)].forEach(e => console.log("ERREUR JS " + e));
  ok(!errors.length, "aucune erreur JavaScript");
    process.exit(fails ? 1 : 0);
})();
