// Test de la forme du jour avant la séance (chantier 26) : vrai code de la page Sport, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/readiness-check.js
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

// Historique : 4 séances de développé couché à 80 kg × 8 (4 séries)
const WID = "22222222-2222-4222-8222-222222222222";
let n = 0;
const uuid = () => "9" + String(++n).padStart(7, "0") + "-0000-4000-8000-000000000000";
for (let i = 4; i >= 1; i--){
  const d = new Date(today); d.setDate(d.getDate() - i * 3);
  const wid = uuid(), eid = uuid();
  db.workouts.push({ id: wid, user_id: UID, name: "Séance", scheduled_at: d.toISOString(), created_at: d.toISOString(), completed: true, is_deload: false });
  db.exercises.push({ id: eid, workout_id: wid, name: "Développé couché", sets: 4, reps: 8, rest_seconds: 90, position: 0, exercise_library_id: "55555555-5555-4555-8555-555555555555" });
  for (let k = 0; k < 4; k++) db.workout_sets.push({ id: uuid(), exercise_id: eid, set_number: k + 1, weight_kg: 80, reps: 8, completed: true, is_warmup: false });
}
db.exercises.find(e => e.workout_id === WID).sets = 4;
db.readiness_logs = [];

async function launchWith(page, values, act){
  await page.evaluate(() => { document.getElementById("live-overlay").classList.remove("open"); });
  const launching = page.evaluate(() => launchLiveSession());
  const dlg = await page.waitForSelector("dialog.rd-dialog[open]", { timeout: 8000 }).catch(() => null);
  if (!dlg){ await launching; return false; }
  if (values){
    await page.evaluate((v) => document.querySelectorAll(".rd-dialog input[type=range]").forEach((r, i) => { r.value = v[i]; r.dispatchEvent(new Event("input")); }), values);
    await page.click(".rd-dialog button[data-act=next]"); await page.waitForTimeout(200);
  }
  if (act) await page.click(`.rd-dialog button[data-act=${act}]`, { timeout: 3000 });
  await launching; await page.waitForTimeout(500);
  return true;
}
const workSets = (page) => page.evaluate(() => live.exercises[0].loggedSets.filter(s => !s.isWarmup).map(s => s.weight_kg + "x" + s.reps).join(" "));
const resetWorkout = (page) => page.evaluate((wid) => { try { localStorage.removeItem("calosport-readiness-skip-" + wid); } catch (e){} }, WID);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const lang of ["fr", "en"]){
    db.readiness_logs = [];
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(lang + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });
    await page.goto(BASE + "sport.html"); await page.waitForTimeout(2500);

    // 1. Bonne forme : pas de proposition, séries normales (4 × 80 kg)
    ok(await launchWith(page, [4, 4, 2], null), `[${lang}] fenêtre « forme du jour » au lancement`);
    ok(!(await page.$("dialog.rd-dialog[open]")), `[${lang}] bonne forme : pas de proposition d'allègement`);
    ok(db.readiness_logs.length === 1 && db.readiness_logs[0].workout_id === WID && db.readiness_logs[0].lightened == null, `[${lang}] forme enregistrée (${db.readiness_logs.length})`);
    ok((await workSets(page)).split(" ").length === 4, `[${lang}] séries inchangées : ${await workSets(page)}`);

    // 2. Déjà noté : pas redemandé pour la même séance
    ok(!(await launchWith(page, null, null)), `[${lang}] pas redemandé pour la même séance`);

    if (lang === "fr"){
      // 3. Forme basse → « 1 série de moins »
      db.readiness_logs = []; await resetWorkout(page);
      await launchWith(page, [1, 2, 5], "sets");
      const s1 = await workSets(page);
      ok(s1.split(" ").length === 3, "forme basse, 1 série de moins : " + s1);
      ok(db.readiness_logs[0] && db.readiness_logs[0].lightened === "sets" && db.readiness_logs[0].sleep === 1, "allègement enregistré (sets)");
      ok(/1 série de moins/.test(await page.locator("#live-overlay").innerText()), "message « 1 série de moins » dans la séance");
      ok(await page.evaluate((wid) => readinessLightIds.has(wid), WID), "séance marquée allégée (ignorée par la progression)");

      // 4. Forme basse → charges -10 %
      db.readiness_logs = []; await resetWorkout(page);
      await launchWith(page, [2, 1, 4], "load");
      const s2 = await workSets(page);
      ok(s2.split(" ").every(x => parseFloat(x) < 80) && s2.split(" ").length === 4, "charges -10 % : " + s2);

      // 5. Passer : rien d'enregistré, pas redemandé
      db.readiness_logs = []; await resetWorkout(page);
      await launchWith(page, null, "skip");
      ok(db.readiness_logs.length === 0, "« Passer » : rien d'enregistré");
      ok(!(await launchWith(page, null, null)), "« Passer » : pas redemandé");

      // 6. Bouton ≥ 44 px, pas de débordement
      await resetWorkout(page);
      const launching = page.evaluate(() => launchLiveSession());
      await page.waitForSelector("dialog.rd-dialog[open]");
      const h = await page.locator(".rd-dialog .rd-btn").first().evaluate(b => b.getBoundingClientRect().height);
      ok(h >= 44, "boutons ≥ 44 px (" + h + ")");
      if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + "/readiness-fr.png" });
      await page.click(".rd-dialog button[data-act=skip]"); await launching;
    } else {
      db.readiness_logs = []; await resetWorkout(page);
      const launching = page.evaluate(() => launchLiveSession());
      await page.waitForSelector("dialog.rd-dialog[open]");
      const txt = await page.locator("dialog.rd-dialog").innerText();
      ok(/How you feel today/.test(txt) && !/Sommeil|Courbatures|Passer/.test(txt), "[en] fenêtre traduite : " + txt.replace(/\s+/g, " ").slice(0, 120));
      if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + "/readiness-en.png" });
      await page.evaluate(() => document.querySelectorAll(".rd-dialog input[type=range]").forEach((r, i) => { r.value = [1, 1, 5][i]; r.dispatchEvent(new Event("input")); }));
      await page.click(".rd-dialog button[data-act=next]"); await page.waitForTimeout(200);
      const t2 = await page.locator("dialog.rd-dialog").innerText();
      ok(/Low readiness today/.test(t2) && !/Garder/.test(t2), "[en] proposition traduite");
      await page.click(".rd-dialog button[data-act=keep]"); await launching;
    }

    // Progression : historique
    db.readiness_logs = [{ id: uuid(), user_id: UID, workout_id: WID, logged_at: new Date().toISOString(), sleep: 2, energy: 1, soreness: 5, lightened: "load" },
      { id: uuid(), user_id: UID, workout_id: null, logged_at: new Date(Date.now() - 3 * 86400000).toISOString(), sleep: 4, energy: 5, soreness: 1, lightened: null }];
    await page.goto(BASE + "progress.html?tab=sport"); await page.waitForTimeout(3500);
    const hist = await page.locator("#readiness-history").innerText();
    ok(lang === "fr" ? /Forme basse · charges -10 %/.test(hist) && /Bonne forme/.test(hist) && /3,0\/5/.test(hist) : /Low readiness · loads -10%/.test(hist) && /Good readiness/.test(hist),
      `[${lang}] historique dans Progression : ${hist.replace(/\s+/g, " ").slice(0, 140)}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!overflow, `[${lang}] Progression : pas de débordement horizontal`);
    if (process.env.SHOT_DIR) await page.locator("#readiness-history").screenshot({ path: process.env.SHOT_DIR + `/readiness-hist-${lang}.png` });
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
