// Test du lien poids / habitudes (chantier 74) : calcul de habit-link.js, puis vraie page Progression avec une fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/poids-habitudes-check.js
// Parties en parallèle : calcul, affichage, reseau (PART=calcul pour une seule). Captures d'écran si SHOTS=<dossier>.
const PART = process.env.PART;
if (!PART){
  const { spawn } = require("child_process");
  Promise.all(["calcul", "affichage", "reseau"].map(p => new Promise(r => { let out = ""; const c = spawn(process.execPath, [__filename], { env: { ...process.env, PART: p } });
    c.stdout.on("data", d => out += d); c.stderr.on("data", d => out += d); c.on("close", code => { console.log(`--- ${p}\n${out}`); r(code); }); })))
    .then(codes => { console.log(codes.some(Boolean) ? "ÉCHEC" : "Tout est bon."); process.exit(codes.some(Boolean) ? 1 : 0); });
  return;
}
const fs = require("fs"), path = require("path"), vm = require("vm");
let fails = 0;
const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const eq = (a, b, m) => ok(a === b, m + (a === b ? " : " + b : ` : attendu « ${b} », obtenu « ${a} »`));
const near = (a, b, m) => ok(Math.abs(a - b) < 0.02, `${m} : ${b} (obtenu ${a && a.toFixed(3)})`);

const box = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(__dirname, "../../habit-link.js"), "utf8"), box);
const { computeHabitLink: compute, hlMonday, hlIdx, hlKey, hlWeekChange, hlCompare } = vm.runInContext("({ computeHabitLink, hlMonday, hlIdx, hlKey, hlWeekChange, hlCompare })", box);
const two = n => String(n).padStart(2, "0"), dayOf = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const TODAY = dayOf(new Date()), MON = hlMonday(hlIdx(TODAY));

// Données : semaines de la plus ancienne à la plus récente. good(k) = habitude tenue ; change(k) = kg pris dans la semaine k.
// Les semaines vont par blocs de 4 pour que la droite lissée (3 jours de marge) reste proche de la vraie valeur.
const block = k => Math.floor(k / 4) % 2 === 0;
function make({ weeks = 24, change, days = k => block(k) ? 7 : 3, weigh = [0, 2, 4, 6], start = 80 }){
  const d = { weights: [], meals: [], workouts: [], sleep: [], water: [] };
  let w = start;
  for (let k = 0; k < weeks; k++){
    const m = MON - 7 * (weeks - k), c = change(k);
    for (let i = 0; i < 7; i++){
      if (weigh.includes(i)) d.weights.push({ day: hlKey(m + i), kg: w });
      if (i < days(k)) d.meals.push({ day: hlKey(m + i), protein: 60 });
      w += c / 7;
    }
  }
  return d;
}
const PROFILE = { goal: "seche", age: 30, height_cm: 178, weight_kg: 78, target_weight_kg: 72, protein_goal_g: 140, weekly_workout_goal: 3, sleep_goal_hours: 7.5, water_goal_ml: 2000 };
const jitter = k => [0.04, -0.05, 0.02, -0.01, 0.05, -0.03][k % 6];
const loss = k => (block(k) ? -0.4 : -0.1) + jitter(k);
const run = (p, d, o = {}) => compute({ ...PROFILE, ...p }, d, { today: TODAY, ...o });

