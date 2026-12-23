// Encourager un ami (chantier 77, schema_v81). Aucun compte réel.
//  - PART=serveur : vrai code de send-reminders exécuté par Node avec un faux Supabase et un faux web-push (nuit, pause,
//    réglage coupé, sans appareil, anglais, regroupement, 3 par jour, panne), et mêmes phrases partout ;
//  - PART=ecran : Social et Réglages avec la fausse base, FR / EN, téléphone et ordinateur, clair et sombre.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/encourager-check.js   (SHOTS=dossier : captures)
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, "../..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
let ok = 0; const problems = [];
const check = (cond, msg) => { if (cond) ok++; else problems.push(msg); };

function serveur(){
  // ---------- mêmes phrases dans l'appli, le dictionnaire, la fonction et la base ----------
  const { app, en } = new Function(`const window = {}; let all = {}; const i18nAdd = o => Object.assign(all, o);
    ${read("cheers.js").match(/const CHEER_PHRASES = \{[\s\S]*?\n\};/)[0]}
    ${read("i18n-en.js").match(/i18nAdd\(\{\n  "Encourager":[\s\S]*?\n\}\);/)[0]} return { app: CHEER_PHRASES, en: all };`)();
  const keys = Object.keys(app), ts = read("supabase/functions/send-reminders/index.ts");
  const blocs = [...ts.slice(ts.indexOf("const CHEER_TEXT")).matchAll(/phrases: (\{[\s\S]*?\n    \})/g)].slice(0, 2).map(m => new Function("return " + m[1])());
  check(keys.length === 6 && JSON.stringify(blocs[0]) === JSON.stringify(app), "phrases FR différentes entre cheers.js et send-reminders");
  check(keys.every(k => en[app[k]] && en[app[k]] === blocs[1][k]), "phrases EN différentes entre i18n-en.js et send-reminders");
  const lists = [...read("supabase/migrations/schema_v81.sql").matchAll(/(?:phrase in|not in) \(('bravo'[^)]*)\)/g)].map(m => m[1].replace(/['\s]/g, ""));
  check(lists.length === 2 && lists.every(l => l === keys.join(",")), "clés différentes dans la migration");

  // ---------- envoi ----------
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheers-"));
  fs.writeFileSync(path.join(dir, "sr.ts"), ts
    .replace(/^import \{ createClient \} from .*$/m, "const { createClient } = globalThis.__fake;")
    .replace(/^import webpush from .*$/m, "const webpush = globalThis.__fake.webpush;"));
  fs.writeFileSync(path.join(dir, "run.mjs"), `
let db, sent, claims, claimError = null;
function q(table){
  let rows = () => (db[table] || []).slice(); const f = [];
  const api = { select: () => api, order: () => api, limit: () => api, not: () => api, neq: () => api, gt: () => api, delete: () => api,
    eq(k, v){ f.push(r => String(r[k]) === String(v)); return api; }, in(k, v){ f.push(r => v.includes(r[k])); return api; },
    gte: () => api, lte: () => api, like(k, v){ f.push(r => String(r[k]).startsWith(v.replace("%", ""))); return api; },
    range(a, b){ const all = rows; rows = () => all().slice(a, b + 1); return api; },
    insert(row){ if (db.reminder_sends.some(r => r.user_id === row.user_id && r.code === row.code && r.day === row.day)) return Promise.resolve({ error: { m: "dup" } });
      db.reminder_sends.push(row); return Promise.resolve({ error: null }); },
    then(a, b){ return Promise.resolve({ data: rows().filter(r => f.every(g => g(r))), error: null }).then(a, b); } };
  return api;
}
globalThis.__fake = {
  createClient: () => ({ from: q, rpc: async (n) => {
    if (n === "claim_cheers"){ claims++; if (claimError) return { data: null, error: claimError }; const c = db.cheers; db.cheers = []; return { data: c, error: null }; }
    return { data: { calosport_vapid_public: "p", calosport_vapid_private: "k", calosport_cron_secret: "s" }, error: null }; } }),
  webpush: { setVapidDetails(){}, async sendNotification(s, body){ sent.push({ to: s.user || s.endpoint.split("/").pop(), ...JSON.parse(body) }); } },
};
let handler; globalThis.Deno = { env: { get: () => "x" }, serve: h => { handler = h; } };
console.error = () => {};
await import("./sr.ts");
const RealDate = Date;
async function cron(iso, secret = "s"){
  globalThis.Date = class extends RealDate { constructor(...a){ super(...(a.length ? a : [iso])); } static now(){ return new RealDate(iso).getTime(); } };
  sent = []; claims = 0;
  const res = await handler(new Request("http://x", { method: "POST", headers: { "x-cron-secret": secret }, body: JSON.stringify({ action: "cron" }) }));
  globalThis.Date = RealDate; return { status: res.status, body: await res.json() };
}
const off = { breakfast: null, lunch: null, dinner: null, water: null, workout: null, weighin: null, weekly: null, protein: null, photo: null };
const prof = (id, x = {}) => ({ id, notifications_enabled: true, health_consent_at: "2026-01-01", lang: "fr", pause_periods: [], notif_settings: { mode: "smart", hours: off }, ...x });
const c = (id, x = {}) => ({ recipient_id: id, n: 1, phrase: "bravo", name: "Léa", ...x });
function reset(){ db = {
  push_subscriptions: ["a", "en", "pause", "supp", "coupe", "tout", "vide", "sansnom"].map(u => ({ id: "s" + u, user_id: u, endpoint: "https://fcm.googleapis.com/" + u, p256dh: "a", auth: "b" })),
  profiles: [prof("a"), prof("en", { lang: "en" }), prof("pause", { pause_periods: [{ start: "2026-12-20", end: "2026-12-26" }] }),
    prof("supp", { pause_periods: [{ start: "2026-12-20", end: "2026-12-26", supp: true }] }),
    prof("coupe", { notif_settings: { mode: "smart", hours: { ...off, cheers: null } } }), prof("tout", { notifications_enabled: false }), prof("vide", { notif_settings: null, notif_meals: false, notif_water: false, notif_workouts: false, notif_weighin: false }), prof("sansnom")],
  cheers: ["a", "pause", "supp", "coupe", "tout", "vide", "sansappareil"].map(u => c(u)).concat(c("en", { n: 3, phrase: "pas" }), c("sansnom", { name: null, n: 2 })),
  reminder_sends: [], meals: [], water_logs: [], weight_logs: [], workouts: [], user_supplements: [], supplement_logs: [], progress_photos: [] }; }
const out = []; const check = (b, m) => out.push([!!b, m]); const to = u => sent.filter(x => x.to === u);

reset(); await cron("2026-12-22T13:05:00Z"); // 14 h 05 à Paris
check(to("a").length === 1 && to("a")[0].title === "Léa t'encourage 💪" && to("a")[0].body === "Bravo, continue comme ça !" && to("a")[0].url === "social.html", "notification FR " + JSON.stringify(to("a")));
check(to("en")[0]?.title === "Léa and 2 other friends are cheering you on 💪" && !/pas|small/.test(to("en")[0].body), "regroupés, EN");
check(to("sansnom")[0]?.title === "Un ami et 1 autre ami t'encouragent 💪", "sans nom " + to("sansnom")[0]?.title);
check(to("vide").length === 1, "activé par défaut");
for (const u of ["pause", "supp", "coupe", "tout", "sansappareil"]) check(!to(u).length, u + " : notifié");
await cron("2026-12-22T14:05:00Z"); check(!sent.length, "rien ne ressort au passage suivant");

for (const [iso, h, day] of [["2026-12-22T06:05:00Z", 7, 0], ["2026-12-22T07:05:00Z", 8, 1], ["2026-12-22T19:05:00Z", 20, 1], ["2026-12-22T20:05:00Z", 21, 0], ["2026-12-22T23:05:00Z", 0, 0], ["2027-07-01T06:05:00Z", 8, 1], ["2027-07-01T19:05:00Z", 21, 0]]){
  reset(); await cron(iso); check(claims === day && to("a").length === day, h + " h : " + claims + " prise(s), " + to("a").length + " envoi(s)");
}
// 3 par jour, sans manger la place des rappels
reset(); let n = 0;
for (const h of ["08", "10", "12", "14", "16"]){ db.cheers = [c("a")]; await cron("2026-12-22T" + h + ":05:00Z"); n += to("a").length; }
check(n === 3, "3 par jour au plus : " + n);
db.profiles = [prof("a", { notif_settings: { mode: "smart", hours: { ...off, workout: 18 } } })]; db.workouts = [{ user_id: "a", scheduled_at: "2026-12-22T17:00:00Z", completed: false }]; db.cheers = [];
await cron("2026-12-22T17:05:00Z"); check(to("a").length === 1 && to("a")[0].tag === "workout", "les encouragements comptent dans la limite des rappels");
// panne ou base pas encore à jour : les rappels partent quand même
reset(); claimError = { message: "function not found" }; db.profiles = [prof("a", { notif_settings: { mode: "smart", hours: { ...off, workout: 18 } } })]; db.workouts = [{ user_id: "a", scheduled_at: "2026-12-22T17:00:00Z", completed: false }];
const r = await cron("2026-12-22T17:05:00Z"); check(r.status === 200 && to("a").length === 1, "une panne arrête les rappels"); claimError = null;
reset(); const bad = await cron("2026-12-22T13:05:00Z", "faux"); check(bad.status === 401 && !claims, "sans le secret : rien");
console.log(JSON.stringify(out));
`);
  try {
    const res = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", path.join(dir, "run.mjs")], { encoding: "utf8" });
    JSON.parse(res.trim().split("\n").pop()).forEach(([b, m]) => check(b, "[serveur] " + m));
  } catch (e){ problems.push("[serveur] arrêt : " + String(e.stderr || e.message).slice(0, 500)); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

async function ecran(){
  const { chromium } = require("playwright");
  const P = require("./personas.js");
  const MOCK = fs.readFileSync(__dirname + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(__dirname + "/schema.json", "utf8"));
  const BASE = process.env.BASE || "http://localhost:8765/";
  const p = P.all().find(x => !x.fresh && x.type === "intensif");
  const browser = await chromium.launch();
  await Promise.all([{ lang: "fr", w: 390, h: 844, mobile: true, theme: "light" }, { lang: "en", w: 390, h: 844, mobile: true, theme: "dark" }, { lang: "fr", w: 1280, h: 800, theme: "dark" }].map(async v => {
    const tag = `[${v.lang} ${v.w}px ${v.theme}]`, fr = v.lang === "fr";
    const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: process.env.SHOTS ? 2 : 1, hasTouch: !!v.mobile, isMobile: !!v.mobile, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris", acceptDownloads: true });
    const db = P.buildDb(p), now = Date.now(), at = h => new Date(now - h * 3600e3).toISOString();
    (db.profiles || []).forEach(x => { x.tutorial_done_at = at(0); x.theme_preference = v.theme; });
    db.__friends = [
      { friendship_id: "f1", friend_id: "ami-lea", username: "lea", full_name: "Léa Martin", status: "accepted", xp_total: 900 },
      { friendship_id: "f2", friend_id: "ami-tom", username: "tom", full_name: "Tom <img src=x onerror=window.__xss=1>\"'", status: "accepted", xp_total: 100 },
      { friendship_id: "f3", friend_id: "x", username: "zoe", full_name: "Zoé", status: "pending", is_incoming_request: true }];
    db.__cheers = { received: [
      { id: "c1", friend_id: "ami-tom", name: "Tom <img src=x onerror=window.__xss=1>\"'", phrase: "courage", created_at: at(0), seen: false },
      { id: "c2", friend_id: "ami-lea", name: "Léa Martin", phrase: "repos", created_at: at(24), seen: true },
      { id: "c3", friend_id: "ami-lea", name: null, phrase: "pas", created_at: at(72), seen: true },
      { id: "c4", friend_id: "ami-lea", name: "Léa Martin", phrase: "bravo", created_at: at(96), seen: true },
      { id: "c5", friend_id: "ami-lea", name: "Léa Martin", phrase: "inconnue", created_at: at(97), seen: true }], sent: [] };
    await ctx.addInitScript(({ s, v }) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-lang", v.lang);
      localStorage.setItem("calosport-theme-pref", v.theme); localStorage.setItem("calosport-theme-resolved", v.theme); }, { s: JSON.stringify(db), v });
    await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    const simdb = () => page.evaluate(() => JSON.parse(localStorage.getItem("simdb")));
    const wait = ms => page.waitForTimeout(ms);
    const shot = async (n, full = true) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${v.lang}-${v.w}-${n}.png`, fullPage: full }); };
    const noOverflow = async where => { const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); check(w <= 1, `${tag} débordement ${where} (${w}px)`); };

    // Arrivée sur l'onglet Amis : rien n'est marqué « vu », pastille sur Flux
    await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { if (window.switchSocialTab && !sessionStorage.getItem("flux")) switchSocialTab("amis"); }));
    await page.goto(BASE + "social.html", { waitUntil: "load" });
    await page.waitForFunction(() => cheersLoadedAt > 0 && CHEERS_RECEIVED.length, null, { timeout: 10000 }); await wait(300);
    // La fausse base répond avant même la fin du chargement de la page (onglet Flux) : message remis à « non vu », puis relu sur Amis
    await page.evaluate(async () => { (await supabaseClient.rpc("get_cheers")).data.received[0].seen = false; await cheersLoad(); });
    const btns = page.locator("#friends-list .pbtn.cheer");
    check(await btns.count() === 2 && await page.locator(".pbtn.cheer").count() === 2, tag + " bouton : seulement sur les amis acceptés");
    check((await btns.first().innerText()) === (fr ? "💪 Encourager" : "💪 Cheer on"), tag + " texte du bouton " + await btns.first().innerText());
    await noOverflow("amis"); await shot("amis");

    // Choix de la phrase : annuler, erreur du serveur, hors ligne, puis envoi
    const dlg = page.locator(".cheer-dialog"), pop = page.locator(".app-dialog");
    await btns.nth(1).click();
    check(await dlg.locator("img").count() === 0 && (await dlg.locator("h2").innerText()).includes("<img"), tag + " nom piégé dans la fenêtre");
    await dlg.locator(".cheer-cancel").click(); await wait(150);
    check(await dlg.count() === 0 && !(await simdb()).__cheers.sent.length, tag + " annuler a envoyé");
    await btns.first().click();
    const txt = await dlg.innerText();
    check(await dlg.locator(".cheer-choices button").count() === 6 && await dlg.locator("input, textarea").count() === 0, tag + " 6 phrases, aucun texte libre");
    check(fr ? /Encourager Léa Martin/.test(txt) && /21 h et 8 h/.test(txt) : /Cheer Léa Martin on/.test(txt) && !/[éèàç]/.test(txt.replace(/Léa/g, "")), tag + " fenêtre : " + txt);
    check(await dlg.locator(".cheer-choices button").evaluateAll(l => Math.min(...l.map(b => b.getBoundingClientRect().height))) >= 44, tag + " choix trop petits");
    await wait(150); await shot("choix", false);
    await ctx.setOffline(true); await dlg.locator(".cheer-choices button").first().click(); await wait(200);
    check(await pop.count() === 1 && await dlg.count() === 1, tag + " hors ligne : message absent"); await pop.locator(".ok").click(); await ctx.setOffline(false); await wait(150);
    await page.evaluate(() => { const o = supabaseClient.rpc; window.__calls = 0; window.__fail = "net"; supabaseClient.rpc = (n, a) => { if (n !== "send_cheer") return o(n, a); window.__calls++;
      if (window.__fail === "net") return Promise.resolve({ data: null, error: { message: "Failed to fetch" } });
      if (window.__fail === "max") return Promise.resolve({ data: { ok: false, error: "Tu as déjà envoyé 10 encouragements aujourd'hui : reviens demain." }, error: null });
      return new Promise(r => setTimeout(() => r(o(n, a)), 300)); }; });
    await dlg.locator(".cheer-choices button").first().click(); await wait(200);
    check((fr ? /Réessaie/ : /Try again/).test(await pop.innerText()), tag + " erreur réseau"); await pop.locator(".ok").click(); await wait(150);
    check(await dlg.count() === 1 && await dlg.locator(".cheer-choices button").first().isEnabled(), tag + " on peut réessayer après une erreur");
    await page.evaluate(() => { window.__fail = "max"; });
    await dlg.locator(".cheer-choices button").first().click(); await wait(200);
    check((fr ? /reviens demain/ : /come back tomorrow/).test(await pop.innerText()), tag + " limite du jour : " + await pop.innerText()); await pop.locator(".ok").click(); await wait(300);
    check(await dlg.count() === 0, tag + " fenêtre fermée après la limite");
    await page.evaluate(() => { window.__fail = ""; window.__calls = 0; });
    await btns.first().click(); await page.evaluate(() => { const b = document.querySelectorAll(".cheer-choices button")[2]; b.click(); b.click(); }); await wait(700);
    const sent = (await simdb()).__cheers.sent;
    check(sent.length === 1 && sent[0].friend_id === "ami-lea" && sent[0].phrase === "ensemble" && await page.evaluate(() => window.__calls) === 1, tag + " envoi " + JSON.stringify(sent));
    check(await btns.first().isDisabled() && (await btns.first().innerText()) === (fr ? "Encouragé ✓" : "Cheered ✓") && await btns.nth(1).isEnabled(), tag + " bouton après envoi");
    await page.evaluate(() => loadFriends()); await wait(200);
    check(await btns.first().isDisabled(), tag + " bouton après relecture des amis");

    // Reçus
    const flux = page.locator("#social-tab-flux");
    check((await simdb()).__cheers.received[0].seen === false && await flux.evaluate(e => e.classList.contains("has-badge")), tag + " vu sans être affiché, ou pas de pastille " + JSON.stringify([(await simdb()).__cheers.received[0], await flux.getAttribute("class"), await page.evaluate(() => CHEERS_RECEIVED[0])]));
    await flux.click(); await wait(300);
    const box = page.locator("#cheers-received"), bt = await box.innerText();
    check((await simdb()).__cheers.received[0].seen === true && !(await flux.evaluate(e => e.classList.contains("has-badge"))), tag + " pas marqué vu");
    check(await box.locator(".cheer-new").count() === 1 && await box.locator("img").count() === 0 && !(await page.evaluate(() => window.__xss)), tag + " « Nouveau » ou nom piégé");
    check(fr ? /Tes amis t'encouragent/i.test(bt) && /Courage, tu vas y arriver !/.test(bt) && /Un ami/.test(bt) && /Hier/.test(bt) : /cheering you on/i.test(bt) && /Hang in there/.test(bt) && /A friend/.test(bt) && /Yesterday/.test(bt) && !/Nouveau/.test(bt), tag + " reçus : " + bt);
    check(await box.locator(".person-row").count() === 4 && await box.locator(".cheer-more .person-row").count() === 1 && !/undefined|null/.test(bt), tag + " repli ou phrase inconnue");
    await noOverflow("reçus"); await shot("recus");
    await page.evaluate(() => sessionStorage.setItem("flux", "1"));
    await page.reload(); await page.waitForFunction(() => cheersLoadedAt > 0 && CHEERS_RECEIVED.length); await wait(300);
    check(await box.locator(".cheer-new").count() === 0, tag + " « Nouveau » à la visite suivante");
    // Lecture impossible : ce qui est affiché reste
    await page.evaluate(() => { supabaseClient.rpc = () => Promise.resolve({ data: null, error: { message: "x" } }); return cheersLoad(); });
    check(await box.locator(".person-row").count() === 4, tag + " effacé hors ligne");

    // Réglage
    await page.goto(BASE + "settings.html#go=p:encouragements", { waitUntil: "load" });
    const row = page.locator("#notif-row-cheers"); await row.waitFor({ timeout: 10000 }); await wait(1200);
    const rt = await row.innerText();
    check(fr ? /Encouragements d'amis/.test(rt) && /n'en sait rien/.test(rt) : /Cheers from friends/.test(rt) && /isn't told/.test(rt), tag + " réglage : " + rt);
    check(await row.locator("select").inputValue() === "auto", tag + " activé par défaut");
    check(await row.evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), tag + " recherche : réglage pas montré");
    await noOverflow("réglages"); await shot("reglage", false);
    await row.locator("select").selectOption("off"); await wait(400);
    const hours = () => simdb().then(d => d.profiles[0].notif_settings.hours);
    check((await hours()).cheers === null, tag + " réglage non enregistré");
    await page.reload(); await row.waitFor(); await wait(800);
    check(await row.locator("select").inputValue() === "off", tag + " réglage perdu"); 
    await row.locator("select").selectOption("auto"); await wait(300); check((await hours()).cheers === 1, tag + " réactivation");
    if (fr && v.mobile){
      const dl = page.waitForEvent("download", { timeout: 15000 }); await page.evaluate(() => { exportAllData(); });
      const out = JSON.parse(fs.readFileSync(await (await dl).path(), "utf8"));
      check(out.cheers && out.cheers.received.length === 5 && out.cheers.sent.length === 1, tag + " absents de l'export");
    }
    check(!errs.length, tag + " erreurs : " + errs.join(" | "));
    await ctx.close();
  }));
  await browser.close();
}

(async () => {
  if (process.env.PART !== "ecran") serveur();
  if (process.env.PART !== "serveur") await ecran();
  console.log(`${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
