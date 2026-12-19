// Souvenirs « Il y a un an » (chantier 50) : petite carte sous « Bonjour » sur l'accueil.
// Quand il y a des données d'il y a environ un an (± 3 jours ; sinon d'il y a 6 mois, ± 3 jours) :
// charge d'alors vs aujourd'hui sur un exercice phare, séances terminées depuis, jours avec des repas notés depuis,
// poids d'alors seulement si la personne a un objectif de poids et s'en est rapprochée (ton toujours positif).
// Rien pour un compte de moins d'un an, pendant une pause (pause.js) ni pour un compte vide.
// ✕ pour masquer ; au plus une fois par semaine (repère localStorage calosport-souvenir-<id> = { shown, hidden }).
// Respecte le mode d'usage (app-mode.js) : séances / charges seulement si « sport », repas seulement si « nutrition ».
// Tout est calculé sur l'appareil à partir des tables déjà lues ailleurs : rien n'est enregistré, aucune migration.
// index.html?souvenir=1 force l'affichage (test : âge du compte, semaine et pause ignorés).
// Besoin de : auth-guard.js (localISODate, unités), pwa.js (escHtml), i18n.js (t, nameEn), app-mode.js (appModeHas).

const svT = (s, v) => (typeof t === "function" ? t(s, v) : s.replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : "")));
const svName = s => (typeof nameEn === "function" ? nameEn(s) : s);
const svHas = m => (typeof appModeHas === "function" ? appModeHas(m) : true);
const SV_DAY = 86400000;
const svNorm = s => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");

// Même date il y a N mois (le 31 → dernier jour du mois si besoin)
function svMonthsAgo(now, months){
  const d = new Date(now); d.setHours(12, 0, 0, 0);
  const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() - months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return d;
}

// Calcul pur. input = { now, createdAt, forced, sport, nut, profile, workouts:[iso], sets:[{name, kg, date}], weights:[{date, kg}], meals:[iso] }
// Renvoie null (rien à montrer) ou { months, anchor, exo, sessions, mealDays, weight }
function souvenirCompute(input){
  const now = input.now ? new Date(input.now) : new Date();
  if (!input.forced){
    if (!input.createdAt || now - new Date(input.createdAt) < 365 * SV_DAY) return null;
  }
  const p = input.profile || {};
  const target = p.target_weight_kg != null ? parseFloat(p.target_weight_kg) : null;
  const weightOn = !!(target && target > 0 && p.goal && p.goal !== "maintien" && p.goal !== "maintain");
  const time = iso => new Date(iso).getTime();
  const workouts = (input.workouts || []).map(time).filter(x => !isNaN(x));
  const meals = (input.meals || []).map(time).filter(x => !isNaN(x));
  const weights = (input.weights || []).map(w => ({ t: time(w.date), kg: parseFloat(w.kg) })).filter(w => !isNaN(w.t) && w.kg > 0);
  const sets = (input.sets || []).map(s => ({ key: svNorm(s.name), name: String(s.name || "").trim(), t: time(s.date), kg: parseFloat(s.kg) || 0 }))
    .filter(s => s.key && s.kg > 0 && !isNaN(s.t));

  for (const months of [12, 6]){
    const anchor = svMonthsAgo(now, months);
    const a = anchor.getTime() - 3.5 * SV_DAY, b = anchor.getTime() + 3.5 * SV_DAY;
    const inWin = x => x >= a && x <= b;
    const wkThen = input.sport ? workouts.filter(inWin) : [];
    const mealThen = input.nut ? meals.filter(inWin) : [];
    const wThen = weightOn ? weights.filter(w => inWin(w.t)) : [];
    if (!wkThen.length && !mealThen.length && !wThen.length) continue;

    const out = { months, anchor: localISODate(anchor), exo: null, sessions: 0, mealDays: 0, weight: null };
    // Exercice phare : celui d'alors qui a le plus progressé (meilleure charge des 60 derniers jours vs meilleure charge d'alors)
    if (input.sport){
      const then = {}, recent = {};
      const since60 = now.getTime() - 60 * SV_DAY;
      sets.forEach(s => {
        if (inWin(s.t)){ const o = then[s.key] = then[s.key] || { name: s.name, kg: 0, n: 0 }; o.kg = Math.max(o.kg, s.kg); o.n++; }
        if (s.t >= since60 && s.t <= now.getTime()){ const o = recent[s.key] = recent[s.key] || { name: s.name, kg: 0 }; o.kg = Math.max(o.kg, s.kg); }
      });
      const best = Object.keys(then).filter(k => recent[k] && recent[k].kg > then[k].kg)
        .map(k => ({ name: recent[k].name, then: then[k].kg, now: recent[k].kg, gain: recent[k].kg - then[k].kg, n: then[k].n }))
        .sort((x, y) => y.gain - x.gain || y.n - x.n)[0];
      if (best) out.exo = best;
      out.sessions = workouts.filter(x => x > b && x <= now.getTime()).length;
    }
    if (input.nut){
      const days = new Set(meals.filter(x => x > b && x <= now.getTime()).map(x => localISODate(new Date(x))));
      out.mealDays = days.size;
    }
    // Poids d'alors : seulement avec un objectif de poids, et seulement si la personne s'en est rapprochée
    if (weightOn && wThen.length){
      const thenW = wThen.slice().sort((x, y) => Math.abs(x.t - anchor) - Math.abs(y.t - anchor))[0];
      const last = weights.filter(w => w.t <= now.getTime()).sort((x, y) => y.t - x.t)[0];
      if (last && last.t > b && Math.abs(last.kg - target) + 0.5 <= Math.abs(thenW.kg - target)){
        out.weight = { then: thenW.kg, now: last.kg, target };
      }
    }
    if (out.exo || out.sessions || out.mealDays || out.weight) return out;
  }
  return null;
}

