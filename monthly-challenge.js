// ================= DÉFI DU MOIS COMMUN À TOUS (chantier 34) =================
// Chargé par social.html (onglet Défis, carte complète #mc-box) et index.html (ligne courte #mc-home).
// Un défi par mois, le même pour tout le monde (liste MONTHLY_CHALLENGES ci-dessous, choisie selon le mois).
// La progression est calculée SUR L'APPAREIL à partir des données de la personne (séances, séries, repas, eau).
// Rien de nouveau n'est stocké, sauf deux événements xp_events via award_xp (RLS propriétaire) :
//   - « monthly_join » / clé « AAAA-MM » / 0 XP : je participe (sert seulement à compter les participants) ;
//   - « monthly_done » / clé « AAAA-MM » / MC_XP XP : badge du mois, gagné en atteignant l'objectif.
// Seul le NOMBRE de participants vient du serveur (RPC get_monthly_challenge_count, schema_v56),
// et il n'est affiché qu'à partir de MC_MIN_COUNT participants.

const MC_XP = 150;
const MC_MIN_COUNT = 5;

// Index = mois (0 = janvier). kind : workouts | reps | meal_days | water | cardio_min
const MONTHLY_CHALLENGES = [
  { icon: "🏋️", kind: "workouts",   target: 12 },                                   // janvier
  { icon: "💪", kind: "reps",       target: 500,  match: ["pompe", "push-up", "push up"], unit: "pompes" }, // février
  { icon: "🍽️", kind: "meal_days",  target: 20 },                                   // mars
  { icon: "💧", kind: "water",      target: 50 },                                   // avril (litres)
  { icon: "🦵", kind: "reps",       target: 600,  match: ["squat"], unit: "squats" },  // mai
  { icon: "🏃", kind: "cardio_min", target: 300 },                                  // juin
  { icon: "🏋️", kind: "workouts",   target: 10 },                                   // juillet
  { icon: "💧", kind: "water",      target: 60 },                                   // août
  { icon: "🏋️", kind: "workouts",   target: 12 },                                   // septembre
  { icon: "💪", kind: "reps",       target: 800,  match: ["pompe", "push-up", "push up"], unit: "pompes" }, // octobre
  { icon: "🍽️", kind: "meal_days",  target: 25 },                                   // novembre
  { icon: "🏋️", kind: "workouts",   target: 10 },                                   // décembre
];

