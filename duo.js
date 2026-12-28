// Calosport — page Sport : séance à deux en direct (chantier 20, schema_v45).
// Pendant une séance en cours, on invite un ami accepté. S'il accepte, chacun voit les séries validées
// de l'autre, relues toutes les 5 secondes (fonction duo_state). Une invitation expire au bout de 15 min,
// une séance à deux au bout de 3 h ; terminer ou quitter sa séance y met fin pour les deux et les séries
// partagées sont effacées côté serveur. Les vraies séries restent dans workout_sets (privées).

const DUO = {
  state: null,          // dernier résultat de duo_state : { session, invites }
  friends: null,        // amis acceptés [{ id, name }]
  picking: false,       // liste des amis ouverte
  busy: false,
  timer: null,
  seenSets: null,       // nombre de séries de l'ami déjà vues (pour le petit message)
  dismissed: {},        // fins de séance à deux déjà vues / invitations refusées (id → true)
  ready: false
};

const duoLiveOpen = () => !!(typeof live !== "undefined" && live && document.getElementById("live-overlay")?.classList.contains("open"));
const duoSession = () => DUO.state && DUO.state.session;
const duoActive = () => { const s = duoSession(); return s && s.status === "active" ? s : null; };

// ---------- Relecture régulière ----------
async function duoRefresh(){
  if (document.hidden) return;
  let res;
  try { res = await supabaseClient.rpc("duo_state"); } catch(e){ return; }
  if (!res || res.error || !res.data) return; // hors ligne ou fonction absente : on n'affiche rien
  const prev = duoSession();
  DUO.state = res.data;
  DUO.ready = true;
  const s = duoSession();
  // Nouvelles séries de l'ami : petit message en bas de l'écran
  if (s && s.status === "active"){
    const n = (s.partner_sets || []).length;
    if (DUO.seenSets != null && prev && prev.id === s.id && n > DUO.seenSets && duoLiveOpen() && typeof showPRToast === "function"){
      showPRToast(`👥 ${s.partner_name} : ${duoSetText(s.partner_sets[0])}`, 3500);
    }
    DUO.seenSets = n;
  } else DUO.seenSets = null;
  // L'ami vient d'accepter : on le dit une fois
  if (prev && s && prev.id === s.id && prev.status === "invited" && s.status === "active" && duoLiveOpen() && typeof showPRToast === "function"){
    showPRToast(t("👥 {x} a rejoint ta séance !", { x: s.partner_name }), 3500);
  }
  duoRenderInvite();
  duoRenderPanel();
}

function duoSchedule(){
  clearTimeout(DUO.timer);
  const s = duoSession();
  const fast = duoLiveOpen() && s && (s.status === "active" || s.status === "invited");
  DUO.timer = setTimeout(async () => { await duoRefresh(); duoSchedule(); }, fast ? 5000 : 30000);
}

async function duoInit(){
  await duoRefresh();
  duoSchedule();
  document.addEventListener("visibilitychange", () => { if (!document.hidden){ duoRefresh(); duoSchedule(); } });
}

// ---------- Textes ----------
function duoSetText(x){
  if (!x) return "";
  const name = typeof nameEn === "function" ? nameEn(x.exercise) : x.exercise;
  let v;
  if (x.duration_sec != null || x.distance_km != null){
    const parts = [];
    if (x.duration_sec != null) parts.push(`${Math.round(x.duration_sec / 6) / 10} min`);
    if (x.distance_km != null) parts.push(`${Math.round(x.distance_km * 100) / 100} km`);
    v = parts.join(" · ");
  } else {
    const kg = x.weight_kg != null ? `${Math.round(kgToDisplayWeight(Number(x.weight_kg)) * 10) / 10} ${weightUnitLabel()}` : "";
    v = [kg, x.reps != null ? `${x.reps} reps` : ""].filter(Boolean).join(" × ");
  }
  return `${name}${x.is_warmup ? " (" + t("échauffement") + ")" : ""}${v ? " · " + v : ""}`;
}

function duoAgo(iso){
  const sec = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));
  if (sec < 60) return t("à l'instant");
  return t("il y a {n} min", { n: Math.round(sec / 60) });
}

