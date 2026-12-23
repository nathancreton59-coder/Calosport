// « Lettre à moi-même » (chantier 75) : un message écrit aujourd'hui, fermé jusqu'à ce que l'objectif de poids soit
// atteint, ou jusqu'à un jour choisi (pas d'objectif de poids, maintien, objectif déjà atteint, carnet de sport).
// Chargé par progress.html (carte #letter-card, letterRefresh()) et index.html (enveloppe #letter-home le jour venu,
// letterHome(profile)). Table `self_letters` (schema_v80, la personne seule) ; tant qu'elle n'existe pas, rien ne s'affiche.
// Hors ligne : QUEUE_TABLES et copies d'offline.js (effacées à la déconnexion) ; le texte n'est jamais mis en localStorage.
//
// Objectif de poids : la lettre garde sa cible (target_kg), le sens (goal_dir) et le moment depuis lequel les pesées
// comptent (goal_since). Une seule pesée qui touche la cible suffit : si le poids repasse ensuite de l'autre côté,
// la lettre reste prête, et elle ne s'ouvre qu'une fois (opened_at). Objectif changé : la lettre pas encore prête suit
// le nouveau ; objectif supprimé ou déjà atteint : elle garde l'ancien et la carte propose de choisir une date.
//
// Texte très personnel : toujours affiché par textContent, jamais dans une notification, une image ou un partage, et
// jamais mis dans la page tant que la lettre est fermée. Ne pas l'ajouter à une fonction lue par les amis.
// Besoin de : auth-guard.js (unités, localISODate), pwa.js (escHtml, appConfirm, appAlert), i18n.js, app-mode.js, pause.js.

const LT_MAX = 3000;               // comme la base
const LT_YEARS = 10;               // date choisie : dans 10 ans au plus
const LT_SNOOZE_DAYS = 7;          // « Plus tard » sur l'accueil
const LT_COLS = "id, body, kind, target_kg, goal_dir, goal_since, open_on, created_at, opened_at";
const ltT = (s, v) => (typeof t === "function" ? t(s, v) : s.replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : "")));
const ltE = (s, v) => escHtml(ltT(s, v));
const ltSnoozeKey = () => "calosport-letter-" + currentUser.id;

let ltState = "loading";           // loading | missing (table absente) | error (pas de réseau, pas de copie) | ok
let ltLetters = [];
let ltGoal = { ok: false, reason: "none" };
let ltToken = 0;

// ---------- calculs ----------
// Objectif de poids utilisable pour une lettre ? { ok, target, dir } ou { ok: false, reason: "none" | "reached" | "date", target }
function ltGoalInfo(profile, lastKg){
  const p = profile || {};
  const target = p.target_weight_kg != null ? parseFloat(p.target_weight_kg) : 0;
  if (!(target > 0)) return { ok: false, reason: "none", target: null };
  const last = lastKg != null ? lastKg : (p.weight_kg ? parseFloat(p.weight_kg) : null);
  if (last == null) return { ok: false, reason: "date", target };
  const gap = target - last;
  const dir = p.goal === "seche" ? "down" : p.goal === "prise_masse" ? "up" : gap < 0 ? "down" : "up";
  if (Math.abs(gap) < 0.05 || (dir === "down" ? gap > 0 : gap < 0)) return { ok: false, reason: "reached", target };
  // Mêmes règles de santé que la prévision de poids (weight-forecast.js) : on propose alors une date
  const bmi = w => (p.height_cm ? w / Math.pow(p.height_cm / 100, 2) : null);
  if ((p.age != null && p.age < 18) || (dir === "down" && bmi(target) != null && bmi(target) < 18.5)) return { ok: false, reason: "date", target };
  return { ok: true, target, dir };
}
const ltHit = (l, kg) => (l.goal_dir === "up" ? kg >= Number(l.target_kg) - 0.05 : kg <= Number(l.target_kg) + 0.05);
// Prête à être ouverte ? weighIns = [{ weight_kg, logged_at }]
function ltReady(l, weighIns){
  if (l.opened_at) return false;
  if (l.kind === "date") return localISODate() >= l.open_on;
  const since = new Date(l.goal_since).getTime();
  return (weighIns || []).some(w => new Date(w.logged_at).getTime() >= since && parseFloat(w.weight_kg) > 0 && ltHit(l, parseFloat(w.weight_kg)));
}
function ltDate(iso){
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + "T12:00:00" : iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
// « Écrite il y a 4 mois »
function ltSince(iso){
  const day = x => new Date(localISODate(x) + "T12:00:00");
  const a = day(new Date(iso)), b = day(new Date());
  const days = Math.max(0, Math.round((b - a) / 86400000));
  if (days === 0) return ltT("Écrite aujourd'hui");
  if (days === 1) return ltT("Écrite hier");
  let months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0);
  if (months < 1) return ltT("Écrite il y a {n} jours", { n: days });
  if (months < 12) return months === 1 ? ltT("Écrite il y a un mois") : ltT("Écrite il y a {n} mois", { n: months });
  const years = Math.floor(months / 12);
  return ltT(years > 1 ? "Écrite il y a {n} ans" : "Écrite il y a {n} an", { n: years });
}

