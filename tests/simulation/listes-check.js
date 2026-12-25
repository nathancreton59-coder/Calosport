// Test des listes de choix (picker.js) et du choix libre des aliments d'un repas habituel : vraies pages, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/listes-check.js
// SHOT_DIR=dossier : enregistre aussi des captures d'écran.
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const RICE = db.food_library[0].id, EGG = "44444444-4444-4444-8444-444444444446";
db.food_library.push({ id: EGG, user_id: null, name: "Œuf dur", calories_per_100g: 155, protein_per_100g: 13, carbs_per_100g: 1, fat_per_100g: 11, unit_label: "œuf", unit_g: 55 });
db.profiles = [{ ...db.profiles[0], calorie_goal: 2200, water_goal_ml: 2000, age: 31, weight_kg: 75, sex: "homme" }];
db.meals = []; db.favorite_meals = []; db.recurring_meals = [];
db.recipes = [{ id: "88888888-8888-4888-8888-888888888888", user_id: UID, name: "Bol", kind: "repas", created_at: "2026-12-01T00:00:00Z" }];
db.recipe_items = [{ id: "bbbbbbbb-0000-4000-8000-000000000001", recipe_id: db.recipes[0].id, food_library_id: RICE, name: "Riz blanc cuit", weight_g: 100, calories: 130, protein_g: 3, carbs_g: 28, fat_g: 0 }];

