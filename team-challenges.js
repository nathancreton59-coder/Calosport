// ================= DÉFI D'ÉQUIPE (social.html, chantier 78) =================
// Deux formes en plus des défis « chacun pour soi » de challenges.js (chargé juste avant) :
//   duo   : 2 contre 2 ; group : un objectif commun à tout le groupe.
// Données : schema_v82, uniquement par les fonctions create_team_challenge, get_my_team_challenges, respond_challenge,
// delete_challenge. Totaux, moyenne, gagnant et résultat définitif sont calculés par le serveur (heure de Paris).
// Migration pas encore passée : get_my_team_challenges n'existe pas, le choix de la forme reste caché, rien d'autre ne change.

let TC_READY = false;          // le serveur connaît les défis d'équipe
let TC_MODE = "solo";          // forme choisie dans le formulaire
let TC_GOAL_TOUCHED = false;   // objectif tapé à la main : ne plus le proposer
let TC_DAY = null;             // jour (Paris) du dernier affichage
const TC_OPEN = {};            // id → détail ouvert ou fermé à la main

const TC_NAMES = { duo: "2 contre 2", group: "Objectif commun" };
// Objectif proposé par personne et par semaine ; maximum par personne et par jour (le même que le serveur)
const TC_GOALS = { workouts: { week: 3, max: 1 }, meal_days: { week: 5, max: 1 }, water_ml: { week: 10500, max: 3000 }, xp: { week: 300, max: 500 } };

const tcToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });   // AAAA-MM-JJ
const tcOffline = error => navigator.onLine === false || /failed to fetch|networkerror|load failed/i.test((error && error.message) || "");
function tcAddDays(iso, n){ const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return localISODate(d); }
function tcNumber(metric, v){
  return ((Number(v) || 0) / (metric === "water_ml" ? 1000 : 1)).toLocaleString(window.i18nLang === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: 1 });
}
function tcScore(metric, v){
  const s = tcNumber(metric, v), n = Number(v) || 0;
  if (metric === "water_ml") return s + " L";
  if (metric === "xp") return s + " XP";
  const many = window.i18nLang === "en" ? n !== 1 : n >= 2;
  return metric === "workouts" ? t(many ? "{n} séances" : "{n} séance", { n: s }) : t(many ? "{n} jours" : "{n} jour", { n: s });
}
function tcError(error){ return tcOffline(error) ? t("Pas de connexion : réessaie quand tu auras du réseau.") : t("Erreur : {e}", { e: t(error.message) }); }

// ---------- formulaire ----------
function tcSetMode(mode){
  TC_MODE = mode;
  document.querySelectorAll("#tc-modes button").forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on); });
  const group = mode === "group", duo = mode === "duo";
  document.getElementById("ch-metric-label").textContent = group ? "On additionne…" : duo ? "L'équipe gagnante est celle qui a…" : "Le gagnant est celui qui a…";
  [...document.getElementById("ch-metric").options].forEach(o => {
    if (!o.dataset.solo) o.dataset.solo = o.textContent;
    const m = CHALLENGE_METRICS[o.value];
    o.textContent = group ? m.icon + " " + m.label : o.dataset.solo;
  });
  document.getElementById("ch-friends-label").textContent = group ? "Amis à inviter" : duo ? "Les équipes" : "Amis à défier";
  document.getElementById("tc-goal-box").style.display = group ? "block" : "none";
  document.getElementById("ch-friends").style.display = duo ? "none" : "";
  document.getElementById("tc-teams").style.display = duo ? "block" : "none";
  document.getElementById("ch-solo-note").style.display = mode === "solo" ? "" : "none";
  document.getElementById("tc-notes").style.display = mode === "solo" ? "none" : "block";
  if (duo) tcRenderTeams();
  tcUpdateForm();
}

