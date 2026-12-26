// Humeur du jour (chantier 72). Chargé par l'accueil (carte) et Réglages (activation).
// Un appui sur un visage = l'humeur du jour. Facultatif, coupé au départ, activé dans Réglages → Accueil.
// Donnée de santé : visible par la personne seule, jamais montrée aux amis, aucun texte libre, aucun score ni diagnostic.
// Table mood_logs (schema_v84) : une ligne par jour, noter à nouveau remplace ; hors ligne : QUEUE_TABLES d'offline.js.
// Accord exprès demandé à la première activation : profiles.mood_consent_at (daté par la base). Sans lui, la carte reste
// coupée et la base refuse toute humeur. Couper la carte garde l'accord ; retirer l'accord santé l'efface (déclencheur).
// Réglage dans profiles.mood_enabled (null ou false = coupé), copie localStorage « calosport-mood-<id> »
// (hors ligne ; pending = pas encore envoyé ; helpClosed = jour où le message de soutien a été fermé).
// Colonne absente du profil (migration pas encore passée) : rien n'est affiché.
// Pause / vacances : rien à protéger (ni objectif, ni série, ni rappel), la carte marche comme d'habitude.
const MOODS = [null,   // niveaux 1 à 5 : ne jamais changer leur ordre (valeurs enregistrées)
  { face: "😞", word: "Très bas" }, { face: "🙁", word: "Bas" }, { face: "😐", word: "Moyen" },
  { face: "🙂", word: "Bien" }, { face: "😄", word: "Très bien" }];
const MOOD_FIRST_DAY = "2015-01-01", MOOD_DAYS = 30, MOOD_ROWS = 60;
// Message de soutien : les 3 dernières humeurs notées sont « Très bas », la dernière aujourd'hui ou hier, toutes sur 7 jours.
// Fermé : pas remontré tout seul pendant 7 jours. Il reste toujours accessible par « Besoin de parler à quelqu'un ? ».
const MOOD_LOW_COUNT = 3, MOOD_LOW_WINDOW = 7, MOOD_HELP_QUIET = 7;
// 3114 : numéro national de prévention du suicide, gratuit, 24 h/24, 7 j/7 (France métropolitaine et outre-mer).
// Sources officielles, consultées le 23 déc. 2026 : https://3114.fr/ et
// https://sante.gouv.fr/que-faire-et-qui-sadresser-face-une-crise-suicidaire (danger immédiat : 15 ou 112).
const MOOD_HELP_TEL = "3114";

let moodState = { available: false, enabled: null, consent: false };
let moodRows = null;             // { "AAAA-MM-JJ": { mood, updated_at } }, null = pas lu
let moodDay = null;              // jour choisi, null = aujourd'hui
let moodShown = null, moodShownToday = null;   // jour affiché à l'écran : un appui compte pour lui, même si minuit vient de passer
let moodReady = false;           // réglage lu, carte affichée ou non (search.js)
let moodHelpAsked = false;
let moodSeq = 0, moodWaiting = 0, moodChain = Promise.resolve();   // envois l'un après l'autre, dans l'ordre des appuis

const moodKey = () => "calosport-mood-" + currentUser.id;
const moodOn = () => moodState.available && moodState.consent && moodState.enabled === true;
function moodLocal(){ try { return JSON.parse(localStorage.getItem(moodKey()) || "null") || {}; } catch (e){ return {}; } }
function moodLocalSave(v){ try { localStorage.setItem(moodKey(), JSON.stringify(Object.assign(moodLocal(), v))); } catch (e){} }

