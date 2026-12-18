// Mode pause / vacances (chantier 36). Chargé par l'accueil, Progression, Objectifs et Réglages.
// Périodes dans profiles.pause_periods = [{ start, end, supp? }] (AAAA-MM-JJ, incluses, heure locale ≈ Paris),
// supp: true = « Garder les rappels de compléments pendant la pause » (décoché par défaut),
// copie localStorage « calosport-pause-<id> » (lecture rapide / hors ligne).
// Pendant une pause : rappels coupés (send-reminders), séries protégées (streaks.js),
// ajustement automatique de l'objectif suspendu (goal-auto.js).
const PAUSE_MAX_DAYS = 60;   // durée maximale d'une pause
const PAUSE_KEEP = 20;       // nombre de périodes gardées (limite de la base)
let pausePeriods = [];

const pauseKey = id => "calosport-pause-" + id;
const pauseValid = p => p && /^\d{4}-\d{2}-\d{2}$/.test(p.start) && /^\d{4}-\d{2}-\d{2}$/.test(p.end) && p.start <= p.end;
function pauseSet(list){
  pausePeriods = (Array.isArray(list) ? list : []).filter(pauseValid).sort((a, b) => a.start < b.start ? -1 : 1);
}

// Lit les périodes (profil si fourni, sinon base, copie locale en secours)
async function loadPausePeriods(userId, profile){
  if (!userId) return pausePeriods;
  try { pauseSet(JSON.parse(localStorage.getItem(pauseKey(userId)) || "[]")); } catch (e) {}
  try {
    let list = profile && "pause_periods" in profile ? profile.pause_periods : undefined;
    if (list === undefined){
      const { data, error } = await supabaseClient.from("profiles").select("pause_periods").eq("id", userId).single();
      if (!error && data) list = data.pause_periods;
    }
    if (list !== undefined){
      pauseSet(list);
      try { localStorage.setItem(pauseKey(userId), JSON.stringify(pausePeriods)); } catch (e) {}
    }
  } catch (e) {}
  return pausePeriods;
}

// Jour (AAAA-MM-JJ) dans une pause ?
function pauseIsDay(key){ return pausePeriods.some(p => p.start <= key && key <= p.end); }
// Pause en cours aujourd'hui (ou null)
function pauseCurrent(){ const k = localISODate(); return pausePeriods.find(p => p.start <= k && k <= p.end) || null; }
// Prochaine pause prévue (ou null)
function pauseUpcoming(){ const k = localISODate(); return pausePeriods.find(p => p.start > k) || null; }
// Semaine (lundi AAAA-MM-JJ) en pause si au moins 4 de ses 7 jours le sont
function pauseIsWeek(monday){
  let n = 0;
  const d = new Date(monday + "T12:00:00");
  for (let i = 0; i < 7; i++){ if (pauseIsDay(localISODate(d))) n++; d.setDate(d.getDate() + 1); }
  return n >= 4;
}
function pauseDaysBetween(a, b){ return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
function pauseDateText(key){
  return new Date(key + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

async function pauseSave(list){
  const before = pausePeriods.slice();
  pauseSet(list);
  while (pausePeriods.length > PAUSE_KEEP) pausePeriods.shift();
  const { error } = await supabaseClient.from("profiles").update({ pause_periods: pausePeriods }).eq("id", currentUser.id);
  if (error){ pausePeriods = before; return false; }
  try { localStorage.setItem(pauseKey(currentUser.id), JSON.stringify(pausePeriods)); } catch (e) {}
  return true;
}

// Nouvelle pause. Renvoie un message d'erreur, ou "" si enregistrée.
// Remplace une pause en cours ou prévue (une seule à la fois) ; jamais dans le passé.
async function pauseStart(start, end, keepSupp){
  const today = localISODate();
  if (!start || !end) return "Choisis la date de début et la date de fin.";
  if (start < today) return "La pause ne peut pas commencer avant aujourd'hui.";
  if (end < start) return "La date de fin doit être après la date de début.";
  if (pauseDaysBetween(start, end) + 1 > PAUSE_MAX_DAYS) return `Une pause dure ${PAUSE_MAX_DAYS} jours au maximum.`;
  if (pauseDaysBetween(today, start) > 365) return "La pause doit commencer dans moins d'un an.";
  const kept = pausePeriods.filter(p => p.end < today).map(p => ({ ...p }));
  const cur = pauseCurrent();
  // une pause en cours garde ses jours déjà passés
  if (cur && cur.start < today){ const y = new Date(); y.setDate(y.getDate() - 1); kept.push({ ...cur, end: localISODate(y) }); }
  kept.push(keepSupp ? { start, end, supp: true } : { start, end });
  return await pauseSave(kept) ? "" : "La pause n'a pas pu être enregistrée. Réessaie plus tard.";
}

// Reprendre maintenant (pause en cours) ou annuler (pause prévue)
async function pauseStop(){
  const today = localISODate();
  const list = pausePeriods.filter(p => p.end < today).map(p => ({ ...p }));
  const cur = pauseCurrent();
  if (cur && cur.start < today){ const y = new Date(); y.setDate(y.getDate() - 1); list.push({ ...cur, end: localISODate(y) }); }
  return pauseSave(list);
}

// Change l'option « garder les rappels de compléments » de la pause en cours ou prévue
async function pauseSetSupp(keep){
  const target = pauseCurrent() || pauseUpcoming();
  if (!target) return false;
  const list = pausePeriods.map(p => {
    if (p !== target) return { ...p };
    const q = { start: p.start, end: p.end };
    if (keep) q.supp = true;
    return q;
  });
  return pauseSave(list);
}

// Bandeau de l'accueil pendant une pause
function pauseBannerHtml(){
  const cur = pauseCurrent();
  if (!cur) return "";
  const txt = cur.supp
    ? `⏸️ Mode pause jusqu'au ${escHtml(pauseDateText(cur.end))} : rappels coupés (sauf compléments), séries protégées.`
    : `⏸️ Mode pause jusqu'au ${escHtml(pauseDateText(cur.end))} : rappels coupés, séries protégées.`;
  return `<div class="pause-banner" role="status">
    <span>${txt}</span>
    <button type="button" class="pause-resume" onclick="pauseResumeFromHome()">Reprendre</button>
  </div>`;
}
async function pauseResumeFromHome(){
  if (!await appConfirm("Reprendre maintenant ? Les rappels repartent dès aujourd'hui.", { ok: "Reprendre", cancel: "Annuler" })) return;
  if (!await pauseStop()){ appAlert("Impossible d'enregistrer. Réessaie plus tard."); return; }
  document.querySelectorAll(".pause-banner").forEach(el => el.remove());
}
