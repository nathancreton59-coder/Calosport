// Test des souvenirs « Il y a un an » (chantier 50) : vrai code de l'accueil, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/souvenir-check.js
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
let CREATED = "2025-06-01T00:00:00Z";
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
    user: { id: UID, aud: "authenticated", role: "authenticated", email: "test@example.com", app_metadata: {}, user_metadata: {}, created_at: CREATED } };
}


let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const DAY = 86400000;
const iso = (daysAgo, h = 10) => { const d = new Date(today.getTime() - daysAgo * DAY); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const yearAgo = (() => { const d = new Date(today); d.setFullYear(d.getFullYear() - 1); return Math.round((today - d) / DAY); })();
let n = 0;
const uuid = () => "9" + String(++n).padStart(7, "0") + "-0000-4000-8000-000000000000";
function addWorkout(at, sets){
  const wid = uuid();
  db.workouts.push({ id: wid, user_id: UID, name: "Séance", scheduled_at: at, created_at: at, completed: true, duration_min: 60 });
  sets.forEach(([name, kg, reps], pos) => {
    const eid = uuid();
    db.exercises.push({ id: eid, workout_id: wid, name, sets: reps.length, reps: reps[0], position: pos });
    reps.forEach((r, i) => db.workout_sets.push({ id: uuid(), exercise_id: eid, set_number: i + 1, weight_kg: kg, reps: r, completed: true, is_warmup: false }));
    db.workout_sets.push({ id: uuid(), exercise_id: eid, set_number: 0, weight_kg: 200, reps: 1, completed: true, is_warmup: true });
  });
}
function fill(){
  db.workouts = []; db.exercises = []; db.workout_sets = []; db.meals = []; db.weight_logs = [];
  Object.assign(db.profiles[0], { goal: "seche", target_weight_kg: 75, weight_kg: 80, pause_periods: [], app_mode: "both" });
  // il y a un an (2 jours d'écart) : développé couché 60 kg, squat 100 kg ; pesée 84 kg ; repas
  addWorkout(iso(yearAgo - 2), [["Développé couché", 60, [8, 8]], ["Squat", 100, [5, 5]]]);
  db.weight_logs.push({ id: uuid(), user_id: UID, weight_kg: 84, logged_at: iso(yearAgo + 1, 8) });
  db.meals.push({ id: uuid(), user_id: UID, name: "Riz", calories: 200, logged_at: iso(yearAgo) });
  // depuis : 12 séances dont les récentes à 80 kg au développé couché (squat 105 kg), repas sur 20 jours, pesée 79,5 kg
  for (let i = 0; i < 12; i++) addWorkout(iso(300 - i * 25), [["Développé couché", i >= 10 ? 80 : 65, [8, 8]], ["Squat", i >= 10 ? 105 : 100, [5]]]);
  for (let i = 0; i < 20; i++) db.meals.push({ id: uuid(), user_id: UID, name: "Riz", calories: 200, logged_at: iso(i * 3 + 1, 12) });
  db.weight_logs.push({ id: uuid(), user_id: UID, weight_kg: 79.5, logged_at: iso(2, 8) });
  // séance prévue non terminée : ne compte pas
  db.workouts.push({ id: uuid(), user_id: UID, name: "Prévue", scheduled_at: iso(-2), completed: false });
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function open(url, { lang = "fr", vw = { width: 390, height: 844 }, store = {} } = {}){
    const ctx = await browser.newContext({ viewport: vw, locale: lang === "fr" ? "fr-FR" : "en-US" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l, st]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l);
      for (const [a, b] of Object.entries(st)) if (!sessionStorage.getItem("sv-init-" + a)){ localStorage.setItem(a, b); sessionStorage.setItem("sv-init-" + a, "1"); } },
      ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang, store]);
    const page = await ctx.newPage();
    const tag = `[${lang} ${vw.width}px]`;
    page.on("pageerror", e => errors.push(tag + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(tag + " " + m.text()); });
    await page.goto(BASE + url); await page.waitForTimeout(3000);
    return { ctx, page, tag };
  }
  const text = async page => (await page.locator("#souvenir-home").innerText()).replace(/\s+/g, " ").trim();
  const KEY = "calosport-souvenir-" + UID;

  fill();
  // 1. Calcul pur
  {
    const { ctx, page } = await open("index.html");
    const r = await page.evaluate(() => {
      const now = new Date(2026, 11, 19, 10);
      const base = { now, createdAt: "2025-01-01", sport: true, nut: true, profile: { goal: "seche", target_weight_kg: 75 } };
      const ya = d => new Date(2025, 11, 19 + d, 10).toISOString();
      const sm = d => new Date(2026, 5, 19 + d, 10).toISOString();
      return {
        young: souvenirCompute({ ...base, createdAt: "2026-02-01", workouts: [ya(0)] }),
        youngForced: !!souvenirCompute({ ...base, createdAt: "2026-02-01", forced: true, workouts: [ya(0), sm(30)] }),
        empty: souvenirCompute({ ...base }),
        far: souvenirCompute({ ...base, workouts: [ya(-5), ya(20)] }),
        sixMonths: souvenirCompute({ ...base, workouts: [sm(2), sm(40)] }),
        oneYear: souvenirCompute({ ...base, workouts: [ya(3), sm(2), ya(60)] }),
        heavier: souvenirCompute({ ...base, weights: [{ date: ya(0), kg: 76 }, { date: sm(150), kg: 80 }] }),
        lighter: souvenirCompute({ ...base, weights: [{ date: ya(0), kg: 84 }, { date: sm(150), kg: 79 }] }),
        maintien: souvenirCompute({ ...base, profile: { goal: "maintien", target_weight_kg: 75 }, weights: [{ date: ya(0), kg: 84 }, { date: sm(150), kg: 79 }] }),
        noTarget: souvenirCompute({ ...base, profile: { goal: "seche" }, weights: [{ date: ya(0), kg: 84 }, { date: sm(150), kg: 79 }] }),
        nutOnly: souvenirCompute({ ...base, sport: false, workouts: [ya(0), sm(30)], meals: [ya(0), sm(30), sm(31)] }),
        sportOnly: souvenirCompute({ ...base, nut: false, meals: [ya(0), sm(30)] }),
        lower: souvenirCompute({ ...base, workouts: [ya(0)], sets: [{ name: "Squat", kg: 100, date: ya(0) }, { name: "Squat", kg: 90, date: new Date(2026, 11, 1).toISOString() }] }),
        allowed: [souvenirAllowed({}, "2026-12-19"), souvenirAllowed({ shown: "2026-12-19" }, "2026-12-19"), souvenirAllowed({ shown: "2026-12-19", hidden: true }, "2026-12-19"),
          souvenirAllowed({ shown: "2026-12-14", hidden: true }, "2026-12-19"), souvenirAllowed({ shown: "2026-12-12", hidden: true }, "2026-12-19")],
      };
    });
    ok(r.young === null, "compte de moins d'un an : rien");
    ok(r.youngForced, "?souvenir=1 : âge du compte ignoré");
    ok(r.empty === null, "compte vide : rien");
    ok(r.far === null, "données à 5 jours de la date : rien (± 3 jours)");
    ok(r.sixMonths && r.sixMonths.months === 6 && r.sixMonths.sessions === 1, "sinon il y a 6 mois : " + JSON.stringify(r.sixMonths));
    ok(r.oneYear && r.oneYear.months === 12 && r.oneYear.sessions === 2, "il y a un an prioritaire, séances comptées depuis : " + JSON.stringify(r.oneYear));
    ok(r.heavier === null, "poids qui s'éloigne de l'objectif : jamais montré");
    ok(r.lighter && r.lighter.weight && r.lighter.weight.then === 84 && r.lighter.weight.now === 79, "poids qui se rapproche de l'objectif : montré");
    ok(r.maintien === null && r.noTarget === null, "sans objectif de poids : poids jamais montré");
    ok(r.nutOnly && !r.nutOnly.sessions && r.nutOnly.mealDays === 2, "mode calories seul : pas de séances, jours de repas : " + JSON.stringify(r.nutOnly));
    ok(r.sportOnly === null, "mode sport seul : repas ignorés");
    ok(r.lower === null, "charge plus basse qu'alors : exercice pas montré (ton positif)");
    ok(JSON.stringify(r.allowed) === "[true,true,false,false,true]", "une fois par semaine, ✕ : " + JSON.stringify(r.allowed));
    await ctx.close();
  }

  // 2. Accueil, compte de plus d'un an, FR téléphone, puis EN ordinateur, puis 280 px
  for (const [lang, vw] of [["fr", { width: 390, height: 844 }], ["en", { width: 1280, height: 800 }], ["fr", { width: 280, height: 653 }]]){
    const { ctx, page, tag } = await open("index.html", { lang, vw });
    const tx = await text(page);
    const d = await page.evaluate(() => souvenirData);
    ok(d && d.months === 12 && d.exo && d.exo.name === "Développé couché" && d.exo.then === 60 && d.exo.now === 80, tag + " exercice phare : développé couché 60 → 80 kg (échauffement ignoré) : " + JSON.stringify(d && d.exo));
    ok(d && d.sessions === 12, tag + " 12 séances terminées depuis : " + (d && d.sessions));
    ok(d && d.mealDays === 20, tag + " 20 jours avec repas depuis : " + (d && d.mealDays));
    ok(d && d.weight && d.weight.then === 84 && d.weight.now === 79.5, tag + " poids d'alors (objectif de sèche) : " + JSON.stringify(d && d.weight));
    if (lang === "fr") ok(/Il y a un an/.test(tx) && /12 séances terminées depuis/.test(tx) && /60 kg → 80 kg/.test(tx) && /\+20 kg/.test(tx), tag + " texte : " + tx);
    else ok(/A year ago/.test(tx) && /12 workouts completed since/.test(tx) && /days with meals logged since/.test(tx) && !/séance|depuis|Il y a/.test(tx), tag + " texte anglais : " + tx);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!over, tag + " pas de débordement horizontal");
    const sz = await page.evaluate(() => { const b = document.querySelector(".sv-close").getBoundingClientRect(); return Math.min(b.width, b.height); });
    ok(sz >= 44, tag + " ✕ ≥ 44 px : " + sz);
    if (process.env.SHOT_DIR) await page.locator(".page-head").screenshot({ path: `${process.env.SHOT_DIR}/souvenir-${lang}-${vw.width}.png` });
    if (vw.width === 390){
      const st = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
      ok(st && st.shown && !st.hidden, "repère « montré aujourd'hui » enregistré");
      await page.reload(); await page.waitForTimeout(2500);
      ok(/Il y a un an/.test(await text(page)), "encore visible le même jour");
      await page.locator(".sv-close").click(); await page.waitForTimeout(200);
      ok(await text(page) === "", "✕ masque la carte");
      await page.reload(); await page.waitForTimeout(2500);
      ok(await text(page) === "", "masquée après rechargement");
      await page.goto(BASE + "index.html?souvenir=1"); await page.waitForTimeout(2500);
      ok(/Il y a un an/.test(await text(page)) && !/souvenir=1/.test(page.url()), "?souvenir=1 la montre quand même (adresse nettoyée)");
    }
    await ctx.close();
  }
  // Montrée il y a 3 jours : pas cette semaine ; il y a 8 jours : de nouveau
  {
    const d3 = new Date(today.getTime() - 3 * DAY), d8 = new Date(today.getTime() - 8 * DAY);
    const f = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    let o = await open("index.html", { store: { [KEY]: JSON.stringify({ shown: f(d3), hidden: false }) } });
    ok(await text(o.page) === "", "montrée il y a 3 jours : pas de nouveau cette semaine");
    await o.ctx.close();
    o = await open("index.html", { store: { [KEY]: JSON.stringify({ shown: f(d8), hidden: true }) } });
    ok(/Il y a un an/.test(await text(o.page)), "montrée il y a 8 jours : de nouveau");
    await o.ctx.close();
  }
  // Mode sport seul : pas de repas ; mode calories seul : pas de séances ni de charge
  {
    db.profiles[0].app_mode = "sport";
    let o = await open("index.html", { store: { "calosport-app-mode": "sport" } });
    let tx = await text(o.page);
    ok(/séances terminées/.test(tx) && !/repas/.test(tx), "mode sport seul : " + tx);
    await o.ctx.close();
    db.profiles[0].app_mode = "nutrition";
    o = await open("index.html", { store: { "calosport-app-mode": "nutrition" } });
    tx = await text(o.page);
    ok(/repas notés/.test(tx) && !/séance|Développé/.test(tx), "mode calories seul : " + tx);
    await o.ctx.close();
    db.profiles[0].app_mode = "both";
  }
  // Pas d'objectif de poids : poids absent
  {
    db.profiles[0].goal = "maintien";
    const o = await open("index.html");
    ok(!/Poids|84/.test(await text(o.page)), "objectif « maintien » : poids absent");
    await o.ctx.close();
    db.profiles[0].goal = "seche";
  }
  // Pause en cours : rien
  {
    const s = new Date(today.getTime() - 2 * DAY), e = new Date(today.getTime() + 5 * DAY);
    const f = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    db.profiles[0].pause_periods = [{ start: f(s), end: f(e) }];
    const o = await open("index.html");
    ok(await text(o.page) === "", "pause en cours : pas de souvenir");
    await o.ctx.close();
    db.profiles[0].pause_periods = [];
  }
  // Compte de moins d'un an : rien, aucune lecture ; ?souvenir=1 → message d'attente si rien d'il y a 6 mois
  {
    CREATED = new Date(today.getTime() - 200 * DAY).toISOString();
    let o = await open("index.html");
    ok(await text(o.page) === "", "compte de 200 jours : rien");
    await o.ctx.close();
    db.workouts = []; db.exercises = []; db.workout_sets = []; db.meals = []; db.weight_logs = [];
    o = await open("index.html?souvenir=1");
    ok(/Pas encore de souvenir/.test(await text(o.page)), "compte vide + ?souvenir=1 : message d'attente");
    await o.ctx.close();
    CREATED = "2025-06-01T00:00:00Z";
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
