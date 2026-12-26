// Nouveautés du 17 déc. HORS LIGNE (téléphone, français puis anglais) : vrai supabase.js + offline.js, fausse API interceptée.
// Plat préparé mangé, repas habituel, ajout rapide, idée de protéines, échauffement + série validée en séance, chrono ;
// puis retour du réseau : tout est envoyé une seule fois. Le début (fausse API) est repris de offline-check.js.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/nouveautes-offline-check.js
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:8765/";
const SB = "https://chudgiyvesnjftggbpyx.supabase.co";
const UID = "11111111-1111-4111-8111-111111111111";
const today = new Date(); today.setHours(10, 0, 0, 0);
const db = {
  profiles: [{ id: UID, username: "test", onboarding_completed: true, health_consent_at: "2026-12-01T00:00:00Z", tutorial_done_at: "2026-12-01T00:00:00Z",
    weight_unit: "kg", energy_unit: "kcal", distance_unit: "km", theme_preference: "light", daily_calorie_goal: 2200, protein_goal_g: 150, carbs_goal_g: 250, fat_goal_g: 70,
    weekly_workout_goal: 3, weight_kg: 75, height_cm: 178, sex: "male", birth_date: "1995-01-01", goal: "maintain", activity_level: "moderate", notif_settings: {}, calorie_goal: 2200, calorie_cycling: true, diet_prefs: ["lactose"] }],
  workouts: [{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", user_id: UID, name: "Pecs", scheduled_at: new Date(today.getTime() - 4 * 864e5).toISOString(), completed: true, created_at: new Date(today.getTime() - 4 * 864e5).toISOString(), is_deload: false },
    { id: "22222222-2222-4222-8222-222222222222", user_id: UID, name: "Pecs du jour", scheduled_at: today.toISOString(), completed: false, created_at: today.toISOString(), is_deload: false }],
  exercises: [{ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", workout_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: "Développé couché", sets: 3, reps: 10, rest_seconds: 60, position: 0, exercise_library_id: null },
    { id: "33333333-3333-4333-8333-333333333333", workout_id: "22222222-2222-4222-8222-222222222222", name: "Développé couché", sets: 3, reps: 10, rest_seconds: 15, position: 0, exercise_library_id: null, weight_kg: 100 }],
  workout_sets: [1, 2, 3].map(n => ({ id: "aaaaaaa" + n + "-aaaa-4aaa-8aaa-aaaaaaaaaaaa", exercise_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", set_number: n, weight_kg: 80, reps: 10, completed: true, is_warmup: false })),
  workout_blocks: [],
  meals: [{ id: "66666666-6666-4666-8666-666666666666", user_id: UID, name: "Pain blanc", meal_type: "petit-dejeuner", calories: 300, protein_g: 8, carbs_g: 60, fat_g: 2, logged_at: new Date(today.getTime() - 3600e3).toISOString(), food_library_id: null, weight_g: 100 }],
  prepared_meals: [{ id: "77777777-7777-4777-8777-777777777777", user_id: UID, name: "Chili con carne", name_en: "Chili", source: "aliments", portions_total: 4, portions_left: 4, calories: 520, protein_g: 38, carbs_g: 45, fat_g: 18, weight_g: 350, prepared_on: new Date().toISOString().slice(0, 10), created_at: new Date().toISOString() }],
  recurring_meals: ["petit-dejeuner", "dejeuner", "collation", "diner"].map((t, i) => ({ id: "8888888" + i + "-8888-4888-8888-888888888888", user_id: UID, recipe_id: null, food_library_id: null, name: "Skyr nature", weight_g: 150, calories: 90, protein_g: 15, carbs_g: 6, fat_g: 0.3, meal_type: t, days: [0, 1, 2, 3, 4, 5, 6], done_on: null, skipped_on: null, created_at: "2026-12-01T00:00:00Z" })), water_logs: [], weight_logs: [], xp_events: [],
  food_library: [{ id: "44444444-4444-4444-8444-444444444444", user_id: null, name: "Riz blanc cuit", calories_per_100g: 130, protein_per_100g: 2.7, carbs_per_100g: 28, fat_per_100g: 0.3 },
    { id: "99999999-9999-4999-8999-999999999999", user_id: null, name: "Blanc de poulet cuit", calories_per_100g: 120, protein_per_100g: 23, carbs_per_100g: 0, fat_per_100g: 2, unit_label: null, unit_g: null }],
  exercise_library: [{ id: "55555555-5555-4555-8555-555555555555", name: "Développé couché", muscle_group: "Pectoraux" }],
};
const writes = [];
let dropNextMealResponse = false, lastMealPostUrl = "";
const singular = (t) => t.replace(/ies$/, "y").replace(/s$/, "");
function match(row, params){
  for (const [k, v] of params){
    if (k.includes(".")) continue; // filtre sur une table liée : ignoré (une seule personne dans cette fausse base)
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k) || k.startsWith("or") && k === "or") continue;
    const m = String(v).match(/^(not\.)?(eq|neq|gt|gte|lt|lte|in|is|ilike|like)\.(.*)$/); if (!m) continue;
    const [, neg, op, raw] = m; const val = row[k]; let ok = true;
    const c = (a, b) => { const na = +a, nb = +b; if (!isNaN(na) && !isNaN(nb) && typeof a !== "string") return na - nb; const da = Date.parse(a), d2 = Date.parse(b); if (!isNaN(da) && !isNaN(d2)) return da - d2; return a < b ? -1 : a > b ? 1 : 0; };
    if (op === "eq") ok = String(val) === raw; else if (op === "neq") ok = String(val) !== raw;
    else if (op === "is") ok = raw === "null" ? val == null : String(val) === raw;
    else if (op === "in") ok = raw.replace(/^\(|\)$/g, "").split(",").map(x => x.replace(/"/g, "")).includes(String(val));
    else if (op === "ilike" || op === "like") ok = true;
    else if (val == null) ok = false; else { const r = c(val, raw); ok = op === "gt" ? r > 0 : op === "gte" ? r >= 0 : op === "lt" ? r < 0 : r <= 0; }
    if (neg) ok = !ok; if (!ok) return false;
  }
  return true;
}
function embed(table, rows, select){
  if (!select) return rows;
  const embeds = [...select.matchAll(/(?:(\w+):)?(\w+)(?:!\w+)?\(/g)].map(m => ({ alias: m[1] || m[2], t: m[2] }));
  return rows.map(r => { const o = { ...r }; for (const e of embeds){ if (!db[e.t]) continue;
    if (r[singular(e.t) + "_id"] !== undefined) o[e.alias] = db[e.t].find(x => x.id === r[singular(e.t) + "_id"]) || null;
    else o[e.alias] = db[e.t].filter(x => x[singular(table) + "_id"] === r.id); }
    if (o.exercises && !Array.isArray(o.exercises) && /workouts/.test(select)) o.exercises = { ...o.exercises, workouts: db.workouts.find(w => w.id === o.exercises.workout_id) || null };
    return o; });
}
async function api(route){
  const req = route.request(); const u = new URL(req.url()); const method = req.method();
  const json = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range", ...headers }, body: body === null ? "" : JSON.stringify(body) });
  if (method === "OPTIONS") return json(null, 200);
  if (u.pathname.startsWith("/auth/v1/")){
    if (u.pathname.endsWith("/token")) return json(session(3600));
    if (u.pathname.endsWith("/user")) return json(session(3600).user);
    return json({});
  }
  const m = u.pathname.match(/^\/rest\/v1\/(rpc\/)?(\w+)$/); if (!m) return json([]);
  if (m[1]){ if (method === "POST") writes.push({ method: "RPC", table: m[2] }); return json(m[2] === "award_xp" ? true : []); }
  const t = m[2]; db[t] = db[t] || []; const P = u.searchParams; const accept = req.headers()["accept"] || ""; const prefer = req.headers()["prefer"] || "";
  if (method === "GET" || method === "HEAD"){
    let rows = db[t].filter(r => match(r, P)); if (P.get("limit")) rows = rows.slice(0, +P.get("limit"));
    rows = embed(t, rows, P.get("select"));
    const range = { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` };
    if (/pgrst\.object/.test(accept)){ if (rows.length !== 1) return json({ code: "PGRST116", message: "0 rows" }, 406); return json(rows[0], 200, range); }
    return json(method === "HEAD" ? null : rows, 200, range);
  }
  if (method === "POST"){
    if (t === "meals") lastMealPostUrl = req.url();
    const body = JSON.parse(req.postData() || "[]"); const arr = Array.isArray(body) ? body : [body]; const out = [];
    for (const r of arr){ const row = { id: r.id || require("crypto").randomUUID(), ...r };
      if (db[t].some(x => x.id === row.id)){ if (/ignore-duplicates/.test(prefer)) continue; return json({ code: "23505", message: "duplicate key" }, 409); }
      db[t].push(row); out.push(row); writes.push({ method, table: t, id: row.id }); }
    if (t === "meals" && dropNextMealResponse){ dropNextMealResponse = false; return route.abort("failed"); }
    return /return=representation/.test(prefer) ? json(/pgrst\.object/.test(accept) ? out[0] : out, 201) : json(null, 201);
  }
  if (method === "PATCH"){ const patch = JSON.parse(req.postData() || "{}"); const hit = db[t].filter(r => match(r, P)); hit.forEach(r => Object.assign(r, patch)); writes.push({ method, table: t, n: hit.length }); return /return=representation/.test(prefer) ? json(hit) : json(null, 204); }
  if (method === "DELETE"){ const before = db[t].length; db[t] = db[t].filter(r => !match(r, P)); writes.push({ method, table: t, n: before - db[t].length }); return json(null, 204); }
  return json([]);
}
function session(expIn){
  const now = Math.floor(Date.now() / 1000);
  return { access_token: "tok." + now, refresh_token: "ref", token_type: "bearer", expires_in: expIn, expires_at: now + expIn,
    user: { id: UID, aud: "authenticated", role: "authenticated", email: "test@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };

}
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  for (const lang of ["fr", "en"]){
    const errors = [];
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "fr-FR", timezoneId: "Europe/Paris" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, lang]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-voice-coach", "1"); localStorage.setItem("calosport-readiness-skip-22222222-2222-4222-8222-222222222222", "1");
      window.__spoken = []; try { speechSynthesis.speak = u => window.__spoken.push(u.text); } catch(e){} }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(page.url().split("/").pop() + " : " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|ERR_INTERNET|Failed to fetch|net::|Hors ligne : envoi/.test(m.text())) errors.push(page.url().split("/").pop() + " : " + m.text()); });
    page.on("dialog", d => d.accept().catch(() => {}));
    const T = "[" + lang + "]";
    const closeDlg = () => page.locator("dialog.app-dialog[open] button.ok").click({ timeout: 1200 }).catch(() => {});
    const n0 = { meals: db.meals.length, sets: db.workout_sets.length };
    db.meals.forEach(m => { if (m.id !== "66666666-6666-4666-8666-666666666666") m.logged_at = "2026-11-01T10:00:00Z"; }); // repas de la langue d'avant : hors de la journée

    // 1. En ligne : on ouvre les pages (copies)
    await page.goto(BASE + "index.html"); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload();
    for (const p of ["calories.html?protein=1", "sport.html", "index.html", "calories.html?protein=1"]){ await page.goto(BASE + p); await page.waitForTimeout(2500); }

    // 2. Hors ligne
    await ctx.setOffline(true);
    await page.goto(BASE + "calories.html?protein=1"); await page.waitForTimeout(3000);
    ok(/Offline|Hors ligne/.test(await page.locator("#offline-banner").textContent().catch(() => "")), T + " bandeau hors ligne");
    // plat préparé (onglet Raccourcis)
    await page.evaluate(() => pageTabShow("raccourcis"));
    const eat = page.locator(".prep-eat-btn").first();
    ok(await eat.count() > 0, T + " plat préparé visible hors ligne");
    if (await eat.count()){ await eat.click(); await page.waitForTimeout(1200); await closeDlg(); }
    ok(/3/.test(await page.locator("#prepared-list").innerText().catch(() => "")), T + " stock affiché après la portion hors ligne");
    // repas habituel (proposé dans Mon jour)
    await page.evaluate(() => pageTabShow("jour"));
    const rp = page.locator(".rp-eat:visible").first();
    ok(await rp.count() > 0, T + " repas habituel proposé hors ligne");
    if (await rp.count()){ await rp.click(); await page.waitForTimeout(1200); await closeDlg(); }
    // ajout rapide
    await page.evaluate(() => { openModal(); openQuickAdd(); }); await page.waitForTimeout(300);
    await page.fill("#q-cal", "333"); await page.waitForTimeout(150);
    await page.locator("#submit-meal-btn").click(); await page.waitForTimeout(1200); await closeDlg();
    ok(await page.evaluate(() => document.body.innerText.includes("333")), T + " ajout rapide affiché hors ligne");
    // idée de protéines (si la carte est là)
    const pga = page.locator(".pg-add").first();
    const hadPg = await pga.count() > 0;
    ok(hadPg, T + " carte protéines affichée hors ligne");
    if (hadPg){ await pga.click(); await page.waitForTimeout(1200); await closeDlg(); }
    const pendingMeals = await page.evaluate(() => offlinePendingCount());
    ok(pendingMeals >= 4, T + " envois en file côté Nutrition (" + pendingMeals + ")");
    ok(db.meals.length === n0.meals, T + " rien envoyé tant que hors ligne");

    // séance : échauffement, série validée, chrono
    await page.goto(BASE + "sport.html"); await page.waitForTimeout(3000);
    await page.evaluate(async () => { await launchLiveSession(); }).catch(e => errors.push("launchLiveSession " + e.message));
    await page.waitForTimeout(900);
    const wb = page.locator(".live-warmup-btn");
    ok(await wb.count() > 0, T + " bouton échauffement hors ligne");
    if (await wb.count()){ await wb.click(); await page.waitForTimeout(800); }
    await page.locator(".set-row.current .set-validate").click().catch(() => {});
    await page.waitForTimeout(800);
    ok((await page.evaluate(() => window.__spoken.length)) > 0, T + " coach vocal hors ligne");
    await page.evaluate(() => openIntervalTimer(true)); await page.waitForTimeout(300);
    ok(await page.locator(".it-overlay, #it-overlay, [class*=it-]").count() > 0, T + " chrono ouvert hors ligne");
    await page.evaluate(() => { try { closeIntervalTimer(); } catch(e){} });
    await page.evaluate(async () => { goToSummary(); await new Promise(r => setTimeout(r, 300)); const d = document.getElementById("summary-duration"); if (d) d.value = "30"; await finishWorkout(); }).catch(e => errors.push("finish " + e.message));
    await page.waitForTimeout(1500);

    // 3. Retour du réseau
    await ctx.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    for (let i = 0; i < 60 && (await page.evaluate(() => offlinePendingCount())); i++) await page.waitForTimeout(500);
    ok((await page.evaluate(() => offlinePendingCount())) === 0, T + " file vidée au retour du réseau");
    await page.evaluate(() => offlineFlush()); await page.waitForTimeout(600);
    const added = db.meals.slice(n0.meals);
    ok(added.length === 3 + (hadPg ? 1 : 0), T + " repas envoyés une seule fois (" + added.map(m => m.name).join(", ") + ")");
    ok(new Set(db.meals.map(m => m.id)).size === db.meals.length, T + " pas de doublon d'identifiant");
    ok(added.some(m => m.calories === 333 && m.food_library_id == null), T + " ajout rapide reçu");
    const pm = db.prepared_meals[0];
    ok(pm && pm.portions_left === (lang === "fr" ? 3 : 2), T + " stock du plat préparé envoyé (" + (pm && pm.portions_left) + ")");
    ok(db.recurring_meals.some(r => r.done_on), T + " repas habituel marqué fait");
    const sets = db.workout_sets.slice(n0.sets);
    ok(sets.some(s => s.is_warmup) && sets.some(s => s.completed), T + " séries (échauffement + validée) reçues : " + sets.length);
    ok(errors.length === 0, T + " erreurs JS : " + [...new Set(errors)].join(" | "));
    // remise à zéro pour la langue suivante
    db.recurring_meals.forEach(r => { r.done_on = null; r.skipped_on = null; });
    db.workouts.forEach(w => { if (w.id.startsWith("2222")){ w.completed = false; w.scheduled_at = today.toISOString(); } });
    db.workout_sets = db.workout_sets.filter(x => x.exercise_id.startsWith("bbbb"));
    await ctx.close();
  }
  console.log(fails ? `\n${fails} ÉCHEC(S)` : "\nTOUT OK");
  await browser.close(); process.exit(fails ? 1 : 0);
})();
