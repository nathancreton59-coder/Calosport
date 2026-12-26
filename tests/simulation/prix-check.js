// Contrôle des prix de la liste de courses (chantier 69, shopping-prices.js) avec la fausse API :
// calculs (virgule / point, kilo, pièce, paquet, noms accentués ou au pluriel), total « au moins » / « environ », panier,
// prix retrouvés, monnaie, texte piégé, rien envoyé au serveur ni à la liste partagée, hors ligne, déconnexion, autre compte.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/prix-check.js
// (4 parties en parallèle, PART=0 à 3 pour une seule ; SHOTS=dossier pour des captures)
const { chromium } = require("playwright");
const { BASE, SB, UID, db, RPC, api, session } = require("./fake-api.js");
const KEY = "sb-chudgiyvesnjftggbpyx-auth-token", PKEY = "calosport-prix-" + UID, SHOTS = process.env.SHOTS;
let ok = 0; const problems = [];
const check = (c, m) => { if (c) ok++; else problems.push(m); };
const LIST = () => [
  { k: "n:riz", n: "Riz", g: 500, r: "🥫 Épicerie", c: false },
  { k: "n:oeuf", n: "Œufs", g: 330, r: "🥩 Viandes, poissons, œufs", pc: 55, c: false },
  { k: "n:lait", n: "Lait demi-écrémé", g: 1500, r: "🧀 Crèmerie", ml: true, c: false },
  { k: "m:1", n: "Éponges <img src=x onerror=window.__xss=1>", g: null, r: "📝 Autres", m: true, c: false },
];
const norm = s => s.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ").trim();

