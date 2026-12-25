// Contrôle d'ensemble des nouveautés du 17 déc. (chantiers 12 à 27), enchaînées sur un même compte, avec la fausse base :
// protéines manquantes, repas habituels, plats préparés, ajout rapide, calories selon le jour, allergies et régimes,
// fast-food, échauffement, chrono d'intervalles, coach vocal, générateur de programme, prévision de poids, bilan PDF,
// semaine de décharge, séance à deux ; en français et en anglais, sur téléphone et ordinateur.
// À chaque page : erreurs JS, requêtes vers une colonne inexistante, textes « NaN / undefined », débordement horizontal,
// texte français resté en anglais (liste courte de phrases connues).
// (Le hors-ligne de ces nouveautés est contrôlé par nouveautes-offline-check.js.)
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/nouveautes-check.js
const { chromium } = require("playwright");
const fs = require("fs");
const DIR = __dirname;
const P = require(DIR + "/personas.js");
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(DIR + "/schema.json", "utf8"));
const BASE = process.env.BASE || "http://localhost:8765/";
const ONLY_LANG = process.env.LANG_ONLY;

let ok = 0; const problems = [];
const check = (cond, msg) => { if (cond) ok++; else problems.push(msg); };

const localKey = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
function buildDb(p){
  const db = P.buildDb(p);
  const uid = p.id; const now = new Date(); const iso = now.toISOString();
  const today = new Date(); today.setHours(8, 0, 0, 0);
  (db.profiles || []).forEach(x => { x.tutorial_done_at = iso; x.calorie_cycling = true; x.weekly_workout_goal = 3; x.diet_prefs = ["lactose", "porc"]; x.protein_goal_g = 160; });
  // aujourd'hui : un seul petit-déjeuner pauvre en protéines (→ « Il te manque des protéines »)
  db.meals = (db.meals || []).filter(m => !String(m.logged_at || "").startsWith(today.toISOString().slice(0, 10)));
  db.meals.push({ id: "m-pg", user_id: uid, name: "Pain blanc", meal_type: "petit-dejeuner", calories: 300, protein_g: 8, carbs_g: 60, fat_g: 2, logged_at: today.toISOString(), food_library_id: null, weight_g: 100 });
  // repas habituel prévu tous les jours (tous les repas : on en voit un quelle que soit l'heure)
  db.recurring_meals = ["petit-dejeuner", "dejeuner", "collation", "diner"].map((t, i) => ({ id: "rec-" + i, user_id: uid, recipe_id: null, food_library_id: null, name: "Skyr nature", weight_g: 150, calories: 90, protein_g: 15, carbs_g: 6, fat_g: 0.3, meal_type: t, days: [0, 1, 2, 3, 4, 5, 6], done_on: null, skipped_on: null, created_at: iso }));
  // plat préparé il y a 2 jours, 4 portions
  const d2 = new Date(Date.now() - 2 * 864e5);
  db.prepared_meals = [{ id: "prep-1", user_id: uid, name: "Chili con carne", name_en: null, source: "aliments", portions_total: 4, portions_left: 4, calories: 520, protein_g: 38, carbs_g: 45, fat_g: 18, weight_g: 350, prepared_on: d2.toISOString().slice(0, 10), created_at: d2.toISOString() }];
  // pesées régulières sur 4 semaines (prévision de poids)
  db.weight_logs = Array.from({ length: 12 }, (_, i) => ({ id: "wl-" + i, user_id: uid, weight_kg: +(84 - i * 0.25).toFixed(2), logged_at: new Date(Date.now() - (33 - i * 3) * 864e5).toISOString() }));
  (db.profiles || []).forEach(x => { x.target_weight_kg = 78; x.weight_kg = 81.25; x.goal = x.goal === "prise" ? "seche" : (x.goal || "seche"); });
  // séance du jour pas commencée, exercice lourd (échauffement) + cardio (chrono)
  // (les autres séances non terminées prévues aujourd'hui sont retirées : sport.html?start=1 pourrait ouvrir l'une
  // d'elles au lieu de celle-ci, sans exercice lourd en premier → bouton d'échauffement absent à tort)
  const todayKey = localKey(now);
  db.workouts = (db.workouts || []).filter(w => w.completed || !w.scheduled_at || localKey(new Date(w.scheduled_at)) !== todayKey).concat([{ id: "w-new", user_id: uid, name: "Test nouveautés", workout_type: "musculation", scheduled_at: iso, completed: false, created_at: iso, is_deload: false }]);
  db.exercises = (db.exercises || []).concat([
    { id: "e-new1", workout_id: "w-new", name: "Squat", sets: 3, reps: 8, weight_kg: 100, position: 0, rest_seconds: 15 },
    { id: "e-new2", workout_id: "w-new", name: "Course à pied", sets: 1, reps: 1, position: 1, rest_seconds: 0, muscle_group: "Cardio" },
  ]);
  db.__friends = [{ friendship_id: "f1", friend_id: "ami-1", username: "lea", full_name: "Léa", status: "accepted", xp_total: 10 }];
  return db;
}

