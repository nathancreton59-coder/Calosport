// Référencement (chantier 87) : ce que voient les moteurs de recherche et les aperçus de partage.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/referencement-check.js
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..", ".."), BASE = "http://localhost:8765/", SITE = "https://calosport.fr/";
const PUBLIC = ["bienvenue.html", "calculateur-calories.html", "recettes-sportives.html", "calcul-1rm.html", "allures-course.html", "carnet-musculation.html", "programmes-musculation.html", "etirements.html", "chrono-intervalles.html", "aide.html", "legal.html"];   // à compléter avec chaque nouvelle page publique
const BOT = "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const get = (s, re) => (s.match(re) || [])[1];

const canon = s => get(s, /<link rel="canonical" href="([^"]+)"/), noindex = s => /<meta name="robots" content="noindex/.test(s);
for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith(".html"))){
  const s = read(f);
  if (PUBLIC.includes(f)) ok(!noindex(s) && canon(s) === SITE + f && get(s, /<meta name="description" content="([^"]{30,})"/) && get(s, /<title>([^<]+)</), f + " : publique, titre, description et adresse officielle");
  else if (f === "index.html") ok(!noindex(s) && canon(s) === SITE + "bienvenue.html", f + " : renvoie vers bienvenue.html, sans noindex");
  else ok(noindex(s) && !canon(s), f + " : privée, noindex");
  for (const m of s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){
    let d = null; try { d = JSON.parse(m[1]); } catch (e){}
    ok(d && d["@graph"].some(x => x["@type"] === "WebSite" && x.name === "Calosport" && x.url === SITE) && !/aggregateRating|"review/i.test(m[1]), f + " : données structurées lisibles, sans note ni avis");
  }
  const img = get(s, /property="og:image" content="([^"]+)"/);
  if (img) ok(img.startsWith(SITE) && fs.existsSync(path.join(ROOT, img.slice(SITE.length))), f + " : image de partage présente");
}
const jpg = fs.readFileSync(path.join(ROOT, "calosport-partage.jpg"));
let i = 2; while (jpg[i + 1] !== 0xC0 && jpg[i + 1] !== 0xC2) i += 2 + jpg.readUInt16BE(i + 2);
ok(jpg.readUInt16BE(i + 7) === 1200 && jpg.readUInt16BE(i + 5) === 630 && jpg.length < 300000, `image de partage 1200 × 630, ${Math.round(jpg.length / 1024)} Ko`);
const locs = [...read("sitemap.xml").matchAll(/<loc>([^<]+)</g)].map(m => m[1].slice(SITE.length));
ok(locs.sort().join() === [...PUBLIC].sort().join(), "plan du site = pages publiques : " + locs.join(", "));
const rob = read("robots.txt"), dis = [...rob.matchAll(/^Disallow: (\S+)/gm)].map(m => m[1]);
ok(rob.includes("Sitemap: " + SITE + "sitemap.xml") && !fs.readdirSync(ROOT).some(f => /\.(html|js|css|jpg|png|svg)$/.test(f) && dis.some(d => ("/" + f).startsWith(d))), "robots.txt : aucune page ni fichier du site bloqué");

// Pages publiques (calculateur, recettes) : chiffres écrits = chiffres de l'appli
ok(require("../../outils/recettes-publiques.js").upToDate(), "recettes-sportives.html à jour avec recettes-data.js (sinon : node outils/recettes-publiques.js)");
{ const old = require("../../outils/pages-publiques.js").stale(); ok(!old.length, "pages fabriquées à jour (sinon : node outils/pages-publiques.js) " + old.join(", ")); }
const box = {}; require("vm").createContext(box); require("vm").runInContext(read("nutrition-calc.js"), box);
const digits = s => +s.replace(/\D/g, "");
const rows = [...read("calculateur-calories.html").matchAll(/data-ex="(\w+),(\d+),(\d+)">.*?<\/th>(.*?)<\/tr>/g)];
ok(rows.length === 4 && rows.every(m => [...m[4].matchAll(/<td>(.*?)<\/td>/g)].map(x => digits(x[1])).join() === ["seche", "maintien", "prise_masse"].map(goal => box.computeNutritionPlan({ sex: m[1], weight: +m[2], height: +m[3], age: 30, activityLevel: "modere", goal }).calorieGoal).join()), "calculateur : exemples du tableau justes");

