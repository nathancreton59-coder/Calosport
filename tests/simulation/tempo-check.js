// Test du « Tempo des répétitions » (chantier 62, tempo.js) : vrai code, fausse API Supabase, sons enregistrés.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/tempo-check.js
// Chaque scénario tourne dans son propre processus, trois à la fois (un numéro en argument pour un seul). SHOT_DIR=… : captures.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const { BASE, SB, UID, today, db, writes, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const id = (p, n) => `${String(p).repeat(8)}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WID = id("a", 1), BLK = id("c", 1), KEY = "calosport-tempo-" + UID;
const LIB = [["Développé couché", "Pectoraux"], ["Tirage vertical", "Dos"], ["Tapis de course", "Cardio"], ["Gainage (planche)", "Abdominaux"], ["Squat", "Jambes"], ["Fentes", "Jambes"]];
db.exercise_library = LIB.map(([name, muscle_group], i) => ({ id: id("e", i + 1), user_id: null, name, muscle_group }));
function setup(names, { reps = 10, superset = false, warm = false } = {}){
  db.workouts = [{ id: WID, user_id: UID, name: "Test", workout_type: "Force", scheduled_at: today.toISOString(), completed: false, created_at: today.toISOString(), is_deload: false }];
  db.workout_blocks = superset ? [{ id: BLK, workout_id: WID, block_type: "superset", rounds: 2, rest_between_rounds: 60, position: 0 }] : [];
  db.exercises = names.map((name, i) => ({ id: id("b", i + 1), workout_id: WID, name, sets: 2, reps, rest_seconds: 60, position: i, exercise_library_id: (db.exercise_library.find(e => e.name === name) || {}).id || null, block_id: superset ? BLK : null, block_order: superset ? i : null }));
  db.workout_sets = names.flatMap((_, i) => [1, 2].map(n => ({ id: id("d", (i + 1) * 100 + n), exercise_id: id("b", i + 1), set_number: n, weight_kg: 50, reps, completed: false, is_warmup: warm && n === 1 })));
}

