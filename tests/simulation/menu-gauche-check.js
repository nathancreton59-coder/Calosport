// Menu de gauche repliable sur ordinateur (side-menu.js) : 11 pages, clavier, étiquettes, anglais, petite hauteur, texte agrandi, téléphone.
// Lancer : python3 -m http.server 8765, puis node tests/simulation/menu-gauche-check.js [SHOT_DIR=…]
const { chromium } = require("playwright");
const { BASE, SB, UID, api, session } = require("./fake-api.js");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) fails++; };
const PAGES = ["index", "calories", "sport", "calendar", "progress", "social", "recettes", "library", "settings", "objectifs", "monthly-report"];
(async () => {
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 110000).unref();
  const browser = await chromium.launch(), errs = [];
  const open = async (w, h, keys = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", locale: "fr-FR", deviceScaleFactor: process.env.SHOT_DIR ? 2 : 1 });
    await ctx.route(SB + "/**", api); await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url().startsWith(SB) ? r.fallback() : r.abort());
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(p.url() + " " + e.message));
    await p.goto(BASE + "calosport-icon.svg");
    await p.evaluate(k => Object.entries(k).forEach(([a, b]) => localStorage.setItem(a, b)), { "sb-chudgiyvesnjftggbpyx-auth-token": JSON.stringify(session(36000)), "calosport-entry-ok": UID, "calosport-lang": "fr", "calosport-theme-pref": "light", "calosport-theme-resolved": "light", ...keys });
    p.show = async n => { await p.goto(BASE + n + ".html"); await p.waitForSelector(".srch-open", { state: "attached" }); await p.waitForTimeout(500); };
    p.shot = async n => { if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/menu-${n}.png` }); };
    return p;
  };
  // Mesures : largeur, textes visibles, tout tient dans la hauteur, la page n'est pas plus large que l'écran
  const look = p => p.evaluate(() => {
    const s = document.querySelector(".sidebar"), r = s.getBoundingClientRect(), m = document.querySelector(".main").getBoundingClientRect();
    const links = [...s.querySelectorAll(".sidebar-link, .sidebar-logout")].filter(e => e.offsetParent !== null);
    return { w: Math.round(r.width), n: links.length, icons: links.every(e => e.querySelector("svg").getBoundingClientRect().width >= 14), names: links.every(e => e.textContent.trim().length > 2),
      text: links.some(e => parseFloat(getComputedStyle(e).fontSize) > 0), fit: Math.max(...[...links, s.querySelector(".side-toggle")].map(e => e.getBoundingClientRect().bottom)) <= innerHeight + 1 && s.scrollHeight <= s.clientHeight + 1,
      low: s.querySelector(".side-toggle").getBoundingClientRect().top > innerHeight * 0.8, inside: s.querySelector(".side-toggle").getBoundingClientRect().right <= r.right,
      touch: Math.round(m.left - r.right), wide: document.documentElement.scrollWidth <= innerWidth + 1, exp: document.querySelector(".side-toggle").getAttribute("aria-expanded"), label: document.querySelector(".side-toggle").getAttribute("aria-label") };
  });
  { const p = await open(1366, 720); await p.show("index");
    let a = await look(p); ok(a.w === 264 && a.low && a.inside && a.fit && a.text && a.exp === "true" && a.label === "Replier le menu", "au départ : menu en entier, comme avant " + JSON.stringify(a)); await p.shot("1-entier");
    await p.click(".side-toggle"); await p.mouse.move(700, 400); await p.waitForTimeout(200);
    a = await look(p); ok(a.w === 76 && a.low && a.inside && !a.text && a.icons && a.names && a.n === 11 && a.exp === "false" && a.label === "Déplier le menu", "replié : seulement les icônes, noms gardés pour les lecteurs d'écran " + JSON.stringify(a)); await p.shot("2-replie");
    for (const n of PAGES) { await p.show(n); a = await look(p);
      ok(a.w === 76 && a.touch === 0 && a.wide && a.icons && a.fit, `${n} : reste replié, rien ne dépasse` + (a.fit && a.wide ? "" : " " + JSON.stringify(a))); }
    // Largeur posée avant le premier affichage : lue dès que le menu existe, avant la fin du chargement
    await p.addInitScript(() => { new MutationObserver((_, o) => { const s = document.querySelector(".sidebar"); if (s) { window.__w = getComputedStyle(s).width; o.disconnect(); } }).observe(document, { childList: true, subtree: true }); });
    await p.show("calories"); ok(await p.evaluate(() => window.__w) === "76px", "pas de saut au chargement de la page " + await p.evaluate(() => window.__w));
    await p.hover('.sidebar-link[href="sport.html"]');
    const tip = () => p.evaluate(() => { const e = [...document.querySelectorAll(".sidebar-link, .sidebar-logout, .side-toggle")].find(x => x.matches(":hover") || x.matches(":focus-visible")); const c = getComputedStyle(e, "::after"); return { v: c.content, w: parseFloat(c.width), size: c.fontSize }; });
    const t = await tip(); ok(/"Sport"/.test(t.v) && t.w > 20 && t.size === "12.5px", "au survol, le nom s'affiche : " + JSON.stringify(t)); await p.shot("3-survol");
    await p.hover(".srch-open"); ok(/"Rechercher"/.test((await tip()).v), "« Rechercher » aussi"); await p.click(".srch-open"); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !!document.querySelector("[class*=srch] input")), "la recherche s'ouvre depuis l'icône"); await p.keyboard.press("Escape");
    await p.click('.sidebar-link[href="sport.html"]'); await p.waitForURL(/sport\.html/); ok(true, "un appui sur une icône change de page"); await p.waitForSelector(".side-toggle");
    await p.focus(".side-toggle"); await p.keyboard.press("Enter"); a = await look(p); ok(a.w === 264 && a.text, "au clavier : le menu se rouvre en entier");
    await p.show("settings"); a = await look(p); ok(a.w === 264 && await p.evaluate(() => localStorage.getItem("calosport-side-menu")) === null, "et reste ouvert sur les autres pages"); await p.context().close(); }
  { const p = await open(1366, 600, { "calosport-side-menu": "mini", "calosport-lang": "en", "calosport-theme-pref": "dark", "calosport-theme-resolved": "dark" }); await p.show("calories"); const a = await look(p);
    ok(a.fit && a.label === "Expand menu", "petite hauteur (600 px) : tout tient, bouton en anglais " + JSON.stringify(a)); await p.hover('.sidebar-link[href="calendar.html"]');
    ok(await p.evaluate(() => document.querySelector('.sidebar-link[href="calendar.html"]').dataset.tip) === "Calendar", "étiquettes en anglais"); await p.shot("4-sombre-en"); await p.context().close(); }
  { const p = await open(1600, 900, { "calosport-side-menu": "mini", "calosport-text-size": "xlarge" }); await p.show("index"); const a = await look(p);
    ok(a.w === Math.round(76 * 1.3) && a.fit && a.wide, "texte « Très grand » : tout tient " + JSON.stringify(a)); await p.shot("5-tres-grand"); await p.context().close(); }
  { const p = await open(390, 800, { "calosport-side-menu": "mini" }); await p.show("index");
    ok(!await p.locator(".sidebar").isVisible() && !await p.locator(".side-toggle").isVisible() && await p.locator(".bottom-nav").isVisible(), "téléphone : rien ne change"); await p.context().close(); }
  ok(!errs.length, "aucune erreur JS " + errs.join(" | "));
  await browser.close(); console.log(fails ? fails + " échec(s)" : "Tout est OK"); process.exit(fails ? 1 : 0);
})();
