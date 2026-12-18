// Contrôle du partage de recette perso avec un ami (chantier 42, shared-recipes.js) avec la fausse base :
// Recettes : une de « Mes recettes » → « Envoyer à un ami » (amis acceptés seulement, contenu envoyé limité) ;
// reçue : affichée en haut de la page Recettes et dans Social → Flux, « Copier dans mes recettes » crée la
// recette (+ ingrédients) en kind 'recette', Supprimer ; titre protégé (escHtml) ; FR / EN, téléphone / ordinateur.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/share-recipe-check.js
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
  const clickDialog = (page, re) => page.evaluate((src) => {
    const r = new RegExp(src);
    const b = [...document.querySelectorAll("button")].find(x => x.offsetParent && r.test(x.innerText.trim()) && !x.closest(".ch-card"));
    if (b) b.click();
  }, re);

  for (const lang of ["fr", "en"]){
    for (const dev of [{ w: 360, h: 760, mobile: true }, { w: 1280, h: 800 }]){
      const ctx = await browser.newContext({ viewport: { width: dev.w, height: dev.h }, hasTouch: !!dev.mobile, isMobile: !!dev.mobile, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Paris" });
      const db = P.buildDb(p);
      (db.profiles || []).forEach(x => { x.tutorial_done_at = new Date().toISOString(); });
      db.__friends = [
        { friendship_id: "f1", friend_id: "ami-1", username: "lea", full_name: "Léa", status: "accepted", xp_total: 10 },
        { friendship_id: "f2", friend_id: "ami-2", username: "tom", full_name: "Tom", status: "pending", xp_total: 0 }
      ];
      db.recipes = (db.recipes || []).concat([{ id: "r-mine", user_id: p.id, name: "Mon bowl <b>poulet</b>", kind: "recette", parts: 2, category: "plat", prep_min: 15,
        steps: "Cuire le riz\nGriller le poulet", name_en: "My chicken bowl", steps_en: null, created_at: new Date().toISOString() }]);
      db.recipe_items = (db.recipe_items || []).concat([
        { id: "ri-1", recipe_id: "r-mine", food_library_id: null, name: "Poulet", weight_g: 200, calories: 330, protein_g: 62, carbs_g: 0, fat_g: 7 },
        { id: "ri-2", recipe_id: "r-mine", food_library_id: null, name: "Riz", weight_g: 150, calories: 195, protein_g: 4, carbs_g: 42, fat_g: 0.5 }
      ]);
      db.__sharedRec = [
        { id: "sr-1", title: "Cake <i>protéiné</i>", created_at: new Date().toISOString(), copied_at: null, sender_name: "Léa",
          payload: { name_en: "Protein cake", category: "dessert", parts: 4, prep_min: 40, steps: "Mélanger\nCuire 30 min", steps_en: "Mix\nBake 30 min",
            items: [{ name: "Flocons d'avoine", food_library_id: null, weight_g: 120, calories: 450, protein_g: 16, carbs_g: 72, fat_g: 8 },
                    { name: "Oeuf", food_library_id: null, weight_g: 110, calories: 160, protein_g: 14, carbs_g: 1, fat_g: 11 }] } },
        { id: "sr-2", title: "Déjà copiée", created_at: new Date().toISOString(), copied_at: new Date().toISOString(), sender_name: "Léa",
          payload: { name_en: null, category: "plat", parts: 1, prep_min: 5, steps: "", steps_en: null,
            items: [{ name: "Riz", food_library_id: null, weight_g: 100, calories: 130, protein_g: 3, carbs_g: 28, fat_g: 0 }] } }
      ];
      await ctx.addInitScript(({ s, lang }) => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); localStorage.setItem("calosport-lang", lang); }, { s: JSON.stringify(db), lang });
      await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
      await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
      const page = await ctx.newPage();
      page.setDefaultTimeout(5000);
      const errs = []; page.on("pageerror", e => errs.push(e.message.slice(0, 160)));
      const tag = `[${lang} ${dev.w}px]`;
      const simdb = () => page.evaluate(() => JSON.parse(localStorage.getItem("simdb")));
      const noOverflow = async (where) => {
        const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        check(w <= 1, `${tag} débordement horizontal ${where} (${w}px)`);
      };

      // ---- Recettes : reçue affichée (seulement celle pas encore copiée) ----
      await page.goto(BASE + "recettes.html", { waitUntil: "load" });
      await page.waitForSelector("#sr-received .sr-card", { timeout: 8000 }).catch(() => {});
      check(await page.locator("#sr-received .sr-card").count() === 1, tag + " Recettes : reçue non affichée (ou copiée affichée)");
      const recTxt = await page.locator("#sr-received").innerText().catch(() => "");
      if (lang === "fr") check(/Cake <i>protéiné<\/i>/.test(recTxt), tag + " titre non protégé (escHtml) : " + recTxt.slice(0, 120));
      else check(/Protein cake/.test(recTxt) && /Recipes from your friends/i.test(recTxt) && /Copy to my recipes/.test(recTxt), tag + " Recettes non traduit : " + recTxt.replace(/\s+/g, " ").slice(0, 200));
      await noOverflow("Recettes (reçue)");

      // ---- Recettes : envoyer une de mes recettes ----
      await page.evaluate(() => openRecipe("u-r-mine"));
      await page.waitForTimeout(300);
      const sendBtn = page.locator("#rec-detail .rec-own-actions button", { hasText: /Envoyer à un ami|Send to a friend/ });
      check(await sendBtn.count() === 1, tag + " bouton Envoyer à un ami absent");
      const bh = await sendBtn.evaluate(b => b.getBoundingClientRect().height).catch(() => 0);
      check(bh >= 44, tag + " bouton trop petit : " + bh);
      await noOverflow("fiche recette");
      await sendBtn.click().catch(() => {});
      await page.waitForSelector("#sr-friends .sr-friend", { timeout: 4000 }).catch(() => {});
      check(await page.locator("#sr-friends .sr-friend").count() === 1, tag + " liste des amis (seulement les acceptés)");
      check(await page.locator("#sr-send-overlay").evaluate(el => { const r = el.querySelector(".rec-sheet").getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + 30); return el.contains(top); }).catch(() => false), tag + " fenêtre d'envoi cachée derrière la fiche");
      if (lang === "en") check(/Your friend receives a copy/.test(await page.locator("#sr-send-overlay").innerText().catch(() => "")), tag + " fenêtre d'envoi non traduite");
      await noOverflow("fenêtre d'envoi");
      // sans ami coché → message
      await page.locator("#sr-send-go").click().catch(() => {});
      await page.waitForTimeout(300);
      await clickDialog(page, "^(OK|Ok)$");
      await page.waitForTimeout(200);
      let d = await simdb();
      check(!(d.__sharedRecOut || []).length, tag + " envoi fait sans ami coché");
      await page.locator("#sr-friends input").first().check().catch(() => {});
      await page.locator("#sr-send-go").click().catch(() => {});
      await page.waitForTimeout(600);
      await clickDialog(page, "^(OK|Ok)$");
      d = await simdb();
      const sent = (d.__sharedRecOut || [])[0];
      check(sent && sent.to === "ami-1" && sent.title === "Mon bowl <b>poulet</b>", tag + " envoi non fait : " + JSON.stringify(d.__sharedRecOut || null).slice(0, 200));
      if (sent){
        const pl = sent.payload;
        check(pl.items.length === 2 && pl.items[0].weight_g === 200 && pl.parts === 2 && pl.name_en === "My chicken bowl" && /Cuire le riz\nGriller/.test(pl.steps), tag + " contenu envoyé incorrect : " + JSON.stringify(pl).slice(0, 300));
        check(!/user_id|recipe_id/.test(JSON.stringify(pl)), tag + " identifiants envoyés");
      }
      check(!(await page.locator("#sr-send-overlay.open").count()), tag + " fenêtre restée ouverte après envoi");

      // ---- Recettes : copier la reçue → dans Mes recettes ----
      await page.evaluate(() => closeRecipe());
      const nR = (await simdb()).recipes.length;
      await page.locator("#sr-card-sr-1 .pbtn.accept").click().catch(() => {});
      await page.waitForTimeout(900);
      d = await simdb();
      const nr = d.recipes.slice(nR);
      check(nr.length === 1 && nr[0].kind === "recette" && nr[0].name === "Cake <i>protéiné</i>" && nr[0].parts === 4 && nr[0].category === "dessert" && nr[0].user_id === p.id, tag + " recette non copiée : " + JSON.stringify(nr).slice(0, 200));
      if (nr[0]){
        const its = d.recipe_items.filter(i => i.recipe_id === nr[0].id);
        check(its.length === 2 && its.some(i => Number(i.calories) === 450), tag + " ingrédients copiés : " + its.length);
      }
      check(await page.locator("#rec-overlay.open").count() === 1, tag + " recette copiée non ouverte");
      check(await page.locator("#sr-received .sr-card").count() === 0, tag + " reçue toujours affichée après copie");
      await page.evaluate(() => closeRecipe());

      // ---- Social : les deux reçues, suppression ----
      await page.goto(BASE + "social.html", { waitUntil: "load" });
      await page.waitForSelector("#sr-received .sr-card", { timeout: 8000 }).catch(() => {});
      check(await page.locator("#sr-received .sr-card").count() === 2, tag + " Social : reçues non affichées");
      check(/✓/.test(await page.locator("#sr-card-sr-1").innerText().catch(() => "")), tag + " pas de « Copié »");
      await page.locator("#sr-card-sr-1 summary").click().catch(() => {});
      await page.waitForTimeout(200);
      const det = await page.locator("#sr-card-sr-1").innerText().catch(() => "");
      check(lang === "fr" ? /4 parts/.test(det) && /Mélanger/.test(det) : /4 servings/.test(det) && /Mix/.test(det), tag + " détail de la recette : " + det.replace(/\s+/g, " ").slice(0, 200));
      await noOverflow("Social");
      await page.locator("#sr-card-sr-2 .pbtn.remove").click().catch(() => {});
      await page.waitForTimeout(300);
      await clickDialog(page, "^(Supprimer|Delete)$");
      await page.waitForTimeout(500);
      check(await page.locator("#sr-received .sr-card").count() === 1, tag + " envoi non supprimé");
      check(!((await simdb()).__sharedRec || []).some(x => x.id === "sr-2"), tag + " envoi non supprimé en base");
      check(!errs.length, tag + " erreurs JS : " + errs.join(" | "));
      await ctx.close();
    }
  }
  await browser.close();
  console.log(`${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
