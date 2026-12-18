// Test du récap « Ton année » (chantier 32) : vrai code de l'accueil, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/year-check.js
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

// Données : une séance en 2025 (point de départ), 2026 : séances surtout en mars, développé couché qui progresse
db.workouts = []; db.exercises = []; db.workout_sets = []; db.meals = [];
db.weight_logs = [{ id: "w1", user_id: UID, weight_kg: 83.4, logged_at: "2026-06-01T08:00:00Z" }];
db.xp_events = [{ id: "x1", user_id: UID, source: "personal_record", amount: 40, created_at: "2026-03-10T10:00:00Z" }];
let n = 0;
const uuid = () => "9" + String(++n).padStart(7, "0") + "-0000-4000-8000-000000000000";
function addWorkout(iso, sets){
  const wid = uuid();
  db.workouts.push({ id: wid, user_id: UID, name: "Séance", scheduled_at: iso, created_at: iso, completed: true, duration_min: 60 });
  sets.forEach(([name, kg, reps], pos) => {
    const eid = uuid();
    db.exercises.push({ id: eid, workout_id: wid, name, sets: reps.length, reps: reps[0], position: pos });
    reps.forEach((r, i) => db.workout_sets.push({ id: uuid(), exercise_id: eid, set_number: i + 1, weight_kg: kg, reps: r, completed: true, is_warmup: false }));
    db.workout_sets.push({ id: uuid(), exercise_id: eid, set_number: 0, weight_kg: kg / 2, reps: 10, completed: true, is_warmup: true });
  });
}
addWorkout("2025-12-10T10:00:00Z", [["Développé couché", 60, [8, 8]]]);
["2026-03-02", "2026-03-05", "2026-03-09", "2026-03-12", "2026-03-16", "2026-06-10", "2026-11-20"].forEach((d, i) =>
  addWorkout(d + "T10:00:00Z", [["Développé couché", 60 + i * 2.5, [8, 8, 8]], ["Squat", 100, [5, 5]]]));
