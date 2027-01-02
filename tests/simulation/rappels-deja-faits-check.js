// Aucun rappel pour une chose déjà faite (1er janv. 2027). Aucun compte réel, aucune vraie notification.
//   PART=serveur : vrai code de send-reminders, fausse base (lecture en erreur, séance commencée, contenu de l'envoi)
//   PART=appareil : vrais offline.js et sw.js dans Chromium (rappel affiché puis retiré, rappel en retard ignoré)
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/rappels-deja-faits-check.js   (Node 22+)
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");
const PART = process.env.PART || "", BASE = process.env.BASE || "http://localhost:8765/";
let bad = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) bad++; };

function serveur(){
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "faits-"));
  fs.writeFileSync(path.join(dir, "sr.ts"), fs.readFileSync(path.join(__dirname, "../../supabase/functions/send-reminders/index.ts"), "utf8")
    .replace(/^import \{ createClient \} from .*$/m, "const { createClient } = globalThis.__fake;")
    .replace(/^import webpush from .*$/m, "const webpush = globalThis.__fake.webpush;"));
  fs.writeFileSync(path.join(dir, "run.mjs"), `
let db, sent = [], broken = "";
function q(table){ const f = []; const add = g => { f.push(g); return api; };
  const api = { select: () => api, order: () => api, limit: () => api, range: () => api, not: () => api, like: (k, p) => add(r => String(r[k]).startsWith(p.replace("%", ""))),
    eq: (k, v) => add(r => String(r[k]) === String(v)), neq: (k, v) => add(r => String(r[k]) !== String(v)), in: (k, v) => add(r => v.includes(r[k])), gte: (k, v) => add(r => r[k] >= v), lte: (k, v) => add(r => r[k] <= v), gt: () => api,
    insert(r){ db[table].push(r); return Promise.resolve({ error: null }); },
    then(a, b){ return Promise.resolve(table === broken ? { data: null, error: "panne" } : { data: (db[table] || []).filter(r => f.every(g => g(r))), error: null }).then(a, b); } };
  return api; }
globalThis.__fake = { createClient: () => ({ from: q, rpc: async n => ({ data: n === "claim_cheers" ? [] : { calosport_vapid_public: "p", calosport_vapid_private: "k", calosport_cron_secret: "s" }, error: null }) }),
  webpush: { setVapidDetails(){}, async sendNotification(s, b, o){ sent.push({ ...JSON.parse(b), o }); } } };
let handler; globalThis.Deno = { env: { get: () => "x" }, serve: h => { handler = h; } };
await import("./sr.ts");
const Real = Date, DAY0 = "2026-12-22"; let DAY = DAY0, WH = null; let bad = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) bad++; };
const run = async (hour, tables, br = "", mode = "custom") => {
  const hours = { breakfast: null, lunch: null, dinner: null, water: null, workout: null, weighin: WH, weekly: null, protein: null, photo: null, cheers: null, supplements: 1, lunch: 14, workout: 18 };
  db = { profiles: [{ id: "u", notifications_enabled: true, health_consent_at: "x", lang: "fr", pause_periods: [], app_mode: "both", created_at: "2026-01-01", notif_settings: { mode, hours } }],
    push_subscriptions: [{ id: "s", user_id: "u", endpoint: "https://fcm.googleapis.com/u" }], reminder_sends: [], ...tables }; broken = br; sent = [];
  const iso = DAY + "T" + String(hour - 1).padStart(2, "0") + ":05:00Z";
  globalThis.Date = class extends Real { constructor(...a){ super(...(a.length ? a : [iso])); } static now(){ return new Real(iso).getTime(); } };
  await handler(new Request("http://x", { method: "POST", headers: { "x-cron-secret": "s" }, body: '{"action":"cron"}' })); globalThis.Date = Real; return sent; };
const meal = [{ user_id: "u", meal_type: "dejeuner", logged_at: DAY + "T11:30:00Z", protein_g: 1 }];
let s = await run(14, {}); ok(s.length === 1 && s[0].need[0] === "lunch" && s[0].day === DAY && s[0].at > 0 && s[0].o.urgency === "high", "déjeuner pas noté : rappel envoyé, urgent, avec ce qui le rend inutile");
ok(!(await run(14, { meals: meal })).length, "déjeuner noté : pas de rappel");
ok(!(await run(14, { meals: meal }, "meals")).length, "lecture des repas en panne : pas de rappel au hasard");
const wk = (done, set) => ({ workouts: [{ user_id: "u", scheduled_at: DAY + "T17:00:00Z", completed: done, exercises: [{ workout_sets: [{ completed: set }] }] }] });
ok((await run(18, wk(false, false))).length === 1, "séance prévue : rappel"); ok(!(await run(18, wk(false, true))).length, "séance déjà commencée : pas de rappel"); ok(!(await run(18, wk(true, true))).length, "séance terminée : pas de rappel");
const su = { user_supplements: [{ id: "a", user_id: "u", name: "Fer", times: ["08:00"] }, { id: "b", user_id: "u", name: "Zinc", times: ["08:00"] }], supplement_logs: [{ user_id: "u", supplement_id: "a", scheduled_time: "08:00", log_date: DAY }] };
s = await run(8, su); ok(s.length === 1 && s[0].need.join() === "supp:b|08:00" && !/Fer/.test(s[0].body), "compléments : seulement ceux pas encore pris");
ok(!(await run(8, su, "supplement_logs")).length, "lecture des prises en panne : pas de rappel");
// Pesée : une fois par semaine (le lundi), dans les deux modes
const w = d => ({ weight_logs: d ? [{ user_id: "u", logged_at: d + "T09:00:00Z" }] : [] }); WH = 8;
for (const mode of ["custom", "smart"]){ let n = 0;
  for (let d = 21; d < 28; d++){ DAY = "2026-12-" + d; n += (await run(8, w(""), "", mode)).filter(x => x.tag === "weighin").length; }
  ok(n === 1, mode + " : un seul rappel de pesée sur 7 jours sans pesée"); DAY = "2026-12-21";
  ok((await run(8, w("2026-12-14"), "", mode)).length === 1, mode + " : pesé lundi dernier un peu plus tard, rappel ce lundi");
  ok(!(await run(8, w("2026-12-17"), "", mode)).length, mode + " : pesé jeudi, pas de rappel le lundi"); }
process.exit(bad ? 1 : 0);`);
  try { execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", path.join(dir, "run.mjs")], { stdio: "inherit", timeout: 60000 }); }
  catch (e){ bad++; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

async function appareil(){   // channel "chromium" : la version allégée refuse les notifications
  const { chromium } = require("playwright");
  const b = await chromium.launch({ channel: "chromium" }), ctx = await b.newContext({ permissions: ["notifications"], bypassCSP: true }), page = await ctx.newPage();
  await ctx.grantPermissions(["notifications"], { origin: new URL(BASE).origin });
  let net = true;
  await page.route("**/rest/v1/**", r => net ? r.fulfill({ status: 201, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: "" }) : r.abort());
  await page.goto(BASE + "aide.html");   // page publique : ni connexion ni Supabase
  await page.evaluate(() => { window.SUPABASE_URL = "https://x.supabase.co"; });
  await page.addScriptTag({ url: "offline.js" });
  await page.evaluate(async () => { await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready; });
  const cdp = await ctx.newCDPSession(page); let reg = null;
  cdp.on("ServiceWorker.workerRegistrationUpdated", e => { for (const r of e.registrations) reg = r.registrationId; });
  await cdp.send("ServiceWorker.enable"); for (let i = 0; i < 50 && !reg; i++) await page.waitForTimeout(100);
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  const push = async (need, at, tag = "meal") => { await cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(BASE).origin, registrationId: reg, data: JSON.stringify({ title: "T", body: "B", tag, need, at, day: today }) }); await page.waitForTimeout(500); };
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => n.tag));
  const write = async (table, body, method = "POST") => { await page.evaluate(([t, b, m]) => window.offlineFetch("https://x.supabase.co/rest/v1/" + t, { method: m, body: JSON.stringify(b) }), [table, body, method]); await page.waitForTimeout(400); };
  const clear = () => page.evaluate(async () => { (await (await navigator.serviceWorker.ready).getNotifications()).forEach(n => n.close()); });
  const now = () => Date.now();

  const sentAt = now(); await push(["dinner"], sentAt); ok((await shown()).length === 1, "rappel du dîner affiché tant que rien n'est noté");
  await write("meals", { meal_type: "gouter", name: "x" }); ok((await shown()).length === 1, "un goûter noté ne retire pas le rappel du dîner");
  await write("meals", { meal_type: "diner", name: "x", logged_at: "2026-01-01T19:00:00Z" }); ok((await shown()).length === 1, "un dîner noté pour un jour passé non plus");
  await write("meals", [{ meal_type: "diner", name: "x" }]); ok(!(await shown()).length, "dîner noté : le rappel disparaît du téléphone");
  await push(["dinner"], sentAt); ok(!(await shown()).length, "rappel envoyé avant mais arrivé après : pas affiché");
  await push(["dinner"], now() + 5000); ok((await shown()).length === 1, "rappel envoyé après (dîner supprimé entre-temps) : affiché"); await clear();
  await push(["supp:a|08:00", "supp:b|08:00"], now(), "supp-08:00");
  await write("supplement_logs", { supplement_id: "a", scheduled_time: "08:00", log_date: today }); ok((await shown()).length === 1, "compléments : un sur deux pris, le rappel reste");
  await write("supplement_logs", { supplement_id: "b", scheduled_time: "08:00", log_date: today }); ok(!(await shown()).length, "compléments : tous pris, il disparaît");
  for (const [code, table, body, m] of [["water", "water_logs", { amount_ml: 250 }], ["weighin", "weight_logs", { weight_kg: 70 }], ["workout", "workout_sets?id=eq.1", { completed: true, completed_at: new Date().toISOString() }, "PATCH"], ["photo", "progress_photos", { a: 1 }]]){
    await push([code], now(), code); const before = (await shown()).length; await write(table, body, m); ok(before === 1 && !(await shown()).length, code + " : fait, le rappel disparaît");
  }
  net = false; await write("meals", { meal_type: "dejeuner", name: "x" }); await push(["lunch"], now() + 5000); ok(!(await shown()).length, "repas noté sans réseau : rappel envoyé ensuite pas affiché");
  await page.evaluate(() => window.offlineClearAll()); await push(["lunch"], sentAt); ok((await shown()).length === 1, "déconnexion : repères effacés"); await clear();
  await push(undefined, undefined, "test"); ok((await shown()).length === 1, "notification sans ces informations (essai, encouragement) : toujours affichée");
  await b.close();
}
(async () => { if (PART !== "appareil") serveur(); if (PART !== "serveur") await appareil(); console.log(bad ? bad + " échec(s)" : "Tout est OK"); process.exit(bad ? 1 : 0); })();