(async () => {
  const browser = await chromium.launch(); const errors = [];
  const open = async (path, o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: o.width || 390, height: 844 }, hasTouch: true, isMobile: true, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block" });
    await ctx.route(SB + "/**", r => api(r));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, o]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", o.lang || "fr"); localStorage.setItem("calosport-theme-resolved", o.dark ? "dark" : "light"); if (o.size) localStorage.setItem("calosport-text-size", o.size); },
      ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify({ ...session(360000), expires_at: 1900000000 }), o]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(path + " " + e.message));
    await page.goto(BASE + path); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })).catch(() => {}); await page.waitForTimeout(2200);
    return { ctx, page };
  };
  const shot = (page, name) => process.env.SHOT_DIR && page.screenshot({ path: `${process.env.SHOT_DIR}/listes-${name}.png` });
  // Appuie avec le doigt au centre d'une liste, comme sur un téléphone
  const tap = async (page, sel) => { const l = page.locator(sel); await l.evaluate(e => e.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(60); const b = await l.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(150); };

  // ---- toutes les listes visibles de chaque page ----
  await Promise.all(["calories.html", "calories.html?tab=raccourcis", "sport.html", "sport.html?tab=resultats", "progress.html", "progress.html?tab=sport", "recettes.html", "settings.html", "objectifs.html", "social.html", "library.html", "aide.html", "onboarding.html"].map(async p => {
    const { ctx, page } = await open(p);
    const ids = await page.evaluate(() => { document.querySelectorAll("details").forEach(d => d.open = true); return [...document.querySelectorAll("select")].filter(s => s.offsetWidth && !s.disabled && s.options.length).map((s, i) => { s.dataset.pk = i; return i; }); });
    let bad = 0;
    for (const i of ids){
      await tap(page, `select[data-pk="${i}"]`);
      const r = await page.evaluate(i => { const s = document.querySelector(`select[data-pk="${i}"]`); return { n: document.querySelectorAll(".pk-opt").length, want: [...s.options].filter(o => !o.hidden).length, title: document.querySelector(".pk-title")?.textContent }; }, i);
      if (r.n !== r.want || !r.title){ bad++; console.log("   ", p, i, JSON.stringify(r)); }
      if (i === 0) await shot(page, p.replace(".html", ""));
      if (r.n) await page.locator(".pk-close").click();
    }
    ok(!bad, `${p} : ${ids.length} liste(s) visible(s) s'ouvrent dans l'appli`);
    await ctx.close();
  }));

  // ---- choix, recherche, clavier ----
  let { ctx, page } = await open("calories.html");
  await page.evaluate(() => openRecurringModal()); await page.waitForTimeout(300);
  await tap(page, "#rec-type");
  ok(await page.locator(".pk-title").innerText() === "Quel repas ?" && await page.locator(".pk-opt").count() === 5, "titre et choix du repas");
  await shot(page, "repas");
  await page.locator(".pk-opt").nth(3).tap();
  ok(await page.locator("#rec-type").inputValue() === "diner" && !(await page.locator(".pk-overlay").count()), "choix enregistré, fenêtre fermée");
  await page.locator("#rec-type").focus(); await page.keyboard.press("Enter");
  ok(await page.locator(".pk-overlay").count() === 1, "ouverture au clavier"); await page.keyboard.press("Escape");
  ok(!(await page.locator(".pk-overlay").count()) && await page.locator("#recurring-overlay.open").count() === 1, "Échap ferme seulement la liste");

  // ---- repas habituel : n'importe quel aliment ----
  ok(await page.locator("#rec-save-btn").isDisabled(), "rien de choisi : pas d'enregistrement");
  await page.fill("#rec-search", "oeuf"); await page.locator("#rec-results button").first().tap();
  ok(await page.locator(".rec-pick input").inputValue() === "55", "une unité proposée (55 g)");
  await page.fill(".rec-pick input", "110"); await page.evaluate(() => saveRecurring()); await page.waitForTimeout(800);
  let r = db.recurring_meals[0] || {};
  ok(r.name === "Œuf dur" && r.weight_g === 110 && r.calories === 171 && r.meal_type === "diner" && !r.recipe_id, "un aliment jamais noté ni favori : " + [r.name, r.weight_g, r.calories, r.meal_type]);

  await page.evaluate(() => openRecurringModal()); await page.waitForTimeout(300);
  ok((await page.locator("#rec-results").innerText()).includes("Bol"), "mes repas proposés sans rien taper");
  await page.fill("#rec-search", "riz"); await page.locator("#rec-results button").first().tap();
  await page.fill("#rec-search", "œuf"); await page.locator("#rec-results button").first().tap();
  await shot(page, "habituel");
  await tap(page, "#rec-type"); await page.locator(".pk-opt").first().tap();
  await page.evaluate(() => saveRecurring()); await page.waitForTimeout(800);
  const am = () => db.recurring_meals.filter(x => x.meal_type === "petit-dejeuner");
  ok(am().length === 2 && am().every(x => !x.recipe_id), "plusieurs aliments d'un coup dans le petit-déjeuner");
  const rows = () => page.locator("#recurring-list .recipe-row");
  ok(await rows().count() === 2 && /Petit-déjeuner[^]*Riz[^]*Œuf dur/.test(await rows().first().innerText()), "une seule carte : Petit-déjeuner contient riz et œuf");
  await page.locator("#tab-raccourcis-btn").click(); await rows().first().scrollIntoViewIfNeeded(); await shot(page, "carte"); await page.locator("#tab-suivi-btn").click();
  // Proposé en entier, un aliment décoché n'est pas ajouté
  await page.evaluate(() => document.querySelector(".recurring-proposal").scrollIntoView({ block: "center" })); await shot(page, "proposition");
  const box1 = page.locator(".recurring-proposal").first();
  ok(await page.locator(".recurring-proposal").count() === 2 && await box1.locator(".rp-item").count() === 2, "un repas proposé avec ses deux aliments");
  const total = await box1.locator(".rp-total").innerText();
  await box1.locator("input").nth(1).uncheck();
  ok(await box1.locator(".rp-total").innerText() !== total, "total recalculé");
  await box1.locator(".rp-eat").click(); await page.waitForTimeout(900);
  ok(db.meals.length === 1 && db.meals[0].name.startsWith("Riz") && await page.locator(".recurring-proposal").count() === 1, "seul l'aliment coché est noté, repas plus proposé");
  // Modifier : retirer, ajouter, changer un poids et les jours
  const eggRow = am().find(x => x.name === "Œuf dur").id;
  await page.evaluate(id => openRecurringModal({ id }), am()[0].id); await page.waitForTimeout(300);
  ok(await page.locator(".rec-pick").count() === 2, "modification : tout le contenu est là");
  await page.locator(".rec-pick-x").first().click(); await page.fill(".rec-pick input", "165");
  await page.locator("#rec-results button").filter({ hasText: "Bol" }).first().click(); await page.evaluate(() => toggleRecDay(0));
  await page.evaluate(() => saveRecurring()); await page.waitForTimeout(900);
  const egg = am().find(x => x.id === eggRow);
  ok(am().length === 2 && egg && egg.weight_g === 165 && egg.calories === 256 && am().some(x => x.recipe_id) && am().every(x => x.days.length === 6), "retrait, poids, ajout et jours enregistrés");
  ok(db.recurring_meals.length === 3, "les autres repas habituels ne bougent pas");
  // Même aliment ajouté deux fois au même repas : pas de doublon
  await page.evaluate(() => { openRecurringModal(); document.getElementById("rec-type").value = "diner"; });
  await page.fill("#rec-search", "oeuf"); await page.locator("#rec-results button").first().click(); await page.evaluate(() => { document.getElementById("rec-type").value = "diner"; return saveRecurring(); }); await page.waitForTimeout(700);
  ok(db.recurring_meals.filter(x => x.meal_type === "diner").length === 1 && db.recurring_meals.find(x => x.meal_type === "diner").weight_g === 55, "même aliment : quantité mise à jour, pas de doublon");
  await page.evaluate(() => openRecurringModal({ recipeId: RECIPES.find(x => x.name === "Bol").id })); ok((await page.locator("#rec-picked").innerText()).includes("Bol"), "bouton 🔁 d'un de mes repas"); await page.evaluate(() => closeRecurringModal());
  await page.evaluate(id => { deleteRecurring(id); }, am()[0].id); await page.waitForTimeout(400); await shot(page, "suppression");
  await page.getByRole("button", { name: "Supprimer", exact: true }).last().click(); await page.waitForTimeout(900);
  ok(!am().length && db.recurring_meals.length === 1, "suppression du repas entier seulement");
  await ctx.close();

  // ---- très grand texte, sombre, anglais ----
  ({ ctx, page } = await open("calories.html", { lang: "en", dark: true, width: 360, size: "xlarge" }));
  await page.evaluate(() => openRecurringModal()); await page.waitForTimeout(400);
  await tap(page, "#rec-type"); await shot(page, "anglais");
  const box = await page.locator(".pk-sheet").boundingBox();
  ok(box && box.x >= 0 && box.x + box.width <= 361 && box.y >= 0, "très grand texte : fenêtre entière à l'écran");
  ok(!/[éèà]/.test(await page.locator(".pk-sheet").innerText()), "anglais : " + (await page.locator(".pk-title").innerText()));
  ok(!errors.length, "aucune erreur " + errors.join(" | "));
  await browser.close(); process.exit(fails ? 1 : 0);
})();
