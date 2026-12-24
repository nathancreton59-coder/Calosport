// Monte les images : node render.js <dossier cap> <sortie> [images séparées par des virgules | cover]
const http = require("http"), fs = require("fs"), path = require("path"); const { chromium } = require("playwright");
const [CAP, OUT, LIST] = process.argv.slice(2), ROOT = path.join(__dirname, "../.."), W = 4;
const T = { ".html": "text/html", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".json": "application/json" };
const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; const f = u.startsWith("/cap/") ? path.join(CAP, u.slice(5)) : path.join(ROOT, u);
  fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": T[path.extname(f)] || "text/plain" }); r.end(e ? "" : b); }); });
srv.listen(0, async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let jobs = LIST ? LIST.split(",") : null; const b = await chromium.launch();
  await Promise.all([...Array(LIST ? 2 : W)].map(async () => {
    const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 }); p.on("pageerror", e => console.log("ERREUR", e.message));
    await p.goto(`http://localhost:${srv.address().port}/outils/reel/stage.html?reel=${process.env.REEL || ""}`); await p.evaluate(() => init()); jobs = jobs || [...Array(await p.evaluate(() => duree())).keys()].map(String);
    for (let j; (j = jobs.shift()) !== undefined;){ await p.evaluate(f => draw(f === "cover" ? f : +f), j);
      await p.screenshot({ path: path.join(OUT, j === "cover" ? "cover.png" : j.padStart(4, "0") + ".jpg"), ...(j === "cover" ? {} : { type: "jpeg", quality: 96 }) }); }
  }));
  await b.close(); srv.close();
});
