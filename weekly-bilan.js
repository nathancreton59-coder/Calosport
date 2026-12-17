// « Ta semaine en 30 secondes » (chantier 4) : bilan de la semaine en une fenêtre.
// Ouvert depuis l'accueil (bouton « ⏱ En 30 s » du bloc « Ta semaine » ; bouton « bilan prêt »
// sous « Bonjour » le dimanche dès 17 h et le lundi, jusqu'à ce qu'il soit vu : clé localStorage
// calosport-bilan-seen-<id>), ou par la notification du dimanche soir (index.html?bilan=1, send-reminders).
// Besoin de : auth-guard.js (localISODate, startOfWeek, unités), pwa.js (escHtml), streaks.js.

// Semaine à montrer : celle en cours le dimanche, sinon la précédente (déjà finie)
function bilanDefaultOffset(){ return new Date().getDay() === 0 ? 0 : 1; }

function bilanSeenKey(){ return "calosport-bilan-seen-" + (currentUser ? currentUser.id : ""); }

// Le dimanche dès 17 h et le lundi : bouton « Ton bilan de la semaine est prêt » sous « Bonjour »
// (rien ne s'ouvre tout seul sous le doigt). Par la notification (?bilan=1), le bilan s'ouvre directement.
async function maybeAutoOpenWeekBilan(){
  const params = new URLSearchParams(location.search);
  if (params.get("bilan") === "1"){
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    if (window.tutoFinished) await window.tutoFinished;
    markWeekBilanSeen(bilanDefaultOffset());
    openWeekBilan();
    return;
  }
  const now = new Date(), day = now.getDay();
  if (!(day === 0 && now.getHours() >= 17) && day !== 1) return;
  // pas les premiers jours après l'inscription : rien à résumer
  if (currentUser && currentUser.created_at && now - new Date(currentUser.created_at) < 3 * 86400000) return;
  let seen = null; try { seen = localStorage.getItem(bilanSeenKey()); } catch (e) {}
  if (seen === bilanWeekKey(bilanDefaultOffset())) return;
  const box = document.getElementById("bilan-ready");
  if (!box) return;
  box.innerHTML = `<button type="button" class="bilan-ready-btn" onclick="openWeekBilanFromBanner()">📊 Ton bilan de la semaine est prêt <b>Voir</b></button>`;
}
function bilanWeekKey(offset){
  const start = new Date(startOfWeek()); start.setDate(start.getDate() - 7 * offset);
  return localISODate(start);
}
function markWeekBilanSeen(offset){ try { localStorage.setItem(bilanSeenKey(), bilanWeekKey(offset)); } catch (e) {} }
function openWeekBilanFromBanner(){
  markWeekBilanSeen(bilanDefaultOffset());
  const box = document.getElementById("bilan-ready"); if (box) box.innerHTML = "";
  openWeekBilan();
}

