// Contrôle d'ensemble des nouveautés du 18-19 déc. (chantiers 38 à 50) sur un même compte, avec la fausse base,
// dans les 3 usages (les deux / compteur de calories / carnet de sport) × français / anglais × téléphone / ordinateur :
// objectifs de force (38), stock de compléments (41), choix de l'usage (46 : menus et blocs masqués), sonneries (47),
// boissons (48), mon frigo (49), souvenirs « Il y a un an » (50), rappel photo (44 : Progression ?photo=1).
// À chaque page : erreurs JS, colonnes inexistantes, « NaN / undefined », débordement, phrases françaises restées en anglais.
// (L'écran Merci (45) est contrôlé par merci-check.js et usage-check.js.)
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/nouveautes2-check.js
// MODE_ONLY=both|nutrition|sport et LANG_ONLY=fr|en pour réduire.
const { chromium } = require("playwright");
const fs = require("fs");
const DIR = __dirname;
const P = require(DIR + "/personas.js");
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(DIR + "/schema.json", "utf8"));
const BASE = process.env.BASE || "http://localhost:8765/";
const ONLY_LANG = process.env.LANG_ONLY;

let ok = 0; const problems = [];
const check = (cond, msg) => { if (cond) ok++; else problems.push(msg); };



async function scan(page, tag, lang){
  await page.waitForTimeout(300);
  const r = await page.evaluate((FR) => {
    const txt = document.body ? document.body.innerText : "";
    const vis = el => { const s = getComputedStyle(el); return s.display !== "none" && s.visibility !== "hidden" && el.offsetParent !== null; };
    const bad = [...document.querySelectorAll("body *")].filter(el => el.children.length === 0 && vis(el) && /\bNaN\b|\bundefined\b|\[object Object\]|\bnull kcal|Infinity/.test(el.textContent)).map(el => el.textContent.trim().slice(0, 80));
    const over = document.documentElement.scrollWidth > window.innerWidth + 1;
    const wide = over ? [...document.querySelectorAll("body *")].filter(el => vis(el) && el.getBoundingClientRect().right > window.innerWidth + 1).slice(-3).map(el => (el.id ? "#" + el.id : "") + "." + String(el.className).slice(0, 40)) : [];
    const fr = FR.filter(s => txt.includes(s));
    const dbErr = (window.__simLog || []).filter(x => x.kind === "db-error").map(x => x.msg);
    return { bad: [...new Set(bad)].slice(0, 4), over, wide, fr, dbErr };
  }, FR_LEFT);
  check(!r.bad.length, `${tag} texte cassé : ${r.bad.join(" | ")}`);
  check(!r.over, `${tag} débordement horizontal : ${r.wide.join(" ")}`);
  check(!r.dbErr.length, `${tag} requête invalide : ${r.dbErr.join(" | ")}`);
  if (lang === "en") check(!r.fr.length, `${tag} français resté en anglais : ${r.fr.join(" | ")}`);
}

async function go(page, url){ await page.goto(BASE + url, { waitUntil: "load" }).catch(() => {}); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })).catch(() => {}); await page.waitForTimeout(1500); }
const txtOf = (page, sel) => page.locator(sel).first().innerText({ timeout: 2000 }).catch(() => "");
const simdb = page => page.evaluate(() => JSON.parse(localStorage.getItem("simdb")));


