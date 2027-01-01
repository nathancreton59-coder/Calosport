// Calosport — ajustement automatique de l'objectif calorique (à charger après nutrition-calc.js).
// 1. À chaque pesée : l'objectif est recalculé avec le nouveau poids (on garde les corrections
//    déjà faites par l'analyse : on n'applique que l'écart dû au changement de poids).
// 2. Toutes les 2 semaines au plus : l'analyse « repas + pesées des 4 dernières semaines »
//    estime ta vraie dépense et corrige l'objectif toute seule (300 kcal maximum à la fois).

const ADAPTIVE_COOLDOWN_DAYS = 14;
const ADAPTIVE_MAX_STEP = 300;

function goalDayKey(d){
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Plan théorique d'un profil pour un poids donné (null si le profil est incomplet)
function profilePlanForWeight(profile, weightKg){
  if (!profile || !weightKg || !profile.height_cm || !profile.age) return null;
  return computeNutritionPlan({
    sex: profile.sex, weight: weightKg, height: profile.height_cm, age: profile.age,
    activityLevel: profile.activity_level, goal: profile.goal || "maintien",
    goalAdjustment: profile.goal_adjustment_kcal, proteinPerKg: profile.protein_per_kg,
    fatPerKg: profile.fat_per_kg, targetWeight: profile.target_weight_kg,
  });
}

// Après une pesée : met à jour le poids du profil et recalcule l'objectif.
// Renvoie { before, after } en kcal si l'objectif a changé, sinon null.
async function recalcGoalsAfterWeighIn(weightKg){
  const { data: profile } = await supabaseClient.from("profiles").select("*").eq("id", currentUser.id).single();
  if (!profile) return null;
  const update = { weight_kg: weightKg };
  let result = null;
  // Mode pause (pause.js) : la pesée est notée, l'objectif ne bouge pas
  if (typeof loadPausePeriods === "function"){
    await loadPausePeriods(currentUser.id, profile);
    if (pauseCurrent()){
      await supabaseClient.from("profiles").update(update).eq("id", currentUser.id);
      return null;
    }
  }
  const oldPlan = profilePlanForWeight(profile, profile.weight_kg);
  const newPlan = profilePlanForWeight(profile, weightKg);
  if (profile.calorie_goal && oldPlan && newPlan){
    const floor = CALORIE_FLOOR[profile.sex] || CALORIE_FLOOR.femme;
    const goal = Math.max(floor, Math.round((profile.calorie_goal + newPlan.calorieGoal - oldPlan.calorieGoal) / 10) * 10);
    update.calorie_goal = goal;
    update.protein_goal_g = newPlan.proteinG;
    update.fat_goal_g = newPlan.fatG;
    update.carbs_goal_g = Math.round(Math.max(0, goal - newPlan.proteinG * 4 - newPlan.fatG * 9) / 4);
    if (goal !== profile.calorie_goal) result = { before: profile.calorie_goal, after: goal };
  }
  const { error } = await supabaseClient.from("profiles").update(update).eq("id", currentUser.id);
  if (error) return null;
  return result;
}

// Refus d'un ajustement proposé : gardé dans le navigateur (pas redemandé pendant 2 semaines)
const adaptiveRefusedKey = () => "calosport-adaptive-refused-" + (typeof currentUser !== "undefined" && currentUser ? currentUser.id : "");
function refuseAdaptiveResult(){ try { localStorage.setItem(adaptiveRefusedKey(), new Date().toISOString()); } catch (e) {} }

// Date du dernier ajustement automatique (colonne goal_auto_adjusted_at, sinon mémoire du navigateur)
// ou du dernier refus, si plus récent (refused = true)
function lastAdaptiveDate(profile){
  let d = profile && profile.goal_auto_adjusted_at;
  if (!d){ try { d = localStorage.getItem("calosport-adaptive-applied"); } catch (e) {} }
  let r = null; try { r = localStorage.getItem(adaptiveRefusedKey()); } catch (e) {}
  if (r && (!d || new Date(r) > new Date(d))){ const x = new Date(r); x.refused = true; return x; }
  return d ? new Date(d) : null;
}

// Analyse des 4 dernières semaines. Renvoie un objet décrivant la situation :
// status = "no-goal" | "cooldown" | "not-enough" | "ok" | "adjust"
async function analyzeAdaptiveGoal(profile){
  if (!profile || !profile.calorie_goal) return { status: "no-goal" };
  const currentGoal = profile.calorie_goal;

  // Mode pause (pause.js) : pas d'ajustement pendant une pause ; les jours de pause sont ignorés ensuite
  const hasPause = typeof loadPausePeriods === "function";
  if (hasPause){
    await loadPausePeriods(currentUser.id, profile);
    const cur = pauseCurrent();
    if (cur) return { status: "paused", currentGoal, pauseEnd: cur.end };
  }
  const notPaused = r => !hasPause || !pauseIsDay(goalDayKey(new Date(r.logged_at)));

  const last = lastAdaptiveDate(profile);
  if (last){
    const since = (Date.now() - last.getTime()) / 86400000;
    if (since >= 0 && since < ADAPTIVE_COOLDOWN_DAYS){
      return { status: "cooldown", currentGoal, last, refused: !!last.refused, next: new Date(last.getTime() + ADAPTIVE_COOLDOWN_DAYS * 86400000) };
    }
  }

  const start = new Date(); start.setDate(start.getDate() - 28); start.setHours(0, 0, 0, 0);
  const [{ data: meals }, { data: weights }] = await Promise.all([
    supabaseClient.from("meals").select("calories, logged_at")
      .eq("user_id", currentUser.id).gte("logged_at", start.toISOString()),
    supabaseClient.from("weight_logs").select("weight_kg, logged_at")
      .eq("user_id", currentUser.id).gte("logged_at", start.toISOString()).order("logged_at", { ascending: true }),
  ]);

  // Journées de repas complètes (hors aujourd'hui, pas encore terminée)
  const todayKey = goalDayKey(new Date());
  const byDay = {};
  (meals || []).filter(notPaused).forEach(m => {
    const key = goalDayKey(new Date(m.logged_at));
    if (key !== todayKey) byDay[key] = (byDay[key] || 0) + (m.calories || 0);
  });
  const fullDays = Object.values(byDay).filter(v => v >= currentGoal * 0.5);

  const now = Date.now();
  const pts = (weights || []).filter(notPaused)
    .map(w => ({ t: (new Date(w.logged_at).getTime() - now) / 86400000, w: parseFloat(w.weight_kg) }))
    .filter(x => !isNaN(x.w));
  const span = pts.length ? pts[pts.length - 1].t - pts[0].t : 0;

  if (fullDays.length < 10 || pts.length < 4 || span < 14){
    return { status: "not-enough", currentGoal, days: fullDays.length, weighIns: pts.length, tooClose: pts.length >= 4 && span < 14 };
  }

  const avgIntake = fullDays.reduce((s, v) => s + v, 0) / fullDays.length;
  const n = pts.length;
  const mt = pts.reduce((s, x) => s + x.t, 0) / n;
  const mw = pts.reduce((s, x) => s + x.w, 0) / n;
  let num = 0, den = 0;
  pts.forEach(x => { num += (x.t - mt) * (x.w - mw); den += (x.t - mt) * (x.t - mt); });
  const slope = den ? num / den : 0;          // kg par jour
  const realTdee = avgIntake - slope * 7700;  // 1 kg de masse ≈ 7 700 kcal

  const adj = profile.goal_adjustment_kcal || 0;
  let ideal = realTdee;
  if (profile.goal === "seche") ideal = realTdee - adj;
  else if (profile.goal === "prise_masse") ideal = realTdee + adj;

  const floor = CALORIE_FLOOR[profile.sex] || CALORIE_FLOOR.femme;
  const clamped = Math.max(currentGoal - ADAPTIVE_MAX_STEP, Math.min(currentGoal + ADAPTIVE_MAX_STEP, ideal));
  const proposed = Math.round(Math.max(floor, clamped) / 10) * 10;
  const diff = proposed - currentGoal;
  const base = { currentGoal, avgIntake, days: fullDays.length, slope, realTdee, adj, goal: profile.goal };
  if (Math.abs(diff) < 75) return { status: "ok", ...base };

  const protein = profile.protein_goal_g || 0, fat = profile.fat_goal_g || 0;
  return {
    status: "adjust", ...base, proposed, diff,
    limited: Math.abs(ideal - currentGoal) > ADAPTIVE_MAX_STEP,
    update: { calorie_goal: proposed, carbs_goal_g: Math.round(Math.max(0, proposed - protein * 4 - fat * 9) / 4) },
  };
}

// Applique une correction proposée par l'analyse et note la date
async function applyAdaptiveResult(result){
  const when = new Date().toISOString();
  let { error } = await supabaseClient.from("profiles").update({ ...result.update, goal_auto_adjusted_at: when }).eq("id", currentUser.id);
  if (error) ({ error } = await supabaseClient.from("profiles").update(result.update).eq("id", currentUser.id)); // colonne pas encore créée
  if (error) return false;
  try { localStorage.setItem("calosport-adaptive-applied", when); } catch (e) {}
  return true;
}

// Appelé à l'ouverture de l'accueil : analyse et, si une correction est utile, la propose
// (Accepter / Refuser). La question attend la fin du tuto, sinon elle le bloquerait.
// known : profil que l'accueil vient de lire (évite une deuxième lecture)
async function autoAdjustGoalIfNeeded(known){
  if (plusLocked("autogoal")) return null;   // réservé à Calosport+ (plus.js) ; le recalcul à chaque pesée reste gratuit
  try {
    const profile = known || (await supabaseClient.from("profiles").select("*").eq("id", currentUser.id).single()).data;
    const r = await analyzeAdaptiveGoal(profile);
    if (r.status !== "adjust") return null;
    if (window.tutoFinished) await window.tutoFinished;
    const e = kcal => Math.round(kcalToDisplayEnergy(kcal)).toLocaleString("fr-FR");
    const unit = energyUnitLabel();
    const yes = await appConfirm(`Ajuster ton objectif calorique : ${e(r.currentGoal)} → ${e(r.proposed)} ${unit}/jour ?\n\n`
      + `D'après tes repas et tes pesées des 4 dernières semaines, ta dépense réelle est d'environ ${e(r.realTdee)} ${unit}/jour. `
      + `Détails dans la page Objectifs.`, { ok: "Accepter", cancel: "Refuser" });
    if (!yes){ refuseAdaptiveResult(); return null; }
    if (!await applyAdaptiveResult(r)){ appAlert("L'ajustement n'a pas pu être enregistré. Réessaie plus tard."); return null; }
    return r;
  } catch (e){
    console.error(e);
    return null;
  }
}
