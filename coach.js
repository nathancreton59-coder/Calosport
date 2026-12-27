// Coach de la semaine (Calosport+). Chargé par index.html après pause.js et meal-types.js, bloc « coach » de l'accueil.
// Un point positif et trois conseils au plus, tirés des 7 derniers jours terminés (hier compris, aujourd'hui exclu).
//
// RÈGLES
// - Calculé sur l'appareil à chaque ouverture de l'accueil, une fois la page affichée. Rien d'enregistré, rien d'envoyé.
// - Un conseil part toujours d'un chiffre de la personne, et propose une seule action simple. Jamais de reproche.
// - Une donnée absente n'est pas une mauvaise habitude : il faut au moins 3 jours notés pour parler de calories, de protéines,
//   d'eau ou de sommeil. Une journée dont les repas ne sont notés qu'en partie n'est pas comptée.
// - Santé : jamais « mange moins » avant 18 ans ni sous un IMC de 18,5. Très en dessous de l'objectif = conseil de manger plus,
//   même pendant une sèche. Pas de conseil sur les muscles si une douleur est signalée (pain.js).
// - Rien pendant une pause (pause.js). Le choix de l'usage est respecté (app-mode.js).
// - Rien du tout tant que Calosport+ n'est pas lancé ; en version gratuite, une petite carte masquable 30 jours (plus.js).
const COACH_DAYS = 7, COACH_MAX = 3, COACH_MIN_DAYS = 3, COACH_HIDE_DAYS = 30;
const COACH_LEGS = ["Jambes", "Quadriceps", "Ischios", "Fessiers", "Mollets"];
const COACH_MUSCLES = ["Dos", "Pectoraux", "Jambes", "Épaules"];
// Idées de protéines : la première colonne dit ce qui les exclut (Réglages → Allergies et régimes)
const COACH_PROTEINS = [[["vegetarien"], "du poulet"], [["poisson", "vegetarien"], "du thon"], [["oeuf"], "des œufs"], [[], "des lentilles"], [[], "des pois chiches"], [[], "du tofu"]];
const COACH_PROTEINS_AM = [[["lactose"], "du skyr"], [["oeuf"], "des œufs"], [["vegetarien"], "du jambon de dinde"], [["fruits_coque"], "du beurre de cacahuète"], [[], "un yaourt au soja"], [[], "du tofu"]];

