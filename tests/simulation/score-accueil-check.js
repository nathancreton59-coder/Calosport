// Accueil sur téléphone : le score du jour n'est jamais coupé, même à 100, ni avec le texte agrandi.
// Serveur local port 8765 ; page servie seule, sans compte.
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:8765/";
(async () => {
  const browser = await chromium.launch(); let bad = 0;
  const css = fs.readFileSync(__dirname + "/../../index.css", "utf8");
  const html = fs.readFileSync(__dirname + "/../../index.html", "utf8");
  const card = html.match(/<div class="today-stats[\s\S]*?<\/button>\s*<\/div>/)[0];
  for (const w of [320, 344, 360, 390, 412, 768, 1280]) for (const zoom of [1, 1.15, 1.3]){
    const page = await browser.newPage({ viewport: { width: w, height: 800 } });
    await page.goto(BASE + "legal.html");
    await page.setContent(`<style>${css.replace(/url\((['"]?)vendor/g, `url($1${BASE}vendor`)}</style><body style="zoom:${zoom}"><div class="main"><div class="today-card">${card}</div></div>`);
    await page.evaluate(() => { document.getElementById("score-num").textContent = "100"; return document.fonts.ready; });
    const r = await page.evaluate(() => { const v = document.querySelector(".score-mini .v"); return [v.scrollWidth, v.clientWidth]; });
    const ok = r[0] <= r[1] + 1; if (!ok) bad++;
    console.log(ok ? "OK   " : "ÉCHEC", `score à ${w} px, texte x${zoom} (${r})`);
    await page.close();
  }
  await browser.close();
  console.log(bad ? bad + " échec(s)" : "Tout est bon."); process.exit(bad ? 1 : 0);
})();