// ---------- lecture ----------
const ltMissing = e => !!e && (["PGRST205", "42P01"].includes(e.code) || /schema cache|does not exist/i.test(e.message || ""));
function ltUuid(){
  if (crypto.randomUUID) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
}
// Même demande que la courbe de Progression : la même copie sert hors ligne
async function ltWeighIns(){
  const { data } = await supabaseClient.from("weight_logs").select("*").eq("user_id", currentUser.id)
    .order("logged_at", { ascending: false }).limit(180);
  // Une pesée faite hors ligne arrive en fin de copie : on remet la plus récente en premier
  return (data || []).slice().sort((a, b) => new Date(b.logged_at) - new Date(a.logged_at));
}
// Lettres fermées liées à l'objectif : prêtes, ou mises à jour si l'objectif a changé
async function ltCheckGoals(letters, profile){
  const logs = await ltWeighIns();
  ltGoal = ltGoalInfo(profile, logs.length ? parseFloat(logs[0].weight_kg) : null);
  for (const l of letters){
    if (l.opened_at) continue;
    l.ready = ltReady(l, logs);
    if (l.ready || l.kind !== "goal") continue;
    if (logs.length === 180){
      // Pesées plus anciennes que les 180 dernières : la plus proche de la cible suffit
      const { data } = await supabaseClient.from("weight_logs").select("weight_kg, logged_at").eq("user_id", currentUser.id)
        .gte("logged_at", l.goal_since).order("weight_kg", { ascending: l.goal_dir !== "up" }).limit(1);
      l.ready = ltReady(l, data);
      if (l.ready) continue;
    }
    if (ltGoal.ok && Math.abs(ltGoal.target - Number(l.target_kg)) >= 0.05){
      const patch = { target_kg: Math.round(ltGoal.target * 100) / 100, goal_dir: ltGoal.dir, goal_since: new Date().toISOString() };
      const { error } = await supabaseClient.from("self_letters").update(patch).eq("id", l.id).is("opened_at", null);
      if (!error) Object.assign(l, patch);
    }
  }
}

// ---------- Progression ----------
async function letterRefresh(){
  const card = document.getElementById("letter-card");
  if (!card || !currentUser) return;
  const token = ++ltToken;
  try {
    const { data, error } = await supabaseClient.from("self_letters").select(LT_COLS)
      .eq("user_id", currentUser.id).order("created_at", { ascending: false });
    if (error) throw error;
    const letters = data || [];
    const { data: profile } = await supabaseClient.from("profiles").select("*").eq("id", currentUser.id).single();
    await ltCheckGoals(letters, profile);
    if (token !== ltToken) return;
    ltLetters = letters; ltState = "ok";
  } catch (e){
    if (token !== ltToken) return;
    if (ltState !== "ok") ltState = ltMissing(e) ? "missing" : "error";
  }
  ltRenderCard();
}

