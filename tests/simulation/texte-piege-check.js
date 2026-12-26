// « Texte piégé partout » : chaque champ de texte de chaque table et de chaque réponse sociale contient du code.
// Sur chaque page : onglets, fenêtres et boutons ouverts un à un, champs remplis avec le même texte.
// Rien ne doit s'exécuter, ni se retrouver dans une balise ou dans un « onclick ».
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/texte-piege-check.js [page.html?…] (EN=1 : en anglais)
const { fork } = require("child_process");
const PAGES = ["index.html", "calories.html", "sport.html", "progress.html", "recettes.html", "recettes.html?tab=plan", "recettes.html?tab=courses", "recettes.html?tab=frigo", "social.html", "social.html?tab=defis",
  "settings.html", "calendar.html", "library.html", "objectifs.html", "monthly-report.html", "onboarding.html", "sport.html#seance"];
const CLICKS = +process.env.CLICKS || 160;

// Sort d'un texte HTML, d'un attribut, et d'un texte JavaScript placé dans un « onclick » (y compris si « & » n'est pas protégé)
const BAD = `zq');__hack=2;('"><img src=zqx onerror=__hack=1>&#39;);__hack=3;(&#39;`;

if (!process.argv[2]){
  // Une page par processus (base en mémoire séparée), 4 à la fois
  let i = 0, bad = 0, left = PAGES.length;
  const next = () => {
    const p = PAGES[i++]; if (!p) return;
    const c = fork(__filename, [p]); c.on("exit", code => { if (code) bad++; if (--left) next(); else { console.log(bad ? `${bad} page(s) en échec` : "Tout est OK"); process.exit(bad ? 1 : 0); } });
  };
  for (let k = 0; k < 4; k++) next();
} else run(process.argv[2]).catch(e => { console.log("ÉCHEC", process.argv[2], e.message); process.exit(1); });

