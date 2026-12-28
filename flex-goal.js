// Objectif souplesse (retour d'une testeuse qui danse, 28 déc.) : nombre de routines d'étirements par semaine (mobility.js).
// Chargé par l'accueil (carte), l'inscription (question), Réglages (interrupteur) et Sport (rappel dans « Étirements et mobilité »).
// profiles.flex_goal (schema_v90) : null = jamais choisi, 0 = coupé, 1 à 7 = routines par semaine ; copie localStorage « calosport-flex-<id> ».
// Routines faites : le compteur de mobility.js, gardé sur l'appareil (calosport-mobility-<id>). Colonne absente : rien n'est affiché.
const FLEX_DEFAULT = 2;
let flexState = { available: false, goal: null };
const flexKey = () => "calosport-flex-" + currentUser.id;
const flexOn = () => flexState.available && flexState.goal > 0;
function flexLocal(){ try { return JSON.parse(localStorage.getItem(flexKey()) || "null") || {}; } catch (e){ return {}; } }
function flexLocalSave(v){ try { localStorage.setItem(flexKey(), JSON.stringify(v)); } catch (e){} }

function flexFromProfile(profile){
  const loc = flexLocal(), known = !!profile && "flex_goal" in profile;
  if (loc.pending || !profile){
    flexState = { available: known || "goal" in loc, goal: loc.goal ?? null };
    if (known && loc.pending) flexSend();
  } else {
    flexState = { available: known, goal: known ? profile.flex_goal : null };
    if (known) flexLocalSave({ goal: flexState.goal });
  }
}
async function flexSend(){
  const goal = flexState.goal;
  try {
    const { error } = await supabaseClient.from("profiles").update({ flex_goal: goal }).eq("id", currentUser.id);
    if (error) return false;
    if (flexState.goal === goal) flexLocalSave({ goal });
    return true;
  } catch (e){ return false; }
}
// Gardé sur l'appareil et renvoyé à la prochaine ouverture si le réseau manque
function flexSave(goal){
  flexState = { available: true, goal };
  flexLocalSave({ goal, pending: true });
  return flexSend();
}
function flexWeekCount(){
  let log = []; try { log = JSON.parse(localStorage.getItem("calosport-mobility-" + currentUser.id) || "[]"); } catch (e){}
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  const monday = localISODate(d);
  return (Array.isArray(log) ? log : []).filter(x => x && String(x.d) >= monday).length;
}
const flexText = (n, goal) => n >= goal ? t("Objectif de la semaine atteint 🎉") : n ? t("Encore {n} cette semaine.", { n: goal - n }) : t("Une routine guidée dure de 5 à 10 minutes.");

// ---------- accueil ----------
function flexHome(profile){
  if (!currentUser) return;
  flexFromProfile(profile);
  flexRender();
}
function flexRender(){
  const el = document.getElementById("block-flex");
  if (!el) return;
  el.hidden = !flexOn();
  if (!flexOn()) return;
  const n = flexWeekCount(), goal = flexState.goal;
  document.getElementById("flex-total").textContent = `${n} / ${goal}`;
  document.getElementById("flex-bar").style.width = Math.min(100, n / goal * 100) + "%";
  document.getElementById("flex-bar").parentElement.setAttribute("aria-valuenow", Math.round(Math.min(100, n / goal * 100)));
  document.getElementById("flex-state").textContent = flexText(n, goal);
}
async function flexChangeGoal(){
  const v = await appPrompt(t("Combien de routines d'étirements par semaine ? (1 à 7)"), String(flexState.goal || FLEX_DEFAULT));
  if (v == null) return;
  const n = parseInt(v, 10);
  if (!(n >= 1 && n <= 7)){ await appAlert(t("Choisis un nombre entre 1 et 7.")); return; }
  const s = flexSave(n); flexRender(); await s;
}

// ---------- Sport → « Étirements et mobilité » ----------
function flexMobilityHtml(){
  if (!currentUser || !flexState.available) return "";
  if (!flexOn()) return `<button type="button" class="it-hint flex-set btn-reset" onclick="flexFromSport()">🎯 ${t("Me fixer un objectif souplesse")}</button>`;
  const n = flexWeekCount();
  return `<p class="it-hint flex-line">🎯 ${t("Objectif souplesse : {n} sur {g} cette semaine", { n, g: flexState.goal })}</p>`;
}
async function flexFromSport(){ await flexChangeGoal(); openMobility(); }