// ---------- calcul pur ----------
// data = { meals, workouts (terminées, 7 jours), planned (nombre de séances prévues dans les 7 jours), sleep, water, muscles: [{ group, day }], pain }
// opts = { today: "AAAA-MM-JJ", has: partie => bool, short: semaine incomplète (compte récent, pause) }
// Rend { empty } ou { good, tips: [{ id, score, icon, title, text, href, cta }] }
function coachCompute(profile, data, opts){
  const p = profile || {}, has = opts.has || (() => true);
  const back = n => { const d = new Date(opts.today + "T12:00:00"); d.setDate(d.getDate() - n); return localISODate(d); };
  const days = Array.from({ length: COACH_DAYS }, (_, i) => back(i + 1)), first = days[COACH_DAYS - 1];
  const inWeek = k => days.includes(k), mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const goods = [], tips = [];
  const tip = (id, score, icon, title, text, href, cta) => tips.push({ id, score, icon, title, text, href, cta });

  const bmi = p.weight_kg && p.height_cm ? p.weight_kg / Math.pow(p.height_cm / 100, 2) : null;
  const fragile = (p.age != null && p.age < 18) || (bmi != null && bmi < 18.5);

  // ---- repas ----
  const byDay = {};
  (data.meals || []).forEach(m => {
    const k = localISODate(new Date(m.logged_at));
    if (!inWeek(k)) return;
    const d = byDay[k] = byDay[k] || { kcal: 0, p: 0, types: {} };
    d.kcal += +m.calories || 0; d.p += +m.protein_g || 0;
    d.types[m.meal_type] = (d.types[m.meal_type] || 0) + (+m.protein_g || 0);
  });
  const noted = Object.keys(byDay).filter(k => byDay[k].kcal > 0);
  const goal = +p.calorie_goal || 0, full = noted.filter(k => byDay[k].kcal >= Math.max(800, goal * 0.5));
  if (has("nutrition")){
    if (noted.length < 4){
      if (!opts.short)
      tip("log", 60 + (4 - noted.length) * 5, "📝", t("Commence par un seul repas"),
        t(noted.length > 1 ? "Tu as noté tes repas {n} jours sur {a}. Choisis un repas et note-le tous les jours : le reste suivra." : noted.length ? "Tu as noté tes repas un jour sur {a}. Choisis un repas et note-le tous les jours : le reste suivra." : "Aucun repas noté ces {a} derniers jours. Choisis un repas et note-le tous les jours : le reste suivra.", { n: noted.length, a: COACH_DAYS }),
        "calories.html?add=1", t("Noter un repas"));
    } else if (noted.length === COACH_DAYS) goods.push([70, t("Tes repas sont notés tous les jours depuis une semaine.")]);
    if (full.length >= COACH_MIN_DAYS){
      const kcal = mean(full.map(k => byDay[k].kcal)), prot = mean(full.map(k => byDay[k].p)), pGoal = +p.protein_goal_g || 0;
      if (pGoal && prot < pGoal * 0.85){
        // Le repas principal qui en apporte le moins, parmi ceux notés au moins 3 fois
        const low = ["petit-dejeuner", "dejeuner", "diner"].map(x => { const v = full.filter(k => x in byDay[k].types).map(k => byDay[k].types[x]); return v.length >= COACH_MIN_DAYS ? [x, mean(v)] : null; })
          .filter(Boolean).sort((a, b) => a[1] - b[1])[0];
        const diet = Array.isArray(p.diet_prefs) ? p.diet_prefs : [];
        const ideas = (low && low[0] === "petit-dejeuner" ? COACH_PROTEINS_AM : COACH_PROTEINS).filter(([no]) => !no.some(x => diet.includes(x))).slice(0, 3).map(x => t(x[1]));
        tip("protein", 55 + (1 - prot / pGoal) * 60, "🥩", t("Un peu plus de protéines"),
          t("Environ {a} g par jour, pour un objectif de {b} g.", { a: Math.round(prot), b: Math.round(pGoal) }) + " "
          + (low ? t("Ton {x} en apporte le moins : ajoute par exemple {y}.", { x: t(MEAL_TYPE_LABEL[low[0]]), y: coachList(ideas) }) : t("Ajoute par exemple {y} à un de tes repas.", { y: coachList(ideas) })),
          "calories.html", t("Voir mes repas"));
      } else if (pGoal && full.filter(k => byDay[k].p >= pGoal * 0.95).length >= 4) goods.push([60, t("Ton objectif de protéines est atteint {n} jours sur {a}.", { n: full.filter(k => byDay[k].p >= pGoal * 0.95).length, a: COACH_DAYS })]);
      const e = v => formatEnergy(Math.round(Math.abs(v) / 10) * 10);
      if (goal && kcal < goal * 0.8){
        tip("low", 58 + (1 - kcal / goal) * 60, "🍽️", t("Tu manges bien moins que prévu"),
          t("Environ {x} de moins que ton objectif chaque jour.", { x: e(goal - kcal) }) + " "
          + t(p.goal === "seche" ? "Descendre plus bas ne fait pas aller plus vite : tu risques surtout de perdre du muscle." : "Ajoute une collation : tu récupéreras mieux de tes journées."),
          "recettes.html", t("Trouver une idée"));
      } else if (goal && kcal > goal * 1.1 && !fragile && p.goal !== "prise_masse"){
        const we = k => [0, 6].includes(new Date(k + "T12:00:00").getDay());
        const a = full.filter(we), b = full.filter(k => !we(k));
        const gap = a.length && b.length >= 2 ? mean(a.map(k => byDay[k].kcal)) - mean(b.map(k => byDay[k].kcal)) : 0;
        if (gap > goal * 0.2) tip("weekend", 54 + gap / goal * 20, "📅", t("L'écart vient du week-end"),
          t("Le week-end, tu manges environ {x} de plus par jour qu'en semaine. Prévois un des deux repas à l'avance, et garde l'autre libre.", { x: e(gap) }), "recettes.html", t("Trouver une idée"));
        else tip("high", 52 + (kcal / goal - 1) * 60, "⚖️", t("Un peu au-dessus de ton objectif"),
          t("Environ {x} de plus que prévu chaque jour. Regarde d'abord les boissons, les sauces et l'huile : c'est là que c'est le plus facile.", { x: e(kcal - goal) }), "calories.html", t("Voir mes repas"));
      } else if (goal && full.filter(k => Math.abs(byDay[k].kcal - goal) <= goal * 0.1).length >= 4)
        goods.push([65, t("Tes calories sont dans la cible {n} jours sur {a}.", { n: full.filter(k => Math.abs(byDay[k].kcal - goal) <= goal * 0.1).length, a: COACH_DAYS })]);
    }
  }

  // ---- séances ----
  const done = (data.workouts || []).map(w => localISODate(new Date(w.scheduled_at))).filter(inWeek), wGoal = +p.weekly_workout_goal || 0;
  if (has("sport")){
    const trained = new Set(done).size;
    if (trained >= 6) tip("rest", 62, "😴", t("Garde un jour de repos"), t("{n} jours d'entraînement sur {a}. C'est pendant le repos que tes muscles se renforcent : laisse-leur au moins une journée.", { n: trained, a: COACH_DAYS }), "calendar.html", t("Voir mon calendrier"));
    else if (wGoal && done.length < wGoal && !data.planned && !opts.short)
      tip("workouts", 50 + (1 - done.length / wGoal) * 25, "🏋️", t("Choisis tes jours de séance"),
        t(done.length ? "Séances faites : {n} sur {b} visées, et rien n'est prévu pour la suite. Pose déjà la prochaine dans ton calendrier." : "Aucune séance ces {a} derniers jours, et rien n'est prévu pour la suite. Pose déjà la prochaine dans ton calendrier, même courte.", { n: done.length, a: COACH_DAYS, b: wGoal }),
        "sport.html?start=1", t("Prévoir une séance"));
    if (wGoal && done.length >= wGoal) goods.push([80, t("Objectif de séances atteint : {n} sur {b}.", { n: done.length, b: wGoal })]);
    // Muscle travaillé ces 6 dernières semaines, mais plus depuis 14 jours, alors que l'entraînement continue
    const recent = back(14), rows = (data.muscles || []).map(m => ({ g: COACH_LEGS.includes(m.group) ? "Jambes" : m.group, day: m.day }));
    if (!data.pain && new Set(rows.filter(r => r.day >= recent).map(r => r.day)).size >= 3){
      const miss = COACH_MUSCLES.find(g => rows.some(r => r.g === g) && !rows.some(r => r.g === g && r.day >= recent));
      if (miss) tip("muscle", 48, "🎯", t("Un muscle à ne pas oublier"), t("{x} : pas travaillé depuis plus de 14 jours. Ajoute un exercice à ta prochaine séance.", { x: t(miss) }), "sport.html", t("Voir mes séances"));
    }
  }

  // ---- sommeil et eau ----
  const nights = (data.sleep || []).filter(s => s.duration_min > 0 && s.sleep_date >= first && s.sleep_date <= opts.today).map(s => s.duration_min / 60), sGoal = +p.sleep_goal_hours || 8;
  if (nights.length >= COACH_MIN_DAYS){
    const h = mean(nights);
    if (h < sGoal - 0.5) tip("sleep", 46 + Math.min(20, (sGoal - h) * 8), "🌙", t("Gagne un quart d'heure de sommeil"),
      t("Tu dors {x} en moyenne, pour un objectif de {y}. Avance ton coucher de 15 minutes cette semaine, pas plus.", { x: coachHours(h), y: coachHours(sGoal) }), null, null);
    else if (h >= sGoal) goods.push([55, t("Tu dors {x} en moyenne : objectif atteint.", { x: coachHours(h) })]);
  }
  if (has("nutrition")){
    const w = {}, wg = +p.water_goal_ml || 2000;
    (data.water || []).forEach(x => { const k = localISODate(new Date(x.logged_at)); if (inWeek(k)) w[k] = (w[k] || 0) + (+x.amount_ml || 0); });
    const v = Object.values(w).filter(x => x > 0);
    if (v.length >= COACH_MIN_DAYS && mean(v) < wg * 0.75) tip("water", 40 + (1 - mean(v) / wg) * 20, "💧", t("Bois un verre de plus"),
      t("Il te manque environ {n} ml par jour. Un grand verre au réveil et un à chaque repas suffisent presque.", { n: Math.round((wg - mean(v)) / 50) * 50 }), "#block-water", t("Noter un verre"));
    else if (v.filter(x => x >= wg).length >= 4) goods.push([45, t("Ton objectif d'eau est atteint {n} jours sur {a}.", { n: v.filter(x => x >= wg).length, a: COACH_DAYS })]);
  }

  if (!noted.length && !done.length && !nights.length && (opts.short || !tips.length)) return { empty: true };
  goods.sort((a, b) => b[0] - a[0]); tips.sort((a, b) => b.score - a.score);
  return { good: goods.length ? goods[0][1] : null, tips: tips.slice(0, COACH_MAX) };
}
function coachHours(h){ const m = Math.round(h * 60 / 5) * 5; return Math.floor(m / 60) + " h" + (m % 60 ? " " + String(m % 60).padStart(2, "0") : ""); }
// « du skyr, des œufs ou du poulet »
function coachList(a){ return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " " + t("ou") + " " + a[a.length - 1]; }

