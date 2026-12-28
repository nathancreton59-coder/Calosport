// Calosport+ (plus.js) : les 12 recettes gratuites, choisies par la personne. Chargé par recettes.html après recettes-data(-en).js.
//
// En gratuit, on voit toutes les recettes (nom, calories, macros, allergènes) ; ingrédients et étapes s'ouvrent pour celles qu'on choisit.
// Tant que les 12 ne sont pas prises, on en choisit une quand on veut. Ensuite : un échange par mois du calendrier (heure de Paris).
// La base décide (pick_recipe, schema_v90) et my_plus rend { picks: [ids], swap_on: "AAAA-MM-JJ" ou null } ; copie dans l'état de plus.js,
// donc lisible hors ligne. Seuls les choix sont gardés quand on passe à Calosport+ : ils sont retrouvés si on revient en gratuit.
// Ne jamais renommer ni retirer l'identifiant d'une recette de recettes-data.js : il est enregistré dans les choix.
const PICK_MAX = 12;   // même nombre que dans schema_v90
let pickBusy = false, pickSwap = false;

function pickList(){ const s = typeof plusState === "function" && plusState(); return s && Array.isArray(s.picks) ? s.picks : []; }
function pickLeft(){ return Math.max(0, PICK_MAX - pickList().length); }
function picksOn(){ return typeof plusLocked === "function" && plusLocked("recipes"); }
function recipePicked(r){ return !r.own && picksOn() && pickList().includes(r.id); }
function recipeLocked(r){ return !r.own && picksOn() && !pickList().includes(r.id); }
// Jour du prochain échange, ou null s'il est possible aujourd'hui
function pickWait(){ const d = (plusState() || {}).swap_on; return d && d > new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }) ? d : null; }
function pickDay(iso){
  const s = new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  return window.i18nLang === "en" ? s : s.replace(/^1 /, "1er ");
}

// Pastille à côté du nom : choisie, ou réservée à Calosport+ (seulement quand il n'y a plus de place)
function pickTag(r){
  if (recipePicked(r)) return `<span class="pick-tag">${t("✓ Choisie")}</span>`;
  return recipeLocked(r) && !pickLeft() ? plusTag() : "";
}

// Phrase en haut de la liste
function renderPickBar(){
  const el = document.getElementById("pick-bar");
  if (!el) return;
  el.hidden = !picksOn();
  if (el.hidden) return;
  const n = PICK_MAX - pickLeft();
  el.innerHTML = `<div><b>${t("{n} recettes gratuites choisies sur {a}", { n, a: PICK_MAX })}</b><span>${pickLeft()
    ? t("Ouvre une recette qui te plaît, puis choisis-la. Prends ton temps : rien ne presse.")
    : pickWait() ? t("Prochain échange possible le {x}.", { x: pickDay(pickWait()) }) : t("Tu peux en échanger une ce mois-ci : ouvre la recette que tu veux à la place.")}</span></div>`;
}

// Dans la fiche d'une recette fermée
function pickLockHtml(r){
  if (pickLeft()) return `<div class="pick-box">
      <div class="pick-t">${t("Cette recette te plaît ?")}</div>
      <p>${t("Choisis-la pour voir les ingrédients et la préparation.")} ${pickLeft() > 1 ? t("Il te reste {n} recettes gratuites à choisir.", { n: pickLeft() }) : t("C'est la dernière recette gratuite à choisir.")}</p>
      <button type="button" class="rec-eat-btn" id="pick-btn" onclick="choosePick('${r.id}')">${t("Choisir cette recette")}</button>
      <div class="rec-msg" id="pick-msg" role="alert"></div>
    </div>${plusLockHtml("recipes", { small: true, text: "Ouvrir toutes les recettes avec Calosport+" })}`;
  if (pickSwap && !pickWait()) return `<div class="pick-box">
      <div class="pick-t">${t("Laquelle laisses-tu ?")}</div>
      <p>${t("Elle se ferme, et celle-ci s'ouvre. Un échange par mois.")}</p>
      <div class="pick-list">${pickList().map(id => {
        const o = RECIPES.find(x => x.id === id);
        return `<button type="button" class="pick-item" data-id="${escHtml(id)}" onclick="choosePick('${r.id}', this.dataset.id)"><span aria-hidden="true">${o ? o.emoji : "🍽️"}</span> ${escHtml(o ? o.nom : id)}</button>`;
      }).join("")}</div>
      <div class="rec-msg" id="pick-msg" role="alert"></div>
      <button type="button" class="rec-shop-btn" onclick="pickSwap = false; renderDetail()">${t("Annuler")}</button>
    </div>`;
  return plusLockHtml("recipes") + `<div class="pick-swap">${pickWait()
    ? t("Tu as choisi tes {n} recettes. Prochain échange possible le {x}.", { n: PICK_MAX, x: pickDay(pickWait()) })
    : `<button type="button" class="rec-shop-btn" id="pick-swap-btn" onclick="pickSwap = true; renderDetail()">${t("Échanger avec une de mes {n} recettes", { n: PICK_MAX })}</button>`}</div>`;
}

async function choosePick(id, drop){
  if (pickBusy) return;
  const name = i => { const o = RECIPES.find(x => x.id === i); return o ? o.nom : i; };
  if (drop && !(await appConfirm(t("Échanger « {x} » contre « {y} » ?", { x: name(drop), y: name(id) }) + "\n\n" + t("Tu ne pourras plus faire d'échange avant le mois prochain."), { ok: t("Échanger"), cancel: t("Annuler") }))) return;
  if (pickBusy) return;
  pickBusy = true;
  document.querySelectorAll("#pick-btn, .pick-item").forEach(b => { b.disabled = true; });
  let why = "Impossible d'enregistrer ton choix. Vérifie ta connexion et réessaie.";
  try {
    const { data, error } = await supabaseClient.rpc("pick_recipe", { p_recipe: id, p_drop: drop || null });
    if (!error && data){
      if (data.state) plusSet(data.state);   // aussi en cas de refus : un autre appareil a pu choisir entre-temps
      why = data.ok ? "" : data.error || why;
    }
  } catch (e){}
  pickBusy = false;
  if (!why) pickSwap = false;
  picksRedraw();
  if (openId !== id) return;
  const msg = document.getElementById("pick-msg");
  if (why){ if (msg) msg.textContent = t(why); else await appAlert(t(why)); }
  else { const h = document.getElementById("rec-title"); if (h){ h.tabIndex = -1; h.focus(); } }   // le bouton a disparu : on reste dans la fiche
}

function picksRedraw(){
  renderPickBar(); renderFilters(); renderRecipes();
  if (typeof renderFrigoResults === "function") renderFrigoResults();
  if (openId) renderDetail();
}
document.addEventListener("calosport-picks", () => { if (!pickBusy) picksRedraw(); });   // choix faits sur un autre appareil