// ---------- Invitation reçue (bandeau en haut, au-dessus de la séance en cours) ----------
function duoRenderInvite(){
  let box = document.getElementById("duo-invite");
  const inv = ((DUO.state && DUO.state.invites) || []).find(i => !DUO.dismissed[i.id]);
  if (!inv){ if (box) box.remove(); return; }
  if (!box){
    box = document.createElement("div");
    box.id = "duo-invite";
    box.className = "duo-invite";
    box.setAttribute("role", "alertdialog");
    document.body.appendChild(box);
  }
  if (box.dataset.id === inv.id) return;
  box.dataset.id = inv.id;
  box.innerHTML = `
    <div class="duo-invite-text"><b>👥 ${escHtml(t("{x} t'invite à une séance à deux", { x: inv.from_name }))}</b>
      <span>${t("Vous verrez en direct les séries validées de l'autre.")}</span></div>
    <div class="duo-invite-actions">
      <button type="button" class="duo-btn ghost" onclick="duoRespond('${inv.id}', false)">${t("Refuser")}</button>
      <button type="button" class="duo-btn" onclick="duoRespond('${inv.id}', true)">${t("Rejoindre")}</button>
    </div>`;
}

async function duoRespond(id, accept){
  if (DUO.busy) return;
  DUO.busy = true;
  const { error } = await supabaseClient.rpc("duo_respond", { p_session_id: id, p_accept: accept });
  DUO.busy = false;
  DUO.dismissed[id] = true;
  document.getElementById("duo-invite")?.remove();
  if (error){ appAlert(t("Cette invitation a expiré.")); await duoRefresh(); return; }
  await duoRefresh();
  duoSchedule();
  if (accept && !duoLiveOpen()){
    if (typeof currentWorkout !== "undefined" && currentWorkout && !currentWorkout.completed){
      if (await appConfirm(t("C'est parti ! Démarrer ta séance maintenant ?"), { ok: t("Démarrer") })) launchLiveSession();
    } else {
      appAlert(t("C'est parti ! Lance ta séance pour voir les séries de ton ami en direct."));
    }
  }
}

// ---------- Bloc « Séance à deux » dans la séance en cours ----------
// Appelé par renderLiveBody() de sport-live.js : renvoie un conteneur que duoRenderPanel() remplit.
function duoPanelHtml(){
  return `<div id="duo-panel" class="duo-panel-wrap">${duoPanelInner()}</div>`;
}

function duoRenderPanel(){
  const el = document.getElementById("duo-panel");
  if (el) el.innerHTML = duoPanelInner();
}

function duoPanelInner(){
  if (!DUO.ready || (typeof trialOn === "function" && trialOn())) return "";
  const s = duoSession();
  if (s && s.status === "active"){
    const sets = (s.partner_sets || []).slice(0, 4);
    const lines = sets.length
      ? sets.map(x => `<li><span translate="no">${escHtml(duoSetText(x))}</span><small>${duoAgo(x.at)}</small></li>`).join("")
      : `<li class="duo-empty">${t("Pas encore de série validée.")}</li>`;
    return `<div class="duo-panel live">
      <div class="duo-head"><b><span class="duo-dot" aria-hidden="true"></span>${escHtml(t("En direct avec {x}", { x: s.partner_name }))}</b>
        <button type="button" class="duo-link" onclick="duoLeave()">${t("Quitter")}</button></div>
      <ul class="duo-sets">${lines}</ul>
      ${(s.partner_sets || []).length > 4 ? `<div class="duo-more">${t("{n} séries validées par ton ami", { n: s.partner_sets.length })}</div>` : ""}
    </div>`;
  }
  if (s && s.status === "invited"){
    return `<div class="duo-panel">
      <div class="duo-head"><b>⏳ ${escHtml(t("En attente de {x}…", { x: s.partner_name }))}</b>
        <button type="button" class="duo-link" onclick="duoLeave()">${t("Annuler")}</button></div>
      <div class="duo-note">${t("L'invitation expire dans 15 minutes.")}</div>
    </div>`;
  }
  if (s && (s.status === "ended" || s.status === "declined") && s.ended_by_partner && !DUO.dismissed[s.id]){
    const msg = s.status === "declined"
      ? t("{x} a refusé l'invitation.", { x: s.partner_name })
      : t("{x} a terminé la séance à deux.", { x: s.partner_name });
    return `<div class="duo-panel">
      <div class="duo-head"><b>👥 ${escHtml(msg)}</b>
        <button type="button" class="duo-link" onclick="duoDismiss('${s.id}')">${t("OK")}</button></div>
    </div>`;
  }
  if (DUO.picking) return duoPickerHtml();
  return `<button type="button" class="duo-start" onclick="duoOpenPicker()">👥 ${t("Séance à deux")}</button>`;
}

