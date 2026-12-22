// Reporter une séance (chantier 53). Chargé par la page Sport, l'accueil et le Calendrier.
//
// « Je n'ai pas pu » → demain, un autre jour, ou toute la suite décalée du même nombre de jours.
// - Seule la date (workouts.scheduled_at) change, et seulement pour des séances pas encore terminées.
//   L'heure locale reste la même, y compris au passage à l'heure d'été ou d'hiver.
// - Les nouvelles dates sont calculées une fois pour toutes AVANT d'écrire (dates finales, pas « +1 jour ») et gardées
//   dans localStorage « calosport-reschedule-<id> » pendant l'envoi : si ça s'arrête au milieu, la page Sport propose
//   de finir, et une séance déjà à sa nouvelle date n'est jamais décalée une deuxième fois.
// - Page Sport : carte discrète pour la dernière séance manquée (7 jours au plus). « La laisser » la masque
//   (localStorage « calosport-missed-<id> »), rien n'est supprimé. Rien pendant une pause (pause.js).
// - Séance déjà commencée : on propose d'abord de la reprendre ; les séries faites sont toujours gardées.
// - Marche hors ligne : écritures dans la file d'offline.js, qui montre aussi la séance à sa nouvelle date.

const RS_MISSED_DAYS = 7;
let rsBusy = false;

// ---------- dates (jours AAAA-MM-JJ et heure locale) ----------
const rsDayKey = iso => localISODate(new Date(iso));
function rsDayDiff(a, b){
  const n = k => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  return n(b) - n(a);
}
function rsAddDays(key, days){
  const [y, m, d] = key.split("-").map(Number);
  return localISODate(new Date(y, m - 1, d + days, 12));
}
// Même heure locale, un autre jour
function rsMoveIso(iso, key){
  const o = new Date(iso), [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, o.getHours(), o.getMinutes(), o.getSeconds(), o.getMilliseconds()).toISOString();
}
const rsDateText = (key, opts) => new Date(key + "T12:00:00").toLocaleDateString("fr-FR", opts || { weekday: "long", day: "numeric", month: "long" });
const rsTimeText = iso => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const rsColon = () => window.i18nLang === "en" ? ": " : " : ";
const rsDaysText = n => n === 1 ? t("1 jour") : t("{n} jours", { n });

// Liste des déplacements [{ id, from, to }] : cette séance, et toutes les suivantes si « shift »
function rsPlan(w, dayKey, shift, planned){
  const delta = rsDayDiff(rsDayKey(w.scheduled_at), dayKey);
  if (!delta) return [];
  const list = [w];
  if (shift && delta > 0) list.push(...rsLater(w, planned));
  return list.map(x => ({ id: x.id, from: x.scheduled_at, to: rsMoveIso(x.scheduled_at, rsAddDays(rsDayKey(x.scheduled_at), delta)) }));
}
const rsLater = (w, planned) => planned.filter(x => x.id !== w.id && new Date(x.scheduled_at) >= new Date(w.scheduled_at));

// ---------- lectures ----------
// Séances planifiées pas terminées. Adresse toujours identique (pas de date dedans) : la copie hors ligne sert aussi le lendemain.
async function rsPlanned(){
  const { data, error } = await supabaseClient.from("workouts").select("id, name, scheduled_at, completed, is_deload")
    .eq("user_id", currentUser.id).eq("completed", false).order("scheduled_at", { ascending: false }).limit(500);
  if (error || !data) return null;
  return data.filter(w => w.scheduled_at && !w.completed).sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at));
}
// Séances terminées depuis 7 jours (jour déjà pris, séance manquée refaite depuis). Facultatif : vide sans réseau.
async function rsDone(){
  try {
    const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - RS_MISSED_DAYS);
    const { data } = await supabaseClient.from("workouts").select("id, name, scheduled_at")
      .eq("user_id", currentUser.id).eq("completed", true).gte("scheduled_at", since.toISOString());
    return (data || []).filter(w => w.scheduled_at);
  } catch (e){ return []; }
}
// Sans copie sur l'appareil, une lecture hors ligne est retentée plusieurs secondes par supabase-js : on n'attend pas
const rsQuick = (p, fallback) => Promise.race([p.catch(() => fallback),
  new Promise(res => setTimeout(res, navigator.onLine === false ? 1500 : 8000, fallback))]);
