// Pseudo ou texte piégé d'un autre utilisateur (« script dans le pseudo ») : rien ne doit s'exécuter.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/xss-check.js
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
  if (m[1]){ if (method === "POST") writes.push({ method: "RPC", table: m[2] }); return json(RPC[m[2]] !== undefined ? RPC[m[2]] : m[2] === "award_xp" ? true : []); }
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


const BAD = `x" onmouseover="window.__hack=1" title="<img src=x onerror='window.__hack=1'>`;
const now = new Date().toISOString(), W = "77777777-7777-4777-8777-777777777777";
const person = { id: W, user_id: W, friend_id: W, username: BAD, full_name: BAD, xp_total: 10, weekly_xp: 10, xp: 10 };
const RPC = {
  search_users_by_username: [person],
  get_friends_list: ["incoming", "outgoing", "accepted"].map((d, i) => ({ ...person, friendship_id: W.slice(0, -1) + i, status: d === "accepted" ? "accepted" : "pending", direction: d, is_incoming: d === "incoming" })),
  get_friends_weekly_xp: [person],
  get_feed: [{ ...person, workout_id: W, scheduled_at: now, muscle_groups: BAD, exercise_names: BAD, volume_kg: 1 }],
  get_workout_comments: [{ ...person, body: BAD, created_at: now }],
  get_shared_workouts: [{ id: W, kind: "program", title: BAD, sender_name: BAD, created_at: now, payload: { days: [{ name: BAD, exercises: [{ name: BAD, sets: [{ reps: 5 }] }] }] } }],
  get_shared_recipes: [{ id: W, title: BAD, sender_name: BAD, created_at: now, payload: { nom: BAD, parts: 1, items: [{ name: BAD, weight_g: 1 }], steps: [BAD] } }],
  get_my_challenges: [{ id: W, challenge_id: W, title: BAD, metric: "xp", start_date: now.slice(0, 10), end_date: now.slice(0, 10), creator_name: BAD, status: "accepted", my_status: "accepted", participants: [] }],
  get_shopping_share: { share: null, invites: [{ share_id: W, owner_name: BAD }] },
};
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  const bye = setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 55000); bye.unref();
  await Promise.all(["social.html", "social.html?tab=defis", "recettes.html", "sport.html", "calories.html"].map(async p => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s]) => localStorage.setItem(k, s), ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600))]);
    const page = await ctx.newPage(); await page.goto(BASE + p); await page.waitForTimeout(3000);
    let seen = "";
    const collect = async () => { seen += await page.evaluate(() => document.body.innerText); };
    await collect();
    if (p === "social.html"){
      await page.evaluate(w => toggleComments(w), W); await page.waitForTimeout(500); await collect();
      await page.evaluate(() => switchSocialTab("amis")); await page.waitForTimeout(800); await collect();
      await page.locator("#search-input").fill("abc"); await page.locator("#search-input").press("Enter"); await page.waitForTimeout(1200);
      const n = await page.locator("[data-u]").count(); ok(n === 1, "recherche d'amis : le pseudo piégé est affiché");
      ok(await page.locator("[data-u]").first().getAttribute("data-u") === BAD, "recherche d'amis : pseudo gardé entier dans le bouton");
      await page.evaluate(() => switchSocialTab("classement")).catch(() => {}); await page.waitForTimeout(800); await collect();
    }
    const r = await page.evaluate(() => ({ hack: !!window.__hack,
      attr: [...document.querySelectorAll("*")].filter(e => (e.getAttribute("onmouseover") || "").includes("__hack") || (e.getAttribute("onerror") || "").includes("__hack")).map(e => e.outerHTML.slice(0, 120)) }));
    ok(!r.hack && !r.attr.length, `${p} : aucun code injecté ${r.attr.join(" ")}`);
    console.log(`     ${p} : texte piégé affiché ${seen.split("__hack").length - 1} fois`);
    await ctx.close();
  }));
  await browser.close(); console.log(fails ? `${fails} échec(s)` : "Tout est OK"); process.exit(fails ? 1 : 0);
})();
