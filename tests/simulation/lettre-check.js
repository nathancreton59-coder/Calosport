// « Lettre à moi-même » (chantier 75) : vrai code, fausse API Supabase en mémoire (fake-api.js).
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/lettre-check.js (5 parties en parallèle ; PART=1 à 5 pour une seule ; SHOTS=dossier pour des captures)
const { chromium } = require("playwright");
const fs = require("fs");
if (!process.env.PART){
  const { spawn } = require("child_process");
  Promise.all([1, 2, 3, 4, 5].map(n => new Promise(res => {
    let out = ""; const c = spawn(process.execPath, [__filename], { env: { ...process.env, PART: String(n) } });
    c.stdout.on("data", x => { out += x; }); c.stderr.on("data", x => { out += x; });
    c.on("close", code => { console.log(out.trim()); res(code); });
  }))).then(codes => { const bad = codes.filter(Boolean).length; console.log(bad ? `ÉCHEC dans ${bad} partie(s)` : "TOUT EST OK (5 parties)"); process.exit(bad ? 1 : 0); });
  return;
}
const { BASE, SB, UID, db, writes, RPC, api, session } = require("./fake-api");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "ÉCHEC ") + m); if (!c) fails++; };
const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const key = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const uid = () => require("crypto").randomUUID();
const SECRET = `Souviens-toi du premier jour <img src=x onerror="window.pwned=1"> & "courage"\nÀ bientôt 💪`;
const P = db.profiles[0];
let missing = false, refuse = false, down = false;
Object.assign(RPC, { get_shopping_share: { share: null, invitations: [] }, get_blocked_users: [] });
const letter = o => ({ id: uid(), user_id: UID, body: SECRET, kind: "date", target_kg: null, goal_dir: null, goal_since: null, open_on: key(day(30)), created_at: day(-120).toISOString(), opened_at: null, ...o });
const goalLetter = o => letter({ kind: "goal", target_kg: 70, goal_dir: "down", goal_since: day(-120).toISOString(), open_on: null, ...o });
const weigh = (kg, ago) => ({ id: uid(), user_id: UID, weight_kg: kg, logged_at: day(-ago).toISOString() });
function reset(p = {}){
  Object.assign(P, { goal: "seche", target_weight_kg: 70, weight_kg: 80, height_cm: 178, age: 31, weight_unit: "kg", app_mode: "both", pause_periods: [], theme_preference: "light" }, p);
  db.weight_logs = [weigh(82, 130), weigh(76, 2)]; db.self_letters = []; writes.length = 0; missing = refuse = down = false;
}

