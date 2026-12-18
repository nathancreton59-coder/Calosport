// Test des douleurs et blessures (chantier 28) : vrai code de la page Sport, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/pain-check.js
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

// Séance du jour : Squat (Jambes) puis Curl biceps ; une douleur au genou en cours, une autre terminée (à effacer)
const WID = "22222222-2222-4222-8222-222222222222";
db.exercise_library = [
  { id: "55555555-5555-4555-8555-555555555551", name: "Squat", muscle_group: "Jambes" },
  { id: "55555555-5555-4555-8555-555555555552", name: "Presse à cuisses", muscle_group: "Jambes" },
  { id: "55555555-5555-4555-8555-555555555553", name: "Curl biceps", muscle_group: "Biceps" },
];
db.exercises = [
  { id: "33333333-3333-4333-8333-333333333331", workout_id: WID, name: "Squat", sets: 3, reps: 8, rest_seconds: 90, position: 0, exercise_library_id: "55555555-5555-4555-8555-555555555551" },
  { id: "33333333-3333-4333-8333-333333333332", workout_id: WID, name: "Curl biceps", sets: 3, reps: 10, rest_seconds: 60, position: 1, exercise_library_id: "55555555-5555-4555-8555-555555555553" },
];
const iso = (d) => { const x = new Date(today); x.setDate(x.getDate() + d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
db.pain_reports = [
  { id: "66666666-6666-4666-8666-666666666661", user_id: UID, zone: "Genou", intensity: 2, start_date: iso(-2), end_date: iso(4) },
  { id: "66666666-6666-4666-8666-666666666662", user_id: UID, zone: "Coude", intensity: 1, start_date: iso(-10), end_date: iso(-3) },
];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const lang of ["fr", "en"]){
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-readiness-skip-22222222-2222-4222-8222-222222222222", "1"); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(lang + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });
    await page.goto(BASE + "sport.html"); await page.waitForTimeout(3000);
    const card = await page.locator("#recovery-card").innerText();
    if (lang === "fr"){
      ok(/Genou/.test(card) && /Moyenne/.test(card) && /encore 4 jours/.test(card), "carte : douleur au genou en cours affichée");
      ok(!/Coude/.test(card), "carte : douleur terminée non affichée");
      ok(!db.pain_reports.some(p => p.zone === "Coude"), "douleur terminée effacée de la base");
      ok(await page.locator("#recovery-card .bm-pain").count() === 2, "2 repères rouges (genoux gauche et droit) sur la carte");
    } else {
      ok(/Knee/.test(card) && /Moderate/.test(card) && /Report a pain/.test(card), "[en] carte traduite : " + card.replace(/\s+/g, " ").slice(-90));
    }
    const btnH = await page.locator(".pain-add-btn").evaluate(b => b.getBoundingClientRect().height);
    ok(btnH >= 44, `[${lang}] bouton ≥ 44 px (${btnH})`);
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `[${lang}] pas de débordement horizontal`);

    // Séance en cours : avertissement sur le Squat, pas sur le Curl
    await page.evaluate(() => launchLiveSession()); await page.waitForTimeout(1500);
    const warn = await page.locator("#live-overlay .pain-warn").innerText().catch(() => "");
    ok(lang === "fr" ? /Genou/.test(warn) && /remplace/.test(warn) : /Knee/.test(warn) && /Replace this exercise/.test(warn), `[${lang}] avertissement sur le Squat : ` + warn.replace(/\s+/g, " ").slice(0, 120));
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/pain-live-${lang}.png` });
    if (lang === "fr"){
      await page.locator("#live-overlay .pain-replace").click(); await page.waitForTimeout(300);
      ok(/Presse à cuisses/.test(await page.locator("#live-overlay .replace-panel").innerText()), "« Remplacer » propose la Presse à cuisses");
      await page.evaluate(() => { toggleReplacePanel(); skipToNextExercise(); }); await page.waitForTimeout(500);
      ok(await page.locator("#live-overlay .pain-warn").count() === 0, "pas d'avertissement sur le Curl biceps");
      await page.evaluate(() => document.getElementById("live-overlay").classList.remove("open"));

      // Signaler une douleur : forte, au poignet, 14 jours
      await page.locator(".pain-add-btn").click(); await page.waitForTimeout(300);
      ok(await page.locator("#pain-overlay .modal-btn.save").isDisabled(), "Enregistrer désactivé tant qu'aucune zone n'est choisie");
      await page.locator("#pain-overlay .pain-chip", { hasText: "Poignet" }).click();
      await page.locator("#pain-overlay .pain-chip", { hasText: "Forte" }).click();
      ok(/professionnel de santé/.test(await page.locator("#pain-overlay").innerText()), "douleur forte : renvoi vers un professionnel");
      await page.locator("#pain-overlay .pain-chip", { hasText: "14 jours" }).click();
      const chipH = await page.locator("#pain-overlay .pain-chip").first().evaluate(b => b.getBoundingClientRect().height);
      ok(chipH >= 44, `choix ≥ 44 px (${chipH})`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/pain-modal.png` });
      await page.locator("#pain-overlay .modal-btn.save").click(); await page.waitForTimeout(800);
      const saved = db.pain_reports.find(p => p.zone === "Poignet");
      ok(saved && saved.intensity === 3 && saved.start_date === iso(0) && saved.end_date === iso(13), "enregistrée en base : " + JSON.stringify(saved && { i: saved.intensity, s: saved.start_date, e: saved.end_date }));
      ok(/Poignet/.test(await page.locator("#recovery-card").innerText()), "nouvelle douleur visible sur la carte");
      // Curl biceps maintenant concerné (poignet)
      await page.evaluate(() => launchLiveSession()); await page.waitForTimeout(1200);
      await page.evaluate(() => { live.currentExoIndex = 1; renderLiveBody(); });
      ok(/Poignet/.test(await page.locator("#live-overlay .pain-warn").innerText().catch(() => "")), "Curl biceps averti après la douleur au poignet");
      await page.evaluate(() => document.getElementById("live-overlay").classList.remove("open"));
      // « C'est passé » : effacée
      const before = db.pain_reports.length;
      await page.locator(".pain-row", { hasText: "Poignet" }).locator(".pain-done").click(); await page.waitForTimeout(800);
      ok(db.pain_reports.length === before - 1 && !/Poignet/.test(await page.locator("#recovery-card").innerText()), "« C'est passé » efface la douleur");
    }
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
