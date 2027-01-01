// Aperçu : fausse base remplie d'exemples (aucune personne réelle). Tout reste dans ce navigateur.
(function(){
  "use strict";
  const UID = "11111111-1111-4111-8111-111111111111", D = 864e5;
  const q = new URLSearchParams(location.search), get = (k) => { try { return localStorage.getItem(k); } catch (e){ return null; } }, set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e){} };
  const day = n => new Date(Date.now() + n * D).toISOString();
  const S = window.__APERCU = {
    off:     { launched: false, active: true },
    free:    { launched: true, active: false, source: null, trial_used: false, cancel: false, billing: false },
    full:    { launched: true, active: false, source: null, trial_used: false, cancel: false, billing: false, swap_on: null, picks: ["porridge-banane", "pancakes-proteines", "overnight-oats", "poulet-curry", "chili", "wraps-poulet", "dahl", "poelee-dinde", "saumon-patate-douce", "energy-balls", "fromage-blanc-cacao", "banana-bread"] },
    trial:   { launched: true, active: true, source: "trial", until: day(11.5), trial_until: day(11.5), trial_used: true, cancel: false, billing: false },
    sub:     { launched: true, active: true, source: "sub", plan: "year", status: "active", until: day(363), trial_used: true, cancel: false, billing: true, bought: day(-2), withdraw: true, withdrawn: false },
    life:    { launched: true, active: true, source: "life", until: null, trial_used: true, cancel: false, billing: true, bought: day(-40), withdraw: false, withdrawn: false },
    founder: { launched: true, active: true, source: "founder", until: null, trial_used: false, cancel: false, billing: false },
  };
  function build(){
    const at = (n, h = 12) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
    const key = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString("sv"); };
    const id = () => crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => (Math.random() * 16 | 0).toString(16));
    const db = { food_library: __FOODS__.map(f => ({ ...f, user_id: null })), exercise_library: __EX__.map(e => ({ ...e, user_id: null })) };
    db.__session = { id: UID, email: "camille@exemple.fr", created_at: day(-60), user_metadata: { full_name: "Camille" }, app_metadata: { provider: "email" }, identities: [{ provider: "email" }] };
    db.profiles = [{ id: UID, full_name: "Camille", username: "camille", onboarding_completed: true, health_consent_at: day(-60), terms_accepted_at: day(-60), tutorial_done_at: day(-60), created_at: day(-60), updated_at: day(-1),
      weight_unit: "kg", energy_unit: "kcal", distance_unit: "km", theme_preference: get("calosport-theme-resolved") || "light", calorie_goal: 2300, protein_goal_g: 150, carbs_goal_g: 260, fat_goal_g: 70, water_goal_ml: 2200, sleep_goal_hours: 8,
      weekly_workout_goal: 4, weight_kg: 74, target_weight_kg: 71, height_cm: 178, sex: "homme", age: 31, goal: "seche", activity_level: "modere", calorie_cycling: true, app_mode: "both", notif_settings: {}, xp_total: 1840, lang: "fr", goal_auto_adjusted_at: day(-5) }];
    for (const t of ["meals", "water_logs", "sleep_logs", "weight_logs", "progress_photos", "recipes", "recipe_items", "workouts", "exercises", "workout_sets", "workout_blocks", "xp_events", "body_measurements", "favorite_meals", "favorite_exercises"]) db[t] = [];
    const M = [["Porridge", "petit-dejeuner", 420, 12, 9], ["Poulet riz", "dejeuner", 720, 46, 13], ["Saumon légumes", "diner", 640, 38, 20], ["Yaourt", "gouter", 180, 9, 17]];
    const hour = new Date().getHours();
    for (let n = 0; n < 60; n++) for (const [name, type, k, p, h] of M){
      if (n === 0 && (h > hour || type === "diner")) continue; const we = [0, 6].includes(new Date(at(n)).getDay()) ? 1.4 : 1;
      db.meals.push({ id: id(), user_id: UID, name, meal_type: type, calories: Math.round(k * we + n % 4 * 10), protein_g: p, carbs_g: 50, fat_g: 15, weight_g: 300, logged_at: at(n, h) });
    }
    for (let n = 0; n < 60; n++){
      if (n % 2 === 0) db.weight_logs.push({ id: id(), user_id: UID, weight_kg: +(74 + n * 0.045 + (n % 3) * 0.1).toFixed(1), logged_at: at(n, 7) });
      if (n % 3) db.sleep_logs.push({ id: id(), user_id: UID, sleep_date: key(n), duration_min: 380 + n % 5 * 10, bedtime: "23:30", wake_time: "06:10" });
      db.water_logs.push({ id: id(), user_id: UID, amount_ml: 1400, logged_at: at(n, 9) });
    }
    const EX = ["Développé couché", "Tirage vertical", "Squat", "Développé militaire"].map(n => db.exercise_library.find(e => e.name === n) || db.exercise_library.find(e => e.name.startsWith(n))).filter(Boolean);
    const workout = (n, done, name = "Haut du corps") => {
      const w = { id: id(), user_id: UID, name, scheduled_at: at(n, 18), completed: done, created_at: at(n, 18), duration_min: done ? 55 : null, is_deload: false }; db.workouts.push(w);
      EX.forEach((e, i) => { const x = { id: id(), workout_id: w.id, name: e.name, position: i, sets: 3, reps: 10, rest_seconds: 90, exercise_library_id: e.id }; db.exercises.push(x);
        for (let s = 0; s < 3; s++) db.workout_sets.push({ id: id(), exercise_id: x.id, set_number: s + 1, weight_kg: done ? 60 - Math.floor(n / 9) * 2.5 + i * 5 : null, reps: done ? 10 - s : null, is_warmup: false, completed: done, created_at: at(n, 18) }); });
    };
    for (let n = 2; n < 58; n += 3) workout(n, true);
    workout(0, false);
    [6, 3, -2, -5, -7, -9].forEach((n, i) => workout(n, false, "Prog. Muscle — Séance " + (i + 1)));   // deux séances ratées, quatre à venir
    for (let i = 0; i < 5; i++) db.recipes.push({ id: id(), user_id: UID, name: ["Porridge banane", "Poulet riz brocoli", "Wrap thon", "Bowl saumon", "Omelette"][i], kind: "repas", created_at: at(i) });
    const f = db.food_library.slice(0, 3); db.recipes.forEach(r => f.forEach(x => db.recipe_items.push({ id: id(), recipe_id: r.id, food_library_id: x.id, food_name: x.name, weight_g: 100, calories: x.calories_per_100g, protein_g: x.protein_per_100g, carbs_g: x.carbs_per_100g, fat_g: x.fat_per_100g })));
    db.__friends = [{ friend_id: id(), username: "sam", full_name: "Sam", status: "accepted", xp_total: 900, weekly_xp: 120 }];
    return db;
  }
  let db = null; try { db = JSON.parse(get("simdb")); } catch (e){}
  const want = q.get("apercu"), fresh = !db || !db.__apercu || q.get("neuf");
  if (fresh) db = Object.assign(build(), { __apercu: "founder" });
  if (S[want]){ db.__apercu = want; db.__plus = null; }
  if (fresh || S[want]) set("simdb", JSON.stringify(db));
  if (q.get("theme")){ set("calosport-theme-pref", q.get("theme")); set("calosport-theme-resolved", q.get("theme")); db.profiles[0].theme_preference = q.get("theme"); set("simdb", JSON.stringify(db)); }
  if (q.get("langue")) set("calosport-lang", q.get("langue"));
  // Même état connu d'avance que dans la vraie appli après une première visite
  set("sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify({ access_token: "apercu", expires_at: Math.round(Date.now() / 1000) + 9e6, user: db.__session })); set("calosport-entry-ok", UID);
  set("calosport-consent-ok-" + UID, "1"); set("calosport-install-later", JSON.stringify({ n: 9, at: Date.now() }));
  set("calosport-plus-" + UID, JSON.stringify({ s: db.__plus || S[db.__apercu] || S.founder, at: Date.now() }));
  for (const k of ["apercu", "theme", "langue", "neuf"]) q.delete(k);
  try { history.replaceState(null, "", location.pathname + (q.size ? "?" + q : "") + location.hash); } catch (e){}
  // Le menu de l'aperçu, au-dessus du téléphone, suit la formule en cours
  const tell = () => { try { const d = JSON.parse(get("simdb")); parent.postMessage({ apercu: d.__plus ? (d.__plus.source || ((d.__plus.picks || []).length > 11 ? "full" : "free")) : d.__apercu }, "*"); } catch (e){} };
  window.__apercuTell = tell; tell();
})();
