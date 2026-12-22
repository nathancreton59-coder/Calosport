// Test du rappel « Photo du mois » (chantier 44) : vrai code de supabase/functions/send-reminders/index.ts,
// exécuté par Node (types retirés) avec un faux Supabase et un faux web-push. Aucun compte réel.
// Lancer : node tests/simulation/photo-reminder-check.js   (Node 22+)
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");

const SRC = path.join(__dirname, "../../supabase/functions/send-reminders/index.ts");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "photo-rem-"));
let code = fs.readFileSync(SRC, "utf8")
  .replace(/^import \{ createClient \} from .*$/m, "const { createClient } = globalThis.__fake;")
  .replace(/^import webpush from .*$/m, "const webpush = globalThis.__fake.webpush;");
fs.writeFileSync(path.join(dir, "sr.ts"), code);

const runner = `
const UID = (n) => "0000000" + n + "-0000-4000-8000-000000000000";
let db, sent;
function q(table){
  let rows = () => (db[table] || []).slice(); const f = [];
  const api = {
    select(){ return api; }, eq(k, v){ f.push((r) => String(r[k]) === String(v)); return api; },
    in(k, v){ f.push((r) => v.includes(r[k])); return api; }, gte(k, v){ f.push((r) => r[k] >= v); return api; },
    lte(k, v){ f.push((r) => r[k] <= v); return api; }, lt(k, v){ f.push((r) => r[k] < v); return api; },
    gt(k, v){ f.push((r) => r[k] > v); return api; }, neq(k, v){ f.push((r) => String(r[k]) !== String(v)); return api; },
    is(k, v){ f.push((r) => v === null ? r[k] == null : r[k] === v); return api; }, not(){ return api; },
    order(){ return api; }, range(a, b){ const all = rows; rows = () => all().slice(a, b + 1); return api; }, limit(){ return api; }, maybeSingle(){ return api; },
    delete(){ return api; },
    insert(row){ const key = row.user_id + ":" + row.code + ":" + row.day;
      if (db.reminder_sends.some((r) => r.user_id + ":" + r.code + ":" + r.day === key)) return Promise.resolve({ error: { m: "dup" } });
      db.reminder_sends.push(row); return Promise.resolve({ error: null }); },
    then(res, rej){ return Promise.resolve({ data: rows().filter((r) => f.every((g) => g(r))), error: null }).then(res, rej); },
  };
  return api;
}
globalThis.__fake = {
  createClient: () => ({ from: q, rpc: async () => ({ data: { calosport_vapid_public: "p", calosport_vapid_private: "k", calosport_cron_secret: "s" }, error: null }) }),
  webpush: { setVapidDetails(){}, generateVAPIDKeys(){ return {}; }, async sendNotification(sub, body){ sent.push({ ep: sub.endpoint.split("/").pop(), ...JSON.parse(body) }); } },
};
let handler;
globalThis.Deno = { env: { get: () => "x" }, serve: (h) => { handler = h; } };
await import("./sr.ts");

const RealDate = Date;
async function cron(iso){
  globalThis.Date = class extends RealDate { constructor(...a){ super(...(a.length ? a : [iso])); } static now(){ return new RealDate(iso).getTime(); } };
  sent = [];
  await handler(new Request("http://x", { method: "POST", headers: { "x-cron-secret": "s" }, body: JSON.stringify({ action: "cron" }) }));
  globalThis.Date = RealDate;
  return sent;
}
const prof = (n, extra = {}) => ({ id: UID(n), notifications_enabled: true, health_consent_at: "2026-01-01", lang: "fr", pause_periods: [],
  notif_settings: { mode: "smart", hours: { breakfast: null, lunch: null, dinner: null, water: null, workout: null, weighin: null, weekly: null, protein: null } }, ...extra });
function reset(){
  db = {
    push_subscriptions: [1,2,3,4,5,6,7,8,9].map((n) => ({ id: "s" + n, user_id: UID(n), endpoint: "https://fcm.googleapis.com/ep" + n, p256dh: "a", auth: "b" })),
    profiles: [
      prof(1),                                               // photo il y a 40 jours → rappel
      prof(2),                                               // photo il y a 10 jours → rien
      prof(3),                                               // jamais de photo, intelligent → rien
      prof(4, { notif_settings: { mode: "custom", hours: { photo: 11 } } }), // jamais de photo, heure choisie 11 h → rappel
      prof(5, { pause_periods: [{ start: "2026-12-01", end: "2026-12-31" }] }), // en pause → rien
      prof(6, { lang: "en" }),                               // anglais, photo ancienne → rappel en anglais
      prof(7, { notif_settings: { mode: "smart", hours: { photo: null } } }),  // coupé → rien
      prof(8, { app_mode: "sport" }),                        // usage « carnet de sport » → rappel quand même
      prof(9, { app_mode: "nutrition" }),                    // usage « compteur de calories » → rappel quand même
    ],
    progress_photos: [
      { user_id: UID(1), taken_at: "2026-10-27", created_at: "2026-10-27T10:00:00Z", weight_kg: 80 },
      { user_id: UID(2), taken_at: "2026-11-26", created_at: "2026-11-26T10:00:00Z", weight_kg: 80 },
      { user_id: UID(5), taken_at: "2026-09-01", created_at: "2026-09-01T10:00:00Z" },
      { user_id: UID(6), taken_at: "2026-09-01", created_at: "2026-09-01T10:00:00Z" },
      { user_id: UID(7), taken_at: "2026-09-01", created_at: "2026-09-01T10:00:00Z" },
      { user_id: UID(8), taken_at: "2026-09-01", created_at: "2026-09-01T10:00:00Z" },
      { user_id: UID(9), taken_at: "2026-09-01", created_at: "2026-09-01T10:00:00Z" },
    ],
    meals: [], water_logs: [], weight_logs: [], workouts: [], reminder_sends: [], user_supplements: [], supplement_logs: [],
  };
}
let ok = 0, ko = 0;
const check = (name, cond) => { if (cond) ok++; else { ko++; console.log("ÉCHEC :", name); } };

// Dimanche 6 déc. 2026, 11 h 05 à Paris = 10 h 05 UTC (1er dimanche du mois)
reset();
let s = await cron("2026-12-06T10:05:00Z");
const to = (n) => s.filter((x) => x.ep === "ep" + n);
check("photo ancienne → rappel", to(1).length === 1 && to(1)[0].tag === "photo");
check("texte générique FR", to(1)[0]?.title === "📸 Ta photo du mois" && !/\\d/.test(to(1)[0].body));
check("lien vers les photos", to(1)[0]?.url === "progress.html?photo=1#photos");
check("photo récente → rien", to(2).length === 0);
check("intelligent sans photo → rien", to(3).length === 0);
check("heure choisie sans photo → rappel", to(4).length === 1);
check("mode pause → rien", to(5).length === 0);
check("anglais", to(6)[0]?.title === "📸 Your monthly photo");
check("coupé → rien", to(7).length === 0);
check("usage sport → rappel", to(8).length === 1);
check("usage calories → rappel", to(9).length === 1);
check("pas de poids ni chiffre dans la notification", s.every((x) => !/kg|\\d/.test(x.body)));
// Relance à la même heure : pas de doublon
s = await cron("2026-12-06T10:20:00Z");
check("pas de doublon", s.filter((x) => x.tag === "photo").length === 0);
// Autre heure du même dimanche : rien
reset(); s = await cron("2026-12-06T12:05:00Z");
check("pas à 13 h", s.filter((x) => x.tag === "photo").length === 0);
// 2e dimanche du mois : rien
reset(); s = await cron("2026-12-13T10:05:00Z");
check("pas le 2e dimanche", s.filter((x) => x.tag === "photo").length === 0);
// Lundi 7 déc. : rien
reset(); s = await cron("2026-12-07T10:05:00Z");
check("pas un lundi", s.filter((x) => x.tag === "photo").length === 0);
// Limite de 3 par jour en mode intelligent : déjà 3 rappels envoyés aujourd'hui → rien
reset(); db.reminder_sends.push(...["lunch","water","dinner"].map((c) => ({ user_id: UID(1), code: c, day: "2026-12-06" })));
s = await cron("2026-12-06T10:05:00Z");
check("limite de 3 par jour", s.filter((x) => x.ep === "ep1").length === 0);
// Heure d'hiver / d'été : 1er dimanche de juin à 11 h Paris = 9 h UTC
reset(); db.progress_photos = []; db.profiles = [prof(4, { notif_settings: { mode: "custom", hours: { photo: 11 } } })];
s = await cron("2027-06-06T09:05:00Z");
check("juin, heure d'été", s.filter((x) => x.tag === "photo").length === 1);
console.log(ok + " contrôles OK, " + ko + " échec(s)");
process.exit(ko ? 1 : 0);
`;
fs.writeFileSync(path.join(dir, "run.mjs"), runner);
try { execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", path.join(dir, "run.mjs")], { stdio: "inherit" }); }
catch { process.exitCode = 1; }
finally { fs.rmSync(dir, { recursive: true, force: true }); }
