// Connexion avec Google au nom de calosport.fr (google-login.js). Google et Supabase sont simulés, aucun réseau.
// Lancer : node tests/simulation/google-check.js
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..", "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
let bad = 0;
const ok = (c, name, more) => { console.log((c ? "OK     " : "ERREUR ") + name + (c || !more ? "" : " : " + more)); if (!c) bad++; };
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "a@exemple.fr", app_metadata: {}, user_metadata: {} };
const jwt = [{ alg: "HS256" }, { sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 }].map(o => Buffer.from(JSON.stringify(o)).toString("base64url")).join(".") + ".x";

async function open(browser, opt = {}){
  const c = await browser.newContext({ serviceWorkers: "block", locale: "fr-FR" }), page = await c.newPage(), log = { google: null, oauth: null, token: null, js: [] };
  page.on("pageerror", e => log.js.push(e.message));
  await c.route("**/*", async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.host === "accounts.google.com"){ log.google = u; return route.fulfill({ contentType: "text/html", body: "Google" }); }
    if (u.host.endsWith("supabase.co")){
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
      if (req.method() === "OPTIONS") return route.fulfill({ headers: cors });
      if (u.pathname.endsWith("/authorize")){ log.oauth = u; return route.fulfill({ contentType: "text/html", body: "Supabase" }); }
      if (u.searchParams.get("grant_type") === "id_token"){
        log.token = req.postDataJSON();
        return opt.refuse ? route.fulfill({ status: 400, headers: cors, json: { code: "bad_jwt", message: "non" } })
          : route.fulfill({ headers: cors, json: { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, user } });
      }
      return route.fulfill({ headers: cors, json: [] });
    }
    const p = u.pathname === "/" ? "/index.html" : u.pathname;
    if (p === "/index.html") return route.fulfill({ contentType: "text/html", body: "ACCUEIL" });
    let f; try { f = fs.readFileSync(path.join(ROOT, p)); } catch (e){ return route.fulfill({ status: 404 }); }
    if (p === "/google-login.js" && !opt.noId) f = String(f).replace(/const CLIENT_ID = "[^"]*"/, 'const CLIENT_ID = "test.apps.googleusercontent.com"');
    if (p === "/google-login.js" && opt.noId) f = String(f).replace(/const CLIENT_ID = "[^"]*"/, 'const CLIENT_ID = ""');
    return route.fulfill({ contentType: TYPES[path.extname(p)] || "text/plain", body: f });
  });
  return { page, log, c };
}
const go = async (o, base = "https://calosport.fr") => { await o.page.goto(base + "/login.html?connexion=1"); await o.page.click("#google-btn"); await o.page.waitForURL(/accounts\.google|authorize/); };
const hashOf = (o, state) => "https://calosport.fr/login.html#id_token=PREUVE.x.y&state=" + (state || o.log.google.searchParams.get("state"));
const msg = async (o) => { await o.page.waitForFunction(() => document.getElementById("msg").textContent); return o.page.textContent("#msg"); };

(async () => {
  const browser = await chromium.launch();
  const parts = [
    async () => {
      const o = await open(browser); await go(o); const q = o.log.google.searchParams;
      ok(q.get("redirect_uri") === "https://calosport.fr/login.html" && q.get("response_type") === "id_token", "Google renvoie vers calosport.fr");
      await o.page.goto(hashOf(o)); await o.page.waitForURL("**/index.html");
      ok(o.log.token && o.log.token.id_token === "PREUVE.x.y" && o.log.token.provider === "google", "preuve envoyée à Supabase, puis accueil");
      ok(crypto.createHash("sha256").update(o.log.token.nonce).digest("hex") === q.get("nonce"), "nonce : empreinte chez Google, original chez Supabase");
      ok(await o.page.evaluate(() => !localStorage.getItem("calosport-google")), "demande oubliée après usage");
      ok(!o.log.js.length, "aucune erreur JS", o.log.js.join());
    },
    async () => {
      const o = await open(browser); await go(o); await o.page.goto(hashOf(o, "faux"));
      ok(/impossible/.test(await msg(o)) && !o.log.token, "lien fabriqué (mauvais state) refusé");
      ok(!o.page.url().includes("id_token"), "preuve retirée de l'adresse");
    },
    async () => {
      const o = await open(browser); await o.page.goto("https://calosport.fr/login.html#id_token=PREUVE&state=x");
      ok(/impossible/.test(await msg(o)) && !o.log.token, "retour sans demande refusé");
    },
    async () => {
      const o = await open(browser, { refuse: true }); await go(o); await o.page.goto(hashOf(o));
      ok(/impossible/.test(await msg(o)) && await o.page.isEnabled("#google-btn"), "refus de Supabase : message et bouton utilisable");
    },
    async () => {
      const o = await open(browser); await go(o); await o.page.goto("https://calosport.fr/login.html#error=access_denied&state=x");
      ok(/annulée/.test(await msg(o)), "connexion annulée chez Google : message");
    },
    async () => { const o = await open(browser, { noId: true }); await go(o); ok(o.log.oauth, "sans identifiant : ancien passage par Supabase"); },
    async () => { const o = await open(browser); await go(o, "http://localhost:8765"); ok(o.log.oauth, "autre adresse que calosport.fr : ancien passage"); },
  ];
  await Promise.all(parts.map(p => p().catch(e => ok(false, "imprévu", e.message.split("\n")[0]))));
  await browser.close(); console.log(bad ? bad + " erreur(s)" : "Tout est OK"); process.exit(bad ? 1 : 0);
})();
