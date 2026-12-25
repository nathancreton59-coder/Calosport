// Test de « Ma salle » (chantier 33) : réglages du matériel et charges arrondies (progression, décharge, échauffement, disques).
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/gym-check.js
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
  exercise_library: [{ id: "55555555-5555-4555-8555-555555555555", name: "Développé couché", muscle_group: "Pectoraux", equipment: "Barre" }],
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
// Séance du jour : 3 séries de développé couché (80 kg × 8), 1 série d'échauffement
const EID = "33333333-3333-4333-8333-333333333333";
db.exercises = [{ id: EID, workout_id: "22222222-2222-4222-8222-222222222222", name: "Développé couché", sets: 3, reps: 8, rest_seconds: 15, position: 0, exercise_library_id: "55555555-5555-4555-8555-555555555555" }];
const freshSets = () => [1, 2, 3].map(i => ({ id: "7777777" + i + "-0000-4000-8000-000000000000", exercise_id: EID, set_number: i, weight_kg: 82.5, reps: 8, completed: false, is_warmup: false }));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const lang of ["fr", "en"]){
    db.workout_sets = freshSets();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => {const _rg = Storage.prototype.getItem; Storage.prototype.getItem = function(k){ return String(k).startsWith("calosport-readiness-skip-") ? "1" : _rg.call(this, k); }; /* pas de fenêtre « Forme du jour » (chantier 26) */ 
      if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l);
    }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(lang + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });

    // Réglages → Séance → Ma salle
    await page.goto(BASE + "settings.html#gym"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await page.waitForTimeout(2500);
    ok(await page.locator("#gym").evaluate(d => d.open), `[${lang}] section « Ma salle » ouverte par settings.html#gym`);
    const title = await page.locator("#gym summary .settings-row-label").innerText();
    ok(lang === "fr" ? /Ma salle/.test(title) : /My gym/.test(title), `[${lang}] titre : ${title}`);
    let state = await page.locator(".gym-state").innerText();
    ok(lang === "fr" ? /Pas encore enregistré/.test(state) : /Not saved yet/.test(state), `[${lang}] pas réglé par défaut : ${state}`);
    // Sans réglage : charges comme avant
    await page.goto(BASE + "sport.html"); await page.waitForTimeout(3000);
    const calc = () => page.evaluate(() => {
      const past = [{ date: Date.now() - 86400000, deload: false, sets: [1, 2, 3].map(() => ({ kg: 60, reps: 12 })) }];
      const up = computeProgression(past, "Pectoraux", 3, "Développé couché");
      const dl = deloadProposal(past, 3, "Développé couché");
      const db = computeProgression([{ date: Date.now() - 86400000, deload: false, sets: [1, 2, 3].map(() => ({ kg: 12, reps: 12 })) }], "Biceps", 3, "Curl haltères");
      return { up: up.kg, step: up.step, dl: dl.kg, db: db.kg };
    });
    let r = await calc();
    ok(r.up === 62.5 && r.dl === 54 && r.db === 13, `[${lang}] sans réglage : +2,5 kg → ${r.up}, décharge → ${r.dl}, haltères → ${r.db}`);

    // Réglage : disques de 25 à 5 kg seulement (charges de 10 en 10 kg), haltères de 2 en 2 kg
    await page.goto(BASE + "settings.html#gym"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await page.waitForTimeout(2500);
    for (const p of ["2.5", "1.25"]) await page.locator(`.gym-plate input[value="${p}"]`).uncheck();
    await page.selectOption("#gym-db", "2");
    const ph = await page.locator(".gym-plate").first().evaluate(b => b.getBoundingClientRect().height);
    ok(ph >= 44, `[${lang}] case de disque ≥ 44 px (${ph})`);
    await page.locator(".gym-actions .theme-pill.active").click(); await page.waitForTimeout(300);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("calosport-gym") || "null"));
    ok(saved && saved.bar === 20 && saved.plates.join() === "25,20,15,10,5" && saved.db === 2, `[${lang}] enregistré : ${JSON.stringify(saved)}`);
    state = await page.locator(".gym-state").innerText();
    ok(lang === "fr" ? /arrondies à ton matériel/.test(state) : /rounded to your equipment/.test(state), `[${lang}] état : ${state}`);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok(sw, `[${lang}] pas de défilement horizontal`);

    // Sport : charges arrondies
    await page.goto(BASE + "sport.html"); await page.waitForTimeout(3000);
    r = await calc();
    ok(r.up === 70 && r.step === 10, `[${lang}] progression : 60 → ${r.up} kg (pas de ${r.step})`);
    ok(r.dl === 50, `[${lang}] décharge : 60 → ${r.dl} kg`);
    ok(r.db === 14, `[${lang}] haltères : 12 → ${r.db} kg`);
    await page.evaluate(() => launchLiveSession()); await page.waitForTimeout(1500);
    const steps = await page.evaluate(() => liveWarmupSteps(live.exercises[0]).map(s => s[0]).join(","));
    ok(steps === "30,50,60,70", `[${lang}] échauffement pour 82,5 kg : ${steps}`);
    const tools = await page.evaluate(() => { const d = document.querySelector(".live-tools"); if (d) d.open = true; return d ? d.innerText : ""; });
    ok(lang === "fr" ? /barre de 20 kg\) : 25 \+ 5 kg de chaque côté/.test(tools) : /20 kg bar\): 25 \+ 5 kg each side/.test(tools), `[${lang}] disques : ${tools.replace(/\s+/g, " ").slice(0, 160)}`);
    // Ne plus arrondir
    await page.goto(BASE + "settings.html#gym"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await page.waitForTimeout(2500);
    await page.locator(".gym-actions .theme-pill:not(.active)").click(); await page.waitForTimeout(300);
    ok(await page.evaluate(() => localStorage.getItem("calosport-gym") === null), `[${lang}] « Ne plus arrondir » efface le réglage`);
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