function tcRenderTeams(){
  const box = document.getElementById("tc-teams");
  if (CH_FRIENDS.length < 3){
    box.innerHTML = `<div class="search-msg">${t("Il faut au moins 3 amis pour un 2 contre 2 : un coéquipier et deux adversaires.")}
      <button type="button" class="link-btn btn-reset" onclick="switchSocialTab('amis')">Aller dans Amis →</button></div>`;
    return;
  }
  const kept = ["tc-mate", "tc-rival1", "tc-rival2"].map(id => (document.getElementById(id) || {}).value || "");
  const select = (id, label, value) => `<label class="ch-label" for="${id}">${t(label)}</label>
    <select id="${id}" class="ch-input"><option value="">${t("Choisir un ami")}</option>${CH_FRIENDS.map(f =>
      `<option translate="no" value="${escHtml(f.id)}"${f.id === value ? " selected" : ""}>${escHtml(f.name)}</option>`).join("")}</select>`;
  box.innerHTML = select("tc-mate", "Avec toi", kept[0]) + select("tc-rival1", "Équipe adverse, 1re personne", kept[1]) + select("tc-rival2", "Équipe adverse, 2e personne", kept[2]);
}

const tcPicked = () => [...document.querySelectorAll("#ch-friends input:checked")].map(i => i.value);

// Objectif proposé, part de chacun, règles : à chaque changement dans le formulaire
function tcUpdateForm(){
  if (TC_MODE === "solo") return;
  const metric = document.getElementById("ch-metric").value, days = parseInt(document.getElementById("ch-duration").value, 10) || 7;
  const rules = [];
  if (TC_MODE === "group"){
    const n = tcPicked().length + 1, water = metric === "water_ml", input = document.getElementById("tc-goal"), g = TC_GOALS[metric];
    const unit = water ? 1000 : 1;
    if (!TC_GOAL_TOUCHED) input.value = Math.round(Math.max(n, 2) * g.week * days / 7 / unit);
    document.getElementById("tc-goal-unit").textContent = water ? "L" : metric === "xp" ? "XP" : metric === "workouts" ? "séances" : "jours";
    const each = (parseFloat(input.value) || 0) * unit / Math.max(n, 2);
    document.getElementById("tc-goal-each").textContent = each > 0 ? t("Soit environ {x} par personne", { x: tcScore(metric, each) }) + (n < 2 ? "" : " (" + t("à {n}", { n }) + ")") : "";
    rules.push("Si quelqu'un refuse ou s'en va, l'objectif baisse en proportion.");
  } else rules.push("S'il manque quelqu'un dans une équipe, on compare la moyenne par personne.");
  if (metric === "workouts") rules.push("Une séance ajoutée après coup ou importée compte si sa date tombe pendant le défi. Au plus 2 séances par jour et par personne.");
  if (metric === "water_ml") rules.push("Au plus 3 litres par jour et par personne sont comptés.");
  document.getElementById("tc-rules").textContent = rules.map(r => t(r)).join(" ") + tcZoneNote();
}
// Appareil réglé sur une autre heure que Paris : le dire
function tcZoneNote(){
  const now = new Date(), h = z => now.toLocaleTimeString("en-GB", Object.assign({ hour: "2-digit", minute: "2-digit", day: "2-digit" }, z ? { timeZone: z } : {}));
  return h() === h("Europe/Paris") ? "" : " " + t("Les jours du défi suivent l'heure de Paris.");
}

async function tcCreate(btn){
  const mode = TC_MODE, metric = document.getElementById("ch-metric").value;
  const days = parseInt(document.getElementById("ch-duration").value, 10) || 7;
  let start = tcToday();
  if (document.getElementById("ch-start").value === "monday") start = tcAddDays(start, ((8 - new Date(start + "T12:00:00").getDay()) % 7) || 7);
  const title = (document.getElementById("ch-title").value || "").trim() || TC_NAMES[mode];
  if (title.length > 60){ appAlert("Le nom du défi est trop long (60 caractères maximum)."); return; }
  let mates, rivals = [], goal = null;
  if (mode === "group"){
    mates = tcPicked();
    if (!mates.length){ appAlert("Choisis au moins un ami à inviter."); return; }
    if (mates.length > 20){ appAlert("20 amis maximum par défi."); return; }
    goal = Math.round((parseFloat(document.getElementById("tc-goal").value) || 0) * (metric === "water_ml" ? 1000 : 1));
    const max = (mates.length + 1) * days * TC_GOALS[metric].max;
    if (goal < 1){ appAlert("Indique l'objectif à atteindre ensemble."); return; }
    if (goal > max){ appAlert(t("Objectif trop élevé : {x} au maximum pour ce groupe et cette durée.", { x: tcScore(metric, max) })); return; }
  } else {
    const ids = ["tc-mate", "tc-rival1", "tc-rival2"].map(id => (document.getElementById(id) || {}).value || "");
    if (ids.includes("") || new Set(ids).size < 3){ appAlert("Choisis trois amis différents : un avec toi, deux en face."); return; }
    mates = [ids[0]]; rivals = ids.slice(1);
  }
  btn.disabled = true;
  const { error } = await supabaseClient.rpc("create_team_challenge", {
    p_mode: mode, p_title: title, p_metric: metric, p_start: start, p_end: tcAddDays(start, days - 1), p_goal: goal, p_mates: mates, p_rivals: rivals });
  btn.disabled = false;
  if (error){ appAlert(tcError(error)); return; }
  document.getElementById("ch-title").value = "";
  TC_GOAL_TOUCHED = false;
  ["tc-mate", "tc-rival1", "tc-rival2"].forEach(id => { const s = document.getElementById(id); if (s) s.value = ""; });
  tcSetMode("solo");
  chToggleForm(false);
  await loadChallenges();
}

