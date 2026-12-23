// Calosport — encourager un ami (chantier 77, schema_v81), chargé par social.html.
// Social → Amis : « 💪 Encourager » sur un ami accepté → une phrase au choix (jamais de texte libre), une fois par
// jour et par ami, 10 par jour en tout (vérifié par le serveur, RPC send_cheer).
// Reçus : « 💪 Tes amis t'encouragent » en haut de Social → Flux, pendant 7 jours. La notification part de la tâche
// horaire send-reminders (jamais entre 21 h et 8 h) ; réglage notif_settings.hours.cheers dans Réglages → Notifications.
// L'expéditeur ne sait jamais si l'autre a coupé ses notifications, est en pause ou a lu.

// Ajouter une phrase : ici, dans i18n-en.js, dans send-reminders (CHEER_TEXT, FR et EN) et dans les deux listes
// de la base (contrainte de la table cheers et fonction send_cheer).
const CHEER_PHRASES = {
  bravo: "Bravo, continue comme ça !",
  courage: "Courage, tu vas y arriver !",
  ensemble: "Je suis avec toi !",
  pas: "Un petit pas chaque jour, ça paie !",
  energie: "Je t'envoie plein d'énergie !",
  repos: "Prends soin de toi, le repos compte aussi !",
};
const CHEERS_SHOWN = 3;       // au-delà : repliés
let CHEERS_RECEIVED = [];
let CHEERS_SENT = new Set();  // amis déjà encouragés aujourd'hui
let cheersLoadedAt = 0;

// ===================== ENVOYER =====================
function cheerBtn(id, name){
  const done = CHEERS_SENT.has(id);
  return `<button type="button" class="pbtn accept cheer" data-id="${escHtml(id)}" data-name="${escHtml(name || "")}" onclick="cheerOpen(this)"${done ? " disabled" : ""}>${done ? "Encouragé ✓" : "💪 Encourager"}</button>`;
}

function cheerRefreshButtons(){
  document.querySelectorAll(".pbtn.cheer").forEach(b => {
    b.disabled = CHEERS_SENT.has(b.dataset.id);
    b.textContent = b.disabled ? "Encouragé ✓" : "💪 Encourager";
  });
}

function cheerOpen(btn){
  const { id, name } = btn.dataset;
  const d = document.createElement("dialog");
  d.className = "qr-dialog cheer-dialog";
  d.setAttribute("aria-labelledby", "cheer-title");
  d.innerHTML = `
    <h2 id="cheer-title" translate="no">${escHtml(t("Encourager {x}", { x: name || t("cette personne") }))}</h2>
    <p>Choisis un message, il part tout de suite. Une fois par jour et par ami.</p>
    <div class="cheer-choices">${Object.entries(CHEER_PHRASES).map(([k, s]) => `<button type="button" data-k="${k}">${s}</button>`).join("")}</div>
    <p>Ton ami le verra dans Social, et par notification s'il les a activées (jamais entre 21 h et 8 h).</p>
    <button type="button" class="pbtn decline cheer-cancel">Annuler</button>`;
  d.querySelector(".cheer-cancel").onclick = () => d.close();
  d.querySelectorAll(".cheer-choices button").forEach(b => { b.onclick = () => cheerSend(id, b.dataset.k, d); });
  d.addEventListener("click", e => { if (e.target === d) d.close(); });
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  d.showModal();
}

async function cheerSend(id, phrase, d){
  if (!navigator.onLine){ appAlert("Pas de connexion : réessaie quand tu auras du réseau."); return; }
  const buttons = d.querySelectorAll(".cheer-choices button");
  buttons.forEach(b => { b.disabled = true; });
  let data = null, error = null;
  try { ({ data, error } = await supabaseClient.rpc("send_cheer", { p_friend_id: id, p_phrase: phrase })); }
  catch (e){ error = e; }
  if (error || !data || !data.ok){
    buttons.forEach(b => { b.disabled = false; });
    // réponse du serveur (limite, plus amis) : inutile de choisir une autre phrase
    if (data && data.error) d.close();
    await appAlert((data && data.error) || "Ton encouragement n'est pas parti. Réessaie.");
    if (data && data.error) loadFriends();
    return;
  }
  CHEERS_SENT.add(id);
  d.close();
  cheerRefreshButtons();
}