function ltWhen(l){
  if (l.kind === "date") return ltE("Elle s'ouvrira le {x}.", { x: ltDate(l.open_on) });
  let s = ltE("Elle s'ouvrira quand tu atteindras {x}.", { x: formatWeight(Number(l.target_kg)) });
  if (!ltGoal.ok){
    s += "<br>" + (ltGoal.reason === "none" ? ltE("Tu n'as plus d'objectif de poids : si tu préfères, choisis une date.")
      : ltGoal.reason === "reached" ? ltE("Ton nouvel objectif est déjà atteint : choisis une date, ou ouvre-la quand tu veux.")
      : ltE("Si tu préfères, choisis une date."));
  }
  return s;
}
function ltRenderCard(){
  const card = document.getElementById("letter-card");
  if (!card) return;
  card.hidden = ltState === "missing" || ltState === "loading";
  if (card.hidden) return;
  const title = `<div class="card-title">💌 ${ltE("Lettre à moi-même")}</div>`;
  if (ltState === "error"){
    card.innerHTML = title + `<p class="lt-text">${ltE("Tes lettres ne sont pas disponibles sans connexion.")}</p>`;
    return;
  }
  const closed = ltLetters.filter(l => !l.opened_at), open = ltLetters.filter(l => l.opened_at);
  const items = closed.map(l => l.ready
    ? `<div class="lt-wait ready">
        <span class="lt-env" aria-hidden="true"></span>
        <div class="lt-body"><b>${ltE("Ta lettre t'attend")}</b><span>${escHtml(ltSince(l.created_at))}. ${ltE(l.kind === "goal" ? "Ton objectif est atteint, bravo !" : "C'est le jour que tu avais choisi.")}</span></div>
        <div class="lt-acts"><button type="button" class="lt-btn" onclick="letterOpen('${l.id}')">${ltE("Ouvrir ma lettre")}</button>
        <button type="button" class="lt-link" onclick="letterDelete('${l.id}')">${ltE("Supprimer")}</button></div>
      </div>`
    : `<div class="lt-wait">
        <span class="lt-env" aria-hidden="true"></span>
        <div class="lt-body"><b>${ltE("Une lettre est fermée")}</b><span>${escHtml(ltSince(l.created_at))}. ${ltWhen(l)}</span></div>
        <div class="lt-acts">${l.kind === "goal" && !ltGoal.ok ? `<button type="button" class="lt-btn" onclick="letterChooseDate('${l.id}')">${ltE("Choisir une date")}</button>` : ""}
        <button type="button" class="lt-link" onclick="letterOpenEarly('${l.id}')">${ltE("Ouvrir plus tôt")}</button>
        <button type="button" class="lt-link" onclick="letterDelete('${l.id}')">${ltE("Supprimer")}</button></div>
      </div>`).join("");
  const wasOpen = !!card.querySelector("details[open]");
  card.innerHTML = title
    + (closed.length ? items : `<p class="lt-text">${ltE("Écris aujourd'hui un message à la personne que tu seras. L'enveloppe reste fermée jusqu'au bon moment.")}</p>
      <button type="button" class="lt-btn" id="letter-write" onclick="letterWrite()">${ltE("Écrire ma lettre")}</button>`)
    + (open.length ? `<details class="lt-old"${wasOpen ? " open" : ""}><summary>${ltE("Mes lettres ouvertes ({n})", { n: open.length })}</summary>
      ${open.map(l => `<div class="lt-row"><span>${ltE("Lettre du {x}", { x: ltDate(l.created_at) })}<small>${ltE("Ouverte le {x}", { x: ltDate(l.opened_at) })}</small></span>
        <button type="button" class="lt-link" onclick="letterRead('${l.id}')">${ltE("Relire")}</button>
        <button type="button" class="lt-link" onclick="letterDelete('${l.id}')">${ltE("Supprimer")}</button></div>`).join("")}</details>` : "");
}

