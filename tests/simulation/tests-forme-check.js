// Test des tests de forme (chantier 60) : vrai code de la page Sport, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/tests-forme-check.js
// PART=saisie,chrono,rappel,offline,affichage pour une partie ; captures d'écran si SHOTS=<dossier>.
const { chromium } = require("playwright");
const fs = require("fs");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api");
const KEY = "sb-chudgiyvesnjftggbpyx-auth-token", COPY = "calosport-fitness-tests-" + UID;
const SHOTS = process.env.SHOTS, PART = (process.env.PART || "saisie,chrono,rappel,offline,affichage").split(",");
let fails = 0, n = 0, missing = false, refuse = false;
const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
const eq = (a, b, m) => ok(a === b, m + (a === b ? " : " + b : ` : attendu « ${b} », obtenu « ${a} »`));
const has = (txt, x, m) => ok(txt.includes(x), m + (txt.includes(x) ? "" : ` : « ${x} » absent de « ${txt.slice(0, 300)} »`));
// Horloge de la page fixée au 22 décembre 2026, 10 h (sinon les résultats dépendraient du jour du test)
const NOW = new Date(2026, 11, 22, 10);
const row = (test, value, tested_on) => ({ id: `f0000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, user_id: UID, test, value, tested_on, created_at: tested_on + "T10:00:00Z" });
const rows = () => db.fitness_tests || [];

(async () => {
  const browser = await chromium.launch();
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 240000).unref();
  const errs = [], outside = [];
  const open = async ({ lang = "fr", unit = "km", theme = "light", mode = "both", width = 390, sw = "block", page = "sport.html", clock = true } = {}) => {
    Object.assign(db.profiles[0], { distance_unit: unit, theme_preference: theme, app_mode: mode });
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: sw, locale: "fr-FR", timezoneId: "Europe/Paris", deviceScaleFactor: SHOTS ? 2 : 1 });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => {
      const u = r.request().url(), m = r.request().method();
      if (!u.startsWith(SB)){ outside.push(u); return r.abort(); }
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
      if (u.includes("/fitness_tests") && m !== "OPTIONS"){
        if (missing) return r.fulfill({ status: 404, headers: cors, contentType: "application/json", body: JSON.stringify({ code: "PGRST205", message: "Could not find the table" }) });
        if (refuse && m !== "GET") return r.fulfill({ status: 400, headers: cors, contentType: "application/json", body: JSON.stringify({ code: "23514", message: "refus" }) });
      }
      return api(r);
    });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message));
    p.on("console", m => { if (/Content Security Policy/.test(m.text())) errs.push(m.text()); });
    if (clock) await p.clock.install({ time: NOW });
    await p.goto(BASE + "calosport-icon.svg");
    await p.evaluate(([k, s, l, t]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", t); localStorage.setItem("calosport-theme-resolved", t); },
      [KEY, JSON.stringify({ ...session(3600), expires_at: Math.max(NOW / 1000, Date.now() / 1000) + 86400 * 30 | 0 }), lang, theme]);
    await p.goto(BASE + (page === "sport.html" ? "sport.html?tab=resultats" : page)); await p.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })).catch(() => {});
    if (page === "sport.html" && !missing && mode !== "nutrition") await p.waitForSelector("#ft-open");
    await p.waitForTimeout(600);
    return p;
  };
  const text = (p, s = "#ft-overlay") => p.locator(s).innerText();
  const enter = async (p, id) => { await p.click("#ft-open"); await p.click(`#ft-overlay [data-test="${id}"]`); };
  const save = async p => { await p.click("#ft-save"); await p.waitForTimeout(250); };
  const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }); };
  const full = async (p, name) => { if (!SHOTS) return; const v = p.viewportSize(); const h = await p.evaluate(() => document.getElementById("ft-overlay").scrollHeight); await p.setViewportSize({ width: v.width, height: h }); await shot(p, name); await p.setViewportSize(v); };
  const undo = p => p.locator("#undo-bar .undo-btn");

  if (PART.includes("saisie")){
    console.log("--- saisie");
    db.fitness_tests = [];
    let p = await open();
    has(await text(p, "#ft-open"), "tous les 2 mois", "carte sans résultat : présentation, pas de rappel");
    await p.click("#ft-open");
    has(await text(p), "avis médical", "avertissement dans la liste");
    await p.click('[data-test="pushups"]');
    for (const w of ["maladie du cœur", "enceinte", "blessure", "Arrête-toi tout de suite", "Échauffement conseillé"]) has(await text(p), w, "écran du test");
    await p.click("#ft-go");
    for (const [v, m] of [["", "au moins 1 pompe"], ["0", "au moins 1 pompe"], ["-3", "au moins 1 pompe"], ["12,5", "au moins 1 pompe"], ["9999", "trop grand"]]){
      await p.fill("#ft-v", v); await save(p); has(await text(p, "#ft-msg"), m, `refusé : « ${v} »`);
    }
    await p.fill("#ft-v", "20"); await p.fill("#ft-date", "2027-01-05"); await save(p);
    has(await text(p, "#ft-msg"), "date passée", "date future refusée");
    eq(rows().length, 0, "rien d'enregistré tant que la saisie est fausse");
    await p.fill("#ft-date", "2026-10-12"); await save(p);
    eq(JSON.stringify([rows()[0].test, rows()[0].value, rows()[0].tested_on, rows()[0].user_id]), JSON.stringify(["pushups", 20, "2026-10-12", UID]), "test noté à une date passée");
    has(await text(p), "point de départ", "premier résultat : point de départ");
    eq(await p.locator(".ft-chart").count(), 0, "un seul résultat : pas de courbe");
    await p.click("#ft-go"); await p.fill("#ft-v", "26");
    await p.evaluate(() => { const f = document.querySelector("#ft-overlay form"); f.requestSubmit(); f.requestSubmit(); }); await p.waitForTimeout(300);
    eq(rows().length, 2, "double appui : un seul résultat");
    has(await text(p, ".ft-summary"), "+6 pompes par rapport à la fois d'avant (12 octobre)", "comparaison (26 contre 20)");
    has(await text(p, ".ft-summary"), "22 février", "prochain test 2 mois plus tard");
    eq(await p.locator(".ft-chart .ft-dot").count(), 2, "courbe à deux points");
    await p.click('[data-kind="pushups_knees"]');
    eq(await p.locator(".ft-row").count(), 0, "sur les genoux : aucun résultat, courbe à part");
    await p.click("#ft-go"); await p.fill("#ft-v", "40"); await save(p);
    eq(rows()[2].test, "pushups_knees", "enregistré à part");
    has(await text(p, ".ft-summary"), "point de départ", "pas comparé aux pompes sur les pieds");
    await p.click('[data-kind="pushups"]');
    eq(await p.locator(".ft-row").count(), 2, "sur les pieds : toujours 2 résultats");
    // résultat plus ancien ajouté après : rangé à sa date, comparaison inchangée
    await p.click("#ft-go"); await p.fill("#ft-v", "15"); await p.fill("#ft-date", "2026-08-01"); await save(p);
    has(await text(p, ".ft-summary"), "26 pompes", "un ancien test ajouté après reste à sa date");
    has(await text(p, ".ft-row >> nth=2"), "15 pompes", "liste dans l'ordre des dates");
    await p.locator(".ft-chart g").nth(1).dispatchEvent("click");
    has(await text(p, "#ft-read"), "20 pompes", "toucher un point affiche sa valeur");
    // corriger
    await p.locator(".ft-row").first().getByLabel("Corriger ce résultat").click();
    eq(await p.inputValue("#ft-v"), "26", "corriger : valeur reprise");
    await p.fill("#ft-v", "18"); await save(p);
    eq(rows().length + "/" + rows()[1].value, "4/18", "corrigé sur la même ligne");
    has(await text(p, ".ft-summary"), "−2 pompes", "baisse affichée");
    has(await text(p, ".ft-summary"), "varie d'un jour à l'autre", "baisse : ton neutre");
    // supprimer puis annuler
    await p.locator(".ft-row").first().getByLabel("Supprimer ce résultat").click();
    await undo(p).waitFor();
    eq(rows().length, 3, "supprimé"); eq(await p.locator(".ft-row").count(), 2, "retiré de la liste");
    await undo(p).click(); await p.waitForTimeout(500);
    eq(rows().length, 4, "Annuler : remis en base"); eq(await p.locator(".ft-row").count(), 3, "remis dans la liste");
    // refus du serveur
    refuse = true; await p.click("#ft-go"); await p.fill("#ft-v", "30"); await save(p);
    has(await text(p, "#ft-msg"), "n'a pas pu être enregistré", "refus du serveur annoncé, saisie gardée"); eq(await p.inputValue("#ft-v"), "30", "saisie gardée");
    refuse = false; await save(p); eq(rows().length, 5, "nouvel essai : enregistré une fois");
    await p.context().close();

    db.fitness_tests = [row("run12", 2230, "2026-10-01")];
    p = await open(); await enter(p, "run12"); await p.click("#ft-past");
    await p.fill("#ft-v", "2350"); await save(p); has(await text(p, "#ft-msg"), "2,35 pour 2350 m", "2350 saisi en km : aide");
    await p.fill("#ft-v", "2,35"); await save(p);
    eq(rows()[1].value, 2350, "2,35 km = 2350 m"); has(await text(p, ".ft-summary"), "+120 m", "écart en mètres");
    await p.context().close();
    p = await open({ unit: "mi" }); await enter(p, "run12");
    has(await text(p, ".ft-summary"), "1,46 mi", "affiché en miles"); has(await text(p, ".ft-summary"), "+0,07 mi", "écart en miles");
    await p.locator(".ft-row").first().getByLabel("Corriger ce résultat").click(); await p.fill("#ft-date", "2026-12-20"); await save(p);
    eq(rows()[1].value + " " + rows()[1].tested_on, "2350 2026-12-20", "miles : changer la date ne change pas la distance");
    await p.click("#ft-past"); await p.fill("#ft-v", "1.5"); await save(p);
    eq(rows()[2].value, 2414, "1,5 mile = 2414 m");
    await p.context().close();
  }

  if (PART.includes("chrono")){
    console.log("--- chrono");
    db.fitness_tests = [];
    let p = await open(); await enter(p, "plank"); await p.click("#ft-go");
    ok(await p.locator("#ft-stop").isDisabled(), "préparation : bouton d'arrêt inactif");
    await p.clock.runFor(5000); has(await text(p, "#ft-phase"), "Prépare-toi", "10 s pour se placer"); await shot(p, "gainage-prep");
    await p.clock.runFor(5000 + 83400); eq(await text(p, "#ft-time"), "1:23", "le temps monte"); await shot(p, "gainage");
    await p.click("#ft-stop");
    const near = await p.inputValue("#ft-m") + ":" + await p.inputValue("#ft-s");
    ok(/^1:2[345]$/.test(near), "temps repris dans le formulaire (" + near + ")");
    await p.fill("#ft-s", "75"); await save(p); has(await text(p, "#ft-msg"), "0 à 59", "75 secondes refusé");
    await p.fill("#ft-s", "20"); await save(p); eq(rows()[0].value, 80, "1 min 20 = 80 s, corrigeable avant d'enregistrer");
    // quitter après le chrono : confirmation
    await p.click("#ft-go"); await p.clock.runFor(15000); await p.click("#ft-close");
    await p.getByText("Rien ne sera enregistré").waitFor(); ok(true, "quitter pendant le test : question");
    await p.locator("button", { hasText: /^(OK|Oui|Confirmer|Continuer)$/ }).last().click(); await p.waitForTimeout(200);
    eq(await p.locator("#ft-run").count() + "/" + rows().length, "0/1", "arrêté sans rien enregistrer");
    await p.click("#ft-close"); await p.click('[data-test="run12"]'); await p.click("#ft-go");
    await p.clock.runFor(10200); has(await text(p, "#ft-phase"), "Cours", "départ après 10 s");
    await p.clock.runFor(360000); has(await text(p, "#ft-phase"), "Mi-temps", "mi-temps annoncée"); await shot(p, "course");
    await p.clock.runFor(300000); has(await text(p, "#ft-phase"), "Dernière minute", "dernière minute annoncée");
    await p.clock.runFor(60000); has(await text(p), "bravo", "fin : saisie de la distance"); await shot(p, "course-fin");
    await p.fill("#ft-v", "2,1"); await save(p); eq(rows()[1].test + " " + rows()[1].value, "run12 2100", "distance enregistrée");
    // téléphone en veille : réveillé 5 min après la fin
    await p.click("#ft-go"); await p.clock.runFor(11000); await p.clock.fastForward(1019000); await p.clock.runFor(400);
    has(await text(p), "finies depuis 5:", "retour après la fin : distance à 12 minutes demandée");
    await p.context().close();
  }

  if (PART.includes("rappel")){
    console.log("--- rappel, douleur, pause");
    db.pain_reports = []; db.profiles[0].pause_periods = [];
    db.fitness_tests = [row("pushups", 20, "2026-10-22"), row("plank", 60, "2026-10-23"), row("run12", 2000, "2026-09-01")];
    let p = await open();
    let c = await text(p, "#ft-open"); has(c, "Pompes maximum, Course de 12 minutes", "rappel : 2 mois jour pour jour et plus"); ok(!c.includes("Gainage"), "pas de rappel la veille des 2 mois");
    eq(await p.evaluate(() => ["2026-12-31", "2027-12-30", "2026-11-30", "2026-01-15"].map(ftNext).join()), "2027-02-28,2028-02-29,2027-01-30,2026-03-15", "2 mois plus tard, fins de mois");
    await shot(p, "carte-rappel");
    await p.click("#ft-open"); await p.click("#ft-remind"); await p.click("#ft-close"); has(await text(p, "#ft-open"), "tous les 2 mois", "rappel coupé");
    await p.reload(); await p.waitForSelector("#ft-open"); await p.waitForTimeout(400); has(await text(p, "#ft-open"), "tous les 2 mois", "rappel coupé gardé");
    await p.context().close();
    const pain = zone => [{ id: "66666666-6666-4666-8666-666666666666", user_id: UID, zone, intensity: 2, start_date: "2026-12-21", end_date: "2027-01-05" }];
    db.pain_reports = pain("Genou"); p = await open();
    c = await text(p, "#ft-open"); ok(c.includes("Pompes") && !c.includes("Course"), "douleur au genou : course pas rappelée");
    await p.click("#ft-open"); has(await text(p, '[data-test="run12"]'), "Pas proposé", "course pas proposée");
    await p.click('[data-test="run12"]'); eq(await p.locator("#ft-go").count(), 0, "pas de bouton Démarrer"); has(await text(p), "Genou", "raison affichée"); eq(await p.locator(".ft-row").count(), 1, "résultats toujours visibles"); eq(await p.locator("#ft-past").count(), 1, "un test déjà fait peut être noté");
    await full(p, "douleur");
    await p.click("#ft-close"); await p.click('[data-test="pushups"]'); eq(await p.locator("#ft-go").count(), 1, "pompes sur les pieds proposées");
    await p.click('[data-kind="pushups_knees"]'); eq(await p.locator("#ft-go").count(), 0, "pompes sur les genoux pas proposées");
    await p.click("#ft-close"); await p.click("#ft-close");
    await p.evaluate(() => pageTabShow("seance")); await p.click(".pain-done"); await p.evaluate(() => pageTabShow("resultats")); await p.waitForTimeout(500); has(await text(p, "#ft-open"), "Course de 12 minutes", "« C'est passé » : course de nouveau proposée sans recharger");
    await p.context().close();
    db.pain_reports = []; db.profiles[0].pause_periods = [{ start: "2026-12-20", end: "2027-01-03" }];
    p = await open(); has(await text(p, "#ft-open"), "tous les 2 mois", "pause : aucun rappel");
    await enter(p, "plank"); eq(await p.locator("#ft-go").count(), 0, "pause : test pas proposé"); has(await text(p), "mode pause", "pause expliquée");
    await p.context().close(); db.profiles[0].pause_periods = [];
    p = await open({ mode: "nutrition" }); ok(await p.locator("#fitness-tests-card").isHidden(), "carte masquée en mode calories seul"); await p.context().close();
  }

  if (PART.includes("offline")){
    console.log("--- hors ligne, table absente, export");
    db.fitness_tests = [row("pushups", 20, "2026-10-12")];
    let p = await open({ sw: "allow", clock: false });
    await p.waitForFunction(() => navigator.serviceWorker.ready.then(r => !!r.active));
    await p.reload(); await p.waitForSelector("#ft-open"); await p.waitForTimeout(1500);
    await p.context().setOffline(true);
    await p.reload(); await p.waitForSelector("#ft-open", { timeout: 20000 }); await p.waitForTimeout(800);
    await enter(p, "pushups"); eq(await p.locator(".ft-row").count(), 1, "hors ligne : résultats visibles");
    await p.click("#ft-go"); await p.fill("#ft-v", "25"); await p.fill("#ft-date", "2026-12-21"); await save(p);
    has(await text(p, ".ft-summary"), "+5 pompes", "hors ligne : résultat noté et comparé"); eq(rows().length, 1, "rien d'envoyé sans réseau");
    await p.reload(); await p.waitForSelector("#ft-open", { timeout: 20000 }); await p.waitForTimeout(800);
    await enter(p, "pushups"); eq(await p.locator(".ft-row").count(), 2, "toujours là après rechargement hors ligne");
    await p.locator(".ft-row").nth(1).getByLabel("Supprimer").click(); await undo(p).waitFor(); await undo(p).click(); await p.waitForTimeout(400);
    eq(await p.locator(".ft-row").count(), 2, "hors ligne : suppression annulée");
    await p.context().setOffline(false); await p.waitForTimeout(2500);
    eq(rows().map(r => r.value).join(), "20,25", "au retour du réseau : envoyé une seule fois");
    eq(await p.locator(".ft-row").count(), 2, "écran à jour après l'envoi");
    ok(await p.evaluate(k => localStorage.getItem(k) !== null, COPY), "copie sur l'appareil");
    await p.evaluate(() => clearDeviceData()); ok(await p.evaluate(k => localStorage.getItem(k) === null, COPY), "copie effacée à la déconnexion");
    await p.context().close();

    const exported = async () => {
      const q = await open({ page: "settings.html" }); await q.waitForTimeout(500);
      const [d] = await Promise.all([q.waitForEvent("download", { timeout: 30000 }), q.evaluate(() => exportAllData())]);
      const j = JSON.parse(fs.readFileSync(await d.path(), "utf8")); await q.context().close(); return j;
    };
    let j = await exported(); eq((j.fitness_tests || []).length, 2, "export : résultats inclus");
    missing = true;
    j = await exported(); ok(!(j.export.erreurs || []).some(e => /fitness/.test(e)), "table absente : export sans erreur");
    p = await open(); await p.waitForTimeout(800); eq(await p.locator("#ft-open").count(), 0, "table absente : carte masquée"); ok((await p.locator("#strength-goals-card").innerText()).length > 0, "table absente : reste de la page normal");
    await p.context().close(); missing = false;
  }

  if (PART.includes("affichage")){
    console.log("--- affichage");
    db.pain_reports = [];
    db.fitness_tests = [row("pushups", 18, "2026-02-10"), row("pushups", 22, "2026-04-12"), row("pushups", 21, "2026-06-20"), row("pushups", 27, "2026-10-12"), row("plank", 45, "2026-10-01"), row("plank", 95, "2026-12-01"), row("run12", 2100, "2026-10-01"), row("run12", 2350, "2026-12-02")];
    const fits = p => p.evaluate(() => { const o = document.getElementById("ft-overlay"); return o.scrollWidth <= innerWidth && [...o.querySelectorAll("*")].every(e => { const b = e.getBoundingClientRect(); return !b.width || (b.right <= innerWidth + .5 && b.left >= -.5); }); });
    for (const o of [{ width: 280 }, { width: 390 }, { width: 390, theme: "dark" }, { width: 1280 }, { width: 390, lang: "en", unit: "mi" }]){
      const p = await open(o), name = `${o.lang || "fr"}-${o.theme || "clair"}-${o.width}`;
      let all = await text(p, "#ft-open"), good = true;
      await p.click("#ft-open"); all += await text(p); good = good && await fits(p); await full(p, "liste-" + name);
      for (const id of ["pushups", "plank", "run12"]){
        await p.click(`[data-test="${id}"]`); all += await text(p); good = good && await fits(p); await full(p, id + "-" + name);
        await p.click(id === "pushups" ? "#ft-go" : "#ft-past"); all += await text(p); good = good && await fits(p); await full(p, id + "-form-" + name);
        await p.click("#ft-close"); await p.click("#ft-close");
      }
      ok(good, "rien ne déborde : " + name);
      ok(!/NaN|undefined|null/.test(all), "aucun texte cassé : " + name);
      if (o.lang === "en"){ const fr = all.match(/[^\n]*(\b(le|les|la|une|des|tes|ton|pour|avec|résultat|pompes?)\b|[éèàêç])[^\n]*/gi); ok(!fr, "anglais : aucun texte français" + (fr ? " : " + fr.slice(0, 4).join(" | ") : "")); has(all, "+6 push-ups compared with the time before (20", "comparaison en anglais"); }
      await p.keyboard.press("Escape"); eq(await p.locator("#ft-overlay.open").count(), 0, "Échap ferme la fenêtre : " + name);
      await p.context().close();
    }
  }
  ok(!outside.length, "aucune requête vers un autre site" + (outside.length ? " : " + outside[0] : ""));
  ok(!errs.length, "aucune erreur JavaScript ou CSP" + (errs.length ? " : " + errs.join(" | ") : ""));
  await browser.close();
  console.log(fails ? `\n${fails} échec(s)` : "\nTout est OK");
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log("ÉCHEC " + e.message); process.exit(1); });