// Repas : 10 jours d'affilée en avril (Riz blanc cuit le plus noté), quelques autres
for (let i = 0; i < 10; i++){
  const d = `2026-04-${String(i + 1).padStart(2, "0")}T12:00:00Z`;
  db.meals.push({ id: uuid(), user_id: UID, name: "Riz blanc cuit", calories: 200, logged_at: d });
  db.meals.push({ id: uuid(), user_id: UID, name: "Ajout rapide", calories: 300, logged_at: d });
}
db.meals.push({ id: uuid(), user_id: UID, name: "Banane", calories: 90, logged_at: "2026-05-01T09:00:00Z" });
db.meals.push({ id: uuid(), user_id: UID, name: "Riz blanc cuit", calories: 90, logged_at: "2025-05-01T09:00:00Z" });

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
      // Période d'affichage
      await page.goto(BASE + "index.html"); await page.waitForTimeout(2500);
      const per = await page.evaluate(() => [new Date(2026, 11, 19), new Date(2026, 11, 20), new Date(2026, 11, 31), new Date(2027, 0, 1), new Date(2027, 0, 15), new Date(2027, 0, 16)].map(d => yearRecapYear(d)));
      ok(JSON.stringify(per) === JSON.stringify([null, 2026, 2026, 2026, 2026, null]), "période 20 déc. → 15 janv. : " + JSON.stringify(per));
      const btnToday = await page.locator("#year-recap-ready").innerText();
      const expectBtn = (await page.evaluate(() => yearRecapYear())) != null;
      ok(expectBtn ? /2026/.test(btnToday) : btnToday.trim() === "", "bouton de l'accueil " + (expectBtn ? "affiché" : "caché") + " aujourd'hui");
    }

    await page.goto(BASE + "index.html?annee=1"); await page.waitForTimeout(3500);
    ok(await page.locator("#yr-overlay").count() === 1, tag + " récap ouvert par ?annee=1");
    const d = await page.evaluate(() => yearRecapData);
    ok(d && d.year === 2026, tag + " année 2026");
    ok(d && d.workouts === 7 && d.minutes === 420, tag + ` 7 séances, 420 min (${d && d.workouts}, ${d && d.minutes})`);
    const ton = [0, 1, 2, 3, 4, 5, 6].reduce((t, i) => t + (60 + i * 2.5) * 24 + 100 * 10, 0);
    ok(d && Math.abs(d.tonnage - ton) < 0.01, tag + ` kilos soulevés sans échauffement : ${d && d.tonnage} (attendu ${ton})`);
    ok(d && d.records === 6, tag + " 6 records (développé couché battu à chaque séance après la 1re 2025) : " + (d && d.records));
    ok(d && d.heaviest && d.heaviest.name === "Squat" && d.heaviest.kg === 100, tag + " charge la plus lourde : Squat 100 kg");
    ok(d && d.progress[0] && d.progress[0].name === "Développé couché" && d.progress[0].gain === 15, tag + " progrès développé couché +15 kg");
    ok(d && d.topFood && d.topFood.name === "Riz blanc cuit" && d.topFood.n === 10, tag + " aliment le plus noté : Riz blanc cuit ×10 (Ajout rapide ignoré)");
    ok(d && d.dayRun === 10 && d.mealDays === 11, tag + ` série 10 jours, 11 jours notés (${d && d.dayRun}, ${d && d.mealDays})`);
    ok(d && d.monthIdx === 2 && d.monthCount === 5, tag + " mois le plus actif : mars (5)");

    // On fait défiler tous les écrans
    const nSlides = await page.locator(".yr-slide").count();
    ok(nSlides === 8, tag + " 8 écrans : " + nSlides);
    const texts = [];
    for (let i = 0; i < nSlides; i++){
      const vis = await page.evaluate(() => { const tr = document.getElementById("yr-track"); return tr.children[yearRecapIndex()].innerText; });
      texts.push(vis.replace(/\s+/g, " "));
      if (i < nSlides - 1){ await page.locator("#yr-next").click(); await page.waitForTimeout(700); }
    }
    ok(await page.evaluate(() => yearRecapIndex()) === nSlides - 1, tag + " dernier écran atteint avec →");
    ok(await page.locator("#yr-next").isDisabled(), tag + " → désactivé à la fin");
    const all = texts.join(" | ");
    if (lang === "en"){
      ok(!/séance|Kilos soulevés|Ton aliment|Partager mon année|mois le plus/i.test(all), tag + " textes traduits : " + all.slice(0, 300));
      ok(/Boiled white rice|White rice|rice/i.test(all) && /March/.test(all), tag + " aliment et mois en anglais");
    } else {
      ok(/Riz blanc cuit/.test(all) && /Mars/.test(all) && /7 séances terminées/.test(all), tag + " contenu FR : " + all.slice(0, 200));
    }
    ok(!/83/.test(all), tag + " poids corporel absent des écrans");
    const overflow = await page.evaluate(() => { const c = document.querySelector(".yr-card").getBoundingClientRect(); return c.right > window.innerWidth + 1 || document.documentElement.scrollWidth > window.innerWidth + 1; });
    ok(!overflow, tag + " pas de débordement horizontal");
    const sizes = await page.evaluate(() => [...document.querySelectorAll(".yr-arrow, .yr-close, .yr-share")].map(b => Math.round(Math.min(b.getBoundingClientRect().height, b.getBoundingClientRect().width))));
    ok(sizes.every(s => s >= 44), tag + " zones de toucher ≥ 44 px : " + sizes.join(","));
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/year-${lang}-${vw.width}.png` });

    // Image à partager : textes dessinés, jamais le poids corporel
    const img = await page.evaluate(async () => {
      const drawn = []; const orig = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (s, ...a){ drawn.push(String(s)); return orig.call(this, s, ...a); };
      const c = await drawYearCard(yearRecapData);
      CanvasRenderingContext2D.prototype.fillText = orig;
      return { drawn, w: c.width, h: c.height, url: c.toDataURL("image/png") };
    });
    ok(img.w === 1080 && img.h === 1350, tag + " image 1080 × 1350");
    ok(!img.drawn.some(s => /83/.test(s)), tag + " image sans poids corporel : " + img.drawn.join(" / ").slice(0, 250));
    if (process.env.SHOT_DIR) require("fs").writeFileSync(`${process.env.SHOT_DIR}/year-card-${lang}-${vw.width}.png`, Buffer.from(img.url.split(",")[1], "base64"));
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    ok(await page.locator("#yr-overlay").count() === 0, tag + " Échap ferme le récap");
    await ctx.close();
  }
  // Compte sans aucune donnée : un seul écran d'encouragement
  db.workouts = []; db.meals = []; db.workout_sets = []; db.exercises = [];
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", "fr"); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600))]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push("vide " + e.message));
    await page.goto(BASE + "index.html?annee=1"); await page.waitForTimeout(3000);
    ok(await page.locator(".yr-slide").count() === 1 && /commence maintenant/.test(await page.locator(".yr-slide").innerText()), "compte vide : écran d'encouragement seul");
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
