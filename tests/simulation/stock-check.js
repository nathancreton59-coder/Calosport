// Test du stock de compléments (chantier 41) : vrai code de la page Nutrition, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/stock-check.js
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
      if (t === "supplement_logs" && !row.taken_at) row.taken_at = new Date().toISOString(); db[t].push(row); out.push(row); writes.push({ method, table: t, id: row.id }); }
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

const DAY = 864e5, now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const A = "88888888-8888-4888-8888-888888888881", B = "88888888-8888-4888-8888-888888888882", C = "88888888-8888-4888-8888-888888888883";
function resetDb(){
  db.user_supplements = [
    // Créatine : 40 g au départ il y a 3 jours, 5 g par prise, 2 prises cochées depuis → 30 g = 6 jours (alerte)
    { id: A, user_id: UID, name: "Créatine", dosage: "5 g", times: ["08:00"], notes: null, active: true, created_at: iso(now - 30 * DAY),
      stock_pot: 300, stock_qty: 40, stock_dose: 5, stock_unit: "g", stock_since: iso(now - 3 * DAY) },
    // Oméga 3 : 120 gélules, 1 par prise, 2 prises par jour → 60 jours
    { id: B, user_id: UID, name: "Oméga 3", dosage: null, times: ["08:00", "20:00"], notes: null, active: true, created_at: iso(now - 30 * DAY),
      stock_pot: 120, stock_qty: 120, stock_dose: 1, stock_unit: "gelules", stock_since: iso(now - 1 * DAY / 2) },
    // Vitamine D : stock non suivi
    { id: C, user_id: UID, name: "Vitamine D", dosage: null, times: ["12:00"], notes: null, active: true, created_at: iso(now - 30 * DAY),
      stock_pot: null, stock_qty: null, stock_dose: null, stock_unit: null, stock_since: null },
  ];
  db.supplement_logs = [
    { id: require("crypto").randomUUID(), user_id: UID, supplement_id: A, log_date: "2026-01-01", scheduled_time: "08:00", taken_at: iso(now - 2 * DAY) },
    { id: require("crypto").randomUUID(), user_id: UID, supplement_id: A, log_date: "2026-01-02", scheduled_time: "08:00", taken_at: iso(now - 1 * DAY) },
    { id: require("crypto").randomUUID(), user_id: UID, supplement_id: A, log_date: "2025-12-01", scheduled_time: "08:00", taken_at: iso(now - 10 * DAY) }, // avant le pot : ignorée
  ];
}
const sup = (id) => db.user_supplements.find(s => s.id === id);
const txt = async (page, sel) => (await page.locator(sel).innerText().catch(() => "")).replace(/\s+/g, " ");
const myRow = (page, name) => page.locator("#supp-my-list .supp-row", { hasText: name });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const lang of ["fr", "en"]){
    resetDb();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US" });
    await ctx.route(SB + "/**", api);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(lang + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(lang + " " + m.text()); });
    page.on("dialog", d => d.dismiss());
    await page.goto(BASE + "calories.html?tab=supplements"); await page.waitForTimeout(3000);
    const L = lang === "fr";

    const a = await txt(page, `#supp-my-list .supp-row:has-text("Créatine") .supp-stock`);
    ok(L ? /Reste 30 g · ≈ 6 jours/.test(a) : /30 g left · ≈ 6 days/.test(a), `[${lang}] Créatine : ${a}`);
    const b = await txt(page, `#supp-my-list .supp-row:has-text("Oméga 3") .supp-stock`);
    ok(L ? /Reste 120 gélules · ≈ 60 jours/.test(b) : /120 capsules left · ≈ 60 days/.test(b), `[${lang}] Oméga 3 : ${b}`);
    ok(await myRow(page, "Vitamine D").locator(".supp-stock").count() === 0, `[${lang}] Vitamine D : pas de stock suivi, rien d'affiché`);
    const al = await txt(page, "#supp-stock-alert");
    ok((L ? /Bientôt plus de stock/.test(al) && /plus que 6 jours environ/.test(al) : /Running low/.test(al) && /about 6 days left/.test(al)) && /Créatine/.test(al) && !/Oméga/.test(al), `[${lang}] bandeau d'alerte : ${al}`);
    ok(await page.locator("#tab-supplements-btn.has-alert").count() === 1, `[${lang}] point d'alerte sur l'onglet Compléments`);
    const h = await page.locator("#supp-stock-alert .supp-refill").evaluate(e => e.getBoundingClientRect().height);
    ok(h >= 44, `[${lang}] bouton « racheté » assez grand (${h})`);
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `[${lang}] pas de débordement horizontal`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/stock-${lang}.png`, fullPage: true });

    if (L){
      // Cocher la prise de Créatine : le stock baisse ; décocher : il remonte
      const check = page.locator("#supp-today-list .dose-row", { hasText: "Créatine" }).locator(".dose-check");
      await check.click(); await page.waitForTimeout(800);
      ok(/Reste 25 g · ≈ 5 jours/.test(await txt(page, `#supp-my-list .supp-row:has-text("Créatine") .supp-stock`)), "prise cochée : 25 g, 5 jours");
      await check.click(); await page.waitForTimeout(800);
      ok(/Reste 30 g · ≈ 6 jours/.test(await txt(page, `#supp-my-list .supp-row:has-text("Créatine") .supp-stock`)), "prise décochée : retour à 30 g");

      // J'ai racheté un pot : 30 + 300 = 330 g, l'alerte disparaît
      await page.locator("#supp-stock-alert .supp-refill").click();
      const dlg = await txt(page, "dialog.app-dialog");
      ok(/300 g/.test(dlg) && /330 g/.test(dlg), "confirmation du rachat : " + dlg);
      await page.locator("dialog.app-dialog button.ok").click(); await page.waitForTimeout(1000);
      ok(sup(A).stock_qty === 330 && Date.parse(sup(A).stock_since) > now - 60000, "rachat enregistré : stock_qty 330, nouveau départ");
      ok(await page.locator("#supp-stock-alert").isHidden() && await page.locator("#tab-supplements-btn.has-alert").count() === 0, "alerte retirée après le rachat");
      ok(/Reste 330 g · ≈ 66 jours/.test(await txt(page, `#supp-my-list .supp-row:has-text("Créatine") .supp-stock`)), "nouveau stock affiché : 330 g, 66 jours");

      // Modifier l'Oméga 3 : champs pré-remplis, dose passée à 2 → 30 jours
      await myRow(page, "Oméga 3").locator("button[title='Modifier']").click(); await page.waitForTimeout(300);
      ok(await page.locator("#supp-stock-on").isChecked() && await page.locator("#supp-stock-left").inputValue() === "120" && await page.locator("#supp-unit").inputValue() === "gelules" && await page.locator(".time-qty").first().inputValue() === "1", "modification : stock pré-rempli");
      for (const q of await page.locator(".time-qty").all()) await q.fill("2");
      await page.locator("#supp-overlay .modal-btn.save").click(); await page.waitForTimeout(1000);
      ok(sup(B).stock_dose === 2 && sup(B).stock_qty === 120, "dose modifiée enregistrée");
      ok(/≈ 30 jours/.test(await txt(page, `#supp-my-list .supp-row:has-text("Oméga 3") .supp-stock`)), "Oméga 3 : 30 jours avec 2 gélules par prise");

      // Nouveau complément : vérifications du formulaire puis pot neuf (champ « Il me reste » vide)
      await page.locator("button.add-meal-header-btn", { hasText: "Ajouter un complément" }).click(); await page.waitForTimeout(300);
      ok(!(await page.locator("#supp-stock-on").isChecked()) && await page.locator("#supp-stock-fields").isHidden(), "nouveau complément : stock non suivi par défaut");
      await page.locator("#supp-name").fill("Magnésium");
      await page.locator("#supp-stock-on").check();
      ok(await page.locator("#supp-stock-fields").isVisible(), "case cochée : champs du stock affichés");
      if (process.env.SHOT_DIR) await page.locator("#supp-overlay .modal-sheet").screenshot({ path: `${process.env.SHOT_DIR}/stock-modal.png` });
      const save = page.locator("#supp-overlay .modal-btn.save");
      await save.click(); await page.waitForTimeout(300);
      ok(/taille du pot/.test(await txt(page, "#supp-msg")), "taille du pot obligatoire");
      await page.locator("#supp-stock-pot").fill("60"); await page.locator("#supp-unit").selectOption("gelules");
      await save.click(); await page.waitForTimeout(300);
      ok(/quantité de chaque prise/.test(await txt(page, "#supp-msg")), "quantité obligatoire pour suivre le stock");
      await page.locator(".time-qty").fill("90"); await save.click(); await page.waitForTimeout(300);
      ok(/dépasse/.test(await txt(page, "#supp-msg")), "dose plus grande que le pot refusée");
      await page.locator(".time-qty").fill("1.5"); await save.click(); await page.waitForTimeout(1000);
      const m = db.user_supplements.find(s => s.name === "Magnésium");
      ok(m && m.stock_pot === 60 && m.stock_qty === 60 && m.stock_dose === 1.5 && m.stock_unit === "gelules" && m.stock_since, "nouveau pot enregistré (60 gélules, 1,5 par prise)");
      ok(/Reste 60 gélules · ≈ 40 jours/.test(await txt(page, `#supp-my-list .supp-row:has-text("Magnésium") .supp-stock`)), "Magnésium : 40 jours");

      // Arrêter le suivi : colonnes remises à vide
      await myRow(page, "Magnésium").locator("button[title='Modifier']").click(); await page.waitForTimeout(300);
      await page.locator("#supp-stock-on").uncheck(); await save.click(); await page.waitForTimeout(1000);
      const m2 = db.user_supplements.find(s => s.name === "Magnésium");
      ok(m2.stock_qty === null && m2.stock_pot === null && m2.stock_since === null, "suivi arrêté : stock effacé");
      ok(await myRow(page, "Magnésium").locator(".supp-stock").count() === 0, "plus de ligne de stock");

      // Nom piégé : affiché sans HTML dans le bandeau
      sup(A).name = "<img src=x onerror=alert(1)>"; sup(A).stock_qty = 5; sup(A).stock_since = iso(now - 1000);
      await page.evaluate(() => loadSupplements()); await page.waitForTimeout(800);
      ok(await page.locator("#supp-stock-alert img").count() === 0 && /pot vide|plus que 1 jour/.test(await txt(page, "#supp-stock-alert")), "nom échappé + pot presque vide : " + await txt(page, "#supp-stock-alert"));
    }
    await ctx.close();
  }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})();
