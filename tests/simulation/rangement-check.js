// Test « Pages rangées en onglets » (chantier 86, page-tabs.js) avec la fausse base bien remplie de rangement-lib.js
//  longueur : hauteur de chaque onglet en 390 × 844, rien ne déborde en largeur (320 à 1280 px, texte très grand, anglais)
//  usage    : clic, clavier, rechargement, retour arrière, ancres et ?tab=, choix de l'usage, contenu complet, cartes repliées
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/rangement-check.js (PART=longueur | usage)
const { open, close, height, BASE } = require("./rangement-lib.js");
const { PART } = process.env;
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const errors = [];
async function pool(jobs, run){ const todo = [...jobs]; await Promise.all([1, 2, 3, 4].map(async () => { while (todo.length){ const j = todo.shift(); await run(j).catch(e => ok(false, JSON.stringify(j) + " : " + e.message.split("\n")[0])); } })); }

// [adresse, écrans de téléphone au plus avec un compte bien rempli]
const TABS = [
  ["sport.html", 2.2], ["sport.html?tab=programmes", 1.3], ["sport.html?tab=resultats", 1.5],
  ["progress.html", 2.1], ["progress.html?tab=sport", 2.1], ["progress.html?tab=habitudes", 2.3], ["progress.html?tab=succes", 2],
  ["settings.html", 1.6], ["recettes.html", 2.8], ["objectifs.html", 2.9], ["index.html", 4],
  ["calories.html", 2.3], ["calories.html?tab=raccourcis", 2.1], ["calories.html?tab=supplements", 1.5],
];