function rsPrefetch(){ rsPlanned().catch(() => {}); }
// Nombre de séries déjà validées (mêmes lectures que launchLiveSession : leurs copies servent hors ligne)
async function rsDoneSets(workoutId){
  try {
    const { data: ex } = await supabaseClient.from("exercises").select("*").eq("workout_id", workoutId).order("position", { ascending: true });
    const all = await Promise.all((ex || []).map(e => supabaseClient.from("workout_sets").select("*").eq("exercise_id", e.id)
      .order("is_warmup", { ascending: false }).order("set_number", { ascending: true })));
    return all.reduce((n, r) => n + (r.data || []).filter(s => s.completed).length, 0);
  } catch (e){ return 0; }
}

// ---------- écriture ----------
// "ok", "gone" (séance terminée ou supprimée entre-temps) ou "error"
async function rsWrite(item){
  try {
    const { data, error } = await supabaseClient.from("workouts").update({ scheduled_at: item.to })
      .eq("id", item.id).eq("user_id", currentUser.id).eq("completed", false).select("id");
    if (error){ console.error("Reporter une séance", error); return "error"; }
    return data && data.length ? "ok" : "gone";
  } catch (e){ console.error("Reporter une séance", e); return "error"; }
}
const rsPendingKey = () => "calosport-reschedule-" + currentUser.id;
function rsPending(){
  try { const l = JSON.parse(localStorage.getItem(rsPendingKey()) || "null"); return Array.isArray(l) && l.length ? l : null; } catch (e){ return null; }
}
function rsSetPending(items){
  try { if (items) localStorage.setItem(rsPendingKey(), JSON.stringify(items)); else localStorage.removeItem(rsPendingKey()); } catch (e){}
}
// Envoie les déplacements un par un. Renvoie { moved, left } (left > 0 : arrêté au milieu, la liste reste gardée)
async function rsRun(items){
  if (items.length > 1) rsSetPending(items);
  let moved = 0;
  for (let i = 0; i < items.length; i++){
    const r = await rsWrite(items[i]);
    if (r === "error") return { moved, left: items.length - i };
    if (r === "ok") moved++;
  }
  if (items.length > 1) rsSetPending(null);
  return { moved, left: 0 };
}
// Finir un décalage interrompu : seulement les séances encore à leur ancienne date
async function rsFinishPending(){
  const items = rsPending();
  if (!items || rsBusy) return;
  rsBusy = true;
  try {
    const planned = await rsQuick(rsPlanned(), null);
    if (!planned){ appAlert(t("Impossible de lire tes séances pour le moment. Réessaie dans un instant.")); return; }
    const now = {}; planned.forEach(w => { now[w.id] = +new Date(w.scheduled_at); });
    const todo = items.filter(x => now[x.id] === +new Date(x.from));
    // La liste complète reste gardée : si ça s'arrête encore, on repart du même plan
    for (const x of todo){
      if (await rsWrite(x) === "error"){ appAlert(t("Ça n'a pas marché cette fois. Réessaie un peu plus tard : rien n'est perdu.")); return; }
    }
    rsSetPending(null);
    rsToast(t("C'est noté : toutes tes séances sont à leur nouvelle date 💪"));
  } finally { rsBusy = false; }
  await rsRefreshPage();
}
function rsDropPending(){ rsSetPending(null); rsRefreshPage(); }

async function rsRefreshPage(){
  if (typeof loadSport === "function") return loadSport();
  if (typeof loadHome === "function") return loadHome();
  if (typeof loadMonth === "function"){ closeDayModal(); return loadMonth(); }
}

