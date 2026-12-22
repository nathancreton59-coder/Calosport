// Nombre de pas du jour (chantier 64). Chargé par l'accueil (carte) et Réglages (activation, objectif).
// Nombre lu sur le téléphone ou la montre, noté À LA MAIN : aucune connexion à un service de santé.
// Table step_logs (schema_v79) : une ligne par jour, noter à nouveau remplace ; hors ligne : QUEUE_TABLES d'offline.js.
// Réglages dans profiles.steps_enabled (null = jamais proposé, false = refusé ou masqué) et profiles.steps_goal,
// copie localStorage « calosport-steps-<id> » (hors ligne ; pending = pas encore envoyé).
// Colonne absente du profil (migration pas encore passée) : rien n'est affiché.
// Les pas n'entrent dans AUCUN calcul de calories : le niveau d'activité en tient déjà compte, et une course
// notée dans Sport serait comptée deux fois.
const STEPS_GOAL_DEFAULT = 8000, STEPS_GOAL_MIN = 1000, STEPS_GOAL_MAX = 50000;
const STEPS_MAX = 100000;        // au-delà : refusé (limite de la base)
const STEPS_CONFIRM = 40000;     // au-delà : on demande si c'est bien ça (un zéro de trop)
const STEPS_FIRST_DAY = "2015-01-01";
let stepsState = { available: false, enabled: null, goal: STEPS_GOAL_DEFAULT };
let stepsRows = null;            // { "AAAA-MM-JJ": { steps, updated_at } }, null = pas lu
let stepsDay = null;             // jour choisi, null = aujourd'hui
let stepsBusy = false, stepsDirty = false, stepsShownToday = null;

const stepsKey = () => "calosport-steps-" + currentUser.id;
const stepsNum = n => n.toLocaleString(window.i18nLang === "en" ? "en-GB" : "fr-FR");
const stepsOn = () => stepsState.available && stepsState.enabled === true;
function stepsLocal(){ try { return JSON.parse(localStorage.getItem(stepsKey()) || "null") || {}; } catch (e){ return {}; } }
function stepsLocalSave(v){ try { localStorage.setItem(stepsKey(), JSON.stringify(Object.assign(stepsLocal(), v))); } catch (e){} }

