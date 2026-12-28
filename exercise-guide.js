// Calosport — « Comment faire ? » : fiche d'un exercice pour les débutants (page Sport).
// Bouton dans la séance en cours, la fenêtre « Choisir un exercice » et le détail d'une séance ; la fiche s'ouvre dans une
// <dialog> par-dessus : rien n'est redessiné dessous, la saisie et le repos continuent. Rien n'est enregistré ni envoyé.
//
// Les textes (exercise-guide-data.js) et les dessins (exercise-guide-draw.js) ne sont lus qu'au premier appui. Leur adresse
// est dans <template id="eg-files"> de sport.html : pas de téléchargement à l'ouverture, mais sw.js les y trouve (pageAssets)
// et les garde pour le hors ligne, avec le même numéro ?v= que les autres.
// GUIDE_NAMES = exercices qui ont une fiche (pour savoir s'il faut un bouton sans lire les textes) : même liste que EXO_GUIDE.
const GUIDE_NAMES = [
  "Développé couché", "Développé couché haltères", "Développé incliné haltères", "Développé couché machine", "Écarté couché haltères",
  "Pec deck (butterfly)", "Écarté poulie vis-à-vis", "Pompes", "Pompes à genoux", "Dips",
  "Tractions", "Tractions assistées machine", "Tirage vertical", "Tirage horizontal", "Rowing barre", "Rowing haltère",
  "Rowing machine appui poitrine", "Rowing inversé", "Soulevé de terre", "Extension lombaire au banc", "Superman",
  "Développé militaire", "Développé épaules haltères", "Développé épaules machine", "Élévations latérales", "Élévations frontales",
  "Oiseau haltères", "Face pull", "Pompes piquées", "Curl biceps barre", "Curl biceps haltères", "Curl marteau",
  "Extensions triceps poulie", "Extension triceps corde", "Extension triceps haltère", "Barre au front", "Dips sur banc",
  "Squat", "Squat au poids du corps", "Squat gobelet", "Presse à cuisses", "Hack squat", "Fentes", "Squat bulgare haltères",
  "Soulevé de terre roumain", "Extension des jambes", "Leg curl", "Leg curl assis", "Leg curl allongé", "Abducteurs machine",
  "Adducteurs machine", "Pont fessier", "Hip thrust barre", "Chaise contre un mur", "Mollets debout", "Mollets assis",
  "Crunch", "Gainage (planche)", "Gainage latéral", "Relevé de jambes", "Mountain climbers",
  "Rameur", "Vélo", "Corde à sauter", "Course à pied",
];
// Noms des programmes préconstruits qui désignent le même exercice de la bibliothèque
const GUIDE_ALIAS = { "Curl barre": "Curl biceps barre", "Extension triceps poulie": "Extensions triceps poulie", "Leg extension": "Extension des jambes" };
const GUIDE_BY_KEY = new Map([...GUIDE_NAMES.map(n => [n, n]), ...Object.entries(GUIDE_ALIAS)].map(([k, n]) => [normalizeExoName(k), n]));

// Nom de la fiche, ou "" (pas de fiche, ou exercice créé par la personne : on ne sait pas ce qu'elle entend par là)
function guideFor(name, libId){
  const guide = GUIDE_BY_KEY.get(normalizeExoName(name));
  if (!guide) return "";
  const same = EXERCISE_LIBRARY.filter(e => normalizeExoName(e.name) === normalizeExoName(name));
  const lib = (libId && EXERCISE_LIBRARY.find(e => e.id === libId)) || same.find(e => !e.user_id) || same[0];
  return lib && lib.user_id ? "" : guide;
}
function guideButtonHtml(name, libId){
  const g = guideFor(name, libId);
  return g ? `<button type="button" class="eg-btn" data-guide="${escHtml(g)}">Comment faire ?</button>` : "";
}
// Séance en cours : l'exercice affiché ; pendant le repos, celui qui arrive (c'est le moment de lire)
function guideLiveHtml(){
  const exo = live.exercises[live.phase === "rest" && live.nextExoIdx != null ? live.nextExoIdx : live.currentExoIndex];
  return exo ? guideButtonHtml(exo.name, exo.libId) : "";
}
// Liste « Choisir un exercice » : petit « ? » à côté de l'étoile, hors du bouton qui choisit
function guidePickHtml(e){
  const g = e.user_id ? "" : guideFor(e.name, e.id);
  return g ? `<button type="button" class="eg-pick btn-reset" data-guide="${escHtml(g)}" aria-label="${escHtml(t("Comment faire : {x}", { x: libName(e) }))}"><span aria-hidden="true">?</span></button>` : "";
}

let guideFiles = null;
function loadGuideFiles(){
  return guideFiles = guideFiles || Promise.all([...document.getElementById("eg-files").content.querySelectorAll("script")].map(ref =>
    new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = ref.getAttribute("src"); s.onload = ok;
      s.onerror = () => { s.remove(); no(new Error(s.src)); };
      document.head.appendChild(s);
    }).catch(err => { if (!ref.hasAttribute("data-optional")) throw err; })   // sans les dessins, la fiche reste utile
  )).catch(err => { guideFiles = null; throw err; });
}

