// Test de la page d'aide (chantier 81) : questions, noms de boutons cités, usage, liens « Me montrer », signalement par mail,
// copie, clavier, anglais, largeurs, sans compte, hors ligne, rien d'envoyé.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/aide-check.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const { chromium } = require("playwright");
const { BASE, SB, api, session } = require("./fake-api");
const ROOT = path.join(__dirname, "../..");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const load = (f) => { const w = { window: {} }; vm.runInNewContext(read(f), w); return w.window; };
const AIDE = load("aide-data.js").AIDE, INDEX = load("search-index.js").SEARCH_INDEX;
const ALL = AIDE.flatMap(t => t.list.map(x => ({ ...x, mode: x.mode || t.mode })));
const SHOWN = ALL.filter(x => !AIDE.find(t => t.plus && t.list.some(y => y.id === x.id)));   // Calosport+ : caché tant qu'il n'est pas lancé (plus-check.js)
const MAIL = "contact@calosport.fr";

(async () => {
  // ---------- le contenu ----------
  const ids = [...AIDE, ...ALL].map(x => x.id);
  ok(new Set(ids).size === ids.length && ids.every(i => /^[a-z0-9-]+$/.test(i)), `${AIDE.length} thèmes, ${ALL.length} questions, identifiants uniques`);
  ok(ALL.every(x => x.q && x.qe && x.a && x.ae && x.a.split("\n").length === x.ae.split("\n").length), "chaque question a sa réponse, en français et en anglais");
  ok(ALL.every(x => x.a.length < 520), "réponses courtes");
  ok(ALL.every(x => !x.go || INDEX.some(e => e.id === x.go && (!e.mode || e.mode === x.mode))), "« Me montrer » : lignes de search-index.js, du même usage");
  // Chaque nom cité entre guillemets existe ailleurs dans l'appli (un bouton renommé se voit ici), et sa traduction est celle de la réponse anglaise
  const src = fs.readdirSync(ROOT).filter(f => /\.(html|js)$/.test(f) && !/^(aide|i18n-en|search-index)/.test(f)).map(read).join("\n").replace(/[’]/g, "'").replace(/\\"/g, '"');
  const dict = {}; vm.runInNewContext(read("i18n-en.js"), { i18nAdd: d => Object.assign(dict, d), window: {} });
  // Noms traduits ailleurs que dans i18n-en.js : import-data.js, undo.js, bouton d'iOS cité dans une phrase de Réglages
  Object.assign(dict, { "Importer mes données": "Import my data", "Annuler": "Undo", "Sur l'écran d'accueil": "Add to Home Screen" });
  const strip = (s) => s.replace(/^[^\p{L}\p{N}«▶]+/u, "").replace(/[.:]$/, "").trim(), en = {};
  Object.entries(dict).forEach(([k, v]) => { (en[strip(k)] = en[strip(k)] || []).push(strip(v)); });
  const missing = [], badEn = [];
  for (const x of ALL) for (const [f, e] of [[x.q, x.qe], [x.a, x.ae]]) for (const [, label] of f.matchAll(/« ([^»]+) »/g)){
    if (!src.includes(label)) missing.push(`${x.id} : ${label}`);
    if (!(en[label] || []).some(v => e.includes(`“${v}”`))) badEn.push(`${x.id} : ${label} → ${en[label] || "pas de traduction"}`);
  }
  ok(!missing.length, `les boutons cités existent dans l'appli ${missing.join(" ; ")}`);
  ok(!badEn.length, `les boutons cités portent leur vrai nom anglais ${badEn.join(" ; ")}`);

  const browser = await chromium.launch(), errors = [], outside = [];
  async function open(url, { w = 390, h = 800, lang, mode, signed, theme = "light", sw = "block", size, ...more } = {}){
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: "fr-FR", serviceWorkers: sw, ...more });
    await ctx.route(SB + "/**", api);
    await ctx.addInitScript(o => {
      localStorage.setItem("calosport-theme-resolved", o.theme);
      if (o.lang) localStorage.setItem("calosport-lang", o.lang); if (o.mode) localStorage.setItem("calosport-app-mode", o.mode);
      if (o.size) localStorage.setItem("calosport-text-size", o.size); if (o.signed) localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", o.signed);
    }, { lang, mode, theme, size, signed: signed && JSON.stringify(session(3600)) });
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(url + " : " + e.message));
    page.on("console", m => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
    page.on("request", r => { if (/aide\.html/.test(page.url()) && (!r.url().startsWith(BASE) || r.method() !== "GET")) outside.push(r.url()); });
    await page.goto(BASE + url); await page.waitForTimeout(400);
    return { ctx, page };
  }
  const body = (page) => page.evaluate(() => new URL(document.querySelector("#aide-mail").href).searchParams.get("body"));

  // ---------- sans compte ----------
  let { ctx, page } = await open("aide.html");
  ok(page.url().endsWith("aide.html") && await page.locator(".aide-q").count() === SHOWN.length, "sans compte : la page s'affiche, toutes les questions");
  ok(!(await page.locator("#aide-app").isVisible()) && await page.locator("#aide-mail").isVisible() && !(await page.locator("#aide-bymail-title").isVisible()), "sans compte : seulement le mail");
  ok(await page.locator(".aide-a a").count() === 0, "sans compte : pas de lien « Me montrer »");
  await page.locator(".aide-q summary").first().focus(); await page.keyboard.press("Enter");
  ok(await page.locator(".aide-q").first().evaluate(d => d.open), "clavier : Entrée ouvre la réponse");
  const hist = await page.evaluate(() => history.length);
  await page.click('#aide-nav a[href="#compte"]');
  ok(await page.evaluate(() => document.activeElement.closest("section").id === "compte" && document.querySelector("#compte").getBoundingClientRect().top < 200) && await page.evaluate(() => history.length) === hist, "un thème : la page y va, le lecteur d'écran aussi, sans étape dans l'historique");
  ok(await page.evaluate(() => [...document.querySelectorAll("a, summary, button, select, textarea")].every(e => (e.innerText || e.getAttribute("aria-label") || (e.labels && e.labels.length)))), "chaque commande a un nom");
  await page.goto(BASE + "aide.html#mail-non-recu"); await page.reload(); await page.waitForTimeout(300);
  ok(await page.locator("#mail-non-recu").evaluate(d => d.open), "aide.html#question : réponse déjà ouverte");
  await ctx.close();

  // ---------- depuis la connexion ----------
  ({ ctx, page } = await open("login.html?connexion=1"));
  await page.click('a[href="aide.html#connexion"]'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => { const b = document.querySelector("#connexion").getBoundingClientRect(); return b.top > -5 && b.top < 200; }), "connexion : le lien mène au thème « Connexion et mails »");
  ok(await page.locator("#aide-page").inputValue() === "login.html", "page concernée déjà choisie : Connexion");
  await page.click("#aide-back"); await page.waitForURL(/login\.html/, { timeout: 4000 }).catch(() => {});
  ok(/login\.html/.test(page.url()), "« Retour » ramène à la connexion");
  await ctx.close();

  // ---------- connecté : chemins et « Me montrer » ----------
  ({ ctx, page } = await open("settings.html?secret=123", { signed: true })); await page.waitForTimeout(1200);
  await page.locator(".settings-group", { hasText: "À propos" }).locator("summary").click();
  await page.locator(".settings-row", { hasText: "Signaler un problème" }).click(); await page.waitForTimeout(300);
  ok(await page.locator("#report-overlay.open").count() === 1, "Réglages → « Signaler un problème » : la fenêtre de l'appli s'ouvre");
  await page.keyboard.press("Escape"); await page.locator(".settings-row", { hasText: "Aide et questions" }).click(); await page.waitForURL(/aide\.html/, { timeout: 5000 }); await page.waitForTimeout(500);
  ok(await page.locator("#aide-app").isVisible() && !(await page.locator("#aide-mail").isVisible()), "connecté : « Écrire mon message » d'abord, le mail replié");
  ok(!/secret|settings/.test(await body(page)), "l'adresse de la page d'avant n'est pas reprise");
  ok(await page.locator(".aide-a a").count() === SHOWN.filter(x => x.go).length, "connecté : liens « Me montrer »");
  await page.click("#aide-report"); await page.waitForSelector("#report-overlay.open", { timeout: 9000 }).catch(() => {});
  ok(/settings\.html/.test(page.url()) && await page.locator("#report-overlay.open").count() === 1, "« Écrire mon message » ouvre la fenêtre « Signaler »");
  await page.goto(BASE + "aide.html"); await page.waitForTimeout(400);
  await page.locator("#regler-rappels summary").click(); await page.locator("#regler-rappels a").click(); await page.waitForSelector(".srch-hit", { timeout: 8000 }).catch(() => {});
  ok(/settings\.html/.test(page.url()) && await page.locator(".srch-hit").count() === 1, "« Me montrer » ouvre le bon réglage");
  await page.goto(BASE + "calories.html"); await page.waitForTimeout(1200);
  await page.click(".bn-item[onclick='openMoreMenu()']"); await page.click('.more-item[href="aide.html"]'); await page.waitForURL(/aide\.html/); await page.waitForTimeout(400);
  ok(await page.locator("#aide-page").inputValue() === "calories.html", "menu « Plus » → Aide : page concernée = Nutrition");
  await ctx.close();

  // ---------- usage ----------
  for (const [mode, nut, sport] of [["sport", false, true], ["nutrition", true, false]]){
    ({ ctx, page } = await open("aide.html", { mode, signed: true }));
    const vis = (s) => page.locator(s).isVisible();
    ok(await vis("section#nutrition") === nut && await vis("section#sport") === sport && await vis('#aide-nav a[href="#nutrition"]') === nut && await vis('#aide-nav a[href="#sport"]') === sport, `usage « ${mode} » : seul le thème utile`);
    ok(await page.locator('#aide-page option[value="calories.html"]').count() === +nut && await page.locator('#aide-page option[value="sport.html"]').count() === +sport, `usage « ${mode} » : pages proposées`);
    await ctx.close();
  }

  // ---------- signaler ----------
  ({ ctx, page } = await open("aide.html", { signed: true, permissions: ["clipboard-read", "clipboard-write"] }));
  await page.click("#aide-bymail-title");
  let text = await page.locator("#aide-message").inputValue();
  const version = read("aide.html").match(/aide\.js\?v=(\w+)/)[1];
  const tech = text.split("---\n")[1].split("\n");
  ok(tech.length === 5 && tech[0] === "Version : " + version && tech[1] === "Page : Je ne sais pas" && /^Navigateur : Chrome \d+ · Linux$/.test(tech[2]) && /^Écran : \d+ × \d+$/.test(tech[3]) && tech[4] === "Langue : français", "seulement 5 informations techniques : " + tech.join(" | "));
  ok(!/test|11111111|Mozilla|http/i.test(text), "ni compte, ni identifiant, ni adresse");
  let href = await page.locator("#aide-mail").getAttribute("href");
  ok(href.startsWith(`mailto:${MAIL}?subject=Calosport%20%3A%20signaler%20un%20probl%C3%A8me&body=`) && (await body(page)).replace(/\r/g, "") === text && /%0D%0A/.test(href), "mail : adresse, objet et même texte que celui affiché");
  await page.selectOption("#aide-page", "sport.html");
  ok(/Page : Sport/.test(await body(page)), "la page choisie est reprise dans le message");
  await page.fill("#aide-message", "Juste ça & l'été 100 % ? #1"); await page.selectOption("#aide-page", "social.html");
  ok(await body(page) === "Juste ça & l'été 100 % ? #1", "informations effacées : elles ne reviennent pas ; caractères spéciaux gardés");
  await page.click("#aide-copy-message"); await page.waitForTimeout(150);
  ok(await page.evaluate(() => navigator.clipboard.readText()) === "Juste ça & l'été 100 % ? #1" && /Message copié/.test(await page.locator("#aide-status").innerText()), "« Copier le message »");
  await page.click("#aide-copy-address"); await page.waitForTimeout(150);
  ok(await page.evaluate(() => navigator.clipboard.readText()) === MAIL && await page.locator("#aide-address").innerText() === MAIL, "adresse visible et copiable");
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(); document.execCommand = () => false; });
  await page.click("#aide-copy-address"); await page.waitForTimeout(150);
  ok(await page.evaluate(() => getSelection().toString()) === MAIL && /à la main/.test(await page.locator("#aide-status").innerText()), "copie refusée : adresse sélectionnée, c'est dit");
  await ctx.close();
  for (const [ua, want] of [["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", "Safari 18 · iPhone, iOS 18"],
    ["Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36", "Samsung Internet 26 · Android 14"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox 133 · Windows"], ["Autre", "inconnu"]]){
    ({ ctx, page } = await open("aide.html", { userAgent: ua }));
    ok((await page.locator("#aide-message").inputValue()).includes("Navigateur : " + want + "\n"), "navigateur : " + want); await ctx.close();
  }

  // ---------- anglais ----------
  ({ ctx, page } = await open("aide.html", { lang: "en", signed: true }));
  await page.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
  text = await page.locator("body").innerText() + await page.locator("#aide-message").inputValue() + await page.title();
  const fr = text.match(/[^\n]*(?:[éèêàçùœ]|\b(?:le|les|des|une|dans|pour|est|tu)\b)[^\n]*/g);
  ok(!fr && /Help/.test(text) && /What happened: /.test(text), "anglais : plus un mot de français " + (fr || []).slice(0, 5).join(" | "));
  await ctx.close();

  // ---------- largeurs, thèmes, texte agrandi ----------
  await Promise.all([320, 390, 768, 1280].map(async w => { for (const theme of ["light", "dark"]) for (const size of [null, "xlarge"]){
    const { ctx, page } = await open("aide.html", { w, theme, size, signed: true, isMobile: w < 700, hasTouch: w < 1000 });
    await page.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    if (process.env.SHOT){ fs.mkdirSync(process.env.SHOT, { recursive: true }); await page.screenshot({ path: `${process.env.SHOT}/aide-${w}-${theme}-${size || "normal"}.png`, fullPage: true }); }
    const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll("a, button, summary, select")].filter(e => e.getClientRects().length && e.getBoundingClientRect().height < (matchMedia("(pointer: coarse)").matches ? 43.5 : 24)).map(e => e.innerText) }));
    ok(r.over <= 0 && !r.small.length, `${w} px, ${theme}, ${size || "normal"} : rien ne déborde, zones de toucher assez grandes ${r.small.join(", ")}`);
    await ctx.close();
  } }));

  // ---------- hors ligne ----------
  ({ ctx, page } = await open("login.html?connexion=1", { sw: "allow" }));
  await page.waitForFunction(async () => { const c = await caches.open((await caches.keys())[0] || "x"); return (await c.match("aide.html")) && (await c.match("aide-data.js", { ignoreSearch: true })) && (await c.match("aide.css", { ignoreSearch: true })); }, null, { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(800);
  await ctx.setOffline(true);
  await page.goto(BASE + "aide.html").catch(() => {}); await page.waitForTimeout(500);
  ok(await page.locator(".aide-q").count() === SHOWN.length && await page.locator("#aide-mail").evaluate(e => getComputedStyle(e).borderRadius) === "999px", "hors ligne, jamais ouverte avant : la page s'affiche avec son style");
  await ctx.close();

  ok(!outside.length, "la page d'aide n'envoie rien et ne contacte aucun serveur " + [...new Set(outside)].join(", "));
  ok(!errors.length, "aucune erreur " + [...new Set(errors)].join(" | "));
  await browser.close();
  console.log(fails ? fails + " échec(s)" : "Tout est bon."); process.exit(fails ? 1 : 0);
})();
