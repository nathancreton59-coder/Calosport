// Outils communs à rangement-check.js (chantier 86) : fausse base bien remplie, ouverture d'une page.
const { chromium } = require("playwright");
const fs = require("fs");
const P = require(__dirname + "/personas.js");
const MOCK = fs.readFileSync(__dirname + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(__dirname + "/schema.json", "utf8"));
const BASE = process.env.BASE || "http://localhost:8765/";

function buildDb({ mode = "both", empty = false } = {}){
  const p = P.all().find(x => !x.fresh && x.food && x.sport && x.type === "intensif");
  const db = P.buildDb(p), uid = p.id, now = new Date(), iso = now.toISOString(), key = (d) => d.toLocaleDateString("sv");
  const day = (n, h) => { const d = new Date(now); d.setDate(d.getDate() - n); if (h != null) d.setHours(h, 0, 0, 0); return d; };
  Object.assign(db.profiles[0], { tutorial_done_at: iso, weekly_workout_goal: 4, app_mode: mode, steps_enabled: true, steps_goal: 10000, mood_enabled: true, mood_consent_at: iso, friend_sees: ["workouts", "loads", "records", "level"] });
  if (empty){
    ["meals", "workouts", "exercises", "workout_sets", "weight_logs", "water_logs", "sleep_logs", "body_measurements", "user_supplements", "supplement_logs", "xp_events", "recipes", "recipe_items", "progress_photos"].forEach(t => { db[t] = []; });
    return { db, uid };
  }
  // Aujourd'hui : deux repas notés, une séance prévue de 6 exercices
  db.meals = db.meals.filter(m => key(new Date(m.logged_at)) !== key(now));
  const f = db.food_library.filter(x => !x.user_id).slice(0, 5);
  f.forEach((x, i) => db.meals.push({ id: "m-" + i, user_id: uid, food_library_id: x.id, name: x.name, meal_type: i < 2 ? "petit-dejeuner" : "dejeuner", weight_g: 120, calories: 260, protein_g: 18, carbs_g: 25, fat_g: 8, logged_at: day(0, i < 2 ? 8 : 12).toISOString() }));
  db.workouts = db.workouts.filter(w => w.completed || !w.scheduled_at || key(new Date(w.scheduled_at)) !== key(now));
  db.workouts.push({ id: "w-new", user_id: uid, name: "Haut du corps (force)", workout_type: "musculation", scheduled_at: day(0, 18).toISOString(), created_at: iso, duration_min: 60, completed: false, is_deload: false });
  ["Développé couché haltères incliné", "Tractions", "Développé militaire", "Rowing barre", "Curl biceps", "Extension triceps"].forEach((n, i) =>
    db.exercises.push({ id: "e-" + i, workout_id: "w-new", name: n, sets: 4, reps: 10, weight_kg: 40, position: i, rest_seconds: 90 }));
  db.prepared_meals = [0, 1].map(i => ({ id: "prep-" + i, user_id: uid, name: ["Chili con carne aux haricots rouges", "Poulet curry et riz"][i], name_en: null, source: "aliments", portions_total: 4, portions_left: 3, calories: 520, protein_g: 38, carbs_g: 45, fat_g: 18, weight_g: 350, prepared_on: key(now) }));
  db.recurring_meals = ["Skyr nature", "Flocons d'avoine"].map((n, i) => ({ id: "rec-" + i, user_id: uid, recipe_id: null, food_library_id: null, name: n, weight_g: 150, calories: 90, protein_g: 15, carbs_g: 6, fat_g: 0, meal_type: "gouter", days: [0, 1, 2, 3, 4, 5, 6], created_at: iso }));
  db.step_logs = [0, 1, 2, 3].map(n => ({ id: "st-" + n, user_id: uid, step_date: key(day(n)), steps: 9200 - n * 900, updated_at: iso }));
  db.mood_logs = [0, 1, 2].map(n => ({ id: "mo-" + n, user_id: uid, mood_date: key(day(n)), mood: 4, updated_at: iso }));
  db.self_letters = [{ id: "33333333-0000-4000-8000-000000000002", user_id: uid, body: "Plus tard.", kind: "date", open_on: key(day(-90)), target_kg: null, goal_dir: null, goal_since: null, created_at: day(30).toISOString(), opened_at: null }];
  db.pain_reports = [{ id: "pain-1", user_id: uid, zone: "Épaule droite", intensity: "legere", started_on: key(day(1)), until: key(day(-3)), created_at: day(1).toISOString() }];
  db.strength_goals = []; db.fitness_tests = []; db.food_reports = [];
  return { db, uid };
}

let browser = null, launching = null;
async function open(url, { w = 390, h = w >= 1000 ? 800 : 844, theme = "light", lang, size, mode, empty, errors, dsf = 1, wait = 1500, ctx: given } = {}){
  browser = await (launching = launching || chromium.launch());
  const phone = w < 1000;
  const ctx = given || await browser.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: h }, hasTouch: phone, isMobile: phone, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris", reducedMotion: "reduce", deviceScaleFactor: dsf });
  if (!given){
    const { db } = buildDb({ mode, empty });
    db.profiles.forEach(x => { x.theme_preference = theme; });
    await ctx.addInitScript(({ s, size, theme, lang }) => {
      if (localStorage.getItem("simdb")) return;
      localStorage.setItem("simdb", s); localStorage.setItem("calosport-theme-pref", theme); localStorage.setItem("calosport-theme-resolved", theme);
      localStorage.setItem("calosport-readiness-skip-w-new", "1"); localStorage.setItem("calosport-rest-notif-asked", "1");
      if (size) localStorage.setItem("calosport-text-size", size); if (lang) localStorage.setItem("calosport-lang", lang);
    }, { s: JSON.stringify(db), size, theme, lang });
    await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  }
  const page = await ctx.newPage();
  if (errors) page.on("pageerror", e => errors.push(url + " : " + e.message.slice(0, 150)));
  await page.goto(BASE + url, { waitUntil: "load" });
  await page.waitForTimeout(wait);
  return { ctx, page };
}
const close = async () => { if (browser) await browser.close(); browser = launching = null; };
const height = (page) => page.evaluate(() => document.querySelector(".main").getBoundingClientRect().height / innerHeight);
module.exports = { open, close, height, buildDb, BASE };