function guideContent(name){
  const g = window.EXO_GUIDE[name][window.i18nLang === "en" ? "en" : "fr"];
  const [use, muscles, start, steps, mistakes, safety] = g;
  const list = (tag, items) => `<${tag}>${items.map(x => `<li translate="no">${escHtml(x)}</li>`).join("")}</${tag}>`;
  const draw = typeof exoDrawing === "function" ? exoDrawing(name) : null;
  return `<p class="eg-use" translate="no">${escHtml(use)}</p>
    <p class="eg-muscles"><b>Muscles travaillés</b> <span translate="no">${escHtml(muscles)}</span></p>
    ${draw ? `<div class="eg-draw">${draw.map((svg, i) => `<figure>${svg}<figcaption>${draw.cycle ? "Position " + (i + 1) : i ? "Arrivée" : "Départ"}</figcaption></figure>`).join("")}</div>` : ""}
    <h3>Position de départ</h3><p translate="no">${escHtml(start)}</p>
    <h3>Le mouvement</h3>${list("ol", steps)}
    <h3>À éviter</h3>${list("ul", mistakes)}
    ${safety ? `<p class="eg-safe"><b>Bon à savoir</b> <span translate="no">${escHtml(safety)}</span></p>` : ""}
    <p class="eg-note">Conseils généraux. Commence léger et arrête si tu as mal. En cas de doute, demande à un coach ou à un professionnel de santé.</p>`;
}

// La fiche, en phrases courtes (certaines voix s'arrêtent au milieu d'un texte long)
function guideSpeech(name){
  const [use, muscles, start, steps, mistakes, safety] = window.EXO_GUIDE[name][window.i18nLang === "en" ? "en" : "fr"];
  return [nameEn(name), use, `${t("Muscles travaillés")} : ${muscles}`, t("Position de départ"), start, t("Le mouvement"), ...steps, t("À éviter"), ...mistakes, safety].filter(Boolean)
    .flatMap(x => x.split(/(?<=[.!?])\s+/));
}

async function openGuide(name){
  const d = document.createElement("dialog");
  d.className = "eg-dialog";
  d.setAttribute("aria-labelledby", "eg-title");
  d.innerHTML = `<div class="eg-head"><h2 id="eg-title" translate="no">${escHtml(nameEn(name))}</h2>
      ${typeof voiceSupported === "function" && voiceSupported() ? '<button type="button" class="eg-btn eg-listen" hidden>🔊 Écouter</button>' : ""}
      <button type="button" class="eg-close" aria-label="Fermer">✕</button></div>
    <div class="eg-rest" hidden></div>
    <div class="eg-body" tabindex="0" role="group" aria-labelledby="eg-title"><p>Chargement…</p></div>`;
  document.body.appendChild(d);
  const body = d.querySelector(".eg-body"), rest = d.querySelector(".eg-rest");
  // Repos en cours : le temps restant reste visible pendant la lecture
  let resting = false;
  const showRest = () => {
    const on = typeof live !== "undefined" && live && live.phase === "rest" && document.getElementById("live-overlay").classList.contains("open");
    const txt = on ? t("Repos : {x}", { x: formatTime(live.restRemaining) }) : resting ? t("Repos terminé") : "";
    resting = resting || on;
    if (rest.textContent !== txt) rest.textContent = txt;
    rest.hidden = !txt;
  };
  showRest();
  // Lecture à voix haute (voix du téléphone, voice-coach.js) : phrase par phrase, coupée à la fermeture
  const listen = d.querySelector(".eg-listen");
  let reading = false;
  const readLabel = () => { reading = reading && speechSynthesis.speaking; const txt = t(reading ? "⏹ Arrêter" : "🔊 Écouter"); if (listen.textContent !== txt) listen.textContent = txt; };
  if (listen) listen.addEventListener("click", () => {
    if (reading){ reading = false; speechSynthesis.cancel(); readLabel(); return; }
    speechSynthesis.cancel();
    guideSpeech(name).forEach(x => voiceSay(x));
    reading = true; listen.textContent = t("⏹ Arrêter");
    readingSince = Date.now();
  });
  let readingSince = 0;
  const timer = setInterval(() => { showRest(); if (reading && Date.now() - readingSince > 1500) readLabel(); }, 250);
  d.addEventListener("click", e => { if (e.target === d || e.target.closest(".eg-close")) d.close(); });
  d.addEventListener("keydown", e => e.stopPropagation());   // Échap ne ferme que la fiche, pas la fenêtre dessous
  d.addEventListener("close", () => { clearInterval(timer); if (reading) speechSynthesis.cancel(); d.remove(); });
  d.showModal();
  const fill = async () => {
    try {
      await loadGuideFiles();
      body.innerHTML = guideContent(name);
      if (listen) listen.hidden = false;
    } catch (e) {
      body.innerHTML = `<p>La fiche n'a pas pu se charger. Vérifie ta connexion, puis réessaie.</p><button type="button" class="eg-btn eg-retry">Réessayer</button>`;
      body.querySelector(".eg-retry").onclick = fill;
    }
  };
  await fill();
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-guide]");
  if (b && !document.querySelector(".eg-dialog")) openGuide(b.dataset.guide);
});