async function loadWeekBilanData(offset){
  const uid = currentUser.id;
  const start = new Date(startOfWeek()); start.setDate(start.getDate() - 7 * offset);
  const end = new Date(start); end.setDate(end.getDate() + 7);
  const prevStart = new Date(start); prevStart.setDate(prevStart.getDate() - 7);
  const s = start.toISOString(), e = end.toISOString();
  const lastDay = new Date(end); lastDay.setDate(lastDay.getDate() - 1);

  const [profileR, mealsR, workoutsR, weightsR, sleepR, waterR, eventsR, streaks] = await Promise.all([
    supabaseClient.from("profiles").select("calorie_goal, carbs_goal_g, calorie_cycling, sex, weekly_workout_goal, water_goal_ml, sleep_goal_hours").eq("id", uid).single(),
    supabaseClient.from("meals").select("calories, logged_at").eq("user_id", uid).gte("logged_at", s).lt("logged_at", e).limit(1000),
    supabaseClient.from("workouts").select("scheduled_at, duration_min").eq("user_id", uid).eq("completed", true)
      .gte("scheduled_at", prevStart.toISOString()).lt("scheduled_at", e),
    supabaseClient.from("weight_logs").select("weight_kg, logged_at").eq("user_id", uid)
      .lt("logged_at", e).order("logged_at", { ascending: false }).limit(30),
    supabaseClient.from("sleep_logs").select("duration_min, sleep_date").eq("user_id", uid)
      .gte("sleep_date", localISODate(start)).lte("sleep_date", localISODate(lastDay)),
    supabaseClient.from("water_logs").select("amount_ml, logged_at").eq("user_id", uid).gte("logged_at", s).lt("logged_at", e).limit(1000),
    supabaseClient.from("xp_events").select("source, amount, created_at").eq("user_id", uid).gte("created_at", s).lt("created_at", e).limit(1000),
    computeStreaks(uid).catch(() => null),
  ]);
  const p = profileR.data || {};
  const inWeek = iso => { const t = new Date(iso); return t >= start && t < end; };
  const byDay = (rows, f) => {
    const m = {};
    (rows || []).forEach(r => { const k = localISODate(new Date(r.logged_at)); m[k] = (m[k] || 0) + f(r); });
    return m;
  };

  // Calories : moyenne des jours notés, jours à ±10 % de l'objectif
  // (option « calories selon le jour » : chaque jour comparé à son propre objectif, séance ou repos ; la moyenne reste la même)
  const calGoal = p.calorie_goal || 0;
  const calByDay = Object.entries(byDay(mealsR.data, m => m.calories || 0)).filter(([, v]) => v > 0);
  const calDays = calByDay.map(([, v]) => v);
  const calAvg = calDays.length ? calDays.reduce((a, b) => a + b, 0) / calDays.length : 0;
  const trainDays = typeof trainingDaySet === "function" ? trainingDaySet(workoutsR.data) : new Set();
  const goalOf = k => (p.calorie_cycling && typeof dayGoalFor === "function") ? dayGoalFor(p, trainDays.has(k)).kcal : calGoal;
  const calOnTarget = calGoal ? calByDay.filter(([k, v]) => Math.abs(v - goalOf(k)) <= goalOf(k) * 0.1).length : 0;

  // Séances
  const wk = workoutsR.data || [];
  const cur = wk.filter(w => inWeek(w.scheduled_at));
  const prev = wk.length - cur.length;
  const minutes = cur.reduce((t, w) => t + (w.duration_min || 0), 0);

  // Poids : dernière pesée de la semaine comparée à la dernière d'avant
  const wl = weightsR.data || [];
  const lastIn = wl.find(w => inWeek(w.logged_at));
  const before = wl.find(w => new Date(w.logged_at) < start);
  const firstIn = [...wl].reverse().find(w => inWeek(w.logged_at));
  const ref = before || (firstIn !== lastIn ? firstIn : null);
  const weight = lastIn ? parseFloat(lastIn.weight_kg) : null;
  const weightDelta = lastIn && ref ? parseFloat(lastIn.weight_kg) - parseFloat(ref.weight_kg) : null;

  // Sommeil
  const sl = (sleepR.data || []).filter(x => x.duration_min > 0);
  const sleepAvg = sl.length ? sl.reduce((t, x) => t + x.duration_min, 0) / sl.length / 60 : null;

  // Eau
  const waterGoal = p.water_goal_ml || 2000;
  const waterDays = Object.values(byDay(waterR.data, w => w.amount_ml || 0)).filter(v => v > 0);
  const waterAvg = waterDays.length ? waterDays.reduce((a, b) => a + b, 0) / waterDays.length : null;
  const waterReached = waterDays.filter(v => v >= waterGoal).length;

  // Moments forts de la semaine
  const ev = eventsR.data || [];
  const records = ev.filter(x => x.source === "personal_record").length;
  const xp = ev.reduce((t, x) => t + (x.amount || 0), 0);
  const steps = ev.filter(x => /^(meal|week)_streak_\d+$/.test(x.source)).map(x => x.source);

  return {
    offset, start, lastDay, calGoal, calAvg, calDaysLogged: calDays.length, calOnTarget,
    workouts: cur.length, prevWorkouts: prev, workoutGoal: p.weekly_workout_goal || 0, minutes,
    weight, weightDelta, sleepAvg, sleepNights: sl.length, sleepGoal: p.sleep_goal_hours || 8,
    waterAvg, waterGoal, waterReached, waterDaysLogged: waterDays.length,
    records, xp, steps, streaks,
  };
}

