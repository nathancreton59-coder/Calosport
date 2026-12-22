// Recopier les repas d'un autre jour vers le jour affiché (chantier 66). Chargé par calories.html après day-view.js et undo.js.
// - « ↺ Recopier tout hier » : un appui, si le jour affiché est vide ; sinon la fenêtre s'ouvre pour choisir.
// - « 📅 Choisir le jour et les repas » : calendrier, aperçu, repas à cocher, « seulement les repas vides » ou « en plus ».
// Toutes les lignes partent en un seul envoi (tout ou rien), hors ligne compris, avec « Annuler » pendant 5 s (undo.js).
// Les boissons sont des lignes de repas : recopiées aussi. L'eau et les compléments ne le sont pas. Aucun XP demandé ici.

const CD_COLS = ["name", "calories", "protein_g", "carbs_g", "fat_g", "food_library_id", "weight_g"];
let CD = null;            // fenêtre ouverte : { target, key, rows, seen, mode, off }
let cdBusy = false, cdSeq = 0, cdOpener = null;

const cdGroup = m => MEAL_GROUPS.some(g => g.key === m.meal_type) ? m.meal_type : "collation"; // comme renderMeals
const cdIsDrink = m => !!DRINK_BY_NAME[m.name];
const cdKcal = rows => rows.reduce((s, m) => s + (m.calories || 0), 0);
const cdCount = rows => `${t(rows.length > 1 ? "{n} aliments" : "{n} aliment", { n: rows.length })} · ${formatEnergy(cdKcal(rows))}`;

// ---------- lecture d'un jour ----------
// seen = false : jour impossible à relire en entier (hors ligne et jamais ouvert sur cet appareil)
async function cdRead(key){
  const start = dayLocal(key).toISOString(), endDay = dayLocal(key);
  endDay.setHours(23, 59, 59, 999);
  // Mêmes adresses que loadCalories (jour affiché) et loadPastMeals (veille) : leurs copies hors ligne resservent
  const asked = () => supabaseClient.from("meals").select("*").eq("user_id", currentUser.id).gte("logged_at", start);
  const tries = [
    () => asked().lte("logged_at", endDay.toISOString()).order("logged_at", { ascending: true }),
    () => asked().lt("logged_at", dayLocal(dayShift(key, 1)).toISOString()),
  ];
  let rows = [];
  for (const run of tries){
    let partial = false;
    const spy = e => { if (e.detail.table === "meals" && e.detail.params.getAll("logged_at").includes("gte." + start)) partial = true; };
    window.addEventListener("calosport-partial-read", spy);
    const { data, error } = await run().retry(navigator.onLine !== false); // sans réseau, inutile d'attendre plusieurs essais
    window.removeEventListener("calosport-partial-read", spy);
    if (data) rows = data;
    if (!error && !partial) return { rows: cdSort(rows), seen: true };
  }
  return { rows: cdSort(rows), seen: false };
}
function cdSort(rows){ return rows.slice().sort((a, b) => new Date(a.logged_at) - new Date(b.logged_at)); }

// ---------- envoi en un seul bloc + « Annuler » ----------
// target : jour affiché au moment du choix. S'il a changé (minuit passé), rien n'est écrit.
async function cdSend(rows, target){
  if (cdBusy || !rows.length) return false;
  if (dayViewKey() !== target){ dayCheck(); return false; }
  cdBusy = true;
  try {
    const now = Date.now(), last = dayEnd().getTime(), rank = {};
    const out = rows.map((m, i) => {
      const type = cdGroup(m), row = { user_id: currentUser.id, meal_type: type };
      CD_COLS.forEach(c => { row[c] = m[c] ?? null; });
      // Aujourd'hui : maintenant, une milliseconde d'écart pour garder l'ordre ; jour passé : heure habituelle du repas (dayRow)
      if (!dayIsPast()) return { ...row, logged_at: new Date(Math.min(now + i, last)).toISOString() };
      rank[type] = (rank[type] ?? -1) + 1;
      return dayRow(row, rank[type]);
    });
    const { data, error } = await supabaseClient.from("meals").insert(out).select("id");
    if (error){ appAlert(t("Erreur : {e}", { e: error.message })); return false; }
    const ids = (data || []).map(r => r.id);
    if (ids.length) undoableAdd({
      label: t(ids.length > 1 ? "{n} aliments recopiés" : "{n} aliment recopié", { n: ids.length }),
      undo: () => supabaseClient.from("meals").delete().in("id", ids),
      refresh: loadCalories,
    });
    return true;
  } finally {
    cdBusy = false;
    await loadCalories();
  }
}

