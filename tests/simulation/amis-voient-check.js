// Ce que mes amis voient (chantier 79, schema_v83) avec la fausse base : interrupteurs, erreur et hors ligne, aperçu,
// séances passées cachées d'un coup, une séance cachée (Sport, Calendrier, fil), case de fin de séance et du formulaire,
// refaire une séance cachée, import caché, fil et classement d'un ami qui cache des choses, migration pas encore passée.
// Le tri fait par la base est testé à part, en SQL. Lancer : python3 -m http.server 8765 puis node tests/simulation/amis-voient-check.js
const { chromium } = require("playwright");
const fs = require("fs");
const DIR = __dirname, P = require(DIR + "/personas.js");
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(DIR + "/schema.json", "utf8"));
const BASE = process.env.BASE || "http://localhost:8765/";
(async () => {
  const p = P.all().find(x => !x.fresh && x.type === "intensif");
  const browser = await chromium.launch();
  let ok = 0; const problems = [], check = (c, m) => { if (c) ok++; else problems.push(m); };
  // les quatre versions en même temps
  await Promise.all([{ lang: "fr", w: 390, theme: "light" }, { lang: "en", w: 390, theme: "dark" }, { lang: "fr", w: 1280, theme: "dark" }, { lang: "fr", w: 390, theme: "light", old: true }].map(async v => {
    const tag = `[${v.lang} ${v.w}${v.old ? " sans migration" : ""}]`, fr = v.lang === "fr";
    const ctx = await browser.newContext({ viewport: { width: v.w, height: 844 }, isMobile: v.w < 500, hasTouch: v.w < 500, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" });
    const db = P.buildDb(p), now = new Date().toISOString();
    db.profiles.forEach(x => { x.tutorial_done_at = now; x.theme_preference = v.theme; if (!v.old) x.friend_sees = ["workouts", "loads", "records", "level"]; });
    if (!v.old) db.workouts.forEach(w => { w.friends_hidden = false; });
    const done = db.workouts.filter(w => w.completed && w.scheduled_at < now).sort((a, b) => a.scheduled_at < b.scheduled_at ? 1 : -1)[0];
    db.__friends = [{ friendship_id: "f1", friend_id: "lea", username: "zelda", full_name: "Zelda", status: "accepted", xp_total: null, weeks: 6 }, { friendship_id: "f2", friend_id: "tom", username: "tom", full_name: "Tom", status: "accepted", xp_total: 100, weekly_xp: 10 }];
    db.__feed = [{ workout_id: "w-lea", user_id: "lea", full_name: "Léa", scheduled_at: now, muscle_groups: "Dos", exercise_names: "Rowing", volume_kg: null, records_count: null }];
    await ctx.addInitScript(({ s, v }) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-lang", v.lang); localStorage.setItem("calosport-theme-pref", v.theme); localStorage.setItem("calosport-theme-resolved", v.theme); }, { s: JSON.stringify(db), v });
    await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    const wait = ms => page.waitForTimeout(ms), sim = () => page.evaluate(() => JSON.parse(localStorage.getItem("simdb")));
    const hid = async id => (await sim()).workouts.find(w => w.id === id).friends_hidden;
    const go = async (u, ms = 1500) => { await page.goto(BASE + u); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })).catch(() => {}); await wait(ms); const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(o <= 1, `${tag} débordement ${u} ${o}`); };
    const shot = async (n, sel) => { if (process.env.SHOTS) await (sel ? page.locator(sel) : page).screenshot({ path: `${process.env.SHOTS}/${v.lang}-${v.w}-${v.theme}-${n}.png` }); };

    await go("settings.html");
    if (v.old){
      check(!(await page.locator("#friend-view").isVisible()), tag + " réglages visibles sans la base");
      await go("sport.html"); await page.evaluate(id => viewWorkoutDetail(id), done.id); await wait(600);
      check(await page.locator(".fv-one").count() === 0 && await page.locator("#w-hidden").count() === 0, tag + " bouton visible sans la base");
      await go("calendar.html"); await go("social.html"); check(!errs.length, tag + " " + errs); await ctx.close(); return;
    }
    // Interrupteurs
    const sw = k => page.locator(`#fv-${k}`), flip = async k => { await page.locator(`[data-fv="${k}"] .slider`).click(); await wait(300); };
    check(await sw("workouts").isChecked() && await sw("loads").isChecked() && await sw("records").isChecked() && await sw("level").isChecked() && !(await sw("streak").isChecked()), tag + " réglages de départ");
    await shot("reglages", "#friend-view");
    await flip("loads"); await flip("streak");
    check((await sim()).profiles[0].friend_sees.join() === "workouts,records,streak,level", tag + " enregistrement " + (await sim()).profiles[0].friend_sees);
    await ctx.setOffline(true); await flip("level");
    check(await sw("level").isChecked() && (fr ? /Pas de réseau/ : /No connection/).test(await page.locator("#friend-view-msg").innerText()), tag + " hors ligne : le réglage semble changé"); await ctx.setOffline(false);
    // Aperçu
    const prev = async n => { await page.locator("#friend-view-preview").click(); await wait(500); const t = await page.locator(".fv-dialog").innerText(); await shot(n); await page.locator(".fv-dialog .fv-btn").click(); await wait(100); return t; };
    let t = await prev("apercu");
    check(!/Volume/.test(t) && /Records/i.test(t) && /4 /.test(t) && (fr ? /Niveau \d/ : /Level \d/).test(t), tag + " aperçu : " + t.slice(0, 300));
    await flip("workouts"); await flip("level"); t = await prev("apercu-rien");
    check((fr ? /Aucune séance visible/ : /No workout visible/).test(t) && (fr ? /points cachés/ : /points hidden/).test(t), tag + " aperçu vide : " + t.slice(0, 200));
    check(await page.locator("#friend-view-note").innerText() !== "", tag + " explication absente");
    await flip("workouts"); await flip("level");
    // Séances passées
    await page.locator("#friend-view-past").click(); await page.locator('[data-h="1"]').click(); await wait(400); await shot("passees");
    let d = await sim(); const past = d.workouts.filter(w => new Date(w.scheduled_at) < new Date(new Date().setHours(0, 0, 0, 0)));
    check(past.length > 1 && past.every(w => w.friends_hidden) && /✓ \d+/.test(await page.locator("#fv-past-msg").innerText()), tag + " séances passées");
    await page.locator('[data-h="0"]').click(); await wait(300); check((await sim()).workouts.every(w => !w.friends_hidden), tag + " remontrées");
    // Import : case à cocher
    const row = await page.evaluate(async () => { const I = CalosportWorkoutImport; return typeof I.html === "function" && fvReady(); }); check(row, tag + " import sans repère");

    // Sport : détail, formulaire, dupliquer, refaire
    await go("sport.html"); await page.evaluate(id => viewWorkoutDetail(id), done.id); await wait(600);
    await page.locator(".fv-one button").scrollIntoViewIfNeeded(); await page.locator(".fv-one button").click(); await wait(300); await shot("detail");
    check(await hid(done.id) === true && (fr ? /Montrer/ : /Show/).test(await page.locator(".fv-one button").innerText()), tag + " séance non cachée");
    check(!/[àéè]/.test(fr ? "" : await page.locator(".fv-one").innerText()), tag + " non traduit " + await page.locator(".fv-one").innerText());
    await page.evaluate(() => closeDetailOverlay()); await page.evaluate(id => editWorkout(id), done.id); await wait(500);
    check(await page.locator("#w-hidden").isChecked(), tag + " formulaire : case non cochée"); await page.locator("#w-hidden").scrollIntoViewIfNeeded(); await shot("formulaire");
    await page.evaluate(() => { closeWorkoutModal(); }); await page.evaluate(id => repeatWorkout(id), done.id); await wait(1800);
    if (await page.locator('.rs-dialog [data-a="go"]').count()) { await page.locator('.rs-dialog [data-a="go"]').click(); await wait(1500); }
    d = await sim(); const made = d.workouts.filter(w => !db.workouts.some(x => x.id === w.id));
    check(made.length === 1 && made[0].friends_hidden === true, tag + " refaire : cachée non reprise " + made.length);
    // Fin de séance : cachée dès l'enregistrement
    if (made.length){
      await go("sport.html?resume=" + made[0].id, 2000);
      await page.evaluate(() => { live.phase = "summary"; live.workout.friends_hidden = false; renderLiveBody(); }); await page.locator("#live-hidden").check(); await shot("fin"); await page.evaluate(() => renderLiveBody());
      check(await page.locator("#live-hidden").isChecked(), tag + " case perdue au redessin"); await page.evaluate(() => finishWorkout()); await wait(600);
      const w = (await sim()).workouts.find(x => x.id === made[0].id); check(w.completed && w.friends_hidden, tag + " fin de séance non cachée");
    }
    // Calendrier
    await go("calendar.html"); await page.evaluate(id => { const x = monthWorkouts.find(w => w.id === id) || monthWorkouts.find(w => w.completed); const k = new Date(x.scheduled_at); openDayModal(dateKey(k.getFullYear(), k.getMonth(), k.getDate()), k.getFullYear(), k.getMonth(), k.getDate()); }, done.id); await wait(300);
    const cb = page.locator(".fv-day-btn").first(), was = await cb.getAttribute("data-hidden"); await cb.click(); await wait(300); await shot("calendrier");
    check(await cb.getAttribute("data-hidden") !== was, tag + " calendrier");
    // Social
    await go("social.html", 2200);
    t = await page.locator("#feed-list").innerText(); check(!/Volume|Records|NaN|null/i.test(t), tag + " fil d'un ami : " + t); await shot("fil");
    t = await page.evaluate(() => document.getElementById("friends-list").innerText || document.getElementById("friends-list").textContent); check((t.match(fr ? /Niv\. / : /Lv|Lvl|Niv\./g) || []).length === 1 && /6 /.test(t), tag + " liste d'amis : " + t);
    t = await page.evaluate(() => document.getElementById("rank-list").textContent); check(/Tom/.test(t) && !/Zelda/.test(t), tag + " classement : " + t);
    check(await page.evaluate(() => CH_FRIENDS.length === 2), tag + " défis : ami sans niveau absent");
    await page.evaluate(() => switchSocialTab("amis")); await wait(200); await shot("amis"); await page.evaluate(() => switchSocialTab("flux"));
    await page.locator("#tab-self").click(); await wait(500); check(await page.locator("#feed-list .fv-one button").count() > 0, tag + " bouton du fil"); await shot("mon-fil");
    check(!errs.length, tag + " erreurs : " + errs.join(" | ")); await ctx.close();
  }));
  // Vrai code hors ligne + import, avec la fausse API : cachée sans réseau → envoyée au retour ; séances importées cachées
  {
    const F = require("./fake-api"); F.db.profiles[0].friend_sees = ["workouts", "loads", "records", "level"];
    Object.assign(F.db.workouts[0], { completed: true, friends_hidden: false });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" }); let net = true;
    await ctx.route(F.SB + "/**", r => net ? F.api(r) : r.abort("internetdisconnected")); await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(F.SB) ? r.fallback() : r.abort());
    const page = await ctx.newPage(), wait = ms => page.waitForTimeout(ms);
    await page.goto(BASE + "calosport-icon.svg"); await page.evaluate(s => localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", s), JSON.stringify(F.session(3600)));
    await page.goto(BASE + "sport.html"); await wait(1800); const w = F.db.workouts[0];
    await page.evaluate(id => viewWorkoutDetail(id), w.id); await wait(900);
    net = false; await page.locator(".fv-one button").click(); await wait(1200);
    check(/dès ton retour en ligne/.test(await page.locator(".fv-one small").innerText()) && w.friends_hidden === false, "[hors ligne] message : " + await page.locator(".fv-one small").innerText());
    net = true; await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await wait(2000);
    check(w.friends_hidden === true, "[hors ligne] pas envoyée au retour du réseau");
    await page.evaluate(() => openImportModal());
    const csv = "Date,Workout Name,Exercise Name,Set Order,Weight,Reps\n2025-03-03 18:00:00,Jambes,Squat,1,100,5\n2025-03-05 18:00:00,Dos,Rowing,1,60,8\n";
    await page.setInputFiles("#import-file", { name: "s.csv", mimeType: "text/csv", buffer: Buffer.from(csv) }); await wait(1200);
    await page.locator("#imw-hidden").check(); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/import.png" });
    await page.locator("#import-go").click(); await wait(2000);
    const imp = F.db.workouts.filter(x => /^2025-03/.test(x.scheduled_at)); check(imp.length === 2 && imp.every(x => x.friends_hidden === true), "[import] séances non cachées " + JSON.stringify(imp));
    await ctx.close();
  }
  await browser.close(); console.log(`${ok} contrôles OK, ${problems.length} problème(s)`); problems.forEach(x => console.log(" - " + x)); process.exit(problems.length ? 1 : 0);
})();