// ---------- lecture et affichage ----------
async function coachLoad(uid){
  const today = localISODate(), at = n => { const d = new Date(today + "T00:00:00"); d.setDate(d.getDate() + n); return d; };
  const from = at(-COACH_DAYS).toISOString(), to = at(0).toISOString(), nut = appModeHas("nutrition"), sport = appModeHas("sport");
  const none = Promise.resolve({ data: [] });
  const [meals, workouts, planned, sleep, water, exos, pain] = await Promise.all([
    nut ? supabaseClient.from("meals").select("calories, protein_g, meal_type, logged_at").eq("user_id", uid).gte("logged_at", from).lt("logged_at", to).limit(1000) : none,
    sport ? supabaseClient.from("workouts").select("scheduled_at").eq("user_id", uid).eq("completed", true).gte("scheduled_at", from).lt("scheduled_at", to) : none,
    sport ? supabaseClient.from("workouts").select("id").eq("user_id", uid).eq("completed", false).gte("scheduled_at", to).lt("scheduled_at", at(8).toISOString()).limit(1) : none,
    supabaseClient.from("sleep_logs").select("duration_min, sleep_date").eq("user_id", uid).gte("sleep_date", localISODate(at(-COACH_DAYS))),
    nut ? supabaseClient.from("water_logs").select("amount_ml, logged_at").eq("user_id", uid).gte("logged_at", from).lt("logged_at", to).limit(1000) : none,
    sport ? supabaseClient.from("exercises").select("id, exercise_library(muscle_group), workouts!inner(scheduled_at)").eq("workouts.user_id", uid).eq("workouts.completed", true).gte("workouts.scheduled_at", at(-42).toISOString()).limit(1000) : none,
    sport ? supabaseClient.from("pain_reports").select("id").eq("user_id", uid).gte("end_date", today).limit(1) : none,
  ]);
  // Une lecture ratée ne doit pas devenir « tu n'as rien noté »
  if ([meals, workouts, planned, sleep, water].some(r => r.error)) throw new Error("coach");
  return { meals: meals.data, workouts: workouts.data, planned: (planned.data || []).length, sleep: sleep.data, water: water.data,
    pain: !!pain.error || (pain.data || []).length > 0,
    muscles: (exos.data || []).filter(x => x.exercise_library && x.workouts).map(x => ({ group: x.exercise_library.muscle_group, day: localISODate(new Date(x.workouts.scheduled_at)) })) };
}

