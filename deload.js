// ---------- Semaine de décharge (chantier 15, 17 déc. 2026) ----------
// Après 5 semaines d'entraînement d'affilée avec des progrès, ou quand plusieurs exercices stagnent,
// la page Sport propose une semaine plus légère : environ 40 % de séries en moins et charge -10 %.
// Bandeau Accepter / Refuser. Refus gardé 2 semaines (localStorage calosport-deload-refused-<id>).
// Semaine acceptée : localStorage calosport-deload-<id> = { start, end } (7 jours) ; pendant cette semaine
// les nouvelles séances sont marquées « décharge » (workouts.is_deload) et les séries proposées sont allégées.
// Les séances de décharge ne servent plus de modèle à la progression (computeProgression les ignore).

const deloadKey = () => "calosport-deload-" + (currentUser ? currentUser.id : "");
const deloadRefusedKey = () => "calosport-deload-refused-" + (currentUser ? currentUser.id : "");

function deloadRead(key){
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e){ return null; }
}
function deloadWrite(key, val){
  try { if (val == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(val)); } catch (e){}
}
function deloadDayKey(d){ return localISODate(d); }

// Semaine de décharge en cours (acceptée et pas finie), sinon null
function deloadActive(){
  const st = deloadRead(deloadKey());
  if (!st || !st.end) return null;
  return deloadDayKey(new Date()) <= st.end ? st : null;
}

// Séries de décharge pour un exercice, au même format que computeProgression() (type « deload »)
function deloadProposal(sessions, planned, name){
  const maxAge = 42 * 86400000;
  sessions = (sessions || []).filter(se => !se.deload && effSets(se).length > 0 && effSets(se).length <= 8 && Date.now() - se.date <= maxAge);
  if (!sessions.length) return null;
  const all = effSets(sessions[0]), top = workSets(sessions[0]);
  if (!top.length) return null;
  const kg = top[0].kg || 0;
  const n = Math.min(6, Math.max(1, planned > 0 ? planned : all.length));
  const n2 = Math.max(1, Math.round(n * 0.6));
  const avgReps = Math.max(1, Math.round(sumReps(top) / top.length));
  const reps = n2 < n ? avgReps : Math.max(1, Math.round(avgReps * 0.6));
  let w = kg > 0 ? Math.max(0.5, Math.round(kg * 0.9 * 2) / 2) : 0;
  // Arrondi au matériel de la salle (Réglages → Ma salle), toujours plus léger que d'habitude
  if (w > 0 && typeof gymRound === "function") w = gymRound(w, name, "down", kg);
  const list = Array(n2).fill(reps);
  const text = (n2 < n ? t("{a} séries au lieu de {b}", { a: n2, b: n }) : t("{r} reps au lieu de {b}", { r: reps, b: avgReps }))
    + (w > 0 ? ", " + t("charge -10 % ({w} {u})", { w: histWeight(w), u: weightUnitLabel() }) : "")
    + ". " + t("Laisse tes muscles récupérer : tu repartiras plus fort la semaine prochaine.");
  return {
    type: "deload", kg: w, reps: list, sets: list.map(r => ({ kg: w, reps: r })),
    total: n2 * reps, lastTotal: sumReps(top), topKg: kg, range: repRange(Math.max(...all.map(s => s.reps))), text, plannedSets: n
  };
}

// ---------- détection ----------
const DELOAD_WEEKS_STREAK = 5;

