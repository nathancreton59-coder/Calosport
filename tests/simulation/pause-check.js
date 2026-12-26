// Test du mode pause / vacances (chantier 36) : vrai code (Réglages, accueil, Objectifs), fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/pause-check.js
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:8765/";
const SB = "https://chudgiyvesnjftggbpyx.supabase.co";
const UID = "11111111-1111-4111-8111-111111111111";
const today = new Date(); today.setHours(10, 0, 0, 0);
const db = {
  profiles: [{ id: UID, username: "test", onboarding_completed: true, health_consent_at: "2026-12-01T00:00:00Z", tutorial_done_at: "2026-12-01T00:00:00Z",
    weight_unit: "kg", energy_unit: "kcal", distance_unit: "km", theme_preference: "light", daily_calorie_goal: 2200, protein_goal_g: 150, carbs_goal_g: 250, fat_goal_g: 70,
    weekly_workout_goal: 3, weight_kg: 75, height_cm: 178, sex: "male", birth_date: "1995-01-01", goal: "maintain", activity_level: "moderate", notif_settings: {}, pause_periods: [], calorie_goal: 2200 }],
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
const iso = (daysAgo, h = 12) => { const d = new Date(); d.setHours(h, 0, 0, 0); d.setDate(d.getDate() - daysAgo); return d; };
const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Repas notés de J-10 à J-4 (7 jours), rien de J-3 à aujourd'hui : série cassée sans pause
for (let i = 10; i >= 4; i--) db.meals.push({ id: require("crypto").randomUUID(), user_id: UID, name: "Riz", calories: 2000, logged_at: iso(i).toISOString() });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const lang of ["fr", "en"]){
    db.profiles[0].pause_periods = [];
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: lang === "fr" ? "fr-FR" : "en-US" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(lang + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });

    // Sans pause : série de repas cassée (0)
    await page.goto(BASE + "index.html"); await page.waitForTimeout(3000);
    let s = await page.evaluate(() => computeStreaks(currentUser.id));
    ok(s.mealCur === 0 && !s.paused, `[${lang}] sans pause : série cassée (${s.mealCur})`);
    ok(!(await page.locator(".pause-banner").count()), `[${lang}] pas de bandeau sans pause`);

    // Réglages : erreurs de saisie puis pause d'aujourd'hui à +6 j
    await page.goto(BASE + "settings.html#pause"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await page.waitForTimeout(2500);
    const err = await page.evaluate(() => pauseStart(localISODate(new Date(Date.now() - 2 * 86400000)), localISODate()));
    ok(/avant aujourd'hui/.test(err), `[${lang}] refus d'une pause dans le passé`);
    const err2 = await page.evaluate(() => pauseStart(localISODate(), localISODate(new Date(Date.now() + 80 * 86400000))));
    ok(/60 jours/.test(err2), `[${lang}] refus d'une pause de plus de 60 jours`);
    const btn = page.locator("#pause-box button");
    ok(await btn.count() === 1, `[${lang}] bouton « Mettre en pause »`);
    const h = await btn.evaluate(b => b.getBoundingClientRect().height);
    ok(h >= 32, `[${lang}] taille du bouton (${h})`);
    ok(await page.locator("#pause-supp").count() === 1 && !(await page.locator("#pause-supp").isChecked()), `[${lang}] case « garder les compléments » décochée par défaut`);
    const suppLbl = await page.locator("label[for=pause-supp]").innerText();
    ok(lang === "fr" ? /Garder les rappels de compléments/.test(suppLbl) : /Keep supplement reminders/.test(suppLbl), `[${lang}] libellé de la case : ${suppLbl}`);
    await btn.click(); await page.waitForTimeout(800);
    const pp = db.profiles[0].pause_periods;
    ok(pp.length === 1 && pp[0].start === key(new Date()) && pp[0].end === key(iso(-6)), `[${lang}] pause enregistrée en base ${JSON.stringify(pp)}`);
    const boxTxt = await page.locator("#pause-box").innerText();
    ok(lang === "fr" ? /En pause jusqu'au/.test(boxTxt) : /Paused until/.test(boxTxt), `[${lang}] état « en pause » : ${boxTxt.split("\n")[0]}`);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!ov, `[${lang}] pas de débordement horizontal (Réglages)`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/pause-settings-${lang}.png`, fullPage: false });
    ok(!("supp" in db.profiles[0].pause_periods[0]), `[${lang}] sans la case : pas d'option compléments enregistrée`);
    // Option cochée pendant la pause : enregistrée tout de suite dans la période
    await page.locator("#pause-supp + .slider").click(); await page.waitForTimeout(800);
    ok(db.profiles[0].pause_periods.length === 1 && db.profiles[0].pause_periods[0].supp === true, `[${lang}] option cochée enregistrée ${JSON.stringify(db.profiles[0].pause_periods)}`);
    // Changer la date de fin garde l'option
    await page.locator("#pause-end").fill(key(iso(-4))); await page.locator("#pause-box button", { hasText: "OK" }).click(); await page.waitForTimeout(800);
    ok(db.profiles[0].pause_periods.at(-1).supp === true && db.profiles[0].pause_periods.at(-1).end === key(iso(-4)), `[${lang}] nouvelle date de fin, option gardée ${JSON.stringify(db.profiles[0].pause_periods)}`);
    await page.locator("#pause-supp + .slider").click(); await page.waitForTimeout(800);
    ok(!db.profiles[0].pause_periods.some(p => p.supp), `[${lang}] option décochée enregistrée`);
    // Pause prévue (pas encore commencée) : case modifiable aussi
    db.profiles[0].pause_periods = [{ start: key(iso(-10)), end: key(iso(-15)) }];
    await page.reload(); await page.waitForTimeout(2500);
    await page.locator("#pause-supp + .slider").click(); await page.waitForTimeout(800);
    ok(db.profiles[0].pause_periods[0].supp === true, `[${lang}] pause prévue : option enregistrée`);
    // Nouvelle pause avec la case cochée dès le départ
    db.profiles[0].pause_periods = [];
    await page.reload(); await page.waitForTimeout(2500);
    await page.locator("#pause-supp + .slider").click();
    await page.locator("#pause-box button").click(); await page.waitForTimeout(800);
    ok(db.profiles[0].pause_periods.length === 1 && db.profiles[0].pause_periods[0].supp === true, `[${lang}] nouvelle pause avec compléments gardés`);

    // Pause démarrée aujourd'hui : on simule une pause commencée il y a 3 jours pour vérifier la protection de la série
    db.profiles[0].pause_periods = [{ start: key(iso(3)), end: key(iso(-6)) }];
    await page.goto(BASE + "index.html"); await page.waitForTimeout(3000);
    s = await page.evaluate(() => computeStreaks(currentUser.id));
    ok(s.mealCur === 7 && s.paused, `[${lang}] pendant la pause : série protégée (${s.mealCur} jours)`);
    const banner = await page.locator(".pause-banner").innerText().catch(() => "");
    ok(lang === "fr" ? /Mode pause jusqu'au/.test(banner) : /Paused until/.test(banner), `[${lang}] bandeau de l'accueil : ${banner.split("\n")[0]}`);
    ok(await page.locator("#reminders").evaluate(e => e.innerText.trim() === ""), `[${lang}] pas de rappels sur l'accueil`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/pause-home-${lang}.png` });

    // Bandeau quand les rappels de compléments sont gardés
    db.profiles[0].pause_periods = [{ start: key(iso(3)), end: key(iso(-6)), supp: true }];
    await page.reload(); await page.waitForTimeout(3000);
    const banner2 = await page.locator(".pause-banner").innerText().catch(() => "");
    ok(lang === "fr" ? /sauf compléments/.test(banner2) : /except supplements/.test(banner2), `[${lang}] bandeau « sauf compléments » : ${banner2.split("\n")[0]}`);
    // Page Compléments utilisable pendant la pause
    await page.goto(BASE + "calories.html?tab=supplements"); await page.waitForTimeout(3000);
    ok(await page.locator("#tab-panel-supplements").isVisible(), `[${lang}] page Compléments affichée pendant la pause`);
    db.profiles[0].pause_periods = [{ start: key(iso(3)), end: key(iso(-6)) }];

    // Objectifs : ajustement suspendu
    await page.goto(BASE + "objectifs.html"); await page.waitForTimeout(3000);
    const r = await page.evaluate(async () => { const { data } = await supabaseClient.from("profiles").select("*").eq("id", currentUser.id).single(); return analyzeAdaptiveGoal(data); });
    ok(r.status === "paused", `[${lang}] ajustement automatique suspendu (${r.status})`);
    const before = db.profiles[0].calorie_goal;
    await page.evaluate(() => recalcGoalsAfterWeighIn(70));
    ok(db.profiles[0].calorie_goal === before && db.profiles[0].weight_kg === 70, `[${lang}] pesée pendant la pause : poids noté, objectif inchangé`);
    db.profiles[0].weight_kg = 75;

    // Après la pause (finie hier) : la série court toujours si on note aujourd'hui
    db.profiles[0].pause_periods = [{ start: key(iso(3)), end: key(iso(1)) }];
    db.meals.push({ id: require("crypto").randomUUID(), user_id: UID, name: "Riz", calories: 500, logged_at: iso(0, 9).toISOString() });
    await page.goto(BASE + "index.html"); await page.waitForTimeout(3000);
    s = await page.evaluate(() => computeStreaks(currentUser.id));
    ok(s.mealCur === 8 && !s.paused && s.mealBest === 8, `[${lang}] après la pause : série continue (${s.mealCur}, meilleure ${s.mealBest})`);
    db.meals.pop();

    // Reprendre maintenant depuis l'accueil
    db.profiles[0].pause_periods = [{ start: key(iso(3)), end: key(iso(-6)) }];
    await page.reload(); await page.waitForTimeout(3000);
    await page.locator(".pause-resume").click(); await page.waitForTimeout(300);
    await page.locator(".app-dialog button.ok").click(); await page.waitForTimeout(800);
    const after = db.profiles[0].pause_periods;
    ok(after.length === 1 && after[0].end === key(iso(1)), `[${lang}] reprendre : pause close à hier ${JSON.stringify(after)}`);
    ok(!(await page.locator(".pause-banner").count()), `[${lang}] bandeau retiré`);
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
