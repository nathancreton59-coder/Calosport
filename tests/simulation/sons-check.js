// Test des sonneries de fin de repos (chantier 47) : liste unique, menu + « ▶ Écouter » dans Réglages, minuteur de repos et chrono.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/sons-check.js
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

const EID = "33333333-3333-4333-8333-333333333333";
db.exercises = [{ id: EID, workout_id: "22222222-2222-4222-8222-222222222222", name: "Développé couché", sets: 3, reps: 8, rest_seconds: 5, position: 0, exercise_library_id: "55555555-5555-4555-8555-555555555555" }];
db.workout_sets = [1, 2, 3].map(i => ({ id: "7777777" + i + "-0000-4000-8000-000000000000", exercise_id: EID, set_number: i, weight_kg: 80, reps: 8, completed: false, is_warmup: false }));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const [lang, w, saved] of [["fr", 390, null], ["en", 1280, "cloche"], ["fr", 360, "inconnu"]]){
    const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l, sv]) => {const _rg = Storage.prototype.getItem; Storage.prototype.getItem = function(k){ return String(k).startsWith("calosport-readiness-skip-") ? "1" : _rg.call(this, k); };
      if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l);
      if (sv && !sessionStorage.getItem("sv")){ localStorage.setItem("calosport-rest-sound", sv); sessionStorage.setItem("sv", "1"); }
      // Compteur de notes jouées (Web Audio réel, on compte les oscillateurs)
      window.__osc = 0;
      const AC = window.AudioContext || window.webkitAudioContext;
      const orig = AC.prototype.createOscillator;
      AC.prototype.createOscillator = function(){ window.__osc++; return orig.call(this); };
    }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang, saved]);
    const page = await ctx.newPage();
    const tag = `[${lang} ${w}px ${saved || "défaut"}]`;
    page.on("pageerror", e => errors.push(tag + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(tag + " " + m.text()); });

    await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await page.waitForTimeout(2500);
    const opts = await page.locator("#rest-sound-select option").allInnerTexts();
    const n = await page.evaluate(() => REST_SOUNDS.length);
    ok(opts.length === n && n >= 9, `${tag} menu rempli depuis la liste unique (${opts.length} sons)`);
    ok(lang === "fr" ? opts.includes("🥁 Gong") && opts.includes("📣 Sifflet") : opts.includes("🥁 Gong") && opts.includes("📣 Whistle") && opts.includes("🔔 Beep"), `${tag} libellés : ${opts.join(", ")}`);
    const val = await page.locator("#rest-sound-select").inputValue();
    ok(val === (saved === "cloche" ? "cloche" : "bip"), `${tag} valeur affichée : ${val}`);
    const btn = page.locator("#rest-sound-play");
    const btxt = (await btn.innerText()).trim();
    ok(lang === "fr" ? btxt === "▶ Écouter" : btxt === "▶ Play", `${tag} bouton : ${btxt}`);
    const bb = await btn.boundingBox(); const vw = await page.evaluate(() => document.documentElement.scrollWidth);
    ok(bb && bb.x + bb.width <= w && vw <= w, `${tag} pas de débordement (page ${vw}px)`);
    // Chaque son : « Écouter » joue des notes, sans erreur
    for (const [k] of await page.evaluate(() => REST_SOUNDS)){
      await page.selectOption("#rest-sound-select", k); await page.waitForTimeout(50);
      const before = await page.evaluate(() => window.__osc);
      if (k !== "muet") await btn.click();
      await page.waitForTimeout(50);
      const played = (await page.evaluate(() => window.__osc)) - before;
      const stored = await page.evaluate(() => localStorage.getItem("calosport-rest-sound"));
      if (k === "muet") ok(await btn.isDisabled() && stored === "muet", `${tag} muet : bouton grisé, choix gardé`);
      else ok(played >= 4 && stored === k, `${tag} ${k} : ${played} notes jouées, choix gardé`);
    }
    // Choix pour la suite : sifflet
    await page.selectOption("#rest-sound-select", "sifflet");

    // Séance : fin de repos avec le son choisi
    await page.goto(BASE + "sport.html"); await page.waitForTimeout(3000);
    ok(await page.evaluate(() => restSoundPref() === "sifflet"), `${tag} sport : son lu = sifflet`);
    await page.evaluate(() => { launchLiveSession(); }); await page.waitForTimeout(1200);
    await page.evaluate(() => { window.__osc = 0; window.__kinds = []; const o = restBeep; window.restBeep = (k, f, a) => { window.__kinds.push(k + (f ? "!" : "")); return o(k, f, a); }; validateSet(0); });
    await page.waitForTimeout(6500);
    const kinds = await page.evaluate(() => window.__kinds);
    ok(kinds.filter(x => x === "sifflet").length >= 2 && kinds.includes("sifflet!"), `${tag} repos : ${kinds.join(" ")}`);
    // Chrono d'intervalles : même sonnerie (préparation de 10 s : 3 petits sons puis son marqué au début de l'effort)
    await page.evaluate(() => { window.__kinds = []; openIntervalTimer(false); itStart(); });
    await page.waitForTimeout(11500);
    const itk = await page.evaluate(() => { const k = window.__kinds.slice(); itStop(); closeIntervalTimer(); return k; });
    ok(itk.filter(x => x === "sifflet").length >= 2 && itk.includes("sifflet!") && itk.every(x => x.startsWith("sifflet")), `${tag} chrono d'intervalles : ${itk.join(" ")}`);
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
