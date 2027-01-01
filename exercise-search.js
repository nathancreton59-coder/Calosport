// Calosport — page Sport : trouver un exercice (chargé avant sport-planning.js).
//  - autres noms : « arm curl », « bench press », « skull crusher », « sdt »… mènent à l'exercice de la bibliothèque ;
//  - muscles : « Pectoraux / Triceps » compte pour les deux (Dips proposé pour les triceps), Jambes et Quadriceps vont ensemble ;
//  - remplacer un exercice : voir exo-match.js (closeExercises).
// Nouvel exercice commun : son nom français et anglais suffisent ; ajouter une ligne ici seulement pour un surnom de salle.

// [début du nom normalisé (sans accents, minuscules), autres noms]
const EXO_ALIASES = [
  ["curl ", "arm curl bras"], ["curl pupitre", "larry scott preacher machine a biceps"], ["curl marteau", "hammer"], ["curl biceps machine", "machine a biceps"],
  ["developpe couche", "bench press dc banc"], ["developpe incline", "incline bench press di"], ["developpe decline", "decline bench press"],
  ["developpe militaire", "ohp overhead press shoulder press"], ["developpe epaules", "shoulder press"], ["dips", "dip repulsions barres paralleles"],
  ["souleve de terre", "deadlift sdt"], ["souleve de terre roumain", "rdl romanian"], ["tirage vertical", "lat pulldown poulie haute tirage nuque poitrine"],
  ["tirage horizontal", "seated row rowing assis poulie basse"], ["tractions", "pull up chin up traction"], ["rowing", "row tirage buste penche"], ["shrugs", "haussements trapezes"],
  ["extension triceps", "pushdown triceps poulie"], ["extensions triceps", "pushdown corde"], ["barre au front", "skull crusher"], ["kickback triceps", "kick back"],
  ["pec deck", "peck deck papillon fly machine a pecs"], ["ecarte", "fly flyes papillon"], ["pompes", "push up pushup"], ["elevations laterales", "lateral raise epaules cote"],
  ["elevations frontales", "front raise"], ["oiseau", "reverse fly arriere epaules rear delt"], ["rowing menton", "upright row"], ["face pull", "tirage visage"],
  ["presse a cuisses", "leg press"], ["extension des jambes", "leg extension quadriceps machine"], ["leg curl", "flexion des jambes ischios machine"], ["squat", "flexion"], ["squat gobelet", "goblet"],
  ["squat bulgare", "bulgarian split squat fente bulgare"], ["fentes", "lunge lunges fente"], ["hip thrust", "releve de bassin"], ["pont fessier", "glute bridge"], ["mollets", "calf calves raise extension mollet"],
  ["gainage", "plank planche core"], ["crunch", "abdos"], ["releve de jambes", "leg raise"], ["tapis de course", "treadmill course"], ["course", "running footing jogging"],
  ["velo", "bike cycling"], ["rameur", "rower rowing machine"], ["simulateur d'escalier", "stairmaster stepper"], ["corde a sauter", "jump rope"], ["epaule", "clean"], ["arrache", "snatch"], ["burpees", "burpee"],
];
const EXO_MUSCLE_WORDS = { "Biceps": "bras arms", "Triceps": "bras arms", "Avant-bras": "forearms poignets", "Pectoraux": "pecs poitrine chest", "Dos": "back dorsaux trapezes", "Épaules": "shoulders deltoides",
  "Abdominaux": "abdos abs ventre sangle core", "Jambes": "cuisses legs", "Quadriceps": "quads cuisses jambes legs", "Ischios": "hamstrings cuisses jambes legs", "Fessiers": "fesses glutes", "Mollets": "calves" };
// Les plus courants, par muscle : proposés en premier
const EXO_COMMON = new Set(["Développé couché", "Développé couché haltères", "Développé couché machine", "Développé incliné haltères", "Développé incliné barre", "Pec deck (butterfly)", "Écarté poulie vis-à-vis", "Pompes", "Dips",
  "Tractions", "Tirage vertical", "Tirage horizontal", "Rowing barre", "Rowing haltère", "Rowing machine appui poitrine", "Développé militaire", "Développé épaules haltères", "Développé épaules machine", "Élévations latérales", "Face pull", "Oiseau haltères",
  "Curl biceps barre", "Curl biceps haltères", "Curl marteau", "Curl pupitre machine", "Curl incliné haltères", "Curl biceps poulie basse", "Extensions triceps poulie", "Extension triceps corde", "Barre au front", "Extension triceps nuque poulie", "Dips triceps machine", "Dips sur banc", "Développé couché prise serrée",
  "Squat", "Presse à cuisses", "Hack squat", "Extension des jambes", "Fentes", "Fentes marchées haltères", "Squat bulgare haltères", "Squat gobelet", "Leg curl allongé", "Leg curl assis", "Soulevé de terre roumain", "Soulevé de terre", "Hip thrust barre", "Hip thrust machine", "Pont fessier", "Abducteurs machine",
  "Mollets debout", "Mollets assis", "Mollets à la presse", "Crunch", "Gainage (planche)", "Relevé de jambes suspendu", "Crunch à la poulie", "Tapis de course", "Vélo elliptique", "Rameur", "Vélo d'appartement"]);

const exoNorm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const exoMuscles = m => String(m || "Autre").split("/").map(x => x.trim());
const exoTextCache = new WeakMap();
// Tout ce qui permet de trouver un exercice, en français comme en anglais
function exoSearchText(e){
  if (exoTextCache.has(e)) return exoTextCache.get(e);
  const n = exoNorm(e.name), own = !!e.user_id;
  const more = own ? "" : EXO_ALIASES.filter(([k]) => n.startsWith(k)).map(x => x[1]).join(" ");
  const text = exoNorm([e.name, own ? "" : e.name_en, e.muscle_group, exoMuscles(e.muscle_group).map(m => EXO_MUSCLE_WORDS[m]).join(" "), window.i18nLang === "en" ? t(e.muscle_group || "") : "", e.equipment, more].join(" ")).replace(/[-'’]/g, " ");
  exoTextCache.set(e, text);
  return text;
}
// Chaque mot tapé doit s'y trouver (un « s » final en trop ne gêne pas)
function exoMatches(e, words){
  const text = exoSearchText(e);
  return words.every(w => { const x = w.replace(/[-'’]/g, " ").trim(); return text.includes(x) || (x.length > 3 && x.endsWith("s") && text.includes(x.slice(0, -1))); });
}
const exoIsMuscle = (e, m) => (e.muscle_group || "Autre") === m || exoMuscles(e.muscle_group).includes(m);