function seed(api){
  const { db, RPC, UID, today } = api, schema = require("./schema.json");
  const W = "77777777-7777-4777-8777-777777777777", id = (n) => `${String(n).padStart(8, "0")}-7777-4777-8777-777777777777`;
  const iso = (d) => new Date(today.getTime() + d * 864e5).toISOString(), day = (d) => iso(d).slice(0, 10);
  // Colonnes dont la base limite les valeurs (contraintes CHECK) : on garde une valeur permise
  const ENUM = { meal_type: ["petit-dejeuner", "dejeuner", "gouter", "diner", "collation"], source: ["recette", "repas"], kind: ["repas", "recette"], block_type: ["superset", "circuit"], lightened: ["sets"],
    test: ["pushups", "plank", "run12"], goal_dir: ["down"], stock_unit: ["g"], status: ["accepted"], category: ["plat"] };
  const NUM = { value: 12, sets: 3, reps: 8, position: 0, rest_seconds: 60, block_order: 0, portions_total: 4, portions_left: 3, parts: 2, prep_min: 10, duration_min: 45, quality: 3, amount_ml: 250, amount: 10, stock_pot: 300, stock_qty: 30, stock_dose: 5,
    rounds: 3, rest_between_rounds: 60, set_number: 1, rpe: 8, calories_burned: 200, sleep: 3, energy: 3, soreness: 3, intensity: 2, steps: 5000, target_kg: 120, start_e1rm: 90, unit_g: 30 };
  const BOOL = { done: false, active: true, completed: true, is_warmup: false, no_rest_before: false, is_deload: false, friends_hidden: false };
  const REF = { workout_id: ["workouts"], exercise_id: ["exercises"], recipe_id: ["recipes"], supplement_id: ["user_supplements"], food_library_id: ["food_library"], food_id: ["food_library"], exercise_library_id: ["exercise_library"], block_id: ["workout_blocks"] };
  for (const [t, cols] of Object.entries(schema)){
    if (["profiles", "friendships"].includes(t)) continue;
    db[t] = [0, 1, 2, 3, 4].map(i => {
      const r = {};
      for (const c of cols){
        if (c === "id") r[c] = id(i + 1);
        else if (c === "user_id") r[c] = UID;
        else if (REF[c]) r[c] = id((c === "block_id" ? 0 : i) + 1);
        else if (c in BOOL) r[c] = BOOL[c];
        else if (c === "done_on" || c === "skipped_on" || c === "achieved_at" || c === "opened_at" || c === "handled_at") r[c] = null;
        else if (/_date$|_on$|^taken_at$/.test(c)) r[c] = day(c === "target_date" || c === "end_date" || c === "open_on" ? 20 : -i);
        else if (/_at$|bedtime|wake_time|since$/.test(c)) r[c] = iso(-i);
        else if (c in NUM && !(t === "exercises" && c === "position")) r[c] = NUM[c];
        else if (c === "position") r[c] = i;
        else if (/kcal|calories|_g$|_kg$|per_100g|distance_km|duration_sec/.test(c)) r[c] = 50 + i;
        else if (c in ENUM && !(t === "recipes" && c === "category" && i === 4)) r[c] = ENUM[c][i % ENUM[c].length];
        else r[c] = BAD + i;
      }
      return r;
    });
  }
  db.exercises.forEach(e => { e.workout_id = id(1); e.block_id = null; });
  db.workouts[0].completed = process.argv[2].includes("#seance") ? false : true;
  db.workouts[1].scheduled_at = iso(-1); db.workouts[1].completed = false;
  db.user_supplements.forEach(s => { s.times = ["08:00", BAD]; });
  db.recurring_meals.forEach(r => { r.days = [0, 1, 2, 3, 4, 5, 6]; r.recipe_id = null; });
  db.food_reports.forEach(r => { r.wrong = ["nom"]; });
  db.progress_photos.forEach(p => { p.storage_path = UID + "/" + BAD; });
  const item = (n, k, m) => ({ k, n, g: 100, r: "📝 Autres", m, c: false });
  const list = [item(BAD, BAD, true), item("Riz", "riz"), { k: BAD + 2, n: BAD, g: 10, r: BAD, c: true }, { k: "z", n: BAD, pc: 3, r: "🥫 Épicerie", c: false }];
  const rec = id(2), meal = (x) => ({ id: x, portions: 1 + BAD });   // plan de la semaine : une recette Calosport, une perso, une inconnue
  const slots = { "petit-dej": meal(rec), dejeuner: meal(rec), collation: meal(BAD), diner: meal(rec) };
  db.meal_plans = [{ user_id: UID, plan: { start: day(0), days: [0, 1, 2, 3, 4, 5, 6].map(() => slots) }, shopping: list, updated_at: iso(0) }];
  Object.assign(db.profiles[0], { full_name: BAD, username: "test", goal: "seche", sex: "homme", age: 30, activity_level: "modere", height_cm: 178, weight_kg: 80, target_weight_kg: 75, calorie_goal: 2200, protein_goal_g: 150, carbs_goal_g: 250, fat_goal_g: 70,
    water_goal_ml: 2000, sleep_goal_hours: 8, weekly_workout_goal: 3, xp_total: 500, notifications_enabled: true, app_mode: "both", lang: "fr", diet_prefs: [], calorie_cycling: false, steps_enabled: true, steps_goal: 8000, mood_enabled: true, mood_consent_at: iso(-3),
    friend_sees: ["workouts", "loads", "records", "level"], pause_periods: [{ start: day(-9), end: day(-8) }, { start: BAD, end: BAD }, { start: "0", end: "zz" + BAD }], created_at: iso(-500), onboarding_completed: !process.argv[2].includes("onboarding") });
  // Réponses des fonctions sociales : tout ce qui vient d'une autre personne
  const person = { id: W, user_id: W, friend_id: W, username: BAD, full_name: BAD, name: BAD, xp_total: 10, weekly_xp: 10, xp: 10 };
  const payload = { days: [{ name: BAD, type: BAD, duration: 40, exercises: [{ name: BAD, muscle: BAD, rest: 60, sets: [{ reps: 5, kg: 50 }] }] }] };
  const recipe = { name_en: BAD, category: "plat", parts: 2, prep_min: 5, steps: BAD, steps_en: BAD, items: [{ name: BAD, weight_g: 10, calories: 10, protein_g: 1, carbs_g: 1, fat_g: 1 }] };
  const team = (mode, st, n) => ({ id: id(n), mode, title: BAD, metric: "xp", start_date: day(-2), end_date: day(3), goal: mode === "group" ? 100 : null, planned: 4, is_creator: false, creator_name: BAD, my_status: st, my_team: 1, accepted_count: 2, invited_count: 1, strangers: 1, final: false,
    summary: st === "accepted" ? { valid: true, total: 10, goal: 100, n: 2, value1: 1, value2: 2, average: false, winner: 2 } : null,
    people: st === "accepted" ? [{ is_me: true, team: 1, status: "accepted", name: BAD, score: 5 }, { is_me: false, team: 2, status: "accepted", name: BAD, score: 5 }, { is_me: false, team: 2, status: "invited", name: BAD, score: null }] : null });
  Object.assign(RPC, {
    search_users_by_username: [{ ...person, id: id(88) }],
    get_friends_list: [["pending", true], ["pending", false], ["accepted", false], ["accepted", false]].map(([status, inc], i) => ({ ...person, friend_id: id(20 + i), friendship_id: id(30 + i), status, is_incoming_request: inc, created_at: iso(-9) })),
    get_friends_weekly_xp: [person], get_friends_streaks: [{ user_id: id(22), weeks: 3 }], get_friend_preview: { username: BAD, full_name: BAD, xp_total: 10, week_streak: 2 },
    get_feed: [0, 1].map(i => ({ ...person, user_id: i ? UID : W, workout_id: id(i + 1), scheduled_at: iso(0), duration_min: 40, calories_burned: 100, muscle_groups: BAD, exercise_names: BAD, volume_kg: 100, records_count: 1, reactions_count: 1, my_reaction: false, comments_count: 1 })),
    get_workout_comments: [{ ...person, body: BAD, created_at: iso(0) }, { ...person, user_id: UID, body: BAD, created_at: iso(0) }],
    get_shared_workouts: ["workout", "program"].map((kind, i) => ({ id: id(40 + i), kind, title: BAD, sender_name: BAD, with_weights: true, created_at: iso(0), copied_at: null, payload })),
    get_shared_recipes: [{ id: id(50), title: BAD, sender_name: BAD, created_at: iso(0), copied_at: null, payload: recipe }],
    get_my_challenges: ["accepted", "invited"].map((s, i) => ({ id: id(60 + i), title: BAD, metric: "xp", start_date: day(-2), end_date: day(i ? 3 : -1), creator_id: i ? W : UID, creator_name: BAD, my_status: s, accepted_count: 2, invited_count: 1 })),
    get_challenge_scores: [{ ...person, status: "accepted", score: 5 }, { ...person, user_id: UID, status: "accepted", score: 4 }, { ...person, user_id: null, status: "invited", score: null }],
    get_my_team_challenges: [team("duo", "accepted", 70), team("group", "accepted", 71), team("duo", "invited", 72), team("group", "invited", 73)],
    duo_state: { session: { id: id(80), status: "active", is_host: true, partner_name: BAD, started_at: iso(0), ends_at: iso(1), ended_at: null, ended_by_partner: false, my_count: 1, partner_sets: [{ exercise: BAD, set_number: 1, is_warmup: false, weight_kg: 50, reps: 5, at: iso(0) }] }, invites: [{ id: id(81), from_name: BAD, expires_at: iso(1) }] },
    get_shopping_share: process.argv[2].includes("tab=courses") ? { share: { id: id(90), role: "owner", items: list, version: 1, owner_name: BAD, members: [{ id: W, name: BAD, status: "accepted" }, { id: id(91), name: BAD, status: "invited" }], others: 1 }, invitations: [{ share_id: id(92), owner_name: BAD, count: 3 }] }
      : { share: null, invitations: [{ share_id: id(92), owner_name: BAD, count: 3 }] },
    get_cheers: { today: day(0), received: [{ id: id(95), friend_id: id(22), name: BAD, phrase: "bravo", created_at: iso(0), seen: false }, { id: id(96), friend_id: id(23), name: BAD, phrase: BAD, created_at: iso(0), seen: false }], sent: [] },
    get_blocked_users: [{ user_id: W, name: BAD, username: BAD, blocked_at: iso(0) }], my_friend_code: "ABCDEFGH", get_monthly_challenge_count: 12,
  });
}

