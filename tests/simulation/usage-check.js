// Test du choix de l'usage (chantier 46) : vrai code, fausse API Supabase.
// Accueil, menus, Réglages, onboarding et tuto pour « Les deux », « Compteur de calories » et « Carnet de sport ».
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/usage-check.js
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
const countCalls = []; let fakeOthers = 0;
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
db.weight_logs.push({ id: "66666666-6666-4666-8666-666666666666", user_id: UID, weight_kg: 75, logged_at: today.toISOString() });
const prof = db.profiles[0];
prof.calorie_goal = 2200; prof.water_goal_ml = 2000;

async function newPage(browser, lang, vw, errors, preset){
  const ctx = await browser.newContext({ viewport: vw, locale: lang === "fr" ? "fr-FR" : "en-US", timezoneId: "Europe/Paris" });
  await ctx.route(SB + "/**", api);
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  await ctx.addInitScript(([k, s, l, m]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); if (!localStorage.getItem("calosport-open")) localStorage.setItem("calosport-open", JSON.stringify({ "accueil-semaine": 1, "accueil-sommeil": 1, "accueil-pas": 1, "accueil-humeur": 1 }));
    if (m && !sessionStorage.getItem("preset")){ localStorage.setItem("calosport-app-mode", m); sessionStorage.setItem("preset", "1"); } },
    ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang, preset || null]);
  const page = await ctx.newPage();
  const tag = `[${lang} ${vw.width}px]`;
  page.on("pageerror", e => errors.push(tag + " " + e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(tag + " " + m.text()); });
  return { ctx, page, tag };
}
const shown = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== "none"; }, sel);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  // ---------- Accueil et menus, selon l'usage enregistré sur le compte ----------
  for (const mode of ["both", "sport", "nutrition"]){
    for (const [lang, vw] of [["fr", { width: 390, height: 844 }], ["en", { width: 1280, height: 800 }]]){
      prof.app_mode = mode;
      const { ctx, page, tag: t0 } = await newPage(browser, lang, vw, errors);
      const tag = `${t0} ${mode}`;
      await page.goto(BASE + "index.html", { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => document.querySelector("#week-recap .wr-grid"), null, { timeout: 20000 });
      await page.waitForTimeout(400);
      const nut = mode !== "sport", sport = mode !== "nutrition", mobile = vw.width < 800;
      ok(await page.evaluate(() => localStorage.getItem("calosport-app-mode")) === mode, `${tag} copie locale = valeur du compte`);
      ok(await shown(page, '[data-block="today"]') === nut, `${tag} anneau de calories ${nut ? "affiché" : "masqué"}`);
      ok(await shown(page, '[data-block="water"]') === nut, `${tag} bloc eau ${nut ? "affiché" : "masqué"}`);
      ok(await shown(page, '[data-block="workout"]') === sport, `${tag} prochaine séance ${sport ? "affichée" : "masquée"}`);
      if (mobile){
        ok(await shown(page, '.bn-item[href="calories.html"]') === nut, `${tag} barre du bas : Nutrition`);
        ok(await shown(page, '.bn-item[href="sport.html"]') === sport, `${tag} barre du bas : Sport`);
        await page.click(".bn-item[onclick='openMoreMenu()']");
        ok(await shown(page, '.more-item[href="recettes.html"]') === nut, `${tag} menu Plus : Recettes`);
        ok(await shown(page, '.more-item[href="calendar.html"]') === sport, `${tag} menu Plus : Calendrier`);
        ok(await shown(page, '.more-item[href="progress.html"]'), `${tag} menu Plus : Progression toujours là`);
        await page.click("#more-overlay .more-close");
        await page.click(".quick-fab");
        ok(await shown(page, '.quick-item[href="calories.html"]') === nut && await shown(page, '.quick-item[href="sport.html"]') === sport, `${tag} bouton « + » adapté`);
        await page.click("#quick-overlay .more-close");
      } else {
        ok(await shown(page, ".sidebar-link.cal") === nut && await shown(page, ".sidebar-link.recettes") === nut, `${tag} menu latéral : Nutrition / Recettes`);
        ok(await shown(page, ".sidebar-link.sport") === sport && await shown(page, ".sidebar-link.calendar") === sport, `${tag} menu latéral : Sport / Calendrier`);
        ok(await shown(page, ".sidebar-link.progress") && await shown(page, ".sidebar-link.settings"), `${tag} menu latéral : Progression / Réglages toujours là`);
      }
      const tiles = await page.evaluate(() => [...document.querySelectorAll("#week-recap .wr-tile")].filter(e => e.getClientRects().length).map(e => e.querySelector(".l").textContent));
      const hasCal = tiles.some(x => /Calories|calorie/i.test(x)), hasSess = tiles.some(x => /Séances|Workouts/.test(x));
      ok(hasCal === nut && hasSess === sport, `${tag} récap de la semaine (${tiles.join(", ")})`);
      const sw = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      ok(sw, `${tag} pas de débordement horizontal`);
      // Les pages restent accessibles par leur adresse
      await page.goto(BASE + (mode === "sport" ? "calories.html" : "sport.html"), { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1200);
      ok(/calories|sport/.test(page.url()), `${tag} la page cachée reste accessible par son adresse`);
      await ctx.close();
    }
  }

  // ---------- Réglages : changer d'usage ----------
  prof.app_mode = "sport";
  {
    const { ctx, page, tag } = await newPage(browser, "fr", { width: 390, height: 844 }, errors);
    await page.goto(BASE + "settings.html", { waitUntil: "domcontentloaded" }); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; }));
    await page.waitForFunction(() => document.getElementById("profile-name-preview").textContent !== "—", null, { timeout: 20000 });
    ok(await page.inputValue("#app-mode-pref") === "sport", `${tag} Réglages : valeur du compte affichée`);
    const rows = await page.evaluate(() => [...document.querySelectorAll("#notif-reminders .settings-row")].filter(e => e.getClientRects().length).map(e => e.querySelector(".settings-row-label").textContent));
    ok(!rows.some(r => /Déjeuner|Eau|Protéines/.test(r)) && rows.some(r => /Séance/.test(r)), `${tag} rappels repas / eau masqués en sport seul (${rows.join(", ")})`);
    writes.length = 0;
    await page.selectOption("#app-mode-pref", "both");
    await page.waitForTimeout(600);
    ok(prof.app_mode === "both" && writes.some(w => w.method === "PATCH" && w.table === "profiles"), `${tag} « Les deux » enregistré sur le compte`);
    ok(await page.evaluate(() => !document.documentElement.classList.contains("mode-sport")), `${tag} tout réapparaît tout de suite`);
    ok(await shown(page, '.bn-item[href="calories.html"]'), `${tag} Nutrition de retour dans la barre du bas`);
    await ctx.close();
  }

  // ---------- Onboarding : la question et l'enregistrement ----------
  for (const [lang, vw] of [["fr", { width: 390, height: 844 }], ["en", { width: 1280, height: 800 }]]){
    prof.onboarding_completed = false; prof.app_mode = "both";
    const { ctx, page, tag } = await newPage(browser, lang, vw, errors);
    await page.goto(BASE + "onboarding.html", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    ok(await page.evaluate(() => document.getElementById("usage-both").classList.contains("active")), `${tag} onboarding : « Les deux » par défaut`);
    const q = await page.locator(".card-title").first().innerText();
    ok(lang === "en" ? q === "How do you want to use Calosport?" : q === "Comment veux-tu utiliser Calosport ?", `${tag} onboarding : question (${q})`);
    await page.click("#usage-sport");
    ok(!await shown(page, "#prev-calories") && await shown(page, ".preview-sport-text"), `${tag} sport seul : pas d'objectif calorique en vedette`);
    ok(!await shown(page, "#protein-range"), `${tag} sport seul : macros masquées`);
    await page.fill("#weight", "75"); await page.fill("#height", "178"); await page.fill("#age", "30");
    await page.click("#submit-btn");
    // Écran « Merci d'avoir rejoint Calosport » (chantier 45, merci.js) avant l'accueil
    if (await page.waitForSelector("#merci-go", { timeout: 4000 }).catch(() => null)) await page.click("#merci-go");
    await page.waitForURL(/index\.html/, { timeout: 10000 }).catch(() => {});
    ok(prof.app_mode === "sport" && prof.onboarding_completed === true && prof.calorie_goal > 0, `${tag} onboarding : usage enregistré (${prof.app_mode}), objectifs calculés quand même`);
    ok(/index\.html/.test(page.url()), `${tag} onboarding : retour à l'accueil`);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    ok(sw, `${tag} accueil sans débordement après l'onboarding`);
    await ctx.close();
  }

  // ---------- Tuto selon l'usage ----------
  for (const [mode, intro, bubbles] of [["sport", 3, 6], ["nutrition", 3, 5], ["both", 4, 7]]){
    prof.app_mode = mode; prof.tutorial_done_at = null; prof.onboarding_completed = true;
    const { ctx, page, tag } = await newPage(browser, "fr", { width: 390, height: 844 }, errors);
    await page.goto(BASE + "index.html", { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tuto-intro", { timeout: 20000 });
    const dots = await page.locator(".tuto-dots span").count();
    ok(dots === intro, `${tag} ${mode} : ${intro} écrans de présentation (${dots})`);
    for (let i = 0; i < dots; i++) await page.click(".tuto-next");
    await page.waitForSelector(".tuto-bubble", { timeout: 20000 });
    const count = await page.locator(".tuto-count").innerText();
    ok(count.endsWith("/ " + bubbles), `${tag} ${mode} : ${bubbles} bulles (${count})`);
    const titles = [];
    for (let i = 0; i < 12; i++){
      const b = await page.waitForSelector(".tuto-bubble, .tuto-intro", { timeout: 20000 }).catch(() => null);
      if (!b) break;
      if (await page.locator(".tuto-intro").count()) break;
      titles.push(await page.locator(".tuto-bubble h3").innerText());
      await page.click(".tuto-bubble .tuto-next");
      await page.waitForTimeout(300);
    }
    const bad = mode === "sport" ? titles.some(x => /Que manger|Aujourd'hui/.test(x)) : mode === "nutrition" ? titles.some(x => /séance|Programmes/i.test(x)) : false;
    ok(!bad && titles.length >= bubbles - 1, `${tag} ${mode} : bulles adaptées (${titles.join(" → ")})`);
    await ctx.close();
    prof.tutorial_done_at = "2026-12-01T00:00:00Z";
  }

  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est bon.");
  process.exit(fails ? 1 : 0);
})();
