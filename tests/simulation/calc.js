const fs = require("fs"); const P = require("./personas.js");
eval(fs.readFileSync(__dirname + "/../../nutrition-calc.js", "utf8").replace(/^const /gm, "var "));
const ps = P.all(); const issues = {}; const add = (k, p, d) => { (issues[k] = issues[k] || []).push({ type: p.type, sex: p.sex, age: p.age, h: p.height, w: p.weight, bmi: p.bmi, goal: p.goal, act: p.act, ...d }); };
for (const p of ps){
  const adj = p.goal === "seche" ? SECHE_DEFAULT : p.goal === "prise_masse" ? PDM_RANGES.classique.default : 0;
  const r = computeNutritionPlan({ sex: p.sex, weight: p.weight, height: p.height, age: p.age, activityLevel: p.act, goal: p.goal, goalAdjustment: adj, proteinPerKg: 2.0, fatPerKg: 0.9 });
  const kcalMacros = r.proteinG * 4 + r.carbsG * 4 + r.fatG * 9;
  if (r.calorieGoal === 1200 && r.tdee - adj < 1200) add("plancher_1200", p, r);
  if (kcalMacros > r.calorieGoal * 1.08) add("macros_depassent_objectif", p, { ...r, kcalMacros });
  if (r.carbsG < 50) add("glucides_tres_bas", p, r);
  if (r.proteinG > 220) add("proteines_tres_hautes", p, r);
  if (p.goal === "seche" && adj / r.tdee > 0.3) add("deficit_trop_fort_relatif", p, { ...r, pct: Math.round(adj / r.tdee * 100) });
  if (p.age < 18 && p.goal === "seche") add("ado_en_seche", p, r);
  if (p.age < 18 && p.goal === "prise_masse" && adj >= 300) add("ado_prise_masse", p, r);
  if (p.bmi < 18.5 && p.goal === "seche") add("maigreur_en_seche", p, r);
  if (p.bmi >= 30) add("obesite_proteines_sur_poids_total", p, r);
  if (r.calorieGoal > 4500) add("objectif_tres_haut", p, r);
}
const summary = Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, { n: v.length, ex: v.slice(0, 3) }]));
fs.writeFileSync(__dirname + "/resultats/calc-audit.json", JSON.stringify(summary, null, 1));
for (const [k, v] of Object.entries(summary)) console.log(k, v.n, JSON.stringify(v.ex[0]));