// ---------- reprendre une séance commencée ----------
async function rsResume(w){
  const today = localISODate();
  if (rsDayKey(w.scheduled_at) !== today){
    const r = await rsWrite({ id: w.id, to: rsMoveIso(w.scheduled_at, today) });
    if (r !== "ok"){ rsFail(r); return; }
  }
  if (typeof launchLiveSession === "function") await rsLaunch(w.id);
  else location.href = "sport.html?resume=" + encodeURIComponent(w.id);
}
// Page Sport : affiche cette séance comme séance du jour, puis la lance
async function rsLaunch(id){
  window.sportWantedId = id;
  await loadSport();
  if (currentWorkout && currentWorkout.id === id) await launchLiveSession();
}
function rsFail(r){
  appAlert(r === "gone"
    ? t("Cette séance a déjà été terminée ou supprimée : sa date ne change pas.")
    : t("La séance n'a pas pu être reportée. Vérifie ta connexion puis réessaie."));
}

// ---------- fenêtre « Reporter » ----------
let rsDlg = null, rsOpening = false;
function rsDialog(html, label){
  rsStyle();
  if (rsDlg) rsDlg.remove();
  const d = document.createElement("dialog");
  d.className = "rs-dialog"; d.setAttribute("translate", "no"); d.setAttribute("aria-label", label);
  d.innerHTML = html;
  d.addEventListener("click", e => { if (e.target === d) d.close(); });
  d.addEventListener("cancel", e => { if (rsBusy) e.preventDefault(); });
  d.addEventListener("close", () => { d.remove(); if (rsDlg === d) rsDlg = null; });
  document.body.appendChild(d);
  rsDlg = d;
  d.showModal();
  return d;
}

async function rsOpen(id){
  if (!id || rsBusy || rsOpening) return;
  rsOpening = true;
  try {
    if (rsPending()){ rsOpenPending(); return; }
    const [planned, done, sets] = await Promise.all([rsQuick(rsPlanned(), null), rsQuick(rsDone(), []), rsQuick(rsDoneSets(id), 0)]);
    if (!planned){ appAlert(t("Impossible de lire tes séances pour le moment. Réessaie dans un instant.")); return; }
    const w = planned.find(x => x.id === id);
    if (!w){ rsFail("gone"); return; }
    if (sets) rsOpenStarted(w, planned, done, sets); else rsOpenChoice(w, planned, done, 0);
  } finally { rsOpening = false; }
}

const rsHead = w => `<h2>${t("Reporter la séance")}</h2>
  <p class="rs-what"><b>${escHtml(w.name || t("Séance"))}</b><span>${rsDateText(rsDayKey(w.scheduled_at))} · ${rsTimeText(w.scheduled_at)}</span></p>`;

function rsOpenPending(){
  const d = rsDialog(`<h2>${t("Décalage à finir")}</h2>
    <p>${t("Ton dernier décalage s'est arrêté en route. Termine-le d'abord : les séances déjà déplacées ne bougeront pas une deuxième fois.")}</p>
    <div class="rs-actions"><button type="button" class="rs-btn" data-a="drop">${t("Laisser comme ça")}</button>
    <button type="button" class="rs-btn ok" data-a="go">${t("Finir le décalage")}</button></div>`, t("Décalage à finir"));
  d.querySelector("[data-a=drop]").onclick = () => { d.close(); rsDropPending(); };
  d.querySelector("[data-a=go]").onclick = () => { d.close(); rsFinishPending(); };
}

