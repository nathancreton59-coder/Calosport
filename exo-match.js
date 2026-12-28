// Calosport — exercices proches d'un autre (bouton « 🔄 Remplacer » de la séance en cours) et groupes musculaires doubles.
// Chaque exercice est rangé dans une famille de mouvement d'après son nom : on propose d'abord la même famille
// (squat → squat avant, presse…), puis les familles voisines, et seulement à défaut le reste du groupe musculaire.
// Nouvel exercice commun : vérifier que sa famille est la bonne (node tests/simulation/remplacer-check.js).

// « Pectoraux / Triceps » compte pour Pectoraux et pour Triceps
function muscleParts(group){ return String(group || "").split("/").map(s => s.trim()).filter(Boolean); }

// Première règle qui correspond (noms sans accents ni ponctuation, en minuscules)
const EXO_FAMILIES = [
  ["rope", /double under|corde a sauter/], ["cardiohome", /jumping jack|burpee|montees de genoux|talons fesses|patineur|shadow boxing|corde ondulatoire|mountain climber/],
  ["cardiomach", /tapis|elliptique|velo d appartement|velo semi|velo a air|simulateur d escalier|skierg|^rameur|spinning/],
  ["bike", /^velo|^vtt/], ["swim", /natation|aquagym|aquabike/], ["run", /^course|^sprint|^marche$|^marche (rapide|nordique)|randonnee|^trail|montee d escalier/],
  ["legraise", /releve de (jambes|genoux)|pieds a la barre|crunch inverse|crunch jambes levees|battements de jambes|^ciseaux|^v up|^l sit|drapeau du dragon/],
  ["side", /gainage lateral|flexion laterale|marche valise|drapeau humain|toucher de talons|windmill/],
  ["rotation", /russian twist|rotation (du buste|landmine|bucheron)|essuie glaces|pallof|crunch croise|crunch bicyclette|lancer rotatif/],
  ["plank", /gainage|planche inversee|bear crawl|hollow|dead bug|roue abdominale|stir the pot|stomach vacuum|toucher d epaules en planche/],
  ["crunch", /crunch|sit up|lancer au sol/],
  ["wrist", /poignets?$|poignets? /], ["grip", /marche du fermier|^pince|suspension a la barre/],
  ["shrug", /shrug|hausse/], ["upright", /rowing menton/],
  ["lumbar", /lombaire|superman|bird dog|nageur/],
  ["olympic", /^arrache|^epaule( |$)|tirage d epaule/],
  ["thruster", /thruster/], ["swing", /swing/],
  ["hinge", /roumain|jambes tendues|good morning|pull through/], ["deadlift", /souleve de terre|rack pull|deadlift/],
  ["quadiso", /leg extension|extensions? des jambes|sissy|nordic curl inverse|chaise contre/],
  ["legcurl", /leg curl|nordic|glute ham/],
  ["adduct", /adduct|copenhagen/], ["sidelunge", /fentes laterales|cosaque/],
  ["jump", /saut (en longueur|sur box)|fentes sautees|squat saute/], ["sled", /traineau/],
  ["tibial", /tibial|releve de pointes/], ["calf", /mollet|sauts sur pointes/],
  ["hipthrust", /hip thrust|pont fessier|frog pump/], ["abduct", /abduct|coquillage|fire hydrant|marche laterale/],
  ["glutekick", /kickback fessier|donkey kick|extension de hanche/],
  ["lunge", /fente|bulgare|step up|pistol|shrimp/], ["squat", /squat|presse a cuisses|^presse$|leg press/],
  ["dip", /\bdips?\b/],
  ["pullskill", /front lever|back lever|muscle up/], ["pushskill", /tuck planche|marche sur les mains|wall walk/],
  ["pullover", /pull over|tirage bras tendus/],
  ["rear", /oiseau|face pull|ecarte dos|laterales penche|elevations en y/],
  ["rotator", /rotation (externe|interne)|dislocation|cubain|halo|pompes scapulaires/],
  ["hpull", /rowing|seal row|tirage horizontal|tractions australiennes/], ["vpull", /traction|tirage vertical|pull up|tirage poitrine/],
  ["lateral", /elevations? laterale/], ["front", /elevations? frontale/],
  ["pike", /pompes (piquees|en equilibre)|equilibre sur les mains/],
  ["closepress", /prise serree|developpe serre|jm press|pompes (diamant|serrees)/],
  ["triext", /triceps|barre au front|tate press/],
  ["revcurl", /curl inverse|zottman/], ["hammer", /marteau/], ["curl", /curl/],
  ["fly", /ecarte|pec deck|butterfly/], ["incline", /developpe incline|landmine a genoux/], ["pushup", /pompes?\b|push up/],
  ["vpress", /developpe (militaire|epaules|arnold|nuque|kettlebell|landmine)|push (press|jerk)|presse epaules/],
  ["hpress", /developpe|squeeze press/],
];

