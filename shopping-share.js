// Calosport — liste de courses partagée avec des amis (chantier 35, page Recettes → 🛒 Courses).
// Le propriétaire invite un ou plusieurs amis acceptés ; chacun voit la même liste, peut cocher / ajouter / retirer.
// Serveur (schema_v71) : get_shopping_share, shopping_share_invite, shopping_share_respond, shopping_share_leave,
// shopping_share_apply (modifications envoyées une par une, avec un identifiant : pas de doublon si on renvoie).
// La liste personnelle d'un membre (meal_plans.shopping) n'est jamais touchée : il la retrouve en quittant.
// Relecture toutes les 20 s quand l'onglet Courses est affiché, et au retour sur la page.
// Hors ligne : copie de la liste commune et des modifications en attente dans localStorage, envoyées au retour du réseau.
// Utilise MP, mpLoaded, renderShopping, loadMealPlan, saveMealPlan (courses.js), escHtml, appAlert, appConfirm, t.

const SHS = { share: null, invitations: [], own: null, pending: [], loaded: false, offline: false, at: null, busy: false };
let shsTimer = null, shsFlushTimer = null, shsFriends = null;
const shsKey = () => "calosport-shopshare-" + (currentUser ? currentUser.id : "x");

function shsSaveLocal(){
  try { localStorage.setItem(shsKey(), JSON.stringify({ share: SHS.share, invitations: SHS.invitations, pending: SHS.pending, at: SHS.at })); } catch (e) {}
}
function shsLoadLocal(){
  try { return JSON.parse(localStorage.getItem(shsKey()) || "null"); } catch (e) { return null; }
}
// Liste personnelle à enregistrer dans meal_plans (appelée par saveMealPlan)
function shsOwnShopping(){ return SHS.share && SHS.share.role === "member" ? (SHS.own || []) : MP.shopping; }
const shsId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// Mêmes règles que shopping_share_apply côté serveur (pour afficher tout de suite les modifications en attente)
function shsApplyLocal(items, ops){
  let list = items.map(x => ({ ...x }));
  ops.forEach(o => {
    if (o.op === "set" && o.item){ list = list.filter(x => x.k !== o.item.k); list.push({ ...o.item }); }
    else if (o.op === "merge" && o.item){
      const cur = list.find(x => x.k === o.item.k && !x.m);
      if (cur){ cur.g = (cur.g || 0) + (o.item.g || 0); cur.c = false; } else list.push({ ...o.item, c: false });
    }
    else if (o.op === "check") list.forEach(x => { if (x.k === o.k) x.c = !!o.c; });
    else if (o.op === "remove") list = list.filter(x => x.k !== o.k);
    else if (o.op === "remove_checked") list = list.filter(x => !x.c);
    else if (o.op === "clear") list = [];
    else if (o.op === "replace_auto") list = list.filter(x => x.m).concat(o.items || []);
  });
  return list;
}
// Affiche la liste commune (+ modifications pas encore envoyées)
function shsShow(){
  if (!SHS.share) return;
  MP.shopping = shsApplyLocal(Array.isArray(SHS.share.items) ? SHS.share.items : [], SHS.pending);
  renderShopping();
}

// Appelée par courses.js à chaque modification de la liste
function shsOp(op){
  if (!SHS.share) return;
  SHS.pending.push({ id: shsId(), ...op });
  shsSaveLocal();
  clearTimeout(shsFlushTimer);
  shsFlushTimer = setTimeout(shsFlush, 400);
}

function shsNetErr(error){
  const m = String(error && (error.message || error) || "");
  return !navigator.onLine || /fetch|network|réseau|offline|timeout|Failed/i.test(m);
}

