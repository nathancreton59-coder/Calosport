// Pages publiques fabriquées depuis les données de l'appli (chantier 87) : le texte est dans la page, lisible sans JavaScript.
//   programmes-musculation.html (sport-programs.js), etirements.html (mobility.js), chrono-intervalles.html + chrono.css (styles .it-* de sport.css),
//   questions d'aide.html pour les robots sans JavaScript (aide-data.js, dans <noscript>), et le menu du bas de toutes les pages publiques.
// Lancer après une modification de ces fichiers : node outils/pages-publiques.js   (referencement-check.js vérifie que tout est à jour)
const fs = require("fs"), path = require("path"), vm = require("vm");
const { TOOLS, setNav } = require("./liens.js");
const ROOT = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const nb = h => h.replace(/>[^<]+</g, x => x.replace(/ ([:;?!»%])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/(\d) (kcal|kg|km|g|min|s|%)(?![\wà-ÿ])/g, "$1\u00a0$2"));
const run = (code, names) => { const b = { t: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v && v[k] != null ? v[k] : m) }; b.window = b; vm.createContext(b); vm.runInContext(code + `;globalThis.OUT = { ${names} };`, b); return b.OUT; };

// ---------- modèle : tête de page et bas de page repris de calcul-1rm.html ----------
const MODEL = read("calcul-1rm.html"), V = MODEL.match(/\?v=\w+/)[0];
const title0 = MODEL.match(/<title>(.*?)<\/title>/)[1], desc0 = MODEL.match(/name="description" content="(.*?)"/)[1];
function page(file, title, desc, main, { head = "", foot = "" } = {}){
  const top = MODEL.slice(0, MODEL.indexOf("<main>")).split("calcul-1rm.html").join(file).split(title0).join(title).split(desc0).join(desc)
    .replace("<!DOCTYPE html>\n", "<!DOCTYPE html>\n<!-- Page fabriquée par outils/pages-publiques.js : modifier là-bas, puis relancer -->\n")
    .replace(`<link rel="stylesheet" href="public.css${V}">\n`, m => m + head);
  const low = MODEL.match(/<nav class="links"[\s\S]*?<\/footer>\n/)[0];
  return setNav(top + nb(`<main>\n${main}</main>\n\n`) + low, file) + `\n${foot}</body>\n</html>\n`;
}
const cta = (title, text) => `  <div class="panel end">\n    <h2>${title}</h2>\n    <p>${text}</p>\n    <a class="btn main" href="login.html?inscription=1">Créer mon compte</a>\n  </div>\n`;
const dur = s => s < 60 ? s + " s" : Math.floor(s / 60) + " min" + (s % 60 ? " " + s % 60 : "");

