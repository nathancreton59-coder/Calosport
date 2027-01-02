// Test des valeurs de la balance (masse grasse, muscle, eau du corps, os) : vrai code (Progression), fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/balance-check.js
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
    for (const r of arr){ const row = { id: r.id || require("crypto").randomUUID(), ...(t === "body_measurements" ? { measured_at: new Date().toISOString() } : {}), ...r };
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
const countCalls = []; let fakeOthers = 0, refuse = false;
const errors = [];
const SHOTS = process.env.SHOTS;

(async () => {
  const browser = await chromium.launch();
  async function open(lang, vw, unit){
    db.profiles[0].weight_unit = unit || "kg"; db.body_measurements = []; db.weight_logs = [];
    const ctx = await browser.newContext({ viewport: vw, locale: lang === "fr" ? "fr-FR" : "en-US", timezoneId: "Europe/Paris", deviceScaleFactor: SHOTS ? 2 : 1 });
    await ctx.route(SB + "/**", r => refuse && r.request().method() === "POST" && /body_measurements/.test(r.request().url()) ? r.fulfill({ status: 500, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"message":"panne"}' }) : api(r));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(`[${lang} ${vw.width}] ${e.message}`));
    await page.goto(BASE + "progress.html", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#scale-body_water", { state: "attached", timeout: 20000 });
    await page.waitForTimeout(600);
    // Messages de l'appli notés au lieu d'être affichés
    await page.evaluate(() => { window.said = []; window.appAlert = m => { said.push(m); return Promise.resolve(); }; });
    return { ctx, page };
  }
  const fill = async (page, v) => { for (const [k, x] of Object.entries(v)) await page.fill(k === "poids" ? "#weight-input" : "#scale-" + k, String(x)); };
  const save = async page => { await page.evaluate(() => { said.length = 0; }); await page.click(".scale-save"); await page.waitForTimeout(900); return page.evaluate(() => said.join(" | ")); };
  const got = () => Object.fromEntries(db.body_measurements.map(m => [m.measure_type, Math.round(m.value * 100) / 100]));
  const shot = (page, n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` });

  let { ctx, page } = await open("fr", { width: 390, height: 844 });
  ok(!await page.locator("#scale-grid").isVisible(), "bloc replié au départ");
  await page.click("#scale-box summary");
  await fill(page, { poids: 80, body_fat: 15.1, muscle_mass: 64.5, body_water: 60.2, bone_mass: 3.4 });
  await page.locator("#scale-box").scrollIntoViewIfNeeded(); await shot(page, "saisie");
  await save(page);
  ok(db.weight_logs.length === 1 && db.weight_logs[0].weight_kg === 80, "pesée enregistrée une fois");
  ok(JSON.stringify(got()) === JSON.stringify({ body_fat: 15.1, muscle_mass: 64.5, body_water: 60.2, bone_mass: 3.4 }), "les 4 valeurs enregistrées " + JSON.stringify(got()));
  ok(await page.evaluate(() => [...document.querySelectorAll("#scale-grid input")].every(i => !i.value)), "champs vidés après l'enregistrement");

  let said = await (async () => { await fill(page, { poids: 80, body_water: 9 }); return save(page); })();
  ok(/Eau du corps.*%/.test(said) && db.weight_logs.length === 1 && db.body_measurements.length === 4, `eau impossible : message, rien d'enregistré (« ${said} »)`);
  await fill(page, { body_water: "", muscle_mass: 85 }); said = await save(page);
  ok(/Muscle/.test(said) && db.weight_logs.length === 1, "muscle plus lourd que le corps : refusé");

  await fill(page, { muscle_mass: 65 }); refuse = true; said = await save(page); refuse = false;
  ok(/Ton poids est enregistré, mais pas/.test(said) && db.weight_logs.length === 2 && await page.inputValue("#scale-muscle_mass") === "65" && await page.inputValue("#weight-input") === "", "échec des valeurs : poids gardé, saisie conservée");
  await save(page);
  ok(db.weight_logs.length === 2 && db.body_measurements.filter(m => m.measure_type === "muscle_mass").length === 2, "nouvel essai sans poids : valeur ajoutée, pas de pesée en double");

  await page.evaluate(() => { pageReveal(document.getElementById("measure-chips")); selectMeasure("muscle_mass"); });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ chips: document.getElementById("measure-chips").innerText, cur: document.getElementById("measure-current").textContent, svg: !!document.querySelector("#measure-chart svg"), delta: document.getElementById("measure-delta").textContent, chart: document.getElementById("measure-chart").textContent }));
  ok(/Muscle\s+65 kg\s+\+0,5 kg/.test(r.chips) && /Os\s+3,4 kg/.test(r.chips) && /Eau du corps\s+60,2 %/.test(r.chips), "valeurs et écarts dans « Mesures corporelles »");
  ok(r.cur === "65 kg" && r.svg && !/Invalid/.test(r.delta) && !/cm/.test(r.chart), "courbe du muscle en kg");
  await page.locator("#measure-chips").scrollIntoViewIfNeeded(); await shot(page, "evolution");
  await ctx.close();

  ({ ctx, page } = await open("en", { width: 1280, height: 800 }, "lb"));
  await page.click("#scale-box summary");
  ok(/Muscle \(lb\)[\s\S]*Body water \(%\)[\s\S]*Bone \(lb\)/.test(await page.locator("#scale-grid").innerText()) && /Values from my scale/.test(await page.locator("#scale-box summary").innerText()), "anglais et livres : libellés");
  await fill(page, { poids: 176.4, muscle_mass: 142.2, bone_mass: 7.5 }); await save(page);
  ok(got().muscle_mass === 64.5 && got().bone_mass === 3.4, "livres converties en kg dans la base " + JSON.stringify(got()));
  ok(/142[.,]2 lb/.test(await page.locator("#measure-chips").textContent()), "réaffichées en livres");
  await ctx.close();

  ({ ctx, page } = await open("fr", { width: 280, height: 653 }));
  await page.click("#scale-box summary");
  ok(await page.evaluate(() => [...document.querySelectorAll("#scale-box *")].every(e => e.getBoundingClientRect().right <= document.documentElement.clientWidth)), "280 px : rien ne dépasse");
  await ctx.close();

  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est bon.");
  process.exit(fails ? 1 : 0);
})();