// ---------- boutons au-dessus des repas (redessinés avec eux par renderMeals) ----------
function cdRender(){
  const box = document.getElementById("copy-day-row");
  if (!box) return;
  const n = YESTERDAY_MEALS.length;
  box.dataset.target = dayViewKey();
  box.innerHTML = `
    ${n ? `<button type="button" class="copy-yesterday-btn" id="copy-day-all" translate="no" onclick="cdCopyEve(this)">↺ ${escHtml(t(dayIsPast() ? "Recopier toute la veille" : "Recopier tout hier"))} (${escHtml(cdCount(YESTERDAY_MEALS))})</button>` : ""}
    <button type="button" class="copy-day-other" onclick="cdOpen(this)">📅 ${escHtml(t(n ? "Choisir le jour et les repas" : "Recopier les repas d'un autre jour"))}</button>`;
}
// Le bouton a-t-il été dessiné pour le jour affiché maintenant ? (minuit, ou jour en train de changer)
function cdFresh(btn){
  if (btn.parentElement.dataset.target === dayViewKey()) return true;
  dayCheck();
  return false;
}

async function cdCopyEve(btn){
  if (cdBusy || !cdFresh(btn)) return;
  const target = dayViewKey(), key = dayShift(target, -1);
  btn.disabled = true;
  try {
    const { rows, seen } = await cdRead(key);
    if (dayViewKey() !== target) return;
    if (!seen || !rows.length || TODAYS_MEALS.length || DAY_UNSEEN.has(target)){ cdShow(btn, target, key, { rows, seen }); return; }
    await cdSend(rows, target);
  } finally { btn.disabled = false; }
}

// ---------- fenêtre ----------
function cdOpen(btn){
  if (cdBusy || !cdFresh(btn)) return;
  cdShow(btn, dayViewKey(), dayShift(dayViewKey(), -1));
}
function cdShow(opener, target, key, got){
  cdBuild();
  cdOpener = opener;
  CD = { target, key, rows: [], seen: true, mode: null, off: new Set() };
  document.getElementById("cd-to").textContent = t("Vers : {x}", { x: dayLabel(target, true) });
  const warn = document.getElementById("cd-to-warn");
  warn.hidden = !DAY_UNSEEN.has(target);
  document.getElementById("copy-day-overlay").classList.add("open");
  document.querySelector("#copy-day-overlay .modal-sheet").focus();
  cdLoad(key, got);
}
function cdClose(){
  document.getElementById("copy-day-overlay").classList.remove("open");
  CD = null; cdSeq++;
  if (cdOpener && cdOpener.isConnected) cdOpener.focus({ preventScroll: true });
}