async function run(target){
  const { chromium } = require("playwright"), api = require("./fake-api");
  seed(api);
  const browser = await chromium.launch(), page0 = target.split("#")[0], live = target.includes("#seance"), T0 = Date.now();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  let loaded = false;
  await ctx.route(/.*/, r => {
    const req = r.request(), u = req.url();
    if (u.startsWith(api.SB)) return api.api(r);
    if (u.includes("openfoodfacts")) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ status: 1, product: { product_name: BAD, nutriments: { "energy-kcal_100g": BAD, proteins_100g: BAD } } }) });
    if (!u.startsWith(api.BASE)) return r.abort();
    if (loaded && req.isNavigationRequest()) return r.fulfill({ status: 204 });   // « rien à afficher » : on reste sur la page testée
    return r.continue();
  });
  await ctx.addInitScript(([s, uid, en]) => {
    localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", s); localStorage.setItem("calosport-entry-ok", uid); if (en) localStorage.setItem("calosport-lang", "en");
    // Tout ce qui est ajouté à la page est inspecté, même si c'est retiré aussitôt
    window.__bad = new Map(); window.__texts = 0;
    const look = (e) => {
      if (e.nodeType === 3){ if (e.data.includes("zq'")) window.__texts++; return; }
      if (e.nodeType !== 1) return;
      if (e.tagName === "IMG" && e.getAttribute("src") === "zqx") window.__bad.set("BALISE dans <" + (e.parentElement ? e.parentElement.tagName + "." + e.parentElement.className + "#" + e.parentElement.id : "?") + ">", 1);
      for (const a of e.attributes) if ((/^on/.test(a.name) && a.value.includes("zq")) || (/^(href|src|action)$/.test(a.name) && /^\s*javascript:/i.test(a.value))) window.__bad.set("ATTRIBUT " + a.name + " : " + a.value.slice(0, 60), 1);
      e.childNodes.forEach(look);
    };
    new MutationObserver(l => l.forEach(m => m.type === "attributes" ? look(m.target) : m.addedNodes.forEach(look))).observe(document, { childList: true, subtree: true, attributes: true });
  }, [JSON.stringify(api.session(36000)), api.UID, process.env.EN === "1"]);
  const page = await ctx.newPage(), errs = new Set();
  page.on("pageerror", e => errs.add(e.message.slice(0, 160))); page.on("dialog", d => d.accept(BAD).catch(() => {}));
  await page.goto(api.BASE + page0); await page.waitForTimeout(2500); loaded = true;
  if (live){ await page.evaluate(() => { launchLiveSession(); }); await page.waitForTimeout(800); }
  let clicks = 0;
  const found = new Set();
  for (; clicks < CLICKS && Date.now() - T0 < 50000; clicks++){
    const more = await page.evaluate(([BAD]) => {
      const done = window.__done = window.__done || new Set();
      document.querySelectorAll("details:not([open])").forEach(d => { d.open = true; });
      document.querySelectorAll("input,textarea").forEach(i => { if (!i.offsetParent || i.dataset.zq || i.readOnly) return; i.dataset.zq = 1;
        if (/^(text|search|)$/.test(i.getAttribute("type") || "") || i.tagName === "TEXTAREA"){ i.value = BAD; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); } });
      const key = e => (e.id || "") + "|" + (e.getAttribute("onclick") || "").replace(/[0-9a-f-]{36}|\d+/g, "#") + "|" + e.className + "|" + (e.textContent || "").trim().replace(/\d+/g, "#").slice(0, 40);
      const el = [...document.querySelectorAll("button,[onclick],[role=button],select,label.sh-check,.exo-item")].reverse().find(e => e.offsetParent && !e.disabled && !done.has(key(e)) && !/d[ée]connect|logout/i.test(e.textContent + (e.getAttribute("onclick") || "")));
      if (!el) return false;
      done.add(key(el)); try { el.click(); } catch (e) {}
      return true;
    }, [BAD]).catch(() => true);
    await page.waitForTimeout(90);
    if (!more){ await page.waitForTimeout(400); if (clicks > 5 && !(await page.evaluate(() => window.__again = !window.__again).catch(() => false))) break; }
  }
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => ({ hack: window.__hack || 0, bad: [...window.__bad.keys()], texts: window.__texts }));
  r.bad.forEach(b => found.add(b));
  const ok = !r.hack && !found.size;
  console.log(`${ok ? "OK   " : "ÉCHEC"} ${target} : ${clicks} boutons, texte piégé affiché ${r.texts} fois${r.hack ? ", CODE EXÉCUTÉ (" + r.hack + ")" : ""}`);
  found.forEach(b => console.log("        " + b));
  if (process.env.ERRS) errs.forEach(e => console.log("        erreur JS : " + e));
  await browser.close(); process.exit(ok ? 0 : 1);
}
