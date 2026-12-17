// Contrôle du partage de séance / programme avec un ami (chantier 29, shared-workouts.js) avec la fausse base :
// Sport : détail d'une séance → « Envoyer à un ami » (sans charges par défaut, puis avec) ; programme → envoi ;
// Social : envoi reçu affiché, « Copier dans mon Sport » crée la séance (exercices + séries), programme copié
// en plusieurs séances, Supprimer ; en français et en anglais, téléphone et ordinateur, sans débordement.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/share-check.js
const { chromium } = require("playwright");
const fs = require("fs");
const DIR = __dirname;
const P = require(DIR + "/personas.js");
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(DIR + "/schema.json", "utf8"));
const BASE = process.env.BASE || "http://localhost:8765/";

(async () => {
  const p = P.all().find(x => !x.fresh && x.type === "intensif");
  const browser = await chromium.launch();
  let ok = 0; const problems = [];
  const check = (cond, msg) => { if (cond) ok++; else problems.push(msg); };

  for (const lang of ["fr", "en"]){
    for (const dev of [{ w: 360, h: 760, mobile: true }, { w: 1280, h: 800 }]){
      const ctx = await browser.newContext({ viewport: { width: dev.w, height: dev.h }, hasTouch: !!dev.mobile, isMobile: !!dev.mobile, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" });
      const db = P.buildDb(p);
      (db.profiles || []).forEach(x => { x.tutorial_done_at = new Date().toISOString(); });
      db.__friends = [
        { friendship_id: "f1", friend_id: "ami-1", username: "lea", full_name: "Léa", status: "accepted", xp_total: 10 },
        { friendship_id: "f2", friend_id: "ami-2", username: "tom", full_name: "Tom", status: "pending", xp_total: 0 }
      ];
      const past = new Date(Date.now() - 86400000).toISOString();
      db.workouts = (db.workouts || []).concat([{ id: "w-share", user_id: p.id, name: "Séance <b>partagée</b>", workout_type: "Force", duration_min: 50, scheduled_at: past, completed: true, created_at: past, notes: "note privée" }]);
      db.exercises = (db.exercises || []).concat([
        { id: "e-s1", workout_id: "w-share", name: "Développé couché", sets: 2, reps: 8, position: 0, rest_seconds: 90 },
        { id: "e-s2", workout_id: "w-share", name: "Course", sets: 1, reps: null, position: 1, rest_seconds: 0 }
      ]);
      db.workout_sets = (db.workout_sets || []).concat([
        { id: "s-1", exercise_id: "e-s1", set_number: 1, weight_kg: 40, reps: 10, completed: true, is_warmup: true },
        { id: "s-2", exercise_id: "e-s1", set_number: 2, weight_kg: 70, reps: 8, completed: true, is_warmup: false },
        { id: "s-3", exercise_id: "e-s2", set_number: 1, weight_kg: null, reps: null, distance_km: 5, duration_sec: 1500, completed: true, is_warmup: false }
      ]);
      db.__shared = [
        { id: "sh-1", kind: "workout", title: "Jambes de <i>Léa</i>", with_weights: true, created_at: new Date().toISOString(), copied_at: null, sender_name: "Léa",
          payload: { days: [{ name: "Jambes de Léa", type: "Force", duration: 45, exercises: [
            { name: "Squat", muscle: "Jambes", rest: 120, sets: [{ reps: 8, kg: 80, km: null, sec: null, warmup: false }, { reps: 8, kg: 80, km: null, sec: null, warmup: false }] },
            { name: "Exercice inventé de Léa", muscle: "Jambes", rest: 60, sets: [{ reps: 12, kg: null, km: null, sec: null, warmup: false }] }
          ] }] } },
        { id: "sh-2", kind: "program", title: "5×5 (StrongLifts)", with_weights: false, created_at: new Date().toISOString(), copied_at: null, sender_name: "Léa",
          payload: { days: [
            { name: "5×5 — Séance A", type: "Force", duration: 40, exercises: [{ name: "Squat", muscle: "Jambes", rest: 180, sets: Array.from({ length: 5 }, () => ({ reps: 5, kg: null, km: null, sec: null, warmup: false })) }] },
            { name: "5×5 — Séance B", type: "Force", duration: 40, exercises: [{ name: "Soulevé de terre", muscle: "Dos", rest: 180, sets: [{ reps: 5, kg: null, km: null, sec: null, warmup: false }] }] }
          ] } }
      ];
      await ctx.addInitScript(({ s, lang }) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-lang", lang); }, { s: JSON.stringify(db), lang });
      await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
      await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
      const page = await ctx.newPage();
      const errs = []; page.on("pageerror", e => errs.push(e.message.slice(0, 160)));
      const tag = `[${lang} ${dev.w}px]`;
      const simdb = () => page.evaluate(() => JSON.parse(localStorage.getItem("simdb")));
      const noOverflow = async (where) => {
        const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        check(w <= 1, `${tag} débordement horizontal ${where} (${w}px)`);
      };

      // ---- Sport : envoyer une séance ----
      await page.goto(BASE + "sport.html", { waitUntil: "load" });
      await page.waitForTimeout(1500);
      await page.evaluate(() => viewWorkoutDetail("w-share"));
      await page.waitForSelector(".sw-share-btn", { timeout: 6000 }).catch(() => {});
      check(await page.locator("#detail-body .sw-share-btn").count() === 1, tag + " bouton Envoyer à un ami absent du détail");
      if (lang === "en") check(/Send to a friend/.test(await page.locator("#detail-body .sw-share-btn").innerText().catch(() => "")), tag + " bouton non traduit");
      await page.locator("#detail-body .sw-share-btn").click().catch(() => {});
      await page.waitForSelector("#sw-friends .sw-friend", { timeout: 4000 }).catch(() => {});
      check(await page.locator("#sw-friends .sw-friend").count() === 1, tag + " liste des amis (seulement les acceptés)");
      check(await page.locator("#sw-weights-row").isVisible().catch(() => false), tag + " case des charges absente");
      await noOverflow("fenêtre d'envoi");
      // sans ami coché → message
      await page.locator("#sw-send-go").click().catch(() => {});
      await page.waitForTimeout(300);
      const alertTxt = await page.locator(".app-dialog, .app-modal, [role=alertdialog]").first().innerText().catch(() => "");
      check(/ami|friend/i.test(alertTxt), tag + " pas de message sans ami coché : " + alertTxt);
      await page.keyboard.press("Escape").catch(() => {});
      await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(x => x.offsetParent && /^(OK|Ok)$/.test(x.innerText.trim())); if (b) b.click(); });
      await page.waitForTimeout(200);
      await page.locator("#sw-friends input").first().check().catch(() => {});
      await page.locator("#sw-send-go").click().catch(() => {});
      await page.waitForTimeout(600);
      let d = await simdb();
      const sent = (d.__sharedOut || [])[0];
      check(sent && sent.to === "ami-1" && sent.kind === "workout", tag + " envoi non fait : " + JSON.stringify(d.__sharedOut || null).slice(0, 200));
      if (sent){
        const json = JSON.stringify(sent.payload);
        check(!/note privée/.test(json), tag + " la note a été envoyée");
        check(!sent.with_weights, tag + " charges envoyées sans la case");
        const ex = sent.payload.days[0].exercises;
        check(ex.length === 2 && ex[0].sets.length === 2 && ex[0].sets[0].warmup === true && ex[1].sets[0].km === 5, tag + " contenu envoyé incorrect : " + json.slice(0, 300));
      }
      check(!(await page.locator("#sw-send-overlay.open").count()), tag + " fenêtre restée ouverte après envoi");

      // ---- Sport : envoyer un programme ----
      await page.evaluate(() => { closeDetailOverlay && closeDetailOverlay(); openProgramsOverlay(); renderProgramDetail(1); });
      await page.waitForTimeout(300);
      check(await page.locator("#programs-body .sw-share-btn").count() === 1, tag + " bouton d'envoi du programme absent");
      await page.locator("#programs-body .sw-share-btn").click().catch(() => {});
      await page.waitForSelector("#sw-send-overlay.open", { timeout: 3000 }).catch(() => {});
      check(!(await page.locator("#sw-weights-row").isVisible().catch(() => true)), tag + " case des charges affichée pour un programme");
      check(await page.locator("#sw-send-overlay").evaluate(el => { const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.width / 2, r.height / 2); return el.contains(top); }).catch(() => false), tag + " fenêtre d'envoi cachée derrière les programmes");
      await page.locator("#sw-friends input").first().check().catch(() => {});
      await page.locator("#sw-send-go").click().catch(() => {});
      await page.waitForTimeout(600);
      d = await simdb();
      const prog = (d.__sharedOut || [])[1];
      check(prog && prog.kind === "program" && prog.payload.days.length === 2, tag + " programme non envoyé");

      // ---- Social : reçus ----
      await page.goto(BASE + "social.html", { waitUntil: "load" });
      await page.waitForSelector(".sw-card", { timeout: 8000 }).catch(() => {});
      check(await page.locator(".sw-card").count() === 2, tag + " envois reçus non affichés");
      const cardTxt = await page.locator("#sw-received").innerText().catch(() => "");
      check(/Jambes de <i>Léa<\/i>/.test(cardTxt), tag + " titre non protégé (escHtml)");
      check(await page.locator("#social-tab-flux.has-badge").count() === 1, tag + " pastille Flux absente");
      if (lang === "en") check(/From your friends/i.test(cardTxt) && /Copy to my Sport/.test(cardTxt), tag + " Social non traduit : " + cardTxt.replace(/\s+/g, " ").slice(0, 200));
      await noOverflow("Social");
      const nW = (await simdb()).workouts.length;
      await page.locator("#sw-card-sh-1 .pbtn.accept").click().catch(() => {});
      await page.waitForTimeout(800);
      // fenêtre « Ouvrir Sport / Rester ici » : on reste
      await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(x => x.offsetParent && /Rester ici|Stay here/.test(x.innerText)); if (b) b.click(); });
      await page.waitForTimeout(300);
      d = await simdb();
      const nw = d.workouts.slice(nW);
      check(nw.length === 1 && nw[0].name === "Jambes de Léa" && nw[0].completed === false, tag + " séance non copiée : " + JSON.stringify(nw).slice(0, 200));
      if (nw[0]){
        const exs = d.exercises.filter(e => e.workout_id === nw[0].id);
        check(exs.length === 2, tag + " exercices copiés : " + exs.length);
        const sets = d.workout_sets.filter(s => exs.some(e => e.id === s.exercise_id));
        check(sets.length === 3 && sets.some(s => Number(s.weight_kg) === 80), tag + " séries copiées : " + sets.length);
        const lib = (d.exercise_library || []).find(l => l.name === "Exercice inventé de Léa");
        check(lib && lib.user_id === p.id, tag + " exercice inconnu non ajouté à sa bibliothèque");
      }
      check(/✓/.test(await page.locator("#sw-card-sh-1").innerText().catch(() => "")), tag + " pas de « Copié »");
      // programme : tout copier (confirmation puis 2 séances)
      const nW2 = (await simdb()).workouts.length;
      await page.locator("#sw-card-sh-2 .pbtn.accept").click().catch(() => {});
      await page.waitForTimeout(400);
      await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(x => x.offsetParent && /^(Copier|Copy)$/.test(x.innerText.trim()) && !x.closest(".sw-card")); if (b) b.click(); });
      await page.waitForTimeout(900);
      await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(x => x.offsetParent && /Rester ici|Stay here/.test(x.innerText)); if (b) b.click(); });
      d = await simdb();
      check(d.workouts.length - nW2 === 2, tag + " programme : séances copiées = " + (d.workouts.length - nW2));
      // supprimer
      await page.locator("#sw-card-sh-1 .pbtn.remove").click().catch(() => {});
      await page.waitForTimeout(300);
      await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(x => x.offsetParent && /^(Supprimer|Delete)$/.test(x.innerText.trim()) && !x.closest(".sw-card")); if (b) b.click(); });
      await page.waitForTimeout(500);
      check(await page.locator(".sw-card").count() === 1, tag + " envoi non supprimé");
      check(!errs.length, tag + " erreurs JS : " + errs.join(" | "));
      await ctx.close();
    }
  }
  await browser.close();
  console.log(`${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