function cdBuild(){
  if (document.getElementById("copy-day-overlay")) return;
  const el = document.createElement("div");
  el.className = "modal-overlay"; el.id = "copy-day-overlay";
  el.innerHTML = `
    <div class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="cd-title" tabindex="-1">
      <div class="modal-title" id="cd-title">${t("Recopier un jour")}</div>
      <div class="cd-to notranslate" id="cd-to"></div>
      <div class="prep-warn" id="cd-to-warn" hidden>${t("📴 Hors ligne : ce que tu avais déjà noté ce jour-là n'est pas affiché. Vérifie pour ne pas noter deux fois.")}</div>
      <div class="cd-label">${t("Jour à recopier")}</div>
      <div class="day-bar cd-bar">
        <button type="button" class="day-arrow" id="cd-prev" onclick="cdMove(-1)" aria-label="${t("Jour précédent")}">‹</button>
        <div class="day-pick"><span aria-hidden="true">📅</span> <span class="notranslate" id="cd-label"></span>
          <input type="date" id="cd-input" aria-label="${t("Jour à recopier")}" onclick="dayOpenPicker(this)" onchange="cdPick(this)"></div>
        <button type="button" class="day-arrow" id="cd-next" onclick="cdMove(1)" aria-label="${t("Jour suivant")}">›</button>
      </div>
      <div id="cd-mode" role="radiogroup" aria-labelledby="cd-mode-title">
        <div class="cd-label" id="cd-mode-title">${t("Il y a déjà des aliments notés :")}</div>
        <label class="cd-check"><input type="radio" name="cd-mode" value="empty" onchange="cdMode(this.value)"> <span>${t("Remplir seulement les repas vides")}</span></label>
        <label class="cd-check"><input type="radio" name="cd-mode" value="plus" onchange="cdMode(this.value)"> <span>${t("Tout ajouter en plus")}</span></label>
      </div>
      <div id="cd-list" aria-live="polite"></div>
      <div class="cd-total notranslate" id="cd-total"></div>
      <div class="cd-note">${t("L'eau et les compléments ne sont pas recopiés.")}</div>
      <div class="modal-actions">
        <button type="button" class="modal-btn cancel" onclick="cdClose()">${t("Annuler")}</button>
        <button type="button" class="modal-btn save" id="cd-go" onclick="cdConfirm()">${t("Recopier")}</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  el.addEventListener("click", e => { if (e.target === el) cdClose(); });
  el.addEventListener("keydown", e => {
    if (e.key === "Escape"){ cdClose(); return; }
    if (e.key !== "Tab") return;
    const all = [...el.querySelectorAll("button, input")].filter(x => !x.disabled && x.offsetParent);
    const first = all[0], end = all[all.length - 1], a = document.activeElement;
    if (e.shiftKey && (a === first || !all.includes(a))){ e.preventDefault(); end.focus(); }
    else if (!e.shiftKey && a === end){ e.preventDefault(); first.focus(); }
  });
}

// Jour voisin, en sautant le jour affiché (on ne recopie pas un jour sur lui-même)
function cdNear(n){
  let k = dayShift(CD.key, n);
  if (k === CD.target) k = dayShift(k, n);
  return dayValid(k);
}
function cdMove(n){ const k = cdNear(n); if (k) cdLoad(k); }
function cdPick(input){
  const k = dayValid(input.value);
  if (!k || k === CD.target){ input.value = CD.key; return; }
  cdLoad(k);
}
async function cdLoad(key, got){
  const seq = ++cdSeq;
  CD.key = key; CD.rows = []; CD.off = new Set();
  document.getElementById("cd-label").textContent = dayLabel(key, false);
  const input = document.getElementById("cd-input");
  input.min = DAY_MIN; input.max = localISODate(); input.value = key;
  document.getElementById("cd-prev").disabled = !cdNear(-1);
  document.getElementById("cd-next").disabled = !cdNear(1);
  document.getElementById("cd-mode").hidden = true;
  document.getElementById("cd-list").innerHTML = `<div class="empty-state">${t("Chargement…")}</div>`;
  cdTotal();
  const { rows, seen } = got || await cdRead(key);
  if (seq !== cdSeq || !CD) return;
  CD.rows = rows; CD.seen = seen;
  const filled = TODAYS_MEALS.length > 0 && rows.length > 0;
  // Par défaut on ne double rien ; si aucun repas n'est vide, il ne reste que « en plus »
  CD.mode = "empty";
  const none = filled && !rows.some(cdFree);
  if (!filled || none) CD.mode = "plus";
  document.getElementById("cd-mode").hidden = !filled;
  document.querySelectorAll('#cd-mode input').forEach(r => { r.checked = r.value === CD.mode; r.disabled = none && r.value === "empty"; });
  cdList();
}
// Place libre dans le jour affiché ? Une boisson notée seule n'empêche pas de recopier le petit-déjeuner, mais la boisson n'est pas doublée
function cdFree(m){
  return !TODAYS_MEALS.some(x => cdGroup(x) === cdGroup(m) && cdIsDrink(x) === cdIsDrink(m));
}
function cdRows(group){ return CD.rows.filter(m => cdGroup(m) === group && (CD.mode === "plus" || cdFree(m))); }
function cdChosen(){ return CD ? MEAL_GROUPS.filter(g => !CD.off.has(g.key)).flatMap(g => cdRows(g.key)) : []; }

function cdMode(mode){ CD.mode = mode; cdList(); }
function cdToggle(group, on){ CD.off[on ? "delete" : "add"](group); cdTotal(); }
function cdList(){
  const warn = CD.seen ? "" : `<div class="prep-warn">${t("📴 Ce jour n'a pas pu être lu en entier : il n'est pas gardé sur ton téléphone. Réessaie avec du réseau.")}</div>`;
  const list = MEAL_GROUPS.map(g => {
    const all = CD.rows.filter(m => cdGroup(m) === g.key), rows = cdRows(g.key);
    if (!all.length) return "";
    const names = (rows.length ? rows : all).map(m => escHtml(mealDisplayName(m.name)) + (+m.weight_g > 0 && !cdIsDrink(m) ? ` (${+m.weight_g} g)` : "")).join(", ");
    return `<label class="cd-check cd-meal${rows.length ? "" : " full"}">
      <input type="checkbox" ${rows.length ? "" : "disabled"} ${rows.length && !CD.off.has(g.key) ? "checked" : ""} onchange="cdToggle('${g.key}', this.checked)">
      <span class="cd-body"><b>${g.label}</b> <span class="cd-k" translate="no">${rows.length ? escHtml(cdCount(rows)) : escHtml(t("Déjà rempli"))}</span><span class="cd-names" translate="no">${names}</span></span></label>`;
  }).join("");
  document.getElementById("cd-list").innerHTML = warn + (list || (CD.seen ? `<div class="empty-state">${t("Aucun aliment noté ce jour-là. Choisis un autre jour.")}</div>` : ""));
  cdTotal();
}
function cdTotal(){
  const rows = cdChosen(), g = k => Math.round(rows.reduce((s, m) => s + (Number(m[k]) || 0), 0));
  document.getElementById("cd-total").textContent = rows.length
    ? t(rows.length > 1 ? "{n} aliments · {x} · {b}g P · {c}g G · {g}g L" : "{n} aliment · {x} · {b}g P · {c}g G · {g}g L",
      { n: rows.length, x: formatEnergy(cdKcal(rows)), b: g("protein_g"), c: g("carbs_g"), g: g("fat_g") }) : "";
  document.getElementById("cd-go").disabled = !rows.length;
}
async function cdConfirm(){
  const rows = cdChosen(), target = CD.target;
  if (!rows.length || cdBusy) return;
  cdClose();
  await cdSend(rows, target);
}
