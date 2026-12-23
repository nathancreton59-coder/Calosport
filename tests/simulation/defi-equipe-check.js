// Défi d'équipe (chantier 78, schema_v82) avec la fausse base : formulaire (2 contre 2, objectif commun), invitation et ce
// qu'elle annonce, progression, équipes incomplètes, égalité, fin provisoire puis définitive, quitter, pause, participant
// bloqué, nom piégé, fuseau, hors ligne, défis actuels inchangés, app sans la migration. FR / EN, téléphone et ordinateur.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/defi-equipe-check.js   (SHOTS=dossier : captures)
const { chromium } = require("playwright");
const fs = require("fs");
const DIR = __dirname;
const P = require(DIR + "/personas.js");
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(DIR + "/schema.json", "utf8"));
const BASE = process.env.BASE || "http://localhost:8765/";
const paris = n => { const d = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" }) + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const BAD = `Zoé <img src=x onerror=window.__xss=1>"'`;

function teams(){
  const base = { title: "Objectif commun", metric: "workouts", start_date: paris(-3), end_date: paris(3), goal: 30, planned: 5, is_creator: false, creator_name: "Léa Martin",
    my_status: "accepted", my_team: null, accepted_count: 4, invited_count: 0, strangers: 1, final: false };
  const me = s => ({ is_me: true, team: null, status: "accepted", name: "Moi", score: s });
  const p = (name, score, team = null, status = "accepted") => ({ is_me: false, team, status, name, score });
  const duo = { ...base, mode: "duo", title: "2 contre 2", goal: null, planned: 4, my_team: 2 };
  const sum = (n1, n2, v1, v2, winner, average = false, valid = true) => ({ n1, n2, total1: v1 * (average ? n1 : 1), total2: v2 * (average ? n2 : 1), value1: v1, value2: v2, average, valid, winner });
  const groupPeople = [p(BAD, 9), me(6), p(null, 3), p("Tom", 0)];
  return [
    { ...base, id: "g-run", mode: "group", summary: { n: 4, total: 18, goal: 24, valid: true, reached: false }, people: groupPeople },
    { ...base, id: "g-inv", mode: "group", title: "Janvier à nous", metric: "water_ml", goal: 60000, planned: 4, my_status: "invited", accepted_count: 2, invited_count: 2, strangers: 2, summary: null, people: null,
      __after: { my_status: "accepted", accepted_count: 3, invited_count: 1, summary: { n: 3, total: 4500, goal: 45000, valid: true, reached: false }, people: [p("Léa Martin", 3000), me(1500), p("Tom", 0), p(null, null, null, "invited")] } },
    { ...base, id: "g-new", mode: "group", is_creator: true, start_date: paris(2), end_date: paris(8), accepted_count: 1, invited_count: 2, planned: 3, goal: 12, strangers: 0, summary: { n: 1, total: 0, goal: 4, valid: false, reached: false }, people: [me(0), p("Tom", null, null, "invited"), p("Eva", null, null, "invited")] },
    { ...base, id: "g-end", mode: "group", start_date: paris(-20), end_date: paris(-2), final: true, planned: 4, goal: 20, summary: { n: 4, total: 22, goal: 20, valid: true, reached: true }, people: groupPeople },
    { ...duo, id: "d-run", summary: sum(2, 2, 5, 7, 2), people: [p("Léa Martin", 5, 1), p("Tom", 0, 1), { ...me(4), team: 2 }, p("Eva", 3, 2)] },
    { ...duo, id: "d-avg", accepted_count: 3, invited_count: 1, summary: sum(1, 2, 3, 2.5, 1, true), people: [p("Léa Martin", 3, 1), { ...me(4), team: 2 }, p("Eva", 1, 2), p(null, null, 1, "invited")] },
    { ...duo, id: "d-inv", title: "Revanche", my_status: "invited", my_team: 1, accepted_count: 1, invited_count: 3, strangers: 1, start_date: paris(1), end_date: paris(7), summary: null, people: null },
    { ...duo, id: "d-prov", start_date: paris(-7), end_date: paris(-1), summary: sum(2, 2, 4, 4, 0), people: [p("Léa Martin", 4, 1), p("Tom", 0, 1), { ...me(1), team: 2 }, p("Eva", 3, 2)] },
    { ...duo, id: "d-won", start_date: paris(-9), end_date: paris(-3), final: true, summary: sum(2, 2, 1, 4, 2), people: [p("Léa Martin", 1, 1), p("Tom", 0, 1), { ...me(1), team: 2 }, p("Eva", 3, 2)] },
  ];
}

(async () => {
  const p = P.all().find(x => !x.fresh && x.type === "intensif");
  const browser = await chromium.launch();
  let ok = 0; const problems = [];
  const check = (cond, msg) => { if (cond) ok++; else problems.push(msg); };

  // les 3 affichages en parallèle
  await Promise.all([{ lang: "fr", w: 390, h: 844, mobile: true, theme: "light", pause: true }, { lang: "en", w: 390, h: 844, mobile: true, theme: "dark", tz: "America/Martinique" }, { lang: "fr", w: 1280, h: 800, theme: "dark" }].map(async v => {
    const tag = `[${v.lang} ${v.w}px ${v.theme}]`, fr = v.lang === "fr";
    const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, hasTouch: !!v.mobile, isMobile: !!v.mobile, serviceWorkers: "block", locale: "fr-FR", timezoneId: v.tz || "Europe/Paris" });
    const db = P.buildDb(p), now = new Date().toISOString();
    (db.profiles || []).forEach(x => { x.tutorial_done_at = now; x.theme_preference = v.theme; x.pause_periods = v.pause ? [{ start: paris(-1), end: paris(1) }] : []; });
    db.__friends = [["lea", "Léa Martin"], ["tom", "Tom"], ["eva", BAD]].map(([u, n], i) => ({ friendship_id: "f" + i, friend_id: "ami-" + u, username: u, full_name: n, status: "accepted", xp_total: 1, weekly_xp: 1 }));
    db.__feed = []; db.__shared = [];
    db.__challenges = [{ id: "c1", creator_id: "ami-tom", title: "Défi de Tom", metric: "workouts", start_date: paris(0), end_date: paris(4), parts: [{ user_id: p.id, status: "accepted" }, { user_id: "ami-tom", status: "accepted" }] }];
    await ctx.addInitScript(({ s, v }) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-lang", v.lang);
      localStorage.setItem("calosport-theme-pref", v.theme); localStorage.setItem("calosport-theme-resolved", v.theme); }, { s: JSON.stringify(db), v });
    await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    const simdb = () => page.evaluate(() => JSON.parse(localStorage.getItem("simdb")));
    const wait = ms => page.waitForTimeout(ms);
    const text = sel => page.locator(sel).innerText().then(x => x.replace(/[\s\u202f\u00a0]+/g, " "));
    const shot = async n => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${v.lang}-${v.w}-${n}.png`, fullPage: true }); };
    const noOverflow = async where => { const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); check(w <= 1, `${tag} débordement ${where} (${w}px)`); };
    const dialog = () => page.locator(".app-dialog");
    const open = async () => { await page.goto(BASE + "social.html?tab=defis", { waitUntil: "load" }); await page.waitForFunction(() => window.TC_DAY || (typeof TC_DAY !== "undefined" && TC_DAY), null, { timeout: 15000 }); await wait(900); };

    // 1. Migration pas passée : exactement l'écran d'avant
    await open();
    check(await page.locator("#ch-list .ch-card").count() === 1, tag + " défi actuel absent sans la migration");
    await page.click("#ch-new-btn"); await wait(200);
    check(!(await page.locator("#tc-modes").isVisible()) && !(await page.locator("#tc-notes").isVisible()) && await page.locator("#ch-solo-note").isVisible(), tag + " formulaire modifié sans la migration");
    await page.locator("#ch-friends input").first().check(); await page.locator("#ch-form .accept").click(); await wait(500);
    let d = await simdb();
    check(d.__challenges.length === 2 && !d.__teamCalls, tag + " défi actuel : création cassée");
    check(await page.locator("#ch-scores-c1").count() === 1, tag + " classement absent");
    await page.locator("#ch-list .ch-card", { hasText: "Tom" }).first().locator(".pbtn.add").click(); await wait(300);
    check(await page.locator("#ch-list .rank-row").count() >= 2, tag + " classement des défis actuels cassé");

    // 2. Migration passée
    await page.evaluate(s => { const x = JSON.parse(localStorage.getItem("simdb")); x.__teams = JSON.parse(s); localStorage.setItem("simdb", JSON.stringify(x)); }, JSON.stringify(teams()));
    await open();
    check(await page.locator("#ch-list .ch-card").count() === 11, tag + " cartes : " + await page.locator("#ch-list .ch-card").count());
    check(!(await page.evaluate(() => window.__xss)) && await page.locator("#ch-list img").count() === 0, tag + " nom piégé interprété");
    const all = await text("#ch-list");
    check(!/undefined|NaN|null|\{\w\}/.test(all), tag + " texte cassé : " + (all.match(/.{20}(undefined|NaN|null|\{\w\}).{20}/) || [""])[0]);
    if (!fr) check(!/[éèà]quipe|séance|jours|participants verr|Objectif|Encore|Invitation de|Défi |personne/i.test(all.replace(/Défi de Tom|Janvier à nous/g, "")), tag + " français restant : " + (all.replace(/Défi de Tom|Janvier à nous/g, "").match(/.{0,30}([éèà]quipe|séance|jours|Objectif|Encore|Invitation de|Défi |personne).{0,30}/i) || [""])[0]);
    await noOverflow("liste"); await shot("liste");

    // progression du groupe, objectif ramené, part de chacun
    let x = await text("#tc-g-run");
    check((fr ? /18 sur 24 séances/ : /18 of 24 workouts/).test(x) && /75 %/.test(x) && (fr ? /Encore 6 séances à faire/ : /6 workouts to go/).test(x), tag + " progression : " + x);
    check((fr ? /ramené à 24 séances pour 4 participants \(au départ : 30 séances à 5\)/ : /lowered to 24 workouts for 4 participants \(originally 30 workouts for 5\)/).test(x), tag + " objectif ramené : " + x);
    check(/Participant/.test(x) && /50 %/.test(x) && await page.locator("#tc-g-run .mc-bar").getAttribute("aria-valuenow") === "75", tag + " parts : " + x);
    check(await page.locator("#tc-g-run .tc-pause").count() === (v.pause ? 1 : 0), tag + " mention de la pause");
    x = await text("#tc-g-end"); check((fr ? /Objectif atteint ensemble/ : /Goal reached together/).test(x) && /100 %/.test(x), tag + " groupe terminé : " + x);
    x = await text("#tc-g-new"); check((fr ? /au moins une autre personne/ : /At least one other person/).test(x) && /Tom, Eva/.test(x), tag + " groupe pas commencé : " + x);
    // 2 contre 2
    x = await text("#tc-d-run"); check((fr ? /Ton équipe est devant/ : /Your team is ahead/).test(x) && (fr ? /Ton équipe 7 séances.*Équipe adverse 5 séances/ : /Your team 7 workouts.*Other team 5 workouts/i).test(x), tag + " duo : " + x);
    x = await text("#tc-d-avg"); check((fr ? /moyenne : 2,5 séances/ : /average: 2\.5 workouts/).test(x) && (fr ? /L'équipe adverse est devant/ : /other team is ahead/).test(x), tag + " moyenne : " + x);
    x = await text("#tc-d-prov"); check((fr ? /Égalité/ : /tie/).test(x) && (fr ? /définitif demain/ : /final result tomorrow/).test(x), tag + " égalité provisoire : " + x);
    x = await text("#tc-d-won"); check((fr ? /Ton équipe a gagné/ : /Your team won/).test(x) && !/demain|tomorrow/.test(x), tag + " gagné : " + x);
    // invitations : ce que les autres verront, aucun score
    x = await text("#tc-g-inv");
    check((fr ? /3 autres personnes du défi verront ton prénom/ : /3 other people in the challenge will see your first name/).test(x) && (fr ? /2 personnes ne sont pas dans tes amis/ : /2 people aren't your friends/).test(x) && /60/.test(x) && !(await page.locator("#tc-g-inv .rank-row").count()), tag + " invitation : " + x);
    x = await text("#tc-d-inv"); check((fr ? /dans l'équipe de Léa Martin/ : /on Léa Martin's team/).test(x), tag + " invitation duo : " + x);

    // accepter, refuser, quitter, supprimer
    await page.locator("#tc-g-inv .accept").click(); await wait(500);
    check(await page.locator("#tc-g-inv .rank-row").count() === 3 && (fr ? /4,5 sur 45 L/ : /4\.5 of 45 L/).test(await text("#tc-g-inv")), tag + " accepter : " + await text("#tc-g-inv"));
    await page.locator("#tc-d-inv .decline").click(); await wait(150); await dialog().getByRole("button", { name: fr ? "Annuler" : "Cancel" }).click(); await wait(200);
    check(await page.locator("#tc-d-inv").count() === 1, tag + " annuler a refusé");
    await page.locator("#tc-d-inv .decline").click(); await dialog().locator(".ok").click(); await wait(500);
    check(await page.locator("#tc-d-inv").count() === 0, tag + " refus");
    await page.locator("#tc-d-won .decline").click(); await wait(150);
    check((fr ? /résultat ne change pas/ : /result doesn't change/).test(await dialog().innerText()), tag + " texte pour retirer un défi fini"); await dialog().locator(".ok").click(); await wait(500);
    await page.locator("#tc-g-run .decline").click(); await wait(150);
    check((fr ? /ne verront plus ta part/ : /no longer see your share/).test(await dialog().innerText()), tag + " texte pour quitter"); await dialog().locator(".ok").click(); await wait(500);
    await page.locator("#tc-g-new .remove").click(); await dialog().locator(".ok").click(); await wait(500);
    check((await simdb()).__teams.length === 5, tag + " quitter / supprimer : " + (await simdb()).__teams.length);

    // 3. Formulaire : objectif commun
    await page.click("#ch-new-btn"); await wait(200);
    await page.locator("#tc-modes [data-mode=group]").click(); await wait(150);
    for (const i of [0, 1, 2]) await page.locator("#ch-friends input").nth(i).check();
    check(await page.inputValue("#tc-goal") === "12", tag + " objectif proposé " + await page.inputValue("#tc-goal"));
    check((fr ? /environ 3 séances par personne \(à 4\)/ : /About 3 workouts per person \(for 4 people\)/).test(await text("#tc-goal-each")), tag + " part prévue : " + await text("#tc-goal-each"));
    check(/Séances terminées|Workouts finished/.test(await text("#ch-metric")), tag + " mesures : " + await text("#ch-metric"));
    const form = await text("#ch-form");
    check((fr ? /même s'ils ne sont pas amis entre eux/ : /even if they aren't friends/).test(form) && (fr ? /heure de Paris/ : /Paris time/).test(form) === !!v.tz, tag + " mentions du formulaire : " + form);
    if (!fr) check(!/équipe|séance|Amis|Objectif|quelqu'un/.test(form.replace(/Léa Martin/g, "")), tag + " français dans le formulaire : " + form);
    await noOverflow("formulaire groupe"); await shot("form-groupe");
    await page.fill("#tc-goal", "500"); await page.locator("#ch-form .accept").click(); await wait(200);
    check((fr ? /trop élevé : 28 séances/ : /too high: 28 workouts/).test(await dialog().innerText()), tag + " objectif excessif accepté"); await dialog().locator(".ok").click(); await wait(150);
    await page.selectOption("#ch-metric", "water_ml"); await wait(100);
    check(await page.inputValue("#tc-goal") === "42" && await text("#tc-goal-unit") === "L", tag + " objectif d'eau " + await page.inputValue("#tc-goal"));
    await page.locator("#ch-form .accept").click(); await wait(600);
    let c = ((await simdb()).__teamCalls || [])[0] || {};
    check(c.p_mode === "group" && c.p_goal === 42000 && c.p_start === paris(0) && c.p_end === paris(6) && c.p_mates.length === 3 && c.p_rivals.length === 0 && c.p_title === "Objectif commun", tag + " envoi groupe " + JSON.stringify(c));

    // 2 contre 2
    await page.click("#ch-new-btn"); await wait(150);
    check(await page.evaluate(() => TC_MODE) === "solo" && await page.locator("#ch-friends").isVisible(), tag + " formulaire pas remis à zéro");
    await page.locator("#tc-modes [data-mode=duo]").click(); await wait(150);
    await noOverflow("formulaire duo"); await shot("form-duo");
    await page.selectOption("#tc-mate", "ami-lea"); await page.selectOption("#tc-rival1", "ami-lea"); await page.selectOption("#tc-rival2", "ami-tom");
    await page.locator("#ch-form .accept").click(); await wait(200);
    check((fr ? /trois amis différents/ : /three different friends/).test(await dialog().innerText()), tag + " doublon accepté"); await dialog().locator(".ok").click(); await wait(150);
    await page.selectOption("#tc-rival1", "ami-eva"); await page.locator("#ch-form .accept").click(); await wait(600);
    c = ((await simdb()).__teamCalls || [])[1] || {};
    check(c.p_mode === "duo" && c.p_goal === null && c.p_mates[0] === "ami-lea" && c.p_rivals.join() === "ami-eva,ami-tom", tag + " envoi duo " + JSON.stringify(c));
    // moins de 3 amis
    await page.evaluate(() => { CH_FRIENDS = CH_FRIENDS.slice(0, 2); chToggleForm(true); tcSetMode("duo"); }); await wait(150);
    check((fr ? /au moins 3 amis/ : /at least 3 friends/).test(await text("#tc-teams")), tag + " 2 amis seulement"); await page.evaluate(() => { tcSetMode("solo"); chToggleForm(false); });

    // 4. Hors ligne, erreur du serveur, refus traduit, retour après minuit
    await page.evaluate(() => { const o = supabaseClient.rpc; window.__o = o; supabaseClient.rpc = async () => ({ data: null, error: { message: "TypeError: Failed to fetch" } }); return loadChallenges(); });
    check((fr ? /Pas de connexion/ : /No connection/).test(await text("#ch-list")), tag + " hors ligne : " + await text("#ch-list"));
    await page.evaluate(() => { supabaseClient.rpc = async (n, a) => n === "get_my_team_challenges" ? { data: null, error: { message: "boom", code: "XX000" } } : n === "respond_challenge" ? { data: null, error: { message: "Ce défi est terminé" } } : window.__o(n, a); return loadChallenges(); });
    check((fr ? /n'ont pas pu être chargés/ : /couldn't be loaded/).test(await text("#ch-list")) && await page.locator("#ch-list .ch-card").count() === 2, tag + " panne : les défis actuels doivent rester");
    await page.evaluate(() => { tcRespond("x", "accept"); }); await wait(200);
    check((fr ? /Ce défi est terminé/ : /This challenge has ended/).test(await dialog().innerText()), tag + " refus du serveur : " + await dialog().innerText()); await dialog().locator(".ok").click();
    await page.evaluate(() => { supabaseClient.rpc = window.__o; TC_DAY = "2020-01-01"; document.dispatchEvent(new Event("visibilitychange")); }); await wait(600);
    check(await page.evaluate(() => TC_DAY !== "2020-01-01") && await page.locator("#ch-list .tc-card").count() === 5, tag + " pas relu après minuit");
    check(!errs.length, tag + " erreurs : " + errs.join(" | "));
    await ctx.close();
  }));
  await browser.close();
  console.log(`${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
