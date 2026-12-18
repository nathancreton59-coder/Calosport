// Calosport — partager une recette perso avec un ami (chantier 42, sur le modèle de shared-workouts.js).
// Recettes : « 👥 Envoyer à un ami » sur une de « Mes recettes » → fenêtre de choix des amis (amis acceptés).
// Reçu : section « 📥 Recettes reçues de tes amis » dans Social → Flux et en haut de la page Recettes,
// « Copier dans mes recettes » en un appui (nouvelle recette à soi, kind = 'recette').
// Seuls sont envoyés : nom (+ nom anglais facultatif), type, parts, temps, étapes (+ anglais) et ingrédients
// (nom, poids, calories, macros). Le serveur (RPC share_recipe, schema_v63) nettoie le contenu, ne garde le
// lien vers un aliment que s'il est commun, et vérifie que le destinataire est un ami accepté.

let SR_FRIENDS = null;     // amis acceptés (chargés à la première ouverture)
let SR_PENDING = null;     // { title, payload } en cours d'envoi
let SR_RECEIVED = [];      // recettes reçues
let SR_ME = null;
let SR_ONLY_NEW = false;   // page Recettes : on ne montre que les recettes pas encore copiées

// ===================== ENVOI (page Recettes) =====================
async function srLoadFriends(){
  if (SR_FRIENDS) return SR_FRIENDS;
  const { data } = await supabaseClient.rpc("get_friends_list");
  SR_FRIENDS = (data || []).filter(f => f.status === "accepted")
    .map(f => ({ id: f.friend_id, name: f.full_name || f.username || "Ami" }));
  return SR_FRIENDS;
}

function srOverlay(){
  let ov = document.getElementById("sr-send-overlay");
  if (ov) return ov;
  ov = document.createElement("div");
  ov.className = "rec-overlay";
  ov.id = "sr-send-overlay";
  ov.innerHTML = `
    <div class="rec-sheet" role="dialog" aria-modal="true" aria-labelledby="sr-send-title">
      <button type="button" class="rec-close btn-reset" onclick="srCloseSend()" aria-label="Fermer">✕</button>
      <div class="rec-d-title" id="sr-send-title">Envoyer à un ami</div>
      <div class="sr-what" id="sr-what"></div>
      <div class="sr-friends" id="sr-friends"><div class="sr-note">Chargement…</div></div>
      <div class="sr-note">Ton ami reçoit une copie de la recette : nom, parts, temps, ingrédients avec leurs quantités et leurs valeurs nutritionnelles, et étapes. Rien d'autre : ni tes repas, ni ton poids, ni tes objectifs.</div>
      <div class="sr-actions">
        <button type="button" class="sr-btn" onclick="srCloseSend()">Annuler</button>
        <button type="button" class="sr-btn primary" id="sr-send-go" onclick="srSend(this)">Envoyer</button>
      </div>
    </div>`;
  ov.addEventListener("click", e => { if (e.target === ov) srCloseSend(); });
  document.body.appendChild(ov);
  return ov;
}

// r = une recette de OWN (recettes.html)
async function srOpenSend(r){
  if (!r || !r.own) return;
  SR_PENDING = { title: String(r.nomFr || r.nom).slice(0, 80), payload: {
    name_en: r.nomEn || null, category: r.cat || "plat", parts: r.parts || 1, prep_min: r.temps || 0,
    steps: (r.etapesFr || []).join("\n"), steps_en: (r.etapesEn || []).join("\n") || null,
    items: (r.items || []).map(i => ({ name: i.name, food_library_id: i.food_library_id || null,
      weight_g: +i.weight_g || 0, calories: +i.calories || 0, protein_g: +i.protein_g || 0,
      carbs_g: +i.carbs_g || 0, fat_g: +i.fat_g || 0 })).slice(0, 40)
  } };
  const ov = srOverlay();
  document.getElementById("sr-what").innerHTML = `<b translate="no">${escHtml(r.nom)}</b><br>`
    + escHtml(t("{n} ingrédients", { n: SR_PENDING.payload.items.length }));
  document.getElementById("sr-send-go").disabled = true;
  ov.classList.add("open");
  const box = document.getElementById("sr-friends");
  box.innerHTML = `<div class="sr-note">Chargement…</div>`;
  const friends = await srLoadFriends();
  if (!friends.length){
    box.innerHTML = `<div class="sr-note">Ajoute d'abord des amis dans Social pour leur envoyer tes recettes.
      <a href="social.html?tab=amis">Aller dans Social →</a></div>`;
    return;
  }
  box.innerHTML = friends.map(f => `
    <label class="sr-friend">
      <input type="checkbox" value="${escHtml(f.id)}">
      <span translate="no">${escHtml(f.name)}</span>
    </label>`).join("");
  document.getElementById("sr-send-go").disabled = false;
}