async function shsFlush(){
  if (!SHS.share || !SHS.pending.length || SHS.busy) return;
  SHS.busy = true;
  const sent = SHS.pending.slice(0, 200);
  const { data, error } = await supabaseClient.rpc("shopping_share_apply", { p_ops: sent });
  SHS.busy = false;
  if (error){
    if (shsNetErr(error)){ SHS.offline = true; shsRender(); return; }
    // partage terminé entre-temps (ou modification refusée) : on relit l'état du serveur
    SHS.pending = SHS.pending.filter(o => !sent.includes(o));
    shsSaveLocal();
    if (/introuvable/i.test(error.message || "")) return shsRefresh(true);
    appAlert(t("Modification non enregistrée : {x}", { x: error.message || "" }));
    return shsRefresh(true);
  }
  SHS.pending = SHS.pending.filter(o => !sent.includes(o));
  SHS.offline = false;
  if (data && Array.isArray(data.items)){ SHS.share.items = data.items; SHS.share.version = data.version; }
  SHS.at = Date.now();
  shsSaveLocal();
  shsShow();
  if (SHS.pending.length) shsFlush();
}

// Relit la liste partagée et les invitations (force : même si l'onglet n'est pas affiché)
async function shsRefresh(force){
  if (!currentUser || !mpLoaded) return;
  if (SHS.pending.length){ await shsFlush(); if (SHS.pending.length && SHS.offline) return; }
  const wasShared = !!SHS.share, wasMember = SHS.share && SHS.share.role === "member";
  const { data, error } = await supabaseClient.rpc("get_shopping_share");
  if (error || !data){
    // hors ligne : on garde la copie
    if (!SHS.loaded){
      const loc = shsLoadLocal();
      if (loc){ SHS.share = loc.share || null; SHS.invitations = loc.invitations || []; SHS.pending = loc.pending || []; SHS.at = loc.at || null; }
      if (SHS.share){ if (SHS.share.role === "member") SHS.own = MP.shopping; shsShow(); }
    }
    SHS.loaded = true; SHS.offline = true; shsRender();
    return;
  }
  SHS.offline = false;
  SHS.invitations = Array.isArray(data.invitations) ? data.invitations : [];
  const share = data.share || null;
  if (share && share.role === "member" && !wasMember && SHS.own == null) SHS.own = MP.shopping;   // on garde sa propre liste de côté
  SHS.share = share;
  SHS.at = Date.now();
  if (!share) SHS.pending = [];
  else if (!SHS.loaded){
    // Modifications faites avant de quitter la page (ou avant une déconnexion à distance) : envoyées maintenant
    const loc = shsLoadLocal(), locId = loc && (loc.shareId || (loc.share && loc.share.id));
    if (loc && locId === share.id && Array.isArray(loc.pending)){
      const have = new Set(SHS.pending.map(o => o.id));
      SHS.pending = loc.pending.filter(o => !have.has(o.id)).concat(SHS.pending);
      if (SHS.pending.length) setTimeout(shsFlush, 0);
    }
  }
  SHS.loaded = true;
  shsSaveLocal();
  if (share) shsShow();
  else if (wasShared){
    // partage terminé (quitté, arrêté, amitié supprimée) : retour à sa propre liste
    if (wasMember){ MP.shopping = SHS.own || []; SHS.own = null; renderShopping(); }
    else await loadMealPlan();
  }
  shsRender();
}