if (PART === "calcul"){
  eq(new Date(MON * 864e5).getUTCDay(), 1, "les semaines commencent un lundi");
  // Pente connue : −0,7 kg par semaine exactement
  const line = Array.from({ length: 13 }, (_, i) => ({ i: MON - 7 - 3 + i, w: 80 - 0.1 * i }));
  near(hlWeekChange(line, MON - 7).change, -0.7, "droite de −0,1 kg par jour");
  eq(hlWeekChange(line.slice(4, 6), MON - 7), null, "2 pesées : semaine non utilisée");
  eq(hlWeekChange(line.slice(0, 5), MON - 7), null, "5 pesées sur 4 jours : semaine non utilisée");
  // Test de Welch calculé à la main : moyennes 0,4 et 0,1, variances 0,0066667, erreur 0,057735, t = 5,196, 6 degrés de liberté
  const cmp = hlCompare([0.3, 0.4, 0.4, 0.5], [0, 0.1, 0.1, 0.2]);
  near(cmp.t, 5.196, "comparaison 4 contre 4"); ok(cmp.sure, "écart net");
  ok(!hlCompare([0.3, 0.9, -0.2, 0.6], [0, 0.4, -0.3, 0.3]).sure, "semaines très irrégulières : pas net");

  let r = run({}, make({ change: loss }));
  eq(r.status, "found", "perte, 7 jours notés contre 3"); eq(r.found.length, 1, "un seul constat");
  eq(r.found[0].id + r.found[0].step, "log6", "palier 6 jours");
  ok(r.found[0].avgYes < -0.3 && r.found[0].avgNo > -0.2, `moyennes proches de −0,4 et −0,1 (${r.found[0].avgYes.toFixed(2)} / ${r.found[0].avgNo.toFixed(2)})`);
  eq(run({}, make({ change: k => -loss(k) - 0.5 })).status, "nothing", "écart dans le mauvais sens : jamais présenté");
  eq(run({}, make({ change: k => -0.3 + (block(k) ? -0.05 : 0.05) + jitter(k) })).status, "nothing", "écart de 0,1 kg : trop petit");
  eq(run({ goal: "prise_masse", target_weight_kg: 95 }, make({ change: k => (block(k) ? 0.4 : 0.05) + jitter(k) })).status, "found", "prise de poids : constat dans le sens de la prise");
  r = run({ goal: "maintien", target_weight_kg: null }, make({ change: k => (block(k) ? 0.02 : (Math.floor(k / 4) % 4 === 1 ? 0.45 : -0.45)) + jitter(k) }));
  eq(r.status, "found", "maintien : semaines plus stables"); ok(r.found[0].avgYes < r.found[0].avgNo && r.found[0].avgYes >= 0, "maintien : écarts sans signe");
  eq(run({ target_weight_kg: 90 }, make({ change: loss })).dir, 0, "poids visé déjà atteint : traité comme un maintien");
  eq(run({ goal: null, target_weight_kg: null }, make({ change: loss })).status, "no-goal", "aucun objectif connu");

  // Nombre de semaines
  r = run({}, make({ weeks: 5, change: loss })); eq(r.status, "few-weights", "5 semaines"); eq(r.missing, 8 - r.weeks, "semaines manquantes annoncées");
  eq(run({}, make({ change: loss, weigh: [0] })).status, "few-weights", "une pesée par semaine : pas assez");
  eq(run({}, make({ change: loss, weigh: [0, 3] })).status, "found", "deux pesées par semaine : suffisant");
  r = run({}, make({ change: loss, days: k => k < 21 ? 7 : 2 })); eq(r.status, "not-enough", "3 semaines d'un côté : pas de constat");
  ok(r.habits.find(h => h.id === "log").held, "habitude tenue presque toujours : signalée comme telle");
  r = run({}, make({ change: loss, days: k => block(k) ? 5 : 2 })); eq(r.found[0].step, 5, "jamais 6 jours : palier 5");
  eq(run({}, { ...make({ change: loss }), meals: [] }).status, "no-habit", "rien de noté");

  // Santé
  eq(run({ age: 16 }, make({ change: loss })).status, "minor", "moins de 18 ans");
  eq(run({ target_weight_kg: 50, height_cm: 178 }, make({ change: loss })).status, "target-too-low", "poids visé trop bas");
  eq(run({ height_cm: 210 }, make({ change: loss })).status, "underweight", "IMC sous 18,5 : pas de comparaison pour une perte");
  eq(run({}, make({ change: k => (block(k) ? -1.3 : -0.9) + jitter(k), start: 100 })).status, "fast", "perte rapide : prudence, aucun constat");
  const fastThenSlow = k => k >= 20 ? -0.1 : (block(k) ? -1.6 : -0.3) + jitter(k);
  ok(!run({}, make({ change: fastThenSlow, start: 90 })).found.length, "semaines de perte trop rapide : jamais félicitées");
  eq(run({ goal: "maintien", target_weight_kg: null }, make({ change: () => -1.2, start: 100 })).status, "fast", "maintien mais perte rapide : prudence");

  // Données absentes, pauses, erreurs de saisie
  const imported = { ...make({ change: loss, days: () => 0 }), workouts: [] };
  for (let k = 0; k < 10; k++) [0, 2, 4].slice(0, block(k) ? 3 : 1).forEach(i => imported.workouts.push({ day: hlKey(MON - 7 * (24 - k) + i) }));
  r = run({}, imported); const wk = r.habits.find(h => h.id === "workout");
  eq(wk.yes + wk.no, 10, "séances importées : les semaines d'après l'import ne comptent pas comme ratées");
  const late = make({ change: loss }); late.meals = late.meals.filter(m => hlIdx(m.day) >= MON - 70);
  r = run({}, late).habits.find(h => h.id === "log"); eq(r.yes + r.no, 10, "semaines d'avant le premier repas noté : ignorées");
  const sl = make({ change: loss, days: () => 0 }); sl.sleep = [0, 1].map(i => ({ day: hlKey(MON - 14 + i), min: 480 }));
  r = run({}, sl).habits[0]; eq(r.yes + r.no, 0, "2 nuits notées : sommeil de la semaine inconnu, pas raté");
  const pause = i => i >= hlKey(MON - 28) && i <= hlKey(MON - 20);
  eq(run({}, make({ change: loss })).weeks - run({}, make({ change: loss }), { isPause: pause }).weeks, 2, "les 2 semaines touchées par une pause sont écartées");
  const typo = make({ change: loss }); typo.weights[40].kg = 8; typo.weights[41].kg = 178;
  const clean = run({}, make({ change: loss })).found[0], dirty = run({}, typo).found[0];
  ok(dirty && Math.abs(dirty.avgYes - clean.avgYes) < 0.1, "pesées à 8 et 178 kg : ignorées");
  // Deux habitudes faites des mêmes semaines : un seul constat ; mode d'usage
  const both = make({ change: loss }); both.meals.forEach(m => { m.protein = 150; });
  for (let k = 0; k < 24; k++) for (let i = 0; i < 7; i++) both.water.push({ day: hlKey(MON - 7 * (24 - k) + i), ml: (block(k) ? i < 6 : i < 1) ? 2200 : 900 });
  r = run({}, both); eq(r.found.length, 1, "repas et eau tenus les mêmes semaines : un seul constat"); eq(r.habits.filter(h => h.net).length, 2, "les deux écarts sont pourtant nets");
  eq(run({}, both, { has: p => p !== "nutrition" }).status, "no-habit", "carnet de sport : ni repas, ni protéines, ni eau");

  // Au hasard, aucun lien : le nombre de constats doit rester rare (seuil visé : environ 5 %). Tirage fixe.
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.28318 * rnd());
  for (const goal of ["seche", "maintien", "prise_masse"]){
    let found = 0; const N = 300;
    for (let n = 0; n < N; n++){
      const d = { weights: [], meals: [], workouts: [], sleep: [], water: [] }; let w = 80;
      const base = { seche: -0.3, maintien: 0, prise_masse: 0.2 }[goal];
      for (let k = 26; k >= 1; k--){ const c = base + 0.15 * g(), good = rnd() < 0.5;   // on se pèse plus les semaines bien notées
        for (let i = MON - 7 * k; i < MON - 7 * k + 7; i++){ w += c / 7;
          if (rnd() < (good ? 0.9 : 0.5)) d.weights.push({ day: hlKey(i), kg: w + 0.5 * g() });
          if (rnd() < (good ? 0.95 : 0.6)) d.meals.push({ day: hlKey(i), protein: rnd() < 0.7 ? 150 : 80 });
          if (rnd() < 0.45) d.workouts.push({ day: hlKey(i) });
          d.sleep.push({ day: hlKey(i), min: 450 + 50 * g() }); d.water.push({ day: hlKey(i), ml: 2000 + 400 * g() }); } }
      if (run({ goal, target_weight_kg: null }, d).found?.length) found++;
    }
    ok(found / N < 0.09, `${goal}, données au hasard : ${(found / N * 100).toFixed(1)} % de constats à tort (moins de 9 % attendu)`);
  }
  console.log(fails ? `${fails} échec(s)` : "Calcul : tout est bon"); process.exit(fails ? 1 : 0);
}

