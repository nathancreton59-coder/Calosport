// Calosport — prévision réaliste de l'objectif de poids (pages Progression et Objectifs).
// À charger après auth-guard.js et nutrition-calc.js.
// 1. Tendance réelle : droite lissée sur les pesées des 4 dernières semaines (au moins 4 pesées
//    étalées sur 12 jours) → poids lissé d'aujourd'hui + rythme en kg par semaine.
// 2. Complément : bilan des repas notés (journées complètes) comparé à la dépense estimée
//    (calcul théorique du profil). S'il va dans le même sens que la balance, il élargit la fourchette ;
//    sinon on le signale et la prévision ne repose que sur les pesées.
// 3. Fourchette honnête : rythme ± incertitude de la tendance (au moins ±25 %).
// Pas de prévision avant 18 ans, ni pour une perte de poids si l'IMC est sous 18,5
// (mêmes règles que le calcul des objectifs) ou si l'objectif lui-même est sous un IMC de 18,5.

const FORECAST_WINDOW_DAYS = 28;
const FORECAST_MIN_WEIGHINS = 4;
const FORECAST_MIN_SPAN_DAYS = 12;
const FORECAST_MAX_DAYS = 730;
const FORECAST_KCAL_PER_KG = 7700;

// Repas des 4 dernières semaines (pour le bilan calories)
async function loadForecastMeals(userId){
  const start = new Date(); start.setDate(start.getDate() - FORECAST_WINDOW_DAYS); start.setHours(0, 0, 0, 0);
  const { data } = await supabaseClient.from("meals").select("calories, logged_at")
    .eq("user_id", userId).gte("logged_at", start.toISOString());
  return data || [];
}

// Pesées des 4 dernières semaines (de la plus ancienne à la plus récente)
async function loadForecastWeights(userId){
  const start = new Date(); start.setDate(start.getDate() - FORECAST_WINDOW_DAYS - 1);
  const { data } = await supabaseClient.from("weight_logs").select("weight_kg, logged_at")
    .eq("user_id", userId).gte("logged_at", start.toISOString()).order("logged_at", { ascending: true });
  return data || [];
}