// ---------- affichage du bandeau de partage ----------
function shsRender(){
  const box = document.getElementById("shs-box");
  if (!box) return;
  if (!SHS.loaded){ box.innerHTML = ""; return; }
  const parts = [];
  SHS.invitations.forEach(inv => {
    parts.push(`<div class="shs-invite"><div>📩 ${t("{x} te propose de partager sa liste de courses.", { x: `<b translate="no">${escHtml(inv.owner_name)}</b>` })}
      <small>${t("Ta propre liste est gardée de côté : tu la retrouves en quittant.")}</small></div>
      <div class="shs-btns"><button type="button" class="mp-mini" onclick="shsRespond('${inv.share_id}', true, this)">${t("Rejoindre")}</button>
      <button type="button" class="mp-mini" onclick="shsRespond('${inv.share_id}', false, this)">${t("Refuser")}</button></div></div>`);
  });
  const s = SHS.share;
  if (!s){
    parts.push(`<button type="button" class="mp-mini shs-start" onclick="shsOpenInvite()">👥 ${t("Partager avec un ami")}</button>`);
  } else {
    let who;
    if (s.role === "owner"){
      const names = (s.members || []).map(m => `<span translate="no">${escHtml(m.name)}</span>` + (m.status === "invited" ? ` <em>(${t("invitation envoyée")})</em>` : ""));
      who = t("Liste partagée avec {x}", { x: names.join(", ") });
    } else {
      who = t("Liste de {x}", { x: `<span translate="no">${escHtml(s.owner_name)}</span>` })
        + (s.others ? " " + t(s.others > 1 ? "et {n} autres personnes" : "et {n} autre personne", { n: s.others }) : "");
    }
    const time = SHS.at ? new Date(SHS.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";
    const status = SHS.offline
      ? `⚠️ ${t("Hors ligne : tes changements partiront au retour du réseau.")}`
      : (time ? t("Mise à jour à {x}", { x: time }) + " · " : "") + t("Tout le monde voit les mêmes articles.");
    parts.push(`<div class="shs-on"><div class="shs-who">👥 ${who}</div><div class="shs-status">${status}</div>
      <div class="shs-btns">${s.role === "owner" ? `<button type="button" class="mp-mini" onclick="shsOpenInvite()">+ ${t("Inviter")}</button>
        <button type="button" class="mp-mini" onclick="shsRefresh(true)" aria-label="${t("Actualiser")}">🔄</button>
        <button type="button" class="mp-mini danger" onclick="shsLeave(this)">${t("Arrêter le partage")}</button>`
      : `<button type="button" class="mp-mini" onclick="shsRefresh(true)" aria-label="${t("Actualiser")}">🔄</button>
        <button type="button" class="mp-mini danger" onclick="shsLeave(this)">${t("Quitter la liste")}</button>`}</div></div>`);
  }
  box.innerHTML = parts.join("");
}

async function shsRespond(id, accept, btn){
  if (btn) btn.disabled = true;
  const { error } = await supabaseClient.rpc("shopping_share_respond", { p_share_id: id, p_accept: accept });
  if (error){ if (btn) btn.disabled = false; appAlert(shsNetErr(error) ? "Pas de réseau : réessaie plus tard." : error.message); return; }
  await shsRefresh(true);
}

async function shsLeave(btn){
  const owner = SHS.share && SHS.share.role === "owner";
  if (!await appConfirm(owner
      ? "Arrêter le partage ? Tes amis ne verront plus ta liste. Tu gardes la liste telle qu'elle est."
      : "Quitter cette liste partagée ? Tu retrouves ta propre liste de courses.", { ok: owner ? "Arrêter" : "Quitter", danger: true })) return;
  if (SHS.pending.length) await shsFlush();
  if (btn) btn.disabled = true;
  const { error } = await supabaseClient.rpc("shopping_share_leave");
  if (error){ if (btn) btn.disabled = false; appAlert(shsNetErr(error) ? "Pas de réseau : réessaie plus tard." : error.message); return; }
  await shsRefresh(true);
}

// ---------- fenêtre d'invitation ----------
function shsOverlay(){
  let ov = document.getElementById("shs-overlay");
  if (ov) return ov;
  ov = document.createElement("div");
  ov.className = "rec-overlay shs-overlay";
  ov.id = "shs-overlay";
  ov.innerHTML = `<div class="shs-sheet" role="dialog" aria-modal="true" aria-labelledby="shs-title">
      <div class="shs-title" id="shs-title">👥 Partager ma liste de courses</div>
      <div class="shs-friends" id="shs-friends"><div class="shs-note">Chargement…</div></div>
      <div class="shs-note">Tes amis voient seulement les articles de ta liste de courses (noms, quantités, cochés). Pas ton plan de repas, ni tes objectifs, ni ton poids. Chacun peut cocher, ajouter ou retirer des articles, et arrêter à tout moment.</div>
      <div class="shs-actions">
        <button type="button" class="mp-mini" onclick="shsCloseInvite()">Annuler</button>
        <button type="button" class="rec-create-btn" id="shs-go" disabled onclick="shsSendInvite(this)">Inviter</button>
      </div></div>`;
  ov.addEventListener("click", e => { if (e.target === ov) shsCloseInvite(); });
  document.body.appendChild(ov);
  return ov;
}
function shsCloseInvite(){ const ov = document.getElementById("shs-overlay"); if (ov) ov.classList.remove("open"); }
async function shsOpenInvite(){
  const ov = shsOverlay();
  ov.classList.add("open");
  const box = document.getElementById("shs-friends"), go = document.getElementById("shs-go");
  go.disabled = true;
  box.innerHTML = `<div class="shs-note">Chargement…</div>`;
  if (!shsFriends){
    const { data, error } = await supabaseClient.rpc("get_friends_list");
    if (error){ box.innerHTML = `<div class="shs-note">${t(shsNetErr(error) ? "Pas de réseau : réessaie plus tard." : "Impossible de charger tes amis.")}</div>`; return; }
    shsFriends = (data || []).filter(f => f.status === "accepted").map(f => ({ id: f.friend_id, name: f.full_name || f.username || "Ami" }));
  }
  const already = new Set(((SHS.share && SHS.share.members) || []).map(m => m.id));
  const list = shsFriends.filter(f => !already.has(f.id));
  if (!list.length){
    box.innerHTML = `<div class="shs-note">${shsFriends.length ? t("Tous tes amis sont déjà invités.") : t("Ajoute d'abord un ami dans Social (amitié acceptée) pour partager ta liste.")}</div>`;
    return;
  }
  box.innerHTML = list.map(f => `<label class="shs-friend"><input type="checkbox" value="${escHtml(f.id)}" onchange="shsPickChange()"><span translate="no">${escHtml(f.name)}</span></label>`).join("");
}
function shsPickChange(){
  document.getElementById("shs-go").disabled = !document.querySelectorAll("#shs-friends input:checked").length;
}
async function shsSendInvite(btn){
  const ids = [...document.querySelectorAll("#shs-friends input:checked")].map(i => i.value);
  if (!ids.length) return;
  btn.disabled = true;
  if (SHS.pending.length) await shsFlush();
  const { error } = await supabaseClient.rpc("shopping_share_invite", { p_friend_ids: ids, p_items: MP.shopping });
  btn.disabled = false;
  if (error){ appAlert(shsNetErr(error) ? "Pas de réseau : réessaie plus tard." : error.message); return; }
  shsCloseInvite();
  await shsRefresh(true);
  appAlert(t(ids.length > 1 ? "Invitation envoyée à {n} amis. Ils la verront en ouvrant leur liste de courses." : "Invitation envoyée. Ton ami la verra en ouvrant sa liste de courses.", { n: ids.length }));
}

// ---------- démarrage et relecture régulière ----------
(function(){
  const base = loadMealPlan;
  loadMealPlan = async function(){ await base(); if (!SHS.loaded) await shsRefresh(true); };
  const visible = () => document.visibilityState === "visible" && !document.getElementById("tab-courses")?.hidden;
  shsTimer = setInterval(() => { if (SHS.loaded && visible() && (SHS.share || SHS.invitations.length || SHS.pending.length)) shsRefresh(); }, 20000);
  document.addEventListener("visibilitychange", () => { if (SHS.loaded && document.visibilityState === "visible") shsRefresh(); });
  window.addEventListener("online", () => { if (SHS.loaded) shsRefresh(); });
})();
