// Import des séances depuis un CSV (chantier 51) : vraie page Réglages, fausse API, fichiers inventés.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/import-seances-check.js
// Captures d'écran : SHOT_DIR=/un/dossier
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api");
const ref = require("./ref.json");
const KEY = "sb-chudgiyvesnjftggbpyx-auth-token";
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
const OWN = "66666666-6666-4666-8666-666666666666";
let failOn = null, failCount = 0, failDelete = false, netCut = null; const xp = [], bad = [];
const LIMITS = { workouts: { name: 200, workout_type: 60, notes: 1000 }, exercises: { name: 200 }, exercise_library: { name: 200, muscle_group: 60 } };

function reset() {
  Object.keys(db).forEach(t => { if (t !== "profiles") db[t] = []; });
  db.exercise_library = ref.ex.map(e => ({ ...e, user_id: null })).concat([{ id: OWN, user_id: UID, name: "Presse Titan", name_en: null, muscle_group: "Jambes", equipment: null }]);
  db.weight_logs = [{ id: "88888888-8888-4888-8888-888888888888", user_id: UID, weight_kg: 75, logged_at: "2026-03-01T08:00:00Z" }];
  writes.length = 0; xp.length = 0; failOn = null; failDelete = false; netCut = null;
}
async function handler(route) {
  const req = route.request(), u = new URL(req.url()), m = req.method(), t = u.pathname.split("/").pop();
  const head = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  if (m === "POST" && t === "award_xp") xp.push(JSON.parse(req.postData()));
  if (m === "POST" && netCut === t) return route.abort("failed");
  if (m === "POST" && failOn && failOn.table === t && ++failCount === failOn.nth) return route.fulfill({ status: 400, headers: head, contentType: "application/json", body: '{"message":"refus du test"}' });
  if (m === "DELETE" && failDelete) return route.fulfill({ status: 400, headers: head, contentType: "application/json", body: '{"message":"refus du test"}' });
  if (m === "POST" && LIMITS[t]) [].concat(JSON.parse(req.postData())).forEach(r => Object.entries(LIMITS[t]).forEach(([k, n]) => { if (r[k] && [...r[k]].length > n) bad.push(t + "." + k); }));
  await api(route);
  if (m === "DELETE" && t === "workouts") { // cascade, comme la vraie base
    db.exercises = db.exercises.filter(e => db.workouts.some(w => w.id === e.workout_id));
    db.workout_sets = db.workout_sets.filter(s => db.exercises.some(e => e.id === s.exercise_id));
  }
}
const local = iso => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const setsOf = (w, name) => { const e = db.exercises.find(x => x.workout_id === w.id && x.name === name); return e ? db.workout_sets.filter(s => s.exercise_id === e.id) : []; };

// (a) une ligne par série, français, « ; », BOM, virgule décimale, guillemets
const A = "\ufeffDate;Heure de début;Nom de séance;Source;Durée (min);Énergie (kcal);Exercice;Superset;N° de série;Type de série;Répétitions;Poids (kg);Distance (km);Durée de la série (s);Inclinaison (%);Pas;Effort;Notes\r\n" +
  ["02/03/2026;18:05;Haut du corps;Appli;62;410;Développé couché (barre);;1;Échauffement;12;40;;;;;;",
   "02/03/2026;18:05;Haut du corps;Appli;62;410;Développé couché (barre);;2;Normal;8;82,5;;35;;;Difficile;\"Bonne séance ; épaule \"\"ok\"\"\"",
   "02/03/2026;18:05;Haut du corps;Appli;62;410;Développé couché (barre);;3;Dégressive;6;60;;;;;Maximum;",
   "02/03/2026;18:05;Haut du corps;Appli;62;410;Tractions;A;1;Normal;8;75;;;;;Modéré;",
   "02/03/2026;18:05;Haut du corps;Appli;62;410;Tractions;A;2;Normal;7;75,5;;;;;Très dur;",
   "02/03/2026;18:05;Haut du corps;Appli;62;410;Développé incliné convergent;;1;Normal;10;45;;;;;Facile;",
   "02/03/2026;18:05;Haut du corps;Appli;62;410;Gainage;;1;Normal;;;;60;;;;",
   "04/03/2026;07:30;Marche du matin;Appli;45;180;;;;;;;3,4;;1;5200;;",
   "31/02/2026;07:30;Date fausse;Appli;45;180;Squat;;1;Normal;5;100;;;;;;",
   "15/03/2026;07:30;Vide;Appli;45;180;Squat;;1;Normal;;;;;;;;"].join("\r\n");