// Un conseil, sur le point le plus utile à travailler la semaine prochaine
function weekBilanTip(d){
  const tips = [];
  if (d.calDaysLogged < 4) tips.push("Note tes repas au moins 5 jours la semaine prochaine : c'est la clé pour que tes objectifs s'ajustent bien.");
  else if (d.calGoal && d.calOnTarget < Math.ceil(d.calDaysLogged / 2))
    tips.push(d.calAvg > d.calGoal
      ? "Tu as souvent dépassé ton objectif calorique : prépare un ou deux repas à l'avance pour garder la main."
      : "Tu es souvent resté sous ton objectif calorique : ajoute une collation riche en protéines pour mieux récupérer.");
  if (d.workoutGoal && d.workouts < d.workoutGoal)
    tips.push(`Planifie dès maintenant tes ${d.workoutGoal} séances dans le calendrier : une séance prévue est bien plus souvent faite.`);
  if (d.sleepAvg != null && d.sleepAvg < d.sleepGoal - 0.5)
    tips.push("Tu as manqué de sommeil : vise un coucher 30 minutes plus tôt, tes séances et ta faim s'en ressentent.");
  if (d.waterAvg != null && d.waterAvg < d.waterGoal * 0.75)
    tips.push("Garde une bouteille d'eau à portée de main : tu es resté loin de ton objectif d'eau.");
  if (!tips.length) tips.push(d.workouts || d.calDaysLogged
    ? "Belle semaine, garde le même rythme ! Tu peux viser un nouveau record la semaine prochaine."
    : "Commence petit : une séance et tes repas notés 3 jours, c'est déjà un vrai départ.");
  return tips[0];
}