function coachHideKey(){ return "calosport-coach-hide-" + (currentUser ? currentUser.id : ""); }
function coachHide(){
  try { localStorage.setItem(coachHideKey(), String(Date.now())); } catch (e) {}
  document.getElementById("block-coach").hidden = true;
}

let coachRun = 0;
let coachReady = false;   // carte dessinée, ou décidée absente (search.js)
async function coachHome(profile){ await coachDraw(profile); coachReady = true; }
async function coachDraw(profile){
  const box = document.getElementById("block-coach");
  if (!box || !profile || !currentUser) return;
  const run = ++coachRun, off = () => { box.hidden = true; box.innerHTML = ""; };
  if (!plusReady() || homeBlocksPref().hidden.includes("coach") || pauseCurrent()) return off();
  if (plusLocked("coach")){
    let hid = 0; try { hid = +localStorage.getItem(coachHideKey()) || 0; } catch (e) {}
    if (Date.now() - hid < COACH_HIDE_DAYS * 864e5) return off();
    box.innerHTML = `<div class="coach-card coach-offer"><span class="plus-mark" aria-hidden="true">✦</span>
      <div class="coach-offer-body"><div class="coach-t">${t(PLUS_FEATURES.coach.t)}</div><p>${t(PLUS_FEATURES.coach.d)}</p><a href="plus.html?de=coach">Découvrir Calosport+</a></div>
      <button type="button" class="coach-x btn-reset" onclick="coachHide()" aria-label="Masquer">✕</button></div>`;
    box.hidden = false;
    return;
  }
  // Compte tout récent, ou pause dans la semaine : pas de conseil sur ce qui « manque »
  const start = new Date(); start.setDate(start.getDate() - COACH_DAYS);
  let short = !!currentUser.created_at && new Date(currentUser.created_at) > start;
  for (let i = 1; i <= COACH_DAYS && !short; i++){ const d = new Date(); d.setDate(d.getDate() - i); short = pauseIsDay(localISODate(d)); }
  let r;
  try { r = coachCompute(profile, await coachLoad(currentUser.id), { today: localISODate(), has: appModeHas, short }); }
  catch (e){ if (run === coachRun) off(); return; }
  if (run !== coachRun) return;
  const n = (r.tips || []).length, link = x => x.href && !(x.href[0] === "#" && (document.querySelector(x.href) || {}).hidden !== false);
  const sub = r.empty ? t("Tes conseils arriveront dès les premiers jours notés") : n ? (n > 1 ? t("{n} conseils pour toi", { n }) : t("1 conseil pour toi")) : t("Rien à corriger cette semaine");
  const was = box.querySelector("details");
  const open = was ? was.open : pageFoldOpen("accueil-coach");
  box.innerHTML = `<details class="coach-card home-fold fold" data-keep="accueil-coach"${open ? " open" : ""}>
    <summary><div><div class="t">${t("Ton coach de la semaine")}</div><div class="s">${escHtml(sub)}</div></div></summary>
    ${r.empty ? `<p class="coach-good">${t("Note tes repas, tes séances ou ton sommeil pendant quelques jours : le coach s'appuie seulement sur tes chiffres.")}</p>` : `
    ${r.good ? `<p class="coach-good"><span aria-hidden="true">👏</span> ${escHtml(r.good)}</p>` : ""}
    ${n ? `<ul class="coach-list">${r.tips.map(x => `<li><span class="coach-i" aria-hidden="true">${x.icon}</span><div><div class="coach-t">${escHtml(x.title)}</div><p>${escHtml(x.text)}</p>${link(x) ? `<a href="${x.href}">${escHtml(x.cta)}</a>` : ""}</div></li>`).join("")}</ul>` : `<p class="coach-good">${t("Tes chiffres sont bons : garde le même rythme.")}</p>`}
    <p class="coach-note">${t("D'après tes 7 derniers jours terminés. Repères généraux, pas un avis médical.")}</p>`}
  </details>`;
  box.hidden = false;
}
