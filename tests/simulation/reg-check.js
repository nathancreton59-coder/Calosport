// Test du calendrier de régularité (chantier 39) : vrai code (Progression), fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/reg-check.js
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
  if (m[1]){
    const a = JSON.parse(req.postData() || "{}"); writes.push({ method: "RPC", table: m[2], args: a });
    if (m[2] === "award_xp"){
      const dup = db.xp_events.some(e => e.user_id === UID && e.source === a.p_source && e.related_key === a.p_related_key);
      if (!dup) db.xp_events.push({ id: require("crypto").randomUUID(), user_id: UID, source: a.p_source, related_key: a.p_related_key, amount: a.p_amount, created_at: new Date().toISOString() });
      return json(!dup);
    }
    if (m[2] === "get_monthly_challenge_count"){ countCalls.push(a.p_month); return json(new Set(db.xp_events.filter(e => e.source === "monthly_join" && e.related_key === a.p_month).map(e => e.user_id)).size + fakeOthers); }
    return json([]);
  }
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
const countCalls = []; let fakeOthers = 0;
let n = 0;
const uuid = () => "9" + String(++n).padStart(7, "0") + "-0000-4000-8000-000000000000";
const pad = x => String(x).padStart(2, "0");
const key = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const ago = (k, h = 12) => { const d = new Date(); d.setHours(h, 0, 0, 0); d.setDate(d.getDate() - k); return d; };
db.workouts = []; db.meals = []; db.weight_logs = [];
// Aujourd'hui : séance + repas + pesée = 3 ; hier : repas seulement (à 0 h 30, piège UTC) ; il y a 2 jours : séance non terminée seulement = 0
db.workouts.push({ id: uuid(), user_id: UID, name: "S", scheduled_at: ago(0).toISOString(), completed: true });
db.meals.push({ id: uuid(), user_id: UID, name: "Riz", calories: 200, logged_at: ago(0).toISOString() });
db.weight_logs.push({ id: uuid(), user_id: UID, weight_kg: 75, logged_at: ago(0, 8).toISOString() });
db.meals.push({ id: uuid(), user_id: UID, name: "Riz", calories: 200, logged_at: ago(1, 0.5).toISOString() });
db.workouts.push({ id: uuid(), user_id: UID, name: "Prévue", scheduled_at: ago(2).toISOString(), completed: false });
// Jours 3 à 40 : 1 300 repas (plus de 1 000 lignes → lecture par pages)
for (let i = 0; i < 1300; i++) db.meals.push({ id: uuid(), user_id: UID, name: "Riz", calories: 100, logged_at: ago(3 + (i % 38), 7 + (i % 12)).toISOString() });
// Pesée + séance il y a 3 jours → 3
db.workouts.push({ id: uuid(), user_id: UID, name: "S", scheduled_at: ago(3).toISOString(), completed: true });
db.weight_logs.push({ id: uuid(), user_id: UID, weight_kg: 75, logged_at: ago(3).toISOString() });
// Il y a 400 jours : hors de la grille
db.workouts.push({ id: uuid(), user_id: UID, name: "Vieux", scheduled_at: ago(400).toISOString(), completed: true });
// Un autre utilisateur : jamais compté
db.workouts.push({ id: uuid(), user_id: "88888888-8888-4888-8888-888888888888", name: "X", scheduled_at: ago(2).toISOString(), completed: true });
// Pause il y a 60 à 50 jours
db.profiles[0].pause_periods = [{ start: key(ago(60)), end: key(ago(50)) }];
const ACTIVE = 2 + 38; // aujourd'hui, hier, jours 3 à 40

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const [lang, vw] of [["fr", { width: 390, height: 844 }], ["en", { width: 1280, height: 800 }], ["fr", { width: 280, height: 653 }]]){
    const ctx = await browser.newContext({ viewport: vw, locale: lang === "fr" ? "fr-FR" : "en-US", timezoneId: "Europe/Paris" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    const tag = `[${lang} ${vw.width}px]`;
    page.on("pageerror", e => errors.push(tag + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(tag + " " + m.text()); });
    await page.goto(BASE + "progress.html?tab=habitudes", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll("#reg-weeks .reg-cell[data-day]").length > 300, null, { timeout: 20000 });
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const cell = k => document.querySelector(`#reg-weeks [data-day="${k}"]`);
      const lvl = k => { const c = cell(k); return c ? (c.className.match(/reg-l(\d)/) || [])[1] : null; };
      return { count: document.getElementById("reg-count").textContent, lvl, cells: document.querySelectorAll("#reg-weeks .reg-cell[data-day]").length,
        title: document.querySelector("#reg-card .card-title").textContent, stats: document.getElementById("reg-stats").innerText,
        sw: Math.max(...[...document.querySelectorAll("#reg-card *")].filter(e => !e.closest(".heatmap-scroll")).map(e => e.getBoundingClientRect().right), document.getElementById("reg-card").getBoundingClientRect().right), cw: document.documentElement.clientWidth };
    });
    const lv = async k => page.evaluate(k => { const c = document.querySelector(`#reg-weeks [data-day="${k}"]`); return c ? +(c.className.match(/reg-l(\d)/) || [])[1] : null; }, k);
    const cls = async k => page.evaluate(k => (document.querySelector(`#reg-weeks [data-day="${k}"]`) || {}).className || "", k);
    ok(r.count.includes(String(ACTIVE)), `${tag} jours actifs = ${ACTIVE} (« ${r.count} »)`);
    ok(await lv(key(ago(0))) === 3, `${tag} aujourd'hui = 3 habitudes`);
    ok(await lv(key(ago(1))) === 2, `${tag} hier (repas à 0 h 30) = 2 : la pesée d'il y a 3 jours compte encore`);
    ok(await lv(key(ago(4))) === 1, `${tag} veille de la pesée : pas comptée`);
    ok(await lv(key(ago(2))) === 0, `${tag} séance non terminée / autre utilisateur ignorées`);
    ok(await lv(key(ago(3))) === 3, `${tag} il y a 3 jours = 3`);
    ok(await lv(key(ago(40))) === 1 && await lv(key(ago(41))) === 0, `${tag} repas lus au-delà de 1 000 lignes (jour 40)`);
    ok((await cls(key(ago(55)))).includes("reg-pause"), `${tag} jour de pause marqué`);
    ok(r.cells >= 365 && r.cells <= 371, `${tag} un an de cases (${r.cells})`);
    ok(r.sw <= r.cw, `${tag} carte sans débordement (grille défilante)`);
    ok(lang === "en" ? r.title === "Consistency calendar" && /active days/.test(r.count) && /perfect days/.test(r.stats) : /jours parfaits/.test(r.stats), `${tag} textes (${r.title})`);
    // Toucher un jour → détail
    await page.locator(`#reg-weeks [data-day="${key(ago(1))}"]`).scrollIntoViewIfNeeded();
    await page.locator(`#reg-weeks [data-day="${key(ago(1))}"]`).click();
    const det = await page.locator("#reg-detail").innerText();
    ok(lang === "en" ? /✓ Meals logged/.test(det) && /— Workout/.test(det) : /✓ Repas notés/.test(det) && /— Séance/.test(det), `${tag} détail du jour (${det.replace(/\n/g, " / ")})`);
    ok(lang === "en" ? /✓ Weigh-in this week/.test(det) : /✓ Pesée de la semaine/.test(det), `${tag} détail : pesée de la semaine`);
    if (vw.width === 390) await page.locator("#reg-card").screenshot({ path: process.env.SHOT || "/tmp/reg.png" });
    // Accueil : rappel de pesée après 7 jours, « × » le cache une semaine (pas seulement jusqu'à demain)
    if (vw.width !== 280){
      const keep = db.weight_logs, keepMeals = db.meals, seen = async () => { await page.goto(BASE + "index.html", { waitUntil: "domcontentloaded" }); await page.waitForSelector(".reminder-row"); await page.waitForTimeout(300); return page.locator("#reminder-weighin").count(); };
      db.meals = db.meals.filter(m => m.name !== "Riz" || new Date(m.logged_at) < ago(1, 0)); // garde un autre rappel affiché (repas ou eau)
      db.weight_logs = [{ id: uuid(), user_id: UID, weight_kg: 75, logged_at: ago(5).toISOString() }];
      ok(await seen() === 0, `${tag} accueil : pesé il y a 5 jours, rien demandé`);
      db.weight_logs[0].logged_at = ago(9).toISOString();
      ok(await seen() === 1, `${tag} accueil : 9 jours sans pesée, rappel`);
      await page.locator("#reminder-weighin .rx").click();
      const k = `calosport-reminder:weighin:${UID}`, back = d => page.evaluate(([k, d]) => localStorage.setItem(k, String(Date.now() - d * 86400000)), [k, d]);
      ok(await seen() === 0, `${tag} accueil : rappel fermé`);
      await back(3); ok(await seen() === 0, `${tag} accueil : toujours fermé 3 jours après`);
      await back(7); ok(await seen() === 1, `${tag} accueil : revient une semaine après`);
      db.weight_logs = keep; db.meals = keepMeals;
    }
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est bon.");
  process.exit(fails ? 1 : 0);
})();
