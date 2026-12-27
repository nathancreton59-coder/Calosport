// Prépare les aliments et exercices communs de schema_v88 : lit donnees/exercices.txt et donnees/ciqual.json,
// écrit donnees/bibliotheque.json (lu par la migration) et la partie automatique de names-en.js.
// Lancer : node outils/bibliotheque.js   (ciqual.json est fabriqué par outils/ciqual.py)
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const D = path.join(__dirname, "donnees"), NAMES = path.join(__dirname, "..", "names-en.js");
let muscle, equipment;
const exercises = fs.readFileSync(path.join(D, "exercices.txt"), "utf8").split("\n").flatMap(l => {
  const h = l.match(/^# (.+) \| (.+)$/);
  if (h){ [, muscle, equipment] = h; return []; }
  if (!l || l[0] === "#") return [];
  const [name, en] = l.split(" = ");
  if (!en) throw new Error("Ligne incomplète : " + l);
  return [[name, en, muscle, equipment]];
});
const foods = JSON.parse(fs.readFileSync(path.join(D, "ciqual.json"), "utf8")).map(f => f.slice(0, 7));
for (const [label, list] of [["exercice", exercises], ["aliment", foods]]){
  const seen = new Set();
  for (const [n] of list){ const k = n.toLowerCase(); if (seen.has(k)) throw new Error(label + " en double : " + n); seen.add(k); }
}
const json = JSON.stringify({ exercises, foods });
fs.writeFileSync(path.join(D, "bibliotheque.json"), json);
const START = "/* === schema_v88 : partie écrite par outils/bibliotheque.js, ne pas modifier à la main === */", END = "/* === fin schema_v88 === */";
const obj = list => "{\n" + list.map(([n, en]) => JSON.stringify(n) + ":" + JSON.stringify(en)).join(",\n") + "\n}";
let src = fs.readFileSync(NAMES, "utf8");
if (src.includes(START)) src = src.slice(0, src.indexOf(START)) + src.slice(src.indexOf(END) + END.length + 1);
const at = src.indexOf("if (window.i18nAddNames) {");
src = src.slice(0, at) + `${START}\nObject.assign(window.NAMES_EN.exercises, ${obj(exercises)});\nObject.assign(window.NAMES_EN.foods, ${obj(foods)});\n${END}\n` + src.slice(at);
fs.writeFileSync(NAMES, src);
console.log(exercises.length, "exercices,", foods.length, "aliments, md5", crypto.createHash("md5").update(json).digest("hex"));
