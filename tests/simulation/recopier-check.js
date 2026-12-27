// Test « Recopier les repas d'un autre jour » (chantier 66, copy-day.js) : vrai code de la page Nutrition, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/recopier-check.js  (SHOT_DIR=dossier : captures)
// Trois parties indépendantes lancées en même temps ; une seule : PART=bases|horsligne|autres
const PARTS = ["bases", "horsligne", "autres"], PART = process.env.PART;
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
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api.js");
const TZ = "Europe/Paris";
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK    " : "ÉCHEC ") + msg); if (!c) fails++; };
const keyOf = d => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, dateStyle: "short" }).format(d);
const local = iso => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, dateStyle: "short", timeStyle: "medium" }).format(new Date(iso));
const shift = (key, n) => { const d = new Date(key + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TODAY = keyOf(new Date()), D = n => shift(TODAY, -n);
const RICE = db.food_library[0].id;
let n = 0;
const meal = (name, type, kcal, at, more) => ({ id: `66666666-0000-4000-8000-${String(++n).padStart(12, "0")}`, user_id: UID, name, meal_type: type, calories: kcal, protein_g: 10, carbs_g: 20, fat_g: 5, weight_g: 100, food_library_id: RICE, logged_at: at, ...more });
const utc = (k, h) => new Date(`${k}T${h}Z`).toISOString();
let old;
const SKYR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
Object.assign(db.profiles[0], { calorie_goal: 2200, water_goal_ml: 2000 });
function reset(){
  db.meals = [
    // Hier : 5 aliments, dont une boisson, un ajout rapide sans poids, un ancien type inconnu et un aliment à 23 h 50
    meal("Riz blanc cuit", "petit-dejeuner", 130, utc(D(1), "07:00:00")),
    meal("Soda (canette 33 cl)", "petit-dejeuner", 5, utc(D(1), "07:01:00"), { food_library_id: null }),
    meal("Poulet <img src=x onerror=window.XSS=1>", "dejeuner", 300, utc(D(1), "11:00:00")),
    meal("Ajout rapide", "Recette", 200, utc(D(1), "15:00:00"), { weight_g: null, food_library_id: null }),
    meal("Pomme", "diner", 60, utc(D(1), "21:50:00")),
    // Il y a 4 jours : 2 aliments ; il y a 2 et 3 jours : rien
    meal("Lentilles", "dejeuner", 250, utc(D(4), "11:00:00")),
    meal("Banane", "collation", 90, utc(D(4), "15:00:00")),
  ];
  db.recurring_meals = []; db.water_logs = []; db.xp_events = [];
  old = new Set(db.meals.map(m => m.id)); writes.length = 0; posts.length = 0;
}
const posts = [];
const fresh = () => db.meals.filter(m => !old.has(m.id));
let refuse = false, dead = false;
async function server(route){
  const r = route.request(), isMeals = r.url().includes("/rest/v1/meals");
  if (dead) return route.abort("failed");
  if (isMeals && r.method() === "POST"){
    posts.push([].concat(JSON.parse(r.postData())).length);
    if (refuse) return route.fulfill({ status: 400, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: '{"message":"refusé"}' });
  }
  return api(route);
}

(async () => {
  const browser = await chromium.launch(), errors = [];
  const open = async (path, o = {}) => {
    db.profiles[0].theme_preference = o.dark ? "dark" : "light";
    const ctx = await browser.newContext({ viewport: { width: o.width || 390, height: 844 }, locale: "fr-FR", timezoneId: TZ, serviceWorkers: "block" });
    await ctx.route(SB + "/**", server);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l, dark]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); if (dark) localStorage.setItem("calosport-theme-resolved", "dark"); },
      ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(360000)), o.lang || "fr", !!o.dark]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(e.message));
    if (o.clock) await page.clock.install({ time: o.clock });
    await page.goto(BASE + path); await page.waitForTimeout(2500);
    return { ctx, page };
  };
  const shot = async (page, name) => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/recopier-${name}.png` }); };
  const wait = (page, ms = 900) => page.waitForTimeout(ms);
  const bar = page => page.evaluate(() => { const b = document.getElementById("undo-bar"); return b && !b.classList.contains("off") ? b.querySelector(".undo-msg").textContent : ""; });
  const isOpen = page => page.evaluate(() => !!document.querySelector("#copy-day-overlay.open"));
  const txt = (page, s) => page.locator(s).innerText();
  let ctx, page, f;

  if (PART === "bases"){
  // ---- 1. Tout hier en un appui vers aujourd'hui, puis Annuler ----
  reset();
  ({ ctx, page } = await open("calories.html?tab=raccourcis"));
  ok(/tout hier \(5 aliments · 695 kcal\)/.test(await txt(page, "#copy-day-all")), "bouton : " + await txt(page, "#copy-day-all"));
  await page.locator("#copy-day-row").scrollIntoViewIfNeeded(); await shot(page, "boutons");
  await page.evaluate(() => { const b = document.getElementById("copy-day-all"); b.click(); b.click(); }); await wait(page);
  f = fresh();
  ok(f.length === 5 && posts.join() === "5", "5 lignes en un seul envoi, double appui compris : " + posts.join());
  ok(f.every(m => local(m.logged_at).startsWith(TODAY) && Math.abs(new Date(m.logged_at) - Date.now()) < 10000), "heure : maintenant");
  ok(f.map(m => m.name[0]).join("") === "RSPAP" && new Set(f.map(m => m.logged_at)).size === 5, "ordre gardé");
  ok(f[3].meal_type === "collation" && f[3].weight_g === null && f[0].weight_g === 100 && f[0].food_library_id === RICE && f[1].name === "Soda (canette 33 cl)", "contenu copié, ancien type rangé en Collation, boisson comprise");
  ok(await bar(page) === "5 aliments recopiés", "bandeau : " + await bar(page));
  await shot(page, "annuler");
  await page.locator(".undo-btn").click(); await wait(page);
  ok(!fresh().length && db.meals.length === 7 && await bar(page) === "C'est annulé.", "annuler : tout est retiré, rien d'autre");
  ok(!writes.some(w => w.method === "RPC" && w.table !== "my_plus"), "aucun XP demandé");

  // ---- 2. Un repas seul (« Comme hier »), avec Annuler ----
  await page.locator("#tab-suivi-btn").click(); await page.locator("#meals-container .copy-yesterday-btn").first().click(); await wait(page); await page.locator("#tab-raccourcis-btn").click();
  ok(fresh().length === 2 && await bar(page) === "2 aliments recopiés", "« Comme hier » d'un repas : même envoi, même bandeau");

  // ---- 3. Jour déjà rempli : la fenêtre demande ----
  await page.locator("#copy-day-all").click(); await wait(page);
  ok(await isOpen(page) && fresh().length === 2 && await page.locator("#cd-mode").isVisible(), "jour déjà rempli : rien n'est écrit, la fenêtre demande");
  ok(await page.locator('#cd-mode input[value="empty"]').isChecked() && /^3 aliments · 560 kcal/.test(await txt(page, "#cd-total")), "par défaut, repas vides seulement : " + await txt(page, "#cd-total"));
  ok(await page.locator(".cd-meal.full").count() === 1 && !(await page.evaluate(() => window.XSS || document.querySelector("#cd-list img"))), "petit-déjeuner « Déjà rempli », nom piégé affiché tel quel");
  await shot(page, "fenetre");
  await page.locator('#cd-mode input[value="plus"]').check();
  ok(/^5 aliments/.test(await txt(page, "#cd-total")), "« Tout ajouter en plus » : 5 aliments");
  await page.locator('#cd-mode input[value="empty"]').check();
  await page.locator(".cd-meal", { hasText: "Dîner" }).locator("input").uncheck();
  ok(/^2 aliments · 500 kcal/.test(await txt(page, "#cd-total")), "dîner décoché : " + await txt(page, "#cd-total"));
  await page.locator("#cd-go").click(); await wait(page);
  ok(fresh().length === 4 && !fresh().some(m => m.name === "Pomme") && !(await isOpen(page)), "seuls les repas cochés et vides sont recopiés");

  // ---- 4. Une boisson seule ne remplit pas le repas, et n'est pas doublée ----
  db.meals = db.meals.filter(m => old.has(m.id)); db.meals.push(meal("Soda (canette 33 cl)", "petit-dejeuner", 5, new Date().toISOString(), { food_library_id: null })); old.add(db.meals[db.meals.length - 1].id);
  await page.evaluate(() => loadCalories()); await wait(page);
  await page.locator("#copy-day-all").click(); await wait(page);
  ok(/^4 aliments/.test(await txt(page, "#cd-total")) && await page.locator(".cd-meal.full").count() === 0, "soda déjà noté : petit-déjeuner recopié sans deuxième soda");
  await page.keyboard.press("Escape");
  ok(!(await isOpen(page)) && !fresh().length, "Échap ferme sans rien écrire");
  await ctx.close();

  // ---- 5. Autre jour, jour vide, vers un jour passé ----
  reset();
  ({ ctx, page } = await open("calories.html?tab=raccourcis&jour=" + D(2)));
  ok(await page.locator("#copy-day-all").count() === 0, "veille vide : pas de bouton « Recopier toute la veille »");
  await page.locator(".copy-day-other").click(); await wait(page);
  ok(/Aucun aliment noté/.test(await txt(page, "#cd-list")) && await page.locator("#cd-go").isDisabled(), "jour vide : message, bouton inactif");
  await page.locator("#cd-next").click(); await wait(page, 400);
  ok(await txt(page, "#cd-label") === "Hier", "les flèches sautent le jour affiché");
  const pick = k => page.evaluate(k => { const i = document.getElementById("cd-input"); i.value = k; i.dispatchEvent(new Event("change")); }, k);
  await pick(D(2)); await pick(D(-3)); await wait(page, 400);
  ok(await page.evaluate(() => CD.key) === D(1), "jour affiché et date future refusés");
  await pick(D(4)); await wait(page, 500);
  ok(/^2 aliments · 340 kcal/.test(await txt(page, "#cd-total")) && !(await page.locator("#cd-mode").isVisible()), "calendrier, il y a 4 jours : " + await txt(page, "#cd-total"));
  await page.locator("#cd-go").click(); await wait(page);
  f = fresh();
  ok(f.length === 2 && f.map(m => local(m.logged_at)).join() === `${D(2)} 12:30:00,${D(2)} 16:00:00`, "jour passé : heures habituelles locales " + f.map(m => local(m.logged_at)).join());
  ok(!writes.some(w => w.method === "RPC" && w.table !== "my_plus"), "jour passé : aucun XP");
  // Refus du serveur : rien d'écrit, pas de bandeau
  await wait(page, 5500); await page.locator("#day-prev").click(); await wait(page); refuse = true;
  await page.locator("#copy-day-all").click(); await wait(page); refuse = false;
  ok(fresh().length === 2 && !/recopié/.test(await bar(page)) && /refusé/.test(await page.locator("dialog[open]").innerText()), `refus du serveur : message, rien d'écrit (${fresh().length}, ${await bar(page)})`);
  await ctx.close();

  // ---- 6. Ordre dans un jour passé : 2 aliments du même repas ----
  reset(); db.meals.push(meal("Amandes", "dejeuner", 100, utc(D(4), "11:05:00"))); old.add(db.meals[db.meals.length - 1].id);
  ({ ctx, page } = await open("calories.html?tab=raccourcis&jour=" + D(3)));
  await page.locator("#copy-day-all").click(); await wait(page);
  ok(/veille/.test(await txt(page, "#copy-day-all")) && fresh().map(m => m.name + " " + local(m.logged_at).slice(11)).join() === "Lentilles 12:30:00,Amandes 12:30:01,Banane 16:00:00", "jour passé, toute la veille : " + fresh().map(m => local(m.logged_at).slice(11)).join());
  await ctx.close();

  }
  if (PART === "horsligne"){
  // ---- 7. Hors ligne ----
  reset();
  ({ ctx, page } = await open("calories.html?tab=raccourcis"));
  await ctx.setOffline(true); await wait(page, 300);
  await page.locator("#copy-day-all").click(); await wait(page);
  ok(!fresh().length && await page.evaluate(() => TODAYS_MEALS.length) === 5 && await bar(page) === "5 aliments recopiés", `hors ligne : recopié et affiché (${fresh().length}, ${await page.evaluate(() => TODAYS_MEALS.length)}, ${await bar(page)})`);
  await page.locator(".undo-btn").click(); await wait(page);
  ok(await page.evaluate(() => TODAYS_MEALS.length) === 0, "hors ligne : annulé");
  await page.locator("#copy-day-all").click(); await wait(page);
  await page.locator(".copy-day-other").click(); await wait(page, 500);
  await page.locator("#cd-prev").click(); await wait(page, 700);
  ok(/n'a pas pu être lu/.test(await txt(page, "#cd-list")) && await page.locator("#cd-go").isDisabled(), "hors ligne, jour jamais ouvert : prévenu, rien à recopier");
  await shot(page, "hors-ligne");
  await page.locator(".modal-btn.cancel:visible").click();
  await page.evaluate(() => dayGo(dayShift(localISODate(), -4))); await wait(page);
  await page.locator(".copy-day-other").click(); await wait(page, 500);
  ok(await page.locator("#cd-to-warn").isVisible(), "hors ligne, jour affiché inconnu : prévenu du risque de doublon");
  await page.locator(".modal-btn.cancel:visible").click();
  await ctx.setOffline(false); await wait(page, 3000);
  ok(fresh().length === 5, "retour du réseau : 5 lignes, sans doublon (" + fresh().length + ")");
  await ctx.close();
  // Coupure pendant l'envoi, puis annulation
  reset();
  ({ ctx, page } = await open("calories.html?tab=raccourcis"));
  await page.evaluate(async () => { window.CD_ROWS = (await cdRead(dayShift(localISODate(), -1))).rows; });
  dead = true; await page.evaluate(() => { cdSend(window.CD_ROWS, dayViewKey()); }); await wait(page, 1200);
  ok(await bar(page) === "5 aliments recopiés", "coupure pendant l'envoi : gardé");
  dead = false; await page.locator(".undo-btn").click(); await wait(page, 2500);
  await page.evaluate(() => offlineFlush()); await wait(page, 1500);
  ok(!fresh().length && await page.evaluate(() => offlinePendingCount()) === 0, "coupure puis annulation : rien ne reste");
  await ctx.close();

  }
  if (PART === "autres"){
  // ---- 8. Repas habituel déjà recopié : plus proposé ----
  reset();
  db.recurring_meals = [{ id: SKYR, user_id: UID, recipe_id: null, food_library_id: RICE, name: "Riz blanc cuit", weight_g: 100, calories: 130, protein_g: 3, carbs_g: 28, fat_g: 0, meal_type: "petit-dejeuner", days: [0, 1, 2, 3, 4, 5, 6], done_on: null, skipped_on: null, created_at: "2026-12-01T00:00:00Z" }];
  ({ ctx, page } = await open("calories.html?tab=raccourcis"));
  ok(await page.locator(".rp-eat").count() === 1, "repas habituel proposé");
  await page.locator("#copy-day-all").click(); await wait(page);
  ok(await page.locator(".rp-eat").count() === 0, "après la recopie, plus proposé (pas compté deux fois)");
  await page.locator(".undo-btn").click(); await wait(page);
  ok(await page.locator(".rp-eat").count() === 1, "après « Annuler », proposé de nouveau");
  await ctx.close();

  // ---- 9. Minuit passé, page restée ouverte ----
  reset();
  ({ ctx, page } = await open("calories.html?tab=raccourcis", { clock: new Date(utc(TODAY, "22:59:50")) }));
  await page.clock.runFor(3000); await wait(page, 500);
  await page.clock.pauseAt(new Date(utc(TODAY, "23:00:05")));
  await page.evaluate(() => document.getElementById("copy-day-row").querySelector("button").click()); await wait(page);
  ok(!fresh().length, "minuit passé : rien n'est écrit sur le mauvais jour");
  await ctx.close();

  // ---- 10. Anglais, sombre, 320 px ; ordinateur ----
  reset(); db.meals.push(meal("Riz blanc cuit", "diner", 130, new Date().toISOString()));
  ({ ctx, page } = await open("calories.html?tab=raccourcis", { lang: "en", dark: true, width: 320 }));
  await page.locator("#copy-day-all").click(); await wait(page);
  const en = await txt(page, "#copy-day-row") + await txt(page, "#copy-day-overlay");
  ok(/Copy all of yesterday/.test(en) && /Only fill empty meals/.test(en) && /Already filled/.test(en) && /Breakfast/.test(en) && !/Recopier|Vers|Jour|repas|aliment|noté|Déjeuner|Dîner/i.test(en), "anglais traduit");
  ok(!(await page.evaluate(() => { const s = document.querySelector("#copy-day-overlay .modal-sheet"); return document.documentElement.scrollWidth > innerWidth + 1 || s.scrollWidth > s.clientWidth + 1; })), "pas de débordement à 320 px");
  await shot(page, "en-sombre-320"); await ctx.close();
  ({ ctx, page } = await open("calories.html?tab=raccourcis", { width: 1280 }));
  await page.locator("#copy-day-all").click(); await wait(page); await shot(page, "ordinateur"); await ctx.close();

  }
  await browser.close();
  [...new Set(errors)].forEach(e => console.log("ERREUR JS " + e));
  ok(!errors.length, "aucune erreur JavaScript");
  process.exit(fails ? 1 : 0);
})();
