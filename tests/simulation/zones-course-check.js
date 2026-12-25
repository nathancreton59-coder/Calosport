// Test des zones de course (chantier 63) : vrai code de la page Sport, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/zones-course-check.js
// Captures d'écran si SHOTS=<dossier>.
//
// Valeurs attendues calculées à la main (pas avec le code de l'appli), pour 5 km en 25:00 (1 500 s) :
//   10 km    : 1500 × 2^1,06      = 1500 × 2,0849 = 3 127 s  = 52:07
//   semi     : 1500 × 4,2195^1,06 = 1500 × 4,6002 = 6 900 s  = 1:55:00
//   marathon : 1500 × 8,439^1,06  = 1500 × 9,5912 = 14 387 s = 3:59:47
//   VMA      : distance en 6 min = 5 × (360/1500)^(1/1,06) = 5 × 0,26019 = 1,30096 km → 13,01 km/h
//   footing  : 65 % = 8,456 km/h → 3600 / 8,456 = 425,7 s = 7:06 ; 75 % = 9,757 km/h → 369,0 s = 6:09
//   seuil    : 83 % → 333,4 s = 5:33 ; 90 % → 307,5 s = 5:07 ; fractionné : 92 % → 5:01 ; 100 % → 276,7 s = 4:37
//   sprint   : 105 % → 263,5 s = 4:24 ; 120 % → 230,6 s = 3:51
//   en miles : footing 425,7 × 1,609 = 685 s = 11:25 et 369,0 × 1,609 = 594 s = 9:54
//   course notée 5,2 km en 26:00 → 5 km : 1560 × (5/5,2)^1,06 = 1560 × 0,95928 = 1 496 s = 24:56
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api");
const KEY = "sb-chudgiyvesnjftggbpyx-auth-token", RZ = "calosport-run-zones-" + UID;
const SHOTS = process.env.SHOTS;
let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
const eq = (a, b, m) => ok(a === b, m + (a === b ? " : " + b : ` : attendu « ${b} », obtenu « ${a} »`));

