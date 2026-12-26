// Reel Instagram : ouvre le VRAI code de Calosport avec une fausse base (personne inventée), à une date fixe.
// Aucune donnée réelle : tout est écrit ici. Serveur local attendu sur le port 8765 (racine du dépôt).
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, RPC } = require("../../tests/simulation/fake-api");
const DAY = 86400000;
const NOW = new Date(["match", "oubli", "vol", "pixel"].includes(process.env.REEL) ? "2027-01-19T18:10:00+01:00" : "2027-01-19T19:12:00+01:00");           // mardi soir, heure du dîner
let seq = 0; const uid = p => `${p}0000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const at = (days, h, m = 0) => { const d = new Date(NOW.getTime() - days * DAY); return new Date(`${d.toISOString().slice(0, 10)}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+01:00`).toISOString(); };

Object.assign(db.profiles[0], { username: "alex", full_name: "Alex", calorie_goal: 2300, protein_goal_g: 140, carbs_goal_g: 270, fat_goal_g: 73, water_goal_ml: 2000,
  app_mode: "both", lang: "fr", diet_prefs: [], calorie_cycling: false, pause_periods: [], xp_total: 640, weekly_workout_goal: 4, weight_kg: 74, target_weight_kg: null,
  health_consent_at: "2026-10-01T00:00:00Z", tutorial_done_at: "2026-10-01T00:00:00Z", created_at: "2026-10-01T00:00:00Z", goal: "maintien", activity_level: "modere" });

// Repas du jour (valeurs des recettes Calosport et aliments courants, kcal = 4P + 4G + 9L à peu près)
const meal = (d, h, m, type, name, calories, p, g, l) => db.meals.push({ id: uid("a"), user_id: UID, name, meal_type: type, calories, protein_g: p, carbs_g: g, fat_g: l, logged_at: at(d, h, m), weight_g: null, food_library_id: null });
db.meals = [];
meal(0, 7, 40, "petit-dejeuner", "Porridge banane et beurre de cacahuète (1 part)", 583, 23, 85, 18);
meal(0, 12, 35, "dejeuner", "Poulet curry et riz basmati (1 part)", 622, 45, 74, 16);
meal(0, 16, 30, "collation", "Bowl skyr, fruits rouges et amandes (1 part)", 317, 30, 31, 8);
db.water_logs = [500, 500, 250, 250].map((ml, i) => ({ id: uid("b"), user_id: UID, amount_ml: ml, logged_at: at(0, 8 + i * 3) }));

// Séances : même programme depuis 3 semaines, charges en légère hausse
db.exercise_library = [["Développé couché", "Pectoraux", "Barre"], ["Tirage vertical", "Dos", "Machine"], ["Développé militaire", "Épaules", "Barre"], ["Squat", "Jambes", "Barre"], ["Curl biceps", "Biceps", "Haltères"], ["Extension triceps", "Triceps", "Poulie"], ["Gainage", "Abdominaux", "Poids du corps"]]
  .map(([name, muscle_group, equipment]) => ({ id: uid("c"), user_id: null, name, muscle_group, equipment, created_at: at(200, 8) }));
const lib = n => db.exercise_library.find(x => x.name === n).id;
db.workouts = []; db.exercises = []; db.workout_sets = [];
function seance(d, h, name, list, completed = true){
  const w = { id: uid("d"), user_id: UID, name, workout_type: "musculation", duration_min: 55, calories_burned: completed ? 320 : null, scheduled_at: at(d, h, 30), created_at: at(d + 1, 9), completed, is_deload: false, notes: null };
  db.workouts.push(w);
  list.forEach(([n, kg, reps, sets], i) => { const e = { id: uid("e"), workout_id: w.id, name: n, sets, reps, position: i, done: completed, exercise_library_id: lib(n), rest_seconds: 90, block_id: null, block_order: null }; db.exercises.push(e);
    for (let s = 1; s <= sets; s++) db.workout_sets.push({ id: uid("f"), exercise_id: e.id, set_number: s, weight_kg: kg, reps, completed, completed_at: completed ? at(d, h, 32 + s) : null, is_warmup: false, rpe: null, no_rest_before: false, distance_km: null, duration_sec: null }); });
  return w;
}
const LEST = process.env.REEL === "karaoke" ? -20 : 0; // karaoké : record à 70 kg, soit 25 de chaque côté comme dans la chanson
for (const [d, k] of [[20, 0], [13, 1], [6, 2]]){
  seance(d, 18, "Haut du corps", [["Développé couché", 62.5 + 2.5 * k, k === 2 ? 12 : 10, 4], ["Tirage vertical", 50 + 2.5 * k, 10, 4], ["Développé militaire", 35 + k, 10, 3], ["Curl biceps", 12, 12, 3]]);
  if (d !== 6) seance(d - 2, 18, "Jambes", [["Squat", LEST + 80 + 2.5 * k, 8, 4], ["Gainage", null, 1, 3]]);
}
seance(1, 18, "Jambes", [["Squat", LEST + 87.5, 8, 5], ["Gainage", null, 1, 3]]);
seance(3, 18, "Dos et bras", [["Tirage vertical", 55, 10, 6], ["Curl biceps", 14, 12, 4], ["Extension triceps", 25, 12, 4]]);
const TODAY = process.env.REEL === "karaoke" ? seance(0, 19, "Jambes", [["Squat", 70, 8, 4], ["Gainage", null, 1, 3]], false) : process.env.REEL === "disques" ? seance(0, 19, "Jambes", [["Squat", 87.5, 8, 4], ["Gainage", null, 1, 3]], false) : process.env.REEL === "squats" ? seance(0, 19, "Jambes", [["Squat", 40, 10, 3], ["Gainage", null, 1, 3]], false) : seance(0, ["match", "oubli", "vol", "pixel"].includes(process.env.REEL) ? 18 : 19, "Haut du corps", [["sport", "dico"].includes(process.env.REEL) ? ["Développé couché", 67.5, 12, 4] : ["Développé couché", 70, 8, 4], ["Tirage vertical", 57.5, 10, 4], ["Développé militaire", 38, 10, 3]], false);

function session(){
  const s = Math.floor(NOW.getTime() / 1000), e = 86400 * 30;
  return { access_token: "tok.demo", refresh_token: "ref", token_type: "bearer", expires_in: e, expires_at: s + e,
    user: { id: UID, aud: "authenticated", role: "authenticated", email: "demo@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-10-01T00:00:00Z" } };
}
async function open(url, { w = 390, h = 720, dsf = 3 } = {}){
  const browser = await chromium.launch({ args: ["--lang=fr-FR"], env: { ...process.env, LANG: "fr_FR.UTF-8", LANGUAGE: "fr" } });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block", hasTouch: false });
  await ctx.route(SB + "/**", api);
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  await ctx.addInitScript(([k, s]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", "fr"); localStorage.setItem("calosport-theme-pref", "light"); localStorage.setItem("calosport-theme-resolved", "light"); localStorage.setItem("calosport-rest-notif-asked", "1"); },
    ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session())]);
  const page = await ctx.newPage();
  page.on("pageerror", e => console.log("ERREUR PAGE", e.message));
  await page.clock.install({ time: NOW });
  await page.goto(BASE + url); await page.waitForTimeout(3500);
  await page.evaluate(() => document.fonts.ready);
  return { browser, page };
}
module.exports = { open, db, NOW, TODAY, RPC };
