// Objectifs de force (chantier 38, page Sport) : « 100 kg au développé couché d'ici le 1er juin ».
// L'objectif porte sur le 1RM estimé (formule de Brzycki, estimated1rm de sport-history.js) ; barre de progression
// entre le 1RM estimé au moment où l'objectif a été fixé et la cible, et date prévue d'après la tendance des
// 10 dernières semaines (droite de régression sur le meilleur 1RM estimé de chaque séance).
// Table `strength_goals` (schema_v59, visible par son auteur seulement) + copie `localStorage`
// `calosport-strength-goals-<id>` ; écritures possibles hors ligne (QUEUE_TABLES d'offline.js).

let STRENGTH_GOALS = [];        // { id, exercise_key, exercise_name, target_kg, target_date, start_e1rm, created_at, achieved_at }
let strengthUser = null;
let strengthStats = {};         // nom normalisé → { name, best, sessions: [{ date, e1rm }] } (plus ancienne d'abord)
let strengthStatsLoaded = false;
let strengthRenderToken = 0;
let strengthEditId = null;
const STRENGTH_MAX_ACTIVE = 5;
const STRENGTH_TREND_DAYS = 70;

function sgKey(name){
  return typeof normalizeExoName === "function" ? normalizeExoName(name)
    : String(name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
function sgT(fr, vars){ return typeof t === "function" ? t(fr, vars) : fr.replace(/\{(\w+)\}/g, (m, k) => vars && vars[k] != null ? vars[k] : m); }
function sgCacheKey(){ return "calosport-strength-goals-" + (strengthUser ? strengthUser.id : ""); }
function sgSaveCache(){ try { localStorage.setItem(sgCacheKey(), JSON.stringify(STRENGTH_GOALS)); } catch (e){} }
function sgNewId(){
  if (crypto.randomUUID) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
    (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
}
function sgLoc(){ return window.i18nLang === "en" ? "en-GB" : "fr-FR"; }
function sgW(kg){ // poids affiché, arrondi à 0,5
  const v = Math.round(kgToDisplayWeight(kg) * 2) / 2;
  return v.toLocaleString(sgLoc(), { maximumFractionDigits: 1 });
}
function sgDate(iso){
  const d = iso instanceof Date ? iso : new Date(iso + "T12:00:00");
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
function sgDisplayName(name){ return typeof nameEn === "function" ? nameEn(name) : name; }
function sgToday(){ const d = new Date(); d.setHours(12, 0, 0, 0); return d; }

// ---------- chargement ----------
async function strengthGoalsLoad(user){
  if (!user) return;
  strengthUser = user;
  const token = ++strengthRenderToken;
  try { STRENGTH_GOALS = JSON.parse(localStorage.getItem(sgCacheKey()) || "[]") || []; } catch (e){ STRENGTH_GOALS = []; }
  renderStrengthGoals();
  try {
    const { data, error } = await supabaseClient.from("strength_goals")
      .select("id, exercise_key, exercise_name, target_kg, target_date, start_e1rm, created_at, achieved_at")
      .eq("user_id", user.id).order("created_at", { ascending: true });
    if (error) throw error;
    if (token !== strengthRenderToken) return;
    STRENGTH_GOALS = (data || []).map(g => ({ ...g, target_kg: Number(g.target_kg), start_e1rm: Number(g.start_e1rm) || 0 }));
    sgSaveCache();
  } catch (e){ /* hors ligne : copie locale */ }
  strengthStatsLoaded = false;
  if (STRENGTH_GOALS.length) await strengthLoadStats();
  if (token !== strengthRenderToken) return;
  renderStrengthGoals();
  strengthCheckAchieved();
}

// Meilleur 1RM estimé de chaque séance, par exercice (séries validées hors échauffement)
async function strengthLoadStats(){
  try {
    const rows = await fetchAllWorkSets();
    const byKey = {};
    rows.forEach(r => {
      const ex = r.exercises, w = ex && ex.workouts;
      if (!w) return;
      const key = sgKey(ex.name);
      const e1 = estimated1rm(parseFloat(r.weight_kg), r.reps != null ? parseInt(r.reps) : null);
      if (!key || !(e1 > 0)) return;
      const st = byKey[key] || (byKey[key] = { name: ex.name.trim(), best: 0, byW: {} });
      st.best = Math.max(st.best, e1);
      const date = new Date(w.scheduled_at || w.created_at);
      const s = st.byW[w.id] || (st.byW[w.id] = { date, e1rm: 0 });
      s.e1rm = Math.max(s.e1rm, e1);
    });
    Object.values(byKey).forEach(st => { st.sessions = Object.values(st.byW).sort((a, b) => a.date - b.date); delete st.byW; });
    strengthStats = byKey;
    strengthStatsLoaded = true;
  } catch (e){
    console.error("Objectifs de force", e);
  }
}

// ---------- calculs ----------
// Tendance : pente (kg / jour) de la droite de régression sur les 10 dernières semaines
function strengthTrend(sessions){
  const since = Date.now() - STRENGTH_TREND_DAYS * 86400000;
  const pts = (sessions || []).filter(s => s.date.getTime() >= since);
  if (pts.length < 3) return null;
  const span = (pts[pts.length - 1].date - pts[0].date) / 86400000;
  if (span < 14) return null;
  const xs = pts.map(p => (p.date - pts[0].date) / 86400000), ys = pts.map(p => p.e1rm);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) * (x - mx); });
  return den > 0 ? num / den : null;
}

// État d'un objectif : progression, date prévue, message
function strengthGoalState(g){
  const st = strengthStats[g.exercise_key] || strengthStats[sgKey(g.exercise_name)];
  const current = st ? st.best : 0;
  const start = Math.min(g.start_e1rm || 0, current || g.start_e1rm || 0);
  const target = g.target_kg;
  const achieved = !!g.achieved_at || (current > 0 && current >= target - 0.05);
  const pct = achieved ? 100 : target > start ? Math.max(0, Math.min(99, Math.round((current - start) / (target - start) * 100))) : 0;
  const today = sgToday();
  const due = new Date(g.target_date + "T12:00:00");
  const res = { current, start, pct, achieved, expired: !achieved && due < today, forecast: null, msg: "", cls: "" };
  if (achieved || !strengthStatsLoaded) return res;
  const slope = st ? strengthTrend(st.sessions) : null;
  if (slope == null){
    res.msg = sgT("Pas encore assez de séances récentes pour prévoir une date (3 séances sur au moins 2 semaines).");
    return res;
  }
  if (slope * 7 < 0.1){
    res.msg = sgT("Ton 1RM estimé ne monte plus ces dernières semaines : à ce rythme, la date n'est pas atteignable.");
    res.cls = "late";
    return res;
  }
  const days = Math.ceil((target - current) / slope);
  if (days > 730){
    res.msg = sgT("À ce rythme : plus de 2 ans.");
    res.cls = "late";
    return res;
  }
  const f = new Date(today.getTime() + days * 86400000);
  res.forecast = f;
  const late = Math.round((f - due) / (7 * 86400000));
  if (f <= due){ res.msg = sgT("Date prévue : {x}. Tu es dans les temps 👍", { x: sgDate(f) }); res.cls = "ok"; }
  else if (late <= 1){ res.msg = sgT("Date prévue : {x}. Presque dans les temps.", { x: sgDate(f) }); res.cls = "ok"; }
  else { res.msg = sgT("Date prévue : {x}, {n} semaines après ta date.", { x: sgDate(f), n: late }); res.cls = "late"; }
  return res;
}

// ---------- affichage (carte sur la page Sport) ----------
function renderStrengthGoals(){
  const box = document.getElementById("strength-goals-card");
  if (!box) return;
  const unit = weightUnitLabel();
  const active = STRENGTH_GOALS.filter(g => !g.achieved_at);
  const done = STRENGTH_GOALS.filter(g => g.achieved_at);
  const list = [...active, ...done];
  const items = list.map(g => {
    const s = strengthGoalState(g);
    const name = sgDisplayName(g.exercise_name);
    let foot;
    if (s.achieved) foot = `<div class="sg-msg ok">${escHtml(sgT("🎉 Objectif atteint !"))}</div>`;
    else if (s.expired) foot = `<div class="sg-msg late">${escHtml(sgT("Date dépassée : change la date ou retire l'objectif."))}</div>`;
    else foot = s.msg ? `<div class="sg-msg ${s.cls}">${escHtml(s.msg)}</div>` : "";
    return `<div class="sg-item${s.achieved ? " done" : ""}">
      <div class="sg-head">
        <div class="sg-name"><span class="notranslate" translate="no">${escHtml(name)}</span></div>
        <div class="sg-acts">
          ${s.achieved ? "" : `<button type="button" class="sg-icon" onclick="openStrengthGoalForm('${g.id}')" aria-label="Modifier l'objectif">✏️</button>`}
          <button type="button" class="sg-icon" onclick="removeStrengthGoal('${g.id}')" aria-label="Retirer l'objectif">🗑</button>
        </div>
      </div>
      <div class="sg-line">${escHtml(sgT("{x} d'ici le {y}", { x: sgW(g.target_kg) + " " + unit, y: sgDate(g.target_date) }))}</div>
      <div class="sg-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.pct}"><span style="width:${s.pct}%"></span></div>
      <div class="sg-nums"><span>${escHtml(sgT("1RM estimé : {x}", { x: s.current > 0 ? sgW(s.current) + " " + unit : "—" }))}</span><span>${s.pct} %</span></div>
      ${foot}
    </div>`;
  }).join("");
  box.innerHTML = `<div class="sg-card">
    <div class="sg-title">🎯 Objectifs de force</div>
    ${list.length ? items : `<p class="sg-empty">Fixe-toi un objectif, par exemple 100 kg au développé couché d'ici juin : Calosport suit ton 1RM estimé et te dit quand tu y seras.</p>`}
    ${active.length < STRENGTH_MAX_ACTIVE ? `<button type="button" class="sg-add" onclick="openStrengthGoalForm()">+ Ajouter un objectif</button>` : ""}
  </div>`;
}

// Objectif atteint : on le note une fois (achieved_at) et on félicite
async function strengthCheckAchieved(){
  if (!strengthStatsLoaded) return;
  for (const g of STRENGTH_GOALS){
    if (g.achieved_at) continue;
    const s = strengthGoalState(g);
    if (!s.achieved) continue;
    const now = new Date().toISOString();
    g.achieved_at = now;
    sgSaveCache();
    try { await supabaseClient.from("strength_goals").update({ achieved_at: now }).eq("id", g.id); } catch (e){}
    renderStrengthGoals();
    appAlert(sgT("🎉 Objectif atteint : {x} à {y} ! Bravo.", { x: sgW(g.target_kg) + " " + weightUnitLabel(), y: sgDisplayName(g.exercise_name) }));
  }
}

// ---------- fenêtre d'ajout / modification ----------
async function openStrengthGoalForm(id){
  strengthEditId = id || null;
  const ov = document.getElementById("strength-goal-overlay");
  const sel = document.getElementById("sg-exercise");
  const msg = document.getElementById("sg-form-msg");
  msg.textContent = "";
  ov.classList.add("open");
  if (!strengthStatsLoaded){
    sel.innerHTML = `<option value="">${escHtml(sgT("Chargement…"))}</option>`;
    await strengthLoadStats();
  }
  const goal = strengthEditId ? STRENGTH_GOALS.find(g => g.id === strengthEditId) : null;
  const taken = new Set(STRENGTH_GOALS.filter(g => !g.achieved_at && g !== goal).map(g => g.exercise_key));
  const opts = Object.entries(strengthStats).filter(([k]) => !taken.has(k))
    .sort((a, b) => sgDisplayName(a[1].name).localeCompare(sgDisplayName(b[1].name), "fr"));
  document.getElementById("sg-title").textContent = goal ? sgT("Modifier l'objectif") : sgT("Nouvel objectif de force");
  document.getElementById("sg-unit").textContent = weightUnitLabel();
  if (goal){
    sel.innerHTML = `<option value="${escHtml(goal.exercise_key)}">${escHtml(sgDisplayName(goal.exercise_name))}</option>`;
    sel.disabled = true;
    document.getElementById("sg-target").value = sgW(goal.target_kg).replace(",", ".");
    document.getElementById("sg-date").value = goal.target_date;
  } else {
    sel.disabled = false;
    if (!opts.length){
      sel.innerHTML = `<option value="">—</option>`;
      msg.textContent = sgT("Termine d'abord une séance avec des charges sur l'exercice choisi : l'objectif part de ton 1RM estimé.");
      document.getElementById("sg-target").value = "";
    } else {
      sel.innerHTML = opts.map(([k, st]) => `<option value="${escHtml(k)}">${escHtml(sgDisplayName(st.name))}</option>`).join("");
    }
    const d = sgToday(); d.setDate(d.getDate() + 56);
    document.getElementById("sg-date").value = localISODate(d);
    strengthFormExercise(true);
  }
  document.getElementById("sg-date").min = localISODate(new Date(Date.now() + 86400000));
  document.getElementById("sg-date").max = localISODate(new Date(Date.now() + 730 * 86400000));
  strengthFormHint();
}
function closeStrengthGoalForm(){ document.getElementById("strength-goal-overlay").classList.remove("open"); }

// Exercice choisi : 1RM actuel affiché, cible proposée à +10 % (arrondie à 2,5)
function strengthFormExercise(prefill){
  const st = strengthStats[document.getElementById("sg-exercise").value];
  if (st && prefill !== false){
    document.getElementById("sg-target").value = Math.ceil(kgToDisplayWeight(st.best) * 1.1 / 2.5) * 2.5;
  }
  strengthFormHint();
}

function strengthFormValues(){
  const key = document.getElementById("sg-exercise").value;
  const st = strengthStats[key];
  const raw = parseFloat(String(document.getElementById("sg-target").value).replace(",", "."));
  const targetKg = isFinite(raw) && raw > 0 ? displayWeightToKg(raw) : 0;
  const date = document.getElementById("sg-date").value;
  return { key, st, targetKg, date };
}

// Aide sous le formulaire : 1RM actuel et rythme nécessaire (réaliste ou ambitieux)
function strengthFormHint(){
  const hint = document.getElementById("sg-hint");
  const { st, targetKg, date } = strengthFormValues();
  if (!st){ hint.textContent = ""; return; }
  const unit = weightUnitLabel();
  let txt = sgT("Ton 1RM estimé actuel : {x}.", { x: sgW(st.best) + " " + unit });
  const weeks = date ? (new Date(date + "T12:00:00") - sgToday()) / (7 * 86400000) : 0;
  if (targetKg > st.best && weeks >= 1){
    const perWeek = ((targetKg / st.best) - 1) / weeks * 100;
    const p = (Math.round(perWeek * 10) / 10).toLocaleString(sgLoc());
    txt += " " + (perWeek > 1.5
      ? sgT("Il faudrait +{x} % par semaine : objectif ambitieux (on progresse en général de 0,5 à 1,5 % par semaine, plus au début).", { x: p })
      : sgT("Il faudrait +{x} % par semaine : objectif réaliste.", { x: p }));
  }
  hint.textContent = txt;
}

async function submitStrengthGoal(e){
  e.preventDefault();
  const msg = document.getElementById("sg-form-msg");
  const { key, st, targetKg, date } = strengthFormValues();
  const goal = strengthEditId ? STRENGTH_GOALS.find(g => g.id === strengthEditId) : null;
  if (!goal && !st){ msg.textContent = sgT("Choisis un exercice."); return; }
  const best = st ? st.best : 0;
  if (!(targetKg > 0)){ msg.textContent = sgT("Indique la charge visée."); return; }
  if (best > 0 && targetKg <= best + 0.05){ msg.textContent = sgT("La charge visée doit dépasser ton 1RM estimé actuel."); return; }
  if (targetKg > 500 || (best > 0 && targetKg > best * 2)){ msg.textContent = sgT("Charge visée trop élevée : vise au plus le double de ton 1RM estimé actuel."); return; }
  const today = localISODate(new Date());
  const maxDate = localISODate(new Date(Date.now() + 730 * 86400000));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= today || date > maxDate){ msg.textContent = sgT("Choisis une date entre demain et dans 2 ans."); return; }
  const target_kg = Math.round(targetKg * 100) / 100;
  try {
    if (goal){
      const { error } = await supabaseClient.from("strength_goals").update({ target_kg, target_date: date }).eq("id", goal.id);
      if (error) throw error;
      goal.target_kg = target_kg; goal.target_date = date;
    } else {
      if (STRENGTH_GOALS.filter(g => !g.achieved_at).length >= STRENGTH_MAX_ACTIVE){ msg.textContent = sgT("5 objectifs en cours au maximum."); return; }
      const row = {
        id: sgNewId(), user_id: strengthUser.id, exercise_key: key.slice(0, 120), exercise_name: st.name.slice(0, 120),
        target_kg, target_date: date, start_e1rm: Math.round(best * 100) / 100, created_at: new Date().toISOString(), achieved_at: null,
      };
      const { error } = await supabaseClient.from("strength_goals").insert(row);
      if (error) throw error;
      delete row.user_id;
      STRENGTH_GOALS.push(row);
    }
  } catch (err){
    console.error("Objectif de force", err);
    msg.textContent = sgT("L'objectif n'a pas pu être enregistré. Réessaie.");
    return;
  }
  sgSaveCache();
  closeStrengthGoalForm();
  renderStrengthGoals();
}

async function removeStrengthGoal(id){
  const g = STRENGTH_GOALS.find(x => x.id === id);
  if (!g) return;
  if (!(await appConfirm(sgT("Retirer cet objectif ?")))) return;
  try {
    const { error } = await supabaseClient.from("strength_goals").delete().eq("id", id);
    if (error) throw error;
  } catch (e){
    appAlert("L'objectif n'a pas pu être retiré. Réessaie.");
    return;
  }
  STRENGTH_GOALS = STRENGTH_GOALS.filter(x => x.id !== id);
  sgSaveCache();
  renderStrengthGoals();
}

(function(){
  const ov = document.getElementById("strength-goal-overlay");
  if (!ov) return;
  ov.addEventListener("click", e => { if (e.target === ov) closeStrengthGoalForm(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && ov.classList.contains("open")) closeStrengthGoalForm(); });
})();