function mcMonthKey(d = new Date()){
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
function mcMonthBounds(key){
  const [y, m] = key.split("-").map(Number);
  return { start: new Date(y, m - 1, 1), end: new Date(y, m, 1) };
}
function mcDef(key){ return MONTHLY_CHALLENGES[Number(key.split("-")[1]) - 1]; }
function mcMonthName(key){
  const { start } = mcMonthBounds(key);
  return start.toLocaleDateString(window.i18nLang === "en" ? "en-GB" : "fr-FR", { month: "long" });
}
function mcNum(n){ return Math.round(n).toLocaleString("fr-FR"); }
function mcNorm(s){ return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }

// Titre du défi (« 10 séances en décembre »)
function mcTitle(def, key){
  const n = mcNum(def.target), month = mcMonthName(key);
  if (def.kind === "workouts") return t("{n} séances en {x}", { n, x: month });
  if (def.kind === "meal_days") return t("{n} jours avec repas notés en {x}", { n, x: month });
  if (def.kind === "water") return t("{n} litres d'eau en {x}", { n, x: month });
  if (def.kind === "cardio_min") return t("{n} minutes de cardio en {x}", { n, x: month });
  return def.unit === "squats" ? t("{n} squats en {x}", { n, x: month }) : t("{n} pompes en {x}", { n, x: month });
}
// Progression « 4 / 10 séances »
function mcProgressText(def, v){
  const a = mcNum(Math.min(v, 999999)), b = mcNum(def.target);
  if (def.kind === "workouts") return t("{a} / {b} séances", { a, b });
  if (def.kind === "meal_days") return t("{a} / {b} jours", { a, b });
  if (def.kind === "water") return t("{a} / {b} L", { a: (Math.floor(v * 10) / 10).toLocaleString("fr-FR"), b });
  if (def.kind === "cardio_min") return t("{a} / {b} min", { a, b });
  return def.unit === "squats" ? t("{a} / {b} squats", { a, b }) : t("{a} / {b} pompes", { a, b });
}
function mcHowText(def){
  if (def.kind === "workouts") return t("Chaque séance terminée dans Sport compte.");
  if (def.kind === "meal_days") return t("Chaque jour où tu notes au moins un repas compte.");
  if (def.kind === "water") return t("Chaque verre d'eau noté compte.");
  if (def.kind === "cardio_min") return t("La durée de tes séries de cardio validées compte.");
  return def.unit === "squats"
    ? t("Les répétitions validées d'un exercice de squat comptent (échauffement exclu).")
    : t("Les répétitions validées d'un exercice de pompes comptent (échauffement exclu).");
}

// Progression de la personne pour un mois (lue dans ses propres tables)
async function mcProgress(def, key){
  const uid = currentUser.id;
  const { start, end } = mcMonthBounds(key);
  const s = start.toISOString(), e = end.toISOString();
  try {
    if (def.kind === "workouts"){
      const { data } = await supabaseClient.from("workouts").select("id")
        .eq("user_id", uid).eq("completed", true).gte("scheduled_at", s).lt("scheduled_at", e).limit(1000);
      return (data || []).length;
    }
    if (def.kind === "meal_days"){
      const { data } = await supabaseClient.from("meals").select("logged_at")
        .eq("user_id", uid).gte("logged_at", s).lt("logged_at", e).limit(5000);
      return new Set((data || []).map(r => localISODate(new Date(r.logged_at)))).size;
    }
    if (def.kind === "water"){
      const { data } = await supabaseClient.from("water_logs").select("amount_ml")
        .eq("user_id", uid).gte("logged_at", s).lt("logged_at", e).limit(5000);
      return (data || []).reduce((tot, r) => tot + (parseInt(r.amount_ml) || 0), 0) / 1000;
    }
    // séries validées (hors échauffement) des séances du mois
    const { data } = await supabaseClient.from("workout_sets")
      .select("reps, duration_sec, exercises!inner(name, workouts!inner(id, user_id, scheduled_at))")
      .eq("exercises.workouts.user_id", uid).eq("completed", true).eq("is_warmup", false)
      .gte("exercises.workouts.scheduled_at", s).lt("exercises.workouts.scheduled_at", e).limit(5000);
    const rows = (data || []).filter(r => {
      const w = r.exercises && r.exercises.workouts;
      if (!w || !w.scheduled_at) return false;
      const d = new Date(w.scheduled_at); return d >= start && d < end;
    });
    if (def.kind === "cardio_min") return rows.reduce((tot, r) => tot + (parseInt(r.duration_sec) || 0), 0) / 60;
    return rows.filter(r => { const n = mcNorm(r.exercises.name); return def.match.some(m => n.includes(m)); })
      .reduce((tot, r) => tot + (parseInt(r.reps) || 0), 0);
  } catch (err){
    console.error("mcProgress", err);
    return 0;
  }
}

// Mes événements « défi du mois » (participations + badges)
async function mcMyEvents(){
  const { data } = await supabaseClient.from("xp_events").select("source, related_key")
    .eq("user_id", currentUser.id).in("source", ["monthly_join", "monthly_done"]).limit(500);
  const joined = new Set(), done = new Set();
  (data || []).forEach(r => (r.source === "monthly_join" ? joined : done).add(r.related_key));
  return { joined, done };
}

async function mcCount(key){
  try {
    const { data, error } = await supabaseClient.rpc("get_monthly_challenge_count", { p_month: key });
    if (error) return null;
    return Number(data) || 0;
  } catch (e){ return null; }
}

// Badge : donné une seule fois (award_xp ignore les doublons). Vérifie aussi le mois précédent
// (objectif atteint mais page pas ouverte avant la fin du mois).
async function mcCheckBadges(ev, cur){
  const won = [];
  const prevD = new Date(); prevD.setDate(1); prevD.setMonth(prevD.getMonth() - 1);
  const prevKey = mcMonthKey(prevD);
  const checks = [{ key: cur.key, def: cur.def, value: cur.value }];
  if (ev.joined.has(prevKey) && !ev.done.has(prevKey)){
    const def = mcDef(prevKey);
    checks.push({ key: prevKey, def, value: await mcProgress(def, prevKey) });
  }
  for (const c of checks){
    if (!ev.joined.has(c.key) || ev.done.has(c.key) || c.value < c.def.target) continue;
    if (await awardXp("monthly_done", c.key, MC_XP)){ ev.done.add(c.key); won.push(c); }
  }
  return won;
}

function mcBadgesHtml(done){
  const keys = [...done].filter(k => /^\d{4}-\d{2}$/.test(k)).sort().reverse();
  if (!keys.length) return "";
  return `<div class="mc-badges"><div class="mc-badges-title">${t("Tes badges du mois")}</div><div class="mc-badge-row">` +
    keys.slice(0, 24).map(k => {
      const d = mcDef(k), { start } = mcMonthBounds(k);
      const label = start.toLocaleDateString("fr-FR", { month: "short", year: "numeric" });
      return `<div class="mc-badge" title="${escHtml(mcTitle(d, k))}"><span aria-hidden="true">${d.icon}</span><small>${escHtml(label)}</small></div>`;
    }).join("") + `</div></div>`;
}

let MC_STATE = null;

async function mcLoad(){
  const key = mcMonthKey();
  const def = mcDef(key);
  const [ev, value] = await Promise.all([mcMyEvents(), mcProgress(def, key)]);
  MC_STATE = { key, def, value, ev };
  const won = await mcCheckBadges(ev, MC_STATE);
  return { state: MC_STATE, won };
}

function mcCelebrate(won){
  if (!won.length) return;
  const c = won[0];
  const msg = t("Badge du mois gagné : {x} ! +{n} XP", { x: mcTitle(c.def, c.key), n: MC_XP });
  if (typeof celebrate === "function") celebrate("🏅 " + msg);
  else if (typeof appAlert === "function") appAlert("🏅 " + msg);
}

// ---------- carte complète (Social → Défis) ----------
async function renderMonthlyChallenge(){
  const box = document.getElementById("mc-box");
  if (!box || !currentUser) return;
  try {
    const { state, won } = await mcLoad();
    const { key, def, value, ev } = state;
    const joined = ev.joined.has(key), done = ev.done.has(key);
    const pct = Math.max(0, Math.min(100, Math.round(value / def.target * 100)));
    const { end } = mcMonthBounds(key);
    const daysLeft = Math.max(0, Math.round((end - new Date()) / 86400000));
    const count = await mcCount(key);
    let countText = "";
    if (count != null) countText = count >= MC_MIN_COUNT ? t("{n} participants ce mois-ci", { n: mcNum(count) }) : t("Sois parmi les premiers à participer");

    let action;
    if (done) action = `<div class="mc-done">🏅 ${t("Défi réussi ! Badge gagné (+{n} XP).", { n: MC_XP })}</div>`;
    else if (joined) action = `<div class="mc-left">${daysLeft <= 1 ? t("Dernier jour !") : t("Encore {n} jours", { n: daysLeft })}</div>`;
    else action = `<button class="pbtn accept" onclick="joinMonthlyChallenge(this)">${t("Je participe")}</button>`;

    box.innerHTML = `
      <div class="mc-card">
        <div class="mc-kicker">${t("Défi du mois · pour tout le monde")}</div>
        <div class="ch-head">
          <div class="ch-icon" aria-hidden="true">${def.icon}</div>
          <div class="ch-body">
            <div class="ch-title">${escHtml(mcTitle(def, key))}</div>
            <div class="ch-sub">${mcHowText(def)}</div>
          </div>
        </div>
        <div class="mc-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><div style="width:${pct}%"></div></div>
        <div class="mc-row"><span class="mc-prog">${mcProgressText(def, value)}</span><span class="mc-count">${countText}</span></div>
        <div class="ch-actions">${action}</div>
        ${joined || done ? "" : `<div class="ch-note">${t("Ta progression reste privée : personne ne la voit. Seul le nombre de participants est affiché.")}</div>`}
        ${mcBadgesHtml(ev.done)}
      </div>`;
    mcCelebrate(won);
  } catch (e){
    console.error("renderMonthlyChallenge", e);
    box.innerHTML = "";
  }
}

async function joinMonthlyChallenge(btn){
  if (btn) btn.disabled = true;
  await awardXp("monthly_join", mcMonthKey(), 0);
  await renderMonthlyChallenge();
  renderMonthlyChallengeHome();
}

// ---------- ligne courte sur l'accueil ----------
async function renderMonthlyChallengeHome(){
  const el = document.getElementById("mc-home");
  if (!el || !currentUser) return;
  try {
    const { state, won } = MC_STATE && document.getElementById("mc-box") ? { state: MC_STATE, won: [] } : await mcLoad();
    const { key, def, value, ev } = state;
    const joined = ev.joined.has(key), done = ev.done.has(key);
    // Pas inscrit : proposé seulement les 10 premiers jours du mois
    if (!joined && new Date().getDate() > 10){ el.innerHTML = ""; return; }
    const pct = Math.max(0, Math.min(100, Math.round(value / def.target * 100)));
    const right = done ? "🏅" : joined ? escHtml(mcProgressText(def, value)) : t("Participer");
    el.innerHTML = `
      <a class="mc-home" href="social.html?tab=defis">
        <span class="mc-home-icon" aria-hidden="true">${def.icon}</span>
        <span class="mc-home-body">
          <span class="mc-home-title">${t("Défi du mois")} : ${escHtml(mcTitle(def, key))}</span>
          ${joined && !done ? `<span class="mc-home-bar"><span style="width:${pct}%"></span></span>` : ""}
        </span>
        <span class="mc-home-right">${right}</span>
      </a>`;
    mcCelebrate(won);
  } catch (e){
    console.error("renderMonthlyChallengeHome", e);
    el.innerHTML = "";
  }
}