// ---------- réglage (compte + copie locale) ----------
function moodFromProfile(profile){
  const loc = moodLocal(), known = !!profile && "mood_enabled" in profile;
  if (!profile){ moodState = { available: !!loc.known, enabled: loc.enabled ?? null, consent: !!loc.consent }; return; }
  const consent = known && !!profile.mood_consent_at;
  if (consent && loc.pending){
    moodState = { available: true, enabled: loc.enabled ?? null, consent };
    moodSendSetting();
  } else {
    moodState = { available: known, enabled: consent ? profile.mood_enabled : null, consent };
    if (known) moodLocalSave({ known: true, enabled: moodState.enabled, consent, pending: false });
  }
}
// Accord santé retiré : plus rien d'actif sur cet appareil non plus
function moodForget(){
  moodState.enabled = false; moodState.consent = false;
  moodLocalSave({ enabled: false, consent: false, pending: false });
}
let moodSetting = Promise.resolve();   // un envoi à la fois : le dernier choix gagne
function moodSendSetting(){ return moodSetting = moodSetting.then(moodSendSettingNow); }
async function moodSendSettingNow(){
  const sent = moodState.enabled;
  try {
    const { error } = await supabaseClient.from("profiles").update({ mood_enabled: sent }).eq("id", currentUser.id);
    if (error) return false;
    if (moodState.enabled === sent) moodLocalSave({ pending: false });
    return true;
  } catch (e){ return false; }
}
// Gardé sur l'appareil et renvoyé à la prochaine ouverture si le réseau manque
function moodSaveSetting(on){
  moodState.enabled = on;
  moodLocalSave({ known: true, enabled: on, pending: true });
  return moodSendSetting();
}

// ---------- données ----------
// Deux lignes pour un même jour (saisie en attente + ancienne copie) : la plus récente compte
function moodMerge(list, into){
  (list || []).forEach(r => {
    if (!r || !r.mood_date || !MOODS[r.mood]) return;
    const had = into[r.mood_date];
    if (!had || !(Date.parse(r.updated_at) < Date.parse(had.updated_at))) into[r.mood_date] = { mood: r.mood, updated_at: r.updated_at };
  });
  return into;
}
const moodQuery = () => supabaseClient.from("mood_logs").select("id, mood_date, mood, updated_at").eq("user_id", currentUser.id);
// Adresse sans date : la copie hors ligne reste valable les jours suivants. Rend false si la lecture a échoué.
async function moodLoad(){
  const seq = moodSeq;
  const { data, error } = await moodQuery().order("mood_date", { ascending: false }).limit(MOOD_ROWS);
  if (error) return false;
  if (seq === moodSeq) moodRows = moodMerge(data, {});   // un appui entre-temps : cette lecture est déjà périmée
  return true;
}
// Jour plus ancien que les dernières lignes lues
async function moodLoadDay(day){
  if (moodRows && (moodRows[day] || Object.keys(moodRows).length < MOOD_ROWS)) return true;
  const seq = moodSeq;
  const { data, error } = await moodQuery().eq("mood_date", day);
  if (error) return false;
  if (seq === moodSeq) moodRows = moodMerge(data, moodRows || {});
  return true;
}