// Calcul pur : renvoie un objet { status, … }
// status = "no-target" | "minor" | "underweight" | "target-too-low" | "no-weight" | "not-enough"
//        | "reached" | "stable" | "wrong-way" | "too-far" | "forecast"
function computeWeightForecast(profile, logs, meals){
  const target = profile && profile.target_weight_kg != null ? parseFloat(profile.target_weight_kg) : null;
  if (!target || target <= 0) return { status: "no-target" };

  const now = Date.now();
  const all = (logs || [])
    .map(l => ({ t: (new Date(l.logged_at).getTime() - now) / 86400000, w: parseFloat(l.weight_kg) }))
    .filter(p => !isNaN(p.w))
    .sort((a, b) => a.t - b.t);
  const last = all.length ? all[all.length - 1].w : (profile.weight_kg ? parseFloat(profile.weight_kg) : null);
  const base = { target, last };

  // Règles de santé (comme dans nutrition-calc.js)
  if (profile.age != null && profile.age < 18) return { status: "minor", ...base };
  const hM = profile.height_cm ? profile.height_cm / 100 : null;
  const bmi = w => hM ? w / (hM * hM) : null;
  if (last != null && target < last && bmi(last) != null && bmi(last) < 18.5) return { status: "underweight", ...base };
  if (last != null && target < last && bmi(target) != null && bmi(target) < 18.5) return { status: "target-too-low", ...base };
  if (last == null) return { status: "no-weight", ...base };

  // Tendance lissée sur 4 semaines
  const pts = all.filter(p => p.t >= -FORECAST_WINDOW_DAYS);
  const span = pts.length ? pts[pts.length - 1].t - pts[0].t : 0;
  if (pts.length < FORECAST_MIN_WEIGHINS || span < FORECAST_MIN_SPAN_DAYS){
    if (Math.abs(target - last) < 0.3) return { status: "reached", ...base, smoothed: last };
    return { status: "not-enough", ...base, count: pts.length, spanDays: Math.round(span) };
  }
  const n = pts.length;
  const mt = pts.reduce((s, p) => s + p.t, 0) / n;
  const mw = pts.reduce((s, p) => s + p.w, 0) / n;
  let num = 0, den = 0;
  pts.forEach(p => { num += (p.t - mt) * (p.w - mw); den += (p.t - mt) * (p.t - mt); });
  const slope = den ? num / den : 0;                       // kg par jour
  const smoothed = mw - slope * mt;                          // poids lissé aujourd'hui
  let rss = 0;
  pts.forEach(p => { const e = p.w - (mw + slope * (p.t - mt)); rss += e * e; });
  const se = n > 2 && den ? Math.sqrt(rss / (n - 2) / den) : Math.abs(slope);
  const trend = { slope, perWeek: slope * 7, smoothed, count: n, spanDays: Math.round(span) };

  // Bilan calories (complément) : journées complètes hors aujourd'hui
  let cal = null;
  const plan = typeof profilePlanForWeight === "function" ? profilePlanForWeight(profile, smoothed)
    : (profile.height_cm && profile.age ? computeNutritionPlan({ sex: profile.sex, weight: smoothed, height: profile.height_cm,
        age: profile.age, activityLevel: profile.activity_level, goal: "maintien" }) : null);
  if (plan && plan.tdee){
    const todayKey = localISODate(new Date());
    const byDay = {};
    (meals || []).forEach(m => {
      const k = localISODate(new Date(m.logged_at));
      if (k !== todayKey) byDay[k] = (byDay[k] || 0) + (m.calories || 0);
    });
    const minDay = Math.max(800, (profile.calorie_goal || 0) * 0.5);
    const days = Object.values(byDay).filter(v => v >= minDay);
    if (days.length >= 7){
      const avg = days.reduce((s, v) => s + v, 0) / days.length;
      const balance = avg - plan.tdee;
      cal = { days: days.length, avg, tdee: plan.tdee, balance, slope: balance / FORECAST_KCAL_PER_KG };
    }
  }

  const remaining = target - smoothed;
  const dir = Math.sign(remaining);
  const out = { ...base, ...trend, cal, remaining };
  if (Math.abs(remaining) < 0.3 || Math.abs(target - last) < 0.3) return { status: "reached", ...out };
  if (cal){
    cal.sameWay = Math.sign(cal.slope) === dir && Math.abs(cal.balance) >= 100;
    // Le bilan colle à la balance si son rythme est entre la moitié et le double de la tendance
    const r = Math.abs(slope) > 0 ? Math.abs(cal.slope) / Math.abs(slope) : 0;
    cal.agrees = cal.sameWay && slope * dir > 0 && r >= 0.5 && r <= 2;
  }
  if (Math.abs(trend.perWeek) < 0.05) return { status: "stable", ...out };
  if (slope * dir < 0) return { status: "wrong-way", ...out };

  const speed = Math.abs(slope);
  const margin = Math.max(se, speed * 0.25);
  let fast = speed + margin, slow = speed - margin;
  if (cal && cal.agrees){ fast = Math.max(fast, Math.abs(cal.slope)); slow = Math.min(slow, Math.abs(cal.slope)); }
  const dist = Math.abs(remaining);
  const days = Math.ceil(dist / speed);
  if (days > FORECAST_MAX_DAYS) return { status: "too-far", ...out };
  const minDays = Math.ceil(dist / fast);
  const maxDays = slow > 0.0005 ? Math.ceil(dist / slow) : null; // null = pas de date sûre au plus tard
  // Rythme rapide : perte > 1 % du poids par semaine, prise > 0,5 kg par semaine
  const tooFast = dir < 0 ? speed * 7 > smoothed * 0.01 : speed * 7 > 0.5;
  return { status: "forecast", ...out, days, minDays, maxDays: maxDays && maxDays <= FORECAST_MAX_DAYS ? maxDays : null, tooFast };
}

