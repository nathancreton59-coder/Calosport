// Test de l'humeur du jour (chantier 72, mood.js) : vrai code de l'accueil et des Réglages, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/humeur-check.js
// Cinq parties en même temps, chacune sa fausse base ; une seule : PART=saisie|soutien|reglages|horsligne|divers
// SHOT_DIR=dossier : enregistre aussi des captures d'écran.
const PARTS = ["saisie", "soutien", "reglages", "horsligne", "divers"], PART = process.env.PART;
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
const profile0 = { ...db.profiles[0], calorie_goal: 2200, water_goal_ml: 2000, pause_periods: [], mood_enabled: null, mood_consent_at: null };
const of = day => (db.mood_logs || []).filter(r => r.mood_date === day);
let refuse = false, cut = false, slow = 0, uidN = 0;
function reset(p = {}){ db.profiles = [{ ...profile0, ...p }]; db.mood_logs = []; writes.length = 0; refuse = false; slow = 0; }
const put = (day, mood, at = "2026-01-02T00:00:00Z") => db.mood_logs.push({ id: `77777777-0000-4000-8000-${String(++uidN).padStart(12, "0")}`, user_id: UID, mood_date: day, mood, updated_at: at });

// Comme la base (schema_v84) : accord obligatoire, une humeur par jour, bornes, une saisie plus ancienne ne remplace pas une plus récente
async function route(r){
  const q = r.request(), u = new URL(q.url()), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  if (cut) return r.abort("internetdisconnected"); // les demandes interceptées ignorent setOffline
  const mine = u.pathname === "/rest/v1/mood_logs";
  if (refuse && mine && q.method() !== "OPTIONS") return r.fulfill({ status: 403, headers: cors, contentType: "application/json", body: '{"code":"42501","message":"refus"}' });
  if (u.pathname === "/rest/v1/profiles" && q.method() === "PATCH" && "mood_enabled" in db.profiles[0]){
    const had = db.profiles[0].mood_consent_at; await api(r); const p = db.profiles[0];
    p.mood_consent_at = p.health_consent_at && p.mood_consent_at ? had || new Date().toISOString() : null;
    if (!p.mood_consent_at && p.mood_enabled) p.mood_enabled = false;
    return;
  }
  if (!mine || q.method() !== "POST"){
    if (mine && q.method() === "GET") db.mood_logs.sort((a, b) => a.mood_date < b.mood_date ? 1 : -1);
    return api(r);
  }
  if (slow) await new Promise(f => setTimeout(f, slow));
  const b = JSON.parse(q.postData());
  if (u.searchParams.get("on_conflict") !== "user_id,mood_date" || !/merge-duplicates/.test(q.headers().prefer || "") || !Number.isInteger(b.mood) || b.mood < 1 || b.mood > 5 || !b.id)
    return r.fulfill({ status: 400, headers: cors, contentType: "application/json", body: '{"code":"23514","message":"check"}' });
  if (!db.profiles[0].mood_consent_at) return r.fulfill({ status: 403, headers: cors, contentType: "application/json", body: '{"code":"42501","message":"Accord manquant"}' });
  writes.push({ method: "UPSERT", table: "mood_logs", ...b });
  const at = new Date(Math.min(Date.parse(b.updated_at), Date.now())).toISOString(), had = of(b.mood_date)[0];
  if (!had) db.mood_logs.push({ ...b, updated_at: at });
  else if (at >= had.updated_at) Object.assign(had, { mood: b.mood, updated_at: at });
  return r.fulfill({ status: 201, headers: cors, body: "" });
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (path, o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: o.width || 390, height: 844 }, deviceScaleFactor: o.scale || 1, locale: "fr-FR", timezoneId: TZ, serviceWorkers: "block" });
    await ctx.route(SB + "/**", route);
    await ctx.addInitScript(([k, s, l, theme]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); if (!localStorage.getItem("calosport-open")) localStorage.setItem("calosport-open", JSON.stringify({ "accueil-semaine": 1, "accueil-sommeil": 1, "accueil-pas": 1, "accueil-humeur": 1 })); localStorage.setItem("calosport-theme-resolved", theme); },
      ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(360000)), o.lang || "fr", o.dark ? "dark" : "light"]);
    if (o.dark) db.profiles[0].theme_preference = "dark";
    const page = await ctx.newPage();
    ctx.offline = async v => { cut = v; await ctx.setOffline(v); };
    page.on("pageerror", e => errors.push(path + " " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::|Failed to fetch/.test(m.text())) errors.push(path + " " + m.text()); });
    if (o.clock) await page.clock.install({ time: o.clock });
    await page.goto(BASE + path); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })).catch(() => {}); await page.waitForTimeout(2200);
    return { ctx, page };
  };
  const wait = (page, ms = 700) => page.waitForTimeout(ms);
  const shot = async (page, name, sel) => { if (process.env.SHOT_DIR) await (sel ? page.locator(sel) : page).screenshot({ path: `${process.env.SHOT_DIR}/humeur-${name}.png` }); };
  const txt = async (page, sel) => (await page.locator(sel).innerText()).replace(/[\u202f\u00a0]/g, " ").trim();
  const tap = async (page, n) => { await page.locator(".mood-face").nth(n - 1).click(); await wait(page); };
  const chosen = page => page.locator('.mood-face[aria-pressed="true"]').evaluateAll(l => l.map(e => +e.dataset.k).join());
  const cell = (page, day) => page.locator(`.mood-cell[data-k="${day}"]`);
  const dlg = page => page.locator("dialog.app-dialog[open]");
  const month = page => page.locator(".mood-more summary").click();
  const helped = page => page.locator(".mood-help").count();
  const ON = { mood_enabled: true, mood_consent_at: "2026-12-01T00:00:00Z" }, SW = '.home-block-row[data-key="mood"]';
  let ctx, page;

  if (PART === "saisie"){
    reset(ON); put(YEST, 4); put(shift(TODAY, -3), 2); put(shift(TODAY, -5), 3); put(shift(TODAY, -8), 5); put(shift(TODAY, -12), 1);
    ({ ctx, page } = await open("index.html", { scale: 2 }));
    ok(await page.locator("#block-mood").isVisible() && await chosen(page) === "" && await page.locator("#mood-clear").isHidden(), "carte affichée, aujourd'hui pas noté");
    ok((await page.locator(".mood-face .w").allInnerTexts()).join() === "Très bas,Bas,Moyen,Bien,Très bien", "5 visages, un mot chacun");
    await shot(page, "carte", "#block-mood");
    await tap(page, 4);
    ok(of(TODAY).length === 1 && of(TODAY)[0].mood === 4 && await chosen(page) === "4" && /noté/.test(await txt(page, "#mood-msg")), "un seul appui : noté");
    ok(!Object.keys(writes.find(w => w.table === "mood_logs")).some(k => !["method", "table", "id", "user_id", "mood_date", "mood", "updated_at"].includes(k)), "rien d'autre n'est envoyé");
    await tap(page, 2); ok(of(TODAY).length === 1 && of(TODAY)[0].mood === 2 && await txt(page, "#mood-msg") === "Modifié ✓", "modifiable : une seule humeur par jour");
    const n0 = writes.length; await tap(page, 2); ok(writes.length === n0 && /Déjà/.test(await txt(page, "#mood-msg")), "même visage : aucun envoi, rien d'effacé");
    // appuis rapides pendant un envoi lent : le dernier gagne
    slow = 250; await page.evaluate(() => { moodSet(1); moodSet(5); moodSet(3); }); ok(await chosen(page) === "3", "appuis rapides : l'écran suit tout de suite"); await wait(page, 1800); slow = 0;
    ok(of(TODAY).length === 1 && of(TODAY)[0].mood === 3 && await chosen(page) === "3", "appuis rapides : le dernier est gardé");
    // 30 jours
    await month(page); ok(await page.locator(".mood-cell").count() === 30 && await txt(page, "#mood-count") === "6 jours notés", "30 derniers jours, 6 notés");
    ok(await page.evaluate(() => { const c = [...document.querySelectorAll(".mood-cell")], x = e => Math.round(e.getBoundingClientRect().left); return c.every((e, i) => i < 7 || x(e) === x(c[i - 7])) && c.filter(e => new Date(e.dataset.k + "T12:00").getDay() === 1).every(e => x(e) === x(document.querySelector(".mood-month .h"))); }), "calendrier : lundi à gauche, colonnes justes");
    await shot(page, "mois", "#block-mood");
    await cell(page, shift(TODAY, -2)).click(); await wait(page); await tap(page, 5);
    ok(of(shift(TODAY, -2))[0].mood === 5 && of(TODAY)[0].mood === 3 && await cell(page, shift(TODAY, -2)).getAttribute("aria-label").then(s => /: Très bien$/.test(s)), "jour passé noté, aujourd'hui inchangé");
    await page.fill("#mood-day", OLD); await wait(page); await tap(page, 1); ok(of(OLD)[0].mood === 1 && await chosen(page) === "1", "jour ancien noté par la date");
    await page.fill("#mood-day", shift(TODAY, 1)); await wait(page); ok(await page.inputValue("#mood-day") === OLD && await page.locator("#mood-msg.bad").count() === 1, "jour futur refusé");
    await page.click("#mood-clear"); await wait(page); ok(!of(OLD).length && db.mood_logs.length === 7 && await chosen(page) === "" && await page.locator("#mood-clear").isHidden(), "effacer : ce jour seulement");
    // refus du serveur
    await cell(page, TODAY).click(); await wait(page); refuse = true; await tap(page, 1);
    ok(await chosen(page) === "3" && /non enregistrée/.test(await txt(page, "#mood-msg")), "refus du serveur : dit, l'humeur d'avant revient");
    await page.click("#mood-clear"); await wait(page); ok(await chosen(page) === "3" && /Impossible/.test(await txt(page, "#mood-msg")), "effacement refusé : dit, l'humeur reste"); refuse = false;
    await page.evaluate(() => scrollTo(0, 0)); await wait(page);   // le bouton « + » se cache quand on descend
    await page.click(".quick-fab"); await page.click("#quick-mood"); await wait(page); ok(await page.evaluate(() => document.activeElement.classList.contains("mood-face")), "bouton « + » → Mon humeur");
    await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); await wait(page); ok(of(TODAY)[0].mood === 2 && await page.evaluate(() => document.activeElement.dataset.k === "2"), "au clavier : noté, le visage garde la sélection");
    ok(!writes.some(w => w.table !== "mood_logs" && !["profiles", "award_xp"].includes(w.table) && w.method !== "RPC"), "aucune autre table touchée");
    await page.locator(".mood-links button", { hasText: "Masquer" }).click(); await dlg(page).locator(".ok").click(); await wait(page);
    ok(await page.locator("#block-mood").isHidden() && await page.locator("#quick-mood").isHidden() && db.profiles[0].mood_enabled === false && db.mood_logs.length === 7, "masquée, humeurs gardées");
    await page.reload(); await wait(page, 2200); ok(await page.locator("#block-mood").isHidden(), "reste masquée"); await ctx.close();
    // plus de 60 jours notés : un jour ancien est bien relu
    reset(ON); for (let i = 0; i < 90; i++) put(shift(TODAY, -i), 1 + i % 5);
    ({ ctx, page } = await open("index.html")); await month(page); await page.fill("#mood-day", shift(TODAY, -80)); await wait(page); ok(await chosen(page) === "1", "jour au-delà des 60 derniers : relu"); await ctx.close();
  }

  if (PART === "soutien"){
    const D = n => shift(TODAY, -n);
    const rule = [[[0, 1], [1, 1], [2, 1], true, "3 jours de suite"], [[1, 1], [2, 1], [3, 1], true, "jusqu'à hier"], [[0, 1], [2, 1], [5, 1], true, "avec des jours non notés"],
      [[0, 1], [1, 1], false, "2 jours seulement"], [[0, 2], [1, 1], [2, 1], [3, 1], false, "un peu mieux aujourd'hui"], [[0, 2], [1, 2], [2, 2], false, "« Bas » seulement"],
      [[2, 1], [3, 1], [4, 1], false, "rien depuis 2 jours"], [[0, 1], [1, 1], [9, 1], false, "trop espacés"], [false, "rien de noté"]];
    reset(ON); ({ ctx, page } = await open("index.html"));
    for (const c of rule){ const name = c.pop(), want = c.pop(); const rows = Object.fromEntries(c.map(([n, m]) => [D(n), { mood: m }]));
      ok(await page.evaluate(([r, today]) => moodIsLow(r, today), [rows, TODAY]) === want, `règle : ${name} → ${want ? "message" : "rien"}`); }
    ok(!await helped(page) && await page.locator("#mood-help-link").isVisible(), "pas de message, lien toujours là");
    await page.click("#mood-help-link"); await wait(page); ok(await helped(page) === 1 && !/difficiles/.test(await txt(page, ".mood-help")) && /3114/.test(await txt(page, ".mood-help")), "ouvert à la demande, sans commentaire");
    await page.click("#mood-help-link"); await wait(page, 200); ok(!await helped(page), "refermé"); await ctx.close();
    reset(ON); put(D(1), 1); put(D(2), 1); ({ ctx, page } = await open("index.html", { scale: 2 }));
    ok(!await helped(page), "2 jours très bas : rien"); await tap(page, 1);
    const s = await txt(page, ".mood-help"); ok(/difficiles/.test(s) && /3114/.test(s) && /gratuit, 24 h\/24/.test(s) && /15 ou le 112/.test(s) && /Hors de France/.test(s) && /aucun diagnostic/.test(s), "3e jour très bas : message de soutien");
    ok(await page.locator(".mood-help a").getAttribute("href") === "tel:3114" && of(TODAY)[0].mood === 1, "bouton d'appel, humeur bien notée, rien de bloqué");
    await shot(page, "soutien", "#block-mood");
    await page.evaluate(() => localStorage.setItem("calosport-open", "{}")); await page.reload(); await wait(page, 2200); ok(await page.locator(".mood-help").isVisible(), "carte repliée : elle s'ouvre seule pour montrer le message de soutien");
    await page.locator(".mood-help button").click(); await wait(page, 200); ok(!await helped(page), "facultatif : se ferme"); await page.reload(); await wait(page, 2200); ok(!await helped(page), "fermé : pas remontré");
    await page.evaluate(d => moodLocalSave({ helpClosed: d }), D(7)); await page.reload(); await wait(page, 2200); ok(await helped(page) === 1, "toujours très bas 7 jours plus tard : reproposé");
    await tap(page, 3); ok(!await helped(page), "humeur corrigée : le message disparaît");
    ok(!writes.some(w => w.method === "RPC" && !/award_xp|streak|month|challenge|get_|my_plus/.test(w.table)), "personne n'est prévenu"); await ctx.close();
    reset({ ...ON, pause_periods: [{ start: D(5), end: shift(TODAY, 3) }] }); put(D(0), 1); put(D(1), 1); put(D(2), 1);
    ({ ctx, page } = await open("index.html")); ok(await helped(page) === 1, "pendant une pause : le message reste proposé"); await tap(page, 4); ok(of(TODAY)[0].mood === 4, "pendant une pause : on peut noter"); await ctx.close();
    reset(); put(D(0), 1); put(D(1), 1); put(D(2), 1); ({ ctx, page } = await open("index.html")); ok(await page.locator("#block-mood").isHidden() && !await helped(page), "carte coupée : aucun message"); await ctx.close();
  }

  if (PART === "reglages"){
    reset(); const asked = [];
    ({ ctx, page } = await open("index.html")); page.on("request", r => asked.push(r.url())); await page.reload(); await wait(page, 2200);
    ok(await page.locator("#block-mood").isHidden() && await page.locator("#quick-mood").isHidden() && !asked.some(u => u.includes("mood_logs")), "coupée au départ : rien d'affiché ni de lu"); 
    await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await wait(page, 2200);
    ok(await page.locator(SW).count() === 1 && !(await page.locator(SW + " input").isChecked()), "Réglages : coupé");
    const sw = async () => { await page.locator(SW + " .switch").click(); await wait(page, 500); }, on = () => page.locator(SW + " input").isChecked();
    await sw(); ok(/donnée de santé/.test(await txt(page, "dialog.app-dialog[open] p")) && db.profiles[0].mood_consent_at === null, "première activation : accord demandé d'abord"); await shot(page, "accord");
    await dlg(page).locator("button", { hasText: "Refuser" }).click(); await wait(page);
    ok(!(await on()) && !db.profiles[0].mood_consent_at && !db.profiles[0].mood_enabled, "refus : carte coupée, rien d'enregistré");
    await sw(); await page.keyboard.press("Escape"); await wait(page); ok(!(await on()) && !db.profiles[0].mood_consent_at, "fenêtre fermée au clavier = refus");
    await ctx.offline(true); await sw(); await dlg(page).locator(".ok").click(); await wait(page);
    ok(!(await on()) && /accord n'a pas pu/.test(await txt(page, "#mood-settings-msg")), "sans réseau : accord non enregistré, carte coupée, dit"); await ctx.offline(false); await wait(page, 600);
    await sw(); await dlg(page).locator(".ok").click(); await wait(page);
    ok(!!db.profiles[0].mood_consent_at, "accord accepté : daté dans le compte");
    const given = db.profiles[0].mood_consent_at; await sw(); ok(db.profiles[0].mood_enabled === false && db.profiles[0].mood_consent_at === given, "coupée : l'accord est gardé");
    await sw(); ok(await dlg(page).count() === 0 && db.profiles[0].mood_enabled === true && db.profiles[0].mood_consent_at === given, "réactivée : pas redemandé");
    ok(db.profiles[0].mood_enabled === true && await page.locator(SW + " input").isChecked() && /Enregistré/.test(await txt(page, "#mood-settings-msg")), "activé dans Réglages");
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "Réglages : pas de débordement");
    await page.locator(SW).scrollIntoViewIfNeeded(); await shot(page, "reglages");
    for (let i = 0; i < 7; i++) await page.evaluate(() => moveHomeBlock("mood", -1));
    await page.goto(BASE + "index.html"); await wait(page, 2200); ok(await page.locator("#block-mood").isVisible() && await page.locator("#home-blocks > :first-child").getAttribute("id") === "block-mood", "affichée, ordre choisi respecté");
    // export
    put(TODAY, 2); await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await wait(page, 2200);
    const exp = async () => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.evaluate(() => exportAllData())]); return JSON.parse(require("fs").readFileSync(await d.path(), "utf8")); };
    let out = await exp(); ok(out.mood_logs.length === 1 && out.mood_logs[0].mood === 2 && !out.export.erreurs, "export : humeurs comprises");
    ok(await page.evaluate(async id => { const k = "calosport-mood-" + id, had = !!localStorage.getItem(k); await clearDeviceData(); return had && !localStorage.getItem(k); }, UID), "copie de l'appareil effacée à la déconnexion");
    await page.evaluate(() => Promise.all([moodSetFromSettings(false), moodSetFromSettings(true), moodSetFromSettings(false)])); ok(db.profiles[0].mood_enabled === false && await page.evaluate(() => !moodLocal().pending), "interrupteur appuyé vite : le dernier choix gagne"); await ctx.close();
    // accord santé retiré
    reset(ON); put(YEST, 3); ({ ctx, page } = await open("settings.html")); await page.evaluate(() => withdrawHealthConsent()); await wait(page, 1500);
    ok(/consent\.html/.test(page.url()) && !db.profiles[0].mood_consent_at && db.profiles[0].mood_enabled === false && of(YEST).length === 1, "accord santé retiré : carte coupée, accord humeur effacé, humeurs gardées");
    ok(await page.evaluate(id => { const l = JSON.parse(localStorage.getItem("calosport-mood-" + id)); return l.enabled === false && l.consent === false; }, UID), "copie de l'appareil coupée aussi");
    db.profiles[0].health_consent_at = new Date().toISOString(); await page.goto(BASE + "index.html"); await wait(page, 2200); ok(await page.locator("#block-mood").isHidden(), "accord santé redonné : la carte reste coupée");
    await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await wait(page, 2200); await page.locator(SW + " .switch").click(); await wait(page, 500); ok(await dlg(page).count() === 1, "accord humeur redemandé"); await ctx.close();
    // carte activée sans accord en base, réglage en attente sur l'appareil : jamais affichée
    reset({ mood_enabled: true }); ({ ctx, page } = await open("index.html")); await page.evaluate(() => moodLocalSave({ enabled: true, pending: true })); await page.reload(); await wait(page, 2200);
    ok(await page.locator("#block-mood").isHidden() && await page.evaluate(async () => { moodShown = localISODate(); return !!(await supabaseClient.from("mood_logs").upsert({ user_id: currentUser.id, mood_date: moodShown, mood: 3 }, { onConflict: "user_id,mood_date" })).error; }) && !db.mood_logs.length, "sans accord : carte masquée, humeur refusée"); await ctx.close();
    // jamais montrée aux amis
    const src = f => require("fs").readFileSync(require("path").join(__dirname, "../..", f), "utf8");
    ok(!["social.html", "challenges.js", "share-card.js", "year-recap.js", "bilan-pdf.js", "duo.js"].some(f => /mood/i.test(src(f))), "absente des pages et images partagées");
    // migration pas passée
    reset(); delete db.profiles[0].mood_enabled; delete db.profiles[0].mood_consent_at; delete db.mood_logs;
    const missing = async r => /\/mood_logs/.test(r.request().url()) && r.request().method() !== "OPTIONS" ? r.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: '{"code":"PGRST205","message":"Could not find the table"}' }) : route(r);
    ({ ctx, page } = await open("index.html")); asked.length = 0; page.on("request", r => asked.push(r.url())); await page.reload(); await wait(page, 2200);
    ok(await page.locator("#block-mood").isHidden() && !asked.some(u => u.includes("mood_logs")), "avant la migration : accueil inchangé");
    await ctx.route(SB + "/**", missing); await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await wait(page, 2200); ok(await page.locator(SW).count() === 0 && await page.locator(".home-block-row").count() === 6, "avant la migration : Réglages inchangés");
    out = await exp(); ok(!out.export.erreurs, "avant la migration : export sans erreur"); await ctx.close();
  }

  if (PART === "horsligne"){
    reset(ON); put(YEST, 4); put(TODAY, 2);
    ({ ctx, page } = await open("index.html")); await month(page);
    await ctx.offline(true); await tap(page, 3); await tap(page, 5);
    ok(of(TODAY)[0].mood === 2 && await chosen(page) === "5" && !(await page.locator("#mood-msg.bad").count()), "hors ligne : affiché tout de suite");
    await cell(page, YEST).click(); await wait(page); await page.click("#mood-clear"); await wait(page); ok(await chosen(page) === "", "hors ligne : hier effacé à l'écran");
    await page.evaluate(() => moodLoad()); ok(await page.evaluate(() => JSON.stringify(Object.values(moodRows).map(r => r.mood))) === "[5]", "hors ligne : relu depuis la copie, une humeur par jour");
    await page.evaluate(() => moodSaveSetting(false)); ok(db.profiles[0].mood_enabled === true, "réglage changé hors ligne : gardé sur l'appareil");
    await page.evaluate(() => moodSaveSetting(true));
    await ctx.offline(false); await wait(page, 3500);
    ok(of(TODAY).length === 1 && of(TODAY)[0].mood === 5 && !of(YEST).length && await page.evaluate(() => offlinePendingCount()) === 0, "retour du réseau : envoyé, hier effacé, pas de doublon");
    await page.reload(); await wait(page, 2500); ok(await page.evaluate(() => !moodLocal().pending) && await chosen(page) === "5", "réglage renvoyé à l'ouverture suivante");
    // un autre appareil a noté plus tard
    await ctx.offline(true); await tap(page, 1); Object.assign(of(TODAY)[0], { mood: 4, updated_at: new Date(Date.now() + 500).toISOString() }); await wait(page, 900);
    await ctx.offline(false); await wait(page, 3500); ok(of(TODAY)[0].mood === 4 && await chosen(page) === "4", "saisie ancienne : la plus récente d'un autre appareil est gardée"); await ctx.close();
    // horloge en retard de 3 h
    reset(ON); put(TODAY, 1, new Date().toISOString()); ({ ctx, page } = await open("index.html")); await page.evaluate(() => { const n = Date.now; Date.now = () => n() - 3 * 3600000; }); await tap(page, 3); ok(of(TODAY)[0].mood === 3, "horloge en retard : correction acceptée"); await ctx.close();
    // jamais lu avec du réseau
    reset(ON); ({ ctx, page } = await open("index.html"));
    await page.evaluate(() => new Promise(r => { const q = indexedDB.open("calosport-offline"); q.onsuccess = () => { const t = q.result.transaction("reads", "readwrite"); t.objectStore("reads").clear(); t.oncomplete = r; }; }));
    await ctx.offline(true); await tap(page, 4); ok(await page.evaluate(() => moodLoad().then(o => o && moodRows[localISODate()].mood === 4)), "sans copie : la saisie en attente est relue"); await ctx.offline(false); await ctx.close();
  }

  if (PART === "divers"){
    for (const width of [280, 360, 390, 820, 1280]){
      reset(ON); for (let i = 0; i < 30; i++) put(shift(TODAY, -i), i < 3 ? 1 : 1 + i % 5);
      ({ ctx, page } = await open("index.html", { width, dark: width > 800, lang: width === 360 ? "en" : "fr", scale: 2 })); await month(page);
      const w = await page.evaluate(() => { const c = document.querySelector(".mood-card"), d = document.documentElement, all = d.scrollWidth;
        const cut = [...c.querySelectorAll(".mood-face .w,.mood-cell .f,.mood-help p,.mood-links button")].filter(e => e.offsetWidth > e.parentElement.clientWidth + 1).length, inside = c.scrollWidth > c.clientWidth + 1;
        const b = document.getElementById("block-mood"); b.hidden = true; const without = d.scrollWidth; b.hidden = false;
        const small = [...c.querySelectorAll(".mood-face,.mood-cell,.mood-help-btns > *")].filter(e => e.offsetHeight < 44).length;
        return { bad: inside || cut > 0 || small > 0 || all > Math.max(innerWidth, without) + 1, cut, inside, small, all, without }; });
      ok(!w.bad, `sans débordement à ${width} px, touches de 44 px ${w.bad ? JSON.stringify(w) : ""}`); if ([280, 1280].includes(width)) await shot(page, "carte-" + width, "#block-mood"); await ctx.close();
    }
    // Minuit : page restée ouverte
    reset(ON); ({ ctx, page } = await open("index.html", { clock: new Date(YEST + "T23:58:00+01:00") })); await page.clock.setSystemTime(new Date(TODAY + "T00:10:00+01:00"));
    await tap(page, 4); ok(of(YEST).length === 1 && !of(TODAY).length, "après minuit sans quitter l'écran : compte pour le jour affiché"); await ctx.close();
    reset(ON); ({ ctx, page } = await open("index.html", { clock: new Date(YEST + "T23:58:00+01:00") })); await page.clock.setSystemTime(new Date(TODAY + "T00:10:00+01:00"));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await wait(page); await tap(page, 4); ok(of(TODAY).length === 1 && !of(YEST).length, "appli rouverte le lendemain : nouveau jour"); await ctx.close();
    for (const m of ["sport", "nutrition"]){ reset({ ...ON, app_mode: m }); ({ ctx, page } = await open("index.html")); ok(await page.locator("#block-mood").isVisible(), "usage « " + m + " » : carte visible"); await ctx.close(); }
    // Anglais
    reset(ON); put(YEST, 1); put(shift(TODAY, -2), 1);
    ({ ctx, page } = await open("index.html", { lang: "en", dark: true, scale: 2 })); await month(page); await tap(page, 1);
    const FR = /[àâçéèêîôû]|\b(jours?|noter|humeur|masquer|effacer|bas|bien|moyen|aujourd|lun|mer|jeu|ven|sam|dim|appeler)\b/i, all = async s => page.locator(s).evaluate(e => [e.innerText, ...[...e.querySelectorAll("[aria-label],[title]")].flatMap(x => [x.getAttribute("aria-label"), x.title])].filter(Boolean).join("\n"));
    let s = await all("#block-mood"); ok(!FR.test(s) && /crisis line in your country/.test(s) && /In France, call 3114/.test(s) && /3 days logged/.test(s), "anglais : carte et message " + (s.match(FR) || "")); await shot(page, "anglais-sombre", "#block-mood");
    await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await wait(page, 2200); s = await all(SW); ok(!FR.test(s) && /Mood of the day/.test(s), "anglais : Réglages " + (s.match(FR) || ""));
    db.profiles[0].mood_consent_at = null; await page.reload(); await wait(page, 2200); await page.locator(SW + " .switch").click(); await wait(page, 500); s = await txt(page, "dialog.app-dialog[open]"); ok(!FR.test(s) && /Your mood is health data/.test(s) && /I agree/.test(s) && /Decline/.test(s), "anglais : accord"); await ctx.close();
    reset(ON); db.profiles[0].weekly_workout_goal = 3; refuse = true; ({ ctx, page } = await open("index.html")); ok(/Impossible de lire/.test(await txt(page, "#mood-msg")), "lecture impossible : dit"); refuse = false; await ctx.close();
  }
  ok(!errors.length, "aucune erreur dans la page " + errors.slice(0, 5).join(" | "));
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error("ÉCHEC", e); process.exit(1); });
