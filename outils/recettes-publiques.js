// Page publique des recettes (chantier 87) : fabrique recettes-sportives.html depuis recettes-data.js, pour que Google et
// un navigateur sans JavaScript lisent tout le texte. Lancer après toute modification d'une des recettes choisies :
//   node outils/recettes-publiques.js
// Garde le numéro ?v= de la page existante. referencement-check.js vérifie que la page est à jour.
const fs = require("fs"), path = require("path"), vm = require("vm");
const { setNav } = require("./liens.js");
const ROOT = path.join(__dirname, ".."), OUT = path.join(ROOT, "recettes-sportives.html");
const box = {}; box.window = box; vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(ROOT, "recettes-data.js"), "utf8") + ";globalThis.LIST = RECIPES;", box);
const GROUPS = [
  ["Petits-déjeuners", ["porridge-banane", "pancakes-proteines", "overnight-oats"]],
  ["Plats", ["poulet-curry", "chili", "wraps-poulet", "dahl", "poelee-dinde", "saumon-patate-douce"]],
  ["Collations et desserts", ["energy-balls", "fromage-blanc-cacao", "banana-bread"]],
];
const TAGS = { seche: "Sèche", masse: "Prise de masse", maintien: "Maintien", vegetarien: "Végétarien", budget: "Petit budget" };
const TEMPLATE = String.raw`<!DOCTYPE html>
<!-- Page fabriquée par outils/recettes-publiques.js depuis recettes-data.js : modifier là-bas, puis relancer -->
<html lang="fr">
<head>
<meta charset="UTF-8">
<!-- Seules les adresses listées ici peuvent être chargées ou contactées ; la page refuse aussi de s'afficher dans le cadre d'un autre site -->
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'">
<style id="af">html{display:none!important}</style><script>if(self===top){document.getElementById("af").remove()}</script><noscript><style>html{display:block!important}</style></noscript>
<script>(function(){try{var t=localStorage.getItem("calosport-theme-resolved")||"dark";document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>
<title>Recettes pour sportifs avec calories et macros — Calosport</title>
<meta name="description" content="Douze recettes pour sportifs avec calories, protéines, glucides et lipides par part : petits-déjeuners, plats, collations et desserts, étapes comprises.">
<link rel="canonical" href="https://calosport.fr/recettes-sportives.html">
<meta property="og:title" content="Recettes pour sportifs avec calories et macros — Calosport">
<meta property="og:description" content="Douze recettes pour sportifs avec calories, protéines, glucides et lipides par part : petits-déjeuners, plats, collations et desserts, étapes comprises.">
<meta property="og:image" content="https://calosport.fr/calosport-partage.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Calosport : mange, bouge, progresse">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Calosport">
<meta property="og:locale" content="fr_FR">
<meta property="og:url" content="https://calosport.fr/recettes-sportives.html">
<meta name="twitter:card" content="summary_large_image">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="icon" type="image/svg+xml" href="calosport-icon.svg?v=20261227a">
<link rel="alternate icon" href="calosport-icon-32.png?v=20261227a">
<link rel="apple-touch-icon" href="calosport-icon-192.png?v=20261227a">
<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#2F5A3E">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Calosport">
<link rel="preload" href="vendor/fonts/work-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="vendor/fonts/fraunces-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="vendor/fonts.css">
<link rel="stylesheet" href="public.css?v=20261227a">
<script src="display-prefs.js?v=20261227a"></script>
</head>
<body>

<header class="top">
  <a class="name" href="bienvenue.html"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="62" fill="none" stroke="currentColor" stroke-width="22" stroke-linecap="round" stroke-dasharray="295.6 94" transform="rotate(42 100 100)"/><g transform="translate(124,99) scale(2.25)" fill="var(--gold)"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></g></svg>Calosport</a>
  <a class="join" href="login.html?inscription=1">Créer mon compte</a>
</header>

<main>
  <h1>Recettes pour sportifs, avec calories et macros</h1>
  <p class="lead">Douze recettes simples, avec les calories, les protéines, les glucides et les lipides de chaque part déjà calculés.</p>

  <h2>Les douze recettes en un coup d'œil</h2>
  <div class="table"><table class="num">
    <caption>Valeurs pour une part</caption>
    <thead><tr><th scope="col">Recette</th><th scope="col">kcal</th><th scope="col">Protéines</th><th scope="col">Temps</th></tr></thead>
    <tbody>
@@TABLE@@    </tbody>
  </table></div>

@@RECIPES@@
  <h2>Comment choisir ?</h2>
  <p>Aucune recette ne fait prendre du muscle ou perdre du gras à elle seule : c'est l'ensemble de la journée qui compte. Pars de ton <a href="calculateur-calories.html">objectif de calories et de macros</a>, puis choisis les recettes qui y entrent. Pour manger plus ou moins, change d'abord la quantité de riz, de pâtes ou d'avoine.</p>

  <h2>D'où viennent les valeurs ?</h2>
  <p>Elles sont calculées à partir du poids de chaque ingrédient, pesé cru sauf mention contraire, avec des valeurs moyennes. Elles changent un peu selon les marques et la cuisson. Les allergènes indiqués sont une aide, pas une garantie : lis toujours les étiquettes.</p>

  <div class="panel end">
    <h2>Les ${box.LIST.length} recettes sont dans l'appli</h2>
    <p>Adapte les quantités au nombre de personnes, prépare ta semaine et ta liste de courses, puis note ton repas. Gratuit et sans publicité.</p>
    <a class="btn main" href="login.html?inscription=1">Créer mon compte</a>
  </div>
</main>

<nav class="links" aria-label="Autres outils gratuits"><a href="calculateur-calories.html">Calculateur de calories</a><a href="calcul-1rm.html">Calcul du 1RM</a><a href="allures-course.html">Allures de course</a><a href="carnet-musculation.html">Carnet à imprimer</a></nav>
<footer class="links low"><a href="bienvenue.html">Découvrir Calosport</a><a href="aide.html">Aide</a><a href="legal.html#confidentialite">Confidentialité</a></footer>

</body>
</html>
`;

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const min = n => n < 60 ? n + " min" : Math.floor(n / 60) + " h" + (n % 60 ? " " + n % 60 : "");

