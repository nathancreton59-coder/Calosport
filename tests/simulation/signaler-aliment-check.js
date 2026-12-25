// Test « Signaler un aliment faux » (chantier 71) : vrai code de Nutrition, fausse API Supabase en mémoire.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/signaler-aliment-check.js
// Plus rapide, une partie par processus : PART=1 (parcours FR/EN, thèmes, largeurs ; VAR=0 à 3 pour un seul), 2 (valeurs impossibles), 3 (doublon, limite, refus), 4 (hors ligne), 5 (scan, mes aliments, export)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const errors = [], part = n => !process.env.PART || process.env.PART === String(n);
const RICE = "44444444-4444-4444-8444-444444444444", OIL = "44444444-4444-4444-8444-444444444445", OWN = "44444444-4444-4444-8444-444444444446";
let mode = "ok";   // réponse de la base : ok | limit | food | dup | down | missing

function reset(){
  mode = "ok"; db.food_reports = []; db.meals = []; db.favorite_meals = []; writes.length = 0;
  db.food_library = [
    { id: RICE, user_id: null, name: "Riz blanc cuit", name_en: "Cooked white rice", calories_per_100g: 130, protein_per_100g: 2.7, carbs_per_100g: 28, fat_per_100g: 0.3, unit_label: "bol", unit_label_en: "bowl", unit_g: 150, barcode: "3000000000001" },
    { id: OIL, user_id: null, name: "Huile de test", name_en: "Test oil", calories_per_100g: 899, protein_per_100g: 0, carbs_per_100g: 0, fat_per_100g: 99.9 },
    { id: OWN, user_id: UID, name: "Galette <b>maison</b>", calories_per_100g: 380, protein_per_100g: 8, carbs_per_100g: 80, fat_per_100g: 3, barcode: "3000000000002" },
  ];
}
// Règles de schema_v77 que la page doit savoir traiter
async function reports(route){
  const req = route.request(), json = (b, s) => route.fulfill({ status: s, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
  if (mode === "missing" && req.method() !== "OPTIONS") return json({ code: "PGRST205", message: "Could not find the table" }, 404);
  if (req.method() !== "POST") return api(route);
  if (mode === "down") return json({ message: "panne" }, 503);
  if (mode === "limit" || mode === "food") return json({ code: "P0001", message: "food_report_" + mode }, 400);
  const row = JSON.parse(req.postData());
  if (db.food_reports.some(r => r.id === row.id)) return json(row, 201);
  if (mode === "dup" || db.food_reports.some(r => r.food_id === row.food_id && !r.handled_at)) return json({ code: "23505", message: "duplicate key" }, 409);
  Object.assign(row, { created_at: new Date().toISOString(), handled_at: null });
  db.food_reports.push(row); json(row, 201);
}
async function open(browser, { lang = "fr", width = 390, theme = "light", energy = "kcal" } = {}){
  db.profiles[0].theme_preference = theme; db.profiles[0].energy_unit = energy;
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US", deviceScaleFactor: process.env.SHOT_DIR ? 2 : 1 });
  await ctx.route(SB + "/**", api);
  await ctx.route(SB + "/rest/v1/food_reports*", reports);
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  const s = session(3600); s.expires_at = 4102444800; s.expires_in = 1e8;
  await ctx.addInitScript(([k, s, l, th]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l);
    localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(s), lang, theme]);
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::|envoi refusé/.test(m.text())) errors.push(m.text()); });
  page.go = async () => { await page.goto(BASE + "calories.html"); await page.waitForFunction(n => typeof FOOD_LIBRARY !== "undefined" && FOOD_LIBRARY.length >= n && typeof frpOpen === "function", 3); await page.waitForTimeout(700); };
  page.pick = async (id) => { await page.evaluate(i => { closeModal(); openModal("dejeuner"); selectFood(FOOD_LIBRARY.find(f => f.id === i)); }, id); await page.waitForTimeout(250); };
  page.report = async (id) => { await page.pick(id); await page.locator("#frp-open").click(); };
  page.tick = async (k, v) => { await page.locator("#frp-c-" + k).check(); if (v != null) await page.locator("#frp-" + k).fill(String(v)); };
  page.err = () => page.locator("#frp-err").innerText();
  page.sheet = () => page.locator("#food-report-overlay .modal-sheet").innerText();
  await page.go();
  return { ctx, page };
}
const shot = async (page, name) => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }); };
const lib = () => JSON.stringify(db.food_library.filter(f => !f.user_id));