// (b) date + heure de début et de fin, colonnes en anglais, virgules
const B = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"\n' +
  ['"Legs","5 Jan 2026, 17:29","5 Jan 2026, 18:34","","Squat (Barbell)","","",0,"warmup",60,8,,,',
   '"Legs","5 Jan 2026, 17:29","5 Jan 2026, 18:34","","Squat (Barbell)","","Talons surélevés",1,"normal",100,5,,,8.5',
   '"Legs","5 Jan 2026, 17:29","5 Jan 2026, 18:34","","Bulgarian Split Squat","","",0,"normal",20,10,,,',
   '"Legs","5 Jan 2026, 17:29","5 Jan 2026, 18:34","","Running","","",0,"normal",,,2.5,900,'].join("\n");
// (c) durée « 1h 5m », unités non précisées, lignes de repos
const C = "Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n" +
  ["2025-11-08 09:12:33,Push,1h 5m,Bench Press (Barbell),W,95,10,0,0,,,",
   "2025-11-08 09:12:33,Push,1h 5m,Bench Press (Barbell),1,135.0,8.0,0,0.0,,Top forme,7",
   "2025-11-08 09:12:33,Push,1h 5m,Bench Press (Barbell),Rest Timer,0,0,0,90,,,",
   "2025-11-08 09:12:33,Push,1h 5m,Triceps Extension (Cable),1,50,12,0,0,,,",
   "2025-11-10 09:00:00,Pull,50m,Pull Up,1,0,9,0,0,,,"].join("\n");
const EVIL = 'Date,Heure de début,Nom de séance,Exercice,Répétitions,Poids (kg)\n2026-02-01,10:00,"<img src=x onerror=window.PWN=1>","""><script>window.PWN=1</script><b onclick=x>curl",10,10\n' +
  "2026-02-02,10:00," + "N".repeat(400) + "," + "é".repeat(199) + "😀" + "z".repeat(50) + ",10,99999\n2026-02-03,10:00,=cmd|' /C calc'!A0,constructor,10,5\n2026-02-04,10:00,__proto__,__proto__,10,5";

