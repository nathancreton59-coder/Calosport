// Suivi du cycle (chantier 73) : vrai code de Réglages, Progression et connexion, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/cycle-check.js
// SHOTS=<dossier> pour des captures, PART=calcul | usage | effacement pour une seule partie (à lancer en parallèle pour aller plus vite).
// Vérifie surtout que RIEN de ce suivi ne part sur le réseau ni dans la file hors ligne.
const { chromium } = require("playwright");
const fs = require("fs"), os = require("os"), path = require("path");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api");
const KEY = "sb-chudgiyvesnjftggbpyx-auth-token", CY = "calosport-cycle-" + UID, OTHER = "calosport-cycle-99999999-9999-4999-8999-999999999999";
const SHOTS = process.env.SHOTS, PART = process.env.PART;
let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? "" : ` : attendu ${JSON.stringify(b)}, obtenu ${JSON.stringify(a)}`));
const day = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const k = n => { const d = day(n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
// Pesées : 60 kg, puis 61 kg autour d'il y a 9 jours (le dernier début), puis 60 kg
db.weight_logs = [-40, -30, -23, -21, -19, -17, -11, -9, -8, -3, -1].map((n, i) => ({ id: `d0000000-0000-4000-8000-${String(i).padStart(12, "0")}`, user_id: UID,
  weight_kg: [-11, -9, -8].includes(n) ? 61 : 60, logged_at: day(n).toISOString() })).reverse();   // la fausse API ne trie pas : de la plus récente à la plus ancienne

(async () => {
  const browser = await chromium.launch();
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 200000).unref();
  const errs = [], sent = [];
  const device = async ({ lang = "fr", theme = "light", width = 390, store = null, tz = "Europe/Paris", profile = {} } = {}) => {
    Object.assign(db.profiles[0], { theme_preference: theme, app_mode: "both", weight_unit: "kg", sex: "male" }, profile);
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block", locale: "fr-FR", timezoneId: tz, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const q = r.request(); sent.push(q.url() + " " + (q.postData() || "")); return q.url().startsWith(SB) ? api(r) : r.abort(); });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message));
    p.on("console", m => { if (/Content Security Policy/.test(m.text())) errs.push(m.text()); });
    await p.goto(BASE + "calosport-icon.svg");
    await p.evaluate(([key, s, l, t, c, v]) => { localStorage.setItem(key, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", t);
      localStorage.setItem("calosport-theme-resolved", t); if (v) localStorage.setItem(c, v); }, [KEY, JSON.stringify(session(3600)), lang, theme, CY, store && JSON.stringify(store)]);
    return p;
  };
  const settings = async p => { await p.goto(BASE + "settings.html"); await p.waitForSelector("#cycle-on", { state: "attached" }); };
  const progress = async (p, hash = "") => { await p.goto(BASE + "progress.html" + hash); await p.waitForSelector("#weight-chart svg"); };
  const get = (p, key = CY) => p.evaluate(x => JSON.parse(localStorage.getItem(x)), key);
  const dialog = async (p, yes = true) => { await p.waitForSelector(".app-dialog"); const x = await p.locator(".app-dialog p").innerText();
    await p.click(yes ? ".app-dialog button.ok" : ".app-dialog button:not(.ok)"); await p.waitForSelector(".app-dialog", { state: "detached" }); return x; };
  const shot = async (p, sel, name) => { if (SHOTS) await p.locator(sel).screenshot({ path: `${SHOTS}/${name}.png` }); };
  const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const want = x => !PART || PART === x;

  if (want("calcul")){
    console.log("--- calculs");
    for (const tz of ["Europe/Paris", "America/Los_Angeles", "Pacific/Auckland"]){
      const p = await device({ tz }); await progress(p);
      const r = await p.evaluate(() => {
        const P = (...a) => a.map(s => ({ s, e: cyAdd(s, 4) })), at = (key, kg, h = 8) => ({ logged_at: new Date(key + "T" + String(h).padStart(2, "0") + ":00:00").toISOString(), weight_kg: kg });
        const est = (p, d) => cyEstimate(p, d);
        const logs = [at("2026-03-01", 60), at("2026-03-05", 60), at("2026-03-15", 60.7), at("2026-03-16", 60.9), at("2026-03-22", 60)];
        const one = [{ s: "2026-03-15", e: "2026-03-19" }];
        return {
          few: est(P("2026-01-01", "2026-01-29", "2026-02-26"), "2026-03-01"),
          // écarts 28, 28, 31 ; dernier début 29 mars : 29 mars + 25 = 23 avril, + 34 = 2 mai (passage à l'heure d'été compris)
          range: est(P("2026-01-01", "2026-01-29", "2026-02-26", "2026-03-29"), "2026-04-05"),
          past: est(P("2026-01-01", "2026-01-29", "2026-02-26", "2026-03-29"), "2026-05-03"),
          varies: est(P("2026-01-01", "2026-01-25", "2026-03-06", "2026-04-05"), "2026-04-08"),
          gap: est(P("2026-01-01", "2026-01-29", "2026-02-26", "2026-08-01"), "2026-08-08"),
          bands: cyBands(one, logs, "2026-03-22").map(b => b.map(x => Math.round(x * 100) / 100)),
          outside: cyBands([{ s: "2025-12-01", e: "2025-12-05" }, { s: "2026-04-01", e: "2026-04-04" }], logs, "2026-04-10"),
          single: cyBands(one, logs.slice(0, 1), "2026-03-22"),
          w: (x => x && [Math.round(x.up * 10) / 10, x.down])(cyWeight(one, logs, "2026-03-22")),
          wLate: cyWeight(one, logs, "2026-03-30"),
          wFlat: cyWeight(one, logs.map(l => ({ ...l, weight_kg: 60 })), "2026-03-22"),
          wFew: cyWeight(one, [at("2026-03-05", 60), at("2026-03-15", 60.5)], "2026-03-16"),
          wNone: cyWeight([], logs, "2026-03-22"),
          clean: cyClean([{ s: "2026-02-30" }, { s: "x\"><img>" }, null, 4, { s: "2026-03-05", e: "2026-03-01" }, { s: "2026-03-08", e: "2026-03-10" }, { s: "2026-03-09", e: "2026-03-12" }, { s: "2026-03-01", e: "2026-03-02" }]),
        };
      });
      eq(r.few, { kind: "few" }, `${tz} : 3 débuts = pas d'estimation`);
      eq(r.range, { kind: "range", from: "2026-04-23", to: "2026-05-02", n: 3 }, `${tz} : fourchette large attendue`);
      eq([r.past.kind, r.varies.kind, r.gap.kind], ["past", "varies", "varies"], `${tz} : date dépassée, cycles irréguliers, longue interruption = pas d'estimation`);
      // 15 mars 0 h : entre le 5 mars 8 h (n° 1) et le 15 mars 8 h (n° 2) = 1 + 232/240 = 1,97 ; 20 mars 0 h : 3 + 88/144 = 3,61
      const b = r.bands[0] || [];
      ok(r.bands.length === 1 && Math.abs(b[0] - 1.97) < 0.02 && Math.abs(b[1] - 3.61) < 0.02, `${tz} : bande à la bonne place (${b})`);
      eq([r.outside, r.single], [[], []], `${tz} : pas de bande hors de la courbe ni avec une seule pesée`);
      eq([r.w, r.wLate, r.wFlat, r.wFew, r.wNone], [[0.8, true], null, null, null, null], `${tz} : hausse puis retour, et rien si trop vieux, stable ou trop peu de pesées`);
      eq(r.clean, [{ s: "2026-03-01", e: "2026-03-02" }, { s: "2026-03-08", e: "2026-03-10" }], `${tz} : dates abîmées écartées`);
      await p.context().close();
    }
  }

  if (want("usage")){
    console.log("--- utilisation");
    let p = await device();
    await progress(p);
    ok(await p.locator("#cycle-card").isHidden() && await p.locator(".cy-band").count() === 0 && await p.locator("#cycle-weight").innerText() === "", "coupé au départ : rien dans Progression");
    await settings(p);
    ok(!await p.isChecked("#cycle-on") && await p.locator("#cycle-erase").count() === 0 && await get(p) === null, "Réglages : coupé au départ, rien d'enregistré");
    const off = await p.locator("#cycle").innerText();
    ok(!/règles|menstru/i.test(off), "libellé neutre tant que c'est coupé");
    await shot(p, "#cycle", "reglages-coupe");
    await p.click("#cycle .switch");
    ok((await get(p)).on === true && await p.locator("#cycle-go").isVisible(), "activé d'un appui");
    ok(/changes de téléphone/.test(await p.locator("#cycle").innerText()), "avertissement sur la perte des dates");
    ok(await fits(p), "Réglages : rien ne dépasse à 390 px");
    await p.click("#cycle-go");
    await p.waitForSelector("#cycle-body .cy-btn");
    await p.waitForSelector("#weight-chart svg");
    ok(/progress\.html#cycle-card/.test(p.url()) && await p.locator("#cycle-body").isVisible(), "« Noter mes dates » ouvre la carte dans Progression");
    ok(/n'est pas un moyen de contraception/.test(await p.locator("#cycle-body").innerText()), "« pas un moyen de contraception » affiché");
    await p.click("text=Début aujourd'hui");
    eq((await get(p)).p, [{ s: k(0), e: null }], "début aujourd'hui");
    await p.click("text=Fin aujourd'hui");
    eq((await get(p)).p, [{ s: k(0), e: k(0) }], "fin aujourd'hui");
    ok(await p.locator("text=Début aujourd'hui").count() === 0, "pas de second début le même jour");
    await p.click('#cycle-body [aria-label^="Supprimer"]'); await dialog(p, false);
    eq((await get(p)).p.length, 1, "Annuler garde les dates");
    await p.click('#cycle-body [aria-label^="Supprimer"]'); await dialog(p);
    eq((await get(p)).p, [], "supprimé");
    const add = async (s, e, btn = "Autres dates") => { if (!await p.locator(".cy-form").count()) await p.click("text=" + btn); await p.fill("#cy-s", s); await p.fill("#cy-e", e); await p.click(".cy-form button[type=submit]"); return p.locator("#cy-msg").count().then(n => n ? p.locator("#cy-msg").innerText() : ""); };
    eq(await add("", ""), "Indique la date de début.", "début vide refusé");
    eq(await add(k(1), ""), "Ces dates ne peuvent pas être dans le futur.", "futur refusé");
    eq(await add(k(-9), k(-10)), "La fin doit être après le début.", "fin avant le début refusée");
    eq(await add(k(-50), k(-5)), "Vérifie les dates : elles couvrent plus d'un mois.", "plus d'un mois refusé");
    eq(await add(k(-50), ""), "Indique aussi la date de fin.", "vieux début sans fin refusé");
    await shot(p, "#cycle-card", "formulaire");
    eq(await add(k(-9), k(-5)), "", "dates passées ajoutées");
    eq(await add(k(-7), k(-3)), "Ces dates en recouvrent d'autres déjà notées.", "dates qui se recouvrent refusées");
    eq(await p.locator(".cy-band").count(), 1, "bande sur la courbe tout de suite");
    const note = await p.locator("#cycle-weight-note").innerText();
    ok(/environ 1 kg/.test(note) && /hausse temporaire est fréquente/.test(note) && /redescendu/.test(note), "phrase prudente quand le poids monte : " + note.split("\n")[0]);
    eq(await p.evaluate(() => { const b = document.querySelector(".cy-band").getBBox(), s = document.querySelector("#weight-chart svg").viewBox.baseVal; return b.x >= 0 && b.x + b.width <= s.width; }), true, "bande dans le cadre");
    ok(await p.locator("#measure-chart .cy-band, #cal-chart .cy-band").count() === 0, "bande seulement sur le poids");
    await shot(p, ".card:has(> #weight-chart)", "poids-clair"); await shot(p, "#cycle-card", "carte-clair");
    ok(await fits(p), "Progression : rien ne dépasse à 390 px");
    await p.click('#cycle-body [aria-label^="Modifier"]');
    eq(await p.inputValue("#cy-s"), k(-9), "modifier : dates reprises");
    await p.fill("#cy-e", k(-6)); await p.click(".cy-form button[type=submit]");
    eq((await get(p)).p, [{ s: k(-9), e: k(-6) }], "modifié sans doublon");
    // Mémoire bloquée : rien n'est annoncé comme enregistré
    await p.evaluate(() => { window._set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error("quota"); }; });
    await p.click("text=Début aujourd'hui");
    ok(/Impossible d'enregistrer/.test(await dialog(p)), "mémoire pleine : message clair");
    await p.evaluate(() => { Storage.prototype.setItem = window._set; });
    // Fichier
    await settings(p);
    await p.click("#cycle-export");
    const dl = p.waitForEvent("download"); const warn = await dialog(p); const d = await dl;
    ok(/n'est pas protégé/.test(warn) && !/cycle|regle/.test(d.suggestedFilename()), "fichier : avertissement et nom discret (" + d.suggestedFilename() + ")");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cy-")), file = path.join(dir, "a.json"); await d.saveAs(file);
    eq(JSON.parse(fs.readFileSync(file, "utf8")), { type: "calosport-suivi-cycle", version: 1, periodes: [{ debut: k(-9), fin: k(-6) }] }, "contenu du fichier : les dates seulement");
    await p.click("#cycle-erase"); await dialog(p);
    eq((await get(p)).p, [], "« Tout effacer » vide l'appareil");
    await p.setInputFiles("#cycle-file", file); await dialog(p);
    await p.waitForSelector("text=Dates ajoutées ✓");
    eq((await get(p)).p, [{ s: k(-9), e: k(-6) }], "dates reprises depuis le fichier");
    await p.setInputFiles("#cycle-file", file);
    ok(/Rien à ajouter/.test(await dialog(p)), "même fichier deux fois : pas de doublon");
    const bad = path.join(dir, "b.json");
    fs.writeFileSync(bad, JSON.stringify({ type: "calosport-suivi-cycle", periodes: [{ debut: "<img src=x onerror=alert(1)>", fin: null }, null, { debut: k(-7), fin: k(-4) }, { debut: k(5), fin: k(6) }, { debut: k(-60), fin: k(-56) }] }));
    await p.setInputFiles("#cycle-file", bad);
    ok(/Ajouter 1 période[\s\S]*4 ligne/.test(await dialog(p)), "fichier abîmé : seules les bonnes lignes, les autres comptées");
    fs.writeFileSync(bad, "{oups"); await p.setInputFiles("#cycle-file", bad);
    ok(/n'est pas une sauvegarde/.test(await dialog(p)), "autre fichier refusé");
    eq((await get(p)).p.length, 2, "rien changé par un mauvais fichier");
    // Coupé avec des dates
    await p.click("#cycle .switch");
    ok(await p.locator("#cycle-erase").isVisible() && (await get(p)).p.length === 2, "coupé : dates gardées, effacement toujours proposé");
    await progress(p);
    ok(await p.locator("#cycle-card").isHidden() && await p.locator(".cy-band").count() === 0 && await p.locator("#cycle-weight").innerText() === "", "coupé : plus rien dans Progression");
    await settings(p); await p.click("#cycle-erase"); await dialog(p);
    eq(await get(p), null, "coupé et effacé : plus aucune trace");
    await p.goto(BASE + "index.html"); await p.waitForTimeout(800);
    ok(!/suivi du cycle/i.test(await p.locator("body").innerText()), "rien sur l'accueil");
    await p.context().close();

    // Estimation + anglais + sombre
    const many = { on: true, est: false, p: [-122, -93, -65, -36, -9].map(n => ({ s: k(n), e: k(n + 4) })) };
    p = await device({ lang: "en", theme: "dark", store: many, profile: { weight_unit: "lb" } });
    await progress(p, "#cycle-card");
    ok(!/Next period/.test(await p.locator("#cycle-body").innerText()), "estimation coupée au départ");
    await settings(p); await p.click(".switch:has(#cycle-est)");
    await shot(p, "#cycle", "reglages-sombre-en");
    const S = await p.locator("#cycle").innerText();
    await progress(p, "#cycle-card");
    const T = await p.locator("#cycle-card").innerText() + await p.locator("#cycle-weight").innerText();
    ok(/Next period: maybe between .+ and .+\. This is very approximate, based on your last 4/.test(T), "estimation présentée comme très approximative");
    ok(/2\.2 lb/.test(T), "hausse en livres");
    ok(!/[éèàù]|\b(le|les|des|tes|dates notées|jours|appareil)\b/i.test(S + T), "anglais : aucun texte français (" + ((S + T).match(/.{0,20}([éèàù]|\b(le|les|des|tes|jours|appareil)\b).{0,20}/i) || [""])[0] + ")");
    await shot(p, "#cycle-card", "carte-sombre-en"); await shot(p, ".card:has(> #weight-chart)", "poids-sombre-en");
    await p.context().close();
    p = await device({ width: 320, store: { on: true, est: true, p: [{ s: k(-9), e: k(-5) }] } });
    await progress(p, "#cycle-card"); await p.click("text=Autres dates");
    const over = await p.evaluate(() => { const c = document.getElementById("cycle-card").getBoundingClientRect(); return [...document.querySelectorAll("#cycle-card *")].filter(e => e.getBoundingClientRect().right > c.right).length; });
    eq(over, 0, "320 px : rien ne dépasse de la carte"); await shot(p, "#cycle-card", "carte-320");
    await p.context().close();
  }

  if (want("effacement")){
    console.log("--- effacement");
    const store = { on: true, est: false, p: [{ s: k(-9), e: k(-5) }] };
    let p = await device({ store });
    await settings(p);
    await p.click('.settings-row[onclick="logout()"]');
    ok(/suivi du cycle[\s\S]*efface/.test(await dialog(p, false)) && (await get(p)).p.length === 1 && /settings/.test(p.url()), "déconnexion : prévient, Annuler garde tout");
    await p.click('.settings-row[onclick="logout()"]');
    await Promise.all([p.waitForURL(/login/), dialog(p)]);
    eq(await get(p), null, "déconnexion confirmée : dates effacées");
    await p.context().close();

    p = await device({ store: { on: true, est: false, p: [] } });
    await settings(p);
    await Promise.all([p.waitForURL(/login/), p.click('.settings-row[onclick="logout()"]')]);
    eq(await get(p), null, "sans date : pas de question");
    await p.context().close();

    p = await device();
    await p.evaluate(([o, v]) => localStorage.setItem(o, v), [OTHER, JSON.stringify(store)]);
    await settings(p); await p.waitForTimeout(500);
    ok(await get(p, OTHER) === null && !await p.isChecked("#cycle-on"), "autre compte sur l'appareil : dates du premier effacées, jamais montrées");
    await p.context().close();

    p = await device({ store, profile: { health_consent_at: null } });
    await p.goto(BASE + "consent.html"); await p.waitForFunction(() => typeof refuseConsent === "function");
    p.evaluate(() => refuseConsent()).catch(() => {});
    const msg = await dialog(p, false).catch(() => "");
    ok(/suivi du cycle/.test(msg) && (await get(p)).p.length === 1, "refus de l'accord santé : prévient aussi");
    db.profiles[0].health_consent_at = "2026-12-01T00:00:00Z";
    await p.context().close();

    p = await device({ store });
    await settings(p);
    await p.evaluate(() => { openDeleteAccountModal(); document.getElementById("delete-confirm-input").value = "SUPPRIMER"; window.checkAccountPassword = async () => {}; });
    await Promise.all([p.waitForURL(/login/), p.evaluate(() => confirmDeleteAccount()).catch(() => {})]);
    eq(await get(p), null, "suppression du compte : dates effacées");
    await p.context().close();

    p = await device({ store });
    await p.evaluate(key => { localStorage.setItem("calosport-session-closed", "1"); localStorage.removeItem(key); }, KEY);
    await p.goto(BASE + "login.html"); await p.waitForTimeout(800);
    eq(await get(p), null, "session fermée à distance : dates effacées");
    await p.context().close();
  }

  const leak = sent.filter(x => /cycle|periodes|regles|"s":"|menstru/i.test(x.replace(/calorie_cycling/g, "")) || x.includes(k(-9) + '"'));
  ok(sent.length > 0 && leak.length === 0, `rien envoyé au serveur (${sent.length} requêtes regardées)` + (leak[0] ? " : " + leak[0].slice(0, 200) : ""));
  ok(!writes.some(w => w.method === "POST"), "aucune ligne créée en base");
  ok(errs.length === 0, "aucune erreur dans les pages" + (errs[0] ? " : " + errs[0] : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
