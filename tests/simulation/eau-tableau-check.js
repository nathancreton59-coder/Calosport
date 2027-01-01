// Tableau de l'eau, page Nutrition (water-log.js) : heures, quantités, total, correction, suppression, 7 derniers jours, hors ligne.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/eau-tableau-check.js (PART=aujourdhui|semaine|modifier|horsligne|affichage, SHOTS=dossier)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api.js");
const SHOTS = process.env.SHOTS, START = JSON.parse(JSON.stringify(db));
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const TZ = "Europe/Paris", NOW = new Date("2026-12-15T17:00:00+01:00");
const at = (day, time, ms = 345) => new Date(new Date(`2026-12-${String(day).padStart(2, "0")}T${time}:00+01:00`).getTime() + ms).toISOString();
const uid = n => `77777777-0000-4000-8000-${String(n).padStart(12, "0")}`;
const row = (n, day, time, ml, ms) => ({ id: uid(n), user_id: UID, amount_ml: ml, logged_at: at(day, time, ms) });
const local = iso => new Date(iso).toLocaleString("sv-SE", { timeZone: TZ }).slice(0, 16);

async function open(b, { w = 390, lang = "fr", theme = "light", path = "calories.html", rows, mode = "both", sw = "block" } = {}){
  Object.keys(db).forEach(k => delete db[k]); Object.assign(db, JSON.parse(JSON.stringify(START))); writes.length = 0;
  Object.assign(db.profiles[0], { theme_preference: theme, water_goal_ml: 2000, calorie_goal: 2200, app_mode: mode });
  db.water_logs = rows || [row(1, 15, "08:15", 250), row(2, 15, "10:40", 500), row(3, 15, "13:05", 250), row(4, 14, "09:00", 1500), row(5, 14, "12:00", 700, 0), row(6, 12, "20:00", 2000), row(7, 8, "10:00", 3000)];
  const ctx = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: w < 800, serviceWorkers: sw, locale: "fr-FR", timezoneId: TZ });
  await ctx.addInitScript(([s, lang, theme, mode]) => { localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(s)); localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-theme", theme); localStorage.setItem("calosport-app-mode", mode); }, [session(360000), lang, theme, mode]);
  const p = await ctx.newPage(); p.errs = []; p.reads = [];
  await p.clock.install({ time: NOW });
  p.on("pageerror", e => p.errs.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/Failed to load|net::|Failed to fetch|hors ligne/i.test(m.text())) p.errs.push(m.text()); });
  await p.route(SB + "/**", r => { if (r.request().method() === "GET" && /water_logs/.test(r.request().url())) p.reads.push(r.request().url()); return p.cut ? r.abort("internetdisconnected") : api(r); });
  p.wait = async (ms = 500) => { await p.clock.runFor(ms); await p.waitForTimeout(150); };
  await p.goto(BASE + path); await p.waitForTimeout(900); await p.wait(900); await p.waitForTimeout(400);
  p.table = () => p.locator("#day-water-table tbody tr").evaluateAll(l => l.map(r => [...r.children].slice(0, 3).map(c => c.textContent.trim().replace(/\s/g, " ")).join(" | ")));
  p.total = async () => (await p.locator("#day-water-total").innerText()).replace(/\s/g, " ");
  return p;
}
const end = async (p, n) => { ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${n} rien ne dépasse`); ok(!p.errs.length, `${n} aucune erreur ${p.errs.join(" | ").slice(0, 300)}`); await p.context().close(); };

async function aujourdhui(b){
  let p = await open(b), n = "[aujourd'hui]";
  ok((await p.table()).join(" / ") === "08:15 | 250 ml | 0,25 L / 10:40 | 500 ml | 0,75 L / 13:05 | 250 ml | 1 L", `${n} tableau : ${(await p.table()).join(" / ")}`);
  ok(await p.total() === "1 L / 2 L" && p.reads.length === 1, `${n} total ${await p.total()}, une seule lecture (${p.reads.length})`);
  await end(p, n);
}
async function semaine(b){
  const p = await open(b), n = "[semaine]";
  const v = (await p.locator(".wl-col .n").allInnerTexts()).join(" ");
  ok(v === "— — — 2 — 2,2 1", `${n} 7 derniers jours : ${v}`);
  ok(/Moyenne : 1,73 L par jour noté\. Objectif atteint 2 jour/.test((await p.locator("#day-water-avg").innerText()).replace(/\s/g, " ")), `${n} ${await p.locator("#day-water-avg").innerText()}`);
  await p.locator('.wl-col[data-day="2026-12-14"]').click(); await p.waitForTimeout(700); await p.wait();
  ok((await p.table()).join(" / ") === "09:00 | 1500 ml | 1,5 L / Ajouté après | 700 ml | 2,2 L", `${n} hier ouvert depuis le graphique : ${(await p.table()).join(" / ")}`);
  ok(await p.evaluate(() => dayViewKey()) === "2026-12-14" && await p.evaluate(() => document.activeElement.dataset.day) === "2026-12-14", `${n} on reste sur le jour touché`);
  await p.locator("#day-water button", { hasText: "+250 ml" }).click(); await p.waitForTimeout(600); await p.wait();
  ok((await p.table()).pop() === "Ajouté après | 250 ml | 2,45 L" && local(db.water_logs[db.water_logs.length - 1].logged_at).startsWith("2026-12-14 12:00"), `${n} ajout sur hier : « Ajouté après », pas une fausse heure`);
  ok(!writes.some(x => x.table === "award_xp"), `${n} jour passé : pas de points`);
  await end(p, n);
}
async function modifier(b){
  const p = await open(b), n = "[modifier]", save = async () => { await p.locator(".wl-ok").click(); await p.waitForTimeout(500); await p.wait(); };
  await p.locator("#day-water button", { hasText: "+500 ml" }).click(); await p.waitForTimeout(500); await p.wait();
  ok((await p.table()).length === 4 && await p.total() === "1,5 L / 2 L" && db.water_logs.length === 8, `${n} +500 ml ajouté au tableau`);
  await p.locator(".wl-edit").nth(1).click(); ok(await p.inputValue("#wl-ml") === "500" && await p.inputValue("#wl-time") === "10:40", `${n} fenêtre remplie`);
  if (SHOTS) await p.screenshot({ path: SHOTS + "/modifier.png" });
  await p.fill("#wl-ml", "5"); await save(); ok(/entre 10 et 3000/.test(await p.locator(".wl-err").innerText()), `${n} 5 ml refusé`);
  await p.fill("#wl-ml", "750"); await p.fill("#wl-time", "23:30"); await save(); ok(/pas encore passée/.test(await p.locator(".wl-err").innerText()), `${n} heure à venir refusée`);
  await p.fill("#wl-time", "07:30"); await save(); const r = db.water_logs.find(x => x.id === uid(2));
  ok((await p.table())[0] === "07:30 | 750 ml | 0,75 L" && r.amount_ml === 750 && local(r.logged_at) === "2026-12-15 07:30", `${n} corrigé et remis dans l'ordre : ${(await p.table())[0]}`);
  ok(await p.evaluate(() => document.activeElement.dataset.id) === uid(2), `${n} on revient sur la ligne corrigée`);
  await p.locator(".wl-edit").nth(1).click(); await p.locator('.wl-dialog [data-a="del"]').click(); await p.waitForTimeout(600); await p.wait(300);
  ok(!db.water_logs.some(x => x.id === uid(1)) && (await p.table()).length === 3, `${n} ligne supprimée`);
  await p.locator(".undo-btn").click(); await p.waitForTimeout(700); await p.wait(); ok(db.water_logs.some(x => x.id === uid(1) && x.amount_ml === 250) && (await p.table()).length === 4, `${n} « Remettre » la ramène, à son heure`);
  await p.fill("#day-water-input", "330"); await p.locator('.day-water-form button[type="submit"]').click(); await p.waitForTimeout(500); await p.wait();
  ok(await p.total() === "2,08 L / 2 L" && writes.some(x => x.table === "award_xp"), `${n} objectif atteint depuis Nutrition : points demandés, ${await p.total()}`);
  await p.locator("#day-water-undo").click(); await p.waitForTimeout(500); await p.wait(); ok(await p.total() === "1,75 L / 2 L", `${n} « Annuler le dernier ajout »`);
  await end(p, n);
  // Ligne « ajouté après » : l'heure peut être donnée, ou laissée vide
  const q = await open(b, { path: "calories.html?jour=2026-12-14" }); await q.locator(".wl-edit").nth(1).click();
  ok(await q.inputValue("#wl-time") === "" && /si tu t'en souviens/.test(await q.locator(".wl-dialog").innerText()), "[ajouté après] heure vide, expliquée");
  await q.fill("#wl-ml", "600"); await q.locator(".wl-ok").click(); await q.waitForTimeout(500); await q.wait(); ok((await q.table())[1] === "Ajouté après | 600 ml | 2,1 L", "[ajouté après] quantité seule : reste « Ajouté après »");
  await q.locator(".wl-edit").nth(1).click(); await q.fill("#wl-time", "18:20"); await q.locator(".wl-ok").click(); await q.waitForTimeout(500); await q.wait(); ok((await q.table())[1] === "18:20 | 600 ml | 2,1 L", "[ajouté après] heure donnée : affichée");
  await end(q, "[ajouté après]");
}
async function horsligne(b){
  const p = await open(b), n = "[hors ligne]";
  p.cut = true; await p.context().setOffline(true);
  await p.locator("#day-water button", { hasText: "+250 ml" }).click(); await p.waitForTimeout(900); await p.wait();
  ok((await p.table()).length === 4 && await p.total() === "1,25 L / 2 L" && db.water_logs.length === 7, `${n} ajout affiché avec son heure, pas encore envoyé (${(await p.table()).pop()})`);
  await p.locator(".wl-edit").first().click(); await p.fill("#wl-ml", "300"); await p.locator(".wl-ok").click(); await p.waitForTimeout(800); await p.wait();
  ok((await p.table())[0] === "08:15 | 300 ml | 0,3 L", `${n} correction affichée : ${(await p.table())[0]}`);
  p.cut = false; await p.context().setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event("online"))); for (let i = 0; i < 20 && await p.evaluate(() => offlinePendingCount()); i++) await p.wait(500);
  await p.waitForTimeout(600); ok(db.water_logs.length === 8 && db.water_logs.find(x => x.id === uid(1)).amount_ml === 300, `${n} retour du réseau : tout est envoyé une fois`);
  await end(p, n);
}
async function affichage(b){
  for (const [w, lang, theme] of [[320, "fr", "light"], [390, "en", "dark"], [1280, "fr", "light"]]){
    const p = await open(b, { w, lang, theme }), n = `[${w} ${lang}]`;
    if (lang === "en"){ const x = await p.locator("#day-water").innerText(); ok(!/[éèêàç]|Heure|Quantité|jour/.test(x) && /Last 7 days/.test(x), `${n} tout en anglais`); }
    if (SHOTS) await p.locator("#day-water").screenshot({ path: `${SHOTS}/eau-${w}-${theme}.png` });
    if (SHOTS && w === 1280) await p.screenshot({ path: `${SHOTS}/page-1280.png`, fullPage: true });
    ok(await p.locator(".wl-edit").evaluateAll(l => l.every(e => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })), `${n} crayons assez grands`); await end(p, n);
  }
  const p = await open(b, { rows: [] }); ok(/Rien de noté aujourd'hui/.test(await p.locator("#day-water-table").innerText()) && await p.locator("#day-water-undo").isDisabled(), "[vide] message clair"); await end(p, "[vide]");
  const h = await open(b, { path: "index.html" }); ok(/1\.00 L/.test(await h.locator("#water-total").innerText()) && await h.locator("#block-water").isVisible(), "[accueil] carte Hydratation inchangée"); await end(h, "[accueil]");
}
(async () => {
  const b = await chromium.launch(), parts = { aujourdhui, semaine, modifier, horsligne, affichage };
  for (const [k, f] of Object.entries(parts)) if (!process.env.PART || process.env.PART === k) await f(b).catch(e => ok(false, `${k} : ${e.message.slice(0, 400)}`));
  await b.close(); console.log(fails ? fails + " échec(s)" : "Tout est bon."); process.exit(fails ? 1 : 0);
})();
