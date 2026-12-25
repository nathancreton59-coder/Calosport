// Bloquer une personne (chantier 54, schema_v75) avec la fausse base : « Bloquer » sur une demande reçue, un ami et un
// résultat de recherche, confirmation, disparition partout (amis, fil, classement, envois reçus), « Personnes bloquées »
// repliée puis « Débloquer », nom piégé, erreurs, défi avec un participant masqué, export des données.
// Français / anglais, téléphone (clair et sombre) et ordinateur.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/bloquer-check.js   (SHOTS=dossier : captures)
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

  for (const v of [{ lang: "fr", w: 390, h: 844, mobile: true, theme: "light" }, { lang: "en", w: 390, h: 844, mobile: true, theme: "dark" }, { lang: "fr", w: 1280, h: 800, theme: "dark" }]){
    const tag = `[${v.lang} ${v.w}px ${v.theme}]`, fr = v.lang === "fr";
    const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, hasTouch: !!v.mobile, isMobile: !!v.mobile, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris", acceptDownloads: true });
    const db = P.buildDb(p), now = new Date().toISOString();
    (db.profiles || []).forEach(x => { x.tutorial_done_at = now; x.theme_preference = v.theme; });
    db.__friends = [
      { friendship_id: "f1", friend_id: "ami-lea", username: "lea", full_name: "Léa Martin", status: "accepted", xp_total: 900, weekly_xp: 50 },
      { friendship_id: "f2", friend_id: "ami-tom", username: "tom", full_name: "Tom", status: "accepted", xp_total: 100, weekly_xp: 10 },
      { friendship_id: "f3", friend_id: "inconnu", username: null, full_name: "Zoé <img src=x onerror=window.__xss=1>\"'", status: "pending", is_incoming_request: true }
    ];
    db.__feed = ["lea", "tom"].map((n, i) => ({ workout_id: "w-" + n, user_id: "ami-" + n, username: n, full_name: i ? "Tom" : "Léa Martin", scheduled_at: now, muscle_groups: "Dos", exercise_names: "Rowing", volume_kg: 100, reactions_count: 0, comments_count: 0 }));
    db.__shared = [{ id: "sh-1", kind: "workout", title: "Jambes", created_at: now, copied_at: null, sender_name: "Léa Martin", payload: { days: [{ name: "Jambes", exercises: [{ name: "Squat", sets: [{ reps: 8 }] }] }] } }];
    const day = now.slice(0, 10);
    db.__challenges = [{ id: "c1", creator_id: "ami-tom", title: "Défi de Tom", metric: "workouts", start_date: day, end_date: day, parts: [{ user_id: p.id, status: "accepted" }, { user_id: "ami-tom", status: "accepted" }, { user_id: "x", status: "accepted" }] }];
    await ctx.addInitScript(({ s, v }) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-lang", v.lang);
      localStorage.setItem("calosport-theme-pref", v.theme); localStorage.setItem("calosport-theme-resolved", v.theme); }, { s: JSON.stringify(db), v });
    await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    const simdb = () => page.evaluate(() => JSON.parse(localStorage.getItem("simdb")));
    const wait = ms => page.waitForTimeout(ms);
    const shot = async n => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${v.lang}-${v.w}-${v.theme}-${n}.png`, fullPage: n !== "dialogue" }); };
    const noOverflow = async where => { const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); check(w <= 1, `${tag} débordement ${where} (${w}px)`); };
    const dialog = () => page.locator(".app-dialog");
    const block = fr ? "Bloquer" : "Block";

    await page.goto(BASE + "social.html", { waitUntil: "load" }); await wait(1800);
    check(await page.locator("#feed-list .feed-card").count() === 2, tag + " fil de départ");
    await page.evaluate(() => switchSocialTab("amis")); await wait(200);
    check(!(await page.locator("#blocked-box").isVisible()), tag + " section visible alors que personne n'est bloqué");
    check(await page.locator("#friends-list .pbtn.block").count() === 2 && await page.locator("#incoming-list .pbtn.block").count() === 1, tag + " boutons Bloquer absents");
    check(await page.locator("#friends-list .pbtn.block").first().innerText() === block, tag + " bouton non traduit");
    await noOverflow("liste d'amis"); await shot("amis");
    if (v.mobile){ const h = await page.locator(".pbtn.block").evaluateAll(l => Math.min(...l.map(b => b.getBoundingClientRect().height))); check(h >= 36, tag + " bouton trop petit " + h); }

    // Annuler ne fait rien, puis bloquer un ami
    await page.locator("#friends-list .pbtn.block").first().click(); await wait(200);
    const txt = await dialog().innerText();
    check(txt.includes("Léa Martin") && (fr ? /ne sera pas prévenue/ : /won't be notified/).test(txt) && !/\{x\}/.test(txt), tag + " confirmation : " + txt);
    await shot("dialogue");
    await dialog().getByRole("button", { name: fr ? "Annuler" : "Cancel" }).click(); await wait(200);
    check(!((await simdb()).__blocked || []).length, tag + " annuler a bloqué");
    await page.locator("#friends-list .pbtn.block").first().click(); await dialog().locator(".ok").click(); await wait(900);
    check((await simdb()).__blocked[0].user_id === "ami-lea", tag + " blocage non envoyé");
    check(await page.locator("#feed-list").innerText().then(x => !x.includes("Léa")) && await page.locator("#feed-list .feed-card").count() === 1, tag + " encore dans le fil");
    const rank = await page.evaluate(() => document.getElementById("rank-list").textContent.replace(/\s+/g, " "));
    check(rank.includes("Tom") && !rank.includes("Léa Martin"), tag + " classement : " + rank);
    check(!(await page.evaluate(() => document.getElementById("sw-received").textContent)).includes("Jambes"), tag + " envoi reçu encore affiché");
    check(await page.evaluate(() => CH_FRIENDS.length === 1 && CH_FRIENDS[0].id === "ami-tom"), tag + " encore proposé pour un défi");

    // Section repliée, demande reçue avec un nom piégé
    const box = page.locator("#blocked-box");
    check(await box.isVisible() && !(await box.evaluate(d => d.open)), tag + " section non repliée");
    check((await page.locator("#blocked-title").innerText()).includes((fr ? "Personnes bloquées" : "Blocked people") + " (1)"), tag + " titre de section");
    await page.locator("#incoming-list .pbtn.block").click(); await wait(200);
    check(await dialog().locator("img").count() === 0, tag + " nom piégé interprété dans la confirmation");
    await dialog().locator(".ok").click(); await wait(900);
    check(!(await page.locator("#incoming-list").isVisible()), tag + " demande encore affichée");
    await page.locator("#blocked-title").click(); await wait(200);
    check(await page.locator("#blocked-list .person-row").count() === 2 && await page.locator("#blocked-list img").count() === 0 && !(await page.evaluate(() => window.__xss)), tag + " liste des bloqués");
    await noOverflow("personnes bloquées"); await shot("bloquees");

    // Recherche : le code tapé part avec le blocage ; erreur serveur affichée
    await page.evaluate(() => { window.__calls = []; const o = supabaseClient.rpc; supabaseClient.rpc = (n, a) => { window.__calls.push([n, a]); if (n === "search_users_by_username") return Promise.resolve({ data: [{ id: "ami-tom", username: "tom", full_name: "Tom" }] }); if (n === "block_user" && window.__fail) return Promise.resolve({ data: { ok: false, error: "Trop de personnes bloquées (200 au maximum)." } }); return o(n, a); }; window.__fail = true; });
    await page.fill("#search-input", "tom"); await page.press("#search-input", "Enter"); await wait(400);
    await noOverflow("résultat de recherche"); await shot("recherche");
    await page.locator("#search-results .pbtn.block").click(); await dialog().locator(".ok").click(); await wait(400);
    check((fr ? /200 au maximum/ : /200 at most/).test(await dialog().innerText()), tag + " erreur non affichée"); await dialog().locator(".ok").click(); await wait(200);
    await page.evaluate(() => { window.__fail = false; });
    await page.locator("#search-results .pbtn.block").click(); await dialog().locator(".ok").click(); await wait(900);
    const sent = await page.evaluate(() => window.__calls.filter(c => c[0] === "block_user").pop()[1]);
    check(sent.p_user_id === "ami-tom" && sent.p_query === "tom", tag + " recherche non transmise " + JSON.stringify(sent));
    check(await page.locator("#search-results").innerText() === "", tag + " résultat encore affiché");

    // Débloquer
    if (!(await box.evaluate(d => d.open))) await page.locator("#blocked-title").click();
    for (let n = 3; n > 0; n--){ await page.locator("#blocked-list .pbtn").first().click(); await dialog().locator(".ok").click(); await wait(700); }
    check(!(await simdb()).__blocked.length && !(await box.isVisible()), tag + " déblocage ou section vide encore visible");
    check(!(await simdb()).__friends.length, tag + " l'amitié est revenue toute seule");

    // Défi : participant sans nom
    await page.evaluate(() => { const o = supabaseClient.rpc; supabaseClient.rpc = (n, a) => n === "get_challenge_scores" ? Promise.resolve({ data: [{ user_id: CH_ME_ID, full_name: "Moi", status: "accepted", score: 1 }, { user_id: null, username: null, full_name: null, status: "accepted", score: 3 }] }) : o(n, a); switchSocialTab("defis"); return chToggleScores("c1", "workouts", "ended"); });
    await wait(300);
    const ch = await page.locator("#ch-scores-c1").innerText();
    check(/Participant/.test(ch) && !/null|\?/.test(ch) && await page.locator("#ch-scores-c1 .rank-me-tag").count() === 1, tag + " participant masqué : " + ch);
    await shot("defi");
    check(!errs.length, tag + " erreurs : " + errs.join(" | "));

    // Export
    if (fr && v.mobile){
      const d = await simdb(); d.__blocked = [{ user_id: "ami-lea", name: "Léa Martin", username: "lea", blocked_at: now }];
      await page.evaluate(s => localStorage.setItem("simdb", s), JSON.stringify(d));
      await page.goto(BASE + "settings.html"); await page.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await wait(1500);
      const dl = page.waitForEvent("download", { timeout: 15000 }); await page.evaluate(() => { exportAllData(); });
      const out = JSON.parse(fs.readFileSync(await (await dl).path(), "utf8"));
      check(out.user_blocks && out.user_blocks.length === 1 && out.user_blocks[0].name === "Léa Martin", tag + " blocages absents de l'export");
    }
    await ctx.close();
  }
  await browser.close();
  console.log(`${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