// Familles voisines, de la plus proche à la moins proche
const EXO_NEAR = {
  squat: ["lunge", "quadiso"], lunge: ["squat"], quadiso: ["squat", "lunge"], thruster: ["squat", "vpress"], jump: ["lunge"], sled: ["squat"],
  adduct: ["sidelunge"], sidelunge: ["lunge", "adduct"], legcurl: ["hinge"], hinge: ["legcurl", "deadlift"], deadlift: ["hinge", "hipthrust"], olympic: ["swing", "deadlift"],
  hipthrust: ["glutekick", "hinge"], glutekick: ["hipthrust", "abduct"], abduct: ["glutekick", "hipthrust"], swing: ["hipthrust", "hinge"], calf: [], tibial: ["calf"],
  hpress: ["pushup", "incline", "dip"], incline: ["hpress"], pushup: ["hpress", "dip"], dip: ["closepress", "pushup"], fly: ["hpress"],
  vpull: ["hpull", "pullover"], hpull: ["vpull"], pullover: ["vpull"], shrug: ["upright"], lumbar: ["hinge"], pullskill: ["vpull"], pushskill: ["pike"],
  vpress: ["pike"], pike: ["vpress"], lateral: ["upright"], upright: ["lateral"], front: ["vpress"], rear: ["hpull"], rotator: ["rear"],
  curl: ["hammer"], hammer: ["curl", "revcurl"], revcurl: ["hammer", "wrist"], triext: ["closepress", "dip"], closepress: ["triext", "dip"], wrist: ["grip"], grip: ["wrist"],
  crunch: ["legraise"], legraise: ["crunch"], plank: ["side"], side: ["plank", "rotation"], rotation: ["side"],
  cardiomach: ["bike", "run"], bike: ["cardiomach"], run: ["cardiomach"], rope: ["cardiohome"], cardiohome: ["rope", "cardiomach"], swim: ["cardiomach"],
};

// Exercices courants des salles, proposés avant les variantes rares ; et exercices difficiles, proposés en dernier
const EXO_COMMON = new Set(["developpe couche", "developpe couche halteres", "developpe couche machine", "developpe incline halteres", "developpe incline barre", "developpe incline machine", "pompes", "dips", "dips pectoraux assistes machine", "dips triceps machine", "dips sur banc", "pec deck butterfly", "ecarte couche halteres", "ecarte poulie vis a vis",
  "tractions", "tractions assistees machine", "tirage vertical", "tirage vertical prise large", "tirage vertical prise serree", "tirage horizontal", "tirage horizontal unilateral", "rowing barre", "rowing haltere", "rowing machine appui poitrine", "pull over machine", "tirage bras tendus poulie", "extension lombaire au banc", "shrugs halteres", "shrugs barre",
  "developpe militaire", "developpe epaules halteres", "developpe epaules machine", "elevations laterales", "elevations laterales poulie", "elevations laterales machine", "oiseau halteres", "oiseau machine pec deck inverse", "face pull", "elevations frontales", "elevations frontales poulie", "rotation externe poulie",
  "curl biceps barre", "curl biceps halteres", "curl marteau", "curl biceps poulie basse", "curl pupitre machine", "curl incline halteres", "curl marteau corde poulie", "extensions triceps poulie", "extension triceps corde", "barre au front", "extension triceps haltere", "extension triceps nuque poulie", "developpe couche prise serree", "pompes serrees",
  "squat", "squat avant", "squat gobelet", "squat smith machine", "squat au poids du corps", "presse a cuisses", "hack squat", "fentes", "fentes marchees halteres", "fentes au poids du corps", "squat bulgare halteres", "step up halteres", "extension des jambes", "leg curl", "leg curl assis", "leg curl allonge", "souleve de terre", "souleve de terre roumain", "souleve de terre roumain halteres", "souleve de terre barre hexagonale", "souleve de terre halteres", "hip thrust barre", "hip thrust machine", "pont fessier", "kickback fessier poulie", "abducteurs machine", "adducteurs machine", "mollets debout", "mollets assis", "mollets a la presse", "mollets sur une jambe",
  "crunch", "crunch a la poulie", "crunch machine", "gainage planche", "gainage lateral", "roue abdominale", "releve de jambes", "releve de jambes a la chaise romaine", "russian twist", "rameur", "tapis de course", "velo elliptique", "velo d appartement", "simulateur d escalier", "course a pied", "marche rapide", "corde a sauter", "burpees", "jumping jacks"]);