// « 8 500 », « 8.500 », « 8,500 », « 8500 pas » → 8500 ; null si ce n'est pas un nombre entier clair (« 8,5 », « 85 00 »)
function stepsParse(text){
  const s = String(text ?? "").trim().replace(/\s*(pas|steps)\s*$/i, "").replace(/[\s\u00a0\u202f]+/g, " ");
  if (/^\d{1,9}$/.test(s)) return parseInt(s, 10);
  if (/^\d{1,3}(?:([ .,'’])\d{3})(?:\1\d{3})*$/.test(s)) return parseInt(s.replace(/\D/g, ""), 10);
  return null;
}

// ---------- réglages (compte + copie locale) ----------
function stepsFromProfile(profile){
  const loc = stepsLocal();
  const known = !!profile && "steps_enabled" in profile;
  if (loc.pending || !profile){
    stepsState = { available: known || !!loc.known, enabled: loc.enabled ?? null, goal: loc.goal || STEPS_GOAL_DEFAULT };
    if (known && loc.pending) stepsSend();
  } else {
    stepsState = { available: known, enabled: known ? profile.steps_enabled : null, goal: (known && profile.steps_goal) || STEPS_GOAL_DEFAULT };
    if (known) stepsLocalSave({ known: true, enabled: stepsState.enabled, goal: stepsState.goal });
  }
  return stepsState;
}
async function stepsSend(){
  const sent = { steps_enabled: stepsState.enabled, steps_goal: stepsState.goal };
  try {
    const { error } = await supabaseClient.from("profiles").update(sent).eq("id", currentUser.id);
    if (error) return false;
    if (stepsState.enabled === sent.steps_enabled && stepsState.goal === sent.steps_goal) stepsLocalSave({ pending: false });
    return true;
  } catch (e){ return false; }
}
// Gardé sur l'appareil et renvoyé à la prochaine ouverture si le réseau manque
async function stepsSaveSettings(change){
  Object.assign(stepsState, change);
  stepsLocalSave({ known: true, enabled: stepsState.enabled, goal: stepsState.goal, pending: true });
  return stepsSend();
}
function stepsGoalError(n){
  return n === null || n < STEPS_GOAL_MIN || n > STEPS_GOAL_MAX
    ? t("Choisis un objectif entre {a} et {b} pas.", { a: stepsNum(STEPS_GOAL_MIN), b: stepsNum(STEPS_GOAL_MAX) }) : "";
}

// ---------- données ----------
// Deux lignes pour un même jour (saisie en attente + ancienne copie) : la plus récente compte
function stepsMerge(list, into){
  (list || []).forEach(r => {
    if (!r || !r.step_date) return;
    const had = into[r.step_date];
    if (!had || !(Date.parse(r.updated_at) < Date.parse(had.updated_at))) into[r.step_date] = { steps: r.steps, updated_at: r.updated_at };
  });
  return into;
}
// Adresse sans date : la copie hors ligne reste valable les jours suivants
async function stepsLoad(){
  const { data, error } = await supabaseClient.from("step_logs").select("id, step_date, steps, updated_at")
    .eq("user_id", currentUser.id).order("step_date", { ascending: false }).limit(60);
  if (error) return false;
  stepsRows = stepsMerge(data, {});
  return true;
}
// Jour plus ancien que les 60 dernières lignes. Rend false s'il n'a pas pu être lu.
async function stepsLoadDay(day){
  if (stepsRows && (stepsRows[day] || Object.keys(stepsRows).length < 60)) return true;
  const { data, error } = await supabaseClient.from("step_logs").select("id, step_date, steps, updated_at")
    .eq("user_id", currentUser.id).eq("step_date", day);
  if (error) return false;
  stepsRows = stepsMerge(data, stepsRows || {});
  return true;
}

// ---------- accueil ----------
const stepsEl = id => document.getElementById(id);
const stepsShift = (key, n) => { const d = new Date(key + "T12:00:00"); d.setDate(d.getDate() + n); return localISODate(d); };
const stepsDayText = key => new Date(key + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const stepsPaused = key => typeof pauseIsDay === "function" && pauseIsDay(key);

// Appelé par loadHome (index.html), à chaque chargement de l'accueil
async function stepsHome(profile){
  if (!currentUser) return;
  if (typeof loadPausePeriods === "function") await loadPausePeriods(currentUser.id, profile || undefined);
  stepsFromProfile(profile);
  stepsApply();
  stepsOffer(profile);
  if (stepsOn()) await stepsRefresh();
}
function stepsApply(){
  stepsEl("block-steps").hidden = !stepsOn();
  stepsEl("quick-steps").style.display = stepsOn() ? "" : "none";
}
async function stepsRefresh(){
  stepsRender();
  const read = await stepsLoad();
  if (!read && !stepsRows) stepsMsg("Impossible de lire tes pas pour le moment. Tu peux quand même noter un nombre.");
  stepsRender();
}

// Proposée une fois : un seul jour, à un compte qui a fini le tuto et a plus de 3 jours, jamais pendant une pause
function stepsOffer(profile){
  const box = stepsEl("steps-offer");
  box.innerHTML = "";
  if (!stepsState.available || stepsState.enabled !== null || !profile || !profile.tutorial_done_at) return;
  if (!currentUser.created_at || Date.now() - new Date(currentUser.created_at) < 3 * 86400000) return;
  const today = localISODate(), seen = stepsLocal().offered;
  if (stepsPaused(today) || (seen && seen !== today)) return;
  stepsLocalSave({ offered: today });
  box.innerHTML = `<div class="steps-offer" role="note"><span>👟 Envie de noter aussi ton nombre de pas du jour ?</span>
    <button type="button" class="steps-yes" onclick="stepsAnswer(true)">Ajouter la carte</button>
    <button type="button" onclick="stepsAnswer(false)">Non merci</button></div>`;
}
async function stepsAnswer(yes){
  stepsEl("steps-offer").innerHTML = "";
  const sending = stepsSaveSettings({ enabled: yes });
  stepsApply();
  if (yes){
    stepsEl("block-steps").scrollIntoView({ behavior: "smooth", block: "center" });
    await sending;
    await stepsRefresh();
  } else showQuickToast(t("D'accord. Tu peux l'ajouter plus tard dans Réglages → Accueil."));
}
async function stepsHide(){
  if (!await appConfirm(t("Masquer la carte des pas ? Tes nombres déjà notés sont gardés. Tu peux la remettre dans Réglages → Accueil."), { ok: t("Masquer") })) return;
  stepsSaveSettings({ enabled: false });
  stepsApply();
}
async function stepsChangeGoal(){
  const v = await appPrompt(t("Ton objectif de pas par jour"), stepsNum(stepsState.goal));
  if (v === null) return;
  const n = stepsParse(v), err = stepsGoalError(n);
  if (err){ appAlert(err); return; }
  stepsSaveSettings({ goal: n });
  stepsRender();
}
function quickSteps(){
  closeQuickAdd();
  stepsPick(localISODate());
  stepsEl("block-steps").scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => stepsEl("steps-input").focus(), 400);
}

function stepsMsg(text, bad){
  const m = stepsEl("steps-msg");
  m.textContent = text ? t(text) : "";
  m.classList.toggle("bad", !!bad);
}
async function stepsPick(day){
  const today = localISODate(), el = stepsEl("steps-day");
  // Date incomplète ou impossible : on garde le jour affiché, jamais un autre jour choisi en silence
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today || day < STEPS_FIRST_DAY){
    el.value = stepsDay || today;
    stepsMsg("Choisis un jour passé ou aujourd'hui.", true);
    return;
  }
  stepsDay = day === today ? null : day;
  stepsDirty = false;
  stepsMsg("");
  stepsRender();
  const read = await stepsLoadDay(day);
  if ((stepsDay || localISODate()) !== day) return;   // on a changé de jour entre-temps
  if (!read) stepsMsg("Ce jour ne peut pas être lu sans réseau : ton nombre remplacera celui déjà noté, s'il y en a un.");
  stepsRender();
}

function stepsRender(){
  if (!stepsOn()) return;
  const today = localISODate(), day = stepsDay || today, goal = stepsState.goal, rows = stepsRows || {};
  stepsShownToday = today;
  const row = rows[day], n = row ? row.steps : 0;
  const dayEl = stepsEl("steps-day"), input = stepsEl("steps-input");
  dayEl.min = STEPS_FIRST_DAY; dayEl.max = today; dayEl.value = day;
  stepsEl("steps-title").textContent = stepsDay ? stepsDayText(day) : t("Aujourd'hui");
  stepsEl("steps-total").textContent = `${row ? stepsNum(n) : "—"} / ${stepsNum(goal)}`;
  const pct = Math.min(100, n / goal * 100), bar = stepsEl("steps-bar");
  bar.style.width = pct + "%";
  const track = bar.parentElement;
  track.setAttribute("aria-valuenow", Math.round(pct));
  track.setAttribute("aria-valuetext", t("{a} pas sur {b}", { a: stepsNum(n), b: stepsNum(goal) }));
  stepsEl("steps-state").textContent = stepsPaused(day) ? t("Jour de pause : ton objectif ne compte pas.")
    : !row ? t("Pas encore noté.")
    : n >= goal ? t("Objectif atteint 🎉")
    : stepsDay ? t("{a} pas de moins que ton objectif.", { a: stepsNum(goal - n) })
    : t("Encore {a} pas pour ton objectif.", { a: stepsNum(goal - n) });
  if (!stepsDirty) input.value = row ? stepsNum(n) : "";   // ne jamais effacer un nombre en train d'être tapé
  stepsEl("steps-save").textContent = row ? t("Remplacer") : t("Noter");
  stepsEl("steps-clear").hidden = !row;

  // 7 derniers jours : toucher un jour pour le compléter ou le corriger
  const days = [6, 5, 4, 3, 2, 1, 0].map(i => stepsShift(today, -i));
  const top = Math.max(goal, ...days.map(d => rows[d] ? rows[d].steps : 0));
  const html = days.map(d => {
    const v = rows[d] ? rows[d].steps : 0, off = stepsPaused(d);
    const label = `${stepsDayText(d)} : ${v ? t("{n} pas", { n: stepsNum(v) }) : t("rien de noté")}${off ? ", " + t("jour de pause") : ""}`;
    const short = new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
    return `<button type="button" class="steps-col${d === day ? " sel" : ""}${v >= goal ? " ok" : ""}${off ? " off" : ""}" data-day="${d}" onclick="stepsPick('${d}')" aria-pressed="${d === day}" aria-label="${escHtml(label)}">
      <span class="n">${v ? stepsNum(v) : "—"}</span><span class="b"><i style="height:${v ? Math.max(4, v / top * 100) : 0}%"></i><em style="bottom:${goal / top * 100}%"></em></span><span class="d">${escHtml(short)}</span></button>`;
  }).join("");
  const week = stepsEl("steps-week");
  if (week.innerHTML !== html){
    const f = document.activeElement && document.activeElement.closest && document.activeElement.closest("#steps-week [data-day]");
    const back = f && f.dataset.day;
    week.innerHTML = html;
    if (back){ const b = week.querySelector(`[data-day="${back}"]`); if (b) b.focus({ preventScroll: true }); }
  }
  const noted = days.filter(d => rows[d] && !stepsPaused(d));
  const avg = noted.length ? Math.round(noted.reduce((s, d) => s + rows[d].steps, 0) / noted.length) : 0;
  stepsEl("steps-avg").textContent = noted.length > 1 ? t("Moyenne : {a} pas par jour, sur {b} jours notés.", { a: stepsNum(avg), b: noted.length }) : "";
}

async function stepsSave(){
  if (stepsBusy || !currentUser) return;
  const input = stepsEl("steps-input"), day = stepsEl("steps-day").value;   // le jour affiché à l'écran, même si minuit vient de passer
  const n = stepsParse(input.value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > localISODate() || day < STEPS_FIRST_DAY){ stepsMsg("Choisis un jour passé ou aujourd'hui.", true); return; }
  if (n === null || n < 1 || n > STEPS_MAX){
    stepsMsg(n === null ? "Écris le nombre en entier, par exemple 8500." : t("Indique un nombre entre {a} et {b}.", { a: 1, b: stepsNum(STEPS_MAX) }), true);
    input.focus();
    return;
  }
  stepsBusy = true;
  const btn = stepsEl("steps-save");
  btn.disabled = true;
  try {
    if (n > STEPS_CONFIRM && !await appConfirm(t("{a} pas en une journée, c'est beaucoup. C'est bien ce nombre ?", { a: stepsNum(n) }), { ok: t("Oui, noter"), cancel: t("Corriger") })) return;
    const old = stepsRows && stepsRows[day];
    // Toujours plus récent que le nombre remplacé, même si l'horloge du téléphone retarde
    const at = new Date(Math.max(Date.now(), old ? Date.parse(old.updated_at) + 1 : 0)).toISOString();
    const { error } = await supabaseClient.from("step_logs").upsert(
      { user_id: currentUser.id, step_date: day, steps: n, updated_at: at }, { onConflict: "user_id,step_date" });
    if (error){ stepsMsg("Nombre non enregistré. Vérifie ta connexion puis réessaie.", true); return; }
    stepsRows = stepsRows || {};
    stepsRows[day] = { steps: n, updated_at: at };
    stepsDirty = false;
    stepsMsg(old && old.steps !== n ? t("✓ Remplacé : {a} pas (avant : {b}).", { a: stepsNum(n), b: stepsNum(old.steps) }) : t("✓ {a} pas notés.", { a: stepsNum(n) }));
    stepsRender();
    await stepsLoad();
    await stepsLoadDay(day);
    stepsRender();
  } finally { stepsBusy = false; btn.disabled = false; }
}
async function stepsClear(){
  const day = stepsEl("steps-day").value, row = stepsRows && stepsRows[day];
  if (stepsBusy || !row) return;
  if (!await appConfirm(t("Effacer les {a} pas de ce jour ({x}) ?", { a: stepsNum(row.steps), x: stepsDayText(day) }), { ok: t("Effacer"), danger: true })) return;
  stepsBusy = true;
  try {
    // Seulement le nombre affiché : un nombre noté entre-temps sur un autre appareil est gardé
    const { error } = await supabaseClient.from("step_logs").delete()
      .eq("user_id", currentUser.id).eq("step_date", day).lte("updated_at", row.updated_at);
    if (error){ stepsMsg("Impossible d'effacer. Vérifie ta connexion puis réessaie.", true); return; }
    delete stepsRows[day];
    stepsDirty = false;
    stepsMsg("Effacé.");
    stepsRender();
    await stepsLoad();
    await stepsLoadDay(day);
    stepsRender();
  } finally { stepsBusy = false; }
}

if (document.getElementById("block-steps")){
  stepsEl("steps-input").addEventListener("input", () => { stepsDirty = true; });
  stepsEl("steps-input").addEventListener("focus", e => e.target.select());
  // Saisies parties au retour du réseau : on relit
  window.addEventListener("calosport-synced", () => { if (stepsOn()) stepsRefresh(); });
  // Appli rouverte le lendemain : « Aujourd'hui » ne doit plus désigner la veille
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !stepsOn() || stepsBusy || !stepsShownToday || stepsShownToday === localISODate()) return;
    if (stepsDirty && !stepsDay) stepsDay = stepsShownToday;   // nombre tapé hier, pas encore enregistré : il reste sur hier
    stepsMsg("");
    stepsRefresh();
  });
}