// Séances de cardio déjà notées
let n = 0;
function addRun(name, km, sec, daysAgo, extra = {}){
  const id = p => `${p}0000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const w = id("a"), e = id("b"), date = new Date(Date.now() - daysAgo * 86400000).toISOString();
  db.workouts.push({ id: w, user_id: UID, name: "Cardio", scheduled_at: date, created_at: date, completed: true, is_deload: false });
  db.exercises.push({ id: e, workout_id: w, name, sets: 1, reps: null, rest_seconds: 60, position: 0, exercise_library_id: null });
  db.workout_sets.push({ id: id("c"), exercise_id: e, set_number: 1, weight_kg: null, reps: null, completed: true, is_warmup: false, distance_km: km, duration_sec: sec, ...extra });
}
addRun("Course à pied", 5.2, 1560, 20);                       // la bonne
addRun("Course à pied", 5, 1700, 10);                         // moins rapide
addRun("Course à pied", 7, 1900, 9);                          // distance trop éloignée
addRun("Course à pied", 5, 1300, 300);                        // trop ancienne
addRun("Vélo", 10, 1500, 5);                                  // pas de la course
addRun("Course à pied", 5, 600, 4);                           // erreur de saisie (plus rapide que le record)
addRun("Course à pied", 5, 1200, 3, { is_warmup: true });     // échauffement

(async () => {
  const browser = await chromium.launch();
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 150000).unref();
  const errs = [], outside = [], setReads = [];
  const open = async ({ lang = "fr", unit = "km", theme = "light", mode = "both", width = 390, sw = "block" } = {}) => {
    Object.assign(db.profiles[0], { distance_unit: unit, theme_preference: theme, app_mode: mode });
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: sw, locale: "fr-FR", deviceScaleFactor: SHOTS ? 2 : 1 });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => {
      const u = r.request().url();
      if (!u.startsWith(SB)){ outside.push(u); return r.abort(); }
      if (u.includes("/workout_sets") && u.includes("distance_km=gt.0")) setReads.push(u);
      return api(r);
    });
    const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message));
    page.on("console", m => { if (/Content Security Policy/.test(m.text())) errs.push(m.text()); });
    await page.goto(BASE + "calosport-icon.svg");
    await page.evaluate(([k, s, l, t]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", t); localStorage.setItem("calosport-theme-resolved", t); },
      [KEY, JSON.stringify(session(3600)), lang, theme]);
    await page.goto(BASE + "sport.html?tab=resultats");
    await page.waitForSelector("#rz-toggle", { state: "attached" });
    await page.waitForTimeout(700);
    return page;
  };
  const text = (p, s) => p.locator(s).innerText();
  const pace = (p, z) => text(p, `.rz-zone[data-zone="${z}"] .rz-pace`);
  const est = (p, km) => text(p, `.rz-est[data-km="${km}"] b`);
  const fill = async (p, d, h, m, s) => {
    await p.selectOption("#rz-dist", String(d));
    await p.fill("#rz-h", h); await p.fill("#rz-m", m); await p.fill("#rz-s", s);
    await p.click(".rz-form button[type=submit]");
  };
  const shot = async (p, name) => { if (SHOTS) await p.locator("#run-zones-card").screenshot({ path: `${SHOTS}/${name}.png` }); };
  const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth
    && [...document.querySelectorAll("#rz-body *")].every(e => e.getBoundingClientRect().right <= document.getElementById("rz-body").getBoundingClientRect().right + 0.5)
    && [...document.querySelectorAll("#rz-body .rz-btn")].every(b => b.scrollWidth <= b.clientWidth && b.offsetHeight <= 48)); // boutons sur une ligne, non coupés

  // ---------- carte repliée ----------
  let p = await open();
  ok(await p.locator("#rz-body").isHidden(), "carte repliée à l'ouverture de la page");
  eq(setReads.length, 0, "carte repliée : aucune lecture des séances de course");
  await p.click("#rz-toggle");
  ok(await p.locator("#rz-dist").isVisible(), "un appui ouvre la carte");
  eq(await p.locator("#rz-toggle").getAttribute("aria-expanded"), "true", "état ouvert annoncé");

  // ---------- proposition depuis les séances ----------
  await p.waitForSelector(".rz-suggest");
  ok(/5,2 km en 26:00/.test(await text(p, ".rz-suggest")), "proposition : meilleure course proche (5,2 km en 26:00)");
  eq(await text(p, ".rz-suggest .rz-btn"), "Utiliser 24:56 sur 5 km", "temps ramené à 5 km");
  eq(await p.evaluate(k => localStorage.getItem(k), RZ), null, "rien n'est gardé avant l'appui");
  await shot(p, "fr-proposition");
  await p.click(".rz-suggest .rz-btn");
  eq(await p.evaluate(k => localStorage.getItem(k), RZ), '{"d":5,"sec":1496}', "un appui garde le temps proposé");
  eq(await p.locator(".rz-suggest").count(), 0, "proposition retirée une fois utilisée");

  // ---------- valeurs calculées à la main ----------
  await fill(p, 5, "", "25", "00");
  eq(await pace(p, "easy"), "7:06 – 6:09 /km", "footing facile");
  eq(await pace(p, "steady"), "6:09 – 5:33 /km", "endurance soutenue");
  eq(await pace(p, "threshold"), "5:33 – 5:07 /km", "seuil");
  eq(await pace(p, "interval"), "5:01 – 4:37 /km", "fractionné");
  eq(await pace(p, "sprint"), "4:24 – 3:51 /km", "sprint");
  eq(await text(p, '.rz-zone[data-zone="easy"] .rz-speed'), "8,5 – 9,8 km/h", "vitesse du footing (tapis)");
  eq(await est(p, 5), "25:00", "5 km : le temps saisi");
  eq(await est(p, 10), "52:07", "10 km estimé");
  eq(await est(p, 21.0975), "1:55:00", "semi estimé");
  eq(await est(p, 42.195), "3:59:47", "marathon estimé");
  ok(/estimations/.test(await text(p, "#rz-result")), "résultat présenté comme une estimation");
  eq(await text(p, "#rz-sub"), "Tes allures d'après 25:00 sur 5 km", "résumé sur la carte repliée");
  ok(await fits(p), "rien ne déborde à 390 px");
  await shot(p, "fr-clair");
  await fill(p, 10, "", "50", "0");
  eq(await est(p, 5), "23:59", "10 km en 50:00 → 5 km");
  eq(await est(p, 42.195), "3:50:01", "10 km en 50:00 → marathon");
  await fill(p, 21.0975, "1", "45", "");
  eq(await est(p, 10), "47:35", "semi en 1:45:00 → 10 km");
  await fill(p, 21.0975, "", "105", "");
  eq(await est(p, 10), "47:35", "105 min accepté comme 1 h 45");
  await fill(p, 3, "", "18", "0");
  eq(await est(p, 5), "30:56", "3 km en 18:00 → 5 km");

  // ---------- bornes ----------
  const saved = await p.evaluate(k => localStorage.getItem(k), RZ);
  const refused = async (d, h, m, s, re, label) => {
    await fill(p, d, h, m, s);
    ok(re.test(await text(p, "#rz-msg")) && await p.evaluate(k => localStorage.getItem(k), RZ) === saved, "refusé : " + label);
  };
  await refused(5, "", "", "", /Indique ton temps/, "temps vide");
  await refused(5, "", "12", "29", /record du monde/, "5 km en 12:29");
  await refused(5, "", "50", "1", /Au-delà de 50:00/, "5 km en 50:01");
  await refused(5, "", "25", "75", /entre 0 et 59/, "75 secondes");
  await refused(5, "", "2a", "0", /entre 0 et 59/, "lettres");
  await fill(p, 5, "", "50", "0");
  eq(await est(p, 5), "50:00", "5 km en 50:00 accepté (limite)");
  eq(await p.evaluate(() => [rzCheck(5, 750), rzCheck(5, 749) !== ""].join()), ",true", "limite basse 12:30");
  await p.evaluate(k => localStorage.setItem(k, '{"d":5,"sec":"<img src=x>"}'), RZ);
  await p.reload(); await p.waitForSelector("#rz-toggle"); await p.click("#rz-toggle");
  eq(await p.locator(".rz-zone").count(), 0, "copie locale abîmée ignorée");

  // ---------- chrono d'intervalles ----------
  await fill(p, 5, "", "25", "00");
  eq(await p.locator('[data-session]').count(), 4, "4 exemples de séances");
  eq(await p.locator('[data-session="footing"] button').count(), 0, "footing continu : pas de chrono d'intervalles");
  // 3 min à 96 % de 13,01 km/h = 12,49 km/h → 0,624 km ; 8 min à 86,5 % = 11,25 km/h → 1,5 km
  ok(/Environ 620 m /.test(await text(p, '[data-session="fractionne"]')), "distance d'une répétition de 3 min : 620 m");
  ok(/Environ 1,5 km /.test(await text(p, '[data-session="seuil"]')), "distance d'un bloc de 8 min : 1,5 km");
  for (const [id, work, rest, rounds, total, name] of [["seuil", 480, 120, 3, "28:00", "Seuil · 5:33 – 5:07 /km"], ["fractionne", 180, 120, 6, "28:00", "Fractionné · 5:01 – 4:37 /km"], ["sprints", 20, 100, 8, "14:20", "Sprints · 4:24 – 3:51 /km"]]){
    await p.click(`[data-session="${id}"] button`);
    eq([await p.inputValue("#it-work"), await p.inputValue("#it-rest"), await p.inputValue("#it-rounds")].join("/"), [work, rest, rounds].join("/"), "chrono " + id);
    ok((await text(p, ".it-total")).includes(total), "durée totale " + total);
    eq(await text(p, ".it-exo"), name, "allure rappelée");
    if (id === "fractionne"){
      if (SHOTS) await p.screenshot({ path: SHOTS + "/chrono.png" });
      await p.click(".it-start"); await p.waitForTimeout(400);
      ok(await p.locator("#it-time").isVisible(), "le chrono démarre");
      await p.evaluate(() => closeIntervalTimer());
    } else await p.click(".it-close");
  }
  await p.evaluate(() => loadSport()); await p.waitForTimeout(800);
  ok(await p.locator(".rz-zone").count() === 5, "carte gardée ouverte quand la page se recharge");

  // ---------- déconnexion ----------
  await p.evaluate(() => clearDeviceData());
  eq(await p.evaluate(k => localStorage.getItem(k), RZ), null, "temps effacé par clearDeviceData (déconnexion)");
  await fill(p, 5, "", "25", "00");
  await p.click("text=Effacer mon temps");
  eq(await p.evaluate(k => localStorage.getItem(k), RZ), null, "« Effacer mon temps »");
  await p.context().close();

  // ---------- anglais, miles, sombre ----------
  p = await open({ lang: "en", unit: "mi", theme: "dark" });
  await p.click("#rz-toggle"); await p.waitForSelector(".rz-suggest");
  ok(/3\.23 mi in 26:00/.test(await text(p, ".rz-suggest")), "anglais : proposition en miles");
  await fill(p, 5, "", "25", "00");
  eq(await pace(p, "easy"), "11:25 – 9:54 /mi", "allure par mile");
  eq(await text(p, '.rz-zone[data-zone="easy"] .rz-speed'), "5.3 – 6.1 mph", "vitesse en mph");
  eq(await est(p, 10), "52:07", "temps estimé inchangé en miles");
  ok(/About 0\.39 mi each/.test(await text(p, '[data-session="fractionne"]')), "répétition en miles");
  const en = await text(p, "#run-zones-card");
  const left = en.match(/[^\n]*(\b(allure|temps|séance|footing|seuil|chaque|avant|entre|ouvrir|tu|tes)\b|[éèêàç])[^\n]*/i);
  ok(!left, "aucun texte français restant" + (left ? " : " + left[0] : ""));
  ok(await fits(p), "rien ne déborde (anglais)");
  await shot(p, "en-sombre-miles");
  await p.context().close();

  // ---------- mode d'usage, petit et grand écran ----------
  p = await open({ mode: "nutrition" });
  ok(await p.locator("#run-zones-card").isHidden(), "carte masquée en mode calories seul");
  await p.context().close();
  for (const width of [280, 1280]){
    p = await open({ width, theme: width === 1280 ? "dark" : "light" });
    await p.click("#rz-toggle"); await fill(p, 5, "", "25", "00");
    ok(await fits(p), "rien ne déborde à " + width + " px");
    await shot(p, "largeur-" + width);
    await p.context().close();
  }

  // ---------- hors ligne ----------
  p = await open({ sw: "allow" });
  await p.click("#rz-toggle"); await p.waitForSelector(".rz-suggest");
  await p.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(r => !!r.active));
  await p.reload(); await p.waitForSelector("#rz-toggle"); await p.waitForTimeout(1500);
  await p.context().setOffline(true);
  await p.reload(); await p.waitForSelector("#rz-toggle", { timeout: 20000 });
  await p.click("#rz-toggle");
  await fill(p, 5, "", "25", "00");
  eq(await pace(p, "easy"), "7:06 – 6:09 /km", "hors ligne : calcul disponible");
  await p.waitForSelector(".rz-suggest", { timeout: 10000 }).then(() => ok(true, "hors ligne : proposition gardée en copie"), () => ok(false, "hors ligne : proposition gardée en copie"));
  await p.context().close();

  eq(writes.filter(w => w.method !== "RPC" && w.table !== "profiles").length, 0, "rien d'écrit en base");
  ok(!outside.length, "aucune requête vers un autre site" + (outside.length ? " : " + outside[0] : ""));
  ok(!errs.length, "aucune erreur JavaScript ou CSP" + (errs.length ? " : " + errs.join(" | ") : ""));
  await browser.close();
  console.log(fails ? `\n${fails} échec(s)` : "\nTout est OK");
  process.exit(fails ? 1 : 0);
})();