// ---------- programmes ----------
function programmes(){
  const src = read("sport-programs.js"), { P, E, D } = run(src.slice(0, src.indexOf("function normalizeExoName")) + src.match(/function programDayDuration[\s\S]*?\n\}/)[0], "P: PROGRAMS, E: PROGRAM_EXERCISES, D: programDayDuration");
  const list = [["Upper / Lower", "upper-lower"], ["Push / Pull / Legs", "push-pull-legs"], ["5×5", "5x5"]].map(([n, id]) => ({ id, n, p: P.find(p => p.name === n || p.short === n) }));
  const full = P.find(p => p.name === "Full body"), time = p => { const m = p.days.map(D), a = Math.min(...m), b = Math.max(...m); return a === b ? `${a} min` : `${a} à ${b} min`; };
  const row = (href, name, p) => `      <tr><th scope="row"><a href="${href}">${name}</a></th><td>${esc(p.level)}</td><td>${esc(p.freq.replace(/ séances \/ semaine/, ""))}</td><td>${time(p)}</td></tr>\n`;
  const block = ({ id, n, p }) => `  <section id="${id}">\n    <h2>Programme ${n}</h2>\n    <p>${esc(p.desc)}</p>\n    <p class="meta">${esc(p.level)} · ${esc(p.freq)} · ${esc(p.goal)}</p>\n` + p.days.map(d => `    <h3>${esc(d.name)}</h3>
    <div class="table"><table class="num">
      <thead><tr><th scope="col">Exercice</th><th scope="col">Séries × rép.</th><th scope="col">Repos</th></tr></thead>
      <tbody>${d.exercises.map(([k, s, r, rest]) => `<tr><th scope="row">${esc(E[k].name)}</th><td>${s} × ${r}</td><td>${dur(rest)}</td></tr>`).join("")}</tbody>
    </table></div>\n`).join("") + "  </section>\n";
  return page("programmes-musculation.html", "Programmes de musculation gratuits : PPL, full body, upper lower — Calosport",
    "Quatre programmes de musculation gratuits : full body, push pull legs, upper lower et 5×5, avec exercices, séries, répétitions et repos.",
`  <h1>Programmes de musculation gratuits</h1>
  <p class="lead">Quatre programmes complets, avec les exercices, les séries, les répétitions et les temps de repos. Choisis surtout selon le nombre de jours où tu peux vraiment t'entraîner.</p>

  <h2>Lequel choisir ?</h2>
  <div class="table"><table>
    <thead><tr><th scope="col">Programme</th><th scope="col">Niveau</th><th scope="col">Jours</th><th scope="col">Durée</th></tr></thead>
    <tbody>
${row("carnet-musculation.html", "Full body", full)}${list.map(x => row("#" + x.id, x.n, x.p)).join("")}    </tbody>
  </table></div>
  <ul>
    <li><b>Tu débutes</b> : commence par le full body. Tu répètes souvent les mêmes mouvements, c'est le plus simple pour les apprendre.</li>
    <li><b>Tu veux surtout gagner en force</b> : le 5×5 se concentre sur quelques gros exercices avec barre.</li>
    <li><b>Tu as 4 jours</b> : l'upper lower travaille chaque muscle deux fois par semaine.</li>
    <li><b>Tu as 3 ou 6 jours</b> : le push pull legs. En 3 jours, chaque muscle n'est travaillé en priorité qu'une fois par semaine.</li>
  </ul>
  <p>Le <a href="carnet-musculation.html">programme full body</a> est détaillé avec ses fiches à imprimer.</p>

${list.map(block).join("\n")}
  <h2>Avec quelle charge commencer ?</h2>
  <p>Prends une charge qui te laisse 1 à 2 répétitions de réserve à la fin de la série, avec une bonne technique. Si tu connais ta charge maximale, le <a href="calcul-1rm.html">calcul du 1RM</a> donne un repère pour chaque nombre de répétitions.</p>

  <h2>Quand changer de programme ?</h2>
  <p>Garde-le tant que tu progresses. Changer toutes les deux semaines empêche de voir ce qui marche. Si tu n'avances plus pendant plusieurs séances, une semaine plus légère aide souvent avant de tout changer.</p>
  <p>Fais quelques séries légères avant le premier exercice lourd. Si un mouvement fait mal, arrête-le et remplace-le. Après une blessure ou un problème de santé, demande d'abord l'avis d'un professionnel de santé.</p>

` + cta("Note ces séances dans l'appli", "Dans Calosport, note tes séries, lance le repos et retrouve tes charges d'une séance à l'autre. Gratuit et sans publicité."));
}

// ---------- étirements ----------
function etirements(){
  const src = read("mobility.js"), { M, R, seg, tip } = run(src.slice(0, src.indexOf("let mob = null")) + src.match(/function mobSegments[\s\S]*?\n\}/)[0] + src.match(/function mobSeconds.*/)[0], "M: MOB_MOVES, R: MOB_ROUTINES, seg: mobSeconds, tip: MOB_ADVICE");
  const order = [...new Set(R.flatMap(r => r.moves))], side = m => dur(m.s) + (m.two ? " par côté" : "");
  return page("etirements.html", "Étirements après le sport : 6 routines de 7 à 10 min — Calosport",
    "Six routines d'étirements et de mobilité de 7 à 10 minutes : haut du corps, bas du corps, dos, corps entier, avant la séance et soir.",
`  <h1>Étirements : six routines courtes</h1>
  <p class="lead">Des routines sans matériel, à faire après une séance, avant, ou un jour de repos. Chaque mouvement est expliqué plus bas.</p>
  <p>${esc(tip)}</p>

  <h2>Choisis ta routine</h2>
  <div class="table"><table>
    <thead><tr><th scope="col">Routine</th><th scope="col">Pour quoi</th><th scope="col">Durée</th></tr></thead>
    <tbody>
${R.map(r => `      <tr><th scope="row"><a href="#${r.id}">${esc(r.n)}</a></th><td>${esc(r.d)}</td><td>${Math.round(seg(r.moves) / 60)} min</td></tr>`).join("\n")}
    </tbody>
  </table></div>

${R.map(r => `  <section class="panel" id="${r.id}">
    <h2>${esc(r.n)}</h2>
    <p class="meta">${esc(r.d)} · environ ${Math.round(seg(r.moves) / 60)} min</p>
    <ol>${r.moves.map(k => `<li><a href="#m-${k}">${esc(M[k].n)}</a> : ${side(M[k])}</li>`).join("")}</ol>
  </section>`).join("\n")}

  <h2>Avant ou après la séance ?</h2>
  <p>Avant, préfère la routine « Avant la séance » : des mouvements lents, sans position tenue, puis quelques séries légères. Garde les positions tenues pour après la séance ou un autre moment de la journée.</p>
  <p>Les étirements ne remplacent pas l'échauffement et ne font pas disparaître les courbatures. Ils servent surtout à garder de la souplesse et à finir au calme.</p>

  <h2>Les mouvements expliqués</h2>
${order.map(k => `  <h3 id="m-${k}">${esc(M[k].n)}</h3>\n  <p>${esc(M[k].d)} <span class="meta">${side(M[k])}.</span></p>`).join("\n")}

  <h2>Quand éviter</h2>
  <p>N'étire pas une zone blessée ou douloureuse. En cas de douleur qui dure, d'opération récente ou de grossesse, demande l'avis d'un professionnel de santé.</p>

` + cta("Laisse-toi guider par le chrono", "Dans Calosport, ces routines défilent toutes seules, avec un son à chaque changement. Gratuit et sans publicité."));
}