function rsOpenStarted(w, planned, done, sets){
  const d = rsDialog(`${rsHead(w)}
    <p>${sets === 1 ? t("Tu as déjà fait 1 série de cette séance.") : t("Tu as déjà fait {n} séries de cette séance.", { n: sets })} ${t("Tu peux la reprendre là où tu en étais.")}</p>
    <p class="rs-note">${t("Si tu la reportes, les séries déjà faites restent enregistrées.")}</p>
    <div class="rs-actions col"><button type="button" class="rs-btn ok" data-a="resume">${t("Reprendre la séance")}</button>
    <button type="button" class="rs-btn" data-a="move">${t("La reporter quand même")}</button>
    <button type="button" class="rs-btn ghost" data-a="no">${t("Annuler")}</button></div>`, t("Reporter la séance"));
  d.querySelector("[data-a=no]").onclick = () => d.close();
  d.querySelector("[data-a=move]").onclick = () => rsOpenChoice(w, planned, done, sets);
  d.querySelector("[data-a=resume]").onclick = () => { d.close(); rsResume(w); };
}

// Date de la séance écrite dans son nom (« Push du 05/10/2026 ») : le nom n'est pas modifié, on prévient
function rsNameHasDate(w){
  const d = new Date(w.scheduled_at), dd = d.getDate(), mm = d.getMonth() + 1;
  const month = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][mm - 1];
  return new RegExp(`(^|\\D)0?${dd}(/|-|\\.)0?${mm}(\\D|$)|(^|\\D)0?${dd} ${month}`, "i").test(w.name || "");
}

