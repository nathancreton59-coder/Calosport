// Calosport — page Sport : historique par exercice (dernière fois, 1RM estimé, volume, intensité).

// ---------- historique par exercice ----------
// Pour un exercice donné (reconnu par son nom), regroupe toutes les séries validées par séance :
// 1RM estimé, volume, intensité, détail des séries. Affiché dans le formulaire de séance,
// pendant la séance et dans le détail d'une séance.
const exoHistoryCache = {};   // nom normalisé -> Promise<séances[]> (la plus récente en premier)
const EXO_HISTORY_PAGE = 8;
let exoHistoryShown = EXO_HISTORY_PAGE;
let exoHistoryCurrent = null; // { name, sessions }

function histEsc(s){
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function histWeight(kg){
  return (Math.round(kgToDisplayWeight(kg) * 10) / 10).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
}

// Cardio : allure (min/km) et vitesse moyenne, ex. « Allure 5:30 /km · 10,9 km/h »
function paceText(km, sec){
  if (!km || !sec || km <= 0 || sec <= 0) return "";
  const pace = sec / km;
  const m = Math.floor(pace / 60), ss = Math.round(pace % 60);
  const mm = ss === 60 ? m + 1 : m, s2 = ss === 60 ? 0 : ss;
  return `Allure ${mm}:${String(s2).padStart(2, "0")} /km · ${(km / (sec / 3600)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km/h`;
}
function cardioSetText(km, sec){
  const parts = [];
  if (sec) parts.push(`${Math.round(sec / 60 * 10) / 10} min`.replace(".", ","));
  if (km) parts.push(`${Number(km).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} km`);
  return parts.join(" · ");
}

// Formule de Brzycki ; au-delà de 15 reps l'estimation n'a plus de sens, on plafonne.
function estimated1rm(kg, reps){
  if (!kg || !reps || kg <= 0 || reps <= 0) return 0;
  return kg * 36 / (37 - Math.min(reps, 15));
}

function loadExerciseHistory(name){
  const key = normalizeExoName(name);
  if (!key || !currentUser) return Promise.resolve([]);
  if (!exoHistoryCache[key]){
    exoHistoryCache[key] = fetchExerciseHistory(name).catch(err => {
      console.error("Historique exercice", err);
      delete exoHistoryCache[key];
      return [];
    });
  }
  return exoHistoryCache[key];
}

async function fetchExerciseHistory(name){
  const pattern = name.trim().replace(/[\\%_]/g, m => "\\" + m);
  const { data, error } = await supabaseClient
    .from("workout_sets")
    .select("set_number, weight_kg, reps, rpe, exercises!inner(id, name, position, workouts!inner(id, name, user_id, scheduled_at, created_at))")
    .eq("exercises.workouts.user_id", currentUser.id)
    .ilike("exercises.name", pattern)
    .eq("completed", true).eq("is_warmup", false);
  if (error) throw error;

  const byWorkout = {};
  (data || []).forEach(s => {
    const ex = s.exercises, w = ex && ex.workouts;
    if (!w || (s.weight_kg == null && s.reps == null)) return;
    if (!byWorkout[w.id]){
      byWorkout[w.id] = { workoutId: w.id, workoutName: w.name || "", date: new Date(w.scheduled_at || w.created_at), sets: [] };
    }
    byWorkout[w.id].sets.push({
      pos: ex.position || 0, n: s.set_number || 0,
      kg: s.weight_kg != null ? parseFloat(s.weight_kg) : null,
      reps: s.reps != null ? parseInt(s.reps) : null,
      rpe: s.rpe != null ? Number(s.rpe) : null
    });
  });

  const sessions = Object.values(byWorkout).sort((a, b) => a.date - b.date);
  let best = 0;
  sessions.forEach(se => {
    se.sets.sort((a, b) => a.pos - b.pos || a.n - b.n);
    se.volume = se.sets.reduce((t, s) => t + (s.kg && s.reps ? s.kg * s.reps : 0), 0);
    se.e1rm = Math.max(0, ...se.sets.map(s => estimated1rm(s.kg, s.reps)));
    se.topKg = Math.max(0, ...se.sets.map(s => s.kg || 0));
    se.isRecord = best > 0 && se.e1rm > best + 0.05;

    const rpes = se.sets.map(s => s.rpe).filter(v => v != null);
    if (rpes.length){
      const avg = rpes.reduce((t, v) => t + v, 0) / rpes.length;
      se.intensity = avg >= 9 ? "Très difficile" : avg >= 8 ? "Difficile" : avg >= 7 ? "Modérée" : "Facile";
      se.intensityClass = avg >= 8 ? "hard" : avg >= 7 ? "mid" : "easy";
    } else if (best > 0 && se.e1rm > 0){
      // Pas de RPE saisi : on compare la meilleure série du jour à ton meilleur niveau d'avant
      const ratio = se.e1rm / best;
      se.intensity = ratio >= 0.95 ? "Difficile" : ratio >= 0.85 ? "Modérée" : "Facile";
      se.intensityClass = ratio >= 0.95 ? "hard" : ratio >= 0.85 ? "mid" : "easy";
      se.intensityEstimated = true;
    } else {
      se.intensity = "—"; se.intensityClass = "";
    }
    best = Math.max(best, se.e1rm);
  });
  return sessions.reverse();
}

function histShortDate(d){
  const opts = { day: "numeric", month: "short" };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
  return d.toLocaleDateString("fr-FR", opts);
}

// "60 × 12 · 70 × 6 · 70 × 8 kg"
function histSetsSummary(se){
  const unit = weightUnitLabel();
  const parts = se.sets.map(s => s.kg != null ? `${histWeight(s.kg)} × ${s.reps ?? "?"}` : `${s.reps} reps`);
  return parts.join(" · ") + (se.sets.some(s => s.kg != null) ? " " + unit : "");
}

function exoRowName(row){
  const sel = row.querySelector(".exo-select");
  if (!sel || !sel.value) return "";
  if (sel.value === "__custom__") return (row.querySelector(".exo-custom-input").value || "").trim();
  const found = EXERCISE_LIBRARY.find(e => e.id === sel.value);
  return found ? found.name : "";
}

// Formulaire de séance : sous chaque exercice choisi, rappel de la dernière fois
function refreshExoLastLines(){
  const editingId = (document.getElementById("w-id") || {}).value || null;
  document.querySelectorAll("#exo-rows .exo-row").forEach(row => {
    const el = row.querySelector(".exo-last");
    if (!el) return;
    const name = exoRowName(row);
    if (el.dataset.name === name) return;
    el.dataset.name = name;
    if (!name){ el.style.display = "none"; el.innerHTML = ""; return; }
    el.style.display = "block";
    el.textContent = "Recherche de ta dernière séance…";
    loadExerciseHistory(name).then(sessions => {
      if (el.dataset.name !== name) return;
      const past = sessions.filter(s => s.workoutId !== editingId);
      if (!past.length){
        el.innerHTML = "Jamais fait jusqu'ici : l'historique apparaîtra après ta première séance.";
        return;
      }
      const filled = applyProgressionToRow(row, past, name);
      el.innerHTML = `Dernière fois (${histShortDate(past[0].date)}) : <b>${histSetsSummary(past[0])}</b>
        ${filled ? `<span class="prog-hint">↗ Séries proposées pour progresser : ${escHtml(filled)}</span>` : ""}
        <span class="more">Historique (${past.length}) ›</span>`;
    });
  });
}

// Pendant la séance : carte "Dernière fois" sous le nom de l'exercice
function liveLastHtml(exo){
  const last = live && live.lastByName ? live.lastByName[exo.name] : null;
  const attr = `type="button" class="live-last btn-reset" data-name="${histEsc(exo.name)}" onclick="openExerciseHistory(this.dataset.name)"`;
  if (!last) return `<button ${attr}>Première fois sur cet exercice : pas encore d'historique.</button>`;
  const prefill = !exo.prefilled ? ""
    : `<span class="prefill">${live.workout.is_deload ? "Charges pré-remplies à 60 % de cette séance (semaine de décharge)." : "Charges pré-remplies à partir de cette séance."}</span>`;
  return `<button ${attr}>Dernière fois (${histShortDate(last.date)}) : <b>${histSetsSummary(last)}</b>
    ${prefill}<span class="more">Voir tout l'historique ›</span></button>`;
}

async function openExerciseHistory(name){
  if (!name) return;
  const overlay = document.getElementById("exo-history-overlay");
  const body = document.getElementById("exo-history-body");
  document.getElementById("exo-history-title").textContent = name;
  body.innerHTML = `<div class="detail-empty">Chargement…</div>`;
  overlay.classList.add("open");
  const sessions = await loadExerciseHistory(name);
  exoHistoryCurrent = { name, sessions };
  exoHistoryShown = EXO_HISTORY_PAGE;
  renderExerciseHistory();
}

function closeExerciseHistory(){
  document.getElementById("exo-history-overlay").classList.remove("open");
}

function showMoreExerciseHistory(){
  exoHistoryShown += 20;
  renderExerciseHistory();
}

function exoHistoryChart(sessions){
  const pts = sessions.filter(s => s.e1rm > 0).slice().reverse(); // de la plus ancienne à la plus récente
  if (pts.length < 2) return "";
  const vals = pts.map(s => kgToDisplayWeight(s.e1rm));
  const min = Math.min(...vals), max = Math.max(...vals);
  const W = 300, H = 64, pad = 6;
  const x = i => pad + (i * (W - 2 * pad)) / (pts.length - 1);
  const y = v => max === min ? H / 2 : H - pad - ((v - min) / (max - min)) * (H - 2 * pad);
  const line = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const lastX = x(vals.length - 1), lastY = y(vals[vals.length - 1]);
  return `<div class="eh-chart">
    <div class="k"><span>1RM estimé au fil des séances</span><span>${Math.round(min)} → ${Math.round(max)} ${weightUnitLabel()}</span></div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <path d="${line}" fill="none" stroke="${themeColor('lime')}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3" fill="${themeColor('lime')}"/>
    </svg>
  </div>`;
}

function renderExerciseHistory(){
  const body = document.getElementById("exo-history-body");
  if (!exoHistoryCurrent) return;
  const sessions = exoHistoryCurrent.sessions;
  const unit = weightUnitLabel();

  if (!sessions.length){
    body.innerHTML = `<div class="detail-empty">Aucune série validée pour cet exercice pour l'instant.<br>
      L'historique se remplit dès que tu valides des séries pendant une séance.</div>`;
    return;
  }

  const best1rm = Math.max(...sessions.map(s => s.e1rm));
  const bestKg = Math.max(...sessions.map(s => s.topKg));
  let html = `<div class="eh-sub">${sessions.length} séance${sessions.length > 1 ? "s" : ""} enregistrée${sessions.length > 1 ? "s" : ""}</div>
    <div class="eh-top">
      <div class="item"><div class="v">${sessions.length}</div><div class="k">Séances</div></div>
      <div class="item"><div class="v">${best1rm > 0 ? Math.round(kgToDisplayWeight(best1rm)) + " " + unit : "—"}</div><div class="k">Meilleur 1RM estimé</div></div>
      <div class="item"><div class="v">${bestKg > 0 ? histWeight(bestKg) + " " + unit : "—"}</div><div class="k">Charge max</div></div>
    </div>
    ${exoHistoryChart(sessions)}`;

  let hasEstimate = false;
  sessions.slice(0, exoHistoryShown).forEach(se => {
    if (se.intensityEstimated) hasEstimate = true;
    const dateTxt = se.date.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
    html += `<div class="eh-card">
      <div class="eh-date">${dateTxt}</div>
      ${se.workoutName ? `<div class="eh-wname">${histEsc(se.workoutName)}</div>` : ""}
      ${se.isRecord ? '<div class="eh-record">Record</div>' : ""}
      <div class="eh-stats">
        <div><div class="v gold">${se.e1rm > 0 ? Math.round(kgToDisplayWeight(se.e1rm)) + " " + unit : "—"}</div><div class="k">1RM estimé</div></div>
        <div><div class="v">${se.volume > 0 ? Math.round(kgToDisplayWeight(se.volume)).toLocaleString("fr-FR") + " " + unit : "—"}</div><div class="k">Volume</div></div>
        <div><div class="v ${se.intensityClass}">${se.intensity}${se.intensityEstimated ? "*" : ""}</div><div class="k">Intensité</div></div>
      </div>
      <div class="eh-row head"><div>Série</div><div>Répétitions</div><div>Poids</div></div>
      ${se.sets.map((s, i) => `<div class="eh-row">
        <div class="muted">${i + 1}</div>
        <div>${s.reps ?? "—"}</div>
        <div>${s.kg != null ? histWeight(s.kg) + " " + unit : '<span class="muted">Poids du corps</span>'}</div>
      </div>`).join("")}
    </div>`;
  });

  const remaining = sessions.length - exoHistoryShown;
  if (remaining > 0){
    html += `<button type="button" class="eh-more" onclick="showMoreExerciseHistory()">Afficher les séances plus anciennes (${remaining})</button>`;
  }
  html += `<div class="eh-note">1RM estimé : charge maximale théorique sur une répétition, calculée à partir de ta meilleure série (formule de Brzycki).
    « Record » : la séance a battu ton meilleur 1RM estimé d'avant.
    ${hasEstimate ? "<br>* Intensité estimée en comparant la séance à ton meilleur niveau d'avant, faute de RPE saisi. Renseigne le RPE pendant la séance pour une intensité basée sur ton ressenti." : ""}</div>`;
  body.innerHTML = html;
}

// Formulaire de séance : si les séries de cet exercice sont encore vides, on les remplit avec la progression.
// Des séries déjà saisies (ou une séance qu'on modifie) ne sont jamais écrasées. Renvoie le résumé affiché.
function applyProgressionToRow(row, past, name){
  if (typeof plannedSetsByRow === "undefined") return "";
  const plan = plannedSetsByRow[row.id];
  if (!plan) return "";
  const empty = !plan.working.some(st => st.reps !== "" || st.weight !== "");
  // Séance dupliquée : les séries recopiées de la dernière fois sont remplacées par la progression
  const editing = !!((document.getElementById("w-id") || {}).value);
  const copied = !editing && !plan.working.some(st => st.noRestBefore)
    && setsCopyLastSession(plan.working.map(st => ({ reps: st.reps, kg: st.weight })), past[0]);
  if (!empty && !copied) return "";
  const p = computeProgression(past, muscleOfExercise(name));
  if (!p || !p.sets.length) return "";
  plan.working = p.sets.map(x => ({ reps: x.reps, weight: x.kg > 0 ? x.kg : "", noRestBefore: false }));
  renderPlannedSetRows(row.id, false);
  updateExoSummary(row.id);
  const unit = weightUnitLabel();
  return p.sets.map(x => x.kg > 0 ? `${histWeight(x.kg)} × ${x.reps}` : `${x.reps} reps`).join(" · ")
    + (p.sets.some(x => x.kg > 0) ? ` ${unit}` : "") + (p.type === "down" ? " (charge allégée)" : "");
}

// ---------- progression automatique (reps puis poids) ----------
// Règle choisie par Nathan (déc. 2026) :
// - on vise une fourchette de reps (8-12 par défaut) ; tant que toutes les séries n'atteignent pas le haut :
//   même poids, +1 rep ; quand c'est atteint : poids augmenté et retour au bas de la fourchette ;
// - hausse : +2,5 kg (barre, grosses machines), +1 kg (haltères, petits muscles) ;
// - séance ratée (moins de reps qu'avant au même poids) : même poids ; ratée 2 fois de suite : environ -10 %.
const SMALL_MUSCLES = ["biceps", "triceps", "épaules", "epaules", "avant-bras", "abdominaux", "mollets"];

function progressionStepKg(kg, muscle){
  const small = SMALL_MUSCLES.some(m => (muscle || "").toLowerCase().includes(m));
  if (kg < 5) return 0.5;
  if (small || kg < 20) return 1;
  return 2.5;
}

function repRange(reps){
  if (reps <= 6) return [4, 6];
  if (reps >= 13) return [12, 15];
  return [8, 12];
}

// Séries de travail d'une séance : celles faites à la charge la plus lourde
function workSets(se){
  const sets = se.sets.filter(s => s.reps > 0);
  if (!sets.length) return [];
  const top = Math.max(0, ...sets.map(s => s.kg || 0));
  return sets.filter(s => Math.abs((s.kg || 0) - top) < 0.01);
}

// sessions : historique de l'exercice, la plus récente en premier. Renvoie null si jamais fait.
function computeProgression(sessions, muscle){
  const p = computeProgressionCore(sessions, muscle);
  if (p) p.sets = progressionSetTargets(sessions, muscle, p);
  return p;
}

// Objectif série par série, d'après TOUTES les séries de la dernière séance (pas seulement les plus lourdes) :
// une série en pyramide 66 × 12 · 72 × 12 · 79 × 10 · 79 × 8 devient 68,5 × 8 · 74,5 × 8 · 79 × 11 · 79 × 9.
// Même règle que pour les séries lourdes : +1 rep jusqu'au haut de la fourchette, puis + poids et retour en bas.
function progressionSetTargets(sessions, muscle, p){
  const sets = sessions[0].sets.filter(x => x.reps > 0);
  if (!sets.length) return [];
  const [low, high] = repRange(Math.max(...sets.map(x => x.reps)));
  const prev = sessions[1] ? sessions[1].sets.filter(x => x.reps > 0) : [];
  return sets.map((x, i) => {
    const kg = x.kg || 0;
    if (p.type === "down" && kg > 0) return { kg: Math.max(0.5, Math.round(kg * 0.9 * 2) / 2), reps: low };
    if (p.type === "keep"){
      const ref = prev[Math.min(i, prev.length - 1)];
      return { kg, reps: ref && Math.abs((ref.kg || 0) - kg) < 0.01 ? Math.max(x.reps, ref.reps) : x.reps };
    }
    if (x.reps >= high){
      return kg > 0 ? { kg: kg + progressionStepKg(kg, muscle), reps: low } : { kg: 0, reps: high + 1 };
    }
    return { kg, reps: Math.min(high, x.reps + 1) };
  });
}

// Vrai si les séries prévues sont exactement celles de la dernière séance (séance dupliquée ou refaite) :
// dans ce cas on peut les remplacer par la progression sans écraser un choix de l'utilisateur.
function setsCopyLastSession(planned, lastSession){
  const last = lastSession.sets.filter(x => x.reps > 0);
  if (!planned.length || planned.length !== last.length) return false;
  return planned.every((st, i) => Number(st.reps) === last[i].reps
    && Math.abs((parseFloat(st.kg) || 0) - (last[i].kg || 0)) < 0.01);
}

function computeProgressionCore(sessions, muscle){
  if (!sessions || !sessions.length) return null;
  const last = workSets(sessions[0]);
  if (!last.length) return null;
  const kg = last[0].kg || 0;
  const reps = last.map(s => s.reps);
  const [low, high] = repRange(Math.max(...reps));
  const nSets = Math.max(last.length, 1);
  const total = r => r.reduce((t, v) => t + v, 0);

  // Combien de séances ratées d'affilée (moins de reps au total qu'à la séance d'avant, au même poids)
  let fails = 0;
  for (let i = 0; i < sessions.length - 1 && i < 2; i++){
    const a = workSets(sessions[i]), b = workSets(sessions[i + 1]);
    if (!a.length || !b.length || Math.abs((a[0].kg || 0) - (b[0].kg || 0)) > 0.01) break;
    if (total(a.map(s => s.reps)) < total(b.map(s => s.reps))) fails++; else break;
  }
  const unit = weightUnitLabel();
  const load = kg > 0 ? `à ${histWeight(kg)} ${unit}` : "au poids du corps";

  if (kg > 0 && fails >= 2){
    const down = Math.max(0.5, Math.round(kg * 0.9 * 2) / 2);
    return { type: "down", kg: down, reps: Array(nSets).fill(low), topKg: kg,
      text: `2 séances de suite en dessous de la précédente ${load} : on redescend un peu pour repartir.` };
  }
  if (fails === 1){
    const prev = workSets(sessions[1]).map(s => s.reps);
    const target = reps.map((r, i) => Math.max(r, prev[Math.min(i, prev.length - 1)] || r));
    return { type: "keep", kg, reps: target, topKg: kg,
      text: `un peu moins de reps que la fois d'avant ${load} : même poids, vise ${target.join(", ")} reps.` };
  }
  if (reps.every(r => r >= high)){
    if (kg > 0){
      const step = progressionStepKg(kg, muscle);
      return { type: "up", kg: kg + step, step, reps: Array(nSets).fill(low), topKg: kg,
        text: `${high} reps atteintes sur toutes les séries ${load} : on monte et on repart à ${low} reps.` };
    }
    return { type: "reps", kg: 0, reps: Array(nSets).fill(high + 1), topKg: 0,
      text: `${high} reps atteintes partout : vise ${high + 1} reps (ou ajoute du lest).` };
  }
  const target = reps.map(r => Math.min(high, Math.max(r + 1, low)));
  return { type: "reps", kg, reps: target, topKg: kg,
    text: `dernière fois : ${reps.join(", ")} reps ${load}. ${kg > 0 ? "Même poids, " : ""}+1 rep par série (objectif ${high}).` };
}

// Muscle d'un exercice d'après la bibliothèque (pour choisir la hausse de poids)
function muscleOfExercise(name){
  const key = (name || "").trim().toLowerCase();
  const ex = (typeof EXERCISE_LIBRARY !== "undefined" ? EXERCISE_LIBRARY : []).find(e => (e.name || "").trim().toLowerCase() === key);
  return ex ? ex.muscle_group : "";
}

// ---------- Mes records : meilleure charge, 1RM estimé et meilleur volume par exercice ----------
async function fetchAllWorkSets(){
  const rows = [];
  for (let from = 0; ; from += 1000){
    const { data, error } = await supabaseClient
      .from("workout_sets")
      .select("weight_kg, reps, exercises!inner(name, workouts!inner(id, user_id, scheduled_at, created_at))")
      .eq("exercises.workouts.user_id", currentUser.id)
      .eq("completed", true).eq("is_warmup", false)
      .not("weight_kg", "is", null).gt("weight_kg", 0)
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

function computeRecords(rows){
  const byName = {};
  rows.forEach(r => {
    const ex = r.exercises, w = ex && ex.workouts;
    if (!w) return;
    const key = normalizeExoName(ex.name);
    if (!key) return;
    const kg = parseFloat(r.weight_kg), reps = r.reps != null ? parseInt(r.reps) : null;
    const date = new Date(w.scheduled_at || w.created_at);
    const rec = byName[key] || (byName[key] = { name: ex.name.trim(), kg: 0, kgReps: null, kgDate: null, e1rm: 0, e1rmSet: null, e1rmDate: null, vols: {}, last: date });
    if (kg > rec.kg || (kg === rec.kg && (reps || 0) > (rec.kgReps || 0))){ rec.kg = kg; rec.kgReps = reps; rec.kgDate = date; }
    const e1 = estimated1rm(kg, reps);
    if (e1 > rec.e1rm){ rec.e1rm = e1; rec.e1rmSet = { kg, reps }; rec.e1rmDate = date; }
    if (reps){
      const v = rec.vols[w.id] || (rec.vols[w.id] = { v: 0, date });
      v.v += kg * reps;
    }
    if (date > rec.last) rec.last = date;
  });
  return Object.values(byName).map(rec => {
    const best = Object.values(rec.vols).sort((a, b) => b.v - a.v)[0];
    rec.volume = best ? best.v : 0; rec.volumeDate = best ? best.date : null;
    rec.lastRecord = new Date(Math.max(rec.kgDate || 0, rec.e1rmDate || 0, rec.volumeDate || 0));
    delete rec.vols;
    return rec;
  }).sort((a, b) => b.lastRecord - a.lastRecord);
}

let recordsList = [];
async function openRecords(){
  const overlay = document.getElementById("records-overlay");
  const body = document.getElementById("records-body");
  body.innerHTML = `<div class="detail-empty">Chargement…</div>`;
  overlay.classList.add("open");
  try {
    recordsList = computeRecords(await fetchAllWorkSets());
  } catch (e){
    console.error("Records", e);
    body.innerHTML = `<div class="detail-empty">Impossible de charger tes records. Vérifie ta connexion.</div>`;
    return;
  }
  document.getElementById("records-search").value = "";
  renderRecords();
}

function closeRecords(){
  document.getElementById("records-overlay").classList.remove("open");
}

function renderRecords(){
  const body = document.getElementById("records-body");
  if (!recordsList.length){
    body.innerHTML = `<div class="detail-empty">Pas encore de record : termine une séance avec des charges pour les voir apparaître ici.</div>`;
    return;
  }
  const q = normalizeExoName(document.getElementById("records-search").value || "");
  const list = q ? recordsList.filter(r => normalizeExoName(r.name).includes(q)) : recordsList;
  const unit = weightUnitLabel();
  const recent = Date.now() - 14 * 86400000;
  body.innerHTML = list.length ? list.map(r => `
    <button type="button" class="rec-card btn-reset" onclick="openExerciseHistory(this.dataset.name)" data-name="${histEsc(r.name)}">
      <div class="rec-head"><span class="rec-name">${histEsc(r.name)}</span>${r.lastRecord >= recent ? '<span class="eh-record">Récent</span>' : ""}</div>
      <div class="eh-stats">
        <div class="item"><div class="v">${histWeight(r.kg)} ${unit}</div><div class="k">Charge max<br>${r.kgReps ? `× ${r.kgReps} · ` : ""}${histShortDate(r.kgDate)}</div></div>
        <div class="item"><div class="v gold">${r.e1rm > 0 ? Math.round(kgToDisplayWeight(r.e1rm)) + " " + unit : "—"}</div><div class="k">1RM estimé${r.e1rmSet ? `<br>${histWeight(r.e1rmSet.kg)} × ${r.e1rmSet.reps}` : ""}</div></div>
        <div class="item"><div class="v">${r.volume > 0 ? Math.round(kgToDisplayWeight(r.volume)).toLocaleString("fr-FR") + " " + unit : "—"}</div><div class="k">Volume max<br>${r.volumeDate ? histShortDate(r.volumeDate) : ""}</div></div>
      </div>
    </button>`).join("") : `<div class="detail-empty">Aucun exercice ne correspond.</div>`;
}
