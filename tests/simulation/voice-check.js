// Test du coach vocal (chantier 27) : vrai code de la page Sport et de Réglages, fausse API Supabase, voix remplacée par un enregistreur.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/voice-check.js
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
      localStorage.setItem("calosport-readiness-skip-22222222-2222-4222-8222-222222222222", "1"); // passe la question « forme du jour » (chantier 26)
      // Voix factice : on note ce qui serait dit
      window.__said = [];
      window.SpeechSynthesisUtterance = function(t){ this.text = t; };
      const fake = { speak: u => { if (u.text) window.__said.push(u.lang + "|" + u.text); }, cancel(){}, getVoices: () => [], addEventListener(){} };
      Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
    }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(lang + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });

    // Réglages : interrupteur coupé par défaut, l'activer joue un exemple
    await page.goto(BASE + "settings.html"); await page.waitForTimeout(2500);
    ok(!(await page.locator("#voice-coach").isChecked()), `[${lang}] coach vocal coupé par défaut`);
    const sub = await page.locator("#voice-sub").innerText();
    ok(lang === "fr" ? /annonce l'exercice/.test(sub) : /announces the exercise/.test(sub), `[${lang}] texte du réglage : ${sub.slice(0, 60)}`);
    await page.locator("#voice-coach + .slider").click(); await page.waitForTimeout(300);
    ok(await page.evaluate(() => localStorage.getItem("calosport-voice-coach") === "1"), `[${lang}] activé (clé enregistrée)`);
    let said = await page.evaluate(() => window.__said);
    ok(said.length === 1 && (lang === "fr" ? said[0].startsWith("fr-FR|Développé couché. Série 3") : said[0].startsWith("en-US|Bench press. Set 3")), `[${lang}] exemple joué : ${said[0]}`);
    ok(await page.locator("#voice-demo-row").isVisible(), `[${lang}] bouton « Écouter un exemple » visible`);
    const h = await page.locator("#voice-demo-row").evaluate(b => b.getBoundingClientRect().height);
    ok(h >= 44, `[${lang}] bouton ≥ 44 px (${h})`);

    // Séance en cours
    await page.goto(BASE + "sport.html"); await page.waitForTimeout(3000);
    await page.evaluate(() => { window.__said = []; launchLiveSession(); }); await page.waitForTimeout(1500);
    said = await page.evaluate(() => window.__said);
    const exp1 = lang === "fr" ? "fr-FR|Développé couché. Série 1, 82,5 kilos, 8 répétitions" : "en-US|Bench press. Set 1, 82.5 kilos, 8 reps";
    ok(said[said.length - 1] === exp1, `[${lang}] annonce de la 1re série : ${said[said.length - 1]}`);
    // Un clic sur RPE redessine la page : pas de répétition
    await page.evaluate(() => { window.__said = []; renderLiveBody(); });
    ok((await page.evaluate(() => window.__said.length)) === 0, `[${lang}] pas de répétition quand la page se redessine`);
    // Valider la série 1 → repos de 15 s : « 10 secondes » puis « C'est reparti. Série 2 »
    await page.evaluate(() => { window.__said = []; validateSet(0); });
    await page.waitForTimeout(6000);
    said = await page.evaluate(() => window.__said);
    ok(said.includes(lang === "fr" ? "fr-FR|10 secondes" : "en-US|10 seconds"), `[${lang}] « 10 secondes » : ${said.join(" / ")}`);
    await page.waitForTimeout(10500);
    said = await page.evaluate(() => window.__said);
    const exp2 = lang === "fr" ? "fr-FR|C'est reparti. Série 2, 82,5 kilos, 8 répétitions" : "en-US|Let's go. Set 2, 82.5 kilos, 8 reps";
    ok(said[said.length - 1] === exp2, `[${lang}] fin du repos : ${said[said.length - 1]}`);
    // Passer le repos : annonce sans « C'est reparti »
    await page.evaluate(() => { window.__said = []; validateSet(1); }); await page.waitForTimeout(400);
    await page.evaluate(() => skipRest()); await page.waitForTimeout(300);
    said = await page.evaluate(() => window.__said);
    ok(said.length === 1 && /(Série|Set) 3/.test(said[0]) && !/reparti|Let's go/.test(said[0]), `[${lang}] repos passé : ${said.join(" / ")}`);
    // Coupé : plus rien
    await page.evaluate(() => { localStorage.setItem("calosport-voice-coach", "0"); window.__said = []; live.currentExoIndex = 0; voiceLastKey = null; renderLiveBody(); });
    ok((await page.evaluate(() => window.__said.length)) === 0, `[${lang}] coupé : silence`);
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
