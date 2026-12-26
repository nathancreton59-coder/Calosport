// Changement d'adresse du site (github.io → calosport.fr) : une appli déjà installée doit suivre la redirection.
// Deux petits serveurs locaux : l'ancienne adresse (8791) sert le site, puis redirige tout vers la nouvelle (8792).
// Lancer : node tests/simulation/demenagement-check.js   (SW=/chemin/sw.js pour essayer une autre version)
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..", ".."), SW = process.env.SW || path.join(ROOT, "sw.js");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
let moved = false;
const serve = (port, old) => http.createServer((req, res) => {
  if (old && moved){ res.writeHead(301, { Location: "http://localhost:8792" + req.url, "Access-Control-Allow-Origin": "*" }); return res.end(); }
  let p = decodeURIComponent(req.url.split("?")[0]); if (p === "/") p = "/index.html";
  const f = p === "/sw.js" ? SW : path.join(ROOT, p);
  fs.readFile(f, (e, d) => { res.writeHead(e ? 404 : 200, { "Content-Type": TYPES[path.extname(p)] || "text/plain", "Access-Control-Allow-Origin": "*", Date: new Date().toUTCString() }); res.end(e ? "" : d); });
}).listen(port);
(async () => {
  const servers = [serve(8791, true), serve(8792, false)], browser = await chromium.launch();
  let bad = 0;
  const ok = (c, name) => { console.log((c ? "OK    " : "ERREUR ") + name); if (!c) bad++; };
  try {
    const page = await browser.newPage();
    await page.goto("http://localhost:8791/aide.html");
    await page.evaluate(() => navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready));
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
    await page.goto("http://localhost:8791/legal.html");
    ok(page.url().startsWith("http://localhost:8791/legal.html"), "avant : la page s'ouvre à l'ancienne adresse");
    moved = true;
    for (const p of ["aide.html", "aide.html?x=1#signaler", "legal.html"]){
      let err = ""; await page.goto("http://localhost:8791/" + p).catch(e => { err = /interrupted/.test(e.message) ? "" : e.message.split("\n")[0]; });
      await page.waitForURL("http://localhost:8792/" + p, { timeout: 5000 }).catch(() => {});   // la copie s'affiche un instant, puis la page suit
      ok(!err && page.url() === "http://localhost:8792/" + p, "après : " + p + " → " + (err || page.url()));
    }
    servers[0].close(); servers[0].closeAllConnections();
    await page.goto("http://localhost:8791/aide.html").catch(() => {});
    ok(page.url().startsWith("http://localhost:8791/aide.html") && /Aide|Help/i.test(await page.title()), "sans réseau : la copie s'ouvre toujours");
  } finally { await browser.close(); servers.forEach(s => { s.close(); s.closeAllConnections(); }); }
  console.log(bad ? bad + " erreur(s)" : "Tout est bon"); process.exit(bad ? 1 : 0);
})();