// ---------- chrono ----------
function chrono(){
  const { P } = run(read("interval-timer.js").split("let it = null")[0], "P: IT_PRESETS"), total = p => p.rounds * p.work + (p.rounds - 1) * p.rest, clock = s => Math.floor(s / 60) + " min" + (s % 60 ? " " + s % 60 : "");
  const line = (id, n, use) => `      <tr><th scope="row">${n}</th><td>${P[id].work} s</td><td>${P[id].rest ? P[id].rest + " s" : "le reste"}</td><td>${P[id].rounds}</td><td>${clock(total(P[id]))}</td></tr>\n`;
  return page("chrono-intervalles.html", "Chrono Tabata, HIIT et EMOM en ligne gratuit — Calosport",
    "Chrono d'intervalles gratuit en ligne : Tabata 20/10, HIIT 40/20, EMOM ou réglage libre. Plein écran, avec son, sans compte et sans publicité.",
`  <h1>Chrono Tabata, HIIT et EMOM</h1>
  <p class="lead">Un chrono d'intervalles plein écran, avec un son à chaque changement. Sans compte et sans publicité.</p>
  <div class="panel">
    <div class="start" id="start" hidden>
      <button class="btn main" type="button" data-mode="tabata">Tabata : 20 s / 10 s</button>
      <button class="btn main" type="button" data-mode="hiit">HIIT : 40 s / 20 s</button>
      <button class="btn main" type="button" data-mode="emom">EMOM : chaque minute</button>
      <button class="btn second" type="button" data-mode="perso">Régler mon chrono</button>
    </div>
    <p class="note">Tu pourras tout régler avant de démarrer : effort, repos et nombre de tours. Monte le son de ton téléphone et garde la page ouverte.</p>
    <noscript><p class="err">Le chrono a besoin de JavaScript.</p></noscript>
  </div>

  <h2>Les trois formats</h2>
  <div class="table"><table>
    <thead><tr><th scope="col">Format</th><th scope="col">Effort</th><th scope="col">Repos</th><th scope="col">Tours</th><th scope="col">Durée</th></tr></thead>
    <tbody>
${line("tabata", "Tabata")}${line("hiit", "HIIT")}${line("emom", "EMOM")}    </tbody>
  </table></div>
  <p>Dix secondes de préparation s'ajoutent au début.</p>

  <h3>Tabata</h3>
  <p>Huit efforts très courts et très intenses, presque sans repos. C'est bref mais dur : mieux vaut déjà être en forme et choisir un mouvement simple, comme le vélo ou les squats sans charge.</p>
  <h3>HIIT</h3>
  <p>L'entraînement par intervalles à haute intensité alterne efforts soutenus et repos. Avec 20 secondes de récupération, tu peux changer d'exercice à chaque tour. Pour débuter, essaie plutôt 20 secondes d'effort et 40 de repos.</p>
  <h3>EMOM</h3>
  <p>« Every minute on the minute » : au début de chaque minute, tu fais un nombre fixe de répétitions, puis tu récupères jusqu'à la suivante. Choisis un nombre qui te laisse au moins 15 secondes de repos.</p>

  <h2>Avant de commencer</h2>
  <ul>
    <li>Échauffe-toi 5 à 10 minutes, en montant peu à peu.</li>
    <li>Garde une bonne technique : si elle se dégrade, ralentis ou arrête.</li>
    <li>Laisse au moins un jour entre deux séances très intenses.</li>
    <li>Arrête-toi en cas de douleur dans la poitrine, de malaise ou d'essoufflement inhabituel, et demande de l'aide.</li>
  </ul>
  <p>Si tu reprends le sport après une longue pause, ou si tu as un problème de santé, demande l'avis d'un médecin avant un effort intense. Pour courir, vois plutôt tes <a href="allures-course.html">allures de course</a>.</p>

` + cta("Garde ce chrono dans ta poche", "Dans Calosport, le chrono note la durée dans ta séance et marche aussi sans réseau. Gratuit et sans publicité."),
  { head: `<link rel="stylesheet" href="chrono.css${V}">\n`, foot: `<script>
  // Ce que l'appli fournit d'habitude à interval-timer.js
  const t = (s, v) => s.replace(/\\{(\\w+)\\}/g, (m, k) => v && v[k] != null ? v[k] : m), nameEn = x => x;
  const escHtml = s => { const d = document.createElement("div"); d.textContent = s; return d.innerHTML; };
  const appConfirm = async s => confirm(s), restVibrate = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e){} };
</script>
<script src="rest-sounds.js${V}"></script>
<script src="interval-timer.js${V}"></script>
<script>
  let opener = null;
  document.getElementById("start").hidden = false;
  document.getElementById("start").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; opener = b; openIntervalTimer(); itSetMode(b.dataset.mode); document.querySelector("#it-overlay .it-start").focus(); });
  { const close = closeIntervalTimer; closeIntervalTimer = () => { close(); if (opener) opener.focus(); }; }   // le clavier revient au bouton d'où il vient
  addEventListener("keydown", e => { if (e.key === "Escape" && it) itConfirmStop(); });
</script>
` });
}
function chronoCss(){
  const css = read("sport.css"), a = css.indexOf(".it-overlay{"), z = css.indexOf("}", css.indexOf(".it-end-title{")) + 1;
  return `/* Copie des styles du chrono de sport.css, faite par outils/pages-publiques.js : modifier sport.css, puis relancer */\n:root{ --volt:#93B6D4; } :root[data-theme="light"]{ --volt:#2E4A62; }\n.btn-reset{ font:inherit; color:inherit; padding:0; cursor:pointer; }\n.start{ display:grid; gap:10px; } .start[hidden]{ display:none; } .start .btn{ margin:0; } .start .btn.second{ background:none; border:1px solid var(--field); color:var(--text); }\n.panel > .start + .note{ margin-top:16px; }\n${css.slice(a, z)}\n`;
}

