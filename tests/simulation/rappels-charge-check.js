// Un compte très chargé (ou malveillant) ne doit ni fausser ni bloquer les rappels des autres.
// Vrai code de supabase/functions/send-reminders/index.ts, fausse base qui, comme la vraie, rend 1 000 lignes au maximum.
// Lancer : node tests/simulation/rappels-charge-check.js   (Node 22+)
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");
const SRC = process.env.SRC || path.join(__dirname, "../../supabase/functions/send-reminders/index.ts");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rappels-"));
fs.writeFileSync(path.join(dir, "sr.ts"), fs.readFileSync(SRC, "utf8")
  .replace(/^import \{ createClient \} from .*$/m, "const { createClient } = globalThis.__fake;")
  .replace(/^import webpush from .*$/m, "const webpush = globalThis.__fake.webpush;"));
fs.writeFileSync(path.join(dir, "run.mjs"), `
let db, sent = [];
const like = (v, p) => String(v).startsWith(p.replace("%", ""));
function q(table){
  const f = []; let ord = null, lim = 1000, rg = null;
  const add = (g) => { f.push(g); return api; };
  const api = {
    select(){ return api; }, eq: (k, v) => add(r => String(r[k]) === String(v)), neq: (k, v) => add(r => String(r[k]) !== String(v)), in: (k, v) => add(r => v.includes(r[k])),
    gte: (k, v) => add(r => r[k] >= v), lte: (k, v) => add(r => r[k] <= v), gt: (k, v) => add(r => r[k] > v), like: (k, p) => add(r => like(r[k], p)), not: (k) => add(r => r[k] != null),
    order(k, o){ ord = [k, o && o.ascending === false ? -1 : 1]; return api; }, limit(n){ lim = Math.min(n, 1000); return api; }, range(a, b){ rg = [a, b + 1]; return api; },
    insert(row){ if (db[table].some(r => r.user_id === row.user_id && r.code === row.code)) return Promise.resolve({ error: 1 }); db[table].push(row); return Promise.resolve({ error: null }); },
    then(ok, ko){ let rows = (db[table] || []).filter(r => f.every(g => g(r))); if (ord) rows = rows.slice().sort((a, b) => (a[ord[0]] < b[ord[0]] ? -1 : a[ord[0]] > b[ord[0]] ? 1 : 0) * ord[1]);
      rows = rg ? rows.slice(...rg) : rows; return Promise.resolve({ data: rows.slice(0, lim), error: null }).then(ok, ko); },
  };
  return api;
}
globalThis.__fake = { createClient: () => ({ from: q, rpc: async (n) => ({ data: n === "claim_cheers" ? [] : { calosport_vapid_public: "p", calosport_vapid_private: "k", calosport_cron_secret: "s" }, error: null }) }),
  webpush: { setVapidDetails(){}, generateVAPIDKeys(){ return {}; }, async sendNotification(s, b){ sent.push({ to: s.endpoint.split("/")[3], ...JSON.parse(b) }); } } };
let handler; globalThis.Deno = { env: { get: () => "x" }, serve: h => { handler = h; } };
await import("./sr.ts");
const Real = Date;
const cron = async (iso, secret = "s") => { globalThis.Date = class extends Real { constructor(...a){ super(...(a.length ? a : [iso])); } static now(){ return new Real(iso).getTime(); } };
  sent = []; const r = await handler(new Request("http://x", { method: "POST", headers: { "x-cron-secret": secret }, body: JSON.stringify({ action: "cron" }) })); globalThis.Date = Real; return r.status; };
let bad = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) bad++; };
const noisy = "00-charge", list = ["10-anna", "20-bilal", noisy];
const hours = (h) => ({ breakfast: null, lunch: null, dinner: null, water: null, workout: null, weighin: null, weekly: null, protein: null, photo: null, supplements: null, cheers: null, ...h });
const base = (h) => { db = { profiles: list.map(id => ({ id, notifications_enabled: true, health_consent_at: "2026-01-01", lang: "fr", pause_periods: [], app_mode: "both", water_goal_ml: 2000, notif_settings: { mode: "custom", hours: hours(h) } })),
  push_subscriptions: list.map((id, i) => ({ id: "s" + i, user_id: id, endpoint: "https://fcm.googleapis.com/" + id, p256dh: "a", auth: "b" })), reminder_sends: [], meals: [], water_logs: [], weight_logs: [], workouts: [], progress_photos: [], user_supplements: [], supplement_logs: [] }; };
const to = (id) => sent.filter(s => s.to === id), DAY = "2026-12-22", many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

base({ water: 15 });
db.water_logs = [...many(5000, () => ({ user_id: noisy, amount_ml: 1, logged_at: DAY + "T09:00:00Z" })), { user_id: "10-anna", amount_ml: 2500, logged_at: DAY + "T10:00:00Z" }];
await cron(DAY + "T14:05:00Z");   // 15 h 05 à Paris
ok(!to("10-anna").length, "eau : la personne qui a bu son objectif n'est pas dérangée, malgré 5 000 lignes d'un autre compte");
ok(to("20-bilal").length === 1, "eau : la personne en retard est bien prévenue");

base({ supplements: 9 });
db.user_supplements = [...many(3000, i => ({ id: "n" + i, user_id: noisy, name: "x".repeat(5000), dosage: "y".repeat(5000), active: true, created_at: String(i).padStart(5, "0"), times: many(60, m => "08:" + String(m).padStart(2, "0")) })),
  { id: "a", user_id: "10-anna", name: "Créatine", dosage: "5 g", active: true, created_at: "1", times: ["08:00", "08:00 <b>", "99:99"] }];
let t0 = Real.now(); await cron(DAY + "T07:05:00Z");   // 8 h 05
ok(to("10-anna").length === 1 && /Créatine \\(5 g\\)/.test(to("10-anna")[0].body), "compléments : le rappel arrive malgré 3 000 compléments d'un autre compte");
ok(to(noisy).length <= 6, "compléments : 6 notifications au plus par passage (" + to(noisy).length + ")");
ok(!sent.some(s => s.tag.includes("<") || s.tag.includes("99")), "horaire illisible ignoré");

base({ supplements: 9 });
db.push_subscriptions = [...many(20000, i => ({ id: "0" + String(i).padStart(6, "0"), user_id: noisy, endpoint: "https://fcm.googleapis.com/" + noisy, p256dh: "a", auth: "b" })), { id: "z", user_id: "10-anna", endpoint: "https://fcm.googleapis.com/10-anna", p256dh: "a", auth: "b" }];
db.user_supplements = [noisy, "10-anna"].map(u => ({ id: u, user_id: u, name: "Fer", active: true, created_at: "1", times: ["08:00"] }));
t0 = Real.now(); await cron(DAY + "T07:05:00Z"); const ms = Real.now() - t0;
ok(to("10-anna").length === 1 && to(noisy).length === 10, "20 000 appareils sur un compte : 10 envois au plus, les autres servis");
ok(ms < 5000, "durée correcte (" + ms + " ms)");
ok(await cron(DAY + "T07:05:00Z", "faux") === 401 && !sent.length, "sans le secret de la tâche : refusé");
console.log(bad ? bad + " échec(s)" : "Tout est OK"); process.exit(bad ? 1 : 0);
`);
try { execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", path.join(dir, "run.mjs")], { stdio: "inherit", timeout: 60000 }); }
catch (e){ process.exitCode = 1; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