// ---------- réponses ----------
async function tcRespond(id, action){
  const ask = { refuse: ["Refuser cette invitation ?", "Refuser"],
    leave: ["Quitter ce défi ? Les autres ne verront plus ta part. Ton équipe ou le groupe continue sans toi.", "Quitter"],
    leaveEnded: ["Retirer ce défi de ta liste ? Les autres ne verront plus ta part, le résultat ne change pas.", "Retirer"] }[action];
  if (ask && !(await appConfirm(ask[0], { ok: ask[1], danger: true }))) return;
  const { error } = await supabaseClient.rpc("respond_challenge", { p_challenge_id: id, p_accept: action === "accept" });
  if (error){ appAlert(tcError(error)); return; }
  await loadChallenges();
}

// ---------- lecture ----------
// Rend { list, error }. Fonction absente (migration pas passée) : liste vide, choix de la forme caché.
async function tcLoad(){
  let data = null, error = null;
  try { ({ data, error } = await supabaseClient.rpc("get_my_team_challenges")); } catch (e){ error = e; }
  if (!error && Array.isArray(data)) TC_READY = true;
  else if (!error || error.code === "PGRST202" || error.code === "42883"){ TC_READY = false; error = null; }
  const modes = document.getElementById("tc-modes");
  if (modes) modes.style.display = TC_READY ? "" : "none";
  if (!TC_READY && TC_MODE !== "solo") tcSetMode("solo");
  if (TC_READY && data && data.length && typeof loadPausePeriods === "function") await loadPausePeriods(CH_ME_ID);
  TC_DAY = tcToday();
  return { list: TC_READY && Array.isArray(data) ? data : [], error };
}

// ---------- carte d'un défi ----------
const tcName = p => p.is_me ? t("Toi") : p.name || t("Participant");
function tcPersonHtml(p, c, total){
  const pct = total > 0 ? Math.round(p.score / total * 100) : 0;
  return `<div class="rank-row ${p.is_me ? "me" : ""}">
    <div class="rank-avatar" translate="no">${escHtml(initial(tcName(p)))}</div>
    <div class="rank-body"><div class="rank-name" translate="no">${escHtml(tcName(p))}</div>
      ${c.mode === "group" ? `<div class="tc-part" aria-hidden="true"><div style="width:${pct}%"></div></div>` : ""}</div>
    <div class="rank-xp" translate="no">${escHtml(tcScore(c.metric, p.score))}${c.mode === "group" && total > 0 ? `<small>${pct} %</small>` : ""}</div>
  </div>`;
}
function tcWaitingHtml(c){
  const waiting = c.people.filter(p => p.status !== "accepted"), names = waiting.filter(p => p.name).map(p => p.name);
  if (!waiting.length || chState(c) === "ended") return "";
  return `<div class="ch-waiting" translate="no">${escHtml(t("En attente de réponse : {x}", { x: names.length === waiting.length ? names.join(", ") : waiting.length }))}</div>`;
}

