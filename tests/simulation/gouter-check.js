// Test de la section Goûter (chantier 84) : vraies pages Nutrition, Recettes, accueil et Réglages, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/gouter-check.js
// SHOT_DIR=dossier : enregistre aussi des captures d'écran.
const { chromium } = require("playwright");
const { BASE, SB, UID, db, RPC, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const RICE = db.food_library[0].id, DAY = "2026-12-16", at = (d, h) => new Date(`${d}T${h}:00+01:00`).toISOString();
const EGG = "44444444-4444-4444-8444-444444444445";
db.food_library.push({ id: EGG, user_id: null, name: "Fromage blanc", calories_per_100g: 75, protein_per_100g: 8, carbs_per_100g: 4, fat_per_100g: 3 });
const profile0 = { ...db.profiles[0], calorie_goal: 2200, water_goal_ml: 2000, age: 31, weight_kg: 75, sex: "homme" };
const OLD = { id: "66666666-0000-4000-8000-000000000001", user_id: UID, name: "Pomme ancienne", meal_type: "collation", calories: 52, protein_g: 0, carbs_g: 12, fat_g: 0, weight_g: 100, food_library_id: RICE, logged_at: at(DAY, "10:30") };
let refuse = false;   // true : base d'avant la migration, 'gouter' refusé par la règle
function reset(){
  refuse = false;
  db.profiles = [{ ...profile0 }];
  db.meals = [{ ...OLD }, { ...OLD, id: OLD.id.slice(0, -1) + "2", name: "Fromage blanc", food_library_id: EGG, logged_at: at("2026-12-15", "16:00") }];
  db.recurring_meals = []; db.favorite_meals = []; db.water_logs = []; db.recipe_items = []; db.weight_logs = [];
  db.recipes = [{ id: "88888888-8888-4888-8888-888888888888", user_id: UID, name: "Bol", kind: "repas", created_at: "2026-12-01T00:00:00Z" }];
  db.recipe_items = [{ id: "bbbbbbbb-0000-4000-8000-000000000001", recipe_id: db.recipes[0].id, food_library_id: RICE, name: "Riz blanc cuit", weight_g: 100, calories: 130, protein_g: 3, carbs_g: 28, fat_g: 0 }];
  db.prepared_meals = [{ id: "99999999-9999-4999-8999-999999999999", user_id: UID, name: "Chili", source: "aliments", portions_total: 4, portions_left: 3, calories: 500, protein_g: 30, carbs_g: 50, fat_g: 10, weight_g: 400, prepared_on: DAY }];
}
const last = name => db.meals.filter(m => m.name.startsWith(name)).pop();
const oldIntact = () => { const m = db.meals.find(x => x.id === OLD.id); return JSON.stringify(m) === JSON.stringify(OLD); };

(async () => {
  const browser = await chromium.launch(); const errors = [];
  const open = async (path, o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: o.width || 390, height: 844 }, locale: "fr-FR", timezoneId: "Europe/Paris", colorScheme: o.dark ? "dark" : "light", serviceWorkers: "block" });
    await ctx.route(SB + "/**", route => {
      const req = route.request();
      if (refuse && ["POST", "PATCH"].includes(req.method()) && /\/(meals|recurring_meals|favorite_meals)(\?|$)/.test(req.url()) && (req.postData() || "").includes('"meal_type":"gouter"'))
        return route.fulfill({ status: 400, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ code: "23514", message: "violates check constraint" }) });
      return api(route);
    });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l, dark]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); if (dark) localStorage.setItem("calosport-theme-resolved", "dark"); },
      ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify({ ...session(360000), expires_at: 1900000000 }), o.lang || "fr", !!o.dark]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(path + " " + e.message));
    page.on("dialog", d => d.accept());
    await page.clock.install({ time: at(DAY, o.at || "16:20") });
    await page.goto(BASE + path); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })).catch(() => {}); await page.waitForTimeout(2200);
    return { ctx, page };
  };
  const shot = async (page, name, sel) => { if (process.env.SHOT_DIR){ if (sel) await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOT_DIR}/gouter-${name}.png` }); } };
  const wait = (page, ms = 800) => page.waitForTimeout(ms);
  const drink = async page => { await page.evaluate(() => { pageTabShow("raccourcis"); drinksShowAll(); }); await page.locator('.drink-chip[data-drink="soda"]').click(); await page.locator('.drink-size[data-size="canette"]').click(); await wait(page); await page.evaluate(() => pageTabShow("jour")); };
  let ctx, page;

  // ---- sections et listes ----
  reset(); ({ ctx, page } = await open("calories.html"));
  const titles = await page.locator(".meal-group-title").allInnerTexts();
  ok(titles.join("|") === "🌅 Petit-déjeuner|☀️ Déjeuner|🍪 Goûter|🌙 Dîner|🍎 Collation", "cinq sections : " + titles.join(" "));
  const want = "petit-dejeuner,dejeuner,gouter,diner,collation";
  for (const id of ["m-type", "q-type", "rec-type", "me-type"])
    ok(await page.evaluate(i => [...document.getElementById(i).options].map(o => o.value).join(), id) === want, "liste " + id);
  ok(await page.locator(".meal-group").nth(4).innerText().then(x => x.includes("Pomme ancienne")) && !(await page.locator(".meal-group").nth(2).innerText()).includes("Pomme"), "ancien aliment toujours en Collation");
  await shot(page, "sections", ".meal-group:nth-child(2)");
  const hours = await page.evaluate(() => { const R = Date.prototype.getHours, out = []; for (const h of [10, 11, 14, 15, 17, 18, 23]){ Date.prototype.getHours = () => h; out.push(mealTypeNow()); } Date.prototype.getHours = R; return out.join(); });
  ok(hours === "petit-dejeuner,dejeuner,dejeuner,gouter,gouter,diner,diner", "repas de l'heure : " + hours);
  // Bouton du haut, raccourci de l'icône et favoris : le repas de l'heure, jamais le premier de la liste ni celui du favori
  const picked = await page.evaluate(() => { const R = Date.prototype.getHours, v = () => document.getElementById("m-type").value, out = [], fav = { food_library_id: FOOD_LIBRARY[0].id, name: "x", weight_g: 100, calories: 100, protein_g: 1, carbs_g: 1, fat_g: 1, meal_type: "petit-dejeuner" };
    for (const h of [8, 12, 16, 21]){ Date.prototype.getHours = () => h; document.getElementById("add-meal-header-btn").click(); selectFavorite(fav); out.push(v()); closeModal(); }
    openModal("collation"); selectFavorite(fav); out.push(v()); closeModal(); openModal(); openQuickAdd(); out.push(document.getElementById("q-type").value); closeModal(); Date.prototype.getHours = R; return out.join(); });
  ok(picked === "petit-dejeuner,dejeuner,gouter,diner,collation,diner", "« Ajouter un aliment » et favoris : repas de l'heure ou repas touché : " + picked);
  ok(await page.evaluate(() => SUGGEST_SLOTS.reduce((s, x) => s + x.share, 0)) === 100, "parts conseillées : total 100 %");

  // ---- ajouts en un appui à 16 h 20 ----
  await drink(page); ok(last("Soda").meal_type === "gouter", "boisson → goûter");
  await page.evaluate(() => logRecipe("88888888-8888-4888-8888-888888888888")); await wait(page); ok(last("Riz").meal_type === "gouter", "repas enregistré → goûter");
  await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(x => /Manger une portion/.test(x.textContent)); b.click(); }); await wait(page);
  ok(last("Chili") && last("Chili").meal_type === "gouter", "plat préparé → goûter");
  await page.evaluate(() => openSuggestions()); await wait(page);
  const sug = await page.locator("#suggest-results").innerText(); ok(/Pour ton goûter/.test(sug), "suggestions : " + sug.split("\n")[0]);
  ok(await page.evaluate(() => { const r = mealTarget({ cal: 1000, protein: 80, carbs: 100, fat: 30, goal: 2200 }); return Math.round(r.cal); }) === 250, "goûter : même part qu'avant (10 sur les 40 restants)");
  if (await page.locator(".suggest-add-btn").count()){ const n = db.meals.length; await page.locator(".suggest-add-btn").first().click(); await wait(page); ok(db.meals.length > n && db.meals.slice(n).every(m => m.meal_type === "gouter"), "suggestion ajoutée → goûter"); }
  else ok(false, "aucune suggestion proposée");
  // Collation choisie à la main
  await page.evaluate(() => { openModal("collation"); openQuickAdd(); document.getElementById("q-cal").value = 111; updateQuickBtn(); });
  await page.evaluate(() => submitQuickAdd(new Event("submit"))); await wait(page);
  ok(db.meals.some(m => m.calories === 111 && m.meal_type === "collation"), "collation choisie à la main : gardée");
  // Repas habituel au goûter
  await page.evaluate(() => openRecurringModal()); await wait(page, 300); await page.locator("#rec-results button").first().click(); await page.locator("#rec-type").selectOption("gouter"); await page.evaluate(() => saveRecurring()); await wait(page);
  ok(db.recurring_meals.length === 1 && db.recurring_meals[0].meal_type === "gouter", "repas habituel au goûter");
  ok(oldIntact(), "ancien aliment inchangé");
  // Jour passé
  await page.evaluate(() => dayGo("2026-12-14")); await wait(page); await page.locator("#day-meal").selectOption("gouter"); await drink(page);
  ok(last("Soda").meal_type === "gouter" && last("Soda").logged_at === at("2026-12-14", "16:30"), "jour passé : goûter à 16 h 30");
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "pas de débordement à 390 px");
  await ctx.close();

  // ---- autres heures ----
  reset(); ({ ctx, page } = await open("calories.html", { at: "18:05" })); await drink(page); ok(last("Soda").meal_type === "diner", "18 h 05 → dîner"); await ctx.close();

  // ---- base pas encore migrée ----
  reset(); refuse = true; ({ ctx, page } = await open("calories.html"));
  await drink(page); ok(last("Soda") && last("Soda").meal_type === "collation", "avant migration : boisson gardée, en collation");
  await page.evaluate(() => openRecurringModal()); await wait(page, 300); await page.locator("#rec-results button").first().click(); await page.locator("#rec-type").selectOption("gouter"); await page.evaluate(() => saveRecurring()); await wait(page);
  ok(db.recurring_meals.length === 1 && db.recurring_meals[0].meal_type === "collation", "avant migration : repas habituel gardé, en collation");
  db.meals = db.meals.filter(m => !m.name.startsWith("Soda")); await ctx.setOffline(true); await drink(page);
  ok(!last("Soda"), "hors ligne : en attente"); await ctx.setOffline(false); await page.evaluate(() => offlineFlush()); await wait(page, 1500);
  ok(db.meals.filter(m => m.name.startsWith("Soda")).length === 1 && last("Soda").meal_type === "collation", "hors ligne puis avant migration : envoyé une fois, en collation");
  await ctx.close();

  // ---- recettes ----
  reset(); ({ ctx, page } = await open("recettes.html"));
  await page.evaluate(() => { openRecipe(RECIPES[0].id); }); await wait(page, 300); await page.evaluate(() => logRecipeMeal()); await wait(page);
  ok(db.meals.length === 3 && db.meals[2].meal_type === "gouter", "recette → goûter"); ok(/goûter/.test(await page.locator("#rec-msg").innerText()), "recette : message « " + await page.locator("#rec-msg").innerText() + " »");
  await ctx.close();

  // recette ouverte pour un jour passé (recipe-portions.js)
  reset(); ({ ctx, page } = await open("recettes.html?jour=2026-12-14"));
  await page.evaluate(() => { openRecipe(RECIPES[0].id); }); await wait(page, 300); await page.locator("#rp-meal").selectOption("gouter"); await page.evaluate(() => logRecipeMeal()); await wait(page);
  ok(db.meals.length === 3 && db.meals[2].meal_type === "gouter" && db.meals[2].logged_at.startsWith("2026-12-14T15:31"), "recette, jour passé → goûter : " + (db.meals[2] || {}).logged_at);
  await ctx.close();

  // ---- accueil : carte protéines ----
  reset(); ({ ctx, page } = await open("index.html")); ok(await page.evaluate(() => mealTypeNow()) === "gouter", "accueil : repas de l'heure disponible"); await ctx.close();

  // ---- import ----
  reset(); ({ ctx, page } = await open("settings.html"));
  const types = await page.evaluate(() => ["Goûter", "gouter", "Afternoon snack", "Collation après-midi", "Collation", "Snack", "Petit-déjeuner", "Déjeuner", "Dîner", "Lunch"].map(CalosportImport.mealType).join());
  ok(types === "gouter,gouter,gouter,gouter,collation,collation,petit-dejeuner,dejeuner,diner,dejeuner", "import : " + types);
  const imp = async csv => { await page.evaluate(() => openImportModal()); await page.locator("#import-overlay input[type=file]").setInputFiles({ name: "r.csv", mimeType: "text/csv", buffer: Buffer.from(csv) }); await page.evaluate(() => { const b = [...document.querySelectorAll("#import-step-pick button")].find(x => /Continuer|Analyser|Lire|Aperçu/i.test(x.textContent)); if (b) b.click(); }); await wait(page, 1200);
    if (await page.locator("#import-go").count() && await page.locator("#import-go").isEnabled()){ await page.locator("#import-go").click(); await wait(page, 1200); } };
  db.meals.push({ ...OLD, id: OLD.id.slice(0, -1) + "3", name: "Banane", calories: 90, logged_at: at("2026-12-01", "16:00") });
  const n0 = db.meals.length;
  await imp("Date,Repas,Aliment,Calories\n2026-12-01,Goûter,Banane,90\n2026-12-01,Goûter,Biscuit,120\n");
  ok(db.meals.length === n0 + 1 && last("Biscuit") && last("Biscuit").meal_type === "gouter", "import : goûter ajouté, celui déjà importé en collation n'est pas doublé (+" + (db.meals.length - n0) + ")");
  await ctx.close();

  // ---- anglais, sombre, ordinateur ----
  reset(); db.profiles[0].theme_preference = "dark"; ({ ctx, page } = await open("calories.html", { lang: "en", dark: true }));
  const en = await page.locator(".meal-group-title").allInnerTexts(); ok(en[2] === "🍪 Afternoon snack" && en[4] === "🍎 Snack", "anglais : " + en.join(" "));
  await drink(page); ok((await page.locator("#drinks-msg").textContent()).includes("(afternoon snack)"), "anglais : message de la boisson");
  await page.evaluate(() => openSuggestions()); await wait(page); console.log("     " + (await page.locator("#suggest-results").innerText()).split("\n")[0]);
  await shot(page, "en-sombre", ".meal-group:nth-child(3)"); await ctx.close();
  reset(); ({ ctx, page } = await open("calories.html", { width: 1280 })); await shot(page, "ordi", ".meal-group:nth-child(3)"); await ctx.close();

  ok(!errors.length, "aucune erreur JavaScript " + errors.join(" | "));
  await browser.close(); console.log(fails ? `${fails} échec(s)` : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
