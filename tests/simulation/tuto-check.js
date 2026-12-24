// Contrôle du tuto : pour chaque appareil de la simulation et deux comptes (peu / beaucoup de données),
// fait le tour complet et vérifie à chaque bulle que :
//  - le cadre doré est bien sur l'élément (écart < 3 px), aussi après 1,5 s (page qui finit de charger) ;
//  - la bulle est entièrement visible à l'écran ;
//  - la bulle ne cache pas l'élément expliqué.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/tuto-check.js
// TEXT_SIZE=xlarge : même contrôle avec le texte agrandi (display-prefs.js).
// Captures des cas en échec dans tests/simulation/resultats/tuto/.
const { chromium } = require("playwright");
const fs = require("fs");
const DIR = __dirname;
const P = require(DIR + "/personas.js");
const MOCK = fs.readFileSync(DIR + "/mock-supabase.js", "utf8").replace("__SCHEMA__", fs.readFileSync(DIR + "/schema.json", "utf8"));
const BASE = process.env.BASE || "http://localhost:8765/";
const OUT = DIR + "/resultats/tuto";

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const all = P.all();
  const accounts = [
    { label: "peu de données", p: all.find(x => !x.fresh && x.type === "debutant") },
    { label: "beaucoup de données", p: all.find(x => !x.fresh && x.type === "intensif") },
  ];
  const devices = [...new Map(all.map(x => [x.device.key, x.device])).values()];
  const browser = await chromium.launch();
  let checks = 0; const problems = [];

  const [part, parts] = (process.env.PART || "1/1").split("/").map(Number); // PART=2/3 : deuxième tiers des appareils
  for (const d of devices.filter((_, i) => i % parts === part - 1)){
    for (const acc of accounts){
      const ctx = await browser.newContext({
        viewport: { width: d.w, height: d.h }, screen: d.screen || { width: d.w, height: d.h },
        hasTouch: !!(d.mobile || d.touch), isMobile: d.mobile && d.w < 700, serviceWorkers: "block",
        locale: "fr-FR", timezoneId: "Europe/Paris",
      });
      const db = P.buildDb(acc.p);
      (db.profiles || []).forEach(x => { x.tutorial_done_at = null; });
      await ctx.addInitScript(s => { if (!localStorage.getItem("simdb")) localStorage.setItem("simdb", s); }, JSON.stringify(db));
      if (process.env.TEXT_SIZE) await ctx.addInitScript(s => localStorage.setItem("calosport-text-size", s), process.env.TEXT_SIZE);
      await ctx.route(/vendor\/supabase\.js/, r => r.fulfill({ contentType: "application/javascript", body: MOCK }));
      await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
      const page = await ctx.newPage();
      const errs = []; page.on("pageerror", e => errs.push(e.message.slice(0, 120)));
      const where = `${d.key} / ${acc.label}`;
      const fail = async (step, msg) => {
        const f = `${OUT}/${d.key.replace(/[^a-z0-9]+/gi, "_")}-${acc.label.replace(/ /g, "_")}-${step}.png`;
        await page.screenshot({ path: f }).catch(() => {});
        problems.push(`${where} — étape ${step} : ${msg}`);
      };

      await page.goto(BASE + "index.html", { waitUntil: "load" });
      if (!await page.waitForSelector(".tuto-intro", { timeout: 6000 }).then(() => true).catch(() => false)){
        await fail("intro", "le tuto ne démarre pas"); await ctx.close(); continue;
      }
      for (let i = 0; i < 4; i++) await page.click(".tuto-next");

      let seen = 0;
      for (let guard = 0; guard < 12; guard++){
        await page.waitForSelector(".tuto-bubble, .tuto-intro", { timeout: 8000 }).catch(() => {});
        if (await page.locator("#tuto-title", { hasText: "parti" }).count()) break;
        if (!await page.locator(".tuto-bubble").count()){ await fail(`après ${seen}`, "aucune bulle"); break; }
        const step = (await page.textContent(".tuto-count")).trim().split(" ")[0];
        for (const wait of [300, 1500]){
          await page.waitForTimeout(wait);
          const m = await page.evaluate(() => {
            const sel = { "1": ".quick-fab", "2": ".today-card", "3": ".suggest-btn", "4": ".goal-btn", "5": ".programs-btn", "6": ".page-head", "7": "#social-tab-amis" };
            const n = document.querySelector(".tuto-count").textContent.trim().split(" ")[0];
            const t = document.querySelector(sel[n]).getBoundingClientRect();
            const s = document.querySelector(".tuto-spot").getBoundingClientRect();
            const b = document.querySelector(".tuto-bubble").getBoundingClientRect();
            const z = (parseFloat(document.documentElement.style.zoom) || 1) * (+getComputedStyle(document.body).zoom || 1), pad = 6 * z;
            const gap = Math.max(Math.abs(t.left - (s.left + pad)), Math.abs(t.top - (s.top + pad)), Math.abs(t.width - (s.width - 2 * pad)), Math.abs(t.height - (s.height - 2 * pad)));
            const vw = innerWidth, vh = innerHeight;
            const inView = b.left >= -1 && b.top >= -1 && b.right <= vw + 1 && b.bottom <= vh + 1;
            const ox = Math.max(0, Math.min(t.right, b.right) - Math.max(t.left, b.left));
            const oy = Math.max(0, Math.min(t.bottom, b.bottom) - Math.max(t.top, b.top));
            const covered = (ox * oy) / Math.max(1, t.width * t.height);
            const targetInView = t.top < vh && t.bottom > 0;
            return { gap: Math.round(gap), inView, covered: Math.round(covered * 100), targetInView, tall: t.height > vh * 0.6 };
          });
          checks++;
          const when = wait === 300 ? "à l'affichage" : "1,5 s après";
          if (m.gap > 3) await fail(step, `cadre décalé de ${m.gap} px (${when})`);
          if (!m.inView) await fail(step, `bulle en partie hors de l'écran (${when})`);
          if (!m.targetInView) await fail(step, `élément hors de l'écran (${when})`);
          if (m.covered > 15 && !m.tall) await fail(step, `bulle qui cache ${m.covered} % de l'élément (${when})`);
        }
        seen++;
        await page.click(".tuto-next");
        await page.waitForTimeout(300);
      }
      if (seen !== 7) problems.push(`${where} — ${seen} bulle(s) vue(s) sur 7`);
      if (errs.length) problems.push(`${where} — erreurs JS : ${errs.join(" | ")}`);
      await ctx.close();
      process.stdout.write(".");
    }
  }
  await browser.close();
  console.log(`\n${checks} contrôles sur ${devices.length} appareils × ${accounts.length} comptes.`);
  console.log(problems.length ? "Problèmes :\n- " + [...new Set(problems)].join("\n- ") : "Aucun problème.");
})();
