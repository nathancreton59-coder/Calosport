// Test du mode hors ligne (chantier 9) : vrai supabase.js, fausse API Supabase interceptée, coupure réseau simulée.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/offline-check.js (BASE=… pour un autre port)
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
    const [, neg, op, raw] = m; const val = row[k]; let ok = true;
    const c = (a, b) => { const na = +a, nb = +b; if (!isNaN(na) && !isNaN(nb) && typeof a !== "string") return na - nb; const da = Date.parse(a), d2 = Date.parse(b); if (!isNaN(da) && !isNaN(d2)) return da - d2; return a < b ? -1 : a > b ? 1 : 0; };
    if (op === "eq") ok = String(val) === raw; else if (op === "neq") ok = String(val) !== raw;
    else if (op === "is") ok = raw === "null" ? val == null : String(val) === raw;
    else if (op === "in") ok = raw.replace(/^\(|\)$/g, "").split(",").map(x => x.replace(/"/g, "")).includes(String(val));
    else if (op === "ilike" || op === "like") ok = true;
    else if (val == null) ok = false; else { const r = c(val, raw); ok = op === "gt" ? r > 0 : op === "gte" ? r >= 0 : op === "lt" ? r < 0 : r <= 0; }
    if (neg) ok = !ok; if (!ok) return false;
  }
  return true;
}
function embed(table, rows, select){
  if (!select) return rows;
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
    let rows = db[t].filter(r => match(r, P)); if (P.get("limit")) rows = rows.slice(0, +P.get("limit"));
    rows = embed(t, rows, P.get("select"));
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
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" }); // français : le test cherche les noms français
  const errors = [];
  await ctx.route(SB + "/**", api);
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  // Session EXPIRÉE stockée (cas typique : appli ouverte à la salle après plus d'une heure)
  await ctx.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600))]);
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(page.url() + " : " + e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|ERR_INTERNET|Failed to fetch|net::/.test(m.text())) errors.push(page.url() + " : " + m.text()); });

  // 1. En ligne : on ouvre les pages (copies + service worker)
  await page.goto(BASE + "index.html"); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload();
  for (const p of ["calories.html", "sport.html", "index.html"]){ await page.goto(BASE + p); await page.waitForTimeout(2500); }
  ok(await page.evaluate(() => !!navigator.serviceWorker.controller), "service worker actif");

  // 2. Hors ligne + session expirée
  await page.evaluate(() => { const k = "sb-chudgiyvesnjftggbpyx-auth-token"; const s = JSON.parse(localStorage.getItem(k)); s.expires_at = Math.floor(Date.now()/1000) - 600; localStorage.setItem(k, JSON.stringify(s)); });
  await ctx.setOffline(true);
  const t0 = Date.now();
  await page.goto(BASE + "calories.html"); await page.waitForTimeout(2500);
  ok(!page.url().includes("login.html"), "hors ligne + session expirée : pas renvoyé vers la connexion (" + page.url().split("/").pop() + ")");
  ok(Date.now() - t0 < 8000, "page Nutrition ouverte sans réseau en " + (Date.now() - t0) + " ms");
  const banner = await page.locator("#offline-banner").textContent().catch(() => "");
  ok(/Hors ligne|Offline/.test(banner || ""), "bandeau hors ligne : " + banner);
  // Repas noté hors ligne (même code que le bouton Ajouter)
  await page.evaluate(async () => {
    selectedFood = (await supabaseClient.from("food_library").select("*").limit(1)).data?.[0] || { id: "44444444-4444-4444-8444-444444444444", name: "Riz blanc cuit", calories_per_100g: 130, protein_per_100g: 2.7, carbs_per_100g: 28, fat_per_100g: 0.3 };
  });
  const hasForm = await page.evaluate(() => !!document.getElementById("m-weight"));
  ok(hasForm, "formulaire repas présent");
  await page.evaluate(async () => { document.getElementById("m-weight").value = "200"; document.getElementById("submit-meal-btn").disabled = false; await submitMeal({ preventDefault(){} }); });
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => document.body.innerText.includes("Riz blanc cuit")), "le repas noté hors ligne s'affiche dans la liste");
  ok((await page.evaluate(() => offlinePendingCount())) >= 1, "repas gardé dans la file d'attente");
  ok(db.meals.length === 0, "rien envoyé tant que hors ligne");

  // 3. Séance hors ligne
  await page.goto(BASE + "sport.html"); await page.waitForTimeout(3000);
  ok(await page.evaluate(() => document.body.innerText.includes("Développé couché")), "séance du jour visible hors ligne");
  // Forme du jour (chantier 26) : notée hors ligne aussi
  const launching = page.evaluate(async () => { await launchLiveSession(); });
  ok(!!(await page.waitForSelector("dialog.rd-dialog[open]", { timeout: 20000 }).catch(() => null)), "forme du jour demandée hors ligne");
  await page.evaluate(() => document.querySelectorAll(".rd-dialog input[type=range]").forEach((r, i) => { r.value = i === 2 ? 5 : 1; r.dispatchEvent(new Event("input")); }));
  await page.click(".rd-dialog button[data-act=next]"); await page.waitForTimeout(200);
  await page.click(".rd-dialog button[data-act=keep]");
  await launching;
  await page.waitForTimeout(800);
  await page.evaluate(() => { const r = document.getElementById("set-row-0"); const w = r.querySelector(".set-weight"); if (w) w.value = "60"; const re = r.querySelector(".set-reps"); if (re) re.value = "10"; validateSet(0); });
  await page.waitForTimeout(500);
  await page.evaluate(async () => { goToSummary(); await new Promise(r => setTimeout(r, 300)); const d = document.getElementById("summary-duration"); if (d) d.value = "45"; await finishWorkout(); });
  await page.waitForTimeout(1500);
  const pending = await page.evaluate(() => offlinePendingCount());
  ok(pending >= 3, "séance gardée dans la file (" + pending + " envois en attente)");

  // 4. Retour du réseau
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  for (let i = 0; i < 40 && (await page.evaluate(() => offlinePendingCount())); i++) await page.waitForTimeout(500);
  ok((await page.evaluate(() => offlinePendingCount())) === 0, "file vidée après retour du réseau");
  ok(db.meals.length === 1, "repas envoyé une seule fois (" + db.meals.length + ")");
  ok(db.meals[0] && Date.parse(db.meals[0].logged_at) <= Date.now() - 3000, "heure du repas = heure où il a été noté");
  const sets = db.workout_sets.filter(s => s.exercise_id === "33333333-3333-4333-8333-333333333333");
  ok(sets.length === 1 && sets[0].completed && +sets[0].weight_kg === 60, "série envoyée une seule fois (" + sets.length + ", " + (sets[0] && sets[0].weight_kg) + " kg)");
  ok(db.workouts[0].completed === true && db.workouts[0].duration_min === 45, "séance marquée terminée");
  await page.evaluate(() => offlineFlush()); await page.waitForTimeout(500);
  ok(db.meals.length === 1 && db.workout_sets.length === 1, "second envoi : pas de doublon");
  ok((db.readiness_logs || []).length === 1 && db.readiness_logs[0].sleep === 1 && db.readiness_logs[0].soreness === 5, "forme du jour envoyée une seule fois (" + (db.readiness_logs || []).length + ")");

  // 5. Coupure au mauvais moment : la base enregistre, la réponse se perd -> renvoi sans doublon
  await page.goto(BASE + "calories.html"); await page.waitForTimeout(2000);
  dropNextMealResponse = true;
  await page.evaluate(async () => { selectedFood = { id: "44444444-4444-4444-8444-444444444444", name: "Riz blanc cuit", calories_per_100g: 130, protein_per_100g: 2.7, carbs_per_100g: 28, fat_per_100g: 0.3 }; document.getElementById("m-weight").value = "100"; document.getElementById("submit-meal-btn").disabled = false; await submitMeal({ preventDefault(){} }); });
  for (let i = 0; i < 60 && (await page.evaluate(() => offlinePendingCount())); i++) await page.waitForTimeout(500);
  ok(db.meals.length === 2, "coupure pendant l'envoi : 1 seul repas créé (" + db.meals.length + " au total)");

  // 5 bis. Ajout groupé (« Comme hier ») : identifiant et heure dans la liste des colonnes
  await page.evaluate(async () => { await supabaseClient.from("meals").insert([{ user_id: currentUser.id, name: "A", calories: 1 }, { user_id: currentUser.id, name: "B", calories: 2 }]); });
  const cols = decodeURIComponent(new URL(lastMealPostUrl).searchParams.get("columns") || "");
  ok(/"id"/.test(cols) && /"logged_at"/.test(cols) && db.meals.length === 4, "ajout groupé : colonnes " + cols);

  // 6. Déconnexion : file et copies effacées
  await ctx.setOffline(true);
  await page.evaluate(async () => { await supabaseClient.from("meals").insert({ user_id: currentUser.id, name: "Pomme", calories: 50, weight_g: 100 }); });
  ok((await page.evaluate(() => offlinePendingCount())) === 1, "repas en attente avant déconnexion");
  page.once("dialog", d => d.accept());
  const clicked = page.evaluate(() => logout());
  await page.waitForTimeout(800);
  const dlg = await page.locator("dialog.app-dialog").count();
  ok(dlg === 1, "avertissement avant de perdre les envois en attente");
  if (dlg) await page.locator("dialog.app-dialog button.ok").click();
  await clicked.catch(() => {}); await page.waitForTimeout(1500);
  const left = await page.evaluate(() => new Promise(res => { const r = indexedDB.open("calosport-offline"); r.onsuccess = () => { const d = r.result; const t = d.transaction(["queue", "reads"]); let n = 0; t.objectStore("queue").count().onsuccess = e => n += e.target.result; t.objectStore("reads").count().onsuccess = e => n += e.target.result; t.oncomplete = () => res(n); }; }));
  ok(left === 0, "déconnexion : file et copies effacées (" + left + ")");

  console.log("\nErreurs JS : " + (errors.length ? "\n  " + [...new Set(errors)].join("\n  ") : "aucune"));
  console.log("Écritures reçues : " + JSON.stringify(writes.map(w => w.method + " " + w.table)));
  console.log(fails ? `\n${fails} ÉCHEC(S)` : "\nTOUT OK");
  await browser.close(); process.exit(fails ? 1 : 0);
})();