function tcGroupHtml(c, state){
  const s = c.summary, people = c.people.filter(p => p.status === "accepted"), total = Number(s.total), goal = Number(s.goal);
  const pct = Math.min(100, Math.floor(total / Math.max(goal, 1) * 100)), left = Math.max(0, goal - total);
  const text = t("{x} sur {y}", { x: tcNumber(c.metric, total), y: tcScore(c.metric, goal) });
  let msg = "";
  if (!s.valid) msg = state === "ended" ? "Défi terminé : personne n'a rejoint le groupe." : "Il faut au moins une autre personne pour que le défi compte.";
  else if (s.reached) msg = "🎉 Objectif atteint ensemble !";
  else if (state === "ended") msg = total > 0 ? "Objectif manqué cette fois, mais voilà ce que vous avez fait ensemble." : "Défi terminé.";
  else if (state === "running") msg = t("Encore {x} à faire ensemble", { x: tcScore(c.metric, left) });
  const open = c.id in TC_OPEN ? TC_OPEN[c.id] : people.length <= 6 && state !== "ended";
  return `
    ${state === "upcoming" ? "" : `<div class="tc-line"><b>${escHtml(text)}</b><span>${pct} %</span></div>
    <div class="mc-bar tc-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${escHtml(t("Progression du groupe"))}"><div style="width:${pct}%"></div></div>`}
    ${msg ? `<div class="tc-msg ${s.reached ? "win" : ""}">${escHtml(t(msg))}</div>` : ""}
    ${s.valid && goal !== c.goal ? `<div class="ch-sub">${escHtml(t("Objectif ramené à {x} pour {n} participants (au départ : {y} à {a}).", { x: tcScore(c.metric, goal), n: s.n, y: tcScore(c.metric, c.goal), a: c.planned }))}</div>` : ""}
    <details class="tc-people" data-tc="${escHtml(c.id)}"${open ? " open" : ""}><summary>La part de chacun</summary>
      <div class="ch-scores">${people.map(p => tcPersonHtml(p, c, total)).join("")}${tcWaitingHtml(c)}</div></details>`;
}

function tcDuoHtml(c, state){
  const s = c.summary, mine = c.my_team === 2 ? 2 : 1, other = 3 - mine;
  const team = n => {
    const people = c.people.filter(p => p.team === n && p.status === "accepted");
    const label = n === mine ? "Ton équipe" : "Équipe adverse";
    const score = tcScore(c.metric, s["value" + n]);
    return `<div class="tc-team ${n === mine ? "mine" : ""}"><div class="tc-team-head"><b>${label}</b>${people.length && state !== "upcoming" ? `<span translate="no">${escHtml(s.average ? t("moyenne : {x}", { x: score }) : score)}</span>` : ""}</div>
      ${people.map(p => tcPersonHtml(p, c, 0)).join("") || `<div class="ch-waiting">Personne pour l'instant.</div>`}</div>`;
  };
  let msg = "";
  if (state === "ended") msg = !s.valid ? "Défi terminé sans gagnant : une équipe est restée vide." : s.winner == null ? "Défi terminé sans gagnant (aucun point marqué)."
    : s.winner === 0 ? "🤝 Égalité entre les deux équipes !" : s.winner === mine ? "🏆 Ton équipe a gagné !" : "L'équipe adverse a gagné. Belle bataille !";
  else if (!s.valid) msg = "Le défi compte dès que chaque équipe a au moins une personne.";
  else if (state === "running") msg = s.winner === mine ? "Ton équipe est devant." : s.winner === other ? "L'équipe adverse est devant." : "Les deux équipes sont à égalité.";
  return `${msg ? `<div class="tc-msg ${state === "ended" && s.valid && s.winner === mine ? "win" : ""}">${escHtml(t(msg))}</div>` : ""}
    ${s.average && s.valid ? `<div class="ch-sub">Équipes incomplètes : on compare la moyenne par personne.</div>` : ""}
    <div class="ch-scores">${team(mine)}${team(other)}${tcWaitingHtml(c)}</div>`;
}

