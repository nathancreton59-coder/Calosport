// Résume resultats/findings.jsonl : chaque problème, avec le nombre de profils touchés.
const fs = require("fs");
const F = fs.readFileSync(__dirname + "/resultats/findings.jsonl", "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
const done = fs.existsSync(__dirname + "/resultats/done.txt") ? fs.readFileSync(__dirname + "/resultats/done.txt", "utf8").split("\n").filter(Boolean).length : `${new Set(F.map(f => f.idx)).size} (au moins, essai partiel)`;
const groups = new Map();
for (const f of F){
  const key = `${f.kind} | ${f.page} | ${String(f.msg).replace(/\d+/g, "N").slice(0, 120)}`;
  if (!groups.has(key)) groups.set(key, { profils: new Set(), types: new Set(), appareils: new Set() });
  const g = groups.get(key); g.profils.add(f.idx); g.types.add(f.type); g.appareils.add(f.device);
}
console.log(`Profils simulés : ${done}\n`);
const sorted = [...groups.entries()].sort((a, b) => b[1].profils.size - a[1].profils.size);
for (const soft of [false, true]){
  console.log(soft ? "\n=== Confort / accessibilité / informations ===" : "=== Problèmes ===");
  for (const [k, g] of sorted){
    const isSoft = /^(accessibilité|petit-bouton|calcul|dialogue|lenteur) /.test(k);
    if (isSoft !== soft) continue;
    console.log(`${String(g.profils.size).padStart(5)} profils  ${k}\n          types : ${[...g.types].join(", ")} — appareils : ${[...g.appareils].join(", ")}`);
  }
}