(async () => {
  const browser = await chromium.launch();
  setTimeout(() => { console.log("ÉCHEC délai dépassé"); process.exit(1); }, 400000).unref();
  const errs = [];
  async function device({ lang = "fr", width = 390, theme = "light" } = {}){
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block", locale: lang === "fr" ? "fr-FR" : "en-US", reducedMotion: "reduce", acceptDownloads: true });
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
      const u = r.request().url(), m = r.request().method();
      if (!u.startsWith(SB) || down) return r.abort("internetdisconnected");
      if (u.includes("/self_letters") && m !== "OPTIONS"){
        if (missing) return r.fulfill({ status: 404, contentType: "application/json", headers: H, body: JSON.stringify({ code: "PGRST205", message: "Could not find the table 'public.self_letters' in the schema cache" }) });
        if (refuse && m !== "GET") return r.fulfill({ status: 400, contentType: "application/json", headers: H, body: JSON.stringify({ code: "23514", message: "refus" }) });
      }
      return api(r);
    });
    await ctx.addInitScript(([s, l, th]) => { if (localStorage.getItem("lt-init")) return; localStorage.setItem("lt-init", "1");
      localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", s); localStorage.setItem("calosport-lang", l); localStorage.setItem("calosport-theme-pref", th); localStorage.setItem("calosport-theme-resolved", th); }, [JSON.stringify(session(3600)), lang, theme]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message));
    const D = { ctx, page };
    // Progression : la carte est chargée
    D.prog = async () => { await page.goto(BASE + "progress.html"); await page.waitForFunction(() => ltState !== "loading", null, { timeout: 15000 }); await page.waitForTimeout(500); };
    D.home = async (q = "") => { await page.goto(BASE + "index.html" + q); await page.waitForTimeout(2000); };
    D.card = () => page.locator("#letter-card").innerText();
    D.yes = async (n = "ok") => { await page.locator(`.app-dialog button${n === "ok" ? ".ok" : ":not(.ok)"}`).click(); await page.waitForTimeout(400); };
    D.shot = async n => { if (process.env.SHOTS){ fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: process.env.SHOTS + "/" + n + ".png" }); } };
    D.see = () => page.locator("#letter-card").scrollIntoViewIfNeeded();
    D.weigh = async kg => { await page.fill("#weight-input", String(kg)); await page.locator("#weight-input + button").click(); await page.waitForTimeout(1200); if (await page.locator(".app-dialog").count()) await D.yes(); };
    D.target = async kg => { await page.fill("#target-weight-input", String(kg)); await page.locator(".forecast-goal-row button").click(); await page.waitForTimeout(1200); };
    return D;
  }
  const L = () => db.self_letters;

  let d, p, c;
  if (process.env.PART === "1"){
  console.log("--- Écrire, attendre l'objectif, ouvrir");
  reset();
  d = await device(); p = d.page;
  await d.prog();
  ok(/Écrire ma lettre/.test(await d.card()), "aucune lettre : invitation à écrire");
  await d.see(); await d.shot("1-vide");
  await p.click("#letter-write");
  ok(/70\.0 kg/.test(await p.locator(".lt-write fieldset").innerText()) && !await p.locator(".lt-date").isVisible(), "objectif de poids proposé, date cachée");
  await p.click(".lt-write button[type=submit]");
  ok(/Écris d'abord/.test(await p.locator(".lt-msg").innerText()) && !L().length, "lettre vide refusée");
  ok(await p.locator(".lt-write textarea").getAttribute("maxlength") === "3000", "longueur limitée à 3000");
  await p.fill(".lt-write textarea", SECRET);
  await d.shot("2-ecrire");
  await p.keyboard.press("Escape"); await p.waitForTimeout(200); await d.yes("no");
  ok(await p.locator(".lt-write textarea").inputValue() === SECRET, "Échap : confirmation, texte gardé");
  refuse = true;
  await p.click(".lt-write button[type=submit]"); await p.waitForTimeout(600);
  ok(/toujours là/.test(await p.locator(".lt-msg").innerText()) && await p.locator(".lt-write textarea").inputValue() === SECRET, "refus du serveur : le texte reste");
  refuse = false;
  await p.evaluate(() => { const b = document.querySelector(".lt-write button[type=submit]"); b.click(); b.click(); });
  await p.waitForTimeout(1000);
  ok(L().length === 1 && L()[0].kind === "goal" && Number(L()[0].target_kg) === 70 && L()[0].goal_dir === "down" && L()[0].body === SECRET, "une seule lettre enregistrée malgré un double appui");
  let c = await d.card();
  ok(/Une lettre est fermée/.test(c) && /Écrite aujourd'hui/.test(c) && /70\.0 kg/.test(c) && !/Écrire ma lettre/.test(c), "fermée : depuis quand, et pas de deuxième lettre");
  ok(!(await p.content()).includes("Souviens-toi"), "le texte n'est pas dans la page tant qu'elle est fermée");
  await d.see(); await d.shot("3-fermee");
  await d.home();
  ok(await p.locator("#letter-home").innerHTML() === "", "accueil : rien tant qu'elle est fermée");
  await d.prog();
  await d.weigh(70);
  ok(/Ta lettre t'attend/.test(await d.card()) && /Ton objectif est atteint/.test(await d.card()), "pesée à la cible : lettre prête tout de suite");
  await d.weigh(72);
  ok(/Ta lettre t'attend/.test(await d.card()), "le poids refranchit la cible : elle reste prête");
  await d.target(65);
  ok(/Ta lettre t'attend/.test(await d.card()) && Number(L()[0].target_kg) === 70, "nouvel objectif après coup : elle reste prête");
  await d.see(); await d.shot("4-prete");
  await d.home(); await d.shot("5-accueil");
  ok(/Ta lettre t'attend/.test(await p.locator("#letter-home").innerText()) && !/kg/.test(await p.locator("#letter-home").innerText()), "accueil : enveloppe, sans le poids");
  await p.click("#letter-home .lt-btn"); await d.shot("6-enveloppe");
  ok(!L()[0].opened_at && !(await p.content()).includes("Souviens-toi"), "enveloppe montrée : pas encore ouverte");
  await p.click(".lt-big"); await p.waitForSelector(".lt-letter"); await p.waitForTimeout(300); await d.shot("7-lettre");
  ok(await p.locator(".lt-letter").textContent() === SECRET && !!L()[0].opened_at, "lettre ouverte, texte exact");
  ok(!await p.evaluate(() => window.pwned) && await p.locator(".lt-letter img").count() === 0, "texte piégé affiché tel quel");
  await p.click(".lt-close");
  const at = L()[0].opened_at;
  await d.prog(); await d.weigh(69);
  c = await d.card();
  ok(/Mes lettres ouvertes \(1\)/.test(c) && /Écrire ma lettre/.test(c) && !/t'attend/.test(c), "une seule ouverture ; on peut en écrire une autre");
  await p.click(".lt-old summary"); await p.click(".lt-row .lt-link >> nth=0");
  ok(await p.locator(".lt-letter").textContent() === SECRET && L()[0].opened_at === at, "relire une ancienne lettre");
  await p.click(".lt-close"); await d.see(); await d.shot("8-anciennes");
  await p.click(".lt-row .lt-link >> nth=1"); await d.yes("no");
  ok(L().length === 1, "supprimer puis Annuler : gardée");
  await p.click(".lt-row .lt-link >> nth=1"); await d.yes();
  ok(L().length === 0, "suppression confirmée : effacée");
  }
  if (process.env.PART === "2"){
  console.log("--- Objectif changé, supprimé, déjà atteint, maintien");
  d = await device(); p = d.page;
  reset(); db.self_letters = [goalLetter()];
  await d.prog(); await d.target(72);
  ok(Number(L()[0].target_kg) === 72 && L()[0].goal_dir === "down" && !/t'attend/.test(await d.card()), "objectif changé (70 → 72) : la lettre suit");
  await d.target(78);
  ok(Number(L()[0].target_kg) === 72 && /déjà atteint/.test(await d.card()) && !/t'attend/.test(await d.card()), "objectif déjà atteint au moment du changement : pas d'ouverture surprise");
  await d.target("");
  ok(/plus d'objectif de poids/.test(await d.card()) && /72\.0 kg/.test(await d.card()), "objectif supprimé : cible gardée, date proposée");
  await d.see(); await d.shot("9-sans-objectif");
  await p.click("#letter-card .lt-btn"); await p.fill(".lt-pick input", key(day(0))); await p.click(".lt-pick button[type=submit]");
  ok(/entre demain/.test(await p.locator(".lt-pick .lt-msg").innerText()), "date d'aujourd'hui refusée");
  await p.fill(".lt-pick input", key(day(40))); await p.click(".lt-pick button[type=submit]"); await p.waitForTimeout(800);
  ok(L()[0].kind === "date" && L()[0].open_on === key(day(40)) && L()[0].target_kg === null && L()[0].goal_since === null, "date choisie à la place");
  reset(); db.self_letters = [goalLetter()]; Object.assign(P, { goal: "prise_masse", target_weight_kg: 82 });
  await d.prog();
  ok(L()[0].goal_dir === "up" && Number(L()[0].target_kg) === 82 && !/t'attend/.test(await d.card()), "passage à une prise de masse : la lettre attend dans l'autre sens");
  reset(); db.weight_logs = [weigh(69, 200), weigh(76, 2)]; db.self_letters = [goalLetter()]; await d.prog();
  ok(!/t'attend/.test(await d.card()), "une pesée d'avant la lettre ne compte pas");
  for (const [name, prof] of [["maintien sans cible", { goal: "maintien", target_weight_kg: null }], ["objectif déjà atteint", { target_weight_kg: 76 }], ["moins de 18 ans", { age: 16 }], ["cible trop basse", { target_weight_kg: 55 }], ["carnet de sport", { app_mode: "sport" }]]){
    reset(prof); await d.prog(); await p.click("#letter-write");
    ok(await p.locator(".lt-write fieldset").count() === 0 && await p.locator(".lt-date").isVisible(), name + " : date seulement");
    if (name === "maintien sans cible"){
      await p.fill(".lt-write textarea", "Coucou"); await p.click(".lt-chip >> nth=0"); await d.shot("10-date"); await p.click(".lt-write button[type=submit]"); await p.waitForTimeout(800);
      ok(L()[0].kind === "date" && L()[0].open_on > key(day(80)) && /Elle s'ouvrira le/.test(await d.card()), "« Dans 3 mois » enregistré");
    }
  }
  }
  if (process.env.PART === "3"){
  console.log("--- Date, plus tôt, plus tard, pause");
  d = await device(); p = d.page;
  reset(); db.self_letters = [letter()]; await d.prog();
  ok(/Écrite il y a (3|4) mois/.test(await d.card()), "« Écrite il y a … mois »");
  await p.getByRole("button", { name: "Ouvrir plus tôt" }).click(); await d.yes("no");
  ok(!L()[0].opened_at && await p.locator(".lt-read").count() === 0, "ouvrir plus tôt puis renoncer : reste fermée");
  await p.getByRole("button", { name: "Ouvrir plus tôt" }).click(); await d.yes(); await p.click(".lt-big"); await p.waitForSelector(".lt-letter");
  ok(!!L()[0].opened_at, "ouverte plus tôt après confirmation");
  reset(); db.self_letters = [letter({ open_on: key(day(0)) })]; await d.home();
  ok(/Ta lettre t'attend/.test(await p.locator("#letter-home").innerText()), "le jour choisi : enveloppe sur l'accueil");
  await p.click("#letter-home .lt-link"); await d.home();
  ok(await p.locator("#letter-home").innerHTML() === "", "« Plus tard » : plus rien sur l'accueil");
  await d.prog(); ok(/Ta lettre t'attend/.test(await d.card()), "toujours prête dans Progression");
  await p.evaluate(u => localStorage.removeItem("calosport-letter-" + u), UID);
  P.pause_periods = [{ start: key(day(-1)), end: key(day(2)) }]; await d.home();
  ok(await p.locator("#letter-home").innerHTML() === "", "pause : rien sur l'accueil");

  console.log("--- Migration pas encore passée");
  reset(); missing = true; await d.prog();
  ok(!await p.locator("#letter-card").isVisible(), "table absente : carte cachée");
  await d.home(); ok(await p.locator("#letter-home").innerHTML() === "", "table absente : accueil normal");
  const exp = async () => { await p.goto(BASE + "settings.html"); await p.evaluate(() => document.querySelectorAll("details.settings-group").forEach(d => { d.open = true; })); await p.waitForTimeout(1500); const [f] = await Promise.all([p.waitForEvent("download"), p.evaluate(() => exportAllData())]); return JSON.parse(fs.readFileSync(await f.path(), "utf8")); };
  let out = await exp();
  ok(!out.export.erreurs && Array.isArray(out.self_letters), "table absente : export complet, sans erreur");
  missing = false; db.self_letters = [letter()]; out = await exp();
  ok(out.self_letters.length === 1 && out.self_letters[0].body === SECRET, "export : lettres comprises");
  }
  if (process.env.PART === "4"){
  console.log("--- Hors ligne");
  d = await device(); p = d.page;
  reset(); await d.prog();
  down = true; await d.ctx.setOffline(true);
  await p.click("#letter-write"); await p.fill(".lt-write textarea", SECRET); await p.click(".lt-write button[type=submit]"); await p.waitForTimeout(1000);
  ok(!L().length && /Une lettre est fermée/.test(await d.card()), "écrite sans réseau : visible tout de suite");
  ok(!(await p.evaluate(() => JSON.stringify(localStorage))).includes("Souviens-toi"), "texte jamais dans localStorage");
  await d.weigh(70);
  ok(/Ta lettre t'attend/.test(await d.card()), "objectif atteint sans réseau : prête");
  await p.click("#letter-card .lt-btn"); await p.click(".lt-big"); await p.waitForSelector(".lt-letter");
  ok(await p.locator(".lt-letter").textContent() === SECRET, "ouverte sans réseau");
  await p.click(".lt-close"); await p.waitForTimeout(500);
  ok(/Mes lettres ouvertes \(1\)/.test(await d.card()), "rangée dans les lettres ouvertes");
  down = false; await d.ctx.setOffline(false); await p.waitForTimeout(3000);
  ok(L().length === 1 && L()[0].body === SECRET && !!L()[0].opened_at, "envoyée une seule fois au retour du réseau, ouverte");
  await p.evaluate(u => localStorage.setItem("calosport-letter-" + u, "2030-01-01"), UID);
  await p.evaluate(() => clearDeviceData());
  ok(await p.evaluate(u => localStorage.getItem("calosport-letter-" + u) === null, UID), "déconnexion : repère effacé");
  await d.ctx.close();
  }
  if (process.env.PART === "5"){
  console.log("--- Anglais, livres, thème sombre, ordinateur");
  reset({ weight_unit: "lb", theme_preference: "dark" }); db.self_letters = [goalLetter(), letter({ opened_at: day(-3).toISOString(), created_at: day(-400).toISOString(), body: "Bonjour" })];
  d = await device({ lang: "en", theme: "dark" }); p = d.page; await d.prog();
  c = await d.card();
  ok(/Letter to myself/.test(c) && /154\.3 lb/.test(c) && /Written \d+ months ago/.test(c) && /Open early/.test(c), "anglais et livres");
  ok(!/[éèà]|lettre|Elle /.test(c), "aucun français dans la carte");
  await p.click(".lt-old summary"); await p.click(".lt-row .lt-link >> nth=0");
  ok(await p.locator(".lt-letter").textContent() === "Bonjour", "texte de la lettre jamais traduit"); await d.shot("11-en-sombre-lettre");
  await p.click(".lt-close"); await d.see(); await d.shot("12-en-sombre");
  await p.getByRole("button", { name: "Delete" }).first().click(); await d.yes(); await p.click("#letter-write");
  const w = await p.locator(".lt-write").innerText(); ok(!/[éèà]|lettre|Quand|Dans /.test(w), "formulaire en anglais"); await d.shot("13-en-sombre-ecrire");
  ok(await p.evaluate(() => { const x = document.querySelector(".lt-write"); return x.scrollWidth <= x.clientWidth && document.documentElement.scrollWidth <= innerWidth; }), "aucun débordement à 390 px");
  await d.ctx.close();
  reset(); db.self_letters = [letter({ open_on: key(day(-2)) })];
  d = await device({ width: 1280, theme: "dark" }); P.theme_preference = "dark"; await d.prog(); await d.see(); await d.shot("14-ordinateur"); await d.ctx.close();
  }
  ok(!errs.length, "aucune erreur JavaScript " + errs.join(" | "));
  await browser.close();
  console.log(fails ? `${fails} ÉCHEC(S)` : "partie OK"); process.exit(fails ? 1 : 0);
})();