// ---------- Affichage ----------
const svColon = () => (window.i18nLang === "en" ? ":" : " :");
const svLoc = () => (window.i18nLang === "en" ? "en-GB" : "fr-FR");
function svWeight(kg){
  const v = kgToDisplayWeight(kg);
  return (Math.round(v * 10) / 10).toLocaleString(svLoc()) + " " + weightUnitLabel();
}
function svKey(){ return "calosport-souvenir-" + (currentUser ? currentUser.id : ""); }
function svRead(){ try { return JSON.parse(localStorage.getItem(svKey()) || "null") || {}; } catch (e){ return {}; } }
function svWrite(o){ try { localStorage.setItem(svKey(), JSON.stringify(o)); } catch (e){} }

// Au plus une fois par semaine : montré un jour, puis plus rien pendant 7 jours ; ✕ le cache tout de suite
function souvenirAllowed(state, today){
  if (!state || !state.shown) return true;
  if (state.shown === today) return !state.hidden;
  const days = Math.round((new Date(today + "T12:00:00") - new Date(state.shown + "T12:00:00")) / SV_DAY);
  return days >= 7;
}

function souvenirHtml(s){
  const title = s.months === 12 ? svT("Il y a un an") : svT("Il y a 6 mois");
  const L = [];
  if (s.exo) L.push(`<li>🏋️ <b translate="no">${escHtml(svName(s.exo.name))}</b>${svColon()} ${escHtml(svWeight(s.exo.then))} → <b>${escHtml(svWeight(s.exo.now))}</b> <span class="sv-gain">+${escHtml(svWeight(s.exo.gain))}</span></li>`);
  if (s.sessions) L.push(`<li>📅 ${escHtml(svT(s.sessions > 1 ? "{n} séances terminées depuis" : "{n} séance terminée depuis", { n: s.sessions }))}</li>`);
  if (s.mealDays) L.push(`<li>🍽️ ${escHtml(svT(s.mealDays > 1 ? "{n} jours avec des repas notés depuis" : "{n} jour avec des repas notés depuis", { n: s.mealDays }))}</li>`);
  if (s.weight) L.push(`<li>⚖️ ${escHtml(svT("Poids"))}${svColon()} ${escHtml(svWeight(s.weight.then))} → <b>${escHtml(svWeight(s.weight.now))}</b></li>`);
  return `<div class="sv-home" role="note">
      <span class="sv-icon" aria-hidden="true">🕰️</span>
      <div class="sv-body">
        <div class="sv-title">${escHtml(title)}</div>
        <ul class="sv-list">${L.join("")}</ul>
        <div class="sv-end">${escHtml(svT("Regarde le chemin parcouru, bravo !"))}</div>
      </div>
      <button type="button" class="sv-close" onclick="hideSouvenir()" aria-label="${escHtml(svT("Masquer"))}">✕</button>
    </div>`;
}

