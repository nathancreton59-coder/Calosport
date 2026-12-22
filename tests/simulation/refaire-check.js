// Test de « Refaire cette séance » (chantier 65, redo-workout.js) : vrai code, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/refaire-check.js [scénario]
// Chaque scénario tourne dans son propre processus (sa propre base). SHOT_DIR=… pour des captures.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const { BASE, SB, UID, db, writes, api, session } = require("./fake-api");

let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const at = (days, h = 18, m = 30) => { const d = new Date(); d.setHours(h, m, 0, 0); d.setDate(d.getDate() + days); return d; };
const key = d => { d = new Date(d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
let seq = 0; const uid = () => `aaaaaaaa-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const LIB = { "Développé couché": "Pectoraux", "Rowing barre": "Dos", "Curl haltères": "Biceps", "Squat": "Jambes", "Tractions": "Dos", "Tapis de course": "Cardio" };
function reset(){
  for (const t of ["workouts", "exercises", "workout_sets", "workout_blocks", "pain_reports"]) db[t] = [];
  db.exercise_library = Object.entries(LIB).map(([name, muscle_group]) => ({ id: uid(), user_id: null, name, muscle_group }));
  db.profiles[0].pause_periods = [];
}
// exos : [nom, séries [[kg, reps, options]], options d'exercice]
function add(name, days, exos, o = {}){
  const { blocks = [], ...rest } = o, wid = uid();
  const w = { id: wid, user_id: UID, name, workout_type: "Force", duration_min: 45, calories_burned: 300, scheduled_at: at(days).toISOString(), created_at: at(days).toISOString(), completed: true, is_deload: false, notes: "privé", ...rest };
  db.workouts.push(w);
  const bl = blocks.map((b, i) => { const r = { id: uid(), workout_id: wid, block_type: "superset", rounds: 3, rest_between_rounds: 75, position: i, ...b }; db.workout_blocks.push(r); return r; });
  exos.forEach(([n, sets, eo = {}], i) => {
    const { block, ...er } = eo, lib = db.exercise_library.find(l => l.name === n);
    const e = { id: uid(), workout_id: wid, name: n, sets: sets.length, reps: (sets[0] || [])[1] ?? null, rest_seconds: 100 + i, position: i, done: false, exercise_library_id: lib ? lib.id : null, block_id: block == null ? null : bl[block].id, block_order: block == null ? null : i, ...er };
    db.exercises.push(e);
    const n0 = { w: 0, e: 0 };
    sets.forEach(([kg, reps, so = {}]) => db.workout_sets.push({ id: uid(), exercise_id: e.id, set_number: ++n0[so.is_warmup ? "e" : "w"], weight_kg: kg, reps, rpe: 8, is_warmup: false, no_rest_before: false, distance_km: null, duration_sec: null, completed: w.completed, completed_at: w.completed ? w.scheduled_at : null, ...so }));
  });
  return w;
}
const times = (n, kg, reps) => Array.from({ length: n }, () => [kg, reps]);
const made = () => db.workouts.filter(w => !w.completed);
const full = w => ({ ...w, exos: db.exercises.filter(e => e.workout_id === w.id).sort((a, b) => a.position - b.position)
  .map(e => ({ ...e, s: db.workout_sets.filter(s => s.exercise_id === e.id).sort((a, b) => b.is_warmup - a.is_warmup || a.set_number - b.set_number) })), blocks: db.workout_blocks.filter(b => b.workout_id === w.id) });
const sets = e => e.s.map(s => `${s.is_warmup ? "e" : ""}${s.no_rest_before ? "d" : ""}${s.weight_kg ?? "-"}x${s.reps ?? "-"}`).join(" ");
const snap = w => JSON.stringify(full(w));

let failOn = null; const posts = [];
async function route(r){
  const req = r.request(), u = new URL(req.url()), t = u.pathname.split("/").pop(), o = u.searchParams.get("order") || "";
  if (db[t] && o){ const l = o.split(",").map(x => x.split(".")); db[t].sort((a, b) => { for (const [c, dir] of l){ const x = a[c] ?? "", y = b[c] ?? ""; if (x !== y) return (x < y ? -1 : 1) * (dir === "desc" ? -1 : 1); } return 0; }); }
  if (req.method() === "POST" && !u.pathname.includes("/rpc/")){
    if (failOn === t) return r.fulfill({ status: 400, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"message":"refusé"}' });
    const body = JSON.parse(req.postData() || "[]");
    if (Array.isArray(body) && new Set(body.map(x => Object.keys(x).sort().join())).size > 1) ok(false, "colonnes différentes dans un même envoi : " + t);
    posts.push(t);
  }
  if (req.method() === "DELETE" && t === "workouts"){ // cascade de la base
    const id = u.searchParams.get("id").slice(3), ex = db.exercises.filter(e => e.workout_id === id).map(e => e.id);
    db.workout_sets = db.workout_sets.filter(s => !ex.includes(s.exercise_id)); db.exercises = db.exercises.filter(e => e.workout_id !== id); db.workout_blocks = db.workout_blocks.filter(b => b.workout_id !== id);
  }
  return api(r);
}
let browser; const errors = [];
async function open(lang = "fr", opts = {}){
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US", serviceWorkers: opts.sw ? "allow" : "block" });
  await ctx.route(SB + "/**", route);
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  await ctx.addInitScript(([k, s, l, th, extra]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th); Object.entries(extra).forEach(([a, b]) => localStorage.setItem(a, b)); },
    ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang, opts.theme || "light", opts.ls || {}]);
  db.profiles[0].theme_preference = opts.theme || "light";
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::|Refaire une séance|Hors ligne|Historique exercice/.test(m.text())) errors.push(m.text()); });
  return page;
}
const idle = page => page.waitForLoadState("networkidle").then(() => page.waitForTimeout(400));
const go = async (page, p) => { await page.goto(BASE + p); await idle(page); };
const dlg = page => page.locator("dialog.rs-dialog");
const text = async loc => (await loc.innerText()).replace(/\s+/g, " ").trim();
const redo = async (page, w) => { await go(page, "sport.html?refaire=" + w.id); await dlg(page).locator(".rs-chip").first().waitFor({ timeout: 10000 }); };
const pick = async (page, days) => { if (days < 2) return dlg(page).locator(".rs-chip").nth(days).click(); await dlg(page).locator("[data-day=pick]").click(); await dlg(page).locator("input[type=date]").fill(key(at(days))); };
const confirm = async page => { await dlg(page).locator("[data-a=go]").click(); await page.locator(".rs-toast").waitFor({ timeout: 10000 }); await idle(page); };
const shot = async (page, n) => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${n}.png` }); };
const fits = async (page, what) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll("dialog.rs-dialog")].every(d => d.scrollWidth <= d.clientWidth + 1)), what + " : pas de débordement à 390 px");