function rsOpenChoice(w, planned, done, sets){
  const today = localISODate(), cur = rsDayKey(w.scheduled_at), past = cur < today;
  const next = rsAddDays(cur > today ? cur : today, 1);
  const later = rsLater(w, planned);
  const short = k => rsDateText(k, { weekday: "short", day: "numeric", month: "short" });
  let day = null, picking = false;
  const chip = (id, label, sub) => `<button type="button" class="rs-chip" data-day="${id}" aria-pressed="false"><b>${label}</b><small>${sub}</small></button>`;
  const d = rsDialog(`${rsHead(w)}
    <div class="rs-chips" role="group" aria-label="${escHtml(t("Nouvelle date"))}">
      ${past ? chip(today, t("Aujourd'hui"), short(today)) : ""}
      ${chip(next, cur > today ? t("Le lendemain") : t("Demain"), short(next))}
      ${chip("pick", t("Un autre jour"), t("Choisir la date"))}
    </div>
    <label class="rs-date" hidden><span>${t("Nouvelle date")}</span><input type="date" min="${today}" max="${rsAddDays(today, 365)}"></label>
    ${later.length ? `<label class="rs-shift"><input type="checkbox"><span><b>${t("Décaler toute la suite")}</b>
      <small>${later.length === 1 ? t("La séance prévue après celle-ci bouge aussi.") : t("Les {n} séances prévues après celle-ci bougent aussi.", { n: later.length })}</small></span></label>` : ""}
    <div class="rs-info" role="status" aria-live="polite"></div>
    <div class="rs-actions"><button type="button" class="rs-btn" data-a="no">${t("Annuler")}</button>
    <button type="button" class="rs-btn ok" data-a="go" disabled>${t("Reporter")}</button></div>`, t("Reporter la séance"));
  const input = d.querySelector(".rs-date input"), box = d.querySelector(".rs-shift input"), go = d.querySelector("[data-a=go]");
  let items = [];

  const update = () => {
    const delta = day ? rsDayDiff(cur, day) : 0;
    if (box) box.disabled = !!day && delta <= 0; // séance avancée : la suite ne bouge pas
    const shift = !!box && box.checked && !box.disabled;
    items = day ? rsPlan(w, day, shift, planned) : [];
    d.querySelectorAll(".rs-chip").forEach(c => c.setAttribute("aria-pressed", String(picking ? c.dataset.day === "pick" : c.dataset.day === day)));
    d.querySelector(".rs-date").hidden = !picking;
    go.disabled = !items.length || rsBusy;
    go.textContent = shift && items.length > 1 ? t("Décaler {n} séances", { n: items.length }) : t("Reporter");

    const lines = [];
    if (day && !items.length) lines.push(t("C'est déjà la date prévue."));
    if (items.length === 1) lines.push(`${t("Nouvelle date")}${rsColon()}<b>${rsDateText(day)} · ${rsTimeText(items[0].to)}</b>`);
    if (items.length > 1){
      const last = items.map(x => x.to).sort().pop();
      lines.push(`<b>${t("{n} séances vont bouger de {x}.", { n: items.length, x: rsDaysText(delta) })}</b>`,
        t("La première sera le {x}, la dernière le {y}.", { x: rsDateText(day), y: rsDateText(rsDayKey(last)) }));
    }
    if (items.length){
      const ids = new Set(items.map(x => x.id)), days = new Set(items.map(x => rsDayKey(x.to)));
      const busy = [...planned.filter(x => !ids.has(x.id)), ...done].filter(x => days.has(rsDayKey(x.scheduled_at)));
      if (busy.length) lines.push("⚠️ " + (items.length === 1
        ? t("Tu as déjà une séance ce jour-là : {x}. Tu peux garder cette date ou en choisir une autre.", { x: busy.map(x => `« ${escHtml(x.name || t("Séance"))} »`).join(", ") })
        : t("Il y aura deux séances le même jour : {x}.", { x: [...new Set(busy.map(x => rsDateText(rsDayKey(x.scheduled_at))))].join(", ") })));
      const moved = items.map(x => x.id === w.id ? w : planned.find(p => p.id === x.id));
      if (moved.some(rsNameHasDate)) lines.push(t("La date écrite dans le nom ne change pas toute seule : tu peux modifier le nom sur la page Sport."));
      if (moved.some(x => x.is_deload)) lines.push(t("Les séances de décharge restent allégées à leur nouvelle date."));
    }
    d.querySelector(".rs-info").innerHTML = lines.map(l => `<p>${l}</p>`).join("");
  };
  d.querySelectorAll(".rs-chip").forEach(c => c.onclick = () => {
    picking = c.dataset.day === "pick";
    day = picking ? (input.value && input.value >= today ? input.value : null) : c.dataset.day;
    update();
    if (picking){ input.focus(); try { input.showPicker(); } catch (e){} }
  });
  input.oninput = () => { day = input.value && input.value >= today && input.value <= input.max ? input.value : null; update(); };
  if (box) box.onchange = update;
  d.querySelector("[data-a=no]").onclick = () => { if (!rsBusy) d.close(); };
  go.onclick = async () => {
    if (rsBusy || !items.length) return;
    rsBusy = true;
    const plan = items;
    d.querySelectorAll("button, input").forEach(b => { b.disabled = true; });
    go.textContent = t("Enregistrement…");
    let res;
    try { res = await rsRun(plan); } finally { rsBusy = false; }
    if (rsDlg === d) d.close();
    if (res.left && plan.length > 1){
      await rsRefreshPage();
      rsOpenPending();
      return;
    }
    if (!res.moved){ rsFail(res.left ? "error" : "gone"); await rsRefreshPage(); return; }
    // Forme du jour passée sans rien faire : elle sera redemandée le nouveau jour (readiness.js)
    if (!sets) try { localStorage.removeItem("calosport-readiness-skip-" + w.id); } catch (e){}
    rsToast(plan.length > 1 ? t("C'est noté : {n} séances décalées 💪", { n: res.moved }) : t("C'est noté : rendez-vous {x} 💪", { x: rsDateText(day) }));
    await rsRefreshPage();
  };
  update();
}

