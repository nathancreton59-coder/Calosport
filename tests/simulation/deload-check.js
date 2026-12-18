// Test de la semaine de décharge (chantier 15) : vrai code de la page Sport, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/deload-check.js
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

// Historique : 6 semaines, 2 séances par semaine. Développé couché progresse, Squat et Rowing barre stagnent.
const WID = "22222222-2222-4222-8222-222222222222";
const EX = { bench: "55555555-5555-4555-8555-555555555555", squat: "55555555-5555-4555-8555-555555555556", row: "55555555-5555-4555-8555-555555555557" };
db.exercise_library = [{ id: EX.bench, name: "Développé couché", muscle_group: "Pectoraux" }, { id: EX.squat, name: "Squat", muscle_group: "Jambes" }, { id: EX.row, name: "Rowing barre", muscle_group: "Dos" }];
let n = 0;
const uuid = () => "9" + String(++n).padStart(7, "0") + "-0000-4000-8000-000000000000";
function addWorkout(daysAgo, sets, opts = {}){
  const d = new Date(today); d.setDate(d.getDate() - daysAgo);
  const wid = uuid();
  db.workouts.push({ id: wid, user_id: UID, name: "Séance", scheduled_at: d.toISOString(), created_at: d.toISOString(), completed: true, is_deload: !!opts.deload });
  sets.forEach(([name, lib, kg, reps], pos) => {
    const eid = uuid();
    db.exercises.push({ id: eid, workout_id: wid, name, sets: reps.length, reps: reps[0], rest_seconds: 90, position: pos, exercise_library_id: lib });
    reps.forEach((r, i) => db.workout_sets.push({ id: uuid(), exercise_id: eid, set_number: i + 1, weight_kg: kg, reps: r, completed: true, is_warmup: false }));
  });
}
for (let i = 11; i >= 0; i--){
  const daysAgo = 3 + i * 3.5 | 0;
  addWorkout(daysAgo, [
    ["Développé couché", EX.bench, 60 + (11 - i) * 1.25, [8, 8, 8, 8, 8]],
    ["Squat", EX.squat, 100, [5, 5, 5]],
    ["Rowing barre", EX.row, 70, [8, 8, 8]],
  ]);
}
// Séance du jour pas encore faite : 5 séries de développé couché recopiées de la dernière fois
db.exercises = db.exercises.filter(e => e.workout_id !== WID);
db.exercises.push({ id: "33333333-3333-4333-8333-333333333333", workout_id: WID, name: "Développé couché", sets: 5, reps: 8, rest_seconds: 60, position: 0, exercise_library_id: EX.bench });
for (let i = 0; i < 5; i++) db.workout_sets.push({ id: uuid(), exercise_id: "33333333-3333-4333-8333-333333333333", set_number: i + 1, weight_kg: 73.75, reps: 8, completed: false, is_warmup: false });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const lang of ["fr", "en"]){
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => { const _rg = Storage.prototype.getItem; Storage.prototype.getItem = function(k){ return String(k).startsWith("calosport-readiness-skip-") ? "1" : _rg.call(this, k); }; /* pas de fenêtre « Forme du jour » (chantier 26) */ if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(lang + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });
    await page.goto(BASE + "sport.html"); await page.waitForTimeout(3000);
    const card = await page.locator("#deload-card").innerText();
    ok(/décharge|deload/i.test(card) && /Squat/.test(card), `[${lang}] bandeau proposé (stagnation) : ${card.replace(/\s+/g, " ").slice(0, 150)}`);
    if (lang === "en"){ ok(!/Accepter|semaine de décharge/i.test(card), "[en] bandeau traduit"); if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + "/deload-en.png" }); }
    const btnH = await page.locator("#deload-card .dl-btn").first().evaluate(b => b.getBoundingClientRect().height);
    ok(btnH >= 44, `[${lang}] bouton ≥ 44 px (${btnH})`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!overflow, `[${lang}] pas de débordement horizontal`);

    if (lang === "fr"){
      // Refuser : disparaît et ne revient pas au rechargement
      await page.locator("#deload-card .dl-btn.ghost").click(); await page.waitForTimeout(300);
      ok((await page.locator("#deload-card").innerText()).trim() === "", "refus : bandeau retiré");
      await page.reload(); await page.waitForTimeout(2500);
      ok((await page.locator("#deload-card").innerText()).trim() === "", "refus gardé après rechargement");
      // Proposition de nouveau (refus effacé) puis Accepter
      await page.evaluate(() => localStorage.removeItem("calosport-deload-refused-" + currentUser.id));
      await page.reload(); await page.waitForTimeout(2500);
      await page.locator("#deload-card .dl-btn:not(.ghost)").click(); await page.waitForTimeout(800);
      const on = await page.locator("#deload-card").innerText();
      ok(/jusqu'au/.test(on), "accepté : bandeau « semaine de décharge jusqu'au … » : " + on.split("\n")[0]);
      ok(db.workouts.find(w => w.id === WID).is_deload === true, "séance du jour marquée décharge en base");
      // Séance en cours : 3 séries au lieu de 5, charge -10 %
      // Forme du jour : « Passer » (semaine de décharge : pas de proposition d'allègement en plus)
      const launching = page.evaluate(() => launchLiveSession());
      await page.click("dialog.rd-dialog button[data-act=skip]", { timeout: 5000 }).catch(() => {});
      await launching; await page.waitForTimeout(1500);
      const sug = await page.evaluate(() => live.suggestions["Développé couché"]);
      ok(sug && sug.type === "deload" && sug.sets.length === 3, "séance en cours : 3 séries proposées au lieu de 5 (" + (sug && sug.sets.length) + ")");
      ok(sug && Math.abs(sug.kg - Math.round(73.75 * 0.9 * 2) / 2) < 0.01, "charge -10 % : " + (sug && sug.kg) + " kg");
      const filled = await page.evaluate(() => live.exercises[0].loggedSets.filter(s => !s.isWarmup).map(s => s.weight_kg + "x" + s.reps).join(" "));
      ok(filled === "66.5x8 66.5x8 66.5x8 66.5x8 66.5x8", "séries pré-remplies : " + filled);
      const banner = await page.locator("#live-overlay").innerText();
      ok(/Semaine de décharge/.test(banner), "bandeau décharge dans la séance en cours");
      // Progression : les séances de décharge ne servent pas de modèle
      const prog = await page.evaluate(() => {
        const s = [{ date: new Date(), deload: true, sets: [{ kg: 50, reps: 5 }] }, { date: new Date(Date.now() - 4 * 86400000), sets: [{ kg: 80, reps: 8 }, { kg: 80, reps: 8 }] }];
        return computeProgression(s, "Pectoraux", 2).topKg;
      });
      ok(prog === 80, "progression calculée sans la séance de décharge (" + prog + " kg)");
      // Nouvelle séance : case « décharge » cochée d'office
      await page.evaluate(() => { document.getElementById("live-overlay").classList.remove("open"); openWorkoutModal(); });
      ok(await page.evaluate(() => document.getElementById("w-deload").checked), "nouvelle séance : case décharge cochée");
      // Arrêter
      await page.evaluate(() => { document.getElementById("workout-modal-overlay").classList.remove("open"); });
      await page.locator("#deload-card .dl-btn.ghost").click(); await page.waitForTimeout(300);
      await page.locator(".app-dialog button.ok").click();
      await page.waitForTimeout(500);
      ok(await page.evaluate(() => !deloadActive()), "décharge arrêtée");
      ok((await page.locator("#deload-card").innerText()).trim() === "", "pas de nouvelle proposition juste après");
    }
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