// ---------- calculs ----------
const moodShift = (key, n) => { const d = new Date(key + "T12:00:00"); d.setDate(d.getDate() + n); return localISODate(d); };
const moodDayText = key => new Date(key + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
function moodIsLow(rows, today){
  const last = Object.keys(rows || {}).filter(d => d <= today).sort().reverse().slice(0, MOOD_LOW_COUNT);
  return last.length === MOOD_LOW_COUNT && last.every(d => rows[d].mood === 1)
    && last[0] >= moodShift(today, -1) && last[MOOD_LOW_COUNT - 1] > moodShift(today, -MOOD_LOW_WINDOW);
}
function moodHelpAuto(today){
  const closed = moodLocal().helpClosed;
  return moodIsLow(moodRows, today) && !(closed && today < moodShift(closed, MOOD_HELP_QUIET));
}

// ---------- accueil ----------
const moodEl = id => document.getElementById(id);

// Appelé par loadHome (index.html), à chaque chargement de l'accueil
async function moodHome(profile){
  if (!currentUser) return;
  moodFromProfile(profile);
  moodApply();
  moodReady = true;
  if (moodOn()) await moodRefresh();
}
function moodApply(){
  moodEl("block-mood").hidden = !moodOn();
  moodEl("quick-mood").style.display = moodOn() ? "" : "none";
}
const MOOD_UNREAD = "Impossible de lire tes humeurs pour le moment. Tu peux quand même noter la tienne.";
async function moodRefresh(){
  moodRender();
  const read = await moodLoad();
  if (!read && !moodRows) moodMsg(MOOD_UNREAD);
  else if (moodEl("mood-msg").textContent === t(MOOD_UNREAD)) moodMsg("");
  moodRender();
}
async function moodHide(){
  if (!await appConfirm(t("Masquer la carte de l'humeur ? Ce que tu as déjà noté est gardé. Tu peux la remettre dans Réglages → Accueil."), { ok: t("Masquer") })) return;
  moodSaveSetting(false);
  moodApply();
}
function quickMood(){
  closeQuickAdd();
  moodPick(localISODate());
  pageReveal(moodEl("block-mood"));
  moodEl("block-mood").scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => moodEl("mood-faces").querySelector("button").focus({ preventScroll: true }), 400);
}
function moodMsg(text, bad){
  const m = moodEl("mood-msg");
  m.textContent = text ? t(text) : "";
  m.classList.toggle("bad", !!bad);
}
async function moodPick(day){
  const today = localISODate();
  // Date incomplète ou impossible : on garde le jour affiché, jamais un autre jour choisi en silence
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today || day < MOOD_FIRST_DAY){
    moodEl("mood-day").value = moodDay || today;
    moodMsg("Choisis un jour passé ou aujourd'hui.", true);
    return;
  }
  moodDay = day === today ? null : day;
  moodMsg("");
  moodRender();
  const read = await moodLoadDay(day);
  if ((moodDay || localISODate()) !== day) return;   // on a changé de jour entre-temps
  if (!read) moodMsg("Ce jour ne peut pas être lu sans réseau : ton choix remplacera celui déjà noté, s'il y en a un.");
  moodRender();
}