async function openWeekBilan(offset = bilanDefaultOffset()){
  closeWeekBilan();
  const ov = document.createElement("div");
  ov.className = "bilan-overlay"; ov.id = "bilan-overlay";
  ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "bilan-title");
  ov.innerHTML = `<div class="bilan-card"><div class="bilan-head"><div class="bilan-title" id="bilan-title">Ta semaine en 30 secondes</div>
    <div class="bilan-range">Chargement…</div>
    <button type="button" class="bilan-close" onclick="closeWeekBilan()" aria-label="Fermer le bilan">✕</button></div></div>`;
  ov.addEventListener("click", ev => { if (ev.target === ov) closeWeekBilan(); });
  document.body.appendChild(ov);
  document.addEventListener("keydown", bilanEsc);

  let d;
  try { d = await loadWeekBilanData(offset); }
  catch (e){
    console.error(e);
    ov.querySelector(".bilan-range").textContent = "Le bilan n'a pas pu être chargé. Réessaie plus tard.";
    return;
  }
  if (!document.getElementById("bilan-overlay")) return; // fermé pendant le chargement

  const num = n => Math.round(n).toLocaleString("fr-FR");
  const plural = n => n > 1 ? "s" : "";
  const pct = (v, g) => g ? Math.max(0, Math.min(100, Math.round(v / g * 100))) : 0;
  const range = `du ${d.start.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} au ${d.lastDay.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;

  const row = (icon, cls, label, value, sub, barPct) => `<div class="bilan-row">
      <div class="bilan-ico ${cls}" aria-hidden="true">${icon}</div>
      <div class="bilan-body">
        <div class="bilan-label">${label}</div>
        <div class="bilan-value">${value}</div>
        ${barPct != null ? `<div class="bilan-bar ${cls}"><i style="width:${barPct}%"></i></div>` : ""}
        <div class="bilan-sub">${sub}</div>
      </div>
    </div>`;

  const eu = energyUnitLabel();
  const calRow = d.calDaysLogged
    ? row("🍽️", "cal", "Calories", `${num(kcalToDisplayEnergy(d.calAvg))} ${eu}/jour`,
        d.calGoal ? `objectif ${num(kcalToDisplayEnergy(d.calGoal))} · ${d.calOnTarget} jour${plural(d.calOnTarget)} dans la cible sur ${d.calDaysLogged} noté${plural(d.calDaysLogged)}`
                  : `${d.calDaysLogged} jour${plural(d.calDaysLogged)} noté${plural(d.calDaysLogged)}`,
        d.calGoal ? pct(d.calAvg, d.calGoal) : null)
    : row("🍽️", "cal", "Calories", "—", "aucun repas noté cette semaine", null);

  const diff = d.workouts - d.prevWorkouts;
  const sportRow = row("🏋️", "sport", "Séances", d.workoutGoal ? `${d.workouts} / ${d.workoutGoal}` : String(d.workouts),
    (d.workoutGoal && d.workouts >= d.workoutGoal ? "objectif atteint 🎉 · " : "")
      + (d.minutes ? `${num(d.minutes)} min d'entraînement · ` : "")
      + (diff === 0 ? "comme la semaine d'avant" : `${diff > 0 ? "+" : "−"}${Math.abs(diff)} vs la semaine d'avant`),
    d.workoutGoal ? pct(d.workouts, d.workoutGoal) : null);

  const wu = weightUnitLabel();
  const weightRow = d.weight != null
    ? row("⚖️", "weight", "Poids", `${kgToDisplayWeight(d.weight).toFixed(1).replace(".", ",")} ${wu}`,
        d.weightDelta == null ? "première pesée" : Math.abs(d.weightDelta) < 0.05 ? "stable"
          : `${d.weightDelta > 0 ? "+" : "−"}${Math.abs(kgToDisplayWeight(d.weightDelta)).toFixed(1).replace(".", ",")} ${wu} depuis la pesée d'avant`, null)
    : row("⚖️", "weight", "Poids", "—", "pas de pesée cette semaine", null);

  const sleepRow = d.sleepAvg != null
    ? row("🌙", "sleep", "Sommeil", `${d.sleepAvg.toFixed(1).replace(".", ",")} h/nuit`,
        `objectif ${d.sleepGoal} h · ${d.sleepNights} nuit${plural(d.sleepNights)} notée${plural(d.sleepNights)}`, pct(d.sleepAvg, d.sleepGoal))
    : row("🌙", "sleep", "Sommeil", "—", "aucune nuit notée", null);

  const waterRow = d.waterAvg != null
    ? row("💧", "water", "Eau", `${(d.waterAvg / 1000).toFixed(1).replace(".", ",")} L/jour`,
        `objectif ${(d.waterGoal / 1000).toFixed(1).replace(".", ",")} L · atteint ${d.waterReached} jour${plural(d.waterReached)}`, pct(d.waterAvg, d.waterGoal))
    : row("💧", "water", "Eau", "—", "aucune eau notée", null);

  const high = [];
  if (d.streaks && d.streaks.mealCur) high.push(`🔥 ${d.streaks.mealCur} jour${plural(d.streaks.mealCur)} de repas notés d'affilée`);
  if (d.streaks && d.streaks.weekCur) high.push(`🏋️ ${d.streaks.weekCur} semaine${plural(d.streaks.weekCur)} avec séance d'affilée`);
  if (d.records) high.push(`🏆 ${d.records} record${plural(d.records)} battu${plural(d.records)}`);
  if (d.xp) high.push(`⭐ +${num(d.xp)} XP`);

  ov.innerHTML = `<div class="bilan-card">
    <div class="bilan-head">
      <div class="bilan-title" id="bilan-title">Ta semaine en 30 secondes</div>
      <div class="bilan-range">${d.offset === 0 ? "Cette semaine" : "Semaine dernière"}, ${range}</div>
      <button type="button" class="bilan-close" onclick="closeWeekBilan()" aria-label="Fermer le bilan">✕</button>
    </div>
    ${high.length ? `<div class="bilan-high">${high.map(h => `<span>${h}</span>`).join("")}</div>` : ""}
    <div class="bilan-rows">${calRow}${sportRow}${weightRow}${sleepRow}${waterRow}</div>
    <div class="bilan-tip"><b>💡 Conseil pour la semaine prochaine</b>${escHtml(weekBilanTip(d))}</div>
    <div class="bilan-actions">
      <button type="button" class="bilan-switch" onclick="openWeekBilan(${d.offset === 0 ? 1 : 0})">${d.offset === 0 ? "← Semaine dernière" : "Cette semaine →"}</button>
      <a class="bilan-link" href="monthly-report.html">Bilan du mois</a>
    </div>
  </div>`;
  const btn = ov.querySelector(".bilan-close"); if (btn) btn.focus();
}

function bilanEsc(ev){ if (ev.key === "Escape") closeWeekBilan(); }
function closeWeekBilan(){
  const ov = document.getElementById("bilan-overlay");
  if (ov) ov.remove();
  document.removeEventListener("keydown", bilanEsc);
}