function deloadMonday(d){
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

// Renvoie { kind: "streak" | "stall", weeks, names[] } ou null
async function detectDeloadNeed(user){
  const since = new Date(Date.now() - 56 * 86400000);
  const { data: workouts } = await supabaseClient
    .from("workouts").select("id, scheduled_at, is_deload")
    .eq("user_id", user.id).eq("completed", true)
    .gte("scheduled_at", since.toISOString());
  const list = (workouts || []).filter(w => w.scheduled_at);
  if (!list.length) return null;
  // Décharge déjà faite il y a moins de 4 semaines : rien à proposer
  if (list.some(w => w.is_deload && Date.now() - new Date(w.scheduled_at) < 28 * 86400000)) return null;

  const normal = list.filter(w => !w.is_deload);
  if (normal.length < 5) return null;
  const { data: exercises } = await supabaseClient
    .from("exercises").select("id, workout_id, name").in("workout_id", normal.map(w => w.id));
  const exo = exercises || [];
  if (!exo.length) return null;
  const sets = [];
  const ids = exo.map(e => e.id);
  for (let from = 0; ; from += 1000){
    const { data } = await supabaseClient
      .from("workout_sets").select("exercise_id, weight_kg, reps")
      .in("exercise_id", ids).eq("completed", true).eq("is_warmup", false)
      .range(from, from + 999);
    sets.push(...(data || []));
    if (!data || data.length < 1000) break;
  }

  // Meilleur 1RM estimé par exercice et par séance
  const dateOf = {}; normal.forEach(w => { dateOf[w.id] = new Date(w.scheduled_at); });
  const exoById = {}; exo.forEach(e => { exoById[e.id] = e; });
  const byName = Object.create(null); // nom → { workoutId: e1rm }
  const strengthWorkouts = new Set();
  sets.forEach(s => {
    const e = exoById[s.exercise_id];
    if (!e) return;
    const v = estimated1rm(parseFloat(s.weight_kg) || 0, parseInt(s.reps) || 0);
    if (!v) return;
    strengthWorkouts.add(e.workout_id);
    const key = (e.name || "").trim().toLowerCase();
    const m = byName[key] || (byName[key] = { name: e.name, per: {} });
    m.per[e.workout_id] = Math.max(m.per[e.workout_id] || 0, v);
  });
  if (!strengthWorkouts.size) return null;

  // 1) Semaines d'affilée avec au moins une séance de musculation (la semaine en cours compte si elle en a une)
  const thisMonday = deloadMonday(new Date());
  const weeks = new Set([...strengthWorkouts].map(id => Math.round((thisMonday - deloadMonday(dateOf[id])) / (7 * 86400000))));
  let streak = 0;
  for (let w = 1; weeks.has(w); w++) streak++;
  if (weeks.has(0)) streak++;

  // 2) Exercices qui stagnent : 4 séances ou plus, la dernière il y a moins de 15 jours,
  //    et les 3 dernières ne battent pas le meilleur 1RM estimé des précédentes
  const stalled = [], progressed = [];
  Object.values(byName).forEach(m => {
    const ses = Object.entries(m.per).map(([id, v]) => ({ d: dateOf[id], v })).sort((a, b) => a.d - b.d);
    if (ses.length < 3) return;
    const before = ses.slice(0, -3), last3 = ses.slice(-3);
    if (Math.max(...last3.map(x => x.v)) > ses[0].v * 1.01) progressed.push(m.name);
    if (ses.length >= 4 && Date.now() - ses[ses.length - 1].d < 15 * 86400000
      && Math.max(...last3.map(x => x.v)) <= Math.max(...before.map(x => x.v)) * 1.005) stalled.push(m.name);
  });

  if (stalled.length >= 2) return { kind: "stall", weeks: streak, names: stalled.slice(0, 3) };
  if (streak >= DELOAD_WEEKS_STREAK && progressed.length) return { kind: "streak", weeks: streak, names: [] };
  return null;
}

// ---------- bandeau de la page Sport ----------
async function renderDeloadCard(user){
  const box = document.getElementById("deload-card");
  if (!box) return;
  const active = deloadActive();
  if (active){
    const end = new Date(active.end + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    box.innerHTML = `<div class="deload-card on">
      <div class="dl-title">🔵 ${t("Semaine de décharge jusqu'au {x}", { x: end })}</div>
      <p class="dl-text">Tes séances sont allégées : environ 40 % de séries en moins et des charges baissées de 10 %. Les séries proposées en tiennent compte.</p>
      <div class="dl-actions"><button type="button" class="dl-btn ghost" onclick="stopDeload()">Arrêter la décharge</button></div>
    </div>`;
    return;
  }
  box.innerHTML = "";
  if (plusLocked("progression")) return;   // proposition réservée à Calosport+ ; une semaine déjà acceptée va jusqu'au bout
  const st = deloadRead(deloadKey());
  // Décharge finie il y a moins de 4 semaines, ou refus il y a moins de 2 semaines : pas de nouvelle proposition
  if (st && st.end && Date.now() - new Date(st.end + "T12:00:00") < 28 * 86400000) return;
  const refused = deloadRead(deloadRefusedKey());
  if (refused && Date.now() - refused < 14 * 86400000) return;

  let need = null;
  try { need = await detectDeloadNeed(user); } catch (e){ console.error("Décharge", e); }
  if (!need || deloadActive()) return;
  const why = need.kind === "stall"
    ? t("Plusieurs exercices ne progressent plus depuis 3 séances ({x}).", { x: need.names.map(n => typeof nameEn === "function" ? nameEn(n) : n).join(", ") })
    : t("{n} semaines d'entraînement d'affilée avec des progrès : bravo !", { n: need.weeks });
  box.innerHTML = `<div class="deload-card">
    <div class="dl-title">🔵 Et si tu faisais une semaine de décharge ?</div>
    <p class="dl-text"><span translate="no">${escHtml(why)}</span> ${escHtml(t("Une semaine plus légère (environ 40 % de séries en moins, charges -10 %) laisse le corps récupérer et aide à repartir plus fort."))}</p>
    <div class="dl-actions">
      <button type="button" class="dl-btn" onclick="acceptDeload()">Accepter</button>
      <button type="button" class="dl-btn ghost" onclick="refuseDeload()">Refuser</button>
    </div>
  </div>`;
}

function acceptDeload(){
  const start = new Date(), end = new Date();
  end.setDate(end.getDate() + 6);
  deloadWrite(deloadKey(), { start: deloadDayKey(start), end: deloadDayKey(end) });
  deloadWrite(deloadRefusedKey(), null);
  // La séance du jour pas encore commencée passe en décharge
  if (currentWorkout && !currentWorkout.completed && !currentWorkout.is_deload){
    currentWorkout.is_deload = true;
    supabaseClient.from("workouts").update({ is_deload: true }).eq("id", currentWorkout.id).then(() => {});
  }
  renderDeloadCard(currentUser);
}

function refuseDeload(){
  deloadWrite(deloadRefusedKey(), Date.now());
  const box = document.getElementById("deload-card");
  if (box) box.innerHTML = "";
}

async function stopDeload(){
  const ok = await appConfirm("Arrêter la semaine de décharge ? Les séries proposées redeviendront normales.");
  if (!ok) return;
  const st = deloadRead(deloadKey());
  // Garde la date de fin à hier : pas de nouvelle proposition pendant 4 semaines
  const y = new Date(); y.setDate(y.getDate() - 1);
  deloadWrite(deloadKey(), { start: st && st.start ? st.start : deloadDayKey(y), end: deloadDayKey(y) });
  renderDeloadCard(currentUser);
}

// Formulaire de séance : cocher / décocher « semaine de décharge » refait les séries proposées (si pas retouchées)
document.addEventListener("DOMContentLoaded", () => {
  const cb = document.getElementById("w-deload");
  if (!cb) return;
  cb.addEventListener("change", () => {
    document.querySelectorAll("#exo-rows .exo-row .exo-last").forEach(el => { el.dataset.name = ""; });
    if (typeof refreshExoLastLines === "function") refreshExoLastLines();
  });
});
