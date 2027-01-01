// Test du nombre de pas du jour (chantier 64, steps.js) : vrai code de l'accueil et des Réglages, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/pas-check.js
// Cinq parties en même temps, chacune sa fausse base ; une seule : PART=saisie|largeurs|reglages|horsligne|divers
// SHOT_DIR=dossier : enregistre aussi des captures d'écran.
const PARTS = ["saisie", "largeurs", "reglages", "horsligne", "divers"], PART = process.env.PART;
if (!PART){
  const { spawn } = require("child_process");
  Promise.all(PARTS.map(p => new Promise(done => {
    let out = ""; const c = spawn(process.execPath, [__filename], { env: { ...process.env, PART: p } });
    c.stdout.on("data", d => { out += d; }); c.stderr.on("data", d => { out += d; });
    c.on("close", code => { console.log(`--- ${p}\n${out.trim()}`); done(code); });
  }))).then(codes => { const bad = codes.filter(Boolean).length; console.log(bad ? `${bad} partie(s) en échec` : "Tout est bon"); process.exit(bad ? 1 : 0); });
  return;
}
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api.js");
const TZ = "Europe/Paris";
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const keyOf = d => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, dateStyle: "short" }).format(d);
const shift = (key, n) => { const d = new Date(key + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TODAY = keyOf(new Date()), YEST = shift(TODAY, -1), OLD = shift(TODAY, -200);
const profile0 = { ...db.profiles[0], calorie_goal: 2200, water_goal_ml: 2000, pause_periods: [], steps_enabled: null, steps_goal: null };
const CREATED = "2026-01-01T00:00:00Z";
const of = day => db.step_logs.filter(r => r.step_date === day);
let refuse = false, cut = false, uidN = 0;
function reset(p = {}){ db.profiles = [{ ...profile0, ...p }]; db.step_logs = []; writes.length = 0; refuse = false; }
const put = (day, steps, at = "2026-01-02T00:00:00Z") => db.step_logs.push({ id: `66666666-0000-4000-8000-${String(++uidN).padStart(12, "0")}`, user_id: UID, step_date: day, steps, updated_at: at });

// Comme la base (schema_v79) : un nombre par jour, bornes, une saisie plus ancienne ne remplace pas une plus récente
async function route(r){
  const q = r.request(), u = new URL(q.url()), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  if (cut) return r.abort("internetdisconnected"); // les demandes interceptées ignorent setOffline
  if (refuse && u.pathname === "/rest/v1/step_logs" && q.method() !== "OPTIONS") return r.fulfill({ status: 403, headers: cors, contentType: "application/json", body: '{"code":"42501","message":"refus"}' });
  if (u.pathname !== "/rest/v1/step_logs" || q.method() !== "POST"){
    if (u.pathname === "/rest/v1/step_logs" && q.method() === "GET") db.step_logs.sort((a, b) => a.step_date < b.step_date ? 1 : -1);
    return api(r);
  }
  const b = JSON.parse(q.postData());
  if (u.searchParams.get("on_conflict") !== "user_id,step_date" || !/merge-duplicates/.test(q.headers().prefer || "") || !Number.isInteger(b.steps) || b.steps < 1 || b.steps > 100000 || !b.id)
    return r.fulfill({ status: 400, headers: cors, contentType: "application/json", body: '{"code":"23514","message":"check"}' });
  writes.push({ method: "UPSERT", table: "step_logs", ...b });
  const at = new Date(Math.min(Date.parse(b.updated_at), Date.now())).toISOString(), had = of(b.step_date)[0];
  if (!had) db.step_logs.push({ ...b, updated_at: at });
  else if (at >= had.updated_at) Object.assign(had, { steps: b.steps, updated_at: at });
  return r.fulfill({ status: 201, headers: cors, body: "" });
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (path, o = {}) => {
    const ctx = o.ctx || await browser.newContext({ viewport: { width: o.width || 390, height: 844 }, deviceScaleFactor: o.scale || 1, locale: "fr-FR", timezoneId: TZ, serviceWorkers: "block" });
    if (!o.ctx){
      await ctx.route(SB + "/**", route);
      await ctx.addInitScript(([k, s, l, theme]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); if (!localStorage.getItem("calosport-open")) localStorage.setItem("calosport-open", JSON.stringify({ "accueil-semaine": 1, "accueil-sommeil": 1, "accueil-pas": 1, "accueil-humeur": 1 })); localStorage.setItem("calosport-theme-resolved", theme); },
        ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify((s => { s.user.created_at = o.created || CREATED; return s; })(session(360000))), o.lang || "fr", o.dark ? "dark" : "light"]);
    }
    if (o.dark) db.profiles[0].theme_preference = "dark";
    const page = await ctx.newPage();
    if (!ctx.offline) ctx.offline = async v => { cut = v; await ctx.setOffline(v); };
    page.on("pageerror", e => errors.push(path + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::|Failed to fetch/.test(m.text())) errors.push(path + " " + m.text()); });
    if (o.clock) await page.clock.install({ time: o.clock });
    await page.goto(BASE + path); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })).catch(() => {}); await page.waitForTimeout(o.wait || 2200);
    return { ctx, page };
  };
  const wait = (page, ms = 700) => page.waitForTimeout(ms);
  const shot = async (page, name, sel) => { if (process.env.SHOT_DIR) await (sel ? page.locator(sel) : page).screenshot({ path: `${process.env.SHOT_DIR}/pas-${name}.png` }); };
  const txt = async (page, sel) => (await page.locator(sel).innerText()).replace(/[\u202f\u00a0]/g, " ").trim();
  const save = async (page, v) => { await page.fill("#steps-input", v); await page.click("#steps-save"); await wait(page); };
  const dlg = page => page.locator("dialog.app-dialog[open]");
  let ctx, page; const SW = '.home-block-row[data-key="steps"] input';

  if (PART === "saisie"){
    reset({ steps_enabled: true, steps_goal: 8000 }); put(YEST, 9000); put(shift(TODAY, -3), 4000);
    ({ ctx, page } = await open("index.html", { scale: 2 }));
    ok(await page.locator("#block-steps").isVisible() && await txt(page, "#steps-total") === "— / 8 000" && await txt(page, "#steps-state") === "Pas encore noté.", "carte affichée, aujourd'hui pas noté");
    // formats
    const cases = [["8500", 8500], ["8 500", 8500], ["8.500", 8500], ["8,500", 8500], ["8\u202f500", 8500], ["8'500", 8500], [" 8500 pas ", 8500], ["12 345", 12345], ["100.000", 100000], ["1.234.567", 1234567],
      ["8,5", null], ["8.50", null], ["85 00", null], ["8.500,2", null], ["-500", null], ["1e4", null], ["abc", null], ["", null], ["8 500.200", null]];
    const got = await page.evaluate(l => l.map(x => stepsParse(x)), cases.map(c => c[0]));
    const bad = cases.filter((c, i) => c[1] !== got[i]).map(c => c[0]);
    ok(!bad.length, `${cases.length} façons d'écrire lues comme il faut ${bad.join(" | ")}`);
    await save(page, "5 000");
    ok(of(TODAY).length === 1 && of(TODAY)[0].steps === 5000 && await txt(page, "#steps-total") === "5 000 / 8 000", "5 000 noté");
    ok(await txt(page, "#steps-state") === "Encore 3 000 pas pour ton objectif." && await page.locator("#steps-bar").evaluate(e => e.style.width) === "62.5%", "barre à 62,5 %, reste 3 000");
    await save(page, "8.500");
    ok(of(TODAY).length === 1 && of(TODAY)[0].steps === 8500 && /Remplacé : 8 500 pas \(avant : 5 000\)/.test(await txt(page, "#steps-msg")), "modifier remplace : un seul nombre par jour");
    ok(await txt(page, "#steps-state") === "Objectif atteint 🎉", "objectif atteint");
    ok(await page.locator(".steps-col").count() === 7 && await page.locator(".steps-col.ok").count() === 2 && await txt(page, "#steps-avg") === "Moyenne : 7 167 pas par jour, sur 3 jours notés.", "7 jours, 2 atteints, moyenne juste");
    await shot(page, "carte-clair", "#block-steps");
    // refus : rien d'enregistré
    const n0 = writes.length;
    for (const v of ["0", "100001", "8,5", ""]) { await save(page, v); ok(writes.length === n0 && await page.locator("#steps-msg.bad").count() === 1 && of(TODAY)[0].steps === 8500, `« ${v} » refusé avec un message`); }
    // zéro de trop
    await save(page, "85000"); ok(await dlg(page).count() === 1 && writes.length === n0, "85 000 : confirmation demandée");
    await dlg(page).locator("button", { hasText: "Corriger" }).click(); await wait(page); ok(writes.length === n0 && await page.inputValue("#steps-input") === "85000", "« Corriger » n'enregistre rien et garde le texte");
    await page.click("#steps-save"); await dlg(page).locator(".ok").click(); await wait(page); ok(of(TODAY)[0].steps === 85000, "« Oui, noter » enregistre");
    // jour oublié, par la barre puis par la date
    await page.locator(".steps-col").nth(4).click(); await wait(page);
    ok(await page.inputValue("#steps-day") === shift(TODAY, -2) && await page.inputValue("#steps-input") === "", "toucher un jour le choisit");
    await save(page, "7000"); ok(of(shift(TODAY, -2))[0].steps === 7000 && of(TODAY)[0].steps === 85000, "jour oublié noté sur son jour, aujourd'hui inchangé");
    await page.fill("#steps-day", OLD); await wait(page); await save(page, "6543"); ok(of(OLD)[0].steps === 6543, "jour ancien noté");
    await page.fill("#steps-day", shift(TODAY, 1)); await wait(page); ok(await page.inputValue("#steps-day") === OLD && await page.locator("#steps-msg.bad").count() === 1, "jour futur refusé, le jour affiché reste");
    // effacer
    await page.click("#steps-clear"); await dlg(page).locator(".ok").click(); await wait(page);
    ok(!of(OLD).length && db.step_logs.length === 4 && await page.locator("#steps-clear").isHidden(), "effacer : ce jour seulement");
    // double appui
    await page.fill("#steps-day", TODAY); await wait(page); await page.fill("#steps-input", "8600"); const n1 = writes.length;
    await page.evaluate(() => { stepsSave(); stepsSave(); }); await wait(page); ok(writes.length === n1 + 1 && of(TODAY)[0].steps === 8600, "double appui : un seul envoi");
    ok(!writes.some(w => ["meals", "workouts"].includes(w.table)) && db.profiles[0].calorie_goal === 2200, "aucune calorie ajoutée, objectif calorique inchangé");
    // refus du serveur
    refuse = true; await save(page, "1234"); ok(/non enregistré/.test(await txt(page, "#steps-msg")) && await page.inputValue("#steps-input") === "1234", "refus du serveur : dit, texte gardé"); refuse = false;
    // objectif et masquer depuis la carte
    await page.locator(".steps-links button", { hasText: "Changer l'objectif" }).click(); await dlg(page).locator("input").fill("500"); await dlg(page).locator(".ok").click(); await wait(page, 300);
    ok(/entre 1 000 et 50 000/.test(await txt(page, "dialog.app-dialog[open] p")), "objectif de 500 refusé"); await dlg(page).locator(".ok").click();
    await page.locator(".steps-links button", { hasText: "Changer l'objectif" }).click(); await dlg(page).locator("input").fill("10.000"); await dlg(page).locator(".ok").click(); await wait(page);
    ok(db.profiles[0].steps_goal === 10000 && /10 000$/.test(await txt(page, "#steps-total")), "objectif 10 000 enregistré");
    await page.evaluate(() => scrollTo(0, 0)); await wait(page, 400);   // le bouton « + » se cache quand on descend
    await page.click(".quick-fab"); await page.click("#quick-steps"); await wait(page); ok(await page.evaluate(() => document.activeElement.id === "steps-input"), "bouton « + » → Mes pas");
    await page.locator(".steps-links button", { hasText: "Masquer" }).click(); await dlg(page).locator(".ok").click(); await wait(page);
    ok(await page.locator("#block-steps").isHidden() && db.profiles[0].steps_enabled === false && db.step_logs.length === 4, "masquée, nombres gardés");
    await page.reload(); await wait(page, 2200); ok(await page.locator("#block-steps").isHidden() && !(await txt(page, "#steps-offer")), "reste masquée, plus jamais proposée");
    await ctx.close();
  }

  if (PART === "largeurs"){
    for (const width of [280, 360, 390, 820, 1280]){
      reset({ steps_enabled: true, steps_goal: 8000 }); for (let i = 0; i < 7; i++) put(shift(TODAY, -i), 100000 - i);
      ({ ctx, page } = await open("index.html", { width, dark: width > 800, scale: 2 }));
      const wide = await page.evaluate(() => { const c = document.querySelector(".steps-card"), d = document.documentElement, all = d.scrollWidth;
        const n = [...c.querySelectorAll(".steps-col .n")].filter(e => e.offsetWidth > e.parentElement.offsetWidth + 2).length;
        const inside = c.scrollWidth > c.clientWidth + 1; document.getElementById("block-steps").hidden = true; const without = d.scrollWidth; document.getElementById("block-steps").hidden = false;
        return { bad: inside || n > 0 || all > Math.max(innerWidth, without) + 1, all, without, n, inside }; });
      ok(!wide.bad, `carte sans débordement à ${width} px ${wide.bad ? JSON.stringify(wide) : ""}`);
      if ([280, 1280].includes(width)) await shot(page, "carte-" + width, "#block-steps");
      await ctx.close();
    }
  }

  if (PART === "reglages"){
    // proposition, une seule fois
    reset(); ({ ctx, page } = await open("index.html", { scale: 2 }));
    ok(await page.locator("#block-steps").isHidden() && await page.locator("#quick-steps").isHidden() && await page.locator(".steps-offer").isVisible(), "désactivée au départ, proposée");
    ok(!writes.some(w => w.table === "step_logs"), "rien d'écrit");
    await shot(page, "proposition", ".page-head");
    await page.evaluate(id => { const k = "calosport-steps-" + id, v = JSON.parse(localStorage.getItem(k)); v.offered = "2026-01-01"; localStorage.setItem(k, JSON.stringify(v)); }, UID);
    await page.reload(); await wait(page, 2200); ok(!(await page.locator(".steps-offer").count()), "pas reproposée un autre jour");
    await ctx.close();
    ({ ctx, page } = await open("index.html")); await page.locator(".steps-offer button", { hasText: "Ajouter" }).click(); await wait(page, 900);
    ok(db.profiles[0].steps_enabled === true && db.profiles[0].steps_goal === 8000 && await page.locator("#block-steps").isVisible(), "« Ajouter la carte » : affichée, objectif 8 000"); await ctx.close();
    reset(); ({ ctx, page } = await open("index.html")); await page.locator(".steps-offer button", { hasText: "Non merci" }).click(); await wait(page);
    ok(db.profiles[0].steps_enabled === false && !(await page.locator(".steps-offer").count()), "« Non merci » retenu"); await ctx.close();
    reset(); ({ ctx, page } = await open("index.html", { created: new Date().toISOString() })); ok(!(await page.locator(".steps-offer").count()), "compte tout neuf : rien"); await ctx.close();
    reset({ pause_periods: [{ start: YEST, end: shift(TODAY, 2) }] }); ({ ctx, page } = await open("index.html")); ok(!(await page.locator(".steps-offer").count()), "pendant une pause : rien"); await ctx.close();
    // Réglages
    reset(); ({ ctx, page } = await open("settings.html", { scale: 2 }));
    ok(await page.locator(SW).count() === 1 && !(await page.locator(SW).isChecked()) && await page.locator("#steps-goal").count() === 0, "Réglages : coupé, pas d'objectif affiché");
    await page.locator('.home-block-row[data-key="steps"] .switch').click(); await wait(page);
    ok(db.profiles[0].steps_enabled === true && await page.locator("#steps-goal").isVisible() && /Enregistré/.test(await txt(page, "#steps-settings-msg")), "activé dans Réglages, objectif réglable");
    await page.fill("#steps-goal", "12 000"); await page.locator("#steps-settings button[type=submit]").click(); await wait(page); ok(db.profiles[0].steps_goal === 12000, "objectif 12 000");
    await page.fill("#steps-goal", "99"); await page.locator("#steps-settings button[type=submit]").click(); await wait(page, 300); ok(db.profiles[0].steps_goal === 12000 && /entre/.test(await txt(page, "#steps-settings-msg")), "objectif 99 refusé");
    await page.locator("#steps-settings").scrollIntoViewIfNeeded(); await shot(page, "reglages");
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "Réglages : pas de débordement");
    for (let i = 0; i < 6; i++) await page.evaluate(() => moveHomeBlock("steps", -1));
    const p2 = (await open("index.html", { ctx })).page; ok(await p2.locator("#home-blocks > :first-child").getAttribute("id") === "block-steps", "ordre choisi respecté sur l'accueil"); await p2.close();
    await page.locator('.home-block-row[data-key="steps"] .switch').click(); await wait(page);
    ok(db.profiles[0].steps_enabled === false && !(await page.locator(SW).isChecked()) && await page.locator("#steps-goal").count() === 0, "coupé dans Réglages");
    // export
    put(TODAY, 4321); db.profiles[0].steps_enabled = true; await page.reload(); await wait(page, 2200);
    const [d] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.evaluate(() => exportAllData())]);
    const out = JSON.parse(require("fs").readFileSync(await d.path(), "utf8"));
    ok(out.step_logs.length === 1 && out.step_logs[0].steps === 4321 && out.profil.steps_goal === 12000 && !out.export.erreurs, "export : pas et objectif");
    // déconnexion
    ok(await page.evaluate(async id => { const k = "calosport-steps-" + id, had = !!localStorage.getItem(k); await clearDeviceData(); return had && !localStorage.getItem(k); }, UID), "copie de l'appareil effacée à la déconnexion");
    await ctx.close();
    // migration pas passée
    reset(); delete db.profiles[0].steps_enabled; delete db.profiles[0].steps_goal; delete db.step_logs; const asked = [];
    ({ ctx, page } = await open("index.html")); page.on("request", r => asked.push(r.url())); await page.reload(); await wait(page, 2200);
    ok(await page.locator("#block-steps").isHidden() && !(await page.locator(".steps-offer").count()) && !asked.some(u => u.includes("step_logs")), "avant la migration : rien d'affiché, rien de demandé");
    await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await wait(page, 2200); ok(await page.locator("#steps-settings").isHidden() && await page.locator(".home-block-row").count() === 6, "avant la migration : Réglages inchangés");
    const [d2] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.evaluate(() => exportAllData())]);
    ok(!JSON.parse(require("fs").readFileSync(await d2.path(), "utf8")).export.erreurs, "avant la migration : export sans erreur"); await ctx.close();
  }

  if (PART === "horsligne"){
    reset({ steps_enabled: true, steps_goal: 8000 }); put(YEST, 9000); put(TODAY, 1000);
    ({ ctx, page } = await open("index.html"));
    await ctx.offline(true);
    await save(page, "5000"); await save(page, "8 500");
    ok(of(TODAY)[0].steps === 1000 && await txt(page, "#steps-total") === "8 500 / 8 000", "hors ligne : affiché tout de suite");
    await page.locator(".steps-col").nth(5).click(); await wait(page);
    await page.click("#steps-clear"); await dlg(page).locator(".ok").click(); await wait(page);
    ok(await txt(page, "#steps-total") === "— / 8 000", "hors ligne : hier effacé à l'écran");
    await page.evaluate(() => stepsLoad().then(stepsRender)); ok((await page.evaluate(() => JSON.stringify([stepsRows[localISODate()].steps, Object.keys(stepsRows).length]))) === "[8500,1]", "hors ligne : relu depuis la copie, un seul nombre par jour");
    await page.evaluate(() => stepsSaveSettings({ goal: 9000 })); ok(db.profiles[0].steps_goal === 8000, "objectif changé hors ligne : gardé sur l'appareil");
    await ctx.offline(false); await wait(page, 3500);
    ok(of(TODAY).length === 1 && of(TODAY)[0].steps === 8500 && !of(YEST).length, "retour du réseau : 8 500, hier effacé, pas de doublon");
    ok(await page.evaluate(() => offlinePendingCount()) === 0, "file vide");
    await page.reload(); await wait(page, 2500); ok(db.profiles[0].steps_goal === 9000 && await txt(page, "#steps-total") === "8 500 / 9 000", "objectif envoyé à l'ouverture suivante");
    // un autre appareil a noté plus tard
    await ctx.offline(true); await save(page, "3000");
    Object.assign(of(TODAY)[0], { steps: 9999, updated_at: new Date(Date.now() + 500).toISOString() }); await wait(page, 900);
    await ctx.offline(false); await wait(page, 3500); ok(of(TODAY)[0].steps === 9999 && await txt(page, "#steps-total") === "9 999 / 9 000", "saisie ancienne : le nombre plus récent d'un autre appareil est gardé et affiché");
    await ctx.close();
    // horloge du téléphone en retard de 3 h
    reset({ steps_enabled: true, steps_goal: 8000 }); put(TODAY, 1000, new Date().toISOString());
    ({ ctx, page } = await open("index.html")); await page.evaluate(() => { const n = Date.now; Date.now = () => n() - 3 * 3600000; }); await save(page, "2000"); ok(of(TODAY)[0].steps === 2000, "horloge en retard : correction acceptée"); await ctx.close();
    // jamais lu avec du réseau
    reset({ steps_enabled: true, steps_goal: 8000 }); ({ ctx, page } = await open("index.html"));
    await page.evaluate(() => new Promise(r => { const q = indexedDB.open("calosport-offline"); q.onsuccess = () => { const t = q.result.transaction("reads", "readwrite"); t.objectStore("reads").clear(); t.oncomplete = r; }; }));
    await ctx.offline(true); await save(page, "4000"); ok(await page.evaluate(() => stepsLoad().then(o => o && stepsRows[localISODate()].steps === 4000)), "sans copie : la saisie en attente est relue"); await ctx.close();
  }

  if (PART === "divers"){
    // Minuit : page restée ouverte
    reset({ steps_enabled: true, steps_goal: 8000 });
    ({ ctx, page } = await open("index.html", { clock: new Date(YEST + "T23:58:00+01:00") }));
    await page.fill("#steps-input", "7777"); await page.clock.setSystemTime(new Date(TODAY + "T00:10:00+01:00"));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await wait(page);
    ok(await page.inputValue("#steps-day") === YEST && await page.inputValue("#steps-input") === "7777", "après minuit : le nombre tapé la veille reste sur la veille");
    await page.click("#steps-save"); await wait(page); ok(of(YEST)[0].steps === 7777 && !of(TODAY).length, "enregistré sur la veille"); await ctx.close();
    ({ ctx, page } = await open("index.html", { clock: new Date(YEST + "T23:58:00+01:00") }));
    await page.clock.setSystemTime(new Date(TODAY + "T00:10:00+01:00")); await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await wait(page);
    ok(await page.inputValue("#steps-day") === TODAY && await txt(page, "#steps-state") === "Pas encore noté.", "après minuit, rien de tapé : nouveau jour"); await ctx.close();
    // Pause
    reset({ steps_enabled: true, steps_goal: 8000, pause_periods: [{ start: YEST, end: shift(TODAY, 1) }] }); put(TODAY, 100); put(shift(TODAY, -2), 9000); put(shift(TODAY, -3), 7000);
    ({ ctx, page } = await open("index.html")); ok(/pause/.test(await txt(page, "#steps-state")) && await page.locator(".steps-col.off").count() === 2 && /8 000 pas par jour, sur 2 jours/.test(await txt(page, "#steps-avg")), "pause : pas de reproche, jours hors moyenne"); await ctx.close();
    // Choix de l'usage
    for (const m of ["sport", "nutrition"]){ reset({ steps_enabled: true, app_mode: m }); ({ ctx, page } = await open("index.html")); ok(await page.locator("#block-steps").isVisible(), "usage « " + m + " » : carte visible"); await ctx.close(); }
    // Anglais
    reset({ steps_enabled: true, steps_goal: 8000 }); put(YEST, 9000); put(shift(TODAY, -2), 5000);
    ({ ctx, page } = await open("index.html", { lang: "en", dark: true, scale: 2 })); await save(page, "8,500");
    const FR = /[àâçéèêîôû]|\b(pas|jour|noter|objectif|masquer|effacer|moyenne|remplacer|aujourd)\b/i, all = async s => page.locator(s).evaluate(e => [e.innerText, ...[...e.querySelectorAll("[aria-label],[placeholder],[aria-valuetext]")].flatMap(x => [x.getAttribute("aria-label"), x.getAttribute("placeholder"), x.getAttribute("aria-valuetext")])].filter(Boolean).join("\n"));
    let s = await all("#block-steps"); ok(!FR.test(s) && /Goal reached/.test(s) && /8,500/.test(s) && /Average: 7,500 steps/.test(s), "anglais : carte " + (s.match(FR) || "")); await shot(page, "anglais-sombre", "#block-steps");
    await page.evaluate(() => stepsPick("2026-01-05")); await wait(page); ok(!FR.test(await all("#block-steps")), "anglais : autre jour");
    await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await wait(page, 2200); s = await all('.home-block-row[data-key="steps"]') + await all("#steps-settings"); ok(!FR.test(s) && /Daily step goal/.test(s), "anglais : Réglages " + (s.match(FR) || "")); await ctx.close();
    reset(); ({ ctx, page } = await open("index.html", { lang: "en" })); ok(!FR.test(await all("#steps-offer")) && /Add the card/.test(await all("#steps-offer")), "anglais : proposition"); await ctx.close();
  }
  ok(!errors.length, "aucune erreur dans la page " + errors.slice(0, 5).join(" | "));
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error("ÉCHEC", e); process.exit(1); });