// ---------- vraie page ----------
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api");
const KEY = "sb-chudgiyvesnjftggbpyx-auth-token", SHOTS = process.env.SHOTS;
let n = 0; const id = () => `a0000000-0000-4000-8000-${two(0)}${String(++n).padStart(10, "0")}`;
const at = (day, h = 8) => new Date(`${day}T${two(h)}:00:00`).toISOString();
// Écrit les données d'un scénario dans la fausse base (mealsPerDay pour dépasser 1 000 lignes)
function fill(d, mealsPerDay = 1){
  db.weight_logs = d.weights.map(r => ({ id: id(), user_id: UID, weight_kg: r.kg, logged_at: at(r.day) }));
  db.meals = d.meals.flatMap(r => Array.from({ length: mealsPerDay }, (_, i) => ({ id: id(), user_id: UID, name: "Riz", meal_type: "dejeuner", calories: 300, protein_g: r.protein / mealsPerDay, logged_at: at(r.day, 8 + i) })));
  db.workouts = d.workouts.map(r => ({ id: id(), user_id: UID, name: "Séance", scheduled_at: at(r.day, 18), created_at: at(r.day), completed: true }));
  db.sleep_logs = d.sleep.map(r => ({ id: id(), user_id: UID, sleep_date: r.day, duration_min: r.min }));
  db.water_logs = d.water.map(r => ({ id: id(), user_id: UID, amount_ml: r.ml, logged_at: at(r.day) }));
}
const setProfile = o => Object.assign(db.profiles[0], PROFILE, { sex: "homme", weight_unit: "kg", theme_preference: "light", app_mode: "both", pause_periods: [] }, o);

