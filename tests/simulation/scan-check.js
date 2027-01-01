// Test « scan → quantité → repas » : vrai code de Nutrition, fausse API Supabase, fausse réponse d'Open Food Facts.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/scan-check.js (SHOTS=dossier pour les images)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
const errors = [], OWN = "44444444-4444-4444-8444-444444444446";
const FULL = { status: 1, product: { product_name: "Skyr <b>nature</b>", nutriments: { "energy-kcal_100g": 63.4, proteins_100g: 11.04, carbohydrates_100g: 4, fat_100g: 0 } } };
const PART = { status: 1, product: { product_name: "Biscuit", nutriments: { "energy-kcal_100g": 480 } } };
let off = FULL, offDelay = 0, slowFoods = 0, calls = 0;

async function open(browser, lang = "fr", width = 390, wait = true){
  db.meals = []; db.favorite_meals = []; db.food_reports = []; writes.length = 0; calls = 0;
  db.food_library = [{ id: OWN, user_id: UID, name: "Galette de riz", calories_per_100g: 380, protein_per_100g: 8, carbs_per_100g: 80, fat_per_100g: 3, barcode: "0300000000002" }];
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US", deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  await ctx.route(SB + "/**", api);
  await ctx.route(SB + "/rest/v1/food_library*", async r => { if (r.request().method() === "GET" && slowFoods) await new Promise(f => setTimeout(f, slowFoods)); return api(r); });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  await ctx.route("https://world.openfoodfacts.org/**", async r => { calls++; const b = off; await new Promise(f => setTimeout(f, offDelay)); return b ? r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) }) : r.abort(); });
  const s = session(3600); s.expires_at = 4102444800; s.expires_in = 1e8;
  await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(s), lang]);
  const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
  await page.goto(BASE + "calories.html");
  await page.waitForFunction(w => typeof foodsLoaded !== "undefined" && foodsLoaded && (!w || FOOD_LIBRARY.length), wait);
  if (wait) await page.waitForTimeout(500);
  page.scan = code => page.evaluate(c => { closeModal(); openModal("dejeuner"); handleBarcodeScanned(c); }, code);   // ce que fait la caméra
  page.ready = () => page.locator("#weight-section").waitFor({ timeout: 6000 });
  return page;
}
const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
const done = p => p.locator("#modal-overlay").waitFor({ state: "hidden" });

(async () => {
  const browser = await chromium.launch();
  let p = await open(browser);
  // Déjà dans la bibliothèque (lu sur 12 chiffres au lieu de 13)
  await p.scan("300000000002"); await p.ready();
  ok(!calls && await p.evaluate(() => document.activeElement.id === "m-weight"), "déjà connu : la quantité est demandée tout de suite");
  ok(await p.locator("#submit-meal-btn").isDisabled(), "sans quantité : pas d'ajout");
  await p.locator("#m-weight").fill("50"); await shot(p, "connu");
  await p.locator("#submit-meal-btn").click(); await done(p);
  ok(db.meals.length === 1 && db.meals[0].meal_type === "dejeuner" && db.meals[0].calories === 190 && db.food_library.length === 1 && /calories\.html/.test(p.url()), "déjà connu : ajouté au repas, pas de doublon, on reste sur Nutrition");
  // Nouveau produit : un seul « Ajouter » (appuyé deux fois) pour la bibliothèque et le repas
  await p.scan("3000000000009"); await p.ready();
  ok(!(await p.locator("#custom-food-fields").isVisible()) && (await p.locator("#selected-food-name").innerText()) === "Skyr <b>nature</b>" && !db.food_library[1], "nouveau produit : la quantité directement, rien d'enregistré avant « Ajouter »");
  await p.locator("#m-weight").fill("200"); await shot(p, "nouveau");
  await p.evaluate(() => { const f = document.querySelector("#modal-overlay form"); f.requestSubmit(); f.requestSubmit(); }); await done(p); await p.waitForTimeout(300);
  const lib = db.food_library[1];
  ok(db.food_library.length === 2 && lib.barcode === "3000000000009" && lib.user_id === UID && lib.calories_per_100g === 63 && lib.protein_per_100g === 11, "nouveau produit : gardé une seule fois dans la bibliothèque");
  ok(db.meals.length === 2 && db.meals[1].calories === 126 && db.meals[1].food_library_id === lib.id, "nouveau produit : ajouté une seule fois au repas");
  await p.scan("3000000000009"); await p.ready(); ok(calls === 1, "second scan : retrouvé sans nouvelle recherche");
  // Corriger sur place
  await p.scan("3000000000016"); await p.ready(); await p.locator("#m-weight").fill("70");
  await p.locator("#food-report-row button").click();
  ok((await p.locator("#cf-cal").inputValue()) === "63", "corriger : formulaire rempli sur place"); await p.locator("#cf-cal").fill("70");
  await p.locator("#custom-food-fields > .modal-btn").click(); await p.ready();
  ok((await p.locator("#m-weight").inputValue()) === "70" && db.food_library.length === 3 && db.food_library[2].calories_per_100g === 70 && db.food_library[2].barcode === "3000000000016", "corriger : valeur et quantité gardées");
  await p.locator("#submit-meal-btn").click(); await done(p); ok(db.meals.length === 3 && db.meals[2].calories === 49 && db.food_library.length === 3, "corrigé : ajouté au repas sans doublon");
  // Valeurs manquantes, introuvable, sans réseau
  for (const [name, body, re] of [["valeurs manquantes", PART, /il manque des valeurs/], ["introuvable", { status: 0 }, /introuvable/], ["réseau coupé", null, /Erreur réseau/]]){
    off = body; await p.scan("3000000000023"); await p.locator("#custom-food-fields").waitFor();
    ok(re.test(await p.locator("#cf-barcode-msg").innerText()), name + " : formulaire à compléter"); await shot(p, name.replace(/\W/g, "-"));
  }
  // Réponse arrivée après la fermeture de la fenêtre
  off = FULL; offDelay = 500; await p.scan("3000000000030"); await p.waitForTimeout(100); await p.evaluate(() => closeModal()); await p.waitForTimeout(800);
  ok(await p.evaluate(() => !selectedFood && !document.getElementById("modal-overlay").classList.contains("open")), "fenêtre fermée pendant la recherche : réponse ignorée"); offDelay = 0;
  await p.context().close();
  // Scan avant la fin du chargement de la bibliothèque
  slowFoods = 1500; p = await open(browser, "fr", 390, false); await p.scan("0300000000002"); await p.ready();
  ok(!calls && (await p.locator("#selected-food-name").innerText()) === "Galette de riz", "scan pendant le chargement : l'aliment de la bibliothèque est retrouvé"); slowFoods = 0;
  await p.context().close();
  // Anglais, petit écran
  p = await open(browser, "en", 320); await p.scan("3000000000009"); await p.ready();
  ok(/^New product: it will be kept in your library\. Fix/i.test(await p.locator("#food-report-row").innerText()), "anglais : " + await p.locator("#food-report-row").innerText());
  ok(await p.evaluate(() => { const s = document.querySelector("#modal-overlay .modal-sheet"); return s.scrollWidth <= s.clientWidth + 1; }), "320 px : rien ne déborde"); await shot(p, "anglais");
  await browser.close();
  ok(!errors.length, "aucune erreur JavaScript " + errors.join(" | "));
  console.log(fails ? `\n${fails} ÉCHEC(S)` : "\nTout est OK"); process.exit(fails ? 1 : 0);
})();
