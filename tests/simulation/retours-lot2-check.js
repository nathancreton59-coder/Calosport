// Retours de testeurs, lot 2 (28 déc.) : calories estimées, heure de fin, mode essai, « Modifier l'accueil », objectif souplesse, fiches lues à voix haute.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/retours-lot2-check.js
// (PART=formulaire|fin|essai|accueil|souplesse|ecouter, SHOTS=dossier pour les images)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api.js");
const SHOTS = process.env.SHOTS;
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const START = JSON.parse(JSON.stringify(db));
const LIB = ["Squat|Jambes", "Développé couché|Pectoraux", "Rowing barre|Dos", "Développé militaire|Épaules", "Course à pied|Cardio", "Leg curl|Jambes", "Tractions|Dos"]
  .map((x, i) => ({ id: `99999999-0000-4000-8000-00000000000${i}`, user_id: null, name: x.split("|")[0], muscle_group: x.split("|")[1] }));

async function open(b, path, { w = 390, h = 844, lang = "fr", theme = "light", mode = "both", profile = {}, seed, local = {} } = {}){
  Object.keys(db).forEach(k => delete db[k]); Object.assign(db, JSON.parse(JSON.stringify(START))); writes.length = 0;
  db.exercise_library = LIB;
  Object.assign(db.profiles[0], { theme_preference: theme, app_mode: mode, flex_goal: null, calorie_goal: 2200, ...profile });
  if (seed) seed(db);
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: w < 800, serviceWorkers: "block", locale: "fr-FR" });
  await ctx.addInitScript(([s, lang, theme, mode, local]) => {
    localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(s)); localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-theme", theme);
    if (!sessionStorage.seen){ sessionStorage.seen = 1; localStorage.setItem("calosport-app-mode", mode); for (const k in local) localStorage.setItem(k, local[k]); }
    window.SAID = []; const S = { speaking: false, speak(u){ SAID.push(u.text); this.speaking = true; }, cancel(){ SAID.push("STOP"); this.speaking = false; }, getVoices: () => [] };
    Object.defineProperty(window, "speechSynthesis", { value: S }); window.SpeechSynthesisUtterance = function(t){ this.text = t; };
  }, [session(3600), lang, theme, mode, local]);
  const p = await ctx.newPage(); p.errs = [];
  p.on("pageerror", e => p.errs.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/Failed to load|net::/.test(m.text())) p.errs.push(m.text()); });
  await p.route(SB + "/**", api); await p.goto(BASE + path); await p.waitForTimeout(1600);
  return p;
}
const end = async (p, n) => { ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${n} rien ne dépasse`); ok(!p.errs.length, `${n} aucune erreur ${p.errs.join(" | ").slice(0, 300)}`); await p.context().close(); };
const shot = (p, n, o) => SHOTS ? p.screenshot({ path: `${SHOTS}/${n}.png`, ...o }) : null;
const set = (p, id, v) => p.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
const val = (p, id) => p.inputValue("#" + id);
const french = /[éèêçà]/;

async function formulaire(b){
  for (const [w, lang, theme] of [[320, "fr", "light"], [390, "en", "dark"]]){
    const p = await open(b, "sport.html", { w, lang, theme }), n = `[formulaire ${w} ${lang}]`;
    await p.evaluate(() => openWorkoutModal()); await p.waitForTimeout(500);
    await p.fill("#w-name", "Cours de danse"); await set(p, "w-time", "18:30"); await set(p, "w-end", "19:45");
    ok(await val(p, "w-duration") === "75", `${n} 18:30 → 19:45 = ${await val(p, "w-duration")} min`);
    await set(p, "w-duration", "50"); ok(await val(p, "w-end") === "19:20", `${n} 50 min → fin ${await val(p, "w-end")}`);
    await set(p, "w-time", "23:30"); ok(await val(p, "w-end") === "00:20" && await val(p, "w-duration") === "50", `${n} début changé : la durée reste, la fin passe minuit`);
    await set(p, "w-end", "23:00"); ok(await val(p, "w-duration") === "1410" && await p.locator("#w-end-hint").innerText() !== "", `${n} fin avant le début : signalé`);
    await set(p, "w-time", "18:00"); await set(p, "w-end", "19:00"); ok(await p.locator("#w-end-hint").textContent() === "", `${n} corrigé : plus de message`);
    await p.click("#w-burn-btn"); await p.waitForTimeout(150);
    ok(await p.inputValue(".burn-type") === "danse", `${n} activité devinée d'après le nom`);
    const nums = await p.locator(".burn-opt b").allInnerTexts();
    ok(nums.map(x => +x.replace(/\D/g, "")).join() === "236,394,536", `${n} danse, 75 kg, 60 min : ${nums.join(" / ")}`);   // MET × 3,5 × 75 / 200 × 60
    ok(await val(p, "w-calories") === "", `${n} rien d'écrit avant le choix`);
    await p.locator(".burn-opt").nth(1).click(); ok(await val(p, "w-calories") === "394" && await p.locator(".burn-opt").nth(1).getAttribute("aria-pressed") === "true", `${n} « Normal » écrit 394`);
    await set(p, "w-end", "18:30"); ok(await val(p, "w-calories") === "197", `${n} durée divisée par deux : l'estimation suit`);
    await p.fill("#w-calories", "300"); await set(p, "w-duration", "60"); ok(await val(p, "w-calories") === "300", `${n} nombre tapé à la main : jamais remplacé`);
    if (lang === "en") ok(!french.test(await p.locator("#w-burn").innerText()), `${n} tout en anglais`);
    await p.locator("#w-burn").scrollIntoViewIfNeeded(); await shot(p, `formulaire-${w}-${theme}`);
    await p.evaluate(() => { document.getElementById("w-completed").checked = true; }); await p.click("#workout-modal-submit"); await p.waitForTimeout(900);
    const r = db.workouts.find(x => x.name === "Cours de danse"); ok(r && r.duration_min === 60 && r.calories_burned === 300 && r.completed, `${n} enregistrée : ${r && r.duration_min} min, ${r && r.calories_burned} kcal`);
    await p.evaluate(id => editWorkout(id), r && r.id); await p.waitForTimeout(700);
    ok(await val(p, "w-end") === await p.evaluate(() => { const [h, m] = document.getElementById("w-time").value.split(":").map(Number), e = h * 60 + m + 60; return String(Math.floor(e / 60) % 24).padStart(2, "0") + ":" + String(e % 60).padStart(2, "0"); }), `${n} rouverte : heure de fin retrouvée`);
    await p.evaluate(() => { closeWorkoutModal(); openWorkoutModal(); }); ok(await val(p, "w-end") === "" && await p.locator("#w-burn").isHidden(), `${n} nouvelle séance : champs vides`);
    await end(p, n);
  }
}
async function fin(b){
  for (const [w, lang] of [[320, "fr"], [390, "en"]]){
    const p = await open(b, "sport.html", { w, lang }), n = `[fin ${w} ${lang}]`;
    await p.evaluate(() => { launchLiveSession(); }); await p.locator('.rd-btn[data-act="skip"]').click();
    await p.waitForTimeout(900);
    await p.evaluate(() => { live.startTime = new Date(Date.now() - 60 * 60000); goToSummary(); }); await p.waitForTimeout(300);
    ok(await val(p, "summary-duration") === "60" && await p.inputValue(".burn-type") === "muscu" && await val(p, "summary-calories") === "276", `${n} musculation, 60 min : ${await val(p, "summary-calories")} kcal proposées`);
    await p.locator(".burn-opt").nth(2).click(); ok(await val(p, "summary-calories") === "394", `${n} « Intense » : 394`);
    await p.fill("#summary-duration", "30"); ok(await val(p, "summary-calories") === "197", `${n} durée corrigée : 197`);
    if (lang === "en") ok(!french.test(await p.locator("#summary-burn").innerText()), `${n} tout en anglais`);
    await p.locator("#summary-burn").scrollIntoViewIfNeeded(); await shot(p, `fin-${w}`);
    await p.locator("#live-footer .live-next-btn").click(); await p.waitForTimeout(800);
    const r = db.workouts[0]; ok(r.completed && r.duration_min === 30 && r.calories_burned === 197, `${n} enregistré : ${r.calories_burned} kcal`);
    await end(p, n);
  }
  // Nutrition : total des séances terminées du jour
  const seed = d => { const t = new Date(); t.setHours(9, 0, 0, 0); d.workouts = [[true, 320, 0], [true, 150, 0], [false, 999, 0], [true, 777, -1]].map(([completed, calories_burned, day], i) => { const x = new Date(t); x.setDate(x.getDate() + day); return { id: "w" + i, user_id: UID, name: "S" + i, completed, calories_burned, scheduled_at: x.toISOString(), created_at: x.toISOString() }; }); };
  let p = await open(b, "calories.html", { seed }); await p.waitForTimeout(500);
  ok(/^470\b/.test(await p.locator("#burned-v").innerText()), `[nutrition] brûlées aujourd'hui : ${await p.locator("#burned-v").innerText()} (320 + 150, ni la séance pas faite ni celle d'hier)`);
  ok(/2.?200/.test(await p.locator("#goal-v").innerText()), "[nutrition] objectif inchangé"); await end(p, "[nutrition]");
  p = await open(b, "calories.html", { seed, mode: "nutrition" }); ok(await p.locator("#burned-v").isHidden(), "[nutrition] compteur de calories seul : pas de « Brûlées »"); await end(p, "[nutrition seule]");
}
async function essai(b){
  const TABLES = ["workouts", "exercises", "workout_sets", "workout_blocks", "readiness_logs", "xp_events"], sent = () => writes.filter(x => TABLES.includes(x.table) || x.method === "RPC" && /award|duo_(invite|add|end)/.test(x.table));
  for (const [w, lang, theme] of [[320, "fr", "light"], [390, "en", "dark"]]){
    const p = await open(b, "sport.html", { w, lang, theme }), n = `[essai ${w} ${lang}]`;
    await p.evaluate(() => { openProgramsOverlay(); renderProgramDetail(0); }); await p.waitForTimeout(300); await shot(p, `programme-${w}-${theme}`);
    ok(await p.locator(".prog-day-add.try").first().isVisible(), `${n} bouton « ${await p.locator(".prog-day-add.try").first().innerText()} »`);
    const before = await p.evaluate(() => currentWorkout && currentWorkout.name); writes.length = 0;
    await p.locator(".prog-day-add.try").first().click(); await p.waitForTimeout(1500);
    ok(await p.locator("#live-overlay.open .trial-badge").isVisible() && await p.evaluate(() => live.exercises.length > 2 && live.exercises[0].loggedSets.length > 1), `${n} la séance démarre, marquée « essai »`);
    if (lang === "en") ok(!french.test(await p.locator(".trial-badge").innerText()), `${n} en anglais`);
    await shot(p, `essai-${w}-${theme}`);
    await p.fill("#set-row-0 .set-weight", "60"); await p.fill("#set-row-0 .set-reps", "8"); await p.locator("#set-row-0 .set-validate").click(); await p.waitForTimeout(700);
    ok(await p.evaluate(() => live.phase === "rest" && live.exercises[0].loggedSets[0].completed), `${n} série validée, le repos démarre`);
    await p.evaluate(() => skipRest()); await p.waitForTimeout(300); await p.evaluate(() => { leAddSet(); skipToNextExercise(); }); await p.waitForTimeout(500);
    await p.evaluate(() => goToSummary()); await p.waitForTimeout(400); await shot(p, `essai-fin-${w}-${theme}`);
    ok(await p.locator("#summary-calories").count() === 0 && await p.locator("#live-footer .live-next-btn").isVisible(), `${n} écran de fin de l'essai`);
    ok(!sent().length, `${n} rien n'est parti au serveur ${JSON.stringify(sent()).slice(0, 160)}`);
    await p.locator("#live-footer .live-next-btn").click(); await p.waitForTimeout(600);
    ok(await p.locator("#workout-modal-overlay.open").count() === 1 && (await val(p, "w-name")).length > 3 && await p.locator(".exo-row").count() > 2 && await val(p, "w-end") !== "", `${n} « Garder » ouvre la séance remplie (${await val(p, "w-name")})`);
    ok(await p.evaluate(() => currentWorkout && currentWorkout.name) === before && !(await p.locator("#live-overlay.open").count()), `${n} la séance du jour est retrouvée`);
    writes.length = 0; await p.click("#workout-modal-submit"); await p.waitForTimeout(1500);
    ok(sent().some(x => x.table === "workouts") && sent().some(x => x.table === "exercises"), `${n} après l'essai, les vraies séances s'enregistrent`);
    await end(p, n);
  }
  // Quitter en route, puis vraie séance ; exercice de cardio
  const p = await open(b, "sport.html");
  await p.evaluate(() => { PROGRAMS.push({ name: "T", short: "T", desc: "", level: "", freq: "", goal: "", days: [{ name: "Cardio", exercises: [[Object.keys(PROGRAM_EXERCISES).find(k => PROGRAM_EXERCISES[k].cardio), 1, 20, 60]] }] }); });
  await p.evaluate(() => trialStart(PROGRAMS[PROGRAMS.length - 1], 0)); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => live.exercises[0].cardio && live.exercises[0].loggedSets[0].duration_sec === 1200), "[essai cardio] 20 minutes prévues");
  await p.locator(".live-close").click(); await p.waitForTimeout(300); await p.locator("dialog[open] .ok").click(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !trialOn() && !document.getElementById("live-overlay").classList.contains("open") && !currentWorkout.trial) && !sent().length, "[essai] quitté en route : rien d'enregistré");
  await p.evaluate(async () => { await supabaseClient.from("workouts").update({ name: "Vraie" }).eq("id", currentWorkout.id); }); ok(db.workouts[0].name === "Vraie", "[essai] enregistrement rétabli");
  await end(p, "[essai quitté]");
}
async function accueil(b){
  for (const [w, lang, theme, mode] of [[320, "fr", "light", "both"], [390, "en", "dark", "sport"], [1280, "fr", "light", "nutrition"]]){
    const p = await open(b, "index.html", { w, lang, theme, mode, profile: { steps_enabled: null, mood_enabled: null } }), n = `[accueil ${w} ${mode}]`;
    await p.locator("#home-edit-btn").click(); await p.waitForTimeout(300);
    const order = () => p.evaluate(() => [...document.querySelectorAll(".home-block")].filter(e => e.getClientRects().length && e.querySelector(".he-bar")).map(e => e.dataset.block).join());
    const o1 = (await order()).split(",");
    const want = { both: "reminders,week,today,workout,water,sleep,steps,mood,flex", sport: "reminders,week,workout,sleep,steps,mood,flex", nutrition: "reminders,week,today,water,sleep,steps,mood" }[mode];
    ok(o1.join() === want, `${n} blocs proposés : ${o1.join(", ")}`);
    await shot(p, `accueil-${w}-${theme}`);
    if (lang === "en") ok(!french.test(await p.locator("#home-edit-bar").innerText() + await p.locator("#home-blocks").innerText()), `${n} tout en anglais`);
    const bar = k => p.locator(`[data-block="${k}"] > .he-bar`);
    await bar("sleep").locator('[data-a="up"]').click(); await p.waitForTimeout(150); let o2 = (await order()).split(",");
    ok(o2.indexOf("sleep") === o1.indexOf("sleep") - 1, `${n} Sommeil monte d'un cran`);
    ok(await p.evaluate(() => document.activeElement.closest(".home-block")?.dataset.block) === "sleep", `${n} on reste sur la flèche`);
    await p.keyboard.press("Enter"); await p.waitForTimeout(150); o2 = (await order()).split(","); ok(o2.indexOf("sleep") === o1.indexOf("sleep") - 2, `${n} encore une fois au clavier`);
    await bar("week").locator("input").evaluate(e => e.click()); await p.waitForTimeout(150); ok(await bar("week").evaluate(e => e.classList.contains("off")), `${n} « Ta semaine » coupée, toujours dans la liste`);
    await bar("steps").locator("input").evaluate(e => e.click()); await p.waitForTimeout(400); ok(db.profiles[0].steps_enabled === true, `${n} nombre de pas ajouté`);
    if (mode !== "nutrition"){ await bar("flex").locator("input").evaluate(e => e.click()); await p.waitForTimeout(400); ok(db.profiles[0].flex_goal === 2, `${n} souplesse ajoutée : 2 par semaine`); }
    await p.locator("#home-edit-bar button").click(); await p.waitForTimeout(400);
    const seen = k => p.locator(`[data-block="${k}"]`).isVisible();
    ok(!(await p.locator(".he-bar").count()) && !(await seen("week")) && await seen("steps") && await seen("flex") === (mode !== "nutrition"), `${n} terminé : l'accueil suit`);
    await p.reload(); await p.waitForTimeout(1800);
    ok(!(await seen("week")) && await seen("steps") && await p.evaluate(() => { const l = [...document.querySelectorAll(".home-block")].map(e => e.dataset.block); return l.indexOf("sleep") < l.indexOf("water"); }) , `${n} gardé après rechargement`);
    await end(p, n);
  }
  // Humeur : l'accord est demandé la première fois
  const p = await open(b, "index.html", { profile: { mood_enabled: null, mood_consent_at: null } });
  await p.evaluate(() => homeEdit(true)); await p.waitForTimeout(200);
  await p.locator('[data-block="mood"] > .he-bar input').evaluate(e => e.click()); await p.waitForTimeout(400);
  ok(await p.locator("dialog[open]").count() === 1, "[accueil humeur] accord demandé"); await p.locator("dialog[open] button:not(.ok)").click(); await p.waitForTimeout(400);
  ok(!db.profiles[0].mood_consent_at && !(await p.locator('[data-block="mood"] > .he-bar input').isChecked()), "[accueil humeur] refusé : reste coupée");
  await p.keyboard.press("Escape"); ok(!(await p.locator(".he-bar").count()), "[accueil] Échap termine"); await end(p, "[accueil humeur]");
}
async function souplesse(b){
  const monday = new Date(); monday.setHours(12); monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7); const old = new Date(monday); old.setDate(old.getDate() - 1);
  const key = d => d.toLocaleDateString("sv"), log = JSON.stringify([{ d: key(old), r: "dos" }, { d: key(monday), r: "bas" }]);
  let p = await open(b, "index.html", { w: 320, profile: { flex_goal: 3 }, local: { ["calosport-mobility-" + UID]: log } });
  ok(await p.locator("#flex-total").innerText() === "1 / 3" && /Encore 2/.test(await p.locator("#flex-state").innerText()), `[souplesse] carte : ${await p.locator("#flex-total").innerText()} (celle de la semaine passée ne compte pas)`);
  if (SHOTS) await p.locator("#block-flex").screenshot({ path: SHOTS + "/souplesse.png" });
  await p.locator("#block-flex button").click(); await p.waitForTimeout(200); await p.locator("dialog[open] input").fill("9"); await p.locator("dialog[open] .ok").click(); await p.waitForTimeout(300);
  ok(db.profiles[0].flex_goal === 3, "[souplesse] 9 par semaine refusé"); await p.locator("dialog[open] .ok").click();
  await p.locator("#block-flex button").click(); await p.waitForTimeout(200); await p.locator("dialog[open] input").fill("1"); await p.locator("dialog[open] .ok").click(); await p.waitForTimeout(400);
  ok(db.profiles[0].flex_goal === 1 && /atteint/.test(await p.locator("#flex-state").innerText()), "[souplesse] objectif changé : atteint");
  await p.locator(".flex-go").click(); await p.waitForTimeout(2200); ok(await p.locator("#mob-overlay.open .flex-line").count() === 1, "[souplesse] « Faire une routine » ouvre les étirements"); await end(p, "[souplesse]");
  p = await open(b, "onboarding.html", { profile: { onboarding_completed: false } });
  await p.fill("#weight", "60"); await p.fill("#height", "165"); await p.fill("#age", "24"); await p.locator('.flex-pill[data-n="2"]').click();
  if (SHOTS) await p.locator(".card:has(.flex-pill)").screenshot({ path: SHOTS + "/inscription-souplesse.png" });
  await p.click("#submit-btn"); await p.waitForTimeout(900); ok(db.profiles[0].onboarding_completed && db.profiles[0].flex_goal === 2, "[inscription] objectif souplesse enregistré"); await end(p, "[inscription]");
  p = await open(b, "settings.html", { lang: "en", profile: { flex_goal: 0 } }); await p.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; }));
  await p.locator('.home-block-row[data-key="flex"] .slider').click(); await p.waitForTimeout(400); ok(db.profiles[0].flex_goal === 2 && !french.test(await p.locator('.home-block-row[data-key="flex"]').innerText()), "[réglages] interrupteur souplesse, en anglais"); await end(p, "[réglages]");
  // Base sans la colonne : rien ne s'affiche, rien ne casse
  p = await open(b, "index.html", { seed: d => { delete d.profiles[0].flex_goal; } }); await p.evaluate(() => homeEdit(true)); ok(!(await p.locator('[data-block="flex"] > .he-bar').count()), "[sans la colonne] souplesse pas proposée"); await end(p, "[sans la colonne]");
}
async function ecouter(b){
  for (const lang of ["fr", "en"]){
    const p = await open(b, "sport.html", { lang, w: 320 }), n = `[écouter ${lang}]`;
    await p.evaluate(() => openGuide("Squat")); await p.waitForTimeout(900); await shot(p, "ecouter-" + lang);
    const btn = p.locator(".eg-listen"); await btn.click(); await p.waitForTimeout(300);
    const said = await p.evaluate(() => SAID.filter(x => x !== "STOP" && x)); ok(said.length > 6 && said.every(x => x.length < 260) && (lang === "fr" ? /Squat/.test(said[0]) : !french.test(said.join())), `${n} ${said.length} phrases lues`);
    ok(/Arrêter|Stop/.test(await btn.innerText()), `${n} bouton « ${await btn.innerText()} »`);
    await btn.click(); ok(await p.evaluate(() => SAID[SAID.length - 1] === "STOP") && /Écouter|Listen/.test(await btn.innerText()), `${n} arrêt`);
    await btn.click(); await p.locator(".eg-close").click(); await p.waitForTimeout(200); ok(await p.evaluate(() => !speechSynthesis.speaking), `${n} fermer coupe la voix`); await end(p, n);
  }
}
(async () => {
  const b = await chromium.launch(), parts = { formulaire, fin, essai, accueil, souplesse, ecouter };
  for (const [k, f] of Object.entries(parts)) if (!process.env.PART || process.env.PART === k) await f(b).catch(e => ok(false, `${k} : ${e.message.slice(0, 400)}`));
  await b.close(); console.log(fails ? fails + " échec(s)" : "Tout est bon."); process.exit(fails ? 1 : 0);
})();
