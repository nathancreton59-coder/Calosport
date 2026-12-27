// Test « Dates de péremption dans Mon frigo » (chantier 68) : vrai code de la page Recettes, fausse API Supabase, horloge simulée.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/peremption-check.js
// Plus rapide, une partie par processus : PART=1 (parcours), 2 (minuit), 3 (données abîmées, onglets), 4 (classement), 5 (hors ligne)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, api, session } = require("./fake-api.js");
const KEY = "calosport-frigo-" + UID;
let fails = 0; const ok = (c, msg) => { console.log((c ? "OK   " : "ÉCHEC ") + msg); if (!c) fails++; };
const errors = [], part = n => !process.env.PART || process.env.PART === String(n);

async function open(browser, { lang = "fr", width = 390, tz = "Europe/Paris", at = null, saved = null, theme = "light" } = {}){
  db.profiles[0].diet_prefs = []; db.profiles[0].theme_preference = theme; db.meal_plans = [];
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US", timezoneId: tz, deviceScaleFactor: process.env.SHOT_DIR ? 2 : 1 });
  await ctx.route(SB + "/**", api);
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
  const s = session(3600); s.expires_at = 4102444800; s.expires_in = 1e8;
  await ctx.addInitScript(([k, s, l, fk, saved, th]) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, s);
    localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th);
    if (saved !== null && localStorage.getItem(fk) === null) localStorage.setItem(fk, saved);
  }, ["sb-chudgiyvesnjftggbpyx-auth-token", JSON.stringify(s), lang, KEY, saved === null ? null : typeof saved === "string" ? saved : JSON.stringify(saved), theme]);
  const page = await ctx.newPage();
  if (at) await page.clock.install({ time: new Date(at) });
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push(m.text()); });
  page.go = async () => { await page.goto(BASE + "recettes.html?tab=frigo"); await page.waitForFunction(() => typeof fdToday !== "undefined" && fdToday !== null, null, { polling: 100 }); await page.waitForTimeout(600); };
  await page.go();
  return { ctx, page };
}
const stored = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const states = page => page.evaluate(() => Object.fromEntries(Object.keys(FRIGO_DATES).map(k => [k, fdState(k)])));
const shot = async (page, name) => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }); };
const NOON = "2026-12-22T12:00:00+01:00";

