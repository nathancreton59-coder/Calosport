const fs = require("fs"); const P = require("./personas.js");
eval(fs.readFileSync(__dirname + "/../../nutrition-calc.js", "utf8").replace(/^const /gm, "var "));
const ps = P.all(); const issues = {}; const add = (k, p, d) => { (issues[k] = issues[k] || []).push({ type: p.type, sex: p.sex, age: p.age, h: p.height, w: p.weight, bmi: p.bmi, goal: p.goal, act: p.act, ...d }); };
for (const p of ps){
  const adjIn = p.goal === "seche" ? undefined : p.goal === "prise_masse" ? PDM_RANGES.classique.default : 0; // sèche : valeur par défaut (20 %)
  const r = computeNutritionPlan({ sex: p.sex, weight: p.weight, height: p.height, age: p.age, activityLevel: p.act, goal: p.goal, goalAdjustment: adjIn, proteinPerKg: 2.0, fatPerKg: 0.9 });
  const adj = r.adjustment; // ce qui est réellement appliqué
  const kcalMacros = r.proteinG * 4 + r.carbsG * 4 + r.fatG * 9;
  const floor = p.sex === "homme" ? 1500 : 1200;
  if (r.calorieGoal === floor && r.goal === "seche" && r.tdee - adj < floor) add("plancher_atteint", p, r);
  if (kcalMacros > r.calorieGoal * 1.08) add("macros_depassent_objectif", p, { ...r, kcalMacros });
  if (r.carbsG < 100) add("glucides_sous_100g", p, r);
  if (r.carbsG < 50) add("glucides_tres_bas", p, r);
  if (r.proteinG > 220) add("proteines_tres_hautes", p, r);
  if (r.goal === "seche" && (r.tdee - r.calorieGoal) / r.tdee > 0.25) add("deficit_trop_fort_relatif", p, { ...r, pct: Math.round((r.tdee - r.calorieGoal) / r.tdee * 100) });
  if (p.age < 18 && r.goal === "seche") add("ado_en_seche", p, r);
  if (p.age < 18 && r.goal === "prise_masse" && adj > 250) add("ado_prise_masse", p, r);
  if (p.bmi < 18.5 && r.goal === "seche") add("maigreur_en_seche", p, r);
  if (p.bmi >= 30 && r.refWeight >= p.weight) add("obesite_proteines_sur_poids_total", p, r);
  if (r.calorieGoal > 4500 && !r.warnings.some(w => w.includes("inhabituellement"))) add("objectif_tres_haut_sans_alerte", p, r);
  if (r.calorieGoal > 4500) add("objectif_tres_haut_avec_alerte", p, r);
  if (r.calorieGoal < floor) add("sous_le_plancher", p, r);
}
const summary = Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, { n: v.length, ex: v.slice(0, 3) }]));
fs.writeFileSync(__dirname + "/resultats/calc-audit.json", JSON.stringify(summary, null, 1));
for (const [k, v] of Object.entries(summary)) console.log(k, v.n, JSON.stringify(v.ex[0]));
