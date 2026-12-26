// Test des boissons et alcool (chantier 48) : vrai code de la page Nutrition, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/drinks-check.js
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:8765/";
const SB = "https://chudgiyvesnjftggbpyx.supabase.co";
const UID = "11111111-1111-4111-8111-111111111111";
const today = new Date(); today.setHours(10, 0, 0, 0);
const db = {
  profiles: [{ id: UID, username: "test", onboarding_completed: true, health_consent_at: "2026-12-01T00:00:00Z", tutorial_done_at: "2026-12-01T00:00:00Z",
    weight_unit: "kg", energy_unit: "kcal", distance_unit: "km", theme_preference: "light", daily_calorie_goal: 2200, protein_goal_g: 150, carbs_goal_g: 250, fat_goal_g: 70,
    weekly_workout_goal: 3, weight_kg: 75, height_cm: 178, sex: "male", birth_date: "1995-01-01", goal: "maintain", activity_level: "moderate", notif_settings: {} }],
  workouts: [{ id: "22222222-2222-4222-8222-222222222222", user_id: UID, name: "Pecs du jour", scheduled_at: today.toISOString(), completed: false, created_at: today.toISOString(), is_deload: false }],
  exercises: [{ id: "33333333-3333-4333-8333-333333333333", workout_id: "22222222-2222-4222-8222-222222222222", name: "Développé couché", sets: 3, reps: 10, rest_seconds: 60, position: 0, exercise_library_id: null }],
  workout_sets: [], workout_blocks: [], meals: [], water_logs: [], weight_logs: [], xp_events: [],
  food_library: [{ id: "44444444-4444-4444-8444-444444444444", user_id: null, name: "Riz blanc cuit", calories_per_100g: 130, protein_per_100g: 2.7, carbs_per_100g: 28, fat_per_100g: 0.3 }],
  exercise_library: [{ id: "55555555-5555-4555-8555-555555555555", name: "Développé couché", muscle_group: "Pectoraux" }],
};
const writes = [];
let dropNextMealResponse = false, lastMealPostUrl = "";
const singular = (t) => t.replace(/ies$/, "y").replace(/s$/, "");
function match(row, params){
  for (const [k, v] of params){
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k) || k.startsWith("or") && k === "or") continue;
    const m = String(v).match(/^(not\.)?(eq|neq|gt|gte|lt|lte|in|is|ilike|like)\.(.*)$/); if (!m) continue;
    const [, neg, op, raw] = m; const val = k.split(".").reduce((o, x) => o == null ? undefined : o[x], row); let ok = true;
    const c = (a, b) => { const na = +a, nb = +b; if (!isNaN(na) && !isNaN(nb) && typeof a !== "string") return na - nb; const da = Date.parse(a), d2 = Date.parse(b); if (!isNaN(da) && !isNaN(d2)) return da - d2; return a < b ? -1 : a > b ? 1 : 0; };
    if (op === "eq") ok = String(val) === raw; else if (op === "neq") ok = String(val) !== raw;
    else if (op === "is") ok = raw === "null" ? val == null : String(val) === raw;
    else if (op === "in") ok = raw.replace(/^\(|\)$/g, "").split(",").map(x => x.replace(/"/g, "")).includes(String(val));
    else if (op === "ilike" || op === "like") ok = String(val || "").toLowerCase() === raw.replace(/\\/g, "").toLowerCase();
    else if (val == null) ok = false; else { const r = c(val, raw); ok = op === "gt" ? r > 0 : op === "gte" ? r >= 0 : op === "lt" ? r < 0 : r <= 0; }
    if (neg) ok = !ok; if (!ok) return false;
  }
  return true;
}
function embed(table, rows, select){
  if (!select) return rows;
  if (/exercises!inner\(.*workouts!inner/.test(select)) return rows.map(r => { const ex = db.exercises.find(x => x.id === r.exercise_id);
    return { ...r, exercises: ex ? { ...ex, workouts: db.workouts.find(w => w.id === ex.workout_id) || null } : null }; });
  const embeds = [...select.matchAll(/(?:(\w+):)?(\w+)(?:!\w+)?\(/g)].map(m => ({ alias: m[1] || m[2], t: m[2] }));
  return rows.map(r => { const o = { ...r }; for (const e of embeds){ if (!db[e.t]) continue;
    if (r[singular(e.t) + "_id"] !== undefined) o[e.alias] = db[e.t].find(x => x.id === r[singular(e.t) + "_id"]) || null;
    else o[e.alias] = db[e.t].filter(x => x[singular(table) + "_id"] === r.id); } return o; });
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
    let rows = embed(t, db[t], P.get("select")).filter(r => match(r, P));
    const rg = req.headers()["range"]; if (rg){ const [a, b] = rg.split("-").map(Number); rows = rows.slice(a, b + 1); }
    if (P.get("limit")) rows = rows.slice(0, +P.get("limit"));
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
// Une boisson de la semaine dernière (ne compte pas) et une de lundi dernier si on n'est pas lundi
const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
const lastWeek = new Date(monday); lastWeek.setDate(lastWeek.getDate() - 1); lastWeek.setHours(20);
const freshDb = () => {
  db.meals = [{ id: "66666666-6666-4666-8666-666666666666", user_id: UID, name: "Vin rouge (verre 12,5 cl)", meal_type: "diner", calories: 88, protein_g: 0, carbs_g: 0.8, fat_g: 0, weight_g: 125, logged_at: lastWeek.toISOString() }];
  writes.length = 0;
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const lang of ["fr", "en"]){
    for (const width of [390, 320]){
      freshDb();
      const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: lang === "fr" ? "fr-FR" : "en-US" });
      await ctx.route(SB + "/**", api);
      await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
      await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
      const page = await ctx.newPage();
      page.on("pageerror", e => errors.push(lang + " " + e.message));
      page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });
      const tag = `[${lang} ${width}]`;
      await page.goto(BASE + "calories.html"); await page.waitForTimeout(2500);
      await page.locator("#tab-raccourcis-btn").click();
      ok(await page.locator("#drinks-card").isVisible(), `${tag} carte Boissons visible`);
      await page.locator("#drinks-more").click();
      ok((await page.locator(".drink-chip").count()) === 20, `${tag} 20 boissons`);
      const week0 = await page.locator("#drinks-week").innerText();
      ok(week0 === (lang === "fr" ? "Aucune boisson notée cette semaine." : "No drinks logged this week."), `${tag} semaine vide (boisson de la semaine dernière ignorée) : ${week0}`);
      // Bière → pinte
      await page.locator('.drink-chip[data-drink="biere"]').click();
      const sizes = await page.locator(".drink-size").allInnerTexts();
      ok(sizes.length === 3 && sizes[2].includes(lang === "fr" ? "pinte 50 cl" : "pint 50 cl") && sizes[2].includes("215"), `${tag} tailles de la bière : ${sizes.join(" | ").replace(/\s+/g, " ")}`);
      ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `${tag} pas de débordement`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/drinks-${lang}-${width}.png`, fullPage: false });
      await page.locator('.drink-size[data-size="pinte"]').click(); await page.waitForTimeout(1200);
      const row = db.meals.find(m => m.name === "Bière (pinte 50 cl)");
      const type = await page.evaluate(() => mealTypeNow());
      ok(row && row.calories === 215 && row.carbs_g === 18 && row.weight_g === 500 && row.food_library_id === null && row.meal_type === type, `${tag} ligne meals : ${JSON.stringify(row && { c: row.calories, g: row.carbs_g, w: row.weight_g, t: row.meal_type })}`);
      const shown = await page.locator("#meals-container").innerText();
      ok(shown.includes(lang === "fr" ? "Bière (pinte 50 cl)" : "Beer (pint 50 cl)"), `${tag} boisson affichée dans les repas du jour`);
      ok((await page.locator(".drink-size").count()) === 0, `${tag} tailles refermées après l'ajout`);
      // Soda canette
      await page.locator('.drink-chip[data-drink="soda"]').click();
      await page.locator('.drink-size[data-size="canette"]').click(); await page.waitForTimeout(1200);
      const week = await page.locator("#drinks-week").innerText();
      ok(lang === "fr" ? week === "Cette semaine : 2 boisson(s) notée(s), 354 kcal bues, dont 1 verre(s) d'alcool."
                       : week === "This week: 2 drink(s) logged, 354 kcal from drinks, including 1 alcoholic drink(s).", `${tag} bilan : ${week}`);
      // Hors ligne : spiritueux 4 cl, envoyé au retour du réseau, une seule fois
      if (width === 390){
        await ctx.setOffline(true);
        await page.locator('.drink-chip[data-drink="spirit"]').click();
        await page.locator('.drink-size[data-size="shot"]').click(); await page.waitForTimeout(1500);
        ok(!db.meals.some(m => m.name === "Spiritueux (4 cl)"), `${tag} hors ligne : rien envoyé pour l'instant`);
        ok((await page.locator("#meals-container").innerText()).includes(lang === "fr" ? "Spiritueux (4 cl)" : "Spirits (4 cl)"), `${tag} hors ligne : ajout affiché tout de suite`);
        await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event("online"))); await page.waitForTimeout(3000);
        const n = db.meals.filter(m => m.name === "Spiritueux (4 cl)").length;
        ok(n === 1, `${tag} retour du réseau : envoyé une fois (${n})`);
      }
      await ctx.close();
    }
  }
  // Carnet de sport seul : carte cachée
  freshDb();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  await ctx.route(SB + "/**", api);
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  await ctx.addInitScript(([k, s]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-app-mode", "sport"); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600))]);
  db.profiles[0].app_mode = "sport";
  const page = await ctx.newPage();
  await page.goto(BASE + "calories.html"); await page.waitForTimeout(2500);
  ok(!(await page.locator("#drinks-card").isVisible()), "carnet de sport seul : carte Boissons cachée");
  delete db.profiles[0].app_mode;
  await ctx.close();

  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
