// Test de « Machine occupée ? » (chantier 58, machine-busy.js) : vrai code, fausse API Supabase.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/machine-occupee-check.js
// Chaque scénario tourne dans son propre processus (sa propre base), quatre à la fois. SHOT_DIR=… pour des captures.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const { BASE, SB, UID, today, db, writes, RPC, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const id = (p, n) => `${String(p).repeat(8)}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WID = id("a", 1), BLK = id("c", 1), KEY = "calosport-live-order-" + UID;
const NAMES = { A: "Presse à cuisses", B: "Leg curl", C: "Mollets debout", D: "Gainage", X: "Pompes", Y: "Rowing" };
// spec : "A B [X Y] C", les crochets = un superset. 3 séries de 10 à 50 kg par exercice, déjà préparées.
function setup(spec, sets = 3){
  let n = 0, inB = false, bo = 0;
  db.workouts = [{ id: WID, user_id: UID, name: "Jambes", workout_type: "Force", scheduled_at: today.toISOString(), completed: false, created_at: today.toISOString(), is_deload: false }];
  db.exercises = []; db.workout_sets = [];
  db.workout_blocks = /\[/.test(spec) ? [{ id: BLK, workout_id: WID, block_type: "superset", rounds: sets, rest_between_rounds: 60, position: 0 }] : [];
  for (const tok of spec.replace(/[\[\]]/g, " $& ").trim().split(/\s+/)){
    if (tok === "["){ inB = true; bo = 0; continue; } if (tok === "]"){ inB = false; continue; }
    const ex = { id: id("b", ++n), workout_id: WID, name: NAMES[tok], sets, reps: 10, rest_seconds: 60, position: n - 1, exercise_library_id: null, block_id: inB ? BLK : null, block_order: inB ? bo++ : null };
    db.exercises.push(ex);
    for (let i = 1; i <= sets; i++) db.workout_sets.push({ id: id("d", n * 100 + i), exercise_id: ex.id, set_number: i, weight_kg: 50, reps: 10, completed: false, is_warmup: false });
  }
}
db.exercise_library = [["Presse à cuisses", 1], ["Leg curl", 2], ["Squat", 3], ["Fentes", 4], ["Hack squat", 5]].map(([name, n]) => ({ id: id("e", n), user_id: null, name, muscle_group: "Jambes" }));

async function scenario(num){
  const b = await chromium.launch(); const errors = [];
  let shotN = 0;
  async function open(lang = "fr", theme = "light"){
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOT_DIR ? 2 : 1, hasTouch: true, serviceWorkers: "block", locale: lang === "fr" ? "fr-FR" : "en-US" });
    db.profiles[0].theme_preference = theme;
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? api(r) : r.abort());
    await ctx.addInitScript(([k, s, l, th]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th); },
      ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang, theme]);
    const p = await ctx.newPage(); p.on("pageerror", e => errors.push(e.message)); p.ctx = ctx;
    return p;
  }
  const launch = async p => { await p.goto(BASE + "sport.html"); await p.waitForLoadState("networkidle"); await p.waitForFunction(() => typeof currentWorkout !== "undefined" && currentWorkout);
    await relaunch(p); };
  const relaunch = async p => { await p.evaluate(() => { window.readinessAsk = async () => null; return launchLiveSession(); }); await p.waitForTimeout(200); };
  const L = Object.entries(NAMES), letter = n => (L.find(([, v]) => v === n) || [n])[0];
  const st = async p => { const s = await p.evaluate(() => ({ o: live.exercises.map(e => e.name), c: live.exercises[live.currentExoIndex].name, n: live.phase === "rest" ? live.exercises[live.nextExoIdx].name : null, ph: live.phase }));
    return s.o.map(letter).join("") + ":" + letter(s.c) + (s.n ? ">" + letter(s.n) : ""); };
  const is = async (p, want, m) => { const g = await st(p); ok(g === want, `${m} (${g}${g === want ? "" : ", attendu " + want})`); };
  const val = (p, i) => p.evaluate(i => validateSet(i), i);
  const skipRest = p => p.evaluate(() => skipRest());
  const busy = async p => { await p.locator(".busy-btn").click(); await p.evaluate(() => { busyLastTap = 0; }); };
  const back = (p, n = 0) => p.locator(".busy-back").nth(n).click();
  const shot = async (p, n) => { ok(await p.evaluate(() => { const e = document.getElementById("live-body"); return e.scrollWidth <= e.clientWidth && document.documentElement.scrollWidth <= innerWidth; }), n + " : pas de débordement à 390 px");
    if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/${num}-${++shotN}-${n}.png` }); };

  let p;
  const run = {
    // ----- 1. exercice entamé, charges préparées, retour, fin -----
    1: async () => {
      p = await open();
      setup("A B C"); await launch(p);
      await is(p, "ABC:A", "départ");
      await val(p, 0); await skipRest(p);
      await p.locator("#set-row-1 .set-weight").fill("62.5"); await p.locator("#set-row-2 .set-reps").fill("7");
      await busy(p); await is(p, "BAC:B", "un appui : après le suivant");
      ok(/À faire plus tard : Presse à cuisses 1 série déjà faite/.test((await p.locator(".busy-card").innerText()).replace(/\s+/g, " ")), "carte : exercice repoussé et série déjà faite");
      await shot(p, "repousse");
      await p.locator(".busy-act", { hasText: "Le mettre à la fin" }).click(); await is(p, "BCA:B", "mis à la fin");
      ok(await p.locator(".busy-act", { hasText: "à la fin" }).count() === 0, "déjà à la fin : bouton retiré");
      await val(p, 0); await skipRest(p);
      await back(p); await is(p, "ABC:A", "Y revenir : ordre d'origine");
      ok(await p.locator("#set-row-0.done").count() === 1 && await p.inputValue("#set-row-1 .set-weight") === "62.5" && await p.inputValue("#set-row-2 .set-reps") === "7", "série validée et charges tapées gardées");
      ok(db.workout_sets.filter(s => s.completed).length === 2, "deux séries validées en base");
      await p.evaluate(() => { document.querySelector(".busy-btn").click(); document.querySelector(".busy-btn").click(); });
      await is(p, "BAC:B", "double appui : un seul exercice repoussé");
      await p.evaluate(() => { busyLastTap = 0; });
      await busy(p); await is(p, "CAB:C", "deuxième machine occupée : on évite celle qui attend déjà");
      ok(await p.locator(".busy-card").count() === 2, "deux exercices en attente affichés");
      // rechargement
      await launch(p); await is(p, "CAB:C", "page rechargée : ordre retrouvé");
      ok(await p.locator(".busy-card").count() === 2, "exercices en attente retrouvés");
      for (const i of [0, 1, 2]){ await val(p, i); if (i < 2) await skipRest(p); }
      await is(p, "CAB:C>A", "après C, on passe à l'exercice repoussé"); await skipRest(p);
      await launch(p); await is(p, "CAB:A", "rechargée plus tard : premier exercice pas fini");
      for (const i of [1, 2]){ await val(p, i); await skipRest(p); }
      await is(p, "CAB:B", "dernier exercice restant");
      ok(await p.locator(".busy-btn, .busy-card").count() === 0, "dernier exercice : rien à proposer");
      for (const i of [1, 2]){ await val(p, i); if (i < 2) await skipRest(p); }
      await p.waitForTimeout(500);
      ok(await p.evaluate(() => live.phase) === "summary" && db.workout_sets.every(s => s.completed), "séance finie : toutes les séries faites");
      await p.evaluate(() => finishWorkout()); await p.waitForTimeout(500);
      ok(await p.evaluate(k => localStorage.getItem(k), KEY) === null, "séance terminée : ordre effacé");
      ok(db.exercises.map(e => letter(e.name) + e.position).join() === "A0,B1,C2" && !writes.some(w => w.table === "exercises"), "ordre du programme inchangé en base");
    },
    // ----- 2. pendant le repos -----
    2: async () => {
      p = await open();
      setup("A B C"); await launch(p);
      await val(p, 0); await is(p, "ABC:A>A", "repos entre deux séries");
      const end = await p.evaluate(() => live.restEndAt);
      await busy(p); await is(p, "BAC:B>B", "repos : l'exercice qui arrive change");
      ok(await p.evaluate(() => live.restEndAt) === end && /Ensuite : Leg curl/.test(await p.innerText("#live-body")), "le décompte continue, « Ensuite » à jour");
      await shot(p, "repos");
      await p.evaluate(() => { live.restEndAt = Date.now() - 1; }); await p.waitForTimeout(500);
      await is(p, "BAC:B", "fin du repos : bon exercice");
      for (const i of [0, 1, 2]){ await val(p, i); if (i < 2) await skipRest(p); }
      await is(p, "BAC:B>A", "fin de B"); 
      ok(await p.locator(".rpe-prompt").innerText().then(x => /Leg curl/.test(x)), "ressenti demandé pour B");
      await busy(p); await is(p, "BCA:B>C", "repos avant A : A repoussé, C arrive");
      ok(await p.locator(".rpe-prompt").innerText().then(x => /Leg curl/.test(x)), "ressenti toujours pour B");
      await back(p); await is(p, "BAC:B>A", "Y revenir pendant le repos");
      await busy(p); await skipRest(p); await is(p, "BCA:C", "passer le repos");
      await p.evaluate(() => answerRpePrompt(8)); await p.waitForTimeout(300);
      ok(db.workout_sets.filter(s => s.rpe === 8).every(s => s.exercise_id === db.exercises[1].id) && db.workout_sets.filter(s => s.rpe === 8).length === 3, "ressenti enregistré sur B seulement");
    },
    // ----- 3. exercice équivalent -----
    3: async () => {
      p = await open();
      setup("A B C"); await launch(p); await busy(p);
      await p.locator(".busy-act", { hasText: "Exercice équivalent" }).click(); await is(p, "ABC:A", "équivalent : retour sur A");
      await shot(p, "equivalent");
      await p.locator(".replace-choice", { hasText: "Fentes" }).click(); await p.waitForTimeout(400);
      ok(db.exercises[0].name === "Fentes" && /Fentes/.test(await p.innerText(".live-exo-name")), "remplacement existant réutilisé");
      setup("B A C"); await launch(p); for (const i of [0, 1, 2]){ await val(p, i); if (i < 2) await skipRest(p); }
      await busy(p); await p.locator(".busy-act", { hasText: "Exercice équivalent" }).click();
      await p.locator(".replace-choice", { hasText: "Squat" }).last().click(); await p.waitForTimeout(400);
      ok(db.exercises[1].name === "Squat" && db.exercises[0].name === "Leg curl" && /Ensuite : Squat/.test(await p.innerText("#live-body")), "pendant le repos : c'est l'exercice qui arrive qui est remplacé");
    },
    // ----- 4. superset -----
    4: async () => {
      p = await open();
      setup("[X Y] C D"); await launch(p);
      await val(p, 0); await val(p, 0); await skipRest(p); await val(p, 1); await is(p, "XYCD:Y", "superset : au milieu du tour 2");
      await busy(p); await is(p, "CXYD:C", "superset déplacé en entier");
      ok(/Pompes \+ Rowing 3 séries déjà faites/.test((await p.innerText(".busy-card")).replace(/\s+/g, " ")), "carte du superset");
      await shot(p, "superset");
      await launch(p); await is(p, "CXYD:C", "superset : ordre retrouvé après rechargement");
      for (const i of [0, 1, 2]){ await val(p, i); await skipRest(p); }
      await is(p, "CXYD:Y", "reprise au bon exercice du tour entamé");
      await val(p, 1); await is(p, "CXYD:Y>X", "tour 2 fini"); await skipRest(p);
      await val(p, 2); await val(p, 2); await is(p, "CXYD:Y>D", "superset fini, exercice suivant"); await skipRest(p);
      await is(p, "CXYD:D", "dernier"); ok(db.workout_sets.filter(s => s.completed).length === 9, "toutes les séries faites une fois");
      setup("C [X Y] D"); await p.evaluate(k => localStorage.removeItem(k), KEY); await launch(p); await busy(p); await is(p, "XYCD:X", "un exercice passe après tout le superset");
    },
    // ----- 5. séance à deux -----
    5: async () => {
      p = await open();
      RPC.duo_state = { session: { id: id("f", 1), status: "active", partner_name: "Alex", partner_sets: [] }, invites: [] };
      setup("A B C"); await launch(p); await p.waitForTimeout(500); await busy(p);
      ok(/En direct avec Alex/.test(await p.innerText("#duo-panel")), "séance à deux : toujours affichée");
      const [rq] = await Promise.all([p.waitForRequest(r => /rpc\/duo_add_set/.test(r.url()) && r.method() === "POST"), val(p, 0)]);
      ok(JSON.parse(rq.postData()).p_exercise === "Leg curl", "séance à deux : bonne série partagée");
      delete RPC.duo_state;
    },
    // ----- 6. hors ligne -----
    6: async () => {
      p = await open();
      setup("A B C"); await launch(p); await p.waitForTimeout(500);
      await p.ctx.setOffline(true);
      await val(p, 0); await skipRest(p); await busy(p); await val(p, 0); await is(p, "BAC:B>B", "hors ligne : déplacé");
      await p.waitForTimeout(500); await relaunch(p); await is(p, "BAC:B", "hors ligne, séance rouverte : ordre gardé");
      ok(await p.evaluate(() => live.exercises.map(e => e.loggedSets.filter(s => s.completed).length).join()) === "1,1,0", "hors ligne : séries gardées");
      await p.ctx.setOffline(false); await p.waitForTimeout(3000);
      ok(db.workout_sets.filter(s => s.completed).length === 2, "retour du réseau : séries envoyées");
    },
    // ----- 7. séance modifiée entre-temps, copie abîmée -----
    7: async () => {
      p = await open();
      setup("A B C"); await launch(p); await busy(p);
      db.exercises = [db.exercises[2], { ...db.exercises[0], id: id("b", 9), name: NAMES.D }, db.exercises[1]];
      await launch(p); await is(p, "BCD:B", "exercice retiré et ajouté : ordre gardé, le nouveau à la fin");
      await p.evaluate(k => localStorage.setItem(k, "{abîmé"), KEY); setup("A B C"); await launch(p); await is(p, "ABC:A", "copie illisible : ordre d'origine");
    },
    // ----- 8. anglais, sombre -----
    8: async () => {
      setup("A B C"); p = await open("en", "dark"); await launch(p);
      ok(/Machine taken/.test(await p.innerText(".busy-btn")), "anglais : bouton"); await shot(p, "bouton-en-sombre");
      await busy(p); await p.waitForTimeout(200);
      const txt = await p.innerText(".busy-card");
      ok(/For later:/.test(txt) && /Go back to it/.test(txt) && /Move to the end/.test(txt) && /Similar exercise/.test(txt), "anglais : carte");
      ok(await p.evaluate(() => [...document.querySelectorAll(".busy-act")].every(e => e.offsetHeight <= 48 && e.offsetHeight >= 44 && e.scrollWidth <= e.clientWidth + 1)), "boutons de la carte sur une ligne, faciles à toucher"); await shot(p, "carte-en-sombre");
    },
  };
  await run[num]();
  ok(!errors.length, "aucune erreur " + errors.join(" | "));
  await b.close(); process.exit(fails ? 1 : 0);
}

async function all(){
  const todo = [1, 2, 3, 4, 5, 6, 7, 8]; let bad = 0;
  await Promise.all([1, 2, 3, 4].map(async () => {
    while (todo.length){
      const n = todo.shift(); let out = "";
      const code = await new Promise(res => { const c = spawn(process.execPath, [__filename, n]); c.stdout.on("data", d => out += d); c.stderr.on("data", d => out += d); c.on("close", res); });
      if (code !== 0) bad++; console.log(`--- scénario ${n}\n${out.trim()}`);
    }
  }));
  console.log(bad ? bad + " scénario(s) en ÉCHEC" : "Tout est OK"); process.exit(bad ? 1 : 0);
}
(process.argv[2] ? scenario(process.argv[2]) : all()).catch(e => { console.error(e); process.exit(1); });
