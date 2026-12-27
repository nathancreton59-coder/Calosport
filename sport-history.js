// Calosport — page Sport : historique par exercice (dernière fois, 1RM estimé, volume, intensité).

// ---------- historique par exercice ----------
// Pour un exercice donné (reconnu par son nom), regroupe toutes les séries validées par séance :
// 1RM estimé, volume, intensité, détail des séries. Affiché dans le formulaire de séance,
// pendant la séance et dans le détail d'une séance.
const exoHistoryCache = Object.create(null);   // nom normalisé -> Promise<séances[]> (la plus récente en premier)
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
    .select("set_number, weight_kg, reps, rpe, exercises!inner(id, name, position, workouts!inner(id, name, user_id, scheduled_at, created_at, is_deload))")
    .eq("exercises.workouts.user_id", currentUser.id)
    .ilike("exercises.name", pattern)
    .eq("completed", true).eq("is_warmup", false);
  if (error) throw error;
  return exoSessionsFromRows(data);
}

// Séries d'un même exercice regroupées par séance, la plus récente en premier
function exoSessionsFromRows(data){
  const byWorkout = {};
  (data || []).forEach(s => {
    const ex = s.exercises, w = ex && ex.workouts;
    if (!w || (s.weight_kg == null && s.reps == null)) return;
    if (!byWorkout[w.id]){
      byWorkout[w.id] = { workoutId: w.id, workoutName: w.name || "", date: new Date(w.scheduled_at || w.created_at), sets: [], deload: !!w.is_deload
        // séance allégée pour cause de forme basse (readiness.js) : ne sert pas de modèle non plus
        || (typeof readinessLightIds !== "undefined" && readinessLightIds.has(w.id)) };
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
        ${filled && plusLocked("progression") && !(document.getElementById("w-deload") || {}).checked ? `<span class="prog-hint">${escHtml(t("Séries de la dernière fois reprises."))}</span>` : filled ? `<span class="prog-hint">${(document.getElementById("w-deload") || {}).checked ? "🔵 Séries allégées (semaine de décharge) :" : "↗ Séries proposées pour progresser :"} ${escHtml(filled)}</span>` : ""}
        <span class="more">Historique (${past.length}) ›</span>`;
    });
  });
}

// Pendant la séance : carte "Dernière fois" sous le nom de l'exercice
function liveLastHtml(exo){
  const last = live && live.lastByName ? live.lastByName[exo.name] : null;
  const attr = `type="button" class="live-last btn-reset" data-name="${histEsc(exo.name)}" onclick="openExerciseHistory(this.dataset.name)"`;
  if (!last) return `<button ${attr}>Première fois sur cet exercice : ${plusLocked("progression") ? "note tes séries, tu les retrouveras ici la prochaine fois." : "note tes séries, une progression te sera proposée la prochaine fois."}</button>`;
  const prefill = exo.lightened ? `<span class="prefill">${exo.lightened === "sets" ? "Forme basse : 1 série de moins aujourd'hui." : "Forme basse : charges allégées de 10 % aujourd'hui."}</span>`
    : !exo.prefilled ? ""
    : `<span class="prefill">${live.workout.is_deload ? "Séries allégées pour la semaine de décharge." : "Charges pré-remplies à partir de cette séance."}</span>`;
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
  const points = pts.map((s, i) => ({ label: s.date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }), at: s.date, value: vals[i] }));
  return `<div class="eh-chart">
    <div class="k"><span>1RM estimé au fil des séances</span><span>${Math.round(Math.min(...vals))} → ${Math.round(Math.max(...vals))} ${weightUnitLabel()}</span></div>
    ${lineChartSvg(points, themeColor("lime"), [], { unit: weightUnitLabel(), height: 170 })}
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
  // Séries remplies par nous et pas retouchées (ex. on coche ensuite « semaine de décharge ») : on peut les refaire
  const sig = JSON.stringify(plan.working.map(st => [st.reps, st.weight]));
  const auto = row.dataset.autoSets === sig;
  if (!empty && !copied && !auto) return "";
  const deload = !!((document.getElementById("w-deload") || {}).checked);
  const planned = auto && row.dataset.autoPlanned ? Number(row.dataset.autoPlanned) : plan.working.length;
  const p = deload ? deloadProposal(past, planned, name) : computeProgression(past, muscleOfExercise(name), planned, name);
  if (!p || !p.sets.length) return "";
  plan.working = p.sets.map(x => ({ reps: x.reps, weight: x.kg > 0 ? x.kg : "", noRestBefore: false }));
  row.dataset.autoSets = JSON.stringify(plan.working.map(st => [st.reps, st.weight]));
  row.dataset.autoPlanned = String(planned);
  renderPlannedSetRows(row.id, false);
  updateExoSummary(row.id);
  return progressionSummary(p);
}

// ---------- progression automatique : séries égales + total de reps à battre ----------
// Règle choisie par Nathan (déc. 2026) : on raisonne sur l'exercice entier, pas série par série.
// - toutes les séries efficaces à la même charge : la plus lourde de la dernière séance ;
// - un objectif de reps au total, un peu au-dessus de ce qui a été fait à cette charge ;
// - quand toutes les séries atteignent le haut de la fourchette (12 par défaut) : charge augmentée
//   (+2,5 kg, ou +1 kg haltères / petits muscles) et retour au bas de la fourchette (8) ;
// - séance ratée (moins de reps qu'avant à la même charge) : même objectif ; ratée 2 fois de suite : environ -10 %.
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

// Séries efficaces d'une séance (reps notées), et celles faites à la charge la plus lourde
function effSets(se){ return se.sets.filter(s => s.reps > 0); }
function workSets(se){
  const sets = effSets(se);
  if (!sets.length) return [];
  const top = Math.max(0, ...sets.map(s => s.kg || 0));
  return sets.filter(s => Math.abs((s.kg || 0) - top) < 0.01);
}
const sumReps = arr => arr.reduce((t, s) => t + s.reps, 0);

// Répartit un total de reps sur n séries, les premières un peu plus chargées (ex. 37 sur 4 → 10 · 9 · 9 · 9)
function spreadReps(total, n, high){
  const base = Math.floor(total / n), extra = total - base * n;
  return Array.from({ length: n }, (_, i) => Math.min(high, base + (i < extra ? 1 : 0)));
}

// sessions : historique de l'exercice, la plus récente en premier. Renvoie null si jamais fait.
// Résultat : { type: up | down | keep | reps | same (version gratuite : séries de la dernière fois), kg, reps[], sets[{kg, reps}], total, lastTotal, step, topKg, text }
// planned : nombre de séries prévues dans la séance (on le garde), sinon celui de la dernière séance.
// name : nom de l'exercice, pour arrondir les charges au matériel de la salle (gym-gear.js, Réglages → Ma salle).
function computeProgression(sessions, muscle, planned, name){
  // Ne servent pas de modèle : les séances en circuit (plus de 8 séries du même exercice, ex. 20 × 5 tractions)
  // et celles de plus de 6 semaines (la forme a pu changer).
  const maxAge = 42 * 86400000;
  // Les séances de semaine de décharge (plus légères exprès) ne servent pas de modèle non plus.
  sessions = (sessions || []).filter(se => !se.deload && effSets(se).length > 0 && effSets(se).length <= 8 && Date.now() - se.date <= maxAge);
  if (!sessions.length) return null;
  const all = effSets(sessions[0]);
  const top = workSets(sessions[0]);
  if (!top.length) return null;
  const kg = top[0].kg || 0;
  // Séries : celles prévues, sinon autant que la dernière fois ; jamais plus de 6
  const n = Math.min(6, Math.max(1, planned > 0 ? planned : all.length));
  const [low, high] = repRange(Math.max(...all.map(s => s.reps)));
  const doneAtKg = sumReps(top);                  // reps faites à cette charge la dernière fois
  // Version gratuite (plus.js) : on reprend exactement les séries de la dernière fois, sans rien proposer
  if (plusLocked("progression")){
    const sets = Array.from({ length: n }, (_, i) => { const s = all[Math.min(i, all.length - 1)]; return { kg: s.kg || 0, reps: s.reps }; });
    return { type: "same", kg, reps: sets.map(s => s.reps), sets, total: sumReps(sets), lastTotal: doneAtKg, topKg: kg, range: [low, high], text: "" };
  }
  const unit = weightUnitLabel();
  const load = kg > 0 ? t("à {w} {u}", { w: histWeight(kg), u: unit }) : t("au poids du corps");
  const lastTxt = t("dernière fois : {r} reps {x}", { r: doneAtKg, x: load })
    + (top.length < all.length ? " " + t(top.length > 1 ? "(sur {n} séries)" : "(sur {n} série)", { n: top.length }) : "");
  const result = (type, w, reps, text, extra = {}) => ({
    type, kg: w, reps, sets: reps.map(r => ({ kg: w, reps: r })), total: reps.reduce((t, r) => t + r, 0),
    lastTotal: doneAtKg, topKg: kg, range: [low, high], text, ...extra
  });

  // Séances ratées d'affilée : moins de reps à la même charge que la séance d'avant
  let fails = 0;
  for (let i = 0; i < sessions.length - 1 && i < 2; i++){
    const x = workSets(sessions[i]), y = workSets(sessions[i + 1]);
    if (!x.length || !y.length || Math.abs((x[0].kg || 0) - (y[0].kg || 0)) > 0.01) break;
    if (sumReps(x) / x.length < sumReps(y) / y.length) fails++; else break;
  }
  if (kg > 0 && fails >= 2){
    let down = Math.max(0.5, Math.round(kg * 0.9 * 2) / 2);
    if (typeof gymRound === "function") down = gymRound(down, name, "down", kg);
    return result("down", down, Array(n).fill(low), t("2 séances de suite en dessous {x} : on allège un peu pour repartir.", { x: load }));
  }

  // Toutes les séries de la dernière fois à cette charge et au haut de la fourchette : on monte
  if (top.length >= n && top.every(s => s.reps >= high)){
    if (kg > 0){
      let next = kg + progressionStepKg(kg, muscle);
      if (typeof gymRound === "function") next = gymRound(next, name, "up", kg);
      const step = Math.round((next - kg) * 100) / 100;
      return result("up", next, Array(n).fill(low),
        t("{n} × {h} reps atteintes {x} : charge augmentée, retour à {l} reps.", { n, h: high, x: load, l: low }), { step });
    }
    return result("reps", 0, Array(n).fill(high + 1), t("{n} × {h} reps atteintes : vise {k} reps (ou ajoute du lest).", { n, h: high, k: high + 1 }));
  }

  // Objectif de reps à cette charge sur toutes les séries.
  // Les séries faites plus légères la dernière fois sont comptées à la charge lourde avec la fatigue :
  // 1 rep de moins que la plus petite série lourde (79 × 10 · 79 × 8 sur 4 séries → 10 + 8 + 7 + 7 = 32) ;
  // puis +1 rep au total pour progresser (sauf après une séance ratée : même objectif).
  const minAtKg = Math.min(...top.map(x => x.reps));
  const base = doneAtKg + (n - top.length) * Math.max(1, minAtKg - 1);
  const total = Math.min(n * high, base + (fails ? 0 : 1));
  const reps = spreadReps(total, n, high);
  return result(fails ? "keep" : "reps", kg, reps,
    lastTxt + ". " + t("Objectif : {k} reps au total sur {n} séries {x}.", { k: total, n, x: load }));
}

// Vrai si les séries prévues sont exactement celles de la dernière séance (séance dupliquée ou refaite) :
// dans ce cas on peut les remplacer par la proposition sans écraser un choix de l'utilisateur.
function setsCopyLastSession(planned, lastSession){
  const last = lastSession.sets.filter(x => x.reps > 0);
  if (!planned.length || planned.length !== last.length) return false;
  return planned.every((st, i) => Number(st.reps) === last[i].reps
    && Math.abs((parseFloat(st.kg) || 0) - (last[i].kg || 0)) < 0.01);
}

// Résumé court : « 4 × 79 kg · 37 reps au total (10 · 9 · 9 · 9) »
function progressionSummary(p){
  const unit = weightUnitLabel();
  const n = p.sets.length;
  return (p.kg > 0 ? `${n} × ${histWeight(p.kg)} ${unit}` : t("{n} séries", { n })) + " · " + t("{k} reps au total ({x})", { k: p.total, x: p.reps.join(" · ") })
    + (p.type === "up" ? " — " + t("charge augmentée") : p.type === "down" ? " — " + t("charge allégée") : p.type === "deload" ? " — " + t("décharge") : "");
}

// Muscle d'un exercice d'après la bibliothèque (pour choisir la hausse de poids)
function muscleOfExercise(name){
  const key = (name || "").trim().toLowerCase();
  const ex = (typeof EXERCISE_LIBRARY !== "undefined" ? EXERCISE_LIBRARY : []).find(e => (e.name || "").trim().toLowerCase() === key);
  return ex ? ex.muscle_group : "";
}

// ---------- Mes records : meilleure charge, 1RM estimé et meilleur volume par exercice ----------
// noLoad : lit aussi les séries sans charge (poids du corps), pour les records par nombre de répétitions
async function fetchAllWorkSets(noLoad){
  const rows = [];
  for (let from = 0; ; from += 1000){
    let q = supabaseClient
      .from("workout_sets")
      .select("weight_kg, reps, exercises!inner(name, workouts!inner(id, user_id, scheduled_at, created_at))")
      .eq("exercises.workouts.user_id", currentUser.id)
      .eq("completed", true).eq("is_warmup", false);
    if (!noLoad) q = q.not("weight_kg", "is", null).gt("weight_kg", 0);
    // Ordre fixe : sans lui, une série pourrait être lue deux fois ou manquer d'un paquet à l'autre
    const { data, error } = await q.order("id", { ascending: true }).range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

function computeRecords(rows){
  const byName = Object.create(null);
  rows.forEach(r => {
    const ex = r.exercises, w = ex && ex.workouts;
    if (!w) return;
    const key = normalizeExoName(ex.name);
    if (!key) return;
    const kg = parseFloat(r.weight_kg), reps = r.reps != null ? parseInt(r.reps) : null;
    if (!(kg > 0)) return; // sans charge : voir addRepRecords (rep-records.js)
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
let recordsFromCopy = false; // hors ligne : records de la dernière ouverture avec du réseau
async function openRecords(){
  const overlay = document.getElementById("records-overlay");
  const body = document.getElementById("records-body");
  body.innerHTML = `<div class="detail-empty">Chargement…</div>`;
  overlay.classList.add("open");
  try {
    const copies = () => window.offlineUndo ? offlineUndo.copiesServed() : 0, before = copies();
    const rows = await fetchAllWorkSets(true);
    recordsFromCopy = copies() > before;
    recordsList = addRepRecords(computeRecords(rows), rows); // rep-records.js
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
  const list = q ? recordsList.filter(r => normalizeExoName(window.nameBoth ? nameBoth(r.name) : r.name).includes(q)) : recordsList; // nom français ou anglais
  const unit = weightUnitLabel();
  const recent = Date.now() - 14 * 86400000;
  const note = recordsFromCopy ? `<div class="eh-note rr-offline">Hors ligne : records de la dernière fois où tu as ouvert cette fenêtre avec du réseau.</div>` : "";
  body.innerHTML = note + (list.length ? list.map(r => `
    <div class="rec-item"><button type="button" class="rec-card btn-reset" onclick="openExerciseHistory(this.dataset.name)" data-name="${histEsc(r.name)}">
      <div class="rec-head"><span class="rec-name">${histEsc(r.name)}</span>${r.lastRecord >= recent ? '<span class="eh-record">Récent</span>' : ""}</div>
      ${!(r.kg > 0) ? repMaxStatHtml(r) : `<div class="eh-stats">
        <div class="item"><div class="v">${histWeight(r.kg)} ${unit}</div><div class="k">Charge max<br>${r.kgReps ? `× ${r.kgReps} · ` : ""}${histShortDate(r.kgDate)}</div></div>
        <div class="item"><div class="v gold">${r.e1rm > 0 ? Math.round(kgToDisplayWeight(r.e1rm)) + " " + unit : "—"}</div><div class="k">1RM estimé${r.e1rmSet ? `<br>${histWeight(r.e1rmSet.kg)} × ${r.e1rmSet.reps}` : ""}</div></div>
        <div class="item"><div class="v">${r.volume > 0 ? Math.round(kgToDisplayWeight(r.volume)).toLocaleString("fr-FR") + " " + unit : "—"}</div><div class="k">Volume max<br>${r.volumeDate ? histShortDate(r.volumeDate) : ""}</div></div>
      </div>`}
    </button>${repRecordsHtml(r)}</div>`).join("") + (plusLocked("stats") ? plusLockHtml("stats", { title: "Ton meilleur poids à 1, 3, 5, 8, 10 et 12 répétitions", text: "Pour chaque exercice, sans estimation : seulement ce que tu as vraiment soulevé." }) : "") : `<div class="detail-empty">Aucun exercice ne correspond.</div>`);
}