// ---------- page Sport : dernière séance manquée ----------
const rsMissedKey = () => "calosport-missed-" + currentUser.id;
function rsHidden(){ try { const l = JSON.parse(localStorage.getItem(rsMissedKey()) || "[]"); return Array.isArray(l) ? l : []; } catch (e){ return []; } }
// La plus récente seulement (planifiée, pas terminée, un jour passé depuis 7 jours au plus) ;
// une séance du même nom terminée ce jour-là ou après compte comme rattrapée
function rsLastMissed(planned, done){
  const today = localISODate(), min = rsAddDays(today, -RS_MISSED_DAYS);
  const same = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
  const list = planned.filter(w => { const k = rsDayKey(w.scheduled_at); return k < today && k >= min
    && !done.some(x => same(x.name, w.name) && rsDayKey(x.scheduled_at) >= k); });
  return list[list.length - 1] || null;
}
async function rsRenderMissed(user){
  const box = document.getElementById("missed-card");
  if (!box) return;
  rsStyle();
  const card = (title, text, buttons) => { box.innerHTML = `<div class="rs-card" translate="no"><div class="rs-card-t">${title}</div><p>${text}</p><div class="rs-card-a">${buttons}</div></div>`; };
  if (rsPending() && !rsBusy){
    card("📅 " + t("Décalage à finir"), t("Certaines séances ne sont pas encore à leur nouvelle date. Tu peux finir quand tu veux."),
      `<button type="button" class="rs-btn ok" onclick="rsFinishPending()">${t("Finir le décalage")}</button>
       <button type="button" class="rs-btn" onclick="rsDropPending()">${t("Laisser comme ça")}</button>`);
    return;
  }
  const [planned, done] = await Promise.all([rsQuick(rsPlanned(), null), rsQuick(rsDone(), []), loadPausePeriods(user.id)]);
  const w = planned && !pauseCurrent() ? rsLastMissed(planned, done) : null;
  if (!w || rsHidden().includes(w.id + ":" + rsDayKey(w.scheduled_at))){ box.innerHTML = ""; return; }
  const sets = await rsQuick(rsDoneSets(w.id), 0);
  const name = escHtml(w.name || t("Séance")), when = rsDateText(rsDayKey(w.scheduled_at));
  const sep = rsColon();
  const leave = `<button type="button" class="rs-btn" onclick="rsLeave('${w.id}:${rsDayKey(w.scheduled_at)}')">${t("La laisser")}</button>`;
  if (sets) card(`💪 ${t("Séance à finir")}${sep}${name}`,
    `${when} · ${sets === 1 ? t("1 série déjà faite") : t("{n} séries déjà faites", { n: sets })}. ${t("Tu peux la reprendre là où tu en étais.")}`,
    `<button type="button" class="rs-btn ok" onclick="rsOpen('${w.id}')">${t("Reprendre ou reporter")}</button>${leave}`);
  else card(`📅 ${t("Séance manquée")}${sep}${name}`,
    `${when}. ${t("Pas de souci, ça arrive : tu veux la caler un autre jour ?")}`,
    `<button type="button" class="rs-btn ok" onclick="rsOpen('${w.id}')">${t("Reporter")}</button>${leave}`);
}
function rsLeave(key){
  try { localStorage.setItem(rsMissedKey(), JSON.stringify([...rsHidden(), key].slice(-30))); } catch (e){}
  document.getElementById("missed-card").innerHTML = "";
}