// ---------- accueil : seulement quand une lettre est prête ----------
async function letterHome(profile){
  const el = document.getElementById("letter-home");
  if (!el || !currentUser) return;
  try {
    const { data, error } = await supabaseClient.from("self_letters").select(LT_COLS)
      .eq("user_id", currentUser.id).is("opened_at", null).order("created_at", { ascending: false });
    if (error || !data) return;
    let letters = data;
    if (letters.some(l => l.kind === "goal")) await ltCheckGoals(letters, profile);
    else letters.forEach(l => { l.ready = ltReady(l); });
    ltLetters = letters; ltState = "ok";
    const l = letters.find(x => x.ready);
    let later = "";
    try { later = localStorage.getItem(ltSnoozeKey()) || ""; } catch (e){}
    if (typeof loadPausePeriods === "function") await loadPausePeriods(currentUser.id, profile);
    const paused = typeof pauseCurrent === "function" && pauseCurrent();
    if (!l || later > localISODate() || paused){ el.innerHTML = ""; return; }
    el.innerHTML = `<div class="lt-home" role="note"><span class="lt-env" aria-hidden="true"></span>
      <div class="lt-body"><b>${ltE("Ta lettre t'attend")}</b><span>${escHtml(ltSince(l.created_at))}</span></div>
      <div class="lt-acts"><button type="button" class="lt-btn" onclick="letterOpen('${l.id}')">${ltE("Ouvrir ma lettre")}</button>
      <button type="button" class="lt-link" onclick="letterLater()">${ltE("Plus tard")}</button></div></div>`;
  } catch (e){ /* hors ligne sans copie : rien */ }
}
function letterLater(){
  const d = new Date(); d.setDate(d.getDate() + LT_SNOOZE_DAYS);
  try { localStorage.setItem(ltSnoozeKey(), localISODate(d)); } catch (e){}
  document.getElementById("letter-home").innerHTML = "";
}

// ---------- fenêtres ----------
function ltDialog(cls, label){
  const d = document.createElement("dialog");
  d.className = "lt-dialog " + cls;
  d.setAttribute("aria-label", label);
  document.body.appendChild(d);
  d.addEventListener("close", () => d.remove());
  return d;
}
const ltDayIn = months => { const d = new Date(); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + months);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return localISODate(d); };
const ltTomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return localISODate(d); };
const ltDateOk = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= ltTomorrow() && v <= ltDayIn(12 * LT_YEARS);
const ltDateHtml = () => `<div class="lt-date"><label>${ltE("Jour d'ouverture")} <input type="date" min="${ltTomorrow()}" max="${ltDayIn(12 * LT_YEARS)}" value="${ltDayIn(6)}"></label>
  <div class="lt-chips">${[[3, "Dans 3 mois"], [6, "Dans 6 mois"], [12, "Dans 1 an"]].map(([m, s]) => `<button type="button" class="lt-chip" data-day="${ltDayIn(m)}">${ltE(s)}</button>`).join("")}</div></div>`;
function ltDateSetup(d){
  const input = d.querySelector('input[type="date"]');
  const mark = () => d.querySelectorAll(".lt-chip").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.day === input.value)));
  d.querySelectorAll(".lt-chip").forEach(b => { b.onclick = () => { input.value = b.dataset.day; mark(); }; });
  input.oninput = mark; mark();
  return input;
}

