// ================= DÉFIS ENTRE AMIS (social.html) =================
// Données : tables challenges / challenge_participants (schema_v37), uniquement via les fonctions RPC
// create_challenge, respond_challenge, delete_challenge, get_my_challenges, get_challenge_scores.
// Le serveur ne renvoie que le score de chacun (jamais le détail des séances, repas ou verres d'eau).

const CHALLENGE_METRICS = {
  workouts:  { icon: "🏋️", label: "Séances terminées", title: "Le plus de séances" },
  meal_days: { icon: "🍽️", label: "Jours avec repas notés", title: "Le plus de jours notés" },
  water_ml:  { icon: "💧", label: "Eau bue", title: "Le plus d'eau bue" },
  xp:        { icon: "⚡", label: "XP gagnée", title: "Le plus d'XP" }
};

let CH_ME_ID = null;
let CH_FRIENDS = [];         // amis acceptés { id, name }
const CH_OPEN = new Set();   // défis dont le classement est ouvert

function chFormatScore(metric, v){
  const n = Number(v) || 0;
  if (metric === "water_ml") return (n / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " L";
  if (metric === "workouts") return n + (n > 1 ? " séances" : " séance");
  if (metric === "meal_days") return n + (n > 1 ? " jours" : " jour");
  return n.toLocaleString("fr-FR") + " XP";
}

function chDate(iso){
  return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function chDaysBetween(a, b){
  return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);
}

// État d'un défi : à venir, en cours, terminé
function chState(c){
  const today = c.mode ? tcToday() : localISODate();   // défi d'équipe : jour de Paris, comme le serveur
  if (today < c.start_date) return "upcoming";
  if (today > c.end_date) return "ended";
  return "running";
}

// ---------- formulaire de création ----------
function chToggleForm(show){
  const form = document.getElementById("ch-form");
  const open = show === undefined ? form.style.display === "none" : show;
  form.style.display = open ? "block" : "none";
  document.getElementById("ch-new-btn").style.display = open ? "none" : "";
  if (open){ chRenderFriendPicker(); if (typeof tcSetMode === "function") tcSetMode(TC_MODE); }
}

function chRenderFriendPicker(){
  const box = document.getElementById("ch-friends");
  if (!CH_FRIENDS.length){
    box.innerHTML = `<div class="search-msg">Ajoute d'abord des amis pour les défier.
      <button type="button" class="link-btn btn-reset" onclick="switchSocialTab('amis')">Aller dans Amis →</button></div>`;
    return;
  }
  box.innerHTML = CH_FRIENDS.map(f => `
    <label class="ch-friend">
      <input type="checkbox" value="${f.id}">
      <span>${escHtml(f.name)}</span>
    </label>`).join("");
}

function chStartDate(choice){
  const d = new Date();
  if (choice === "monday"){
    const add = ((8 - d.getDay()) % 7) || 7; // lundi prochain
    d.setDate(d.getDate() + add);
  }
  return localISODate(d);
}

async function chCreate(btn){
  if (typeof TC_MODE !== "undefined" && TC_MODE !== "solo") return tcCreate(btn);
  const metric = document.getElementById("ch-metric").value;
  const days = parseInt(document.getElementById("ch-duration").value, 10) || 7;
  const start = chStartDate(document.getElementById("ch-start").value);
  const endD = new Date(start + "T12:00:00");
  endD.setDate(endD.getDate() + days - 1);
  const end = localISODate(endD);
  const title = (document.getElementById("ch-title").value || "").trim() || CHALLENGE_METRICS[metric].title;
  const ids = [...document.querySelectorAll("#ch-friends input:checked")].map(i => i.value);

  if (!ids.length){ appAlert("Choisis au moins un ami à défier."); return; }
  if (title.length > 60){ appAlert("Le nom du défi est trop long (60 caractères maximum)."); return; }

  btn.disabled = true;
  const { error } = await supabaseClient.rpc("create_challenge", {
    p_title: title, p_metric: metric, p_start: start, p_end: end, p_friend_ids: ids
  });
  btn.disabled = false;
  if (error){ appAlert("Impossible de créer le défi : " + error.message); return; }

  document.getElementById("ch-title").value = "";
  chToggleForm(false);
  await loadChallenges();
}

// ---------- réponses / suppression ----------
async function chRespond(id, accept){
  if (!accept){
    const ok = await appConfirm("Quitter ce défi ?", { ok: "Quitter", danger: true });
    if (!ok) return;
  }
  const { error } = await supabaseClient.rpc("respond_challenge", { p_challenge_id: id, p_accept: accept });
  if (error){ appAlert("Erreur : " + error.message); return; }
  if (accept) CH_OPEN.add(id);
  await loadChallenges();
}

async function chDelete(id){
  const ok = await appConfirm("Supprimer ce défi pour tous les participants ?", { ok: "Supprimer", danger: true });
  if (!ok) return;
  const { error } = await supabaseClient.rpc("delete_challenge", { p_challenge_id: id });
  if (error){ appAlert("Erreur : " + error.message); return; }
  await loadChallenges();
}

// ---------- classement d'un défi ----------
async function chToggleScores(id, metric, state){
  const box = document.getElementById("ch-scores-" + id);
  if (!box) return;
  if (CH_OPEN.has(id) && box.dataset.loaded){
    CH_OPEN.delete(id);
    box.style.display = "none";
    box.dataset.loaded = "";
    return;
  }
  CH_OPEN.add(id);
  box.style.display = "block";
  box.innerHTML = `<div class="empty-state">Chargement…</div>`;
  const { data, error } = await supabaseClient.rpc("get_challenge_scores", { p_challenge_id: id });
  if (error){ box.innerHTML = `<div class="empty-state">Erreur : ${escHtml(error.message)}</div>`; return; }
  box.dataset.loaded = "1";

  const rows = (data || []).filter(r => r.status === "accepted")
    .map(r => ({ ...r, score: Number(r.score) || 0 }))
    .sort((a, b) => b.score - a.score);
  const waiting = (data || []).filter(r => r.status !== "accepted");
  const best = rows.length ? rows[0].score : 0;
  const medals = ["🥇", "🥈", "🥉"];

  let html = "";
  if (state === "ended"){
    const winners = rows.filter(r => r.score === best && best > 0);
    html += `<div class="ch-winner">${winners.length
      ? "🏆 " + (winners.length > 1 ? "Gagnants ex æquo : " : "Gagnant : ") + winners.map(chName).join(", ")
      : "Défi terminé sans gagnant (aucun point marqué)."}</div>`;
  }
  html += rows.map((r, i) => {
    const isMe = r.user_id === CH_ME_ID;
    const pos = i > 0 && r.score === rows[i - 1].score ? "=" : (medals[i] || (i + 1));
    return `
      <div class="rank-row ${isMe ? "me" : ""}">
        <div class="rank-pos">${pos}</div>
        <div class="rank-avatar">${escHtml(initial(r.full_name || r.username || "•"))}</div>
        <div class="rank-body">
          <div class="rank-name">${chName(r)} ${isMe ? '<span class="rank-me-tag">Toi</span>' : ""}</div>
        </div>
        <div class="rank-xp">${chFormatScore(metric, r.score)}</div>
      </div>`;
  }).join("");
  if (waiting.length){
    html += `<div class="ch-waiting">En attente de réponse : ${waiting.some(w => w.full_name || w.username) ? waiting.map(w => escHtml(w.full_name || w.username || "?")).join(", ") : waiting.length}</div>`;
  }
  box.innerHTML = html || `<div class="empty-state">Personne pour l'instant.</div>`;
}

// ---------- liste des défis ----------
function chCard(c){
  const m = CHALLENGE_METRICS[c.metric] || CHALLENGE_METRICS.xp;
  const state = chState(c);
  const total = chDaysBetween(c.start_date, c.end_date) + 1;
  let when;
  if (state === "upcoming") when = `Commence le ${chDate(c.start_date)} · ${total} jours`;
  else if (state === "running"){
    const left = chDaysBetween(localISODate(), c.end_date);
    when = left === 0 ? "Dernier jour !" : `Encore ${left + 1} jours · fin le ${chDate(c.end_date)}`;
  } else when = `Terminé le ${chDate(c.end_date)}`;

  const isCreator = c.creator_id === CH_ME_ID;
  const invited = c.my_status === "invited";
  const people = `${c.accepted_count} participant${c.accepted_count > 1 ? "s" : ""}` +
    (c.invited_count > 0 ? ` · ${c.invited_count} invité${c.invited_count > 1 ? "s" : ""}` : "");

  let actions;
  if (invited){
    actions = `
      <button class="pbtn accept" onclick="chRespond('${c.id}', true)">Relever le défi</button>
      <button class="pbtn decline" onclick="chRespond('${c.id}', false)">Refuser</button>`;
  } else {
    actions = `
      <button class="pbtn add" onclick="chToggleScores('${c.id}', '${c.metric}', '${state}')">Classement</button>
      ${isCreator
        ? `<button class="pbtn remove" onclick="chDelete('${c.id}')">Supprimer</button>`
        : `<button class="pbtn decline" onclick="chRespond('${c.id}', false)">Quitter</button>`}`;
  }

  return `
    <div class="ch-card ${state}">
      <div class="ch-head">
        <div class="ch-icon" aria-hidden="true">${m.icon}</div>
        <div class="ch-body">
          <div class="ch-title">${escHtml(c.title)}</div>
          <div class="ch-sub">${m.label} · ${when}</div>
          <div class="ch-sub">${invited ? "Invitation de " + escHtml(c.creator_name || "un ami") + " · " : ""}${people}</div>
        </div>
      </div>
      <div class="ch-actions">${actions}</div>
      <div class="ch-scores" id="ch-scores-${c.id}" style="display:none;"></div>
    </div>`;
}

// Nom d'un participant ; absent (personne bloquée, compte sans nom) : « Participant »
function chName(r){ return escHtml(r.full_name || r.username || t("Participant")); }

async function loadChallenges(){
  const listEl = document.getElementById("ch-list");
  if (!listEl) return;
  const [{ data, error }, team] = await Promise.all([supabaseClient.rpc("get_my_challenges"),
    typeof tcLoad === "function" ? tcLoad() : { list: [], error: null }]);
  if (error && typeof tcOffline === "function" && tcOffline(error)){
    listEl.innerHTML = `<div class="empty-state">Pas de connexion : tes défis s'afficheront au retour du réseau. Ce que tu notes en attendant comptera.</div>`;
    return;
  }
  if (error){ listEl.innerHTML = `<div class="empty-state">Erreur : ${escHtml(error.message)}</div>`; return; }

  const all = data || [];
  // défis d'équipe (team-challenges.js) mêlés aux autres, le plus loin de sa fin d'abord comme avant
  const both = team.list.length ? all.concat(team.list).sort((a, b) => a.end_date < b.end_date ? 1 : a.end_date > b.end_date ? -1 : 0) : all;
  const card = c => c.mode ? tcCard(c) : chCard(c);
  const invites = both.filter(c => c.my_status === "invited" && chState(c) !== "ended");
  const active = both.filter(c => c.my_status === "accepted" && chState(c) !== "ended");
  const ended = both.filter(c => c.my_status === "accepted" && chState(c) === "ended");
  const teamError = team.error ? `<div class="empty-state">Les défis d'équipe n'ont pas pu être chargés.</div>` : "";

  // pastille sur l'onglet quand une invitation attend
  const tab = document.getElementById("social-tab-defis");
  if (tab) tab.classList.toggle("has-badge", invites.length > 0);

  if (!both.length){
    listEl.innerHTML = teamError || `<div class="empty-state">Aucun défi pour l'instant.<br>Lance-en un à tes amis : le plus de séances, d'eau bue… sur une semaine ou un mois.</div>`;
    return;
  }
  let html = teamError;
  if (invites.length) html += `<div class="section-title">Invitations</div>` + invites.map(card).join("");
  if (active.length) html += `<div class="section-title">En cours et à venir</div>` + active.map(card).join("");
  if (ended.length) html += `<div class="section-title">Terminés</div>` + ended.slice(0, 10).map(card).join("");
  listEl.innerHTML = html;

  // rouvrir les classements qui étaient ouverts
  [...CH_OPEN].forEach(id => {
    const c = all.find(x => x.id === id && x.my_status === "accepted");
    if (!c){ CH_OPEN.delete(id); return; }
    CH_OPEN.delete(id);
    chToggleScores(id, c.metric, chState(c));
  });
}

// Appelée par l'initialisation de social.html
async function initChallenges(meId){
  CH_ME_ID = meId;
  const { data } = await supabaseClient.rpc("get_friends_list");
  CH_FRIENDS = (data || []).filter(f => f.status === "accepted")
    .map(f => ({ id: f.friend_id, name: f.full_name || f.username || "Ami" }));
  await loadChallenges();
  if (new URLSearchParams(location.search).get("tab") === "defis") switchSocialTab("defis");
}
