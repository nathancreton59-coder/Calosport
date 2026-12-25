// Test « Portions pour plusieurs » (chantier 70) : vrai code de la page Recettes, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/portions-check.js
// 5 parties lancées en même temps (chacune a sa propre fausse base) ; PART=0 à 4 pour une seule.
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
if (!process.env.PART){
  const runs = [0, 1, 2, 3, 4].map(i => new Promise(done => require("child_process").execFile(process.execPath, [__filename], { env: { ...process.env, PART: String(i) } },
    (err, out, serr) => { process.stdout.write(out + serr); done(err ? 1 : 0); })));
  Promise.all(runs).then(r => { const n = r.reduce((a, b) => a + b, 0); console.log(n ? `${n} partie(s) en échec` : "Les 5 parties sont OK"); process.exit(n ? 1 : 0); });
  return;
}
const PART = +process.env.PART;
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const near = (a, b, d = 1) => Math.abs(a - b) <= d;

(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(lang, width, theme, path){
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US", serviceWorkers: "block" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l, th]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th); },
      ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang, theme]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(lang + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });
    await page.goto(BASE + path); await page.waitForTimeout(2000);
    return { ctx, page };
  }
  const ings = page => page.locator(".rec-ing li").allInnerTexts();
  const more = async (page, n) => { for (let i = 0; i < Math.abs(n); i++) await page.click(n > 0 ? "#rp-more" : "#rp-less"); };

  for (const [lang, width, theme] of [["fr", 390, "light"], ["fr", 320, "dark"], ["en", 390, "dark"], ["fr", 1280, "light"]].filter((x, i) => i === PART)){
    db.profiles[0].theme_preference = theme;
    const fr = lang === "fr", tag = `[${lang} ${width}]`;
    Object.assign(db, { meals: [], prepared_meals: [], meal_plans: [], recipes: [{ id: "r-mine", user_id: UID, kind: "recette", name: "Gratin <b>maison</b>", parts: 2, prep_min: 20, category: "plat", steps: "Cuire." }],
      recipe_items: [{ id: "i1", recipe_id: "r-mine", name: "Riz blanc cuit", weight_g: 125, calories: 163, protein_g: 3.4, carbs_g: 35, fat_g: 0.4 }] });
    const { ctx, page } = await open(lang, width, theme, "recettes.html");
    const shot = n => process.env.SHOT_DIR && page.screenshot({ path: `${process.env.SHOT_DIR}/portions-${lang}-${width}-${n}.png` });

    // Toutes les recettes, de 1 à 9 parts
    const all = await page.evaluate(() => {
      const bad = [], far = [];
      RECIPES.forEach(r => { for (let n = 1; n <= 9; n++){
        const s = rpScale(r, n), text = s.ing.map(i => i[2]);
        if (n === r.parts ? s !== r : text.some((x, i) => /undefined|NaN|\d[.,]\d{3}| · /.test(x) || (/^\d/.test(r.ing[i][2]) && !/^[\d½¼¾]/.test(x)))) bad.push(r.id + " " + n + " " + text.join("|"));
        // ce qui est compté = ce qui est affiché (aliments au gramme)
        s.ing.forEach(([k, g, x]) => { const m = x.match(/^(\d+(?:[.,]\d+)?) (g|ml) /); if (m && k !== "eau" && Math.abs(parseFloat(m[1].replace(",", ".")) - g) > 0.01) bad.push(r.id + " " + n + " " + x + " ≠ " + g); });
        if (n >= r.parts && Math.abs(recipePerPortion(s).kcal / recipePerPortion(r).kcal - 1) > 0.08) far.push(r.id + " " + n);
      } });
      return { bad, far, n: RECIPES.length };
    });
    ok(all.n >= 52 && !all.bad.length, `${tag} ${all.n} recettes × 9 tailles : libellés lisibles, poids comptés = poids affichés ${all.bad.slice(0, 3)}`);
    ok(!all.far.length, `${tag} en augmentant, une part garde ses calories à 8 % près ${all.far.slice(0, 5)}`);

    // Chili (4 parts) : de base, puis 6, puis 2
    await page.evaluate(() => openRecipe("chili"));
    const base = await ings(page);
    ok(base.length === 7 && (await page.locator("#rp-count").innerText()) === (fr ? "4 personnes" : "4 people") && !(await page.locator("#rp-reset").count()), `${tag} ouverture : recette de base pour 4`);
    await more(page, 2);
    const six = await ings(page);
    ok(six[0].startsWith("750 g") && six[1].startsWith(fr ? "1½ boîte de" : "1½ tins of") && six[5].startsWith("360 g"), `${tag} pour 6 : ${six.slice(0, 2).join(" ; ")}`);
    ok((await page.locator("#rp-reset").innerText()).includes(fr ? "4 personnes" : "4 people") && (await page.locator(".rp-hint").last().innerText()).length > 20, `${tag} retour à la recette de base proposé, étapes signalées`);
    ok(await page.evaluate(() => document.activeElement.id === "rp-more"), `${tag} le bouton + garde le focus`);
    await shot("chili6");
    // Liste de courses : quantités pour 6
    await page.locator(".rec-shop-btn").first().click(); await page.waitForTimeout(200);
    ok(await page.evaluate(() => MP.shopping.find(x => x.k === "n:boeuf_5").g === 750 && MP.shopping.find(x => x.k === "n:riz").g === 360), `${tag} liste de courses pour 6`);
    ok((fr ? /pour 6 parts/ : /for 6 servings/).test(await page.locator("#rec-msg").innerText()), `${tag} message : ${await page.locator("#rec-msg").innerText()}`);
    await page.click("#rp-reset");
    ok(JSON.stringify(await ings(page)) === JSON.stringify(base), `${tag} retour exact à la recette de base`);

    // Arrondi : 1 œuf pour 4 → 2 personnes
    await page.evaluate(() => openRecipe("quiche-sans-pate")); await more(page, -2);
    const q = await ings(page);
    ok(q[0].startsWith(fr ? "3 œufs" : "3 eggs") && q[0].includes(fr ? "2,5" : "2.5") && !q.some(x => /0[,.]\d+ (œuf|egg)/.test(x)), `${tag} arrondi annoncé : ${q[0]}`);
    ok(await page.locator(".rp-hint").first().innerText().then(x => x.includes(fr ? "arrondies" : "rounded")), `${tag} les calories suivent l'arrondi (dit)`);
    ok(await page.evaluate(() => { const r = rpCurrent(); return r.ing[0][1] === 165 && perPortion(r).kcal > recipePerPortion(RECIPES.find(x => x.id === r.id)).kcal; }), `${tag} et comptées avec 3 œufs`);
    await shot("quiche2");

    // Ma part : 1,5 sur 4 → repas, puis restes
    await page.evaluate(() => openRecipe("chili"));
    await page.locator(".rec-portions button").last().click();
    const m = await page.evaluate(() => perPortion(rpCurrent()));
    await page.click("#rec-eat-btn"); await page.waitForTimeout(500);
    let meal = db.meals[0];
    ok(db.meals.length === 1 && near(meal.calories, m.kcal * 1.5) && near(meal.protein_g, m.p * 1.5) && !meal.logged_at?.startsWith("1970"), `${tag} ma part notée : ${meal.name}, ${meal.calories} kcal, ${meal.protein_g} g`);
    const prep = page.locator("#rec-prep-btn");
    ok((await prep.innerText()).includes(fr ? "2,5" : "2.5"), `${tag} « ${await prep.innerText()} »`);
    await shot("restes");
    const ask = async (v) => { const i = page.locator(".app-modal input, .app-dialog input, dialog input, [role=dialog] input[type=text]:visible, [role=alertdialog] input").last(); await i.fill(v); await i.press("Enter"); await page.waitForTimeout(400); };
    await prep.click(); await page.waitForTimeout(300);
    await ask("9");
    ok(db.prepared_meals.length === 0, `${tag} plus de restes que cuisiné : refusé`);
    await ask(fr ? "0,5" : "0.5");
    const p = db.prepared_meals[0];
    ok(p && p.portions_left === 0.5 && p.calories === m.kcal && p.name === "Chili con carne", `${tag} restes gardés : ${p && p.portions_left} part`);
    ok(!/2[.,]5/.test(await prep.innerText()), `${tag} restes proposés une seule fois`);

    // Nombre habituel, gardé sur l'appareil
    await page.evaluate(() => openRecipe("bolognaise")); await more(page, 2);
    await page.check("#rp-habit");
    await page.reload(); await page.waitForTimeout(2000);
    await page.evaluate(() => openRecipe("poulet-curry"));
    ok((await page.locator("#rp-count").innerText()).startsWith("5 ") && await page.isChecked("#rp-habit"), `${tag} nombre habituel : 5 à l'ouverture d'une autre recette`);
    await page.evaluate(() => openRecipe("banana-bread"));
    ok((await page.locator("#rp-count").innerText()).startsWith("8 ") && !(await page.locator("#rp-habit").count()), `${tag} recette comptée en tranches : fournée d'origine`);
    await page.evaluate(() => { FRIGO = new Set(["poulet"]); MP.shopping = []; frigoAddMissing("poulet-curry"); });
    ok(await page.evaluate(() => MP.shopping.find(x => x.k === "n:riz").g === 375 && !MP.shopping.some(x => x.k === "n:poulet")), `${tag} Mon frigo : ce qui manque, pour 5`);
    await page.evaluate(() => { openRecipe("poulet-curry"); }); await page.uncheck("#rp-habit");
    await page.evaluate(() => openRecipe("poulet-curry", 2.5));
    ok((await page.locator("#rp-count").innerText()).startsWith("3 ") && (await page.locator(".rec-portions b").innerText()) === (fr ? "2,5" : "2.5"), `${tag} oublié ; depuis le plan (2,5 parts) : cuisiné pour 3`);

    // Recette perso
    await page.evaluate(() => openRecipe("u-r-mine")); await more(page, 1);
    ok((await ings(page))[0].startsWith(fr ? "190 g de Riz" : "190 g Cooked"), `${tag} recette perso pour 3 : ${(await ings(page))[0]}`);
    const own = await page.evaluate(() => perPortion(rpCurrent()));
    ok(near(own.kcal, 82, 2) && db.recipe_items[0].weight_g === 125, `${tag} calories d'une part : ${own.kcal}, recette enregistrée intacte`);
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector("#rec-overlay .rec-sheet").scrollWidth > document.querySelector("#rec-overlay .rec-sheet").clientWidth + 1)), `${tag} pas de débordement`);
    const left = lang === "en" ? await page.locator("#rec-detail .rp-cook, #rec-detail .rec-eat").allInnerTexts() : [];
    ok(!left.some(x => /personne|cuisine|recette|Garder|Ma part|protéines/.test(x)), `${tag} textes traduits`);
    await ctx.close();
  }

  // Jour passé, depuis Nutrition ; hors ligne
  if (PART === 4){
    Object.assign(db, { meals: [], prepared_meals: [], meal_plans: [], recipes: [], recipe_items: [] });
    const d = new Date(); d.setDate(d.getDate() - 2);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const { ctx, page } = await open("fr", 390, "light", "calories.html?jour=" + key);
    await page.locator("#tab-raccourcis-btn").click(); await page.locator(".recipe-ideas-link").click(); await page.waitForURL(/recettes/); await page.waitForTimeout(2000);
    await page.evaluate(() => openRecipe("chili"));
    ok(await page.locator(".rp-day").isVisible(), "[jour passé] le jour est rappelé au-dessus de « J'ai mangé ça »");
    if (process.env.SHOT_DIR){ await page.locator(".rec-eat").scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.SHOT_DIR + "/portions-jour.png" }); }
    await page.selectOption("#rp-meal", "dejeuner");
    await page.click("#rec-eat-btn"); await page.waitForTimeout(500);
    const at = new Date(db.meals[0].logged_at);
    ok(at.getDate() === d.getDate() && at.getHours() === 12 && db.meals[0].meal_type === "dejeuner", "[jour passé] noté ce jour-là au déjeuner : " + await page.locator("#rec-msg").innerText());
    await page.locator(".rp-day .rp-link").click();
    await ctx.setOffline(true);
    await more(page, 1);
    await page.click("#rec-eat-btn"); await page.waitForTimeout(800);
    ok(db.meals.length === 1 && /d'aujourd'hui/.test(await page.locator("#rec-msg").innerText()), "[hors ligne] part notée aujourd'hui, en attente d'envoi");
    await ctx.setOffline(false); await page.waitForTimeout(3000);
    if (db.meals.length < 2){ await page.reload(); await page.waitForTimeout(3000); }
    ok(db.meals.length === 2 && new Date(db.meals[1].logged_at).toDateString() === new Date().toDateString(), "[hors ligne] envoyée une seule fois au retour du réseau");
    await page.evaluate(() => { localStorage.setItem(rpKey(), "4"); });
    ok(await page.evaluate(() => rpHabit() === 4), "nombre habituel relu");
    await page.goto(BASE + "recettes.html?jour=2999-01-01"); await page.waitForTimeout(1500);
    ok(await page.evaluate(() => RP_DAY === null), "jour futur dans l'adresse : ignoré");
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
