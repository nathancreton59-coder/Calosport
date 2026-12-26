// Référencement (chantier 87) : ce que voient les moteurs de recherche et les aperçus de partage.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/referencement-check.js
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..", ".."), BASE = "http://localhost:8765/", SITE = "https://calosport.fr/";
const PUBLIC = ["bienvenue.html", "aide.html", "legal.html"];   // à compléter avec chaque nouvelle page publique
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
  await Promise.all(jobs); await b.close();
  console.log(fails ? fails + " échec(s)" : "Tout est bon"); process.exit(fails ? 1 : 0);
})();