async function scenario(num){
  const b = await chromium.launch({ args: ["--autoplay-policy=user-gesture-required"] }); const errors = [];
  let shotN = 0;
  async function open({ lang = "fr", theme = "light", store = {}, reduced = false } = {}){
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOT_DIR ? 2 : 1, hasTouch: true, serviceWorkers: "block", locale: lang === "fr" ? "fr-FR" : "en-US", reducedMotion: reduced ? "reduce" : "no-preference" });
    db.profiles[0].theme_preference = theme;
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? api(r) : r.abort());
    await ctx.addInitScript(([k, s, l, th, st]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, s);
      localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th);
      for (const [a, v] of Object.entries(st)) if (localStorage.getItem(a) === null) localStorage.setItem(a, v);
      // enregistreurs : sons (heure prévue sur l'horloge audio, première fréquence), vibrations, voix
      window.beeps = []; window.vibs = []; window.said = []; window.stopped = 0;
      const start = OscillatorNode.prototype.start, sv = AudioParam.prototype.setValueAtTime;
      AudioParam.prototype.setValueAtTime = function(v, at){ this._v = this._v ?? v; return sv.call(this, v, at); };
      OscillatorNode.prototype.start = function(at){ window.beeps.push({ at, f: this.frequency._v, late: at < this.context.currentTime - 0.01 }); return start.call(this, at); };
      const stop = OscillatorNode.prototype.stop;
      OscillatorNode.prototype.stop = function(at){ if (at === undefined) window.stopped++; return at === undefined ? stop.call(this) : stop.call(this, at); };
      Object.defineProperty(navigator, "vibrate", { value: p => { window.vibs.push(p); return true; }, configurable: true });
      window.SpeechSynthesisUtterance = function(x){ this.text = x; };
      Object.defineProperty(window, "speechSynthesis", { value: { speak: u => window.said.push(u.text), cancel: () => window.said.push("[stop]"), getVoices: () => [], addEventListener(){} } });
    }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(session(3600)), lang, theme, store]);
    const p = await ctx.newPage(); p.on("pageerror", e => errors.push(e.message)); p.ctx = ctx;
    return p;
  }
  const launch = async p => { await p.goto(BASE + "sport.html"); await p.waitForLoadState("networkidle"); await p.waitForFunction(() => typeof currentWorkout !== "undefined" && currentWorkout);
    await p.evaluate(() => { window.readinessAsk = async () => null; return launchLiveSession(); }); await p.waitForTimeout(200); };
  const cfg = c => JSON.stringify(c), tap = (p, s) => p.locator(s).click();
  const body = p => p.innerText("#tempo-overlay").then(x => x.replace(/\s+/g, " "));
  const view = p => p.evaluate(() => tempo && tempo.view);
  const waitView = (p, v, ms = 30000) => p.waitForFunction(v => tempo && tempo.view === v, v, { timeout: ms });
  const saved = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), KEY);
  const shot = async (p, n) => {
    ok(await p.evaluate(() => { const o = document.querySelector("#tempo-overlay.open") || document.getElementById("live-body"); return o.scrollWidth <= o.clientWidth && document.documentElement.scrollWidth <= innerWidth; }), n + " : pas de débordement");
    if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/${num}-${++shotN}-${n}.png` }); };
  const fast = { down: 1, low: 0, up: 1, high: 0, first: "down", stop: true };

  let p;
  const run = {
    // ----- 1. réglages gardés par exercice, sens de départ, exercices exclus -----
    1: async () => {
      setup(["Développé couché", "Tirage vertical", "Tapis de course", "Gainage (planche)"]);
      p = await open(); await launch(p);
      ok(/Suivre un tempo/.test(await p.innerText(".tempo-btn")), "bouton facultatif dans la séance"); 
      await p.locator(".tempo-btn").scrollIntoViewIfNeeded(); await shot(p, "bouton");
      await tap(p, ".tempo-btn");
      ok(await view(p) === "setup" && await saved(p) === null, "réglage ouvert, rien enregistré sans rien toucher");
      const tx = await body(p);
      ok(/Développé couché Série 1/.test(tx) && /Descendre − 3 s/.test(tx) && /Tenir en bas − 1 s/.test(tx) && /Environ 50 s/.test(tx) && !/3-1-1/.test(tx), "mots simples, 3 s / 1 s / 1 s, durée de la série");
      ok(await p.locator("#tempo-f-down.active").count() === 1, "développé couché : commence en descendant");
      await shot(p, "reglage");
      await tap(p, "#tempo-p-lent"); ok(/Tout est lent/.test(await body(p)), "préréglage Lent expliqué");
      await tap(p, "#tempo-down-p"); ok(await p.locator(".it-chips .it-chip.active").count() === 1 && /Ton propre rythme/.test(await body(p)), "rythme personnel : plus de préréglage actif");
      ok(await p.evaluate(() => document.activeElement.id) === "tempo-down-p", "le bouton touché garde le focus");
      for (let i = 0; i < 7; i++) if (await p.locator("#tempo-down-p").isEnabled()) await tap(p, "#tempo-down-p");
      ok(await p.innerText("#tempo-down") === "10 s", "10 s au plus");
      await tap(p, "#tempo-p-explosif"); ok(await p.locator("#tempo-up-m").isDisabled() && await p.locator("#tempo-low-m").isDisabled(), "monter : 1 s au moins, tenir : 0 possible");
      await p.keyboard.press("Escape"); ok(await view(p) === null, "Échap ferme le réglage");
      ok(/Tempo descendre 2 s · monter 1 s/.test((await p.innerText(".tempo-row")).replace(/\s+/g, " ")), "le bouton montre le rythme choisi");
      await p.locator(".tempo-row").scrollIntoViewIfNeeded(); await shot(p, "bouton-regle");
      await p.evaluate(() => skipToNextExercise());
      ok(/Suivre un tempo/.test(await p.innerText(".tempo-btn")), "autre exercice : pas de réglage repris");
      await tap(p, ".tempo-btn"); ok(await p.locator("#tempo-f-up.active").count() === 1, "tirage : commence en montant"); await tap(p, "#tempo-overlay .it-close");
      await p.evaluate(() => skipToNextExercise()); ok(await p.locator(".tempo-btn").count() === 0, "cardio : pas de tempo");
      await p.evaluate(() => skipToNextExercise()); ok(await p.locator(".tempo-btn").count() === 0, "gainage : pas de tempo");
      await launch(p); ok(/descendre 2 s/.test(await p.innerText(".tempo-row")), "page rechargée : réglage retrouvé");
      await tap(p, ".tempo-gear"); await tap(p, "#tempo-overlay .it-btn"); ok(await saved(p) === null && /Suivre un tempo/.test(await p.innerText(".tempo-btn")), "réglage effacé");
      for (const bad of ["{abîmé", "[]", JSON.stringify({ "developpe couche": { down: 0, low: 1, up: 1, high: 0 } }), JSON.stringify({ "developpe couche": { down: "<img src=x>", low: 1, up: 1, high: 0 } })]){
        await p.evaluate(([k, v]) => { localStorage.setItem(k, v); renderLiveBody(); }, [KEY, bad]); ok(/Suivre un tempo/.test(await p.innerText(".tempo-btn")), "copie abîmée ignorée : " + bad.slice(0, 34)); }
      ok(!writes.some(w => /workout_sets|exercises/.test(w.table)), "rien envoyé");
    },
    // ----- 2. précision, sons, arrêt au nombre prévu, série jamais validée -----
    2: async () => {
      setup(["Développé couché"], { reps: 6 });
      p = await open({ store: { [KEY]: cfg({ "developpe couche": { down: 2, low: 1, up: 1, high: 0, first: "down", stop: true } }), "calosport-voice-coach": "1" } }); await launch(p);
      await p.locator("#set-row-0 .set-weight").fill("62.5");
      await p.evaluate(() => { window.said.length = 0; }); await tap(p, ".tempo-row .tempo-btn"); await waitView(p, "run");
      ok(await p.evaluate(() => tempo.clock.audio), "rythme calé sur l'horloge audio");
      ok((await p.evaluate(() => window.said)).join() === "[stop]", "la voix est coupée au départ");
      ok(/Prépare-toi/.test(await body(p)), "préparation avant la première répétition"); await shot(p, "preparation");
      await p.evaluate(() => { voiceSay("test", true); }); ok(!(await p.evaluate(() => window.said)).includes("test"), "coach vocal muet pendant le tempo");
      await p.waitForFunction(() => /Descendre/.test(document.getElementById("tempo-word").textContent)); await p.waitForTimeout(500); await shot(p, "descendre");
      // page ralentie plusieurs fois : le rythme ne doit pas se décaler
      for (let i = 0; i < 6; i++){ await p.evaluate(() => { const e = performance.now() + 400; while (performance.now() < e); }); await p.waitForTimeout(700); }
      await p.waitForFunction(() => /Monter/.test(document.getElementById("tempo-word").textContent)); await shot(p, "monter");
      await waitView(p, "end");
      const r = await p.evaluate(() => ({ b: window.beeps, t0: tempo.t0 }));
      const rel = f => r.b.filter(x => x.f === f).map(x => x.at - r.t0 - 5), near = (a, w) => a.length === w.length && a.every((v, i) => Math.abs(v - w[i]) < 0.001);
      ok(near(rel(520), [0, 4, 8, 12, 16, 20]), "« descendre » : toutes les 4 s pile, sans dérive");
      ok(near(rel(600), [2, 6, 10, 14, 18, 22]) && near(rel(700), [3, 7, 11, 15, 19, 23]), "« tenir » et « monter » : sons différents, à la bonne seconde");
      ok(near(rel(880), [-3, -2, -1, 1, 5, 9, 13, 17, 21]), "petit tic à chaque seconde");
      ok(near(rel(784), [24]) && r.b.every(x => !x.late), "mélodie de fin à la 6e répétition, aucun son en retard");
      ok(/Répétitions comptées − 6 \+/.test(await body(p)), "6 répétitions comptées"); await shot(p, "fin");
      const v = JSON.stringify(await p.evaluate(() => window.vibs)); ok((v.match(/\[140\]/g) || []).length === 6 && (v.match(/\[60,60,60\]/g) || []).length === 6 && /\[250,120,400\]/.test(v), "vibration différente à chaque étape");
      await tap(p, "#tempo-r-m"); await tap(p, "#tempo-note-btn");
      ok(await p.inputValue("#set-row-0 .set-reps") === "5" && await p.inputValue("#set-row-0 .set-weight") === "62.5", "nombre corrigé noté, poids gardé");
      ok(await p.locator(".set-row.done").count() === 0 && !db.workout_sets.some(s => s.completed) && await p.evaluate(() => live.phase) === "log", "la série n'est pas validée toute seule");
      ok(await p.evaluate(() => document.activeElement.closest("#set-row-0") !== null), "le bouton ✓ est prêt"); 
      await p.locator("#set-row-0 .set-validate").click(); await p.waitForTimeout(300);
      ok(db.workout_sets[0].reps === 5 && db.workout_sets[0].completed && await p.evaluate(() => live.phase) === "rest" && await p.locator(".tempo-btn").count() === 0, "✓ : série enregistrée, repos, plus de tempo pendant le repos");
      await p.evaluate(() => tempoOpen(true)); ok(await view(p) === null, "impossible de démarrer pendant le repos");
    },
    // ----- 3. pause, arrière-plan, « J'ai fini », sans arrêt automatique -----
    3: async () => {
      setup(["Tirage vertical"], { reps: 3 });
      p = await open({ store: { [KEY]: cfg({ "tirage vertical": { ...fast, first: "up", high: 1, stop: false } }) } }); await launch(p);
      await p.evaluate(() => { document.querySelector(".tempo-row .tempo-btn").click(); tempoStart(); tempoStart(); }); await waitView(p, "run");
      await p.waitForFunction(() => tempoWhere().count === 1); 
      ok(Math.abs(await p.evaluate(() => (tempoNow() - tempo.t0 - tempo.prep))  - 3) < 0.4, "un seul départ malgré trois appuis, répétition comptée à la fin du mouvement");
      const n0 = await p.evaluate(() => new Promise(res => { const i = setInterval(() => { // un son est déjà prêt mais pas encore joué
        if (tempo.nodes.some(x => x.end - restAudioCtx.currentTime > 0.6)){ clearInterval(i); document.querySelector(".tempo-actions .it-btn").click(); res(window.beeps.length); } }, 5); }));
      ok(await view(p) === "pause" && /Reprise au début/.test(await body(p)) && await p.evaluate(() => window.stopped) > 0, "pause : sons préparés coupés"); await shot(p, "pause");
      await p.waitForTimeout(900); ok(await p.evaluate(() => window.beeps.length) - n0 <= 1, "aucun son pendant la pause");
      await tap(p, "#tempo-resume"); await waitView(p, "run"); ok(await p.innerText("#tempo-count") === "1", "compteur gardé");
      await p.waitForFunction(() => tempoWhere().count === 2);
      await p.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
      ok(await view(p) === "pause" && /quitté l'écran/.test(await body(p)), "arrière-plan : pause expliquée");
      await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); }); ok(await view(p) === "pause", "au retour : on attend « Reprendre »");
      await tap(p, "#tempo-resume"); await waitView(p, "run"); await p.waitForFunction(() => tempoWhere().count === 4, null, { timeout: 20000 });
      ok(await p.evaluate(() => window.beeps.filter(x => x.f === 1568).length) === 1 && await view(p) === "run", "sans arrêt automatique : signal à 3, puis ça continue");
      await p.evaluate(() => restAudioCtx.suspend()); await waitView(p, "pause", 3000); ok(/son a été interrompu/.test(await body(p)), "son interrompu : pause expliquée");
      await tap(p, "#tempo-resume"); await waitView(p, "run"); ok(await p.evaluate(() => tempo.clock.audio), "son retrouvé à la reprise");
      await tap(p, "#tempo-end"); ok(/− 4 \+/.test(await body(p)), "« J'ai fini » : 4 comptées"); await p.keyboard.press("Escape"); ok(await view(p) === null && await p.inputValue("#set-row-0 .set-reps") === "3", "fermer sans noter : rien ne change");
      await tap(p, ".tempo-row .tempo-btn"); await waitView(p, "run"); await tap(p, "#tempo-end"); ok(/Aucune répétition complète/.test(await body(p)) && await p.locator("#tempo-note-btn").count() === 0, "arrêt pendant la préparation : rien à noter");
      await tap(p, "#tempo-overlay .it-close");
    },
    // ----- 4. son coupé, horloge audio figée, mouvements réduits -----
    4: async () => {
      setup(["Développé couché"], { reps: 2 });
      p = await open({ reduced: true, store: { [KEY]: cfg({ "developpe couche": fast }), "calosport-rest-sound": "muet" } }); await launch(p);
      await tap(p, ".tempo-gear"); ok(/son est coupé dans Réglages/.test(await body(p)), "son coupé : expliqué"); await tap(p, "#tempo-go"); await waitView(p, "run");
      ok(!await p.evaluate(() => tempo.clock.audio) && await p.evaluate(() => document.getElementById("tempo-disc").style.transform) === "", "horloge de la page, cercle fixe si mouvements réduits");
      await waitView(p, "end"); ok(await p.evaluate(() => window.beeps.length) === 0 && await p.evaluate(() => window.vibs.length) >= 4 && /− 2 \+/.test(await body(p)), "aucun son, vibrations, 2 répétitions");
      await tap(p, "#tempo-close"); await p.evaluate(() => localStorage.setItem("calosport-rest-sound", "bip"));
      await tap(p, ".tempo-row .tempo-btn"); await waitView(p, "run"); await p.waitForTimeout(1500);
      await p.evaluate(() => { const v = restAudioCtx.currentTime; Object.defineProperty(restAudioCtx, "currentTime", { get: () => v }); });
      const t1 = Date.now(); await waitView(p, "end", 12000); const d = (Date.now() - t1) / 1000; ok(d > 6.6 && d < 8.5, `sortie audio figée : l'horloge de la page prend le relais (${d.toFixed(1)} s)`);
    },
    // ----- 5. superset, machine occupée, séance redessinée, changement d'exercice -----
    5: async () => {
      setup(["Développé couché", "Tirage vertical"], { superset: true, reps: 0 });
      p = await open({ store: { [KEY]: cfg({ "developpe couche": fast, "tirage vertical": { ...fast, first: "up" } }) } }); await launch(p);
      await tap(p, ".tempo-gear"); ok(await p.locator("#tempo-stop").count() === 0, "pas de répétitions prévues : pas d'arrêt automatique");
      await tap(p, "#tempo-go"); await waitView(p, "run"); await p.evaluate(() => renderLiveBody()); ok(await view(p) === "run", "séance redessinée derrière : le tempo continue");
      await p.waitForFunction(() => tempoWhere().count === 1); await tap(p, "#tempo-end"); await tap(p, "#tempo-note-btn");
      await p.evaluate(() => validateSet(0)); ok(/Tirage/.test(await p.innerText(".live-exo-name")) && /Tempo monter 1 s · descendre 1 s/.test((await p.innerText(".tempo-row")).replace(/\s+/g, " ")), "superset : l'exercice suivant a son propre tempo");
      await tap(p, ".tempo-row .tempo-btn"); await waitView(p, "run"); await p.evaluate(() => validateSet(0));
      ok(await view(p) === null && await p.evaluate(() => live.phase) === "rest", "série validée pendant le tempo : le repos démarre, le tempo se ferme");
      const n = await p.evaluate(() => window.beeps.length); await p.waitForTimeout(1500); ok(await p.evaluate(() => window.beeps.length) === n, "plus aucun bip pendant le repos");
      setup(["Squat", "Fentes"], { warm: true }); await launch(p); await tap(p, ".tempo-btn"); ok(/Squat Échauffement 1/.test(await body(p)), "série d'échauffement nommée");
      await tap(p, "#tempo-go"); await waitView(p, "run"); await p.evaluate(() => busyPostpone()); ok(await view(p) === null && /Fentes/.test(await p.innerText(".live-exo-name")), "Machine occupée : le tempo se ferme");
      await p.evaluate(() => { busyLastTap = 0; }); await p.locator(".busy-back").click(); ok(/descendre 3 s/.test(await p.innerText(".tempo-row")), "retour sur l'exercice : son tempo est là");
      await p.evaluate(() => { validateSet(0); skipRest(); }); ok(await p.locator(".tempo-row").count() === 1, "série suivante : tempo toujours proposé");
      await p.evaluate(() => { toggleReplacePanel(); }); ok(await p.locator(".tempo-btn").count() === 0, "liste « Remplacer » ouverte : bouton retiré");
    },
    // ----- 6. anglais, sombre, petit écran, déconnexion -----
    6: async () => {
      setup(["Développé couché"], { reps: 3 }); p = await open({ lang: "en", theme: "dark" }); await launch(p);
      const FR = /descendre|tenir|monter|répétition|série|appuie|poids|rythme|cercle|téléphone|réglages/i;
      ok(/Follow a tempo/.test(await p.innerText(".tempo-btn")), "anglais : bouton"); await tap(p, ".tempo-btn"); await p.waitForTimeout(200);
      let x = await body(p); ok(!FR.test(x) && /Bench press/i.test(x) && /Hold at the bottom/.test(x), "anglais : réglage"); if (FR.test(x)) console.log(x); await shot(p, "reglage-en-sombre");
      for (const f of ["lent", "explosif"]){ await tap(p, "#tempo-p-" + f); await p.waitForTimeout(100); x = await body(p); ok(!FR.test(x), "anglais : " + f); }
      await tap(p, "#tempo-up-p"); await p.waitForTimeout(100); ok(!FR.test(await body(p)), "anglais : rythme personnel");
      await p.setViewportSize({ width: 320, height: 568 }); await tap(p, "#tempo-go"); await waitView(p, "run"); await p.waitForFunction(() => /Lower/.test(document.getElementById("tempo-word").textContent)); await shot(p, "marche-petit-ecran");
      ok(await p.evaluate(() => { const r = document.getElementById("tempo-end").getBoundingClientRect(); return r.bottom <= innerHeight && document.getElementById("tempo-overlay").scrollTop === 0 && document.querySelector(".tempo-actions").getBoundingClientRect().bottom <= innerHeight; }), "petit écran : « J'ai fini » visible sans défiler"); ok(!FR.test(await body(p)), "anglais : marche");
      await tap(p, ".tempo-actions .it-btn"); await p.waitForTimeout(100); ok(!FR.test(await body(p)), "anglais : pause"); await tap(p, "#tempo-resume"); await waitView(p, "end"); await p.waitForTimeout(100);
      x = await body(p); ok(!FR.test(x) && /Log 3 reps/.test(x), "anglais : fin"); await p.setViewportSize({ width: 844, height: 390 }); await shot(p, "fin-paysage"); await tap(p, "#tempo-close");
      ok(!!await saved(p), "réglage gardé"); await p.evaluate(() => { window.appConfirm = async () => true; logout(); }).catch(() => {}); await p.waitForURL(/bienvenue|login/, { timeout: 10000 }); await p.waitForTimeout(300);
      ok(await saved(p) === null, "déconnexion : réglages effacés de l'appareil");
    },
  };
  await run[num]();
  ok(!errors.length, "aucune erreur " + errors.join(" | "));
  await b.close(); process.exit(fails ? 1 : 0);
}

async function all(){
  const todo = [1, 2, 3, 4, 5, 6]; let bad = 0;
  await Promise.all([1, 2, 3].map(async () => {
    while (todo.length){
      const n = todo.shift(); let out = "";
      const code = await new Promise(res => { const c = spawn(process.execPath, [__filename, n]); c.stdout.on("data", d => out += d); c.stderr.on("data", d => out += d); c.on("close", res); });
      if (code !== 0) bad++; console.log(`--- scénario ${n}\n${out.trim()}`);
    }
  }));
  console.log(bad ? bad + " scénario(s) en ÉCHEC" : "Tout est OK"); process.exit(bad ? 1 : 0);
}
(process.argv[2] ? scenario(process.argv[2]) : all()).catch(e => { console.error(e); process.exit(1); });
