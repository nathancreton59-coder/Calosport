// Fenêtre « Installer l'appli ? » (install-prompt.js) et boutons mis en évidence dans les Réglages.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/installer-check.js
const { open, close } = require("./rangement-lib.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const DAY = 86400000, errors = [];
const offer = (page, outcome) => page.evaluate(o => { const e = new Event("beforeinstallprompt", { cancelable: true }); e.prompt = () => { window.__asked = 1; }; e.userChoice = Promise.resolve({ outcome: o }); dispatchEvent(e); }, outcome || "accepted");
const closeDialogs = async (page) => { for (let i = 0; i < 6; i++){ const d = page.locator(".app-dialog[open] button").first(); if (await d.isVisible().catch(() => false)) await d.click(); await page.waitForTimeout(300); } };
const pop = async (page, ms = 20000) => page.waitForSelector("#install-pop", { timeout: ms }).then(() => true, () => false);
const start = async (o = {}, ios, later, inst) => {
  const r = await open("aide.html", { ...o, errors, wait: 100 });
  await r.ctx.addInitScript(({ ios, later, inst }) => {
    if (ios) Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari" });
    if (inst) Object.defineProperty(navigator, "standalone", { get: () => true });
    if (later && !localStorage.getItem("calosport-install-later")) localStorage.setItem("calosport-install-later", JSON.stringify(later));
  }, { ios, later, inst });
  return r;
};
const jobs = [
  async () => { const { ctx, page } = await start(); await page.goto("http://localhost:8765/index.html"); await page.waitForTimeout(1500); await offer(page); await closeDialogs(page);
    ok(await pop(page), "Android : proposée quand l'installation est possible");
    const b = await page.locator("#install-pop").boundingBox(), n = await page.locator(".bottom-nav").boundingBox(); ok(b.y + b.height <= n.y && b.x >= 0 && b.x + b.width <= 390, "au-dessus de la barre du bas, sans déborder");
    await page.click("#install-pop .ok"); await page.waitForTimeout(300); ok(await page.evaluate(() => window.__asked === 1) && !await page.locator("#install-pop").count(), "« Installer » lance l'installation et ferme"); await ctx.close(); },
  async () => { const { ctx, page } = await start(); await page.goto("http://localhost:8765/index.html"); await page.waitForTimeout(1500); await closeDialogs(page); ok(!await pop(page, 10000), "installation impossible ou déjà faite : rien"); await ctx.close(); },
  async () => { const { ctx, page } = await start({}, true); await page.goto("http://localhost:8765/index.html"); await page.waitForTimeout(1500); await closeDialogs(page);
    ok(await pop(page) && await page.locator("#install-pop li").count() === 3, "iPhone : marche à suivre en 3 gestes"); await page.click("#install-pop .no");
    ok(await page.evaluate(() => JSON.parse(localStorage.getItem("calosport-install-later")).n) === 1, "« Plus tard » retenu"); await page.reload(); await page.waitForTimeout(1500); await closeDialogs(page); ok(!await pop(page, 9000), "… pas reproposée tout de suite"); await ctx.close(); },
  async () => { const { ctx, page } = await start({}, true, null, true); await page.goto("http://localhost:8765/index.html"); await page.waitForTimeout(1500); await closeDialogs(page); ok(!await pop(page, 10000), "appli installée : rien"); await page.goto("http://localhost:8765/settings.html"); await page.waitForTimeout(1500); ok(!await page.locator("#install-row").isVisible(), "… ni dans les Réglages"); await ctx.close(); },
  async () => { const { ctx, page } = await start({ lang: "en" }, true, { n: 1, at: Date.now() - 15 * DAY }); await page.goto("http://localhost:8765/index.html"); await page.waitForTimeout(1500); await closeDialogs(page); ok(await pop(page) && /Install the app\?[\s\S]*Tap Safari[\s\S]*Got it|Install the app\?[\s\S]*Later/.test(await page.innerText("#install-pop")), "15 jours après : reproposée, en anglais"); console.log((await page.innerText("#install-pop")).replace(/\n+/g, " | ")); await ctx.close(); },
  async () => { const { ctx, page } = await start({}, true, { n: 3, at: 1 }); await page.goto("http://localhost:8765/index.html"); await page.waitForTimeout(1500); await closeDialogs(page); ok(!await pop(page, 10000), "refusée 3 fois : plus jamais"); await ctx.close(); },
  async () => { const { ctx, page } = await open("settings.html", { errors, w: 360 }); const v = s => page.locator(s).isVisible();
    ok(await v(".logout-row") && await v("#delete-account-row") && await page.locator("details.settings-group[open]").count() === 0, "Réglages : déconnexion et suppression visibles sans rien ouvrir");
    await offer(page); await page.waitForTimeout(200); ok(await v("#install-row") && (await page.locator("#install-row").boundingBox()).y < 260, "Réglages : « Installer » en haut");
    await page.click("#delete-account-row"); await page.waitForTimeout(300); ok(await v("#delete-confirm-input"), "suppression : la confirmation est toujours demandée"); await ctx.close(); },
];
(async () => { await Promise.all(jobs.map(j => j().catch(e => ok(false, e.message.split("\n")[0])))); ok(!errors.length, "aucune erreur " + errors); await close(); console.log(fails ? fails + " échec(s)" : "Tout est bon"); process.exit(fails ? 1 : 0); })();