// phrases françaises qui ne doivent plus apparaître en anglais (une par nouveauté)
const FR_LEFT = ["Ton année", "Forme du jour", "Reçu de tes amis", "Mode pause", "Réglage machine", "Il te manque", "Repas habituels", "Mes plats préparés", "Manger une portion", "Ajout rapide (juste", "Calories selon le jour",
  "Jour de séance", "Jour de repos", "Allergies et régimes", "Prévision de poids", "Télécharger en PDF", "Ajouter l'échauffement",
  "Chrono d'intervalles", "Créer mon programme", "Séance à deux", "Je l'ai mangé", "Pas aujourd'hui", "Contient :", "semaine de décharge"];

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

(async () => {
  const p = P.all().find(x => !x.fresh && x.food && x.sport && x.type === "intensif") || P.all().find(x => !x.fresh && x.food && x.sport);
  const browser = await chromium.launch();
  for (const lang of ONLY_LANG ? [ONLY_LANG] : ["fr", "en"]){
    for (const dev of [{ name: "téléphone", w: 390, h: 844, mobile: true }, { name: "ordinateur", w: 1280, h: 800 }]){
      const ctx = await browser.newContext({ viewport: { width: dev.w, height: dev.h }, hasTouch: !!dev.mobile, isMobile: !!dev.mobile, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" });
      const db = buildDb(p);
      await ctx.addInitScript(({ s, lang }) => {
        if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s);
        localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-voice-coach", "1"); localStorage.setItem("calosport-readiness-skip-w-new", "1");
        window.__spoken = []; window.__printed = 0;
        try { window.speechSynthesis.speak = u => window.__spoken.push(u.text); window.speechSynthesis.cancel = () => {}; } catch(e){}
        window.print = () => { window.__printed++; };
      }, { s: JSON.stringify(db), lang });
      await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
      await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
      const page = await ctx.newPage();
      const errs = []; page.on("pageerror", e => errs.push(page.url().split("/").pop() + " : " + e.message.slice(0, 160)));
      page.on("dialog", d => d.accept().catch(() => {}));
      const T = `[${lang} ${dev.name}]`;
      const closeDlg = () => page.locator("dialog.app-dialog[open] button.ok").click({ timeout: 1500 }).catch(() => {});

      // ---- Nutrition : protéines, repas habituels, plats préparés, ajout rapide, fast-food ----
      await go(page, "calories.html?protein=1");
      await page.waitForSelector(".protein-gap", { timeout: 6000 }).catch(() => {});
      const pg = await txtOf(page, ".protein-gap");
      check(/protéines|protein/i.test(pg), `${T} carte protéines absente`);
      await scan(page, `${T} calories`, lang);
      if (await page.locator(".pg-add").count()){
        const before = (await simdb(page)).meals.length;
        await page.locator(".pg-add").first().click(); await page.waitForTimeout(900); await closeDlg();
        check((await simdb(page)).meals.length === before + 1, `${T} « + Ajouter » protéines n'ajoute pas de repas`);
      } else check(false, `${T} pas d'idée de protéines`);
      // repas habituel
      const rpEat = page.locator(".rp-eat:visible").first();
      if (await rpEat.count()){
        const before = (await simdb(page)).meals.length;
        await rpEat.click(); await page.waitForTimeout(900); await closeDlg();
        const d = await simdb(page);
        check(d.meals.length === before + 1, `${T} « Je l'ai mangé » n'ajoute pas le repas`);
        check(d.recurring_meals.some(r => r.done_on), `${T} repas habituel pas marqué fait`);
      } else check(false, `${T} proposition de repas habituel absente`);
      const rpSkip = page.locator(".rp-skip:visible").first();
      if (await rpSkip.count()){ await rpSkip.click(); await page.waitForTimeout(700); check((await simdb(page)).recurring_meals.some(r => r.skipped_on), `${T} « Pas aujourd'hui » sans effet`); }
      // plat préparé (onglet Raccourcis)
      await page.evaluate(() => pageTabShow("raccourcis")); await page.waitForTimeout(200);
      await scan(page, `${T} calories (raccourcis)`, lang);
      const eat = page.locator(".prep-eat-btn").first();
      if (await eat.count()){
        await eat.click(); await page.waitForTimeout(900); await closeDlg(); await page.waitForTimeout(400);
        const d = await simdb(page);
        check(d.prepared_meals[0] && d.prepared_meals[0].portions_left === 3, `${T} portion du plat préparé non décomptée (${d.prepared_meals[0] && d.prepared_meals[0].portions_left})`);
        check(d.meals.some(m => /Chili/.test(m.name)), `${T} portion mangée absente des repas`);
      } else check(false, `${T} plat préparé absent`);
      // préparer un plat à partir d'aliments
      await page.evaluate(() => openPrepareModal()); await page.waitForTimeout(300);
      await page.fill("#prep-name", "Riz poulet"); await page.fill("#prep-portions", "3");
      await page.fill("#prep-search", "riz"); await page.waitForTimeout(500);
      await page.locator(".prep-food").first().click().catch(() => {});
      check(/\d/.test(await txtOf(page, "#prep-total")), `${T} total par portion absent`);
      await page.locator("#prep-save-btn").click(); await page.waitForTimeout(900);
      check((await simdb(page)).prepared_meals.some(x => x.name === "Riz poulet" && x.portions_left === 3), `${T} plat préparé non créé`);
      await scan(page, `${T} calories (plats)`, lang);
      // ajout rapide
      await page.evaluate(() => { openModal(); openQuickAdd(); }); await page.waitForTimeout(300);
      await page.fill("#q-cal", "450"); await page.fill("#q-protein", "20"); await page.waitForTimeout(150);
      await page.locator("#submit-meal-btn").click(); await page.waitForTimeout(900); await closeDlg();
      check((await simdb(page)).meals.some(m => m.calories === 450 && m.food_library_id == null && m.weight_g == null), `${T} ajout rapide non enregistré`);
      // fast-food
      await page.evaluate(() => openModal()); await page.waitForTimeout(300);
      await page.fill("#food-search", "whopper"); await page.waitForTimeout(800);
      check(/Whopper/i.test(await txtOf(page, "#food-results")), `${T} Whopper introuvable dans la recherche`);
      await page.evaluate(() => closeModal());
      // jour de séance (calories selon le jour)
      await page.evaluate(() => pageTabShow("jour")); await page.waitForTimeout(150);
      check(await page.locator("#day-goal-tag").isVisible() && /séance|workout|training/i.test(await page.locator("#day-goal-tag").innerText()), `${T} étiquette du jour absente`);

      // ---- Objectifs : calories selon le jour + prévision de poids ----
      await go(page, "objectifs.html");
      check(await page.locator("#pill-cycle-on.active, #pill-cycle-on[aria-pressed=true]").count() > 0 || await page.locator("#cycle-preview:visible").count() > 0, `${T} option « Séance / repos » pas affichée comme active`);
      const wf = await txtOf(page, "#wf-main");
      check(wf.trim().length > 0, `${T} prévision de poids vide`);
      await scan(page, `${T} objectifs`, lang);

      // ---- Progression (prévision) ----
      for (const tab of ["corps", "sport", "habitudes", "succes"]){
        await go(page, "progress.html?tab=" + tab);
        await scan(page, `${T} progression (${tab})`, lang);
      }

      // ---- Accueil (anneau du jour) ----
      await go(page, "index.html");
      await scan(page, `${T} accueil`, lang);

      // ---- Réglages : allergies ----
      await go(page, "settings.html#diet");
      check(await page.locator("#diet-rows input[type=checkbox]:checked").count() === 2, `${T} préférences alimentaires pas cochées`);
      await scan(page, `${T} réglages`, lang);

      // ---- Recettes filtrées ----
      await go(page, "recettes.html");
      const rtxt = await page.locator("body").innerText();
      check(/lactose|Lactose|porc|pork/i.test(rtxt), `${T} filtre allergies non signalé sur Recettes`);
      await scan(page, `${T} recettes`, lang);
      await go(page, "recettes.html?tab=plan");
      await scan(page, `${T} ma semaine`, lang);

      // ---- Sport : programme, chrono, échauffement, coach vocal, séance à deux ----
      for (const tab of ["programmes", "resultats", "seance"]){
        await go(page, "sport.html?tab=" + tab);
        await scan(page, `${T} sport (${tab})`, lang);
      }
      await page.evaluate(() => openIntervalTimer()); await page.waitForTimeout(400);
      await scan(page, `${T} chrono`, lang);
      await page.evaluate(() => { try { closeIntervalTimer(); } catch(e){} });
      await go(page, "sport.html?start=1");
      await page.waitForSelector("#live-overlay.open", { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(600);
      const wbtn = page.locator(".live-warmup-btn");
      if (await wbtn.count()){
        await wbtn.click(); await page.waitForTimeout(700);
        const warm = (await simdb(page)).workout_sets.filter(s => s.is_warmup).length;
        // les séries d'échauffement peuvent n'être créées qu'au moment de la validation : on regarde aussi l'écran
        const shown = await page.locator(".set-row").count();
        check(warm > 0 || shown > 3, `${T} échauffement non ajouté`);
      } else check(false, `${T} bouton échauffement absent (Squat 100 kg)`);
      check(await page.locator(".duo-start").count() > 0, `${T} bouton séance à deux absent`);
      await scan(page, `${T} séance en cours`, lang);
      // valider une série → coach vocal
      await page.locator(".set-row.current .set-validate").click().catch(() => {});
      await page.waitForTimeout(800);
      const spoken = await page.evaluate(() => window.__spoken.slice());
      check(spoken.length > 0, `${T} coach vocal muet`);
      if (lang === "en") check(!spoken.some(s => /Série|répétitions|C'est reparti/.test(s)), `${T} coach vocal en français : ${spoken.join(" | ")}`);
      await scan(page, `${T} séance (repos)`, lang);
      // chrono depuis la séance
      await page.evaluate(() => openIntervalTimer(true)); await page.waitForTimeout(400);
      await scan(page, `${T} chrono (séance)`, lang);
      await page.evaluate(() => { try { closeIntervalTimer(); } catch(e){} });

      // ---- Bilan mensuel → PDF ----
      await go(page, "monthly-report.html");
      await page.evaluate(() => openPdfDialog()); await page.waitForTimeout(400);
      await page.locator("#pdf-go").click().catch(() => {});
      for (let i = 0; i < 20 && !(await page.evaluate(() => window.__printed)); i++) await page.waitForTimeout(300);
      check(await page.evaluate(() => window.__printed) > 0, `${T} PDF non lancé`);
      const pdf = await txtOf(page, "#pdf-report");
      check(/\d/.test(pdf), `${T} contenu du PDF vide`);
      check(!/\bNaN\b|undefined/.test(pdf), `${T} PDF : texte cassé`);
      if (lang === "en") check(!/Poids|Séances|Calories moyennes|Meilleures/.test(pdf), `${T} PDF en français : ${pdf.slice(0, 120)}`);
      await page.evaluate(() => document.body.classList.remove("pdf-printing"));
      await scan(page, `${T} bilan mensuel`, lang);

      // ---- Chantiers du 18 déc. (26, 28, 29, 32, 36, 37) : pages qui les affichent ----
      await go(page, "index.html?annee=1"); await page.waitForTimeout(800);
      await scan(page, `${T} ton année`, lang);
      await go(page, "social.html"); await scan(page, `${T} social (envois)`, lang);
      await go(page, "settings.html"); await scan(page, `${T} réglages (pause)`, lang);
      await page.evaluate(() => { localStorage.removeItem("calosport-readiness-skip-w-new"); });
      await go(page, "sport.html?start=1"); await page.waitForTimeout(800);
      await scan(page, `${T} forme du jour`, lang);
      check(!errs.length, `${T} erreurs JS : ${[...new Set(errs)].join(" | ")}`);
      await ctx.close();
    }
  }
  await browser.close();
  console.log(`${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