// Remplace le contenu seulement s'il a changé, en gardant l'élément choisi au clavier
function moodFill(box, html){
  if (box._html === html) return;
  const f = document.activeElement, back = f && box.contains(f) ? f.dataset.k : null;
  box.innerHTML = html; box._html = html;
  if (back){ const b = box.querySelector(`[data-k="${back}"]`); if (b) b.focus({ preventScroll: true }); }
}
function moodRender(){
  if (!moodOn()) return;
  const today = localISODate(), day = moodDay || today, rows = moodRows || {}, row = rows[day];
  moodShown = day; moodShownToday = today;
  const now = rows[today];
  moodEl("mood-now").textContent = now ? `${MOODS[now.mood].face} ${t(MOODS[now.mood].word)}` : t("À noter");
  moodEl("mood-title").textContent = moodDay ? moodDayText(day) : t("Comment te sens-tu aujourd'hui ?");
  moodFill(moodEl("mood-faces"), [1, 2, 3, 4, 5].map(n => `<button type="button" class="mood-face m${n}" data-k="${n}" aria-pressed="${!!row && row.mood === n}" onclick="moodSet(${n})"><span class="f" aria-hidden="true">${MOODS[n].face}</span><span class="w">${escHtml(t(MOODS[n].word))}</span></button>`).join(""));
  moodEl("mood-clear").hidden = !row;
  const dayEl = moodEl("mood-day");
  dayEl.min = MOOD_FIRST_DAY; dayEl.max = today; dayEl.value = day;

  // 30 derniers jours, en semaines du lundi au dimanche : toucher un jour pour le compléter ou le corriger
  const days = Array.from({ length: MOOD_DAYS }, (_, i) => moodShift(today, i - MOOD_DAYS + 1));
  const lead = (new Date(days[0] + "T12:00:00").getDay() + 6) % 7, monday = moodShift(days[0], -lead);
  const heads = [0, 1, 2, 3, 4, 5, 6].map(i => `<span class="h" aria-hidden="true">${escHtml(new Date(moodShift(monday, i) + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", ""))}</span>`).join("");
  moodFill(moodEl("mood-month"), heads + "<span></span>".repeat(lead) + days.map(d => {
    const r = rows[d], label = `${moodDayText(d)} : ${t(r ? MOODS[r.mood].word : "rien de noté")}`;
    return `<button type="button" class="mood-cell${r ? " m" + r.mood : ""}" data-k="${d}" aria-pressed="${d === day}" aria-label="${escHtml(label)}" title="${escHtml(label)}" onclick="moodPick('${d}')"><span class="n">${+d.slice(8)}</span><span class="f">${r ? MOODS[r.mood].face : "·"}</span></button>`;
  }).join(""));
  const n = days.filter(d => rows[d]).length;
  moodEl("mood-count").textContent = n === 0 ? t("0 jour noté") : n === 1 ? t("1 jour noté") : t("{n} jours notés", { n });
  moodRenderHelp(today);
}
function moodRenderHelp(today){
  const say = text => t(text).replace(/ (?=[:;?!]|h\/)/g, "\u00a0").replace(/7 j\//, "7\u00a0j/");   // pas de « : » ni de « h/24 » seul en début de ligne
  const auto = moodHelpAuto(today), show = auto || moodHelpAsked;
  moodEl("mood-help-link").setAttribute("aria-expanded", String(show));
  // Le message de soutien ne doit jamais rester caché dans la carte repliée
  if (auto && !moodEl("mood-help").firstChild) pageReveal(moodEl("mood-help"));
  moodFill(moodEl("mood-help"), !show ? "" : `<div class="mood-help" role="note">
      ${auto ? `<p><b>${say("Ces derniers jours ont l'air difficiles.")}</b></p>` : ""}
      <p>${say("Tu n'as pas à garder ça pour toi. Si tu en as envie, parles-en à un proche, à ton médecin ou à un autre professionnel de santé.")}</p>
      <p>${say("Si tu penses au suicide, tu peux appeler le 3114, le numéro national de prévention du suicide : gratuit, 24 h/24 et 7 j/7. En cas de danger immédiat, appelle le 15 ou le 112. Hors de France, appelle les secours ou une ligne d'écoute de ton pays.")}</p>
      <div class="mood-help-btns"><a href="tel:${MOOD_HELP_TEL}">${say("📞 Appeler le 3114")}</a><button type="button" data-k="close" onclick="moodHelpClose()">${say("Fermer")}</button></div>
      <p class="small">${say("Calosport ne pose aucun diagnostic et ne prévient personne : ce que tu notes reste visible par toi seul.")}</p></div>`);
}
function moodHelpToggle(){
  if (moodEl("mood-help").firstChild){ moodHelpClose(); return; }
  moodHelpAsked = true;
  moodRenderHelp(localISODate());
  moodEl("mood-help").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function moodHelpClose(){
  const today = localISODate();
  if (moodHelpAuto(today)) moodLocalSave({ helpClosed: today });
  moodHelpAsked = false;
  moodRenderHelp(today);
  moodEl("mood-help-link").focus({ preventScroll: true });
}

// L'écran change tout de suite, l'envoi suit. Un refus remet ce qui était noté avant.
function moodWrite(day, next, send, failText){
  const old = moodRows && moodRows[day];
  moodRows = moodRows || {};
  if (next) moodRows[day] = next; else delete moodRows[day];
  moodSeq++; moodWaiting++;
  moodRender();
  moodChain = moodChain.then(async () => {
    let failed = false;
    try { failed = !!(await send()).error; } catch (e){ failed = true; }
    moodWaiting--;
    if (failed){
      if (moodRows[day] === next){ if (old) moodRows[day] = old; else delete moodRows[day]; }
      if (moodShown === day) moodMsg(failText, true);
      moodRender();
    }
    if (moodWaiting) return;   // d'autres appuis suivent : on relira après le dernier
    if (await moodLoad() && moodDay) await moodLoadDay(moodDay);
    moodRender();
  });
  return moodChain;
}
function moodSet(n){
  if (!currentUser || !MOODS[n]) return;
  const day = moodShown, old = moodRows && moodRows[day];
  if (old && old.mood === n){ moodMsg("Déjà noté ✓"); return; }
  // Toujours plus récent que l'humeur remplacée, même si l'horloge du téléphone retarde
  const at = new Date(Math.max(Date.now(), old ? Date.parse(old.updated_at) + 1 : 0)).toISOString();
  const uid = currentUser.id;
  moodMsg(old ? "Modifié ✓" : "C'est noté ✓");
  return moodWrite(day, { mood: n, updated_at: at }, () => supabaseClient.from("mood_logs").upsert(
    { user_id: uid, mood_date: day, mood: n, updated_at: at }, { onConflict: "user_id,mood_date" }),
    "Humeur non enregistrée. Vérifie ta connexion puis réessaie.");
}
function moodClear(){
  const day = moodShown, row = moodRows && moodRows[day], uid = currentUser && currentUser.id;
  if (!uid || !row) return;
  moodMsg("Humeur effacée.");
  // Seulement l'humeur affichée : une humeur notée entre-temps sur un autre appareil est gardée
  const done = moodWrite(day, undefined, () => supabaseClient.from("mood_logs").delete()
    .eq("user_id", uid).eq("mood_date", day).lte("updated_at", row.updated_at),
    "Impossible d'effacer. Vérifie ta connexion puis réessaie.");
  moodEl("mood-faces").querySelector("button").focus({ preventScroll: true });
  return done;
}

if (document.getElementById("block-mood")){
  // Saisies parties au retour du réseau : on relit
  window.addEventListener("calosport-synced", () => { if (moodOn() && !moodWaiting) moodRefresh(); });
  // Appli rouverte le lendemain : « aujourd'hui » ne doit plus désigner la veille
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !moodOn() || !moodShownToday || moodShownToday === localISODate()) return;
    moodMsg("");
    moodRefresh();
  });
}