function build(v){
  let table = "", out = "";
  for (const [title, ids] of GROUPS){
    out += `  <h2>${title}</h2>\n`;
    for (const id of ids){
      const r = box.LIST.find(x => x.id === id); if (!r) throw new Error("recette absente : " + id);
      const p = box.recipePerPortion(r), al = box.allergenText(r);
      table += `      <tr><th scope="row"><a href="#${id}">${esc(r.nom)}</a></th><td>${p.kcal}</td><td>${p.p} g</td><td>${min(r.temps)}</td></tr>\n`;
      out += `  <article class="panel recipe" id="${id}">
    <h3>${esc(r.nom)}</h3>
    <p class="meta">${min(r.temps)} · ${r.parts > 1 ? r.parts + " parts" : "1 part"} · ${r.tags.map(x => TAGS[x]).join(" · ")}</p>
    <ul class="macros four"><li><b>${p.kcal}</b><span>kcal</span></li><li><b>${p.p} g</b><span>Protéines</span></li><li><b>${p.g} g</b><span>Glucides</span></li><li><b>${p.l} g</b><span>Lipides</span></li></ul>
    <h4>Ingrédients${r.parts > 1 ? ` pour ${r.parts} parts` : ""}</h4>
    <ul>${r.ing.map(i => `<li>${esc(i[2])}</li>`).join("")}</ul>
    <h4>Préparation</h4>
    <ol>${r.etapes.map(e => `<li>${esc(e)}</li>`).join("")}</ol>${al ? `\n    <p class="note">Contient : ${esc(al)}.</p>` : ""}
  </article>\n`;
    }
  }
  // Espaces insécables avant « : ; ? ! » et les unités, hors balises
  const nb = h => h.replace(/>[^<]+</g, x => x.replace(/ ([:;?!»%])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/(\d) (kcal|kg|g|min|ml|%)(?![\wà-ÿ])/g, "$1\u00a0$2"));
  const html = setNav(TEMPLATE, "recettes-sportives.html").replace("@@TABLE@@", table).replace("@@RECIPES@@", out), cut = html.indexOf("<main>");
  return (html.slice(0, cut) + nb(html.slice(cut))).replace(/\?v=\w+/g, v);
}
const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
const version = (old || fs.readFileSync(path.join(ROOT, "bienvenue.html"), "utf8")).match(/\?v=\w+/)[0];
if (require.main === module){ fs.writeFileSync(OUT, build(version)); console.log("recettes-sportives.html écrite"); }
module.exports = { upToDate: () => old === build(version) };