const EXO_HARD = /lever|archer|explosi|une main|une jambe|serviette|equerre|muscle up|pseudo planche|claquee|hindoue|drapeau|shrimp|pistol|overhead|zercher|equilibre|anneaux|nordic|glute ham|l sit|debout au|roue abdominale debout|deficit|dips barre droite|negatives|scapulaire|jm press|tate press|cosaque/;

function exoFamily(name){
  const n = normalizeExoName(name), r = EXO_FAMILIES.find(([, re]) => re.test(n));
  return r ? r[0] : "";
}
// Autres noms tapés dans la recherche d'exercice (nom de l'exercice → mots en plus)
const EXO_ALIASES = [[/^dips/, "repulsions barres paralleles dip"], [/^tractions/, "pull up chin up"], [/^tirage vertical/, "lat pulldown poulie haute"], [/^souleve de terre/, "deadlift sdt"], [/^developpe couche/, "bench press dc"], [/^developpe militaire/, "overhead press ohp"],
  [/^pompes/, "push up"], [/^presse a cuisses/, "leg press"], [/^extension des jambes/, "leg extension"], [/^barre au front/, "skull crusher"], [/^elevations laterales/, "lateral raise"], [/^pec deck/, "machine a pectoraux"], [/^fentes/, "lunges"], [/^gainage/, "plank"]];
function exoAliases(name){ const n = normalizeExoName(name); return EXO_ALIASES.filter(([re]) => re.test(n)).map(a => a[1]).join(" "); }
const sameMuscle = (a, b) => muscleParts(a).some(m => muscleParts(b).includes(m));

// Exercices proposés à la place de `name`. opts : { muscle, equipment, exclude: Set de noms normalisés, favs: Set d'id, done(e) }
function closeExercises(library, name, opts){
  const o = opts || {}, exclude = o.exclude || new Set(), self = normalizeExoName(name);
  let fam = exoFamily(name);
  // Exercice créé par la personne : son muscle choisi passe avant ce que son nom laisse croire
  if (fam && o.muscle && !library.some(e => !e.user_id && exoFamily(e.name) === fam && sameMuscle(e.muscle_group, o.muscle))) fam = "";
  const near = fam ? EXO_NEAR[fam] || [] : [], light = eq => /poids du corps|elastique|ballon/.test(normalizeExoName(eq));
  const list = [];
  library.forEach(e => {
    const n = normalizeExoName(e.name);
    if (n === self || exclude.has(n)) return;
    const f = exoFamily(e.name), same = sameMuscle(e.muscle_group, o.muscle);
    const tier = fam && f === fam && (same || !e.user_id) ? 0 : near.includes(f) && (same || !e.user_id) ? 1 + near.indexOf(f) : same ? 9 : -1;
    if (tier < 0) return;
    let s = tier * 100;
    if (o.favs && o.favs.has(e.id)) s -= 8;
    if (o.done && o.done(e)) s -= 4;
    if (EXO_COMMON.has(n)) s -= 6;
    if (EXO_HARD.test(n)) s += 10;
    if (o.equipment && e.equipment && light(o.equipment) !== light(e.equipment)) s += fam === "vpull" || fam === "dip" ? 3 : 8; // chez soi : sans matériel d'abord
    list.push({ e, s, tier });
  });
  const close = list.filter(x => x.tier < 9);
  return (close.length >= 3 ? close : list).sort((a, b) => a.s - b.s || (a.e.name || "").localeCompare(b.e.name || "", "fr")).map(x => x.e);
}