(async () => {
  const browser = await chromium.launch();

  if (part(1)) for (const [lang, width, theme] of [["fr", 390, "light"], ["en", 390, "dark"], ["fr", 320, "dark"], ["fr", 1280, "light"]].filter((x, i) => !process.env.VAR || +process.env.VAR === i)){
    reset(); const before = lib(), tag = `[${lang} ${width} ${theme}]`, fr = lang === "fr";
    const { ctx, page } = await open(browser, { lang, width, theme });
    await page.pick(RICE); await page.locator("#m-weight").fill("180");
    ok((await page.locator("#frp-open").innerText()) === (fr ? "Signaler une erreur" : "Report a mistake"), `${tag} bouton sous l'aliment commun`);
    await shot(page, `bouton-${lang}-${width}`);
    await page.locator("#frp-open").click();
    ok(await page.locator("#frp-send").isDisabled(), `${tag} rien de coché : envoi impossible`);
    await page.tick("calories", 150); await page.tick("proteines", 4); await page.tick("portion", 200);
    ok(!(await page.evaluate(() => { const s = document.querySelector("#food-report-overlay .modal-sheet"); return s.scrollWidth > s.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1; })), `${tag} pas de débordement`);
    await shot(page, `fenetre-${lang}-${width}`);
    if (!fr) ok(!/[éèàç]|Coche|valeur|Unité|Annuler|bol\b/.test(await page.sheet()), `${tag} fenêtre entièrement en anglais`);
    await page.locator("#frp-send").click(); await page.locator("#frp-own").waitFor();
    const r = db.food_reports[0];
    ok(r && r.user_id === UID && r.food_id === RICE && r.wrong.join() === "calories,proteines,portion" && r.calories === 150 && r.protein_g === 4 && r.unit_g === 200 && r.unit_label === (fr ? "bol" : "bowl") && !("carbs_g" in r), `${tag} signalement enregistré avec les bonnes valeurs`);
    ok((await page.sheet()).includes(fr ? "Signalement envoyé, merci !" : "Report sent, thank you!"), `${tag} confirmation affichée`);
    if (!fr) ok(!/[éèàç]|Fermer|Créer/.test(await page.sheet()), `${tag} confirmation en anglais`);
    await shot(page, `envoye-${lang}-${width}`);
    ok(lib() === before && !writes.some(w => w.table === "food_library"), `${tag} bibliothèque commune inchangée`);
    // Ma version corrigée, par le formulaire existant
    await page.locator("#frp-own").click();
    const form = await page.evaluate(() => ["cf-name", "cf-cal", "cf-protein", "cf-carbs", "cf-fat", "cf-unit-label", "cf-unit-g"].map(i => document.getElementById(i).value).join("|"));
    ok(form === (fr ? "Riz blanc cuit" : "Cooked white rice") + `|150|4|28|0.3|${fr ? "bol" : "bowl"}|200`, `${tag} formulaire rempli : ${form}`);
    await shot(page, `version-${lang}-${width}`);
    await page.locator("#custom-food-fields .modal-btn").click(); await page.waitForTimeout(300);
    const own = db.food_library.find(f => f.user_id === UID && f.id !== OWN);
    ok(own && own.calories_per_100g === 150 && own.barcode === "3000000000001" && lib() === before, `${tag} ma version enregistrée chez moi, l'aliment commun intact`);
    ok((await page.locator("#m-weight").inputValue()) === "180" && (await page.locator("#food-report-row .frp-link").getAttribute("href")) === "library.html", `${tag} ma version est choisie, poids gardé, pas de signalement dessus`);
    await page.evaluate(() => handleBarcodeScanned("3000000000001"));
    ok(await page.evaluate(() => selectedFood.user_id != null && selectedFood.calories_per_100g === 150), `${tag} scanner ce produit donne ma version`);
    // Retour sur l'aliment commun, après rechargement
    await page.go(); await page.pick(RICE);
    ok((await page.locator("#frp-open").innerText()).startsWith("✓"), `${tag} après rechargement : « signalé »`);
    await page.locator("#frp-open").click();
    ok(!(await page.locator("#frp-send").count()) && (await page.locator("#frp-own").innerText()) === (fr ? "Utiliser ma version" : "Use my version"), `${tag} pas de second envoi, ma version proposée`);
    await page.keyboard.press("Escape");
    ok(!(await page.locator("#food-report-overlay").isVisible()) && await page.locator("#modal-overlay").isVisible(), `${tag} Échap ferme seulement cette fenêtre`);
    await ctx.close();
  }

  if (part(2)){
    reset(); const { ctx, page } = await open(browser);
    for (const [food, fields, want] of [
      [RICE, { calories: 1200 }, /entre 0 et 900/], [RICE, { calories: -5 }, /entre 0 et 900/], [RICE, { proteines: 101 }, /entre 0 et 100/],
      [RICE, { proteines: 80 }, /100 g à eux trois/], [RICE, { calories: 850 }, /trop élevées/], [OIL, { calories: 200 }, /trop basses/],
      [RICE, { calories: 130 }, /même que celle/], [RICE, { nom: "Riz blanc cuit" }, /déjà celui/], [RICE, { nom: "moi@exemple.fr" }, /pas possible/],
      [RICE, { portion: 9000 }, /portion/], [RICE, { portion: 150 }, /déjà celle/]]){
      await page.report(food);
      for (const [k, v] of Object.entries(fields)) await page.tick(k, v);
      await page.locator("#frp-send").click(); await page.waitForTimeout(80);
      const e = await page.err();
      ok(want.test(e) && !db.food_reports.length, `refusé ${JSON.stringify(fields)} : ${e}`);
      await page.locator("#food-report-overlay .cancel").click();
    }
    await page.report(RICE); await page.tick("proteines", 80); await page.tick("glucides"); await page.tick("calories");
    await page.locator("#frp-send").click(); await page.locator("#frp-own").waitFor();
    ok(db.food_reports.length === 1 && db.food_reports[0].wrong.length === 3 && !("calories" in db.food_reports[0]), "cocher aussi la valeur fausse, sans la connaître, permet l'envoi");
    await ctx.close();
    reset(); const kj = await open(browser, { energy: "kj" });
    await kj.page.report(RICE); await kj.page.tick("calories", 628); await kj.page.locator("#frp-send").click(); await kj.page.locator("#frp-own").waitFor();
    ok(db.food_reports[0].calories === 150, `kJ : 628 kJ envoyé comme ${db.food_reports[0].calories} kcal`);
    await kj.ctx.close();
  }

  if (part(3)){
    for (const [m, want] of [["limit", /limite de 10/], ["food", /n'est plus dans/], ["down", /n'est pas parti/]]){
      reset(); const { ctx, page } = await open(browser); mode = m;
      await page.report(RICE); await page.tick("nom"); await page.locator("#frp-send").click(); await page.waitForTimeout(300);
      ok(want.test(await page.err()) && await page.locator("#frp-send").isEnabled(), `serveur « ${m} » : ${await page.err()}`);
      await page.locator("#food-report-overlay .cancel").click();
      ok((await page.locator("#frp-open").innerText()) === "Signaler une erreur", `serveur « ${m} » : pas affiché comme envoyé`);
      await ctx.close();
    }
    reset(); let o = await open(browser); mode = "dup";
    await o.page.report(RICE); await o.page.tick("nom"); await o.page.locator("#frp-send").click(); await o.page.locator("#frp-own").waitFor();
    ok(/déjà signalé/.test(await o.page.sheet()), "déjà signalé depuis un autre appareil : dit clairement"); await o.ctx.close();
    reset(); o = await open(browser);
    await o.page.report(RICE); await o.page.tick("nom");
    await o.page.evaluate(() => { frpSend(); frpSend(); }); await o.page.locator("#frp-own").waitFor();
    ok(db.food_reports.length === 1, "double appui : un seul envoi"); await o.ctx.close();
    reset(); for (let i = 0; i < 10; i++) db.food_reports.push({ id: "r" + i, user_id: UID, food_id: "x" + i, wrong: ["nom"], created_at: new Date().toISOString(), handled_at: null });
    o = await open(browser); await o.page.report(RICE); await o.page.tick("nom"); await o.page.locator("#frp-send").click();
    ok(/limite de 10/.test(await o.page.err()) && db.food_reports.length === 10, "11e signalement du jour : arrêté avant l'envoi"); await o.ctx.close();
    reset(); db.food_reports.push({ id: "r", user_id: UID, food_id: RICE, wrong: ["nom"], created_at: "2026-01-01T00:00:00Z", handled_at: "2026-02-01T00:00:00Z" });
    o = await open(browser); await o.page.pick(RICE);
    ok((await o.page.locator("#frp-open").innerText()) === "Signaler une erreur", "signalement déjà traité : on peut signaler à nouveau"); await o.ctx.close();
    reset(); mode = "missing"; o = await open(browser); await o.page.pick(RICE);
    ok(!(await o.page.locator("#food-report-row").isVisible()), "table pas encore créée : aucun bouton"); await o.ctx.close();
  }

  if (part(4)){
    reset(); const { ctx, page } = await open(browser);
    await page.pick(OIL); await ctx.setOffline(true); await page.waitForTimeout(200);
    await page.report(RICE); await page.tick("calories", 150); await page.locator("#frp-send").click(); await page.locator("#frp-own").waitFor();
    ok(/Hors ligne : ton signalement est gardé/.test(await page.sheet()) && !db.food_reports.length, "hors ligne : gardé, et dit comme tel");
    await page.locator("#frp-own").click();
    ok(/Il faut une connexion/.test(await page.err()), "hors ligne : ma version attend le réseau");
    await page.locator("#food-report-overlay .cancel").click(); await page.pick(RICE);
    ok((await page.locator("#frp-open").innerText()).startsWith("✓"), "hors ligne : pas de second envoi");
    await ctx.setOffline(false); await page.waitForTimeout(2500);
    ok(db.food_reports.length === 1 && db.food_reports[0].calories === 150, "retour du réseau : envoyé une seule fois");
    ok((await page.locator("#frp-open").innerText()).startsWith("✓"), "toujours affiché comme signalé");
    // Refusé au retour : la page ne prétend pas que c'est envoyé
    await ctx.setOffline(true); await page.waitForTimeout(200);
    await page.report(OIL); await page.tick("nom"); await page.locator("#frp-send").click(); await page.locator("#frp-own").waitFor(); await page.locator("#food-report-overlay .cancel").click();
    mode = "limit"; await ctx.setOffline(false); await page.waitForTimeout(2500);
    ok((await page.locator("#frp-open").innerText()) === "Signaler une erreur" && /n'ont pas pu être envoyés/.test(await page.locator("#offline-banner").innerText()), "refusé au retour du réseau : signalement de nouveau possible, bandeau d'erreur");
    await ctx.close();
  }

  if (part(5)){
    reset(); db.favorite_meals = [{ id: "f1", user_id: UID, food_library_id: RICE, name: "Riz blanc cuit", weight_g: 100, calories: 130, protein_g: 2.7, carbs_g: 28, fat_g: 0.3 }];
    const { ctx, page } = await open(browser);
    await page.pick(OWN);
    ok(!(await page.locator("#frp-open").count()) && /Produit scanné/.test(await page.locator("#food-report-row").innerText()), "mon aliment scanné : renvoi vers ma Bibliothèque, pas de signalement");
    await shot(page, "scanne");
    await page.evaluate(() => { FOOD_LIBRARY.find(f => f.user_id).barcode = null; }); await page.pick(OWN);
    ok(!(await page.locator("#food-report-row").isVisible()), "mon aliment : rien");
    await page.evaluate(() => { closeModal(); openModal(); selectFavorite(FAVORITE_MEALS[0]); }); await page.waitForTimeout(300);
    ok(await page.locator("#frp-open").isVisible(), "favori d'un aliment commun : signalable");
    await page.evaluate(() => clearSelectedFood());
    ok(!(await page.locator("#food-report-row").isVisible()), "aliment retiré : ligne masquée");
    await page.report(RICE); await page.tick("nom", "Riz long cuit"); await page.locator("#frp-send").click(); await page.locator("#frp-own").waitFor();
    await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await page.waitForTimeout(1200);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => exportAllData())]);
    const out = JSON.parse(require("fs").readFileSync(await dl.path(), "utf8"));
    ok(out.food_reports && out.food_reports.length === 1 && out.food_reports[0].name === "Riz long cuit", "présent dans l'export de mes données");
    await ctx.close();
  }

  await browser.close();
  ok(!errors.length, "aucune erreur JavaScript " + [...new Set(errors)].join(" | "));
  console.log(fails ? `\n${fails} ÉCHEC(S)` : "\nTout est OK"); process.exit(fails ? 1 : 0);
})();