function letterWrite(){
  if (ltState !== "ok" || ltLetters.some(l => !l.opened_at) || document.querySelector(".lt-write")) return;
  const sportOnly = typeof appModeHas === "function" && !appModeHas("nutrition");
  const goal = ltGoal.ok && !sportOnly ? { ...ltGoal } : null;
  const d = ltDialog("lt-write", ltT("Écrire ma lettre"));
  d.innerHTML = `<form novalidate>
    <h2>${ltE("Lettre à moi-même")}</h2>
    <p class="lt-text">${ltE("Pourquoi tu t'y mets, ce qui compte pour toi, ce que tu aimerais te rappeler ce jour-là… Écris-toi avec gentillesse.")}</p>
    <textarea maxlength="${LT_MAX}" rows="9" translate="no" aria-label="${ltE("Ma lettre")}" placeholder="${ltE("Salut moi,")}"></textarea>
    <div class="lt-count" translate="no">0 / ${LT_MAX}</div>
    ${goal ? `<fieldset><legend>${ltE("Quand l'ouvrir ?")}</legend>
      <label class="lt-radio"><input type="radio" name="lt-kind" value="goal" checked> <span>${ltE("Quand j'atteindrai mon objectif de poids ({x})", { x: formatWeight(goal.target) })}</span></label>
      <label class="lt-radio"><input type="radio" name="lt-kind" value="date"> <span>${ltE("Un jour que je choisis")}</span></label></fieldset>` : ""}
    ${ltDateHtml()}
    <p class="lt-note">🔒 ${ltE("Tes amis ne la voient jamais. Elle est enregistrée avec ton compte : tu la retrouveras si tu changes de téléphone.")}</p>
    <p class="lt-msg" role="alert"></p>
    <div class="lt-foot"><button type="button" class="lt-link lt-cancel">${ltE("Annuler")}</button><button type="submit" class="lt-btn">${ltE("Fermer l'enveloppe")}</button></div>
  </form>`;
  const area = d.querySelector("textarea"), msg = d.querySelector(".lt-msg"), input = ltDateSetup(d);
  const kind = () => (goal && d.querySelector('[name="lt-kind"]:checked').value === "goal" ? "goal" : "date");
  const sync = () => { d.querySelector(".lt-date").hidden = kind() === "goal"; };
  d.querySelectorAll('[name="lt-kind"]').forEach(r => { r.onchange = sync; });
  sync();
  area.oninput = () => { d.querySelector(".lt-count").textContent = `${area.value.length} / ${LT_MAX}`; msg.textContent = ""; };
  // Une lettre commencée ne se perd pas d'un geste
  let asking = false, saving = false;
  const quit = async () => {
    if (asking || saving) return;
    asking = true;
    const yes = !area.value.trim() || await appConfirm(ltT("Quitter sans garder cette lettre ? Le texte sera perdu."), { ok: ltT("Quitter"), cancel: ltT("Continuer à écrire"), danger: true });
    asking = false;
    if (yes) d.close();
  };
  const leaving = e => { if (area.value.trim()){ e.preventDefault(); e.returnValue = ""; } };
  window.addEventListener("beforeunload", leaving);
  d.addEventListener("close", () => { window.removeEventListener("beforeunload", leaving); d.dataset.done = "1"; });
  d.addEventListener("cancel", e => { e.preventDefault(); quit(); });
  d.querySelector(".lt-cancel").onclick = quit;
  d.querySelector("form").onsubmit = async e => {
    e.preventDefault();
    if (saving) return;
    // Caractères que la base refuse : zéro binaire, moitié d'emoji coupée par la limite
    const body = area.value.replace(/\u0000/g, "").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "").trim();
    if (!body){ msg.textContent = ltT("Écris d'abord quelques mots."); area.focus(); return; }
    const k = kind(), now = new Date().toISOString();
    if (k === "date" && !ltDateOk(input.value)){ msg.textContent = ltT("Choisis un jour entre demain et dans {n} ans.", { n: LT_YEARS }); input.focus(); return; }
    const row = { id: ltUuid(), user_id: currentUser.id, body, kind: k, created_at: now, opened_at: null,
      target_kg: k === "goal" ? Math.round(goal.target * 100) / 100 : null, goal_dir: k === "goal" ? goal.dir : null,
      goal_since: k === "goal" ? now : null, open_on: k === "date" ? input.value : null };
    saving = true;
    let error;
    try { ({ error } = await supabaseClient.from("self_letters").insert(row)); } catch (err){ error = err; }
    saving = false;
    if (error){ msg.textContent = ltT("La lettre n'a pas pu être enregistrée. Ton texte est toujours là : réessaie."); return; }
    d.close();
    await letterRefresh();
    const c = document.getElementById("letter-card");
    if (c){ c.tabIndex = -1; c.focus({ preventScroll: true }); }
  };
  d.showModal();
  area.focus();
}

function letterChooseDate(id){
  const l = ltLetters.find(x => x.id === id);
  if (!l) return;
  const d = ltDialog("lt-pick", ltT("Choisir une date"));
  d.innerHTML = `<form novalidate><h2>${ltE("Choisir une date")}</h2>${ltDateHtml()}<p class="lt-msg" role="alert"></p>
    <div class="lt-foot"><button type="button" class="lt-link lt-cancel">${ltE("Annuler")}</button><button type="submit" class="lt-btn">${ltE("Enregistrer")}</button></div></form>`;
  const input = ltDateSetup(d), msg = d.querySelector(".lt-msg");
  d.querySelector(".lt-cancel").onclick = () => d.close();
  d.querySelector("form").onsubmit = async e => {
    e.preventDefault();
    if (!ltDateOk(input.value)){ msg.textContent = ltT("Choisis un jour entre demain et dans {n} ans.", { n: LT_YEARS }); return; }
    const { error } = await supabaseClient.from("self_letters")
      .update({ kind: "date", open_on: input.value, target_kg: null, goal_dir: null, goal_since: null }).eq("id", id).is("opened_at", null);
    if (error){ msg.textContent = ltT("La date n'a pas pu être enregistrée. Réessaie."); return; }
    d.close();
    letterRefresh();
  };
  d.showModal();
}