(async () => {
  const browser = await chromium.launch();
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 150000).unref();
  const errs = [], reads = []; let fail = null;
  const open = async ({ lang = "fr", width = 390, scroll = true, theme = "light" } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block", locale: "fr-FR", deviceScaleFactor: SHOTS ? 2 : 1 });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => {
      const u = r.request().url(); if (!u.startsWith(SB)) return r.abort();
      if (/select=id%2C|select=id,/.test(u)) reads.push(u);
      if (fail && fail.test(u)) return r.fulfill({ status: 500, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"message":"panne"}' });
      return api(r);
    });
    const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message));
    page.on("console", m => { if (/Content Security Policy/.test(m.text())) errs.push(m.text()); });
    await page.goto(BASE + "calosport-icon.svg");
    await page.evaluate(([k, s, l, th]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th); }, [KEY, JSON.stringify(session(3600)), lang, theme]);
    await page.goto(BASE + "progress.html?tab=habitudes");
    if (scroll) await show(page);
    return page;
  };
  const show = async page => { await page.waitForFunction(() => window.currentUser !== undefined || typeof currentUser !== "undefined" && currentUser); await page.locator("#habit-card").scrollIntoViewIfNeeded(); await page.waitForSelector("#habit-body > :not(p:only-child), #habit-body .hl-how, #habit-body .hl-retry"); };
  const txt = async p => (await p.locator("#habit-body").innerText()).replace(/\u00a0/g, " ");
  const shot = async (p, name) => { if (SHOTS){ await p.waitForTimeout(1500); await p.locator("#habit-card").screenshot({ path: `${SHOTS}/${name}.png` }); } };
  const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll("#habit-card *")].every(e => e.getBoundingClientRect().right <= document.getElementById("habit-card").getBoundingClientRect().right));
  const habitReads = t => reads.filter(u => u.includes("/" + t + "?")).length;

  if (PART === "affichage"){
    setProfile({}); fill(make({ change: loss }), 12);
    ok(db.meals.length > 1000, `${db.meals.length} repas (plus d'un paquet de 1 000)`);
    let p = await open();
    let s = await txt(p);
    ok(/Les semaines où tu notes tes repas 6 jours ou plus, ton poids avance mieux vers ton objectif : −0,4 kg contre −0,1 kg les autres semaines\./.test(s), "phrase attendue, −0,4 kg contre −0,1 kg");
    ok(/constat sur tes chiffres, pas une preuve de cause/.test(s), "constat et non preuve : toujours dit");
    ok(/Inutile d'aller plus vite ou de manger moins/.test(s), "perte : n'encourage pas à manger moins");
    ok(habitReads("meals") >= 2, `repas lus par paquets (${habitReads("meals")} demandes)`);
    ok(await fits(p), "390 px : rien ne dépasse"); await shot(p, "fr-constat");
    await p.click(".hl-how summary"); ok(await p.locator(".hl-how p").first().isVisible(), "explication du calcul"); await shot(p, "fr-explication");
    ok(await fits(p), "explication ouverte : rien ne dépasse");
    ok(!writes.some(w => !["RPC"].includes(w.method) && !["profiles", "xp_events"].includes(w.table)), "rien d'enregistré");
    eq(await p.evaluate(() => Object.keys(localStorage).filter(k => /habit/i.test(k)).length), 0, "rien gardé sur l'appareil");
    // Nouvelle pesée : recalcul
    const before = habitReads("weight_logs");
    await p.evaluate(() => pageReveal(document.getElementById("weight-input"))); await p.fill("#weight-input", "74"); await p.evaluate(() => logWeight()); await p.waitForTimeout(600);
    ok(habitReads("weight_logs") > before, "nouvelle pesée : la carte est recalculée");
    await p.context().close();

    setProfile({ weight_unit: "lb", theme_preference: "dark" }); fill(make({ change: loss }));
    p = await open({ lang: "en", theme: "dark" }); s = await txt(p);
    ok(/In weeks when you log your meals on 6 days or more, your weight moves better towards your goal: −0\.\d lb versus −0\.\d lb in other weeks\./.test(s), "anglais et livres");
    await p.click(".hl-how summary");
    ok(!/[éèàçù]|semaine|poids/i.test(await p.locator("#habit-card").innerText()), "anglais : aucun texte resté en français"); await shot(p, "en-sombre");
    await p.context().close();

    setProfile({ goal: "maintien", target_weight_kg: null }); fill(make({ change: k => (block(k) ? 0.02 : (Math.floor(k / 4) % 4 === 1 ? 0.45 : -0.45)) + jitter(k) }));
    p = await open({ width: 1200 }); s = await txt(p);
    ok(/ton poids est plus stable : il bouge de 0,\d kg contre 0,\d kg/.test(s) && !/manger moins/.test(s), "maintien : phrase sur la stabilité"); await shot(p, "ordinateur-maintien");
    await p.context().close();

    setProfile({}); fill(make({ weeks: 6, change: loss })); p = await open(); s = await txt(p);
    ok(/Encore \d semaines avec assez de pesées .*il en faut 8, tu en as \d/.test(s), "pas assez de semaines : dit combien il en manque"); await shot(p, "fr-pas-assez"); await p.context().close();

    const d = make({ change: loss, days: () => 7 }); for (let k = 21; k < 24; k++) d.workouts.push({ day: hlKey(MON - 7 * (24 - k)) });
    setProfile({}); fill(d); p = await open(); s = await txt(p);
    ok(/presque chaque semaine, bravo/.test(s) && /encore 4 semaines avec cette habitude/.test(s) && /encore 5 semaines à noter/.test(s), "détail par habitude"); await shot(p, "fr-detail"); ok(await fits(p), "détail : rien ne dépasse"); await p.context().close();

    fill(make({ change: () => -1.2, start: 100 })); setProfile({}); p = await open(); s = await txt(p);
    ok(/la priorité est de manger assez et de ralentir/.test(s) && !/avance mieux/.test(s), "perte rapide : message de prudence"); await shot(p, "fr-prudence"); await p.context().close();

    reads.length = 0; setProfile({ app_mode: "sport" }); fill({ ...make({ change: loss }), workouts: [{ day: hlKey(MON - 7) }] }); p = await open(); s = await txt(p);
    ok(!/Repas|Protéines|Eau/.test(await p.locator(".hl-list").innerText()) && !reads.some(u => /\/water_logs/.test(u)), "carnet de sport : aucune habitude de nutrition"); await p.context().close();
  }

  if (PART === "reseau"){
    setProfile({}); fill(make({ change: loss }));
    let p = await open({ scroll: false }); await p.waitForTimeout(2500);
    ok(await p.evaluate(() => document.getElementById("habit-card").getBoundingClientRect().top > innerHeight), "carte sous l'écran à l'ouverture");
    eq(habitReads("weight_logs"), 0, "carte pas encore vue : aucune lecture");
    await show(p); ok(habitReads("weight_logs") === 1, "carte visible : lecture unique"); ok(/avance mieux/.test(await txt(p)), "constat affiché");
    // Hors ligne : la copie sert, avec le même résultat
    await p.waitForTimeout(500); await p.context().setOffline(true);
    await p.evaluate(() => renderHabitLink()); ok(/avance mieux/.test(await txt(p)), "hors ligne : même constat depuis la copie");
    await p.context().close();
    // Hors ligne sans copie des repas, avec un repas en attente d'envoi : pas de faux constat
    p = await open({ scroll: false }); await p.waitForTimeout(2500); await p.context().setOffline(true);
    await p.evaluate(() => supabaseClient.from("meals").insert({ user_id: currentUser.id, name: "Riz", calories: 100 }));
    await show(p); ok(/Impossible de lire toutes tes données/.test(await txt(p)), "hors ligne sans copie : message, aucun constat"); await shot(p, "fr-hors-ligne"); await p.context().close();
    // Panne sur une seule table, puis Réessayer
    fail = /sleep_logs\?select=id/; p = await open(); ok(/Impossible de lire/.test(await txt(p)), "une table illisible : aucun constat");
    fail = null; await p.click(".hl-retry"); await p.waitForSelector(".hl-found"); ok(true, "Réessayer : constat affiché"); await p.context().close();
    // Pause enregistrée dans le profil
    setProfile({ pause_periods: [{ start: hlKey(MON - 7 * 20), end: hlKey(MON - 1) }] }); p = await open();
    ok(/Encore \d semaines? avec assez de pesées/.test(await txt(p)), "longue pause : ces semaines ne comptent pas"); await p.context().close();
  }
  eq(errs.length, 0, "erreurs JavaScript" + (errs.length ? " " + errs.join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