const FR_LEFT = ["Objectifs de force", "Boissons", "Calories bues", "Mon frigo", "Il y a un an", "Il y a 6 mois", "J'ai racheté", "Mon usage", "Écouter", "Qu'est-ce que je cuisine", "Ajouter à ma liste", "Nouvel objectif"];
const DAY = 864e5;
function buildDb(p, mode){
  const db = P.buildDb(p); const uid = p.id; const now = Date.now(); const iso = t => new Date(t).toISOString();
  (db.profiles || []).forEach(x => { x.tutorial_done_at = iso(now); x.app_mode = mode; x.created_at = iso(now - 400 * DAY); x.goal = "seche"; x.target_weight_kg = 70; x.weight_kg = 78; });
  // il y a un an : une séance terminée avec un développé couché plus léger, des repas, une pesée
  const y = now - 365 * DAY;
  db.workouts = (db.workouts || []).concat([{ id: "w-y1", user_id: uid, name: "Pecs", workout_type: "musculation", scheduled_at: iso(y), completed: true, created_at: iso(y), is_deload: false }]);
  db.exercises = (db.exercises || []).concat([{ id: "e-y1", workout_id: "w-y1", name: "Développé couché", sets: 3, reps: 8, position: 0, rest_seconds: 90 }]);
  db.workout_sets = (db.workout_sets || []).concat([1, 2, 3].map(n => ({ id: "s-y" + n, exercise_id: "e-y1", set_number: n, weight_kg: 50, reps: 8, completed: true, completed_at: iso(y), is_warmup: false })));
  db.meals = (db.meals || []).concat([{ id: "m-y1", user_id: uid, name: "Riz blanc cuit", meal_type: "dejeuner", calories: 260, protein_g: 5, carbs_g: 56, fat_g: 1, logged_at: iso(y), food_library_id: null, weight_g: 200 }]);
  db.weight_logs = (db.weight_logs || []).concat([{ id: "wl-y1", user_id: uid, weight_kg: 84, logged_at: iso(y) }]);
  // objectif de force en cours
  db.strength_goals = [{ id: "sg-1", user_id: uid, exercise_key: "developpe couche", exercise_name: "Développé couché", target_kg: 100, target_date: iso(now + 90 * DAY).slice(0, 10), start_e1rm: 70, created_at: iso(now - 20 * DAY), achieved_at: null }];
  // complément avec stock presque vide (alerte ≤ 7 jours)
  db.user_supplements = [{ id: "sup-1", user_id: uid, name: "Créatine", dosage: "5 g", times: ["08:00"], notes: null, active: true, created_at: iso(now - 30 * DAY),
    stock_pot: 300, stock_qty: 30, stock_dose: 5, stock_unit: "g", stock_since: iso(now - 2 * DAY) }];
  db.supplement_logs = [];
  return db;
}

