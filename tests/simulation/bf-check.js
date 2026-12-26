// Test de la masse grasse estimée (chantier 43) : vrai code (Progression), fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/bf-check.js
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

// 1) Formule seule (body-fat.js chargé dans un bac à sable) comparée à la formule d'origine en pouces
const vm = require("vm"); const fs = require("fs");
const box = { console, localISODate: d => new Date(d).toISOString().slice(0, 10), t: s => s };
vm.createContext(box); vm.runInContext(fs.readFileSync(__dirname + "/../../body-fat.js", "utf8"), box);
const inch = cm => cm / 2.54;
const navyMenIn = (h, w, n) => 86.010 * Math.log10(inch(w) - inch(n)) - 70.041 * Math.log10(inch(h)) + 36.76;
const navyWomenIn = (h, w, n, hp) => 163.205 * Math.log10(inch(w) + inch(hp) - inch(n)) - 97.684 * Math.log10(inch(h)) - 78.387;
for (const [h, w, n] of [[178, 85, 38], [170, 100, 40], [190, 80, 39]]){
  const v = box.navyBodyFat("homme", h, w, n);
  ok(v != null && Math.abs(v - navyMenIn(h, w, n)) < 1.5, `homme ${h} cm, taille ${w}, cou ${n} → ${v} % (formule en pouces : ${navyMenIn(h, w, n).toFixed(1)})`);
}
for (const [h, w, n, hp] of [[165, 72, 32, 98], [160, 90, 35, 110]]){
  const v = box.navyBodyFat("femme", h, w, n, hp);
  ok(v != null && Math.abs(v - navyWomenIn(h, w, n, hp)) < 1.5, `femme ${h} cm, taille ${w}, cou ${n}, hanches ${hp} → ${v} % (en pouces : ${navyWomenIn(h, w, n, hp).toFixed(1)})`);
}
ok(box.navyBodyFat("femme", 165, 72, 32) === null, "femme sans hanches → pas de calcul");
ok(box.navyBodyFat("homme", 178, 38, 40) === null, "cou plus grand que la taille → pas de calcul");
ok(box.navyBodyFat("homme", 0, 85, 38) === null, "sans taille → pas de calcul");
const logs = (arr) => arr.map(([type, value, daysAgo]) => ({ measure_type: type, value, measured_at: new Date(Date.now() - daysAgo * 864e5).toISOString() }));
ok(box.computeBodyFatSeries({ age: 17, sex: "homme", height_cm: 178 }, logs([["waist", 85, 1], ["neck", 38, 1]])).status === "minor", "moins de 18 ans → aucune estimation");
const miss = box.computeBodyFatSeries({ age: 30, sex: "femme", height_cm: 165 }, logs([["waist", 72, 1], ["neck", 32, 1]]));
ok(miss.status === "missing" && miss.missing.join() === "hips", "femme sans hanches → mesure manquante signalée");
const far = box.computeBodyFatSeries({ age: 30, sex: "homme", height_cm: 178 }, logs([["waist", 85, 1], ["neck", 38, 200]]));
ok(far.status === "bad", "cou mesuré il y a plus de 2 mois → pas d'estimation");

// 2) Page Progression : carte, courbe, textes FR / EN, pas de débordement
db.profiles[0].sex = "homme"; db.profiles[0].age = 30; db.profiles[0].height_cm = 178;
db.body_measurements = [
  { id: "b1", user_id: UID, measure_type: "waist", value: 90, measured_at: new Date(Date.now() - 40 * 864e5).toISOString() },
  { id: "b2", user_id: UID, measure_type: "neck", value: 38, measured_at: new Date(Date.now() - 40 * 864e5).toISOString() },
  { id: "b3", user_id: UID, measure_type: "waist", value: 87, measured_at: new Date(Date.now() - 20 * 864e5).toISOString() },
  { id: "b4", user_id: UID, measure_type: "waist", value: 85, measured_at: new Date(Date.now() - 2 * 864e5).toISOString() },
];
const expected = box.navyBodyFat("homme", 178, 85, 38);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const [lang, vw] of [["fr", { width: 390, height: 844 }], ["en", { width: 1280, height: 800 }], ["fr", { width: 280, height: 653 }]]){
    const ctx = await browser.newContext({ viewport: vw, locale: lang === "fr" ? "fr-FR" : "en-US", timezoneId: "Europe/Paris" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    const tag = `[${lang} ${vw.width}px]`;
    page.on("pageerror", e => errors.push(tag + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(tag + " " + m.text()); });
    await page.goto(BASE + "progress.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => /%/.test((document.getElementById("bf-current") || {}).textContent || ""), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(400);
    await page.evaluate(() => { pageReveal(document.getElementById("measure-chips")); pageReveal(document.getElementById("bf-chart")); });   // cartes repliées (page-tabs.js)
    const r = await page.evaluate(() => ({ cur: document.getElementById("bf-current").textContent, sub: document.getElementById("bf-sub").textContent,
      title: document.querySelector("#bf-card .card-title").textContent, note: document.querySelector("#bf-card .bf-note").textContent,
      svg: !!document.querySelector("#bf-chart svg"), chips: document.getElementById("measure-chips").innerText,
      sw: Math.max(...[...document.querySelectorAll("#bf-card *")].map(e => e.getBoundingClientRect().right)), cw: document.documentElement.clientWidth }));
    const shown = parseFloat(r.cur.replace(/[^\d,.]/g, "").replace(",", "."));
    ok(Math.abs(shown - expected) < 0.06, `${tag} dernière estimation ${r.cur} (attendu ≈ ${expected})`);
    ok(r.svg, `${tag} courbe affichée (3 estimations, cou repris de la mesure d'il y a 40 j)`);
    ok(lang === "en" ? r.title === "Estimated body fat" && /margin of error/.test(r.sub) && /not an exact measurement/.test(r.note) && /Neck/.test(r.chips)
                     : /marge d'erreur/.test(r.sub) && /pas une mesure exacte ni un diagnostic/.test(r.note) && /Cou/.test(r.chips), `${tag} textes (${r.title} · ${r.sub})`);
    ok(r.sw <= r.cw + 1, `${tag} carte sans débordement`);
    if (vw.width === 390) await page.locator("#bf-card").screenshot({ path: process.env.SHOT || "/tmp/bf.png" });
    await ctx.close();
  }
  // Mineur : message, pas de chiffre
  db.profiles[0].age = 16;
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", timezoneId: "Europe/Paris" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", "fr"); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600))]);
    const page = await ctx.newPage();
    await page.goto(BASE + "progress.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => /18 ans/.test((document.getElementById("bf-sub") || {}).textContent || ""), null, { timeout: 20000 }).catch(() => {});
    const r = await page.evaluate(() => ({ cur: document.getElementById("bf-current").textContent, sub: document.getElementById("bf-sub").textContent }));
    ok(r.cur === "—" && /avant 18 ans/.test(r.sub), `[mineur] pas d'estimation (« ${r.sub} »)`);
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est bon.");
  process.exit(fails ? 1 : 0);
})();