const scenarios = {
  // Structure copiée à l'identique, charges du moment, originale intacte
  async copie(){
    reset();
    const old = add("Haut du corps", -200, [
      ["Développé couché", [[30, 10, { is_warmup: true }], ...times(3, 60, 10), [45, 8, { no_rest_before: true }]]],
      ["Rowing barre", times(4, 50, 8), { block: 0 }], ["Curl haltères", times(4, 10, 12), { block: 0 }],
      ["Tapis de course", [[null, null, { duration_sec: 1200, distance_km: 3.5 }]]], ["Tractions", times(3, null, 6)],
      ["Presse <b>perso</b>", times(3, 100, 10)], ["Squat", [], { sets: 5, reps: 5 }]], { blocks: [{ rounds: 4 }] });
    add("Récente", -3, [["Développé couché", times(3, 80, 10)], ["Rowing barre", times(4, 70, 12)], ["Curl haltères", times(4, 14, 9)], ["Tractions", times(3, null, 8)]]);
    const before = snap(old), page = await open();
    await redo(page, old);
    ok(await dlg(page).locator("[data-a=go]").isDisabled(), "aucun jour choisi : bouton inactif");
    await pick(page, 5);
    const txt = await text(dlg(page));
    ok(/80 kg/.test(txt) && /à l'époque : 60 kg/.test(txt), "fenêtre : charge du jour et celle de l'époque");
    ok(/Plus dans ta bibliothèque.*Presse <b>perso<\/b>/.test(txt), "exercice hors bibliothèque : signalé, nom protégé");
    ok(/Pas fait depuis plus de 6 semaines : Presse/.test(txt), "pas d'historique récent : signalé");
    ok(/20 min · 3,5 km/.test(txt), "cardio affiché");
    await fits(page, "fenêtre"); await shot(page, "copie");
    ok(await dlg(page).locator("button, input").evaluateAll(l => l.filter(b => b.offsetHeight).every(b => b.offsetHeight >= 44)), "zones de toucher ≥ 44 px");
    await confirm(page);
    ok(made().length === 1, "une seule séance créée");
    const n = full(made()[0]), e = n.exos;
    ok(+new Date(n.scheduled_at) === +at(5) && !n.completed && !n.is_deload && !n.notes, "à J+5, même heure, pas terminée, note non copiée");
    ok(n.name === "Haut du corps" && n.duration_min === 45 && n.workout_type === "Force", "nom, durée, type gardés");
    ok(e.map(x => x.name).join() === full(old).exos.map(x => x.name).join(), "mêmes exercices, même ordre");
    ok(sets(e[0]) === "e40x10 80x10 80x10 80x10 d60x8", "charge du jour, échauffement et dropset au même écart (" + sets(e[0]) + ")");
    ok(sets(e[1]) === "72.5x8 72.5x8 72.5x8 72.5x8", "progression : 4 × 12 atteints → charge augmentée (" + sets(e[1]) + ")");
    ok(e[2].s.length === 4 && e[2].s.every(s => s.weight_kg === 14 && s.reps <= 10), "même fourchette : reps tenables à la charge du jour (" + sets(e[2]) + ")");
    ok(e[3].s.length === 1 && e[3].s[0].duration_sec === 1200 && e[3].s[0].distance_km === 3.5 && e[3].s[0].weight_kg == null, "cardio : durée et distance gardées");
    ok(sets(e[4]) === "-x6 -x6 -x6", "poids du corps (" + sets(e[4]) + ")");
    ok(sets(e[5]) === "-x10 -x10 -x10" && e[5].exercise_library_id == null, "hors bibliothèque : gardé, sans la charge de l'époque (" + sets(e[5]) + ")");
    ok(sets(e[6]) === "-x5 -x5 -x5 -x5 -x5", "exercice sans série notée : 5 séries de 5");
    ok(n.blocks.length === 1 && n.blocks[0].rounds === 4 && n.blocks[0].rest_between_rounds === 75 && n.blocks[0].id !== old.id && e[1].block_id === n.blocks[0].id && e[2].block_id === n.blocks[0].id && e[1].block_order < e[2].block_order && !e[0].block_id, "superset recréé");
    ok(e.every((x, i) => x.rest_seconds === 100 + i) && e.flatMap(x => x.s).every(s => !s.completed && !s.completed_at && s.rpe == null), "repos gardés, séries à faire");
    ok(snap(old) === before, "originale inchangée");
    ok(posts.filter(t => /workout|exercises/.test(t)).join() === "workouts,workout_blocks,exercises,workout_sets", "4 envois dans l'ordre");
  },

  // Autre fourchette de reps, décharge, dernière séance décharge ignorée, séance commencée aussitôt
  async charges(){
    reset();
    const long = add("Séries longues", -90, [["Développé couché", times(3, 40, 15)]]), heavy = add("Lourd", -80, [["Rowing barre", times(3, 90, 5)]]);
    add("R", -4, [["Développé couché", times(3, 100, 5)], ["Rowing barre", times(3, 60, 10)]]);
    add("D", -1, [["Développé couché", times(2, 70, 5)]], { is_deload: true });
    let page = await open(); await redo(page, long); await pick(page, 1); await confirm(page);
    const a = full(made()[0]).exos[0];
    ok(a.s.every(s => s.reps === 15) && a.s[0].weight_kg > 50 && a.s[0].weight_kg < 75, "séries plus longues : reps gardées, charge baissée (" + sets(a) + ")");
    await redo(page, heavy); await pick(page, 2); await confirm(page);
    ok(sets(full(made().find(w => w.name === "Lourd")).exos[0]) === "60x5 60x5 60x5", "séries plus courtes : jamais plus lourd que le conseil");
    // Décharge : seulement si le jour choisi tombe dedans
    reset();
    const src = add("Push", -3, [["Développé couché", times(5, 100, 8), { block: 0 }], ["Curl haltères", times(5, 20, 8), { block: 0 }]], { blocks: [{ rounds: 5 }] });
    page = await open("fr", { ls: { ["calosport-deload-" + UID]: JSON.stringify({ start: key(at(-1)), end: key(at(4)) }) } });
    await redo(page, src); await pick(page, 1);
    ok(/Semaine de décharge ce jour-là/.test(await text(dlg(page))) && /3 × 8 · 90 kg/.test(await text(dlg(page))), "décharge : signalée, 3 séries à 90 kg");
    await shot(page, "decharge"); await confirm(page);
    let w = full(made()[0]);
    ok(w.is_deload && w.blocks[0].rounds === 3 && w.exos.every(e => e.s.length === 3), "décharge : séance marquée, tours du superset ajustés");
    await redo(page, src); await pick(page, 6); 
    ok(!/décharge/.test(await text(dlg(page))), "après la décharge : pas allégée"); await confirm(page);
    w = full(made().find(x => !x.is_deload)); ok(w.exos[0].s.length === 5 && w.exos[0].s[0].weight_kg === 100, "après la décharge : 5 séries à 100 kg");
  },

  // Jour déjà pris, pause, douleur, heure, un clic
  async jours(){
    reset();
    const src = add("Push du " + at(-3).toLocaleDateString("fr-FR"), -3, [["Développé couché", times(3, 60, 8)]]); add("Dos <i>", 1, [["Tractions", times(3, null, 8)]], { completed: false });
    const empty = add("Vide", -2, []);
    db.pain_reports = [{ id: uid(), user_id: UID, zone: "Pectoraux", intensity: 1, start_date: key(at(-1)), end_date: key(at(2)) }];
    db.profiles[0].pause_periods = [{ start: key(at(3)), end: key(at(5)) }];
    const page = await open(); await go(page, "sport.html");
    const zone = await page.evaluate(() => PAIN_ZONES.find(z => z.groups.includes("Pectoraux")).zone); db.pain_reports[0].zone = zone;
    await redo(page, src); await pick(page, 1);
    let x = await text(dlg(page));
    ok(/déjà une séance ce jour-là : « Dos <i> »/.test(x) && !(await dlg(page).locator("[data-a=go]").isDisabled()), "jour pris : dit, sans bloquer");
    ok(/signalé une douleur/.test(x) && /Développé couché/.test(x), "douleur : exercice signalé"); ok(/date écrite dans le nom/.test(x), "date dans le nom : signalée");
    await shot(page, "jour-pris");
    await pick(page, 4); x = await text(dlg(page));
    ok(/en pause ce jour-là/.test(x) && !/signalé une douleur/.test(x), "pause signalée ; douleur finie d'ici là : rien");
    await dlg(page).locator("input[type=date]").fill(key(at(-1))); ok(await dlg(page).locator("[data-a=go]").isDisabled(), "date passée refusée");
    await pick(page, 4); await dlg(page).locator("input[type=time]").fill("07:15"); await confirm(page);
    ok(made().some(w => +new Date(w.scheduled_at) === +at(4, 7, 15)), "heure choisie");
    await page.locator(".history-item").first().waitFor();
    await redo(page, empty); ok(/Aucun exercice n'est noté/.test(await text(dlg(page))), "séance sans exercice : dit"); await dlg(page).locator("[data-a=no]").click();
    // un clic
    let n = made().length;
    await page.locator(".repeat-chip", { hasText: "Push" }).click(); await dlg(page).locator(".rs-chip").first().waitFor();
    ok(await dlg(page).locator(".rs-chip").first().getAttribute("aria-pressed") === "true" && made().length === n, "en un clic avec une douleur : fenêtre d'abord, aujourd'hui choisi");
    db.pain_reports = []; await go(page, "sport.html");
    await page.locator(".repeat-chip", { hasText: "Push" }).click(); await page.locator(".rs-toast").waitFor(); await idle(page);
    ok(made().length === n + 1 && /Push/.test(await text(page.locator(".workout-hero"))), "en un clic : séance du jour créée et affichée");
    // depuis le détail, deux séances le même jour : la nouvelle est affichée
    await page.evaluate(id => viewWorkoutDetail(id), src.id); await page.getByText("🔁 Refaire cette séance").waitFor(); await shot(page, "detail");
    await page.getByText("🔁 Refaire cette séance").click(); await dlg(page).locator(".rs-chip").first().click(); await confirm(page);
    ok(made().length === n + 2 && !(await page.locator("#detail-overlay.open").count()), "depuis le détail : créée, détail refermé");
    await page.locator(".start-btn").click(); await page.waitForTimeout(1500);
    if (await page.locator("#live-overlay.open").count() === 0) await page.getByText("Passer", { exact: true }).first().click();
    await page.locator("#live-overlay.open").waitFor();
    ok(await page.evaluate(() => live.exercises[0].loggedSets.length === 3 && live.exercises[0].loggedSets[0].weight_kg === 60), "elle se lance avec ses séries");
    // Calendrier
    await go(page, "calendar.html"); await page.evaluate(k => { const [y, m] = k.split("-").map(Number); viewYear = y; viewMonth = m - 1; return loadMonth(); }, key(at(-3)));
    await page.evaluate(k => { const [y, m, d] = k.split("-").map(Number); openDayModal(k, y, m - 1, d); }, key(at(-3)));
    await fits(page, "calendrier"); await shot(page, "calendrier");
    await page.getByText("🔁 Refaire cette séance").click(); await dlg(page).locator(".rs-chip").first().waitFor({ timeout: 10000 });
    ok(/Push du/.test(await text(dlg(page))) && !/refaire/.test(page.url()), "depuis le calendrier : fenêtre ouverte sur Sport");
  },

  // Refus du serveur à chaque étape : rien ne reste ; ids d'une autre personne refusés
  async panne(){
    reset();
    const src = add("Push", -3, [["Développé couché", times(3, 60, 8), { block: 0 }], ["Tractions", times(3, null, 8), { block: 0 }]], { blocks: [{}] });
    const other = add("Autrui", -3, [["Squat", times(3, 60, 8)]], { user_id: uid() });
    const before = JSON.stringify([db.workouts, db.exercises, db.workout_sets, db.workout_blocks].map(l => l.length)), page = await open();
    for (const t of ["workouts", "workout_blocks", "exercises", "workout_sets"]){
      failOn = null; await redo(page, src); await pick(page, 1); failOn = t;
      await dlg(page).locator("[data-a=go]").click(); await page.locator(".app-dialog").waitFor({ timeout: 10000 });
      ok(/rien n'a été ajouté/.test(await text(page.locator(".app-dialog"))) && JSON.stringify([db.workouts, db.exercises, db.workout_sets, db.workout_blocks].map(l => l.length)) === before, "refus sur " + t + " : rien n'est resté, message clair");
      ok(!(await page.locator(".undo-bar:not(.off)").count()) && await page.evaluate(async () => !(await offlineUndo.stashed()).length && !(await offlinePendingCount())), "  … ni bandeau ni envoi en attente");
    }
    failOn = null; await go(page, "sport.html?refaire=" + other.id); await page.locator(".app-dialog").waitFor(); ok(true, "séance d'une autre personne : refusée");
  },

  // Sans réseau : source en copie, charges en copie, affichage, séance lancée, un seul envoi ; puis refus tardif
  async horsligne(){
    reset();
    const src = add("Push", -1, [["Développé couché", times(3, 60, 8), { block: 0 }], ["Tractions", times(3, null, 8), { block: 0 }]], { blocks: [{}] });
    const never = add("Ancienne", -300, [["Squat", times(3, 60, 8)]]); for (let i = 0; i < 6; i++) add("Autre " + i, -10 - i, [["Squat", times(3, 60, 8)]]);
    const page = await open("fr", { sw: true }), ctx = page.context();
    await go(page, "sport.html"); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(3000); await go(page, "sport.html"); await page.waitForTimeout(1500);
    await ctx.setOffline(true); posts.length = 0;
    const load = async p => { await page.goto(BASE + p); await page.waitForTimeout(2500); };
    await load("sport.html?refaire=" + never.id); await page.locator(".app-dialog").waitFor({ timeout: 15000 });
    ok(/seules tes dernières séances/.test(await text(page.locator(".app-dialog"))), "jamais ouverte : message clair");
    await load("sport.html"); await page.locator(".repeat-chip", { hasText: "Push" }).click();
    await page.locator(".rs-toast").waitFor({ timeout: 20000 });
    ok(/dès le retour du réseau/.test(await text(page.locator(".rs-toast"))), "message hors ligne"); await page.waitForTimeout(2500);
    ok(/Push/.test(await text(page.locator(".workout-hero"))) && await page.locator("#exo-list .exo-item").count() === 2, "hors ligne : séance du jour affichée avec ses exercices");
    await load("sport.html"); ok(await page.locator("#exo-list .exo-item").count() === 2, "… aussi après rechargement");
    await page.locator(".start-btn").click(); await page.waitForTimeout(2000);
    if (await page.locator("#live-overlay.open").count() === 0) await page.getByText("Passer", { exact: true }).first().click();
    await page.locator("#live-overlay.open").waitFor({ timeout: 20000 });
    ok(await page.evaluate(() => live.exercises.length === 2 && live.exercises[0].loggedSets.length === 3 && live.exercises[0].loggedSets[0].weight_kg === 60 && !!live.exercises[0].blockId), "… et se lance avec séries, charges et superset");
    ok(!made().length, "rien envoyé");
    await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event("online")));
    for (let i = 0; i < 40 && await page.evaluate(() => offlinePendingCount()); i++) await page.waitForTimeout(250);
    ok(made().length === 1 && full(made()[0]).exos.length === 2 && full(made()[0]).blocks.length === 1 && full(made()[0]).exos[0].s.length === 3, "retour du réseau : séance complète, une seule fois");
    // Refusée plus tard : proposition de réessayer ou d'abandonner, rien à moitié
    await go(page, "sport.html"); await page.waitForTimeout(1500); await ctx.setOffline(true); const n = made().length;
    await page.locator(".history-duplicate[title*=Refaire]").first().click({ timeout: 5000 }).catch(() => page.evaluate(id => { rdOpen(id); }, src.id));
    await pick(page, 3); await dlg(page).locator("[data-a=go]").click(); await page.locator(".rs-toast").waitFor({ timeout: 10000 }); await page.waitForTimeout(1500);
    failOn = "exercises"; await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.getByText("n'a pas été créée en entier").waitFor({ timeout: 15000 }); await shot(page, "refus-tardif");
    failOn = null; await page.locator(".undo-btn").click(); await page.getByText("ta séance est prévue").waitFor({ timeout: 10000 });
    await page.waitForTimeout(800);
    ok(made().length === n + 1 && made().every(w => full(w).exos.length === 2 && full(w).exos.every(e => e.s.length === 3)), "refus tardif puis « Réessayer » : séance complète");
  },

  async anglais(){
    reset();
    const src = add("Upper", -3, [["Développé couché", [[30, 10, { is_warmup: true }], ...times(3, 60, 12)]], ["Tapis de course", [[null, null, { duration_sec: 600 }]]], ["Inconnu", times(3, 20, 10)]]);
    add("Old", -100, [["Squat", times(3, 50, 10)]]); add("Legs", 1, [["Squat", times(3, 50, 10)]], { completed: false });
    db.profiles[0].weight_unit = "lb"; db.profiles[0].pause_periods = [{ start: key(at(1)), end: key(at(2)) }];
    const page = await open("en", { theme: "dark" }); await redo(page, src); await pick(page, 1);
    const x = await text(dlg(page));
    ok(!/séance|séries|charge\b|jour\b|Heure|Refaire|Prévoir|époque|Annuler|pause ce/i.test(x), "[en] fenêtre : " + x); ok(/lb/.test(x), "[en] livres");
    await fits(page, "[en] fenêtre"); await shot(page, "en-sombre"); await confirm(page);
    ok(full(made().find(w => w.name === "Upper")).exos[0].s.length === 4, "[en] créée");
  },
};

(async () => {
  const one = process.argv[2];
  if (!one){ // tous les scénarios, 3 à la fois
    const names = Object.keys(scenarios); let bad = 0, total = 0;
    const next = async () => { for (let n; (n = names.shift());) await new Promise(res => {
      const p = spawn(process.execPath, [__filename, n]); let out = "";
      p.stdout.on("data", x => out += x); p.stderr.on("data", x => out += x);
      p.on("close", code => { console.log(`--- ${n}\n${out.trim()}`); total += (out.match(/^OK /gm) || []).length; if (code) bad++; res(); });
    }); };
    await Promise.all([next(), next(), next()]);
    console.log(bad ? `\n${bad} scénario(s) en échec` : `\nTout est OK (${total} contrôles)`);
    process.exit(bad ? 1 : 0);
  }
  browser = await chromium.launch();
  try { await scenarios[one](); } catch (e){ ok(false, "arrêt : " + e.message.split("\n").slice(0, 4).join(" ")); }
  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + [...new Set(errors)].slice(0, 4).join(" | ") : ""));
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