function srCloseSend(){
  const ov = document.getElementById("sr-send-overlay");
  if (ov) ov.classList.remove("open");
}

async function srSend(btn){
  if (!SR_PENDING) return;
  const ids = [...document.querySelectorAll("#sr-friends input:checked")].map(i => i.value);
  if (!ids.length){ appAlert("Choisis au moins un ami."); return; }
  if (!navigator.onLine){ appAlert("Pas de connexion : réessaie quand tu auras du réseau."); return; }
  btn.disabled = true;
  const { data, error } = await supabaseClient.rpc("share_recipe", {
    p_friend_ids: ids, p_title: SR_PENDING.title, p_payload: SR_PENDING.payload
  });
  btn.disabled = false;
  if (error){ appAlert(t("Envoi impossible : {e}", { e: error.message })); return; }
  srCloseSend();
  appAlert(data > 1 ? t("📤 Envoyé à {n} amis", { n: data }) : t("📤 Envoyé à ton ami"));
}

// ===================== RÉCEPTION (Social + Recettes) =====================
function srName(item){
  const en = window.i18nLang === "en" && item.payload.name_en;
  return en ? item.payload.name_en : item.title;
}

function srPerPart(item){
  const n = item.payload.parts || 1;
  const s = item.payload.items.reduce((a, i) => ({ kcal: a.kcal + (+i.calories || 0), p: a.p + (+i.protein_g || 0) }), { kcal: 0, p: 0 });
  return { kcal: Math.round(s.kcal / n), p: Math.round(s.p / n) };
}

