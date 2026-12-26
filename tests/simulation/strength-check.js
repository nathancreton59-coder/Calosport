// Test des objectifs de force (chantier 38) : vrai code de la page Sport, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/strength-check.js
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

// Historique : Développé couché qui progresse chaque semaine, Squat qui stagne, Rowing déjà au-dessus de son objectif,
// Tirage vertical sans objectif (proposé à l'ajout)
const DAY = 86400000;
db.workouts = []; db.exercises = []; db.workout_sets = [];
let n = 0;
function addSession(daysAgo, exo, kg, reps){
  n++;
  const wid = `22222222-2222-4222-8222-${String(n).padStart(12, "0")}`, eid = `33333333-3333-4333-8333-${String(n).padStart(12, "0")}`;
  const d = new Date(today.getTime() - daysAgo * DAY).toISOString();
  db.workouts.push({ id: wid, user_id: UID, name: "Séance " + n, scheduled_at: d, created_at: d, completed: true, is_deload: false });
  db.exercises.push({ id: eid, workout_id: wid, name: exo, sets: 3, reps, position: 0 });
  for (let s = 1; s <= 3; s++) db.workout_sets.push({ id: `44444444-4444-4444-8444-${String(n * 10 + s).padStart(12, "0")}`, exercise_id: eid, set_number: s, weight_kg: kg, reps, completed: true, is_warmup: false });
}
for (let i = 0; i < 8; i++) addSession((7 - i) * 7 + 1, "Développé couché", 60 + 1.25 * i, 8);   // 1RM estimé 74,5 → 85,3
for (let i = 0; i < 4; i++) addSession((3 - i) * 7 + 2, "Squat", 100, 5);
addSession(3, "Rowing barre", 50, 8);
addSession(4, "Tirage vertical", 50, 10);
db.exercise_library = [{ id: "55555555-5555-4555-8555-555555555551", name: "Développé couché", muscle_group: "Pectoraux" }];
const iso = (days) => { const d = new Date(today.getTime() + days * DAY); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
db.strength_goals = [
  { id: "77777777-7777-4777-8777-777777777771", user_id: UID, exercise_key: "developpe couche", exercise_name: "Développé couché", target_kg: 95, target_date: iso(84), start_e1rm: 74.48, created_at: "2026-10-20T10:00:00Z", achieved_at: null },
  { id: "77777777-7777-4777-8777-777777777772", user_id: UID, exercise_key: "squat", exercise_name: "Squat", target_kg: 140, target_date: iso(28), start_e1rm: 112.5, created_at: "2026-11-20T10:00:00Z", achieved_at: null },
  { id: "77777777-7777-4777-8777-777777777773", user_id: UID, exercise_key: "rowing barre", exercise_name: "Rowing barre", target_kg: 60, target_date: iso(30), start_e1rm: 55, created_at: "2026-11-20T10:00:00Z", achieved_at: null },
];

async function closeDialog(page, btn = "button.ok"){
  const d = page.locator("dialog.app-dialog");
  await d.waitFor({ timeout: 5000 });
  const txt = await d.innerText();
  await d.locator(btn).click(); await page.waitForTimeout(500);
  return txt;
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const lang of ["fr", "en"]){
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(lang + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });
    await page.goto(BASE + "sport.html?tab=resultats"); await page.waitForTimeout(3500);

    if (lang === "fr"){
      // Rowing : 1RM estimé 62 kg ≥ 60 → objectif atteint, félicitations une seule fois
      const msg = await closeDialog(page).catch(() => "");
      ok(/Objectif atteint/.test(msg) && /Rowing barre/.test(msg), "félicitations pour l'objectif atteint : " + msg.replace(/\s+/g, " ").slice(0, 80));
      ok(!!db.strength_goals.find(g => g.exercise_key === "rowing barre").achieved_at, "objectif atteint noté en base (achieved_at)");
    }
    const card = (await page.locator("#strength-goals-card").innerText().catch(() => "")).replace(/\s+/g, " ");
    if (process.env.SHOT_DIR){ await page.locator("#strength-goals-card").screenshot({ path: `${process.env.SHOT_DIR}/strength-card-${lang}.png` }); }
    if (lang === "fr"){
      ok(/Objectifs de force/.test(card) && /95 kg d'ici le/.test(card), "carte affichée avec l'objectif du Développé couché : " + card.slice(0, 120));
      ok(/1RM estimé : 85,5 kg/.test(card) && /53 %/.test(card), "1RM actuel et progression (53 %)");
      ok(/Tu es dans les temps/.test(card), "date prévue dans les temps pour le Développé couché");
      ok(/ne monte plus/.test(card), "Squat qui stagne : message adapté");
      ok(/Objectif atteint !/.test(card), "Rowing affiché comme atteint");
    } else {
      ok(/Strength goals/.test(card) && /95 kg by/.test(card) && /Estimated 1RM: 85\.5 kg/.test(card), "[en] carte en anglais : " + card.slice(0, 140));
      ok(/You're on track/.test(card) && /hasn't gone up/.test(card) && /Goal reached!/.test(card), "[en] messages en anglais");
      ok(!/d'ici le|Date prévue|Objectif|estimé/.test(card), "[en] pas de français restant dans la carte");
      ok(/Bench press/.test(card), "[en] nom de l'exercice commun traduit");
    }
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `[${lang}] pas de débordement horizontal`);
    const iconH = await page.locator("#strength-goals-card .sg-icon").first().evaluate(b => b.getBoundingClientRect().height);
    ok(iconH >= 30, `[${lang}] boutons ✏️ / 🗑 assez grands (${iconH})`);

    // Ajout d'un objectif : seuls les exercices sans objectif en cours sont proposés
    await page.locator("#strength-goals-card .sg-add").click(); await page.waitForTimeout(800);
    const opts = await page.locator("#sg-exercise option").allInnerTexts();
    ok(opts.length === 2 && !opts.some(o => /couché|Bench|Squat/.test(o)), `[${lang}] exercices proposés : ` + opts.join(", "));
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/strength-form-${lang}.png` });
    if (lang === "fr"){
      await page.selectOption("#sg-exercise", "tirage vertical");
      const hint = await page.locator("#sg-hint").innerText();
      ok(/Ton 1RM estimé actuel : 66,5 kg/.test(hint) && /par semaine/.test(hint), "aide : 1RM actuel et rythme : " + hint);
      ok(await page.locator("#sg-target").inputValue() === "75", "charge proposée à +10 % arrondie à 2,5 : " + await page.locator("#sg-target").inputValue());
      await page.fill("#sg-target", "60"); await page.locator("#strength-goal-overlay button[type=submit]").click(); await page.waitForTimeout(300);
      ok(/doit dépasser/.test(await page.locator("#sg-form-msg").innerText()), "charge sous le 1RM actuel refusée");
      await page.fill("#sg-target", "100"); await page.fill("#sg-date", iso(7)); await page.waitForTimeout(200);
      ok(/ambitieux/.test(await page.locator("#sg-hint").innerText()), "objectif trop rapide : signalé ambitieux");
      await page.fill("#sg-date", iso(-1)); await page.locator("#strength-goal-overlay button[type=submit]").click(); await page.waitForTimeout(300);
      ok(/entre demain et dans 2 ans/.test(await page.locator("#sg-form-msg").innerText()), "date passée refusée");
      await page.fill("#sg-target", "80"); await page.fill("#sg-date", iso(70)); await page.locator("#strength-goal-overlay button[type=submit]").click(); await page.waitForTimeout(800);
      const g = db.strength_goals.find(x => x.exercise_key === "tirage vertical");
      ok(g && g.target_kg === 80 && g.target_date === iso(70) && Math.round(g.start_e1rm) === 67 && g.user_id === UID, "objectif enregistré en base : " + JSON.stringify(g && { t: g.target_kg, s: g.start_e1rm }));
      ok(!(await page.locator("#strength-goal-overlay").evaluate(o => o.classList.contains("open"))), "fenêtre fermée après l'enregistrement");
      ok(/80 kg d'ici le/.test(await page.locator("#strength-goals-card").innerText()), "nouvel objectif affiché");
      ok(/Pas encore assez de séances/.test(await page.locator("#strength-goals-card").innerText()), "une seule séance : pas de date prévue");
      // Modifier la date
      await page.locator(".sg-item", { hasText: "Tirage vertical" }).locator(".sg-icon").first().click(); await page.waitForTimeout(500);
      ok(await page.locator("#sg-exercise").isDisabled() && await page.locator("#sg-target").inputValue() === "80", "modification : exercice fixé, charge reprise");
      await page.fill("#sg-date", iso(100)); await page.locator("#strength-goal-overlay button[type=submit]").click(); await page.waitForTimeout(800);
      ok(db.strength_goals.filter(x => x.exercise_key === "tirage vertical").length === 1 && g.target_date === iso(100), "date modifiée sur la même ligne");
      // Retirer (Annuler puis confirmer)
      await page.locator(".sg-item", { hasText: "Tirage vertical" }).locator(".sg-icon").last().click(); await closeDialog(page, "button:not(.ok)");
      ok(db.strength_goals.some(x => x.exercise_key === "tirage vertical"), "Annuler : objectif gardé");
      await page.locator(".sg-item", { hasText: "Tirage vertical" }).locator(".sg-icon").last().click(); await closeDialog(page);
      ok(!db.strength_goals.some(x => x.exercise_key === "tirage vertical") && !/Tirage vertical/.test(await page.locator("#strength-goals-card").innerText()), "objectif retiré");
      const cached = await page.evaluate(() => localStorage.getItem("calosport-strength-goals-11111111-1111-4111-8111-111111111111"));
      ok(/developpe couche/.test(cached || "") && !/tirage vertical/.test(cached || ""), "copie locale à jour sur l'appareil");
    } else {
      const hint = await page.locator("#sg-hint").innerText();
      ok(/Your current estimated 1RM: 62 kg/.test(hint) && /\+1\.6% per week/.test(hint), "[en] aide en anglais : " + hint);
      await page.locator("#strength-goal-overlay .modal-btn.cancel").click();
    }
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
