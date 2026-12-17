// Contrôle de la séance à deux en direct (chantier 20, duo.js) avec la fausse base :
// invitation d'un ami depuis la séance en cours, passage « en direct », séries de l'ami affichées,
// série validée partagée, fin automatique à l'abandon ; bandeau d'invitation reçue (Refuser) ; en anglais.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/duo-check.js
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
    for (const dev of [{ w: 390, h: 844, mobile: true }, { w: 1280, h: 800 }]){
      const ctx = await browser.newContext({ viewport: { width: dev.w, height: dev.h }, hasTouch: !!dev.mobile, isMobile: !!dev.mobile, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" });
      const db = P.buildDb(p);
      (db.profiles || []).forEach(x => { x.tutorial_done_at = new Date().toISOString(); });
      db.__friends = [{ friendship_id: "f1", friend_id: "ami-1", username: "lea", full_name: "Léa", status: "accepted", xp_total: 10 }];
      // séance du jour, pas terminée
      const now = new Date().toISOString();
      db.workouts = (db.workouts || []).concat([{ id: "w-duo", user_id: p.id, name: "Duo test", workout_type: "musculation", scheduled_at: now, completed: false, created_at: now }]);
      db.exercises = (db.exercises || []).concat([{ id: "e-duo", workout_id: "w-duo", name: "Développé couché", sets: 3, reps: 10, position: 0, rest_seconds: 60 }]);
      await ctx.addInitScript(({ s, lang }) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-lang", lang); }, { s: JSON.stringify(db), lang });
      await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
      await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
      const page = await ctx.newPage();
      const errs = []; page.on("pageerror", e => errs.push(e.message.slice(0, 160)));
      const tag = `[${lang} ${dev.w}px]`;

      await page.goto(BASE + "sport.html?start=1", { waitUntil: "load" });
      await page.waitForSelector("#live-overlay.open", { timeout: 8000 }).catch(() => {});
      check(await page.locator("#live-overlay.open").count(), tag + " séance en cours non ouverte");
      await page.waitForSelector(".duo-start", { timeout: 6000 }).catch(() => {});
      check(await page.locator(".duo-start").count(), tag + " bouton Séance à deux absent");
      await page.locator(".duo-start").click().catch(() => {});
      await page.waitForSelector(".duo-friend", { timeout: 4000 }).catch(() => {});
      check(await page.locator(".duo-friend").count() === 1, tag + " liste des amis");
      await page.locator(".duo-friend").first().click().catch(() => {});
      await page.waitForTimeout(800);
      const waiting = await page.locator("#duo-panel").innerText().catch(() => "");
      check(/attente|Waiting/.test(waiting), tag + " pas d'attente après invitation : " + waiting);
      // relecture toutes les 5 s : l'ami (faux) accepte puis valide des séries
      await page.waitForSelector(".duo-panel.live", { timeout: 13000 }).catch(() => {});
      const liveTxt = await page.locator("#duo-panel").innerText().catch(() => "");
      check(/Léa/.test(liveTxt) && /Squat/.test(liveTxt), tag + " séries de l'ami non affichées : " + liveTxt.replace(/\s+/g, " "));
      if (lang === "en") check(/Live with/.test(liveTxt), tag + " texte non traduit : " + liveTxt.replace(/\s+/g, " "));
      // série validée → partagée
      await page.locator(".set-row.current .set-weight").fill("70").catch(() => {});
      await page.locator(".set-row.current .set-reps").fill("8").catch(() => {});
      await page.locator(".set-row.current .set-validate").click().catch(() => {});
      await page.waitForTimeout(800);
      const myCount = await page.evaluate(() => JSON.parse(localStorage.getItem("simdb")).__duo.my_count);
      check(myCount === 1, tag + " série non partagée (" + myCount + ")");
      check(await page.locator("#duo-panel .duo-panel.live").count(), tag + " bloc absent pendant le repos");
      // largeur : rien ne déborde
      const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      check(!over, tag + " débordement horizontal");
      // quitter la séance → fin de la séance à deux
      await page.locator(".live-close").click();
      await page.locator("dialog.app-dialog[open] button.ok").click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(800);
      const st = await page.evaluate(() => JSON.parse(localStorage.getItem("simdb")).__duo.status);
      check(st === "ended", tag + " séance à deux pas terminée à l'abandon (" + st + ")");

      // invitation reçue
      await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("simdb")); d.__duo = null; d.__duoInvites = [{ id: "inv-1", from_name: "Tom", expires_at: new Date(Date.now() + 600000).toISOString() }]; localStorage.setItem("simdb", JSON.stringify(d)); });
      await page.reload({ waitUntil: "load" });
      await page.waitForSelector("#duo-invite", { timeout: 6000 }).catch(() => {});
      const inv = await page.locator("#duo-invite").innerText().catch(() => "");
      check(/Tom/.test(inv), tag + " bandeau d'invitation absent");
      if (lang === "en") check(/invites you/.test(inv), tag + " bandeau non traduit : " + inv);
      await page.locator("#duo-invite .duo-btn.ghost").click().catch(() => {});
      await page.waitForTimeout(500);
      check(!(await page.locator("#duo-invite").count()), tag + " bandeau pas fermé après Refuser");
      check(!errs.length, tag + " erreurs JS : " + errs.join(" | "));
      await ctx.close();
    }
  }
  await browser.close();
  console.log(`${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
