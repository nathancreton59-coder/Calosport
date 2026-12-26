// Test des score protéines des aliments (chantier 40) : vrai code des pages Nutrition et Bibliothèque, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/protein-check.js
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
// (recherche en français dans les deux langues : ces faux aliments n'ont pas de nom anglais)
// Aliments : communs et créés par la personne (Bibliothèque)
const F = (n, id, name, kcal, p, user) => ({ id: "4444444" + n + "-4444-4444-8444-444444444444", user_id: user ? UID : null, name, calories_per_100g: kcal, protein_per_100g: p, carbs_per_100g: 10, fat_per_100g: 2 });
db.food_library = [
  F(1, 0, "Blanc de poulet", 110, 23), F(2, 0, "Oeuf entier", 145, 12.6), F(3, 0, "Pain complet", 265, 9), F(4, 0, "Banane", 89, 1.1), F(5, 0, "Eau minérale", 0, 0),
  F(6, 0, "Mon skyr <b>maison</b>", 60, 10, true), F(7, 0, "Mes chips", 540, 6, true),
];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  // Calcul seul (pas de page)
  const pg0 = await browser.newPage(); await pg0.goto(BASE + "login.html?connexion=1").catch(() => {});
  await pg0.addScriptTag({ url: BASE + "protein-score.js" });
  const calc = await pg0.evaluate(() => (window.i18nLang = "fr", 0) || [proteinScore(110, 23), proteinScore(145, 12.6), proteinScore(265, 9), proteinScore(89, 1.1), proteinScore(0, 0), proteinScore(5, 1), proteinScoreNum(20.909), proteinScoreNum(8.69)]);
  ok(calc[0].stars === 3 && calc[1].stars === 2 && calc[2].stars === 1 && calc[3].stars === 0, "étoiles : poulet 3, œuf 2, pain 1, banane 0");
  ok(calc[4] === null && calc[5] === null, "pas de score sous 10 kcal / 100 g");
  ok(calc[6] === "21" && calc[7] === "8,7", "chiffres arrondis : " + calc[6] + " / " + calc[7]);
  await pg0.close();

  for (const lang of ["fr", "en"]){
    for (const width of [390, 320]){
      const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: lang === "fr" ? "fr-FR" : "en-US" });
      await ctx.route(SB + "/**", api);
      await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
      await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
      const page = await ctx.newPage();
      page.on("pageerror", e => errors.push(lang + " " + e.message));
      page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });
      const tag = `[${lang} ${width}]`;
      const unit = lang === "fr" ? "g prot. / 100 kcal" : "g protein / 100 kcal";

      // Nutrition : recherche
      await page.goto(BASE + "calories.html"); await page.waitForTimeout(2500);
      await page.evaluate(() => openModal());
      await page.fill("#food-search", "poulet"); await page.waitForTimeout(500);
      const res = await page.locator("#food-results .food-result-item").first().innerText().catch(() => "");
      ok(/★★★/.test(res) && res.includes("21 " + unit), `${tag} recherche : score du poulet affiché (${res.replace(/\s+/g, " ")})`);
      ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `${tag} recherche : pas de débordement`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/protein-search-${lang}-${width}.png` });
      await page.fill("#food-search", "eau"); await page.waitForTimeout(400);
      const water = await page.locator("#food-results .food-result-item").first().innerText().catch(() => "");
      ok(!/100 kcal/.test(water), `${tag} eau : pas de score`);

      // Aliment choisi
      await page.fill("#food-search", "oeuf"); await page.waitForTimeout(400);
      await page.locator("#food-results .food-result-item").first().click(); await page.waitForTimeout(300);
      const sel = await page.locator("#selected-food-pscore").innerText();
      const dec = lang === "fr" ? "," : ".";
      ok(/^★★\s/.test(sel) && sel.includes("8" + dec + "7 " + unit), `${tag} aliment choisi : ${sel}`);

      // Nouvel aliment (saisie ou scan) : score en direct
      await page.evaluate(() => { clearSelectedFood(); openCustomFoodFields("Test"); });
      ok((await page.locator("#cf-pscore").innerText()) === "", `${tag} nouvel aliment vide : pas de score`);
      await page.fill("#cf-cal", "400"); await page.fill("#cf-protein", "80"); await page.waitForTimeout(200);
      const cf = await page.locator("#cf-pscore").innerText();
      ok(/★★★/.test(cf) && cf.includes("20 " + unit), `${tag} nouvel aliment : score en direct (${cf})`);
      await page.evaluate(() => closeModal());
      ok((await page.locator("#cf-pscore").innerText()) === "", `${tag} fermeture : score effacé`);

      // Bibliothèque
      await page.goto(BASE + "library.html"); await page.waitForTimeout(2500);
      const lib = await page.locator(".lib-item").allInnerTexts();
      const sk = lib.find(x => /skyr/.test(x)) || "", ch = lib.find(x => /chips/.test(x)) || "";
      ok(/★★★/.test(sk) && sk.includes("17 " + unit) && /<b>maison<\/b>/.test(sk), `${tag} Bibliothèque : skyr ★★★, nom échappé`);
      ok(!/★/.test(ch) && ch.includes("1" + (lang === "fr" ? "," : ".") + "1 " + unit), `${tag} Bibliothèque : chips sans étoile (${ch.replace(/\s+/g, " ")})`);
      ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `${tag} Bibliothèque : pas de débordement`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/protein-lib-${lang}-${width}.png` });
      await ctx.close();
    }
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