// ===================== REÇUS (Social → Flux) =====================
function cheerWhen(iso){
  const day = localISODate(new Date(iso)), y = new Date();
  if (day === localISODate(y)) return t("Aujourd'hui");
  y.setDate(y.getDate() - 1);
  return day === localISODate(y) ? t("Hier") : new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
}

function cheerRow(c){
  const name = c.name || t("Un ami");
  return `<div class="person-row">
    <div class="person-avatar">${escHtml(name.trim().charAt(0).toUpperCase())}</div>
    <div class="person-body">
      <div class="person-name"><span translate="no">${escHtml(name)}</span>${c.seen ? "" : ` <span class="cheer-new">Nouveau</span>`}</div>
      <div class="cheer-text">${CHEER_PHRASES[c.phrase]}</div>
      <div class="person-sub" translate="no">${escHtml(cheerWhen(c.created_at))}</div>
    </div>
  </div>`;
}

function cheersRender(){
  const box = document.getElementById("cheers-received");
  const list = CHEERS_RECEIVED;
  box.style.display = list.length ? "block" : "none";
  // les nouveaux sont toujours visibles, le reste se replie
  const n = Math.max(CHEERS_SHOWN, list.filter(c => !c.seen).length), more = list.slice(n);
  box.innerHTML = !list.length ? "" : `<div class="section-title">💪 Tes amis t'encouragent</div>
    <div class="card-list">${list.slice(0, n).map(cheerRow).join("")}
      ${more.length ? `<details class="cheer-more"><summary>${escHtml(t("Voir les précédents ({n})", { n: more.length }))}</summary>${more.map(cheerRow).join("")}</details>` : ""}
    </div>`;
}

function cheersBadge(){
  document.getElementById("social-tab-flux").classList.toggle("has-badge",
    CHEERS_RECEIVED.some(c => !c.read) || SW_RECEIVED.some(x => !x.copied_at) || SR_RECEIVED.some(x => !x.copied_at));
}

// Marqués « vus » seulement quand l'onglet Flux est vraiment affiché ; « Nouveau » reste jusqu'à la prochaine visite
async function cheersMarkSeen(){
  if (document.hidden || document.getElementById("social-panel-flux").style.display === "none") return;
  const fresh = CHEERS_RECEIVED.filter(c => !c.read);
  if (!fresh.length) return;
  fresh.forEach(c => { c.read = true; });
  cheersBadge();
  const { error } = await supabaseClient.rpc("mark_cheers_seen", { p_ids: fresh.map(c => c.id) });
  if (error) fresh.forEach(c => { c.read = false; });
}

async function cheersLoad(){
  cheersLoadedAt = Date.now();
  let data = null;
  try { ({ data } = await supabaseClient.rpc("get_cheers")); } catch (e){}
  if (!data || !Array.isArray(data.received)) return;   // hors ligne : on garde ce qui est affiché
  CHEERS_RECEIVED = data.received.filter(c => CHEER_PHRASES[c.phrase]).map(c => ({ ...c, read: c.seen }));
  CHEERS_SENT = new Set((data.sent || []).filter(s => s.day === data.today).map(s => s.friend_id));
  cheersRender();
  cheerRefreshButtons();
  cheersBadge();
  await cheersMarkSeen();
}

function cheersInit(){
  document.getElementById("social-tab-flux").addEventListener("click", cheersMarkSeen);
  // Page déjà ouverte au moment où une notification arrive, ou laissée ouverte jusqu'au lendemain
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - cheersLoadedAt > 60000) cheersLoad();
  });
  return cheersLoad();
}