// ---------- Réglages → Accueil ----------
function renderStepsSettings(){
  const box = document.getElementById("steps-settings");
  if (!box) return;
  box.hidden = !stepsState.available;
  if (!stepsState.available){ box.innerHTML = ""; return; }
  box.innerHTML = `<div class="settings-row" id="steps-switch-row"><div class="settings-row-body">
      <label class="settings-row-label" for="steps-switch">👟 Nombre de pas du jour</label>
      <div class="settings-row-sub">Une carte sur l'accueil pour noter à la main le nombre lu sur ton téléphone ou ta montre. Tes pas ne changent ni tes calories ni ton objectif.</div></div>
      <label class="switch"><input type="checkbox" id="steps-switch" ${stepsOn() ? "checked" : ""} onchange="stepsSetFromSettings(this.checked)"><span class="slider"></span></label></div>
    ${stepsOn() ? `<form class="settings-row" novalidate onsubmit="event.preventDefault(); stepsGoalFromSettings();"><div class="settings-row-body"><label class="settings-row-label" for="steps-goal">Objectif de pas par jour</label></div>
      <input type="text" inputmode="numeric" autocomplete="off" maxlength="9" id="steps-goal" class="pause-date" style="width:96px;" value="${stepsNum(stepsState.goal)}">
      <button type="submit" class="theme-pill">OK</button></form>` : ""}
    <div class="save-msg" id="steps-settings-msg" role="status" style="display:none;"></div>`;
}
function stepsSettingsMsg(text){
  const m = document.getElementById("steps-settings-msg");
  m.textContent = text; m.style.display = "block";
  clearTimeout(window._stT); window._stT = setTimeout(() => { m.style.display = "none"; }, 4000);
}
const stepsSavedText = ok => ok ? t("Enregistré ✓") : t("Enregistré sur cet appareil, le compte sera mis à jour plus tard.");
async function stepsSetFromSettings(on){
  const sending = stepsSaveSettings({ enabled: on });
  renderStepsSettings();
  renderHomeBlocksList();
  const sw = document.getElementById("steps-switch"); if (sw) sw.focus({ preventScroll: true });
  stepsSettingsMsg(stepsSavedText(await sending));
}
async function stepsGoalFromSettings(){
  const el = document.getElementById("steps-goal"), n = stepsParse(el.value), err = stepsGoalError(n);
  if (err){ stepsSettingsMsg(err); return; }
  el.value = stepsNum(n);
  stepsSettingsMsg(stepsSavedText(await stepsSaveSettings({ goal: n })));
}
