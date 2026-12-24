// Accueil : lectures lancées ensemble (index.html, loadHome). Vrai code, fausse API Supabase avec 120 ms par appel.
// Vérifie le nombre d'appels, leur enchaînement, l'accord santé, les ajouts pendant le chargement et le hors ligne.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/accueil-rapide-check.js
// REF=http://localhost:8766/ : compare en plus, texte pour texte, avec une autre version du site (même données).
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
const REF = process.env.REF, LAT = 120;
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const uid = n => `99999999-0000-4000-8000-${String(n).padStart(12, "0")}`;
const at = (days, h = 12) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(d); };
const base = JSON.parse(JSON.stringify(db));
function seed(full, p = {}){
  Object.keys(db).forEach(k => delete db[k]); Object.assign(db, JSON.parse(JSON.stringify(base)));
  Object.assign(db.profiles[0], { calorie_goal: 2200, water_goal_ml: 2500, sleep_goal_hours: 8, pause_periods: [], app_mode: "both" }, p);
  let n = 1;
  if (!full){ db.workouts = []; db.exercises = []; return; }
  for (let i = 0; i < 20; i++) for (const h of [0, 1]) db.meals.push({ id: uid(n++), user_id: UID, name: "Riz blanc cuit", calories: 700 + i, protein_g: 20, carbs_g: 80, fat_g: 10, meal_type: "dejeuner", logged_at: at(-i, h) });
  db.water_logs.push({ id: uid(n++), user_id: UID, amount_ml: 750, logged_at: at(0, 0) });
  db.sleep_logs = [{ id: uid(n++), user_id: UID, sleep_date: day(0), duration_min: 435, quality: 4, created_at: at(0, 0) }];
  for (const [d, kg] of [[-20, 80], [-12, 79.2], [-9, 78.8]]) db.weight_logs.push({ id: uid(n++), user_id: UID, weight_kg: kg, logged_at: at(d, 0) });
  for (const d of [0, -2, -5, -8, -9]){ const w = uid(n++), e = uid(n++);
    db.workouts.push({ id: w, user_id: UID, name: "Jambes", scheduled_at: at(d, 0), completed: true, duration_min: 55, created_at: at(d, 0), is_deload: false });
    db.exercises.push({ id: e, workout_id: w, name: "Squat", sets: 3, reps: 8, position: 0 });
    db.workout_sets.push({ id: uid(n++), exercise_id: e, weight_kg: 100, reps: 8, completed: true, is_warmup: false, set_number: 1 }); }
}
(async () => {
  const browser = await chromium.launch(); const errors = [];
  let cut = false;
  const open = async (o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block" });
    const log = []; let t0 = Date.now();
    await ctx.route(SB + "/**", async r => { const q = r.request(), u = new URL(q.url()); if (cut) return r.abort("internetdisconnected");
      const rest = q.method() !== "OPTIONS" && u.pathname.includes("/rest/"), e = { t: Date.now() - t0, m: q.method(), n: u.pathname.split("/").pop(), url: q.url() }; if (rest) log.push(e);
      await new Promise(f => setTimeout(f, o.slow && o.slow(e) || LAT)); await api(r).catch(() => {}); e.end = Date.now() - t0; });
    await ctx.addInitScript(([k, s, l, id]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-lang-synced", id + ":" + l); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(360000)), o.lang || "fr", UID]);
    const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load|net::|Failed to fetch/.test(m.text())) errors.push(m.text()); });
    t0 = Date.now(); await page.goto((o.base || BASE) + "index.html");
    await page.waitForFunction(() => (document.getElementById("score-num") || {}).textContent !== "—", null, { timeout: 9000 }).catch(() => {});
    const score = Date.now() - t0; await page.waitForTimeout(o.wait ?? 1800);
    return { ctx, page, log, score };
  };
  const text = p => p.evaluate(() => [...document.querySelectorAll(".main-inner, #protein-gap")].map(e => e.innerText).join("\n") + [...document.querySelectorAll(".main-inner [style*='width']")].map(e => e.style.width).join() + document.getElementById("ring-fg").style.strokeDashoffset + document.getElementById("score-ring-fg").style.strokeDashoffset);
  const CASES = { "compte rempli": [true], "compte vide": [false], "sport seul": [true, { app_mode: "sport" }], "calories seules": [true, { app_mode: "nutrition" }],
    "calories selon le jour": [true, { calorie_cycling: true }], "en pause": [true, { pause_periods: [{ start: day(-1), end: day(2) }] }], "rappels coupés": [true, { notifications_enabled: false }], "livres et kJ, anglais": [true, { weight_unit: "lb", energy_unit: "kj" }, "en"] };
  let counts = [];
  for (const [name, [full, p, lang]] of Object.entries(CASES)){
    seed(full, p); const a = await open({ lang }); const ta = await text(a.page); await a.ctx.close(); counts.push(a.log.length);
    ok(!/NaN|undefined|Chargement/.test(ta) && a.log.length <= 37, `${name} : affiché en entier, ${a.log.length} appels, score à ${a.score} ms`);
    if (REF){ seed(full, p); const b = await open({ lang, base: REF }); const tb = await text(b.page); await b.ctx.close(); ok(ta === tb, `${name} : identique à l'autre version (${b.log.length} appels, score à ${b.score} ms)`); if (ta !== tb){ const x = ta.split("\n"), y = tb.split("\n"); x.forEach((l, i) => l !== y[i] && console.log("   ", l, "|", y[i])); } }
  }
  // enchaînement : l'accueil visible (avant score, rappels, semaine) tient en peu d'allers-retours
  seed(true); let { ctx, page, log } = await open();
  const consent = log.find(e => /select=health_consent_at/.test(e.url)), perso = log.filter(e => !/onboarding_completed|health_consent_at/.test(e.url) && e.m === "GET");
  ok(consent && perso.every(e => e.t >= consent.end - 5), "aucune donnée demandée avant la réponse sur l'accord santé");
  const next = log.find(e => /workouts/.test(e.n) && /completed=eq\.false/.test(e.url) && /limit=10/.test(e.url)); ok(next.t - perso[0].t < 100, "prochaine séance, eau, nuit et repas demandés ensemble");
  const dup = {}; log.filter(e => e.m === "GET" && !/onboarding_completed/.test(e.url) && !/limit=1&|xp_events/.test(e.url)).forEach(e => { if (e.t < perso[0].t + 700) dup[e.url] = (dup[e.url] || 0) + 1; });
  ok(!Object.entries(dup).some(([u, n]) => n > 1 && /water_logs|sleep_logs|meals\?select=calories&/.test(u)), "eau, nuit et repas du jour lus une seule fois");
  // hors ligne après une ouverture : ajout d'eau, total et score gardent ce qui était déjà noté
  const before = await page.textContent("#water-total"); cut = true; await ctx.setOffline(true); await page.evaluate(() => addWater(500)); await page.waitForTimeout(900);
  ok(/^0\.75/.test(before) && /^1\.25/.test(await page.textContent("#water-total")) && /Hydratation 50/.test(await page.evaluate(() => document.getElementById("score-breakdown").textContent)), "hors ligne : eau ajoutée au total et au score");
  ok(/Sommeil 9\d/.test(await page.evaluate(() => document.getElementById("score-breakdown").textContent)), "hors ligne : la nuit reste comptée dans le score");
  cut = false; await ctx.setOffline(false); await page.waitForTimeout(2500); ok(db.water_logs.filter(w => w.amount_ml === 500).length === 1, "retour du réseau : envoyée une seule fois"); await ctx.close();
  // eau ajoutée pendant le chargement (profil lent) : l'ancienne valeur ne revient pas, l'objectif reste le bon
  seed(true); let first = true; const slowProfile = e => /profiles/.test(e.n) && /select=\*/.test(e.url) && first ? (first = false, 1500) : 0;
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block" });
  await c2.route(SB + "/**", async r => { const q = r.request(); await new Promise(f => setTimeout(f, slowProfile({ n: new URL(q.url()).pathname, url: q.url() }) || 60)); await api(r).catch(() => {}); });
  await c2.addInitScript(([k, s]) => localStorage.setItem(k, s), ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(360000))]);
  page = await c2.newPage(); await page.goto(BASE + "index.html"); await page.waitForFunction(() => typeof currentUser !== "undefined" && currentUser && waterSeq > 0); await page.waitForTimeout(250);
  await page.evaluate(() => addWater(250)); await page.waitForTimeout(3000);
  ok(/^1\.00 L \/ 2\.5/.test(await page.textContent("#water-total")) && /Hydratation 40/.test(await page.evaluate(() => document.getElementById("score-breakdown").textContent)), "eau ajoutée pendant le chargement : gardée à l'écran et dans le score " + await page.textContent("#water-total")); await c2.close();
  // sans accord santé : renvoi, rien d'autre de lu
  seed(true, { health_consent_at: null }); ({ ctx, page, log } = await open({ wait: 0 })); await page.waitForURL(/consent/, { timeout: 5000 }).catch(() => {});
  ok(/consent\.html/.test(page.url()) && !log.some(e => /meals|workouts|water_logs|sleep_logs|weight_logs/.test(e.n)), "sans accord santé : page d'accord, aucune donnée lue"); await ctx.close();
  ok(!errors.length, "aucune erreur dans la page " + errors.slice(0, 4).join(" | "));
  await browser.close(); console.log(fails ? `${fails} échec(s)` : "Tout est bon"); process.exit(fails ? 1 : 0);
})().catch(e => { console.error("ÉCHEC", e); process.exit(1); });