{ const vm = require("vm"), z = { kmToDisplayDistance: x => x, distanceUnitLabel: () => "km" }; z.window = z; vm.createContext(z); vm.runInContext(read("run-zones.js"), z);
  const lines = [...read("allures-course.html").matchAll(/data-sec="(\d+)">(.*?)<\/tr>/g)];
  ok(lines.length === 6 && lines.every(m => [...m[2].matchAll(/>([\d:]+)</g)].map(x => x[1]).join() === [z.rzTime(+m[1]), z.rzPace(m[1] / 10), ...[5, 21.0975, 42.195].map(d => z.rzTime(z.rzEquivalent(10, +m[1], d)))].join()), "allures : tableau du 10 km juste");
  const src = read("sport-programs.js"), y = {}; vm.createContext(y); vm.runInContext(src.slice(0, src.indexOf("function normalizeExoName")) + ";globalThis.P = PROGRAMS; globalThis.E = PROGRAM_EXERCISES;", y);
  const page = read("carnet-musculation.html");
  ok(y.P.find(p => p.name === "Full body").days.every((d, i) => d.exercises.every(([k, s, n]) => page.split(`data-day="${i}"`)[1].split("</table>")[0].includes(`${y.E[k].name}</th><td>${s} × ${n}</td>`))), "carnet : même programme full body que l'appli");
  const e = read("404.html"); ok(!/(href|src)="(?!https?:|#|\/)/.test(e), "404 : adresses absolues"); }
for (const f of [...PUBLIC, "404.html"]) for (const m of read(f).matchAll(/href="\/?([\w-]+\.html)(?:[?#][^"]*)?"/g)) if (!fs.existsSync(path.join(ROOT, m[1]))) ok(false, `${f} : lien cassé vers ${m[1]}`);

(async () => {
  const b = await chromium.launch();
  const visit = async (from, o) => { const c = await b.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, ...o }), p = await c.newPage(), asked = [];
    p.on("request", r => asked.push(r.url())); await p.goto(BASE + from).catch(() => {}); await p.waitForURL(/bienvenue|aide|legal/, { timeout: 5000 }).catch(() => {}); await p.waitForLoadState("load"); await p.waitForTimeout(300);
    const r = { at: p.url().slice(BASE.length), dict: asked.some(u => u.includes("i18n-en.js")), ...await p.evaluate(() => ({ lang: document.documentElement.lang, text: document.body.innerText, title: document.title })) };
    await c.close(); return r; };
  const jobs = [
    visit("", { locale: "en-US", userAgent: BOT }).then(r => ok(r.at === "bienvenue.html" && r.lang === "fr" && /Mange/.test(r.text) && /compteur de calories/.test(r.title), "robot réglé en anglais, adresse principale → bienvenue en français")),
    visit("aide.html", { locale: "en-US", userAgent: BOT }).then(r => ok(r.lang === "fr" && /Puis-je n'utiliser/.test(r.text), "robot : aide en français")),
    visit("legal.html", { locale: "en-US", userAgent: BOT }).then(r => ok(r.lang === "fr" && r.text.length > 5000, "robot : textes légaux en français")),
    visit("", { locale: "en-US" }).then(r => ok(r.at === "bienvenue.html" && r.lang === "en" && r.dict && !/Mange/.test(r.text) && /free calorie/.test(r.title), "visiteur anglophone : toujours en anglais")),
    visit("bienvenue.html", { locale: "fr-FR" }).then(r => ok(r.lang === "fr" && !r.dict, "visiteur français : dictionnaire anglais non téléchargé")),
  ];
  const calc = async () => {
    const c = await b.newContext({ serviceWorkers: "block", locale: "en-US", viewport: { width: 390, height: 844 } }), p = await c.newPage(), asked = [], errs = [];
    p.on("pageerror", e => errs.push(e.message)); await p.goto(BASE + "calculateur-calories.html"); p.on("request", r => asked.push(r.url()));
    const run = async (w, h, a, goal, sex) => { await p.fill("#weight", w); await p.fill("#height", h); await p.fill("#age", a); await p.check(`input[value="${goal}"]`); await p.check(`input[value="${sex}"]`); await p.press("#age", "Enter"); return p.evaluate(() => ({ hidden: document.getElementById("result").hidden, kcal: document.getElementById("r-kcal").textContent, title: document.getElementById("r-title").textContent, warn: document.getElementById("r-warn").textContent, err: document.getElementById("err").textContent })); };
    let r = await run("", "168", "30", "maintien", "femme"); ok(r.hidden && /poids/.test(r.err), "calculateur : poids manquant expliqué");
    r = await run("65,5", "168", "30", "seche", "femme"); ok(!r.hidden && !r.err && digits(r.kcal) === box.computeNutritionPlan({ sex: "femme", weight: 65.5, height: 168, age: 30, activityLevel: "modere", goal: "seche" }).calorieGoal, "calculateur : même résultat que l'appli, virgule acceptée (" + r.kcal + ")");
    r = await run("48", "175", "30", "seche", "femme"); ok(/garder/.test(r.title) && /médecin/.test(r.warn), "calculateur : pas de sèche si le poids est déjà bas");
    r = await run("60", "170", "16", "seche", "homme"); ok(r.hidden && /18 ans/.test(r.err), "calculateur : adultes seulement");
    ok(!asked.length && !p.url().includes("?") && !errs.length, "calculateur : rien envoyé, rien dans l'adresse, aucune erreur"); await c.close(); };
  jobs.push((async () => { const c = await b.newContext({ javaScriptEnabled: false }), p = await c.newPage(); await p.goto(BASE + "aide.html"); ok((await p.innerText("main")).includes("Puis-je n'utiliser que les calories"), "aide : questions lisibles sans JavaScript"); await c.close(); })());
  const noJs = async f => { const c = await b.newContext({ javaScriptEnabled: false }), p = await c.newPage(); await p.goto(BASE + f); const n = (await p.locator("main").innerText()).length; ok(n > 1500, `${f} : lisible sans JavaScript (${n} signes)`); await c.close(); };
  const layout = async (f, w, theme) => { const c = await b.newContext({ serviceWorkers: "block", viewport: { width: w, height: 800 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 }), p = await c.newPage(); await p.addInitScript(t => localStorage.setItem("calosport-theme-resolved", t), theme); await p.goto(BASE + f);
    if (f.startsWith("calculateur")){ await p.fill("#weight", "65"); await p.fill("#height", "168"); await p.fill("#age", "30"); await p.click("button[type=submit]"); }
    if (f.startsWith("calcul-")){ await p.fill("#kg", "80"); await p.fill("#reps", "5"); await p.click("button[type=submit]"); }
    if (f.startsWith("allures")){ await p.fill("#m", "50"); await p.click("button[type=submit]"); }
    const o = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(".table")].map(e => e.scrollWidth - e.clientWidth)]); ok(o.every(x => x <= 0), `${f} ${w} px ${theme} : rien ne dépasse (${o})`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${f}-${w}-${theme}.png`, fullPage: true }); await c.close(); };
  const tools = async () => { const c = await b.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } }), p = await c.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
    await p.goto(BASE + "calcul-1rm.html"); await p.fill("#kg", "80"); await p.fill("#reps", "5"); await p.press("#reps", "Enter"); ok(await p.innerText("#r-kg") === "90", "1RM : 80 kg × 5 = 90 kg");
    await p.fill("#reps", "20"); await p.press("#reps", "Enter"); ok(/entre 1 et 12/.test(await p.innerText("#err")) && !await p.isVisible("#result"), "1RM : trop de répétitions expliqué");
    await p.goto(BASE + "allures-course.html"); await p.fill("#m", "50"); await p.press("#m", "Enter"); const r = await p.innerText("#result"); ok(/1:50:1\d/.test(r) && /km\/h/.test(r) && /Footing facile/.test(r), "allures : 10 km en 50 min → semi en 1 h 50");
    await p.fill("#m", "10"); await p.press("#m", "Enter"); ok(/record du monde/.test(await p.innerText("#err")), "allures : temps impossible refusé");
    await p.goto(BASE + "carnet-musculation.html"); const pdf = (await p.pdf({ preferCSSPageSize: true })).toString("latin1"); ok((pdf.match(/\/Type\s*\/Page\b/g) || []).length === 3, "carnet : exactement trois pages imprimées");
    if (process.env.SHOTS){ await p.pdf({ path: process.env.SHOTS + "/carnet.pdf", preferCSSPageSize: true }); }
    await p.goto(BASE + "chrono-intervalles.html"); await p.click('[data-mode="tabata"]'); ok(await p.inputValue("#it-work") === "20" && await p.inputValue("#it-rounds") === "8", "chrono : Tabata prêt"); await p.click(".it-start"); await p.waitForTimeout(400); ok(/0:(10|09)/.test(await p.innerText("#it-time")), "chrono : préparation lancée");
    for (let i = 0; i < 16; i++) await p.click("text=Passer"); ok(await p.isVisible(".it-end"), "chrono : va jusqu'à la fin"); await p.keyboard.press("Escape"); ok(!await p.isVisible("#it-overlay") && await p.evaluate(() => document.activeElement.dataset.mode) === "tabata", "chrono : Échap ferme et rend la main");
    ok(!errs.length, "outils : aucune erreur " + errs.join(" ; ")); await c.close(); };
  jobs.push(tools()); jobs.push(calc()); for (const f of PUBLIC.filter(f => !/bienvenue|aide|legal/.test(f))){ jobs.push(noJs(f)); for (const w of [320, 390, 1280]) jobs.push(layout(f, w, w === 1280 ? "light" : "dark")); }
  await Promise.all(jobs); await b.close();
  console.log(fails ? fails + " échec(s)" : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