function duoPickerHtml(){
  if (!DUO.friends) return `<div class="duo-panel"><div class="duo-note">${t("Chargement…")}</div></div>`;
  const list = DUO.friends.length
    ? DUO.friends.map(f => `<button type="button" class="duo-friend" onclick="duoInvite('${f.id}')"><span translate="no">${escHtml(f.name)}</span><span class="duo-friend-go">${t("Inviter")}</span></button>`).join("")
    : `<div class="duo-note">${t("Ajoute d'abord des amis dans l'onglet Social.")}</div>`;
  return `<div class="duo-panel">
    <div class="duo-head"><b>👥 ${t("Inviter un ami à s'entraîner avec toi")}</b>
      <button type="button" class="duo-link" onclick="duoClosePicker()">${t("Fermer")}</button></div>
    <div class="duo-note">${t("Chacun voit en direct les séries validées de l'autre, jusqu'à la fin de la séance (3 h au plus). Rien d'autre n'est partagé.")}</div>
    <div class="duo-friends">${list}</div>
  </div>`;
}

async function duoOpenPicker(){
  DUO.picking = true;
  duoRenderPanel();
  if (!DUO.friends){
    const { data } = await supabaseClient.rpc("get_friends_list");
    DUO.friends = (data || []).filter(f => f.status === "accepted")
      .map(f => ({ id: f.friend_id, name: f.full_name || f.username || t("Ami") }));
  }
  duoRenderPanel();
}

function duoClosePicker(){ DUO.picking = false; duoRenderPanel(); }

async function duoInvite(friendId){
  if (DUO.busy) return;
  DUO.busy = true;
  const { error } = await supabaseClient.rpc("duo_invite", { p_friend_id: friendId });
  DUO.busy = false;
  if (error){ appAlert(t("Invitation impossible : {x}", { x: t(error.message || "erreur") })); return; }
  DUO.picking = false;
  await duoRefresh();
  duoSchedule();
}

async function duoLeave(){
  const s = duoSession();
  if (!s) return;
  if (s.status === "active" && !(await appConfirm(t("Quitter la séance à deux ? Ton ami ne verra plus tes séries."), { ok: t("Quitter") }))) return;
  await duoEnd();
}

// Fin de la séance à deux (aussi appelée à la fin / à l'abandon de la séance en cours)
async function duoEnd(){
  const s = duoSession();
  if (!s || (s.status !== "active" && s.status !== "invited")) return;
  DUO.dismissed[s.id] = true;
  try { await supabaseClient.rpc("duo_end", { p_session_id: s.id }); } catch(e){}
  await duoRefresh();
  duoSchedule();
}

function duoDismiss(id){ DUO.dismissed[id] = true; duoRenderPanel(); }

// Série validée dans la séance en cours → partagée avec l'ami (sans attendre, sans bloquer)
function duoShareSet(exo, set){
  const s = duoActive();
  if (!s || !exo || !set) return;
  supabaseClient.rpc("duo_add_set", {
    p_session_id: s.id, p_exercise: exo.name, p_set_number: set.set_number ?? null, p_is_warmup: !!set.isWarmup,
    p_weight_kg: exo.cardio ? null : set.weight_kg, p_reps: exo.cardio ? null : set.reps,
    p_duration_sec: exo.cardio ? set.duration_sec : null, p_distance_km: exo.cardio ? set.distance_km : null
  }).then(() => {}, () => {});
}