// ---------- aide : même texte pour les robots sans JavaScript ----------
function aide(){
  const A = run(read("aide-data.js"), "A: window.AIDE").A.filter(th => !th.plus);   // Calosport+ : à ajouter ici le jour du lancement
  const text = A.map(t => `<h2>${esc(t.name)}</h2>\n` + t.list.map(x => `<h3>${esc(x.q)}</h3>\n${x.a.split("\n").map(p => `<p>${esc(p)}</p>`).join("\n")}`).join("\n")).join("\n");
  return read("aide.html").replace(/(<div id="aide-themes"[^>]*><\/div>\n)(?:  <!-- Sans JavaScript[\s\S]*?<\/noscript>\n)?/, (m, d) => `${d}  <!-- Sans JavaScript (robots) : copie d'aide-data.js faite par outils/pages-publiques.js -->\n  <noscript class="aide-static">\n${text}\n</noscript>\n`);
}

const files = { "programmes-musculation.html": programmes(), "etirements.html": etirements(), "chrono-intervalles.html": chrono(), "chrono.css": chronoCss(), "aide.html": aide() };
for (const f of [...TOOLS.map(x => x[0]).filter(f => !files[f] && f !== "recettes-sportives.html"), "404.html"]) files[f] = setNav(read(f), f === "404.html" ? "" : f);
if (require.main === module) for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(ROOT, f), s);
module.exports = { stale: () => Object.keys(files).filter(f => !fs.existsSync(path.join(ROOT, f)) || read(f) !== files[f]) };