// ---------- Réglages → Accueil : interrupteur dans la liste des blocs (renderHomeBlocksList) ----------
function moodSettingsMsg(text){
  const m = document.getElementById("mood-settings-msg");
  m.textContent = t(text);
  m.style.display = "block";
  clearTimeout(window._moodT); window._moodT = setTimeout(() => { m.style.display = "none"; }, 5000);
}
// Première activation : accord exprès, enregistré dans le compte avant toute humeur (donc réseau obligatoire). Rend true s'il existe.
async function moodAskConsent(){
  if (!await appConfirm(t("Ton humeur est une donnée de santé. J'accepte que Calosport l'enregistre pour me l'afficher. Elle n'est visible que par moi et je peux l'effacer à tout moment."), { ok: t("J'accepte"), cancel: t("Refuser") })) return false;
  let failed = false;
  try { failed = !!(await supabaseClient.from("profiles").update({ mood_consent_at: new Date().toISOString(), mood_enabled: true }).eq("id", currentUser.id)).error; }
  catch (e){ failed = true; }
  if (failed){ moodSettingsMsg("Ton accord n'a pas pu être enregistré, la carte reste coupée. Vérifie ta connexion puis réessaie."); return false; }
  moodState.consent = true;
  moodLocalSave({ consent: true });
  return true;
}
async function moodSetFromSettings(on){
  if (on && !moodState.consent && !await moodAskConsent()){ moodSyncSwitch(); return; }
  const ok = await moodSaveSetting(on);
  moodSyncSwitch();
  moodSettingsMsg(ok ? "Enregistré ✓" : "Enregistré sur cet appareil, le compte sera mis à jour plus tard.");
}
function moodSyncSwitch(){
  const sw = document.querySelector('.home-block-row[data-key="mood"] input');
  if (sw) sw.checked = moodOn();
}