(async () => {
  const p = P.all().find(x => !x.fresh && x.food && x.sport && x.type === "intensif") || P.all().find(x => !x.fresh && x.food && x.sport);
  const browser = await chromium.launch();
  const MODES = process.env.MODE_ONLY ? [process.env.MODE_ONLY] : ["both", "nutrition", "sport"];
  for (const mode of MODES) for (const lang of ONLY_LANG ? [ONLY_LANG] : ["fr", "en"]) for (const dev of [{ name: "téléphone", w: 390, h: 844, mobile: true }, { name: "ordinateur", w: 1280, h: 800 }]){
    const ctx = await browser.newContext({ viewport: { width: dev.w, height: dev.h }, hasTouch: !!dev.mobile, isMobile: !!dev.mobile, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" });
    const db = buildDb(p, mode);
    await ctx.addInitScript(({ s, lang, mode }) => {
      if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s);
      localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-app-mode", mode);
    }, { s: JSON.stringify(db), lang, mode });
    await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", e => errs.push(page.url().split("/").pop() + " : " + e.message.slice(0, 160)));
    page.on("dialog", d => d.accept().catch(() => {}));
    const T = `[${mode} ${lang} ${dev.name}]`;
    const nut = mode !== "sport", spo = mode !== "nutrition";
    const visible = sel => page.locator(sel).first().isVisible().catch(() => false);

    // ---- Accueil : souvenir + blocs selon l'usage ----
    await go(page, "index.html?souvenir=1");
    await page.waitForTimeout(800);
    check(await page.evaluate(m => m === "both" ? !document.documentElement.classList.contains("mode-sport") && !document.documentElement.classList.contains("mode-nutrition") : document.documentElement.classList.contains("mode-" + m), mode), `${T} classe d'usage absente`);
    const sv = await txtOf(page, "#souvenir-home");
    check(sv.trim().length > 0, `${T} carte souvenir absente avec des données d'il y a un an`);
    if (!nut) check(!/repas|meals?\b/i.test(sv) || /séance|workout/i.test(sv), `${T} souvenir parle de repas en carnet de sport : ${sv.slice(0, 120)}`);
    if (!spo) check(!/séances? terminée|workouts? completed|Développé|Bench/i.test(sv), `${T} souvenir parle de séances en compteur de calories : ${sv.slice(0, 120)}`);
    check(await visible("#block-water") === nut, `${T} bloc eau ${nut ? "caché" : "visible"} à tort`);
    check(await visible("#block-workout") === spo, `${T} bloc séance ${spo ? "caché" : "visible"} à tort`);
    if (dev.mobile){
      check(await visible('.bn-item[href="calories.html"]') === nut, `${T} lien Nutrition de la barre du bas ${nut ? "caché" : "visible"} à tort`);
      check(await visible('.bn-item[href="sport.html"]') === spo, `${T} lien Sport de la barre du bas ${spo ? "caché" : "visible"} à tort`);
    } else {
      check(await visible(".sidebar-link.cal") === nut, `${T} lien Nutrition du menu ${nut ? "caché" : "visible"} à tort`);
      check(await visible(".sidebar-link.sport") === spo, `${T} lien Sport du menu ${spo ? "caché" : "visible"} à tort`);
    }
    await scan(page, `${T} accueil`, lang);

    // ---- Nutrition : boissons + stock de compléments ----
    await go(page, "calories.html");
    await page.evaluate(() => pageTabShow("raccourcis"));
    check(await visible("#drinks-card") === nut, `${T} carte boissons ${nut ? "absente" : "visible en carnet de sport"}`);
    if (nut){
      await page.locator("#tab-raccourcis-btn").click();
      const chip = page.locator("#drinks-card .drink-chip").first();
      await chip.click().catch(() => {}); await page.waitForTimeout(300);
      const before = (await simdb(page)).meals.length;
      await page.locator("#drinks-card .drink-size").first().click().catch(() => {}); await page.waitForTimeout(900);
      const d = await simdb(page);
      check(d.meals.length === before + 1, `${T} boisson non ajoutée`);
      const last = d.meals[d.meals.length - 1];
      check(last && last.calories >= 0 && last.weight_g > 0, `${T} ligne de boisson incomplète`);
      check(/\d/.test(await txtOf(page, "#drinks-week")), `${T} bilan des boissons vide`);
    }
    await scan(page, `${T} nutrition`, lang);
    await page.evaluate(() => { try { switchNutritionTab("supplements"); } catch(e){} }); await page.waitForTimeout(900);
    check(await visible("#supp-stock-alert"), `${T} alerte de stock (≤ 7 jours) absente`);
    await scan(page, `${T} compléments`, lang);

    // ---- Recettes → Mon frigo ----
    await go(page, "recettes.html?tab=frigo");
    const ings = page.locator("#fr-ings input[type=checkbox], #fr-ings button");
    check(await ings.count() > 10, `${T} frigo : liste d'ingrédients vide`);
    for (let i = 0; i < 4 && i < await ings.count(); i++) await ings.nth(i * 3).click().catch(() => {});
    await page.waitForTimeout(500);
    check((await txtOf(page, "#fr-results")).trim().length > 0, `${T} frigo : pas de résultat`);
    await scan(page, `${T} frigo`, lang);

    // ---- Sport : objectifs de force ----
    await go(page, "sport.html");
    const sg = await txtOf(page, "#strength-goals-card");
    if (spo){
      check(/Développé|Bench/.test(sg) && /100/.test(sg), `${T} objectif de force absent : ${sg.slice(0, 100)}`);
      if (lang === "en") check(!/Développé couché/.test(sg), `${T} nom d'exercice non traduit dans l'objectif de force`);
    }
    await page.evaluate(() => { try { openStrengthGoalForm(); } catch(e){} }); await page.waitForTimeout(500);
    await scan(page, `${T} sport (objectif de force)`, lang);
    await page.evaluate(() => { try { closeStrengthGoalForm(); } catch(e){} });

    // ---- Réglages : usage + sonneries ----
    await go(page, "settings.html");
    check(await page.locator("#app-mode-pref").inputValue().catch(() => "") === mode, `${T} réglage « Mon usage » ne montre pas ${mode}`);
    const nSounds = await page.locator("#rest-sound-select option").count();
    check(nSounds >= 11, `${T} seulement ${nSounds} sonneries dans Réglages`);
    if (lang === "en"){
      const opts = await page.locator("#rest-sound-select option").allInnerTexts();
      check(!opts.some(o => /Cloche|Carillon|Sifflet|Muet|Double bip/.test(o)), `${T} sonneries en français : ${opts.join(", ")}`);
    }
    await page.locator("#rest-sound-play").click().catch(() => {}); await page.waitForTimeout(300);
    await scan(page, `${T} réglages`, lang);

    // ---- Progression : photo du mois (?photo=1) ----
    await go(page, "progress.html?photo=1");
    await scan(page, `${T} progression (photo)`, lang);

    check(!errs.length, `${T} erreurs JS : ${[...new Set(errs)].join(" | ")}`);
    await ctx.close();
  }
  await browser.close();
  console.log(`${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