// ---------- message court et styles (communs aux trois pages) ----------
function rsToast(msg){
  rsStyle();
  document.querySelectorAll(".rs-toast").forEach(e => e.remove());
  const el = document.createElement("div");
  el.className = "rs-toast"; el.setAttribute("role", "status"); el.setAttribute("translate", "no");
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}
function rsStyle(){
  if (document.getElementById("rs-style")) return;
  const st = document.createElement("style");
  st.id = "rs-style";
  st.textContent = `
    .rs-dialog{ box-sizing:border-box; border:1px solid var(--line); border-radius:22px; padding:22px 20px 18px; width:100%; max-width:min(440px, calc(100vw - 32px));
      max-height:calc(100dvh - 32px); overflow:auto; background:var(--surface); color:var(--text); font-family:'Work Sans', system-ui, sans-serif; font-size:14px; line-height:1.5; }
    .rs-dialog::backdrop{ background:var(--overlay, rgba(20,26,21,0.55)); }
    .rs-dialog h2{ font-family:'Fraunces', serif; font-size:20px; margin:0 0 10px; }
    .rs-dialog p{ margin:0 0 10px; }
    .rs-dialog .rs-what b, .rs-dialog .rs-what span{ display:block; overflow-wrap:anywhere; }
    .rs-dialog .rs-what span, .rs-dialog .rs-note, .rs-dialog small{ color:var(--text-muted); font-size:13px; }
    .rs-chips{ display:flex; gap:8px; margin:14px 0; }
    .rs-chip{ flex:1 1 0; min-width:0; min-height:56px; padding:8px 4px; border-radius:14px; border:1px solid var(--line); background:var(--surface-2, var(--bg)); color:var(--text); font:inherit; font-size:13px; line-height:1.3; cursor:pointer; }
    .rs-chip b, .rs-chip small{ display:block; }
    .rs-dialog .rs-chip small{ font-size:12px; }
    .rs-chip[aria-pressed=true]{ border-color:var(--lime); box-shadow:inset 0 0 0 1px var(--lime); }
    .rs-date{ display:block; margin-bottom:12px; }
    .rs-date[hidden]{ display:none; }
    .rs-date span{ display:block; font-weight:600; font-size:13px; margin-bottom:4px; }
    .rs-date input{ box-sizing:border-box; width:100%; min-height:44px; font:inherit; font-size:16px; color:var(--text); background:var(--surface-2, var(--bg)); border:1px solid var(--line); border-radius:12px; padding:8px 12px; }
    .rs-shift{ display:flex; gap:12px; align-items:flex-start; padding:12px; border:1px solid var(--line); border-radius:14px; margin-bottom:12px; cursor:pointer; }
    .rs-shift input{ width:20px; height:20px; margin:1px 0 0; flex-shrink:0; accent-color:var(--lime); }
    .rs-shift small{ display:block; }
    .rs-info p{ margin:0 0 8px; }
    .rs-actions{ display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap; margin-top:12px; }
    .rs-actions.col{ flex-direction:column; }
    .rs-btn{ min-height:44px; padding:0 18px; border-radius:999px; border:1px solid var(--line); background:transparent; color:var(--text); font:700 14px 'Work Sans', system-ui, sans-serif; cursor:pointer; }
    .rs-btn.ok{ background:var(--lime); border-color:var(--lime); color:var(--on-accent, #fff); }
    .rs-btn.ghost{ border-color:transparent; }
    .rs-btn:disabled{ opacity:.5; cursor:default; }
    .rs-btn:focus-visible, .rs-chip:focus-visible, .rs-hero-btn:focus-visible, .rs-home-btn:focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }
    .rs-card{ background:var(--surface); border:1px solid var(--line); border-radius:16px; padding:14px 16px; margin-bottom:16px; }
    .rs-card-t{ font-weight:700; font-size:14px; overflow-wrap:anywhere; }
    .rs-card p{ margin:4px 0 10px; font-size:13px; line-height:1.5; color:var(--text-muted); }
    .rs-card-a{ display:flex; gap:8px; flex-wrap:wrap; }
    .rs-hero-btn{ display:block; width:100%; min-height:44px; margin-top:8px; border:1px solid var(--line); border-radius:999px; background:transparent; color:var(--text); font:600 13px 'Work Sans', system-ui, sans-serif; cursor:pointer; }
    .rs-home-btn{ min-height:38px; padding:0 14px; border-radius:999px; border:1px solid var(--line); background:var(--surface-2); color:var(--text); font:700 13px 'Work Sans', system-ui, sans-serif; cursor:pointer; }
    .rs-day-btn{ width:100%; min-height:40px; margin-bottom:8px; }
    .rs-toast{ position:fixed; left:50%; transform:translateX(-50%); bottom:calc(92px + env(safe-area-inset-bottom, 0px)); z-index:9100; box-sizing:border-box; width:max-content; max-width:calc(100vw - 32px);
      padding:12px 18px; border-radius:16px; background:var(--text); color:var(--bg); font:600 14px/1.4 'Work Sans', system-ui, sans-serif; box-shadow:0 8px 24px rgba(0,0,0,.25); }`;
  document.head.appendChild(st);
}
rsStyle();
