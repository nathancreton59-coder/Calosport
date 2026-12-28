// Trouver un exercice (exercise-search.js) sur la vraie liste commune : autres noms, muscles, remplacements ; puis l'écran « Remplacer » et la sonnerie page cachée.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/trouver-exercice-check.js
const fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const { BASE, SB, UID, today, db, api, session } = require("./fake-api.js"), ROOT = path.join(__dirname, "..", "..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
// Liste commune : celle des migrations, sinon noms anglais + muscles lus dans le fichier de référence du test
const LIB = JSON.parse(fs.readFileSync(path.join(__dirname, "exercices-communs.json"), "utf8")).map(([muscle_group, name, name_en], i) => ({ id: `e0000000-0000-4000-8000-${String(i).padStart(12, "0")}`, user_id: null, name, name_en, muscle_group }));
(async () => {
  db.exercise_library = LIB; const W = "a0000000-0000-4000-8000-000000000001", E = "b0000000-0000-4000-8000-000000000001";
  db.workouts = [{ id: W, user_id: UID, name: "Bras", scheduled_at: today.toISOString(), completed: false, created_at: today.toISOString(), is_deload: false }];
  db.exercises = [{ id: E, workout_id: W, name: "Extension triceps corde", sets: 3, reps: 10, rest_seconds: 60, position: 0, exercise_library_id: null }]; db.workout_sets = [];
  const b = await chromium.launch(), errors = [], ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block" });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? api(r) : r.abort());
  await ctx.addInitScript(([k, s]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", "fr"); }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(36000))]);
  const p = await ctx.newPage(); p.on("pageerror", e => errors.push(e.message)); await p.goto(BASE + "sport.html"); await p.waitForFunction(n => typeof EXERCISE_LIBRARY !== "undefined" && EXERCISE_LIBRARY.length === n && currentWorkoutExercises.length, LIB.length);
  const find = q => p.evaluate(q => { openExoPicker(null, { lib(){}, create(){} }); const i = document.getElementById("exo-picker-q"); i.value = q; i.dispatchEvent(new Event("input")); const r = [...document.querySelectorAll("#exo-picker-list .xp-nm")].map(e => e.textContent); closeExoPicker(); return r; }, q);
  for (const [q, want] of [["arm curl", "Curl biceps haltères"], ["dips triceps", "Dips"], ["dips", "Dips"], ["bench press", "Développé couché"], ["skull crusher", "Barre au front"], ["sdt", "Soulevé de terre"], ["deadlift", "Soulevé de terre"], ["lat pulldown", "Tirage vertical"], ["leg extension", "Extension des jambes"],
    ["fesses", "Hip thrust barre"], ["pecs", "Développé couché"], ["push-up", "Pompes"], ["squats", "Squat"], ["larry scott", "Curl pupitre machine"], ["papillon", "Pec deck (butterfly)"], ["developpe couche", "Développé couché"]]){
    const r = await find(q); ok(r.slice(0, 12).includes(want), `« ${q} » → ${want} (${r.length} : ${r.slice(0, 4).join(", ")})`); }
  ok(!(await find("zzzz")).length, "mot inconnu : rien");
  const same = (n, m) => p.evaluate(([n, m]) => closeExercises(EXERCISE_LIBRARY, n, { muscle: m }).slice(0, 9).map(e => e.name + " [" + e.muscle_group + "]"), [n, m]);
  for (const [n, m, re] of [["Extension triceps corde", "Triceps", /Triceps|Dips/], ["Curl biceps barre", "Biceps", /\[Biceps/], ["Développé couché", "Pectoraux", /Pectoraux/], ["Squat", "Jambes", /Jambes|Quadriceps/], ["Soulevé de terre", "Jambes / Dos", /Jambes|Dos|Ischios|Fessiers/], ["Tirage vertical", "Dos", /Dos/]]){
    const r = await same(n, m); ok(r.length === 9 && r.every(x => re.test(x)), `à la place de ${n} : ${r.slice(0, 5).join(", ")}`); }
  ok(await p.evaluate(() => closeExercises(EXERCISE_LIBRARY, "Extension triceps corde", { muscle: "Triceps" }).slice(0, 12).some(e => e.name === "Dips")), "Dips proposé pour les triceps");
  // écran : remplacer en cherchant
  await p.evaluate(() => { window.readinessAsk = async () => null; return launchLiveSession(); }); await p.locator(".live-replace-btn").click(); await p.waitForTimeout(400); ok(await p.locator(".replace-choice").count() === 4, "3 idées et la recherche");
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/remplacer.png" });
  await p.locator(".replace-choice", { hasText: "Chercher" }).click(); await p.waitForTimeout(200); ok(await p.locator("#exo-picker-filters [aria-pressed=true]").innerText() === "Triceps" && await p.locator("#exo-picker-list .xp-nm", { hasText: /^Dips$/ }).count() === 1, "recherche ouverte sur « Triceps », Dips compris");
  await p.fill("#exo-picker-q", "arm curl machine"); await p.locator("#exo-picker-list [data-id]").first().click(); await p.waitForTimeout(500); ok(/Curl/.test(db.exercises[0].name) && await p.locator(".live-exo-name").innerText() === db.exercises[0].name, "remplacé par " + db.exercises[0].name);
  // sonnerie : page cachée = notes programmées, page revenue = annulées
  const s = await p.evaluate(async () => { unlockRestAudio(); await new Promise(r => setTimeout(r, 200)); let hid = false; Object.defineProperty(document, "hidden", { configurable: true, get: () => hid }); startRest(20, 0); hid = true; document.dispatchEvent(new Event("visibilitychange")); const a = restPlanned && restPlanned.list.length; hid = false; document.dispatchEvent(new Event("visibilitychange")); const b = restPlanned;
    hid = true; restSoundSchedule(1.2); const plan = restPlanned.list.length; hid = false; skipRest(); return [a, b, plan]; });
  ok(s[0] >= 9 && s[1] === null && s[2] >= 7, "fin du repos programmée quand l'écran s'éteint, annulée au retour " + JSON.stringify(s));
  // son réel : niveau à la sortie
  const level = await p.evaluate(async () => { const keep = [restAudioCtx, restOut], o = new OfflineAudioContext(1, 44100 * 3, 44100); restAudioCtx = o; restOut = null; const out = []; for (const [k] of REST_SOUNDS){ if (k === "muet") continue; const c = new OfflineAudioContext(1, 44100 * 4, 44100); restAudioCtx = c; restOut = null; restBeep(k, true); const d = (await c.startRendering()).getChannelData(0); let m = 0; for (const x of d) m = Math.max(m, Math.abs(x)); out.push([k, +m.toFixed(2)]); } [restAudioCtx, restOut] = keep; return out; });
  ok(level.every(([, m]) => m > .25 && m <= 1), "sons plus forts, sans saturer : " + level.map(x => x.join(" ")).join(", "));
  ok(!errors.length, "aucune erreur " + [...new Set(errors)].join(" ; ")); await b.close(); console.log(fails ? fails + " échec(s)" : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