async function letterOpenEarly(id){
  if (await appConfirm(ltT("Ouvrir ta lettre maintenant ? Une fois ouverte, elle ne se referme pas. Tu peux aussi la laisser attendre."),
    { ok: ltT("Ouvrir maintenant"), cancel: ltT("La laisser fermée") })) letterOpen(id);
}

// L'enveloppe, puis la lettre. opened_at est écrit au moment où l'on touche l'enveloppe.
function letterOpen(id){
  const l = ltLetters.find(x => x.id === id);
  if (!l || document.querySelector(".lt-read")) return;
  const d = ltDialog("lt-read", ltT("Lettre à moi-même"));
  d.innerHTML = `<div class="lt-stage"><p class="lt-kicker">${ltE("De moi, pour moi")}</p>
    <button type="button" class="lt-big"><span class="lt-flap"></span><span class="lt-seal">C</span><span class="lt-tap">${ltE("Touche l'enveloppe pour l'ouvrir")}</span></button>
    <p class="lt-text">${escHtml(ltSince(l.created_at))}</p><p class="lt-msg" role="alert"></p>
    <button type="button" class="lt-link lt-cancel">${ltE("Plus tard")}</button></div>`;
  d.querySelector(".lt-cancel").onclick = () => d.close();
  const big = d.querySelector(".lt-big");
  big.onclick = async () => {
    if (big.disabled) return;
    big.disabled = true;
    const at = new Date().toISOString();
    let error;
    try { ({ error } = await supabaseClient.from("self_letters").update({ opened_at: at }).eq("id", id).is("opened_at", null)); } catch (e){ error = e; }
    if (error){ big.disabled = false; d.querySelector(".lt-msg").textContent = ltT("La lettre n'a pas pu être ouverte. Réessaie."); return; }
    l.opened_at = at;
    big.classList.add("open");
    const still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => { if (d.open) ltPaper(d, l); }, still ? 0 : 900);
    const home = document.getElementById("letter-home");
    if (home) home.innerHTML = "";
    letterRefresh();
  };
  d.showModal();
  big.focus();
}
function letterRead(id){
  const l = ltLetters.find(x => x.id === id);
  if (!l || !l.opened_at) return;
  const d = ltDialog("lt-read", ltT("Lettre à moi-même"));
  ltPaper(d, l);
  d.showModal();
}
function ltPaper(d, l){
  d.innerHTML = `<article class="lt-paper" tabindex="-1"><p class="lt-kicker">${ltE("Lettre du {x}", { x: ltDate(l.created_at) })}</p>
    <div class="lt-letter notranslate" translate="no"></div></article>
    <div class="lt-foot"><button type="button" class="lt-btn lt-close">${ltE("Fermer")}</button></div>`;
  d.querySelector(".lt-letter").textContent = l.body;
  d.querySelector(".lt-close").onclick = () => d.close();
  d.scrollTop = 0;
  if (d.open) d.querySelector(".lt-paper").focus({ preventScroll: true });
}

async function letterDelete(id){
  const l = ltLetters.find(x => x.id === id);
  if (!l) return;
  const text = l.opened_at ? ltT("Supprimer cette lettre ? Son texte sera effacé pour toujours.")
    : ltT("Supprimer cette lettre sans l'avoir ouverte ? Son texte sera effacé pour toujours.");
  if (!await appConfirm(text, { ok: ltT("Supprimer"), danger: true })) return;
  let error;
  try { ({ error } = await supabaseClient.from("self_letters").delete().eq("id", id)); } catch (e){ error = e; }
  if (error){ appAlert(ltT("La lettre n'a pas pu être supprimée. Réessaie.")); return; }
  letterRefresh();
}

// Saisies faites hors ligne envoyées : on relit
window.addEventListener("calosport-synced", () => { if (ltState !== "loading") letterRefresh(); });