(async () => {
  if (!PART || PART === "longueur"){
    await pool(TABS, async ([u, max]) => {
      const { ctx, page } = await open(u, { errors, wait: 3000 }), h = await height(page);
      ok(h <= max, `${u} : ${h.toFixed(2)} écrans (${max} au plus)`); await ctx.close();
    });
    const views = [["320", { w: 320 }], ["360", { w: 360 }], ["768", { w: 768 }], ["1280", { w: 1280 }], ["390 très grand", { size: "xlarge" }], ["360 anglais", { w: 360, lang: "en" }], ["320 très grand anglais", { w: 320, size: "xlarge", lang: "en" }]];
    await pool(["sport.html", "progress.html", "calories.html", "settings.html", "objectifs.html", "index.html"].flatMap(u => views.map(v => [u, v])), async ([u, [name, o]]) => {
      const { ctx, page } = await open(u, { ...o, errors, wait: 1800 });
      const bad = [], wide = () => page.evaluate(() => document.scrollingElement.scrollWidth - document.documentElement.clientWidth);
      if (!await page.locator(".ptab").count()){
        await page.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; })); await page.waitForTimeout(200);
        const w = await wide(); ok(w <= 1, `${u} ${name} : tout ouvert, aucun débordement (${w})`); await ctx.close(); return;
      }
      for (const id of await page.locator(".ptab").evaluateAll(l => l.map(b => b.id))){
        await page.locator("#" + id).click(); await page.waitForTimeout(150);
        const r = await page.evaluate(() => { const z = document.scrollingElement; return { over: z.scrollWidth - document.documentElement.clientWidth, cut: [...document.querySelectorAll(".ptab")].filter(b => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().height < 43.5).map(b => b.innerText) }; });
        if (r.over > 1 || r.cut.length) bad.push(`${id} +${r.over} ${r.cut}`);
      }
      ok(!bad.length, `${u} ${name} : aucun débordement, onglets entiers et assez hauts ${bad.join(" ; ")}`); await ctx.close();
    });
  }

  if (!PART || PART === "usage"){
    const sel = (page) => page.locator('.ptab[aria-selected="true"]').getAttribute("data-ptab");
    const vis = (page, s) => page.locator(s).first().isVisible();
    const parts = [
      async () => { // clic, adresse, rechargement, retour arrière, menu
        const { ctx, page } = await open("sport.html", { errors });
        ok(await sel(page) === "seance" && await vis(page, "#workout-hero-container") && !await vis(page, "#strength-goals-card"), "Sport s'ouvre sur « Ma séance »");
        await page.evaluate(() => scrollTo(0, 900)); await page.evaluate(() => document.querySelector("#sport-tab-resultats").click());
        const top = await page.evaluate(() => document.querySelector(".page-tabs").getBoundingClientRect().top);
        ok(await sel(page) === "resultats" && /\?tab=resultats$/.test(page.url()) && top >= 0 && top < 400, "changer d'onglet : adresse à jour, retour en haut du contenu");
        await page.reload(); await page.waitForTimeout(800);
        ok(await sel(page) === "resultats" && await vis(page, "#strength-goals-card"), "rechargement : même onglet");
        await page.goto(BASE + "calendar.html"); await page.goBack(); await page.waitForTimeout(800);
        ok(await sel(page) === "resultats", "retour arrière : même onglet");
        await page.locator('.bn-item[href="sport.html"]').click(); await page.waitForTimeout(800);
        ok(await sel(page) === "seance", "menu du bas : premier onglet");
        await page.goto(BASE + "sport.html?tab=nimporte"); await page.waitForTimeout(500);
        ok(await sel(page) === "seance", "onglet inconnu dans l'adresse : premier onglet");
        await ctx.close();
      },
      async () => { // clavier, rôles
        const { ctx, page } = await open("progress.html", { errors });
        await page.locator("#prog-tab-corps").focus();
        await page.keyboard.press("ArrowRight"); const a = await sel(page);
        await page.keyboard.press("End"); const b = await sel(page);
        await page.keyboard.press("ArrowRight"); const c = await sel(page);
        await page.keyboard.press("ArrowLeft"); const d = await sel(page);
        ok(a === "sport" && b === "succes" && c === "corps" && d === "succes", `flèches, Début et Fin (${[a, b, c, d]})`);
        ok(await page.evaluate(() => document.activeElement.id === "prog-tab-succes" && document.querySelectorAll('.ptab[tabindex="0"]').length === 1 && [...document.querySelectorAll(".ptab")].every(t => { const p = document.getElementById(t.getAttribute("aria-controls")); return p && p.getAttribute("role") === "tabpanel" && p.getAttribute("aria-labelledby") === t.id; })), "un seul onglet dans l'ordre de tabulation, panneaux reliés");
        await page.locator("#prog-tab-habitudes").click(); await page.waitForTimeout(500);
        ok(await page.evaluate(() => { const r = document.getElementById("reg-scroll"); return r.scrollWidth <= r.clientWidth || r.scrollLeft > 0; }), "calendrier de régularité calé sur les dernières semaines");
        ok(await page.locator("#cal-chart cal-chart svg").first().evaluate(s => s.getBoundingClientRect().width) > 200, "graphique dessiné à l'ouverture de l'onglet");
        await page.locator("#prog-tab-succes").click();
        ok(await page.locator(".badge-tile").count() === 4 && await page.locator(".badge-tile.locked").count() >= 1, "succès : les 4 prochains");
        await page.locator("#badge-more").click();
        ok(await page.locator(".badge-tile").count() === 30, "« Voir les 30 succès » : liste entière"); await ctx.close();
      },
      async () => { // cartes repliées, choix gardé
        const { ctx, page } = await open("progress.html", { errors });
        ok(!await vis(page, "#measure-chips") && await vis(page, "#measure-delta"), "mesures repliées, dernier chiffre visible");
        await page.locator("details:has(#measure-chips) > summary").click();
        ok(await vis(page, "#measure-chips"), "un appui ouvre la carte");
        await page.reload(); await page.waitForTimeout(800); ok(await vis(page, "#measure-chips"), "carte laissée ouverte : ouverte au retour");
        await page.locator("details:has(#measure-chips) > summary").click(); await page.reload(); await page.waitForTimeout(800);
        ok(!await vis(page, "#measure-chips"), "refermée : fermée au retour"); await ctx.close();
      },
      async () => { // ancres et anciens liens
        for (const [u, s, name] of [["progress.html?photo=1#photos", "#photo-mode-x, .photo-mode", "rappel photo"], ["progress.html#reg-card", "#reg-card", "ancre dans Habitudes"], ["calories.html#prepared-section", "#prepared-section", "plats préparés"],
          ["calories.html?tab=supplements", "#supp-my-list", "notification compléments"], ["calories.html?add=1", "#modal-overlay.open", "raccourci repas"], ["sport.html?start=1", "#live-overlay.open", "raccourci séance"],
          ["calories.html?tab=raccourcis&jour=2026-12-20", "#copy-day-row", "onglet et jour passé"]]){
          const { ctx, page } = await open(u, { errors, wait: 2500 }); ok(await vis(page, s), `${name} (${u})`);
          if (/#/.test(u)){ const y = await page.locator(s).first().evaluate(e => e.getBoundingClientRect().top); ok(y > -200 && y < 844, `… à l'écran (${Math.round(y)} px)`); }
          await ctx.close();
        }
      },
      async () => { // choix de l'usage
        let { ctx, page } = await open("progress.html?tab=sport", { mode: "nutrition", errors });
        ok(!await vis(page, "#prog-tab-sport") && await sel(page) === "corps", "calories seules : pas d'onglet Sport, on arrive sur Corps");
        await page.locator("#prog-tab-habitudes").click();
        ok(await vis(page, "#report-link") && await vis(page, "#cal-avg") && !await vis(page, "#trend-7d"), "… bilan mensuel et calories dans Habitudes"); await ctx.close();
        ({ ctx, page } = await open("progress.html", { mode: "sport", errors }));
        const empty = []; for (const id of await page.locator(".ptab:visible").evaluateAll(l => l.map(b => b.id))){ await page.locator("#" + id).click(); if (!await page.locator(".ptab-panel:visible .card:visible").count()) empty.push(id); }
        ok(!empty.length && !await vis(page, "#cal-avg"), "sport seul : aucun onglet vide"); await ctx.close();
      },
      async () => { // Nutrition : repas vides et remplis, habituels proposés dans Mon jour, boissons
        const { ctx, page } = await open("calories.html", { errors, wait: 2500 });
        const g = await page.locator(".meal-group").evaluateAll(l => l.map(e => ({ h: e.offsetHeight, items: e.querySelectorAll(".food-item").length, prop: !!e.querySelector(".rp-eat"), add: e.querySelectorAll(".add-meal-btn").length })));
        ok(g.length === 5 && g.every(x => x.add === 1) && g.filter(x => !x.items && !x.prop).every(x => x.h <= 60), "un repas vide tient sur une ligne, avec « ＋ »");
        ok(g[2].prop, "repas habituel proposé dans Mon jour, au Goûter");
        ok(await page.locator(".food-item").first().evaluate(e => !!e.querySelector(".food-fav") && !!e.querySelector(".food-delete") && !!e.querySelector("[onclick^=openMealEdit]")), "un aliment garde favori, supprimer et modifier");
        await page.locator(".add-meal-btn").nth(3).click(); await page.waitForTimeout(200);
        ok(await page.locator("#m-type").inputValue() === "diner", "« ＋ » du dîner ajoute au dîner"); await page.evaluate(() => closeModal());
        await page.locator("#tab-raccourcis-btn").click();
        ok(await page.locator(".drink-chip:not(.more)").count() === 8, "8 boissons d'abord"); await page.locator("#drinks-more").click();
        ok(await page.locator(".drink-chip").count() === 20, "… puis toutes"); await ctx.close();
      },
      async () => { // Sport : récupération
        const { ctx, page } = await open("sport.html", { errors, wait: 2500 });
        ok(!await vis(page, ".bm-svg") && await vis(page, ".pain-add-btn") && !/Prêt\b/.test(await page.locator("#recovery-card").innerText()), "récupération : muscles fatigués seulement, douleur à un appui");
        await page.locator("#body-map > summary").click(); ok(await vis(page, ".bm-svg") && await vis(page, ".recovery-row"), "« Voir la carte du corps » : carte et liste entière");
        await page.evaluate(async () => renderRecovery((await supabaseClient.auth.getSession()).data.session.user)); await page.waitForTimeout(500);
        ok(await vis(page, ".bm-svg"), "… reste ouverte quand la carte est redessinée"); await ctx.close();
      },
      async () => { // Réglages : rubriques, liens directs, mémoire pendant la visite
        let { ctx, page } = await open("settings.html", { errors });
        ok(await page.locator(".settings-group").count() === 13 && await page.locator("details.settings-group[open]").count() === 0, "Réglages : 13 rubriques, toutes repliées");
        await page.locator(".settings-group", { hasText: "Apparence" }).first().locator("summary").click(); ok(await vis(page, "#theme-dark"), "un appui ouvre la rubrique");
        await page.reload(); await page.waitForTimeout(900); ok(await vis(page, "#theme-dark"), "rubrique encore ouverte après un rechargement (changement de langue)"); await ctx.close();
        for (const [h, s] of [["usage", "#app-mode-pref"], ["diet", "#diet-rows input"], ["pause", "#pause-box input"], ["cycle", "#cycle-box input"], ["gym", "#gym-settings"], ["privacy-group", "[onclick^=exportAll]"]]){
          ({ ctx, page } = await open("settings.html#" + h, { errors })); const sel = h === "diet" ? "#diet-rows label" : h === "pause" || h === "cycle" ? `#${h}-box .settings-row` : s;
          ok(await vis(page, sel), `settings.html#${h} ouvre la rubrique`); await ctx.close();
        }
      },
      async () => { // Recettes : 10, puis plus ; un filtre repart à 10
        const { ctx, page } = await open("recettes.html", { errors }), n = () => page.locator("#rec-list .rec-card").count(), all = await page.evaluate(() => RECIPES.length);
        ok(await n() === 10 && (await page.locator("#rec-count").innerText()).includes(all), "10 recettes, total affiché"); await page.locator("#rec-more").click();
        ok(await n() === 20 && (await page.locator("#rec-more").innerText()).includes(`(${all - 20})`), "« Voir plus » : 20, puis le reste annoncé");
        await page.evaluate(() => setCat("dessert")); const d = await n(); ok(d <= 10, "changer de filtre repart au début (" + d + ")");
        await page.evaluate(() => setCat("all")); for (let i = 10; i < all; i += 10) await page.locator("#rec-more").click(); ok(await n() === all && !await vis(page, "#rec-more"), "tout est atteignable, puis le bouton disparaît");
        await page.fill("#rec-search", "chili"); ok(await n() >= 1 && await n() <= 10, "la recherche porte sur toutes les recettes"); await ctx.close();
      },
      async () => { // Objectifs, Accueil
        let { ctx, page } = await open("objectifs.html", { errors }); ok(!await vis(page, "#water-goal") && await vis(page, "#activity-level"), "Objectifs : réglages avancés repliés");
        await page.locator("#adv > summary").click(); ok(await vis(page, "#protein-range") && await vis(page, "#water-goal") && await vis(page, "#weekly-goal") && await vis(page, "#pill-cycle-on") && await vis(page, "#sleep-goal"), "… un appui les montre tous"); await ctx.close();
        ({ ctx, page } = await open("objectifs.html", { mode: "sport", errors })); ok(await vis(page, "#weekly-goal"), "carnet de sport seul : objectif de séances visible d'emblée"); await ctx.close();
        ({ ctx, page } = await open("index.html", { errors, wait: 3000 })); await page.keyboard.press("Escape"); await page.waitForTimeout(300);
        for (const s of [".wr-tile", "#sleep-day"]) ok(!await vis(page, s), "Accueil : replié au départ " + s); ok(await vis(page, ".wr-verdict") && await vis(page, "#sleep-duration"), "… le résumé reste visible");
        await page.locator(".week-recap > summary").click(); ok(await page.locator(".wr-tile:visible").count() === 9, "« Ta semaine » : les 9 chiffres");
        await page.evaluate(() => setWeekRecap(1)); await page.waitForTimeout(700); ok(await page.locator(".wr-tile:visible").count() === 9, "… reste ouvert en changeant de semaine");
        await page.reload(); await page.waitForTimeout(3000); await page.keyboard.press("Escape"); ok(await page.locator(".wr-tile:visible").count() === 9 && !await vis(page, "#sleep-day"), "Accueil : carte laissée ouverte gardée au rechargement, les autres repliées");
        await page.evaluate(() => quickSleep()); ok(await vis(page, "#sleep-day"), "bouton « + » → « Ma nuit » ouvre la carte");
        ok(!await vis(page, "#water-custom-input"), "eau : autre quantité repliée"); await page.locator("#water-more summary").click(); await page.fill("#water-custom-input", "330"); await page.locator(".water-custom-btn").click(); await page.waitForTimeout(500);
        ok(!await page.locator("#water-undo").isDisabled(), "… quantité ajoutée, annulation possible");
        await page.evaluate(() => { document.getElementById("water-more").open = false; quickWaterCustom(); }); await page.waitForTimeout(600); ok(await page.evaluate(() => document.activeElement.id) === "water-custom-input", "bouton « + » → autre quantité : le champ s'ouvre"); await ctx.close();
      },
      async () => { // compte vide
        for (const u of ["sport.html", "progress.html", "calories.html"]){
          const { ctx, page } = await open(u, { empty: true, errors }); let n = 0;
          for (const id of await page.locator(".ptab").evaluateAll(l => l.map(b => b.id))){ await page.locator("#" + id).click(); if ((await page.locator(".ptab-panel:visible").innerText()).trim().length > 40) n++; }
          ok(n === await page.locator(".ptab").count(), `${u}, compte vide : chaque onglet dit quelque chose`); await ctx.close();
        }
      },
    ];
    await pool(parts.map((f, i) => i), i => parts[i]());
  }
  ok(!errors.length, "aucune erreur JavaScript " + [...new Set(errors)].join(" | "));
  await close();
  console.log(fails ? `${fails} échec(s)` : "Tout est bon."); process.exit(fails ? 1 : 0);
})();