(async () => {
  const browser = await chromium.launch();

  // 1. Parcours complet, FR / EN, plusieurs largeurs, thèmes
  if (part(1)) for (const [lang, width, theme] of [["fr", 390, "light"], ["en", 390, "dark"], ["fr", 320, "dark"], ["fr", 1280, "light"]]){
    const tag = `[${lang} ${width} ${theme}]`;
    const { ctx, page } = await open(browser, { lang, width, theme, at: NOON, saved: ["poulet", "riz", "lait", "feta", "thon"] });
    const outgoing = []; page.on("request", r => { if (r.method() !== "GET" && r.url().startsWith(SB + "/rest/")) outgoing.push(r.url()); });
    ok((await page.locator('.fr-ing[aria-pressed="true"]').count()) === 5 && !(await page.locator("#fr-first").innerText()), `${tag} ancienne liste sans date : reprise telle quelle, aucun bloc`);
    const before = await page.evaluate(() => frigoRank().map(x => x.r.id));
    await page.locator("#fd-btn").click();
    ok((await page.locator(".fd-food").count()) === 5, `${tag} la fenêtre montre les 5 aliments cochés`);
    await page.locator('.fd-food[data-k="feta"] .fd-food-btn').click();
    ok((await page.locator('[data-t="dlc"]').getAttribute("aria-pressed")) === "true", `${tag} « à consommer jusqu'au » choisi par défaut`);
    await page.locator('.fd-food[data-k="feta"] [data-n="3"]').click();
    ok(JSON.stringify((await stored(page))[5]) === '{"k":"feta","d":"2026-12-25","t":"dlc"}', `${tag} raccourci 3 jours = 25 déc., rangé avec la liste`);
    await shot(page, `peremption-fenetre-${lang}-${width}`);
    await page.locator('.fd-food[data-k="lait"] .fd-food-btn').click();
    await page.locator('.fd-food[data-k="lait"] [data-n="7"]').click();
    await page.locator('.fd-food[data-k="poulet"] .fd-food-btn').click();
    await page.locator('.fd-food[data-k="poulet"] input').fill("2026-12-21");
    await page.locator('.fd-food[data-k="thon"] .fd-food-btn').click();
    await page.locator('.fd-food[data-k="thon"] [data-t="ddm"]').click();
    await page.locator('.fd-food[data-k="thon"] input').fill("2026-12-01");
    ok(JSON.stringify(await states(page)) === '{"feta":"soon","lait":"later","poulet":"expired","thon":"soon"}', `${tag} états : ${JSON.stringify(await states(page))}`);
    await page.keyboard.press("Escape");
    ok(!(await page.locator("#fd-overlay").isVisible()), `${tag} Échap ferme la fenêtre`);
    const bad = await page.locator(".fd-box.bad").innerText(), first = await page.locator(".fd-box:not(.bad)").innerText();
    ok(bad.includes(lang === "fr" ? "À jeter" : "Throw away") && bad.includes(lang === "fr" ? "Poulet" : "Chicken"), `${tag} poulet dépassé : à jeter`);
    ok(first.includes(lang === "fr" ? "souvent encore bon" : "often still fine") && first.includes("Feta") && !/Poulet|Chicken|Lait|milk/.test(first), `${tag} à cuisiner en premier : thon (de préférence avant) et feta seulement`);
    if (lang === "en"){ const all = await page.locator("#fr-first").innerText() + await page.locator("#fr-results").innerText(); ok(!/[éèà]|Modifier|jours|utiliser|manque/.test(all.replace(/Sauté|purée/gi, "")), `${tag} pas de français restant`); }
    const r = await page.evaluate(() => frigoRank().map(x => ({ id: x.r.id, first: x.first, missing: x.missing, keys: x.keys })));
    const nb = r.findIndex(x => !x.first.length);
    ok(r[0].first.length > 0 && r.some((x, i) => i < 8 && x.first.includes("feta")) && r.some((x, i) => i < 8 && x.first.includes("thon")), `${tag} recettes avec thon et feta en tête (${nb < 0 ? r.length : nb})`);
    ok(r.filter(x => x.keys.includes("poulet")).every(x => x.missing.includes("poulet")), `${tag} poulet dépassé jamais compté comme disponible`);
    ok(before.join() !== r.map(x => x.id).join() && (await page.locator(".fd-badge").count()) > 0, `${tag} le classement a changé, étiquette sur les cartes`);
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${tag} pas de débordement`);
    const small = await page.locator(".fd-acts button, #fr-head button").evaluateAll(l => l.filter(b => b.getBoundingClientRect().height < 36).length);
    ok(small === 0, `${tag} boutons ≥ 36 px`);
    await page.evaluate(() => window.scrollTo(0, 300)); await shot(page, `peremption-${lang}-${width}`);
    if (process.env.SHOT_DIR){ await page.locator(".fr-results").scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector(".fr-title").scrollIntoView()); await shot(page, `peremption-recettes-${lang}-${width}`); }
    // Rechargement, puis aliment retiré
    await page.go();
    ok(Object.keys(await states(page)).length === 4, `${tag} dates gardées après rechargement`);
    await page.locator('.fd-row[data-k="poulet"] button').nth(1).click();
    ok(!(await page.locator(".fd-box.bad").count()) && !JSON.stringify(await stored(page)).includes("poulet"), `${tag} « Je l'ai jeté » : aliment et date retirés`);
    await page.locator('.fr-ing[data-k="feta"]').click(); await page.locator('.fr-ing[data-k="feta"]').click();
    ok(!(await states(page)).feta, `${tag} décoché puis recoché : l'ancienne date ne revient pas`);
    ok(!outgoing.some(u => !/meal_plans|profiles|rpc\/(get_|my_plus)/.test(u)), `${tag} rien d'envoyé au serveur`);
    await ctx.close();
  }

  // 2. Minuit : page restée ouverte ; dernier jour compris ; heure d'été
  if (part(2)) for (const [tz, at, day] of [["Europe/Paris", "2026-12-24T23:58:00+01:00", "2026-12-24"], ["America/Los_Angeles", "2026-12-24T23:58:00-08:00", "2026-12-24"], ["Pacific/Auckland", "2026-12-24T23:58:00+13:00", "2026-12-24"], ["Europe/Paris", "2026-03-28T23:58:00+01:00", "2026-03-28"], ["Europe/Paris", "2026-10-24T23:58:00+02:00", "2026-10-24"]]){
    const { ctx, page } = await open(browser, { tz, at, saved: ["poulet", "riz", "lait", { k: "poulet", d: day, t: "dlc" }, { k: "lait", d: day, t: "ddm" }] });
    const a = JSON.stringify(await states(page));
    const plus = await page.evaluate(() => [fdIn(1), fdIn(3), fdIn(7), fdNum(fdIn(7)) - fdNum(localISODate())].join(" "));
    await page.clock.runFor(180000);
    const b = JSON.stringify(await states(page));
    ok(a === '{"poulet":"soon","lait":"soon"}' && b === '{"poulet":"expired","lait":"soon"}' && (await page.locator(".fd-box.bad").count()) === 1, `[${tz} ${day}] dernier jour bon à 23 h 58, à jeter après minuit sans recharger (${plus})`);
    await ctx.close();
  }

  // 3. Données abîmées : sorte inconnue = la plus prudente ; dates impossibles et aliments non cochés ignorés
  if (part(3)) { const { ctx, page } = await open(browser, { at: NOON, saved: ["poulet", "riz", "lait", null, 4, { k: "poulet", d: "2026-12-20", t: "?" }, { k: "riz", d: "2026-02-31", t: "ddm" }, { k: "lait", d: "<img src=x>" }, { k: "feta", d: "2026-12-23", t: "dlc" }] });
    ok(JSON.stringify(await states(page)) === '{"poulet":"expired"}', "données abîmées : dans le doute, « à consommer jusqu'au » ; le reste ignoré");
    // saisie de l'année au clavier : années impossibles ignorées, champ non redessiné
    await page.evaluate(() => fdOpen("riz"));
    await page.evaluate(() => { window.inp = document.querySelector("#fd-list input"); fdPick("riz", "0002-12-24"); fdPick("riz", "0202-12-24"); });
    ok(!(await states(page)).riz, "année en cours de saisie : ignorée");
    await page.evaluate(() => fdPick("riz", "2026-12-24"));
    ok((await states(page)).riz === "soon" && await page.evaluate(() => window.inp.isConnected), "date complète : prise en compte sans perdre le champ");
    await page.locator('.fd-food[data-k="riz"] [data-t="ddm"]').click();
    ok((await stored(page)).some(x => x && x.k === "riz" && x.t === "ddm" && x.d === "2026-12-24"), "changer la sorte garde la date");
    await page.locator('.fd-pick .mp-mini').click();
    ok(!(await states(page)).riz && (await stored(page)).includes("riz"), "« Enlever la date » garde l'aliment coché");
    // deuxième onglet
    const p2 = await ctx.newPage(); await p2.goto(BASE + "calosport-icon.svg");
    await p2.evaluate(k => localStorage.setItem(k, JSON.stringify(["riz", { k: "riz", d: "2026-12-23", t: "dlc" }])), KEY);
    await page.waitForTimeout(400);
    ok(JSON.stringify(await states(page)) === '{"riz":"soon"}', "autre onglet : la page reprend la nouvelle liste");
    await ctx.close(); }
  if (part(3)) { const { ctx, page } = await open(browser, { at: NOON, saved: "{pas du json" }); ok(await page.locator(".fr-ing").count() > 50, "copie illisible : la page s'affiche"); await ctx.close(); }

  // 4. Beaucoup d'aliments pressés : 8 recettes remontées au plus, aucune perdue ; régime respecté
  if (part(4)) { const { ctx, page } = await open(browser, { at: NOON, saved: ["oignon", "oeuf", "lait", "poulet", "riz", "endive", ...["oignon", "oeuf", "lait", "endive"].map((k, i) => ({ k, d: "2026-12-2" + (3 + (i % 2)), t: "dlc" }))] });
    const r = await page.evaluate(() => { const x = frigoRank(); return { n: x.length, top: x.slice(0, 8).map(y => y.first), rest: x.slice(8).map(y => y.missing.length) }; });
    ok(r.n === 24 && r.top.every(f => f.length) && ["oignon", "oeuf", "lait", "endive"].every(k => r.top.some(f => f.includes(k))), "chaque aliment pressé a au moins une recette dans les 8 premières");
    ok(r.rest.every((v, i) => !i || r.rest[i - 1] <= v), "ensuite, classement habituel");
    ok(await page.evaluate(() => { DIET_PREFS = ["vegetarien"]; return frigoRank().every(x => recipeFitsDiet(x.r, DIET_PREFS)); }), "régime toujours respecté");
    await ctx.close(); }

  // 5. Hors ligne : ajout d'une date sans réseau, puis rechargement
  if (part(5)) { const { ctx, page } = await open(browser, { saved: ["poulet", "riz"] });
    await page.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.ready); await page.waitForTimeout(6000);
    await page.go(); await ctx.setOffline(true);
    await page.locator("#fd-btn").click(); await page.locator('.fd-food[data-k="poulet"] .fd-food-btn').click(); await page.locator('[data-n="1"]').click();
    await shot(page, "peremption-hors-ligne");
    let loaded = true; try { await page.go(); } catch (e) { loaded = false; console.log(e.message.split("\n")[0]); }
    ok(loaded && (await states(page)).poulet === "soon", "hors ligne : date ajoutée et gardée après rechargement sans réseau");
    await ctx.close(); }

  ok(!errors.length, "aucune erreur JS" + (errors.length ? " : " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? `${fails} échec(s)` : "Tout est OK");
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