// Avant d'accepter : la personne qui invite, le nombre de participants, et ce que les autres verront
function tcInviteHtml(c){
  const others = c.accepted_count + c.invited_count - 1, s = c.strangers;
  const lines = [];
  if (c.mode === "group") lines.push(t("Objectif prévu : {x} à {n} personnes.", { x: tcScore(c.metric, c.goal), n: c.planned }));
  else if (c.creator_name) lines.push(t(c.my_team === 1 ? "Tu serais dans l'équipe de {x}." : "Tu jouerais contre l'équipe de {x}.", { x: c.creator_name }));
  lines.push(others <= 1 ? t("Si tu acceptes, l'autre participant verra ton prénom ou ton pseudo et ta part (un simple nombre), jamais le détail.")
    : t("Si tu acceptes, les {n} autres personnes du défi verront ton prénom ou ton pseudo et ta part (un simple nombre), jamais le détail.", { n: others }));
  if (s > 0) lines.push(t(s === 1 ? "Attention : {n} personne n'est pas dans tes amis." : "Attention : {n} personnes ne sont pas dans tes amis.", { n: s }));
  if (chState(c) === "running" && c.start_date < tcToday()) lines.push(t("Le défi a commencé le {x} : ce que tu as fait depuis ce jour compte.", { x: chDate(c.start_date) }));
  return `<div class="tc-notice" translate="no">${lines.map(l => `<p>${escHtml(l)}</p>`).join("")}</div>`;
}

function tcCard(c){
  const m = CHALLENGE_METRICS[c.metric] || CHALLENGE_METRICS.xp, state = chState(c), today = tcToday(), invited = c.my_status === "invited";
  const total = chDaysBetween(c.start_date, c.end_date) + 1, left = chDaysBetween(today, c.end_date);
  const when = state === "upcoming" ? t("Commence le {x} · {n} jours", { x: chDate(c.start_date), n: total })
    : state === "running" ? (left === 0 ? t("Dernier jour !") : t("Encore {n} jours · fin le {x}", { n: left + 1, x: chDate(c.end_date) }))
    : t("Terminé le {x}", { x: chDate(c.end_date) }) + (c.final ? "" : " · " + t("résultat définitif demain"));
  const people = t(c.accepted_count > 1 ? "{n} participants" : "{n} participant", { n: c.accepted_count })
    + (c.invited_count && state !== "ended" ? " · " + t(c.invited_count > 1 ? "{n} invités" : "{n} invité", { n: c.invited_count }) : "");
  const id = escHtml(c.id);
  const actions = invited
    ? `<button class="pbtn accept" onclick="tcRespond('${id}', 'accept')">Rejoindre</button><button class="pbtn decline" onclick="tcRespond('${id}', 'refuse')">Refuser</button>`
    : c.is_creator ? `<button class="pbtn remove" onclick="chDelete('${id}')">Supprimer</button>`
    : `<button class="pbtn decline" onclick="tcRespond('${id}', '${state === "ended" ? "leaveEnded" : "leave"}')">${state === "ended" ? "Retirer" : "Quitter"}</button>`;
  // Seulement pour soi : les autres ne savent pas qu'on est en pause
  const paused = !invited && state === "running" && typeof pauseCurrent === "function" && pauseCurrent();
  return `
    <div class="ch-card tc-card ${state}" id="tc-${id}">
      <div class="ch-head">
        <div class="ch-icon" aria-hidden="true">${c.mode === "duo" ? "🤜" : "🎯"}</div>
        <div class="ch-body">
          <div class="ch-title">${TC_NAMES[c.mode] === c.title ? t(c.title) : escHtml(c.title)}</div>
          <div class="ch-sub" translate="no">${TC_NAMES[c.mode] === c.title ? "" : t(TC_NAMES[c.mode]) + " · "}${t(m.label)}</div>
          <div class="ch-sub" translate="no">${escHtml(when)}</div>
          <div class="ch-sub" translate="no">${escHtml((invited ? t("Invitation de {x}", { x: c.creator_name || t("un ami") }) + " · " : "") + people)}</div>
        </div>
      </div>
      ${paused ? `<div class="ch-sub tc-pause">⏸️ ${t("Tu es en pause : le défi continue, sans obligation. Les autres n'en sont pas informés.")}</div>` : ""}
      ${invited ? tcInviteHtml(c) : c.mode === "duo" ? tcDuoHtml(c, state) : tcGroupHtml(c, state)}
      <div class="ch-actions">${actions}</div>
    </div>`;
}

document.addEventListener("toggle", e => { const id = e.target && e.target.dataset && e.target.dataset.tc; if (id) TC_OPEN[id] = e.target.open; }, true);
// Page restée ouverte après minuit : état des défis et scores relus au retour
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && CH_ME_ID && TC_DAY && TC_DAY !== tcToday() && navigator.onLine !== false) loadChallenges();
});