function hideSouvenir(){
  const st = svRead();
  svWrite({ shown: st.shown || localISODate(), hidden: true });
  const el = document.getElementById("souvenir-home");
  if (el) el.innerHTML = "";
}

// ---------- Lecture des données ----------
async function svFetchAll(build){
  const rows = [];
  for (let from = 0; ; from += 1000){
    const { data, error } = await build().range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000 || rows.length > 30000) break;
  }
  return rows;
}

async function loadSouvenirInput(profile){
  const uid = currentUser.id;
  const since = new Date(svMonthsAgo(new Date(), 12).getTime() - 5 * SV_DAY).toISOString();
  const sport = svHas("sport"), nut = svHas("nutrition");
  const none = Promise.resolve([]);
  const [workouts, sets, meals, weights] = await Promise.all([
    sport ? svFetchAll(() => supabaseClient.from("workouts").select("scheduled_at").eq("user_id", uid).eq("completed", true)
      .gte("scheduled_at", since).order("scheduled_at", { ascending: true })) : none,
    sport ? svFetchAll(() => supabaseClient.from("workout_sets")
      .select("weight_kg, exercises!inner(name, workouts!inner(user_id, scheduled_at))")
      .eq("exercises.workouts.user_id", uid).eq("completed", true).eq("is_warmup", false)
      .gte("exercises.workouts.scheduled_at", since).gt("weight_kg", 0)) : none,
    nut ? svFetchAll(() => supabaseClient.from("meals").select("logged_at").eq("user_id", uid)
      .gte("logged_at", since).order("logged_at", { ascending: true })) : none,
    svFetchAll(() => supabaseClient.from("weight_logs").select("weight_kg, logged_at").eq("user_id", uid)
      .gte("logged_at", since).order("logged_at", { ascending: true })),
  ]);
  return {
    sport, nut, profile,
    createdAt: currentUser.created_at,
    workouts: workouts.map(w => w.scheduled_at),
    sets: sets.map(r => { const ex = r.exercises || {}, w = ex.workouts || {}; return { name: ex.name, kg: r.weight_kg, date: w.scheduled_at }; }),
    meals: meals.map(m => m.logged_at),
    weights: weights.map(w => ({ date: w.logged_at, kg: w.weight_kg })),
  };
}

let souvenirData = null;

// Appelé par index.html après le chargement de l'accueil
async function maybeShowSouvenir(profile){
  const el = document.getElementById("souvenir-home");
  if (!el || !currentUser) return;
  const params = new URLSearchParams(location.search);
  const forced = params.get("souvenir") === "1";
  if (forced){
    params.delete("souvenir");
    try { history.replaceState(null, "", location.pathname + (params.toString() ? "?" + params : "") + location.hash); } catch (e) {}
  }
  const today = localISODate();
  if (!forced){
    // compte de moins d'un an : rien (on évite même de lire les données)
    if (!currentUser.created_at || Date.now() - new Date(currentUser.created_at) < 365 * SV_DAY) return;
    if (typeof loadPausePeriods === "function"){ await loadPausePeriods(currentUser.id, profile); if (pauseCurrent()) return; }
    if (!souvenirAllowed(svRead(), today)) return;
  }
  try {
    const input = await loadSouvenirInput(profile);
    input.forced = forced;
    souvenirData = souvenirCompute(input);
  } catch (e){
    console.error("souvenir", e);
    return;
  }
  if (!souvenirData){
    el.innerHTML = forced ? `<div class="sv-home" role="note"><span class="sv-icon" aria-hidden="true">🕰️</span>
      <div class="sv-body"><div class="sv-title">${escHtml(svT("Pas encore de souvenir"))}</div>
      <div class="sv-end">${escHtml(svT("Continue à noter tes séances et tes repas : dans quelques mois, on te montrera le chemin parcouru."))}</div></div>
      <button type="button" class="sv-close" onclick="hideSouvenir()" aria-label="${escHtml(svT("Masquer"))}">✕</button></div>` : "";
    return;
  }
  el.innerHTML = souvenirHtml(souvenirData);
  if (!forced){
    const st = svRead();
    if (st.shown !== today) svWrite({ shown: today, hidden: false });
  }
}