// Textes affichés : { main, lines: [], lock } (déjà traduits)
function weightForecastTexts(r){
  const unit = weightUnitLabel();
  const fw = kg => formatWeight(kg);
  const dateIn = d => { const x = new Date(); x.setDate(x.getDate() + d); return x.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); };
  const rate = kgPerWeek => (kgPerWeek > 0 ? "+" : kgPerWeek < 0 ? "−" : "") + Math.abs(kgToDisplayWeight(kgPerWeek)).toFixed(2) + " " + unit;
  const kcal = v => Math.round(kcalToDisplayEnergy(Math.abs(v))).toLocaleString("fr-FR") + " " + energyUnitLabel();
  const left = r.last != null ? Math.abs(kgToDisplayWeight(r.target - (r.smoothed != null ? r.smoothed : r.last))).toFixed(1) + " " + unit : "";
  const goalMain = () => left ? t("🎯 Objectif : {x} — encore {y}", { x: fw(r.target), y: left }) : t("🎯 Objectif : {x}", { x: fw(r.target) });
  const basis = () => t("Tendance lissée : {x}/semaine, sur {n} pesées en {a} jours (poids lissé : {y}).",
    { x: rate(r.perWeek), n: r.count, a: r.spanDays, y: fw(r.smoothed) });
  const calLine = () => {
    if (!r.cal) return t("Note tes repas en entier (au moins 7 journées) pour comparer aussi avec tes calories.");
    const side = r.cal.balance < 0 ? t("Tes repas notés : environ {x}/jour sous ta dépense estimée ({n} journées).", { x: kcal(r.cal.balance), n: r.cal.days })
      : t("Tes repas notés : environ {x}/jour au-dessus de ta dépense estimée ({n} journées).", { x: kcal(r.cal.balance), n: r.cal.days });
    if (r.cal.agrees) return side + " " + t("Ça confirme la tendance de ta balance.");
    if (r.status === "forecast") return side + " " + t("Ça ne colle pas tout à fait avec ta balance (repas oubliés ou dépense différente) : la prévision se base sur tes pesées.");
    return side;
  };

  // Version gratuite (plus.js) : objectif et kilos restants ; la tendance et la date sont dans Calosport+. Les messages de santé restent affichés.
  if (["stable", "wrong-way", "too-far", "forecast"].includes(r.status) && plusLocked("stats")){
    return { main: goalMain(), lock: true, lines: !r.tooFast ? [] : [r.remaining < 0
      ? t("Ce rythme est rapide (plus de 1 % de ton poids par semaine) : il est difficile à tenir et peut coûter du muscle.")
      : t("Ce rythme est rapide (plus de 0,5 kg par semaine) : une partie sera du gras plutôt que du muscle.")] };
  }
  switch (r.status){
    case "no-target":
      return { main: t("🎯 Prévision d'objectif"), lines: [t("Indique ton poids objectif pour estimer la date à laquelle tu l'atteindras.")] };
    case "minor":
      return { main: goalMain(), lines: [t("Pas de prévision de poids avant 18 ans : ton corps grandit encore, ton poids va naturellement évoluer.")] };
    case "underweight":
      return { main: goalMain(), lines: [t("Pas de prévision pour une perte de poids : ton IMC est déjà sous 18,5. Parles-en à un médecin ou à un diététicien.")] };
    case "target-too-low":
      return { main: goalMain(), lines: [t("Ce poids objectif correspond à un IMC sous 18,5, trop bas pour ta santé : pas de prévision. Choisis un objectif plus haut.")] };
    case "no-weight":
      return { main: goalMain(), lines: [t("Enregistre tes pesées pour obtenir une prévision.")] };
    case "not-enough":
      return { main: goalMain(), lines: [t("Pour une prévision fiable, il faut au moins 4 pesées étalées sur 2 semaines (sur les 4 dernières semaines) : tu en as {n}.", { n: r.count }),
        t("Astuce : pèse-toi 2 ou 3 fois par semaine, le matin à jeun.")] };
    case "reached":
      return { main: t("🎉 Objectif atteint : {x}", { x: fw(r.target) }), lines: [t("Tu es à ton poids objectif : bravo ! Tu peux en fixer un nouveau.")] };
    case "stable": {
      const lines = [t("Ton poids est stable en ce moment : impossible d'estimer une date."), basis()];
      if (r.cal && r.cal.sameWay) lines.push(calLine() + " " + t("La balance devrait suivre dans les semaines qui viennent."));
      else lines.push(r.remaining < 0 ? t("Pour avancer, il faudrait un petit déficit : environ 300 à 500 kcal par jour sous ta dépense.")
        : t("Pour avancer, il faudrait un petit surplus : environ 200 à 300 kcal par jour au-dessus de ta dépense."));
      return { main: goalMain(), lines };
    }
    case "wrong-way": {
      const lines = [r.remaining < 0
        ? t("Ta tendance va dans le mauvais sens : ton poids monte alors que tu vises une perte.")
        : t("Ta tendance va dans le mauvais sens : ton poids baisse alors que tu vises une prise."), basis()];
      lines.push(r.cal ? calLine() : t("Note tes repas en entier pendant une semaine pour voir d'où vient l'écart."));
      lines.push(t("Pas d'inquiétude sur quelques jours (eau, sel, cycle) : c'est la tendance sur plusieurs semaines qui compte."));
      return { main: goalMain(), lines };
    }
    case "too-far":
      return { main: t("🎯 Objectif {x} : dans plus de 2 ans à ce rythme", { x: fw(r.target) }), lines: [basis(), calLine()] };
    case "forecast": {
      const lines = [];
      if (r.maxDays) lines.push(t("Fourchette réaliste : entre le {x} et le {y}.", { x: dateIn(r.minDays), y: dateIn(r.maxDays) }));
      else lines.push(t("Fourchette réaliste : au plus tôt le {x} ; au plus tard, impossible à dire (tendance encore irrégulière).", { x: dateIn(r.minDays) }));
      lines.push(r.days < 14 ? t("Encore {x}, soit environ {n} jours.", { x: left, n: r.days })
        : t("Encore {x}, soit environ {n} semaines.", { x: left, n: Math.round(r.days / 7) }));
      lines.push(basis());
      lines.push(calLine());
      if (r.tooFast) lines.push(r.remaining < 0
        ? t("Ce rythme est rapide (plus de 1 % de ton poids par semaine) : il est difficile à tenir et peut coûter du muscle.")
        : t("Ce rythme est rapide (plus de 0,5 kg par semaine) : une partie sera du gras plutôt que du muscle."));
      lines.push(t("Le rythme ralentit souvent en approchant de l'objectif : vois cette date comme une estimation."));
      return { main: t("📅 À ce rythme, tu atteins {x} vers le {y}", { x: fw(r.target), y: dateIn(r.days) }), lines };
    }
  }
  return { main: goalMain(), lines: [] };
}

// Affiche la prévision dans un bloc : un titre (mainEl) et des lignes (subEl)
function renderWeightForecastInto(mainEl, subEl, r){
  const txt = weightForecastTexts(r);
  mainEl.textContent = txt.main;
  subEl.innerHTML = "";
  txt.lines.forEach(l => {
    const d = document.createElement("div");
    d.className = "forecast-line";
    d.textContent = l;
    subEl.appendChild(d);
  });
  if (txt.lock) subEl.insertAdjacentHTML("beforeend", plusLockHtml("stats", { small: true, text: "Voir à quelle date tu l'atteindras, avec Calosport+" }));
}
