// Liste des outils publics (chantier 87) : menu du bas, le même sur chaque page publique. Nouvelle page : une ligne ici.
const TOOLS = [["calculateur-calories.html", "Calculateur de calories"], ["recettes-sportives.html", "Recettes pour sportifs"], ["programmes-musculation.html", "Programmes de musculation"],
  ["carnet-musculation.html", "Carnet à imprimer"], ["calcul-1rm.html", "Calcul du 1RM"], ["chrono-intervalles.html", "Chrono Tabata et HIIT"], ["allures-course.html", "Allures de course"], ["etirements.html", "Étirements"]];
const nav = (me) => `<nav class="links" aria-label="${me ? "Autres outils gratuits" : "Outils gratuits"}">${TOOLS.filter(x => x[0] !== me).map(([u, n]) => `<a href="${me ? "" : "/"}${u}">${n}</a>`).join("")}</nav>\n`;
const setNav = (html, me) => html.replace(/<nav class="links"[^>]*>.*?<\/nav>\n/, () => nav(me));
module.exports = { TOOLS, setNav };