(async () => {
  const browser = await chromium.launch();
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 240000).unref();
  const errs = [], csp = [];
  const open = async ({ lang = "fr", theme = "light", width = 390, tz = "Europe/Paris" } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, serviceWorkers: "block", locale: lang === "fr" ? "fr-FR" : "en-US", timezoneId: tz });
    await ctx.route(SB + "/**", handler);
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    await ctx.addInitScript(([k, s, l, th]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); }, [KEY, JSON.stringify(session(3600)), lang, theme]);
    db.profiles[0].theme_preference = theme;
    const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message));
    page.on("console", m => { if (/Content Security Policy|Refused to/.test(m.text())) csp.push(m.text().slice(0, 200)); });
    await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await page.waitForTimeout(1800);
    return page;
  };
  const choose = async (page, ...files) => {
    await page.evaluate(() => openImportModal());
    await page.setInputFiles("#import-file", files.map((t, i) => ({ name: `essai${i}.csv`, mimeType: "text/csv", buffer: Buffer.from(t) })));
    await page.waitForFunction(() => !/Lecture|Reading/.test(document.getElementById("import-msg").textContent)); await page.waitForTimeout(200);
  };
  const go = async page => { await page.click("#import-go"); await page.waitForFunction(() => { const t = document.getElementById("import-msg").textContent; return t && !/…/.test(t); }, null, { timeout: 60000 }); return page.textContent("#import-msg"); };
  const preview = page => page.innerText("#import-preview");
  const row = (page, name) => page.locator(".imw-exo", { has: page.locator("b", { hasText: name }) });
  const label = (page, name) => row(page, name).locator(".imw-match option:checked").innerText();
  const sportWrites = () => writes.filter(w => ["workouts", "exercises", "workout_sets", "exercise_library", "meals", "weight_logs"].includes(w.table));

  /* ---------- fichier (a) ---------- */
  reset();
  let page = await open();
  await page.evaluate(id => localStorage.setItem("calosport-badges-seen-" + id, "[]"), UID);
  await choose(page, A);
  let txt = await preview(page);
  ok(/2 séances à importer · du 02\/03\/2026 au 04\/03\/2026/.test(txt), "(a) aperçu : nombre et période");
  ok(/date illisible ou dans le futur : 1/.test(txt) && /série vide : 1/.test(txt), "(a) lignes ignorées comptées");
  ok(/Développé couché$/.test(await label(page, "Développé couché (barre)")), "(a) « Développé couché (barre) » reconnu");
  ok(/Créer/.test(await label(page, "convergent")) && await row(page, "convergent").locator(".imw-muscle").inputValue() === "Pectoraux", "(a) variante inconnue : création proposée, muscle deviné : " + await label(page, "convergent") + " / " + await row(page, "convergent").locator(".imw-muscle").inputValue());
  ok(await row(page, "Tractions").locator(".imw-bw").inputValue() === "1", "(a) charge = poids du corps reconnue");
  ok(!(await page.locator("#imw-weight").count()), "(a) unité écrite dans le fichier : rien à choisir");
  ok(sportWrites().length === 0, "(a) rien d'écrit avant l'appui sur Importer");
  ok(await page.evaluate(() => document.querySelector(".modal-sheet").scrollWidth <= document.querySelector("#import-overlay .modal-sheet").clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth), "(a) pas de débordement à 390 px");
  if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + "/a-clair.png" });
  await row(page, "convergent").locator(".imw-muscle").selectOption("Épaules");
  let msg = await go(page);
  ok(/✓ 2 séances importées/.test(msg), "(a) message de fin : " + msg);
  let w = db.workouts.find(x => x.name === "Haut du corps");
  ok(db.workouts.length === 2 && w.completed === true && local(w.scheduled_at) === "2026-03-02 18:05" || new Date(w.scheduled_at).toISOString() === "2026-03-02T17:05:00.000Z", "(a) séance terminée, heure locale");
  ok(new Date(w.scheduled_at).toISOString() === "2026-03-02T17:05:00.000Z", "(a) 18:05 à Paris = 17:05 UTC");
  ok(w.duration_min === 62 && w.calories_burned === 410 && w.workout_type === "Force" && /épaule "ok"/.test(w.notes), "(a) durée, énergie, type, note : " + w.notes);
  let s = setsOf(w, "Développé couché");
  ok(s.length === 3 && s[0].is_warmup && s[1].weight_kg === 82.5 && s[1].reps === 8 && s[1].rpe === 8 && s[2].rpe === 10 && s[2].no_rest_before === true, "(a) échauffement, 82,5 kg, efforts, dégressive");
  ok(s.every(x => x.completed && x.completed_at === w.scheduled_at) && s[1].duration_sec == null, "(a) séries faites à la date de la séance, durée non gardée sur une série avec répétitions");
  ok(s[0].set_number === 1 && s[1].set_number === 1 && s[2].set_number === 2, "(a) numérotation comme dans l'appli");
  s = setsOf(w, "Tractions"); ok(s.every(x => x.weight_kg === 0) && s[0].rpe === 7 && s[1].rpe === 9, "(a) tractions à 0 kg");
  s = setsOf(w, "Gainage (planche)"); ok(s.length === 1 && s[0].duration_sec === 60 && s[0].reps == null && s[0].weight_kg == null, "(a) gainage : 60 s");
  ok(setsOf(w, "Développé incliné convergent")[0].rpe === 6 && db.exercise_library.some(l => l.name === "Développé incliné convergent" && l.user_id === UID && l.muscle_group === "Épaules"), "(a) exercice créé avec le muscle choisi");
  w = db.workouts.find(x => x.name === "Marche du matin"); s = setsOf(w, "Marche du matin");
  ok(w.workout_type === "Cardio" && s.length === 1 && s[0].distance_km === 3.4 && s[0].duration_sec === 2700, "(a) marche : 3,4 km, 45 min");
  ok(xp.every(x => /^week_streak_/.test(x.p_source) && x.p_amount === 0), "(a) aucun XP");
  ok(await page.evaluate(id => localStorage.getItem("calosport-badges-seen-" + id), UID) === null, "(a) succès : pas de félicitations à la prochaine visite");
  ok(await page.evaluate(() => localStorage.getItem("calosport-import-encours")) === null, "(a) journal d'envoi effacé");
  const before = [db.workouts.length, db.exercises.length, db.workout_sets.length, db.exercise_library.length].join();
  await choose(page, A);
  ok(/2 séance\(s\) déjà dans Calosport/.test(await preview(page)) && await page.isDisabled("#import-go"), "(a) même fichier : tout est ignoré");
  ok([db.workouts.length, db.exercises.length, db.workout_sets.length, db.exercise_library.length].join() === before, "(a) aucun doublon");

  /* ---------- formats (b) et (c), ensemble ---------- */
  reset();
  await choose(page, B, C);
  ok(/3 séances à importer/.test(await preview(page)), "(b)+(c) 3 séances");
  ok(/Squat$/.test(await label(page, "Squat (Barbell)")) && /Course à pied$/.test(await label(page, "Running")) && /Tractions$/.test(await label(page, "Pull Up")), "(b)+(c) noms anglais reconnus");
  ok(/Créer/.test(await label(page, "Bulgarian Split Squat")) && /Créer/.test(await label(page, "Triceps Extension (Cable)")), "(b)+(c) variantes : création, pas de mauvaise correspondance");
  ok(/ligne sans série \(repos, note\) : 1/.test(await preview(page)), "(c) ligne de repos ignorée");
  await page.selectOption("#imw-weight", "lb");
  await row(page, "Bulgarian").locator(".imw-match").selectOption({ label: "Presse Titan" });
  ok(!(await row(page, "Bulgarian").locator(".imw-muscle").count()), "(b) correspondance changée à la main");
  await go(page);
  w = db.workouts.find(x => x.name === "Legs");
  ok(new Date(w.scheduled_at).toISOString() === "2026-01-05T16:29:00.000Z" && w.duration_min === 65, "(b) début et durée (fin − début)");
  ok(/Talons surélevés/.test(w.notes), "(b) note d'exercice gardée");
  s = setsOf(w, "Squat"); ok(s[0].is_warmup && s[1].weight_kg === 100 && s[1].rpe === 9, "(b) kg de l'en-tête gardés malgré le choix livres, effort arrondi");
  s = setsOf(w, "Course à pied"); ok(s[0].distance_km === 2.5 && s[0].duration_sec === 900, "(b) course 2,5 km en 15 min");
  ok(db.exercises.some(e => e.name === "Presse Titan" && e.exercise_library_id === OWN), "(b) exercice perso utilisé");
  w = db.workouts.find(x => x.name === "Push"); s = setsOf(w, "Développé couché");
  ok(w.duration_min === 65 && w.notes === "Top forme" && s.length === 2 && s[0].is_warmup && s[1].weight_kg === 61.23, "(c) 1h 5m, 135 lb = 61,23 kg");
  ok(setsOf(db.workouts.find(x => x.name === "Pull"), "Tractions")[0].weight_kg === 0, "(c) tractions à 0");

  /* ---------- dates ambiguës, tabulations, heures AM/PM ---------- */
  reset();
  const T = "date\tworkout name\tduration\texercise name\tset order\tweight\treps\n03/04/2026 6:15\tJour\t40m\tSquat\t1\t100\t5";
  await choose(page, T);
  ok(/03\/04\/2026/.test(await preview(page)) && await page.locator("#imw-order").count() === 1, "03/04/2026 : jour/mois par défaut, choix proposé");
  await page.selectOption("#imw-order", "mdy"); await page.waitForTimeout(400);
  ok(/04\/03\/2026/.test(await preview(page)), "ordre des dates changé dans l'aperçu");
  const u = await page.evaluate(() => { const W = CalosportWorkoutImport, f = (d, h, o) => { const x = W.parseStart(d, h, o || "dmy"); return x && [x.getFullYear(), x.getMonth() + 1, x.getDate(), x.getHours(), x.getMinutes()].join("-"); };
    return { pm: f("4/3/2026 5:30 PM", "", "mdy"), am12: f("2026-01-02 12:05 AM"), fr: f("28 février 2026 à 17h05"), en: f("Mar 5, 2026, 08:00"), iso: f("2026-07-01T10:00:00Z"), juil: f("3 juil. 2025, 09:10"), fut: f("2090-01-01"), hh: f("2026-01-02", "18h"),
      d1: W.seconds("1h05"), d2: W.seconds("01:02:03"), d3: W.seconds("45", null, "min"), d4: W.seconds("1 h 5 min 10 s"),
      meal: W.detect(["Date", "Meal", "Calories", "Fat (g)"]), poids: W.detect(["Date", "Poids"]), cal: W.detect(["date", "nom", "calories", "poids"]), sum: W.detect(["Date", "Exercise", "Exercise Calories", "Exercise Minutes", "Sets", "Reps Per Set"]) }; });
  ok(u.pm === "2026-4-3-17-30" && u.am12 === "2026-1-2-0-5" && u.fr === "2026-2-28-17-5" && u.en === "2026-3-5-8-0" && u.iso === "2026-7-1-12-0" && u.juil === "2025-7-3-9-10" && u.fut === null && u.hh === "2026-1-2-18-0", "dates lues : " + JSON.stringify(u));
  ok(u.d1 === 3900 && u.d2 === 3723 && u.d3 === 2700 && u.d4 === 3910, "durées lues");
  ok(u.meal === null && u.poids === null && u.cal === null && u.sum === "summary", "repas, pesées et résumés ne sont pas pris pour des séances");

  /* ---------- export de Calosport ---------- */
  reset();
  await choose(page, '"Date";"Séance";"Terminée";"Durée (min)";"Kcal brûlées";"Exercice";"Type de série";"N° série";"Poids (kg)";"Reps"\n"21/01/2026 18:05:00";"Dos";"Oui";"50";"300";"Tirage vertical";"Efficace";"1";"55";"10"\n"22/01/2026 18:05:00";"Prévue";"Non";"50";"";"Squat";"Efficace";"1";"55";"10"');
  ok(/1 séance à importer/.test(await preview(page)) && /séance pas terminée : 1/.test(await preview(page)), "export de Calosport relu, séance prévue laissée de côté");

  /* ---------- fichier malveillant ---------- */
  reset();
  await choose(page, EVIL);
  ok(await page.locator("#import-preview script, #import-preview img, #import-preview b[onclick]").count() === 0, "fichier piégé : rien d'interprété dans l'aperçu");
  msg = await go(page);
  ok(/✓ 4 séances/.test(msg) && await page.evaluate(() => window.PWN === undefined), "fichier piégé : importé comme du texte (" + msg + ")");
  ok(!bad.length && db.workouts.every(x => x.name.length <= 200), "tailles maximales respectées " + bad.join());
  ok(db.exercise_library.every(l => !/[\ud800-\udbff]$/.test(l.name)) && db.workout_sets.every(x => x.weight_kg == null || x.weight_kg <= 1000), "emoji pas coupé, charge impossible retirée");

  /* ---------- gros fichier, panne au milieu, reprise ---------- */
  reset(); failCount = 0;
  const big = "Date,Heure de début,Nom de séance,Exercice,N° de série,Répétitions,Poids (kg)\n" + Array.from({ length: 50 }, (_, i) => { const d = new Date(2025, 0, 1 + i * 3); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return ["Squat", "Machine Zeta", i > 45 ? "Machine Tard" : "Dips"].flatMap(e => [1, 2, 3].map(n => `${k},18:00,Séance ${i},${e},${n},8,${40 + i}`)).join("\n"); }).join("\n");
  failOn = { table: "workout_sets", nth: 2 };
  await choose(page, big); msg = await go(page);
  const whole = () => db.workouts.every(x => db.exercises.filter(e => e.workout_id === x.id).length === 3) && db.exercises.every(e => db.workout_sets.filter(q => q.exercise_id === e.id).length === 3);
  ok(/20 importée\(s\) sur 50/.test(msg) && /Aucune séance n'est importée à moitié/.test(msg), "panne : " + msg);
  ok(db.workouts.length === 20 && whole(), "panne : 20 séances complètes, aucune à moitié");
  ok(!db.exercise_library.some(l => l.name === "Machine Tard") && db.exercise_library.some(l => l.name === "Machine Zeta"), "panne : exercice créé pour rien retiré");
  failOn = null; msg = await go(page);
  ok(/✓ 30 séances/.test(msg) && db.workouts.length === 50 && whole() && db.exercise_library.filter(l => l.name === "Machine Zeta").length === 1, "nouvel essai : les 30 autres, sans doublon");

  // panne et annulation impossible → nettoyé à l'import suivant
  reset(); failCount = 0; failOn = { table: "exercises", nth: 1 }; failDelete = true;
  await choose(page, B); msg = await go(page);
  ok(/sera nettoyé au prochain import/.test(msg) && db.workouts.length === 1, "annulation impossible : dit clairement");
  failOn = null; failDelete = false;
  await choose(page, B);
  ok(db.workouts.length === 0 && /1 séance à importer/.test(await preview(page)), "import suivant : séance vide retirée puis proposée à nouveau");

  /* ---------- réseau ---------- */
  netCut = "workout_sets"; msg = await go(page);
  ok(/connexion coupée/.test(msg) && await page.evaluate(() => offlinePendingCount()) > 0, "coupure pendant l'envoi : " + msg);
  netCut = null; await page.evaluate(() => offlineFlush()); await page.waitForTimeout(500);
  ok(db.workouts.length === 1 && db.workout_sets.length === 4, "retour du réseau : séries envoyées, séance complète");
  await page.context().setOffline(true); await choose(page, C);
  ok(/connexion Internet/.test(await page.textContent("#import-msg")), "hors ligne : import refusé clairement");
  await page.context().setOffline(false); await page.waitForTimeout(300);

  /* ---------- repas : le nom a changé, pas de doublon ---------- */
  reset();
  const at = new Date(2026, 1, 3, 12, 30).toISOString();
  db.meals = [{ id: "99999999-9999-4999-8999-999999999991", user_id: UID, name: "Ancien nom · Déjeuner", meal_type: "dejeuner", calories: 650, logged_at: at }];
  const M = "Date,Meal,Calories,Fat (g),Sodium (mg),Carbohydrates (g),Protein (g)\n2026-02-03,Lunch,650,20,800,70,40\n2026-02-03,Dinner,700,20,800,70,40";
  await choose(page, M);
  ok(/repas déjà dans Calosport : 1/.test(await preview(page)), "repas importé sous l'ancien nom : reconnu");
  await go(page);
  ok(db.meals.length === 2 && db.meals[1].name === "Repas importé · Dîner", "nouveau nom neutre : " + db.meals[1].name);
  await choose(page, M); ok(/repas déjà dans Calosport : 2/.test(await preview(page)), "repas : réimport sans doublon");
  await choose(page, "Date;Poids (kg)\n01/02/2026;74,2", A);
  ok(/1 pesées/.test(await preview(page)) && /2 séances à importer/.test(await preview(page)) && /Tout importer/.test(await page.textContent("#import-go")), "pesées et séances ensemble");
  msg = await go(page); ok(/2 séances importées/.test(msg) && /1 pesées/.test(msg), "tout importé : " + msg);
  await choose(page, "Date,Exercise,Type,Exercise Calories,Exercise Minutes,Sets,Reps Per Set\n2026-02-03,Bike,Cardio,200,30,,");
  ok(/sans le détail des séries : non importé/.test(await preview(page)), "résumé d'exercices : non importé, dit clairement");
  await page.context().close();

  /* ---------- anglais, sombre, ordinateur ---------- */
  reset(); page = await open({ lang: "en", theme: "dark" }); await choose(page, A, C);
  txt = await preview(page);
  ok(/workouts to import/.test(txt) && /Exercises in the file/i.test(txt) && !/séances|Créer|à importer|livres/.test(txt.replace(/Haut du corps|Marche du matin/g, "")), "anglais : aperçu traduit " + (txt.match(/.*(séances|Créer|à importer|livres).*/) || [""])[0]);
  ok(/Bench press/.test(await label(page, "Bench Press (Barbell)")), "anglais : nom anglais de l'exercice commun");
  if (process.env.SHOT_DIR) { await page.screenshot({ path: process.env.SHOT_DIR + "/en-sombre.png" }); await page.locator("#imw-count").scrollIntoViewIfNeeded(); await page.evaluate(() => { document.querySelector("#import-overlay .modal-sheet").scrollTop = 500; }); await page.screenshot({ path: process.env.SHOT_DIR + "/en-sombre2.png" }); }
  msg = await go(page); ok(/✓ 4 workouts imported/.test(msg) && db.exercises.some(e => e.name === "Développé couché"), "anglais : nom enregistré en français : " + msg);
  await page.context().close();
  if (process.env.SHOT_DIR) { reset(); page = await open({ width: 1280 }); await page.evaluate(() => openImportModal()); await page.screenshot({ path: process.env.SHOT_DIR + "/ordi.png" }); await page.context().close(); }

  ok(!errs.length, "aucune erreur JS " + errs.slice(0, 3).join(" | ")); ok(!csp.length, "aucun refus CSP " + (csp[0] || ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK"); process.exit(fails ? 1 : 0);
})().catch(e => { console.log("ÉCHEC " + e.stack); process.exit(1); });