if (!process.env.PART){
  let left = 4, bad = 0;
  for (let i = 0; i < 4; i++) require("child_process").spawn(process.execPath, [__filename], { stdio: "inherit", env: { ...process.env, PART: String(i) } })
    .on("exit", code => { if (code !== 0) bad = 1; if (!--left) process.exit(bad); });
} else (async () => {
  const PART = +process.env.PART; let n = 0;
  const browser = await chromium.launch();
  for (const lang of ["fr", "en"]) for (const dev of [{ w: 390, h: 800, mobile: true, theme: "light" }, { w: 1280, h: 800, theme: "dark" }]){
    if (n++ !== PART) continue;
    const tag = `[${lang} ${dev.w}px]`, en = lang === "en";
    db.meal_plans = [{ user_id: UID, plan: {}, shopping: LIST(), updated_at: new Date().toISOString() }];
    db.profiles[0].theme_preference = dev.theme;
    RPC.get_shopping_share = { share: null, invitations: [] };
    const ctx = await browser.newContext({ viewport: { width: dev.w, height: dev.h }, isMobile: !!dev.mobile, hasTouch: !!dev.mobile, serviceWorkers: "block", locale: "fr-FR", deviceScaleFactor: SHOTS ? 2 : 1 });
    const sent = []; let offline = false;
    await ctx.route(/^https?:\/\/(?!localhost)/, r => {
      const q = r.request();
      if (!q.url().startsWith(SB) || offline) return r.abort();
      if (q.postData()) sent.push(q.postData());
      return api(r);
    });
    const page = await ctx.newPage(), errs = [];
    page.on("pageerror", e => errs.push(e.message));
    await page.goto(BASE + "calosport-icon.svg");
    await page.evaluate(([k, s, lang, th]) => { localStorage.setItem(k, s); localStorage.setItem("calosport-lang", lang); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th); }, [KEY, JSON.stringify(session(3600)), lang, dev.theme]);
    const open = async () => { await page.goto(BASE + "recettes.html?tab=courses"); await page.waitForSelector(".sh-item", { timeout: 8000 }); await page.waitForTimeout(400); };
    const total = async () => norm(await page.locator("#sp-total").innerText());
    const row = name => page.locator(".sh-item", { has: page.locator(".sh-name", { hasText: name }) });
    const price = async (name, val, unit) => {
      await row(name).locator(".sp-btn").click();
      if (unit) await page.locator(`#sp-units input[value=${unit}]`).check();
      await page.fill("#sp-price", val);
      await page.locator("#sp-price").press("Enter");
    };
    const lineOf = async name => norm(await row(name).locator(".sp-btn").innerText());
    const stored = () => page.evaluate(k => localStorage.getItem(k), PKEY);
    const shot = n => SHOTS && page.screenshot({ path: `${SHOTS}/${n}-${lang}-${dev.w}.png` });
    const flow = async w => { const x = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(x <= 1, `${tag} débordement ${w} (${x}px)`); };
    const M = (a, b) => en ? "€" + b : a + " €";
    await open();

    // Calculs purs
    const calc = await page.evaluate(() => ({
      parse: ["2,50", "2.5", " 2,5 € ", "1 234,50", "1.234,50", "1,234.50", ",5", "0", "", "abc", "-2", "1,2,3", "99999"].map(x => String(spParse(x))),
      names: [["Œufs", "oeuf"], ["Pommes de terre", "pomme de terre"], ["PÂTES", "pâte"], ["Gâteaux", "gateau"], ["Riz ", "riz"]].every(([a, b]) => spName(a) === spName(b)),
      diff: spName("Lait") !== spName("Lait de coco") && spName("Riz") !== spName("Rôti") && spName("2 cafés") !== spName("café"),
      emoji: spName("🧽") !== spName("🍫"),
    }));
    check(calc.parse.join("|") === "2.5|2.5|2.5|1234.5|1234.5|1234.5|0.5|0|null|NaN|NaN|NaN|NaN", tag + " lecture des prix : " + calc.parse.join("|"));
    check(calc.names && calc.diff && calc.emoji, tag + " noms simplifiés : " + JSON.stringify(calc));

    // Sans prix : explication seulement
    check((en ? /Tap “\+ price”/ : /Touche « \+ prix »/).test(await total()), tag + " explication absente : " + await total());
    await flow("liste");
    const pos = await row(en ? "Rice" : "Riz").evaluate(el => { const a = el.querySelector("input").getBoundingClientRect(), b = el.querySelector(".sh-name").getBoundingClientRect(); return b.left >= a.right && b.top < a.bottom; });
    check(pos, tag + " le nom de l'article n'est pas à côté de la case"); await shot("1-vide");

    // Fenêtre : prix refusé, puis au kilo
    const items0 = en ? { riz: "Rice", oeuf: "Eggs", lait: "milk" } : { riz: "Riz", oeuf: "Œufs", lait: "Lait" };
    await price(items0.riz, "abc", "kg");
    check(await page.locator("#sp-dialog").evaluate(d => d.open) && await page.locator("#sp-msg.bad").count() === 1 && !(await stored()), tag + " prix faux accepté");
    await page.fill("#sp-price", "3,20");
    check(norm(await page.locator("#sp-msg").innerText()) === (en ? "For 500 g: about €1.60" : "Pour 500 g : environ 1,60 €"), tag + " aperçu : " + await page.locator("#sp-msg").innerText());
    await flow("fenêtre"); await shot("2-fenetre");
    await page.locator("#sp-price").press("Enter");
    check(await lineOf(items0.riz) === M("1,60", "1.60"), tag + " riz au kilo : " + await lineOf(items0.riz));
    check(await page.evaluate(() => document.activeElement.classList.contains("sp-btn")), tag + " focus perdu après l'enregistrement");
    let t = await total();
    check(t.includes((en ? "at least " : "au moins ") + M("1,60", "1.60")) && (en ? /3 items without a price/ : /3 articles sans prix/).test(t), tag + " total partiel : " + t);

    // À la pièce (6 œufs), au litre, article à la main
    await price(items0.oeuf, "0.35", "pc");
    check(await lineOf(items0.oeuf) === M("2,10", "2.10"), tag + " œufs à la pièce : " + await lineOf(items0.oeuf));
    await row(items0.lait).locator(".sp-btn").click();
    check((await page.locator("#sp-units").innerText()).includes(en ? "per litre" : "au litre"), tag + " « au litre » absent");
    await page.locator("#sp-cancel").click();
    await price(items0.lait, "1,10", "kg");
    check(await lineOf(items0.lait) === M("1,65", "1.65"), tag + " lait au litre : " + await lineOf(items0.lait));
    t = await total();
    check((en ? /1 item without a price/ : /1 article sans prix/).test(t), tag + " singulier : " + t);
    await price("onerror", "2");
    check(await page.evaluate(() => !window.__xss) && await page.locator("#sh-list img, #sp-dialog img").count() === 0, tag + " nom d'article interprété comme du HTML");
    t = await total();
    check(t.includes((en ? "about " : "environ ") + M("7,35", "7.35")) && !/sans prix|without/.test(t), tag + " total complet : " + t);

    // Panier coché
    await row(items0.oeuf).locator("input").check();
    t = await total();
    check(t.includes(M("5,25", "5.25")) && t.includes(M("2,10", "2.10")) && t.includes(M("7,35", "7.35")), tag + " reste / panier / total : " + t);

    // Article à la main au pluriel ou accentué : prix retrouvé, une fois retiré puis remis
    await page.fill("#sh-new", "Café"); await page.locator("#sh-new").press("Enter");
    await price("Café", "4,99");
    await shot("3-total"); await flow("total");
    await row("Café").locator(".sh-remove").click();
    await page.fill("#sh-new", "CAFES"); await page.locator("#sh-new").press("Enter");
    check(await lineOf("CAFES") === M("4,99", "4.99"), tag + " prix non retrouvé pour « CAFES »");
    // Effacer le prix
    await row("CAFES").locator(".sp-btn").click();
    await page.locator("#sp-clear").click();
    check(/\+/.test(await lineOf("CAFES")) && !/cafe/.test(await stored()), tag + " prix non effacé");

    // Un « paquet » noté à la main sert aussi pour l'ingrédient d'une recette
    await page.fill("#sh-new", "haricot rouge"); await page.locator("#sh-new").press("Enter");
    await price("haricot rouge", "0,95");
    const pack = await page.evaluate(() => { const it = { k: "n:haricots_rouges", n: "Haricots rouges", g: 700 }, d = spLoad(), f = spFind(it, d); return f && spCents(it, f[1]); });
    check(pack === 95, tag + " prix du paquet non repris pour la recette : " + pack);
    const sum = await page.evaluate(() => { const d = { cur: "EUR", p: { "a:x": { v: 0.1, u: "pack" }, "a:y": { v: 0.2, u: "pack" } } }; return spSum([{ n: "x" }, { n: "y" }], d).cents; });
    check(sum === 30, tag + " addition au centime : " + sum);

    // Monnaie, puis rechargement
    await row(items0.riz).locator(".sp-btn").click();
    await page.selectOption("#sp-cur", "CHF"); await page.locator("#sp-price").press("Enter");
    await open();
    check(/CHF/.test(await lineOf(items0.riz)) && /1[,.]60/.test(await lineOf(items0.riz)), tag + " monnaie ou prix perdus après rechargement : " + await lineOf(items0.riz));

    // Texte envoyé à un ami et serveur : aucun prix
    check(!/CHF|1[,.]60/.test(await page.evaluate(() => shoppingText())), tag + " prix dans la liste envoyée en texte");
    // Liste partagée : mes prix s'affichent, rien n'est envoyé
    RPC.get_shopping_share = { share: { id: "s1", role: "member", owner_name: "Léa", others: 0, version: 1, items: [{ k: "n:riz", n: "Riz", g: 1000, r: "🥫 Épicerie", c: false }] }, invitations: [] };
    RPC.shopping_share_apply = RPC.get_shopping_share.share;
    await open();
    check(/3[,.]20/.test(await lineOf(items0.riz)), tag + " prix absent sur la liste partagée");
    await price(items0.riz, "4", "kg");
    await row(items0.riz).locator("input").check();
    await page.waitForTimeout(1300);
    const body = sent.join("\n");
    check(sent.some(x => x.includes('"check"')) && sent.some(x => x.includes('"shopping"')), tag + " aucun envoi observé (test sans valeur)");
    check(!/CHF|"v":|"pack"|"cur"|prix/.test(body), tag + " un prix part vers le serveur");
    RPC.get_shopping_share = { share: null, invitations: [] };

    // Hors ligne
    await open();
    offline = true; await ctx.setOffline(true);
    await price(items0.lait, "1,30", "kg");
    check(/1[,.]95/.test(await lineOf(items0.lait)), tag + " prix hors ligne : " + await lineOf(items0.lait));
    offline = false; await ctx.setOffline(false);

    // Déconnexion : gardés ; reconnexion du même compte : gardés ; autre compte : effacés ; session fermée à distance : effacés
    const saved = await stored();
    await page.evaluate(() => signOutDevice());
    check(await stored() === saved && !(await page.evaluate(k => localStorage.getItem(k), KEY)), tag + " prix perdus à la déconnexion");
    db.meal_plans = db.meal_plans.slice(0, 1);   // la fausse API ajoute une ligne à chaque « upsert »
    await page.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify(session(3600))]);
    await open();
    check(await stored() === saved, tag + " prix perdus à la reconnexion");
    const other = session(3600); other.user.id = "99999999-9999-4999-8999-999999999999";
    await page.goto(BASE + "calosport-icon.svg");
    await page.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify(other)]);
    await page.goto(BASE + "recettes.html?tab=courses"); await page.waitForTimeout(1200);
    check(await stored() === null, tag + " prix de l'ancien compte encore là pour un autre compte");
    await page.goto(BASE + "calosport-icon.svg");
    await page.evaluate(([k, s, p]) => { localStorage.setItem(k, s); localStorage.setItem(p, "{}"); localStorage.setItem("calosport-session-closed", "1"); }, [KEY, JSON.stringify(session(3600)), PKEY]);
    await page.evaluate(k => localStorage.removeItem(k), KEY);
    await page.goto(BASE + "login.html?connexion=1"); await page.waitForTimeout(1200);
    check(await stored() === null, tag + " prix gardés après une fermeture à distance");
    check(!errs.length, tag + " erreurs JS : " + errs.join(" | "));
    await ctx.close();
  }

  // Suppression du compte : l'effacement est bien appelé avant la déconnexion
  check(/forgetAccount\(currentUser\.id\);[^]{0,120}await signOutDevice/.test(require("fs").readFileSync(__dirname + "/../../settings.html", "utf8"))
    && /function forgetAccount\(uid\)\{\s*dropPrices\(\);/.test(require("fs").readFileSync(__dirname + "/../../offline.js", "utf8")), "suppression du compte : prix non effacés");
  await browser.close();
  console.log(`Partie ${PART} : ${ok} contrôles OK, ${problems.length} problème(s)`);
  problems.forEach(x => console.log(" - " + x));
  process.exit(problems.length ? 1 : 0);
})();
