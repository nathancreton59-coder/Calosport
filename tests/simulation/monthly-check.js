// Test du défi du mois commun à tous (chantier 34) : vrai code (accueil + Social), fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/monthly-check.js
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
const now = new Date();
const mKey = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
const curKey = mKey(now);
const prev = new Date(now.getFullYear(), now.getMonth() - 1, 15, 12);
const prevKey = mKey(prev);
const dayOf = (k, day) => { const [y, m] = k.split("-").map(Number); return new Date(y, m - 1, day, 12).toISOString(); };
function addWorkout(iso, sets, warm){
  const wid = uuid();
  db.workouts.push({ id: wid, user_id: UID, name: "Séance", scheduled_at: iso, created_at: iso, completed: true, duration_min: 45 });
  sets.forEach(([name, reps, dur], pos) => {
    const eid = uuid();
    db.exercises.push({ id: eid, workout_id: wid, name, sets: 1, reps, position: pos });
    db.workout_sets.push({ id: uuid(), exercise_id: eid, set_number: 1, weight_kg: 0, reps, duration_sec: dur || null, completed: true, is_warmup: false });
    if (warm) db.workout_sets.push({ id: uuid(), exercise_id: eid, set_number: 0, weight_kg: 0, reps: 99, completed: true, is_warmup: true });
  });
  return wid;
}
db.workouts = []; db.exercises = []; db.workout_sets = []; db.meals = []; db.water_logs = []; db.xp_events = [];
// Mois en cours : 9 séances (pompes 30 reps + échauffement exclu, squat 20, cardio 10 min) ; une séance non terminée ; une le mois d'avant
const nDays = Math.min(now.getDate(), 9);
for (let i = 1; i <= 9; i++) addWorkout(dayOf(curKey, Math.min(i, now.getDate())), [["Pompes", 30], ["Back squat", 20], ["Course à pied", 0, 600]], true);
db.workouts.push({ id: uuid(), user_id: UID, name: "Prévue", scheduled_at: dayOf(curKey, now.getDate()), completed: false });
addWorkout(prev.toISOString(), [["Pompes", 50]]);
// Mois précédent : inscrit, 25 jours avec repas notés + eau
for (let d = 1; d <= 25; d++) db.meals.push({ id: uuid(), user_id: UID, name: "Riz", calories: 200, logged_at: dayOf(prevKey, d) });
db.meals.push({ id: uuid(), user_id: UID, name: "Riz", calories: 200, logged_at: dayOf(prevKey, 3) });
for (let d = 1; d <= 4; d++) db.water_logs.push({ id: uuid(), user_id: UID, amount_ml: 750, logged_at: dayOf(curKey, Math.min(d, now.getDate())) });
db.xp_events.push({ id: uuid(), user_id: UID, source: "monthly_join", related_key: prevKey, amount: 0, created_at: prev.toISOString() });
// Un autre utilisateur : ses événements ne doivent jamais être lus
db.xp_events.push({ id: uuid(), user_id: "88888888-8888-4888-8888-888888888888", source: "monthly_done", related_key: curKey, amount: 150 });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const [lang, vw] of [["fr", { width: 390, height: 844 }], ["en", { width: 1280, height: 800 }], ["fr", { width: 280, height: 653 }]]){
    const ctx = await browser.newContext({ viewport: vw, locale: lang === "fr" ? "fr-FR" : "en-US" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    const tag = `[${lang} ${vw.width}px]`;
    page.on("pageerror", e => errors.push(tag + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(tag + " " + m.text()); });

    if (vw.width === 390){
      // Calculs de progression (définitions forcées pour tester chaque type sur le mois en cours)
      await page.goto(BASE + "social.html?tab=defis"); await page.waitForTimeout(3000);
      const p = await page.evaluate(async (k) => ({
        workouts: await mcProgress({ kind: "workouts", target: 10 }, k),
        pompes: await mcProgress({ kind: "reps", target: 500, match: ["pompe", "push-up"] }, k),
        squats: await mcProgress({ kind: "reps", target: 600, match: ["squat"] }, k),
        cardio: await mcProgress({ kind: "cardio_min", target: 300 }, k),
        water: await mcProgress({ kind: "water", target: 50 }, k),
        
        twelve: MONTHLY_CHALLENGES.length,
      }), curKey);
      const mealsPrev = await page.evaluate(k => mcProgress({ kind: "meal_days", target: 25 }, k), prevKey); p.mealsPrev = mealsPrev;
      ok(p.workouts === 9, "9 séances terminées ce mois (non terminée et mois d'avant exclues) : " + p.workouts);
      ok(p.pompes === 270, "270 pompes (échauffement exclu, mois d'avant exclu) : " + p.pompes);
      ok(p.squats === 180, "180 squats : " + p.squats);
      ok(p.cardio === 90, "90 min de cardio : " + p.cardio);
      ok(p.water === 3, "3 L d'eau : " + p.water);
      ok(p.mealsPrev === 25, "25 jours avec repas le mois d'avant (2 repas le même jour = 1) : " + p.mealsPrev);
      ok(p.twelve === 12, "12 défis (un par mois)");
      // Badge du mois précédent donné au chargement (inscrit + objectif atteint : seulement si le défi du mois d'avant est « 25 jours avec repas »)
      const prevDef = await page.evaluate(k => mcDef(k), prevKey);
      const prevVal = prevDef.kind === "meal_days" ? 25 : prevDef.kind === "workouts" ? 1 : prevDef.kind === "reps" && prevDef.unit === "pompes" ? 50 : 0;
      const prevDone = db.xp_events.some(e => e.user_id === UID && e.source === "monthly_done" && e.related_key === prevKey);
      const dlg = await page.locator("dialog.app-dialog[open]").innerText().catch(() => "");
      ok(prevDone ? /Badge du mois gagné/.test(dlg) : true, "message « Badge du mois gagné » affiché : " + dlg.replace(/\s+/g, " ").slice(0, 120));
      if (dlg) { await page.locator("dialog.app-dialog[open] button").first().click(); await page.waitForTimeout(400); }
      ok(prevDone === (prevVal >= prevDef.target), "badge du mois précédent " + (prevDone ? "donné" : "pas donné") + " (objectif " + prevDef.target + ")");
      // Pas encore inscrit ce mois
      const box = await page.locator("#mc-box").innerText();
      ok(/Défi du mois/i.test(box) && /Je participe/.test(box), "carte visible avec « Je participe »");
      ok(/Sois parmi les premiers/.test(box), "moins de 5 participants : nombre caché");
      ok(countCalls.includes(curKey), "nombre de participants demandé au serveur (RPC) pour " + curKey);
      const curDef = await page.evaluate(k => mcDef(k), curKey);
      // On s'inscrit
      fakeOthers = 41;
      await page.locator("#mc-box button", { hasText: "Je participe" }).click(); await page.waitForTimeout(1500);
      ok(db.xp_events.some(e => e.user_id === UID && e.source === "monthly_join" && e.related_key === curKey && e.amount === 0), "inscription = événement monthly_join, 0 XP");
      const box2 = await page.locator("#mc-box").innerText();
      ok(/42 participants/.test(box2), "42 participants affichés : " + box2.replace(/\s+/g, " ").slice(0, 200));
      ok(!/Je participe/.test(box2), "bouton « Je participe » retiré");
      // Atteindre l'objectif du mois en cours → badge une seule fois
      const need = curDef.kind === "workouts" ? curDef.target - 9 : 0;
      for (let i = 0; i < need; i++) addWorkout(dayOf(curKey, now.getDate()), [["Pompes", 10]]);
      if (curDef.kind === "workouts"){
        await page.reload(); await page.waitForTimeout(3000);
        if (await page.locator("dialog.app-dialog[open]").count()) { await page.locator("dialog.app-dialog[open] button").first().click(); await page.waitForTimeout(400); }
        const done = db.xp_events.filter(e => e.user_id === UID && e.source === "monthly_done" && e.related_key === curKey);
        ok(done.length === 1 && done[0].amount === 150, "objectif atteint : badge + 150 XP");
        ok(/Défi réussi/.test(await page.locator("#mc-box").innerText()), "« Défi réussi » affiché");
        ok(await page.locator(".mc-badge").count() >= 1, "badge affiché dans « Tes badges du mois »");
        await page.reload(); await page.waitForTimeout(2500);
        ok(db.xp_events.filter(e => e.user_id === UID && e.source === "monthly_done" && e.related_key === curKey).length === 1, "pas de deuxième badge au rechargement");
      }
    }

    await page.goto(BASE + "index.html"); await page.waitForTimeout(3000);
    const home = await page.locator("#mc-home").innerText().catch(() => "");
    ok(lang === "en" ? /Challenge of the month/.test(home) : /Défi du mois/.test(home), tag + " ligne « Défi du mois » sur l'accueil : " + home.replace(/\s+/g, " "));
    await page.goto(BASE + "social.html?tab=defis"); await page.waitForTimeout(3000);
    const txt = await page.locator("#mc-box").innerText();
    if (lang === "en"){
      ok(/Challenge of the month/i.test(txt) && !/séances|Défi|participants ce mois/.test(txt), tag + " carte en anglais : " + txt.replace(/\s+/g, " ").slice(0, 160));
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 0, tag + " pas de débordement horizontal (" + over + ")");
    await page.screenshot({ path: `/tmp/claude-0/s/253792419258/scratchpad/mc-${lang}-${vw.width}.png` });
    await ctx.close();
  }
  ok(errors.length === 0, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" / ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