function srCardHtml(item){
  const date = new Date(item.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  const m = srPerPart(item);
  const en = window.i18nLang === "en";
  const steps = String((en && item.payload.steps_en) || item.payload.steps || "").split("\n").map(x => x.trim()).filter(Boolean);
  const kcal = typeof formatEnergy === "function" ? formatEnergy(m.kcal) : m.kcal + " kcal";
  return `<div class="ch-card sr-card" id="sr-card-${item.id}">
    <div class="ch-head">
      <div class="ch-icon">🍽️</div>
      <div class="ch-body">
        <div class="ch-title" translate="no">${escHtml(srName(item))}</div>
        <div class="ch-sub">${escHtml(t("De {x} · {y}", { x: item.sender_name, y: date }))}${item.copied_at ? ` · <span class="sw-copied">✓ Copié</span>` : ""}</div>
      </div>
    </div>
    <details class="sw-details"><summary>${t("Voir la recette")}</summary>
      <div class="sr-macros">${escHtml(t("{n} parts", { n: item.payload.parts || 1 }))} · ${escHtml(kcal)} · ${escHtml(t("{n} g de protéines par part", { n: m.p }))}</div>
      <ul class="sr-ing">${item.payload.items.map(i => `<li translate="no">${escHtml(`${Math.round(+i.weight_g || 0)} g · ${typeof nameEn === "function" ? nameEn(i.name) : i.name}`)}</li>`).join("")}</ul>
      ${steps.length ? `<ol class="sr-steps">${steps.map(s => `<li translate="no">${escHtml(s)}</li>`).join("")}</ol>` : ""}
    </details>
    <div class="ch-actions">
      <button type="button" class="pbtn accept" onclick="srCopy('${item.id}', this)">📥 Copier dans mes recettes</button>
      <button type="button" class="pbtn remove" onclick="srDelete('${item.id}')">Supprimer</button>
    </div>
  </div>`;
}

function srRender(){
  const box = document.getElementById("sr-received");
  if (!box) return;
  const list = SR_ONLY_NEW ? SR_RECEIVED.filter(x => !x.copied_at) : SR_RECEIVED;
  if (!list.length){ box.style.display = "none"; box.innerHTML = ""; return; }
  box.style.display = "block";
  box.innerHTML = `<div class="section-title">📥 Recettes reçues de tes amis</div>` + list.map(srCardHtml).join("");
}

async function srLoadReceived(){
  const { data, error } = await supabaseClient.rpc("get_shared_recipes");
  SR_RECEIVED = error ? [] : (data || []).filter(x => x.payload && Array.isArray(x.payload.items));
  srRender();
  const tab = document.getElementById("social-tab-flux");
  if (tab && SR_RECEIVED.some(x => !x.copied_at)) tab.classList.add("has-badge");
}

// onlyNew : page Recettes (les recettes déjà copiées sont dans « Mes recettes »)
async function srInit(meId, onlyNew){
  SR_ME = meId;
  SR_ONLY_NEW = !!onlyNew;
  await srLoadReceived();
}

let srCopying = false;
async function srCopy(id, btn){
  if (srCopying) return;
  const item = SR_RECEIVED.find(x => x.id === id);
  if (!item) return;
  if (!navigator.onLine){ appAlert("Pas de connexion : réessaie quand tu auras du réseau."); return; }
  srCopying = true;
  if (btn) btn.disabled = true;
  try {
    const p = item.payload;
    const { data: rec, error } = await supabaseClient.from("recipes").insert({
      user_id: SR_ME, name: item.title.slice(0, 80), kind: "recette", parts: p.parts || 1, prep_min: p.prep_min || 0,
      category: p.category || "plat", steps: String(p.steps || "").slice(0, 3000),
      name_en: p.name_en || null, steps_en: p.steps_en || null
    }).select().single();
    if (error || !rec) throw new Error(error ? error.message : "recette");
    const { error: itErr } = await supabaseClient.from("recipe_items").insert(p.items.map(i => ({
      recipe_id: rec.id, food_library_id: i.food_library_id || null, name: i.name, weight_g: +i.weight_g || 0,
      calories: +i.calories || 0, protein_g: +i.protein_g || 0, carbs_g: +i.carbs_g || 0, fat_g: +i.fat_g || 0
    })));
    if (itErr){
      await supabaseClient.from("recipes").delete().eq("id", rec.id);
      throw new Error(itErr.message);
    }
    await supabaseClient.rpc("mark_shared_recipe_copied", { p_id: id });
    item.copied_at = new Date().toISOString();
    srRender();
    if (typeof srAfterCopy === "function"){ await srAfterCopy(rec.id); return; }
    const ok = await appConfirm("Recette ajoutée à tes recettes ✓", { ok: "Voir mes recettes", cancel: "Rester ici" });
    if (ok) location.href = "recettes.html?cat=mine";
  } catch (e) {
    appAlert(t("Copie impossible : {e}", { e: e.message }));
  } finally {
    srCopying = false;
    if (btn) btn.disabled = false;
  }
}

async function srDelete(id){
  if (!await appConfirm("Supprimer cette recette reçue ? (si tu l'as copiée, ta copie reste dans tes recettes)", { ok: "Supprimer", danger: true })) return;
  const { error } = await supabaseClient.rpc("delete_shared_recipe", { p_id: id });
  if (error){ appAlert(t("Erreur : {e}", { e: error.message })); return; }
  SR_RECEIVED = SR_RECEIVED.filter(x => x.id !== id);
  srRender();
}
