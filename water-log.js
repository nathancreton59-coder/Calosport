// 💧 Eau du jour affiché, page Nutrition → Suivi (aujourd'hui comme un jour passé). Chargé par calories.html après day-view.js.
// Tableau « quand et combien » (heure, quantité, total), correction ou suppression d'une ligne, et les 7 derniers jours.
// L'accueil garde sa carte Hydratation : même table water_logs, l'heure de chaque ajout y est déjà enregistrée.
// Ajout sur un jour passé : l'heure réelle est inconnue. Elle est notée à la seconde ronde (12:00:00, 12:00:01…), affichée
// « Ajouté après » ; un ajout du moment a toujours des millisecondes, une heure corrigée à la main en reçoit une.
let DAY_WATER = [], DAY_WATER_GOAL = 2000;
let waterWeek = {}, waterPartial = false, dayWaterBusy = false;
const wlEl = id => document.getElementById(id);
const wlLate = w => !/\.\d*[1-9]/.test(String(w.logged_at));
const wlTime = w => { const d = new Date(w.logged_at); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
const wlL = ml => (ml / 1000).toLocaleString(window.i18nLang === "en" ? "en-GB" : "fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " L";
const wlMsg = text => { wlEl("day-water-msg").textContent = text || ""; };

// Hors ligne, jour jamais lu : offline.js ne rend que les ajouts en attente
window.addEventListener("calosport-partial-read", e => { if (e.detail.table === "water_logs") waterPartial = true; });

// Une seule lecture : les 7 jours qui finissent au jour affiché (le tableau n'en montre que le dernier)
async function dayWaterLoad(){
  if (!currentUser || !appModeHas("nutrition")) return;
  const key = dayViewKey(), from = dayShift(key, -6);
  waterPartial = false;
  const { data, error } = await supabaseClient.from("water_logs").select("id, amount_ml, logged_at")
    .eq("user_id", currentUser.id).gte("logged_at", dayLocal(from).toISOString()).lte("logged_at", dayEnd().toISOString())
    .order("logged_at", { ascending: true });
  if (key !== dayViewKey()) return;
  const rows = (data || []).slice().sort((a, b) => new Date(a.logged_at) - new Date(b.logged_at));
  waterWeek = {};
  for (let i = 0; i < 7; i++) waterWeek[dayShift(from, i)] = 0;
  rows.forEach(w => { const k = localISODate(new Date(w.logged_at)); if (k in waterWeek) waterWeek[k] += w.amount_ml || 0; });
  DAY_WATER = rows.filter(w => localISODate(new Date(w.logged_at)) === key);
  dayWaterRender(key, !!error || waterPartial);
}

function dayWaterRender(key, unread){
  const total = DAY_WATER.reduce((s, w) => s + (w.amount_ml || 0), 0), goal = DAY_WATER_GOAL;
  wlEl("day-water-total").textContent = `${wlL(total)} / ${wlL(goal)}`;
  const pct = Math.max(0, Math.min(100, total / goal * 100));
  wlEl("day-water-bar").style.width = pct + "%";
  wlEl("day-water-undo").disabled = !DAY_WATER.length;

  let sum = 0;
  const box = wlEl("day-water-table"), f = document.activeElement, back = f && f.closest && f.closest("#day-water-table [data-id]");
  box.innerHTML = (unread ? `<p class="wl-empty">${t("📴 Sans réseau, seuls tes ajouts pas encore envoyés sont affichés.")}</p>` : "")
    + (DAY_WATER.length ? `<table><caption class="wl-sr">${t("Eau notée ce jour-là")}</caption>
      <thead><tr><th scope="col">${t("Heure")}</th><th scope="col">${t("Quantité")}</th><th scope="col">${t("Total")}</th><th><span class="wl-sr">${t("Modifier")}</span></th></tr></thead>
      <tbody>${DAY_WATER.map(w => { sum += w.amount_ml || 0; const h = wlLate(w) ? t("Ajouté après") : wlTime(w);
        return `<tr><td${wlLate(w) ? ' class="late"' : ""}>${h}</td><td>${w.amount_ml} ml</td><td>${wlL(sum)}</td>
          <td><button type="button" class="wl-edit" data-id="${escHtml(w.id)}" onclick="waterEdit(this.dataset.id)" aria-label="${escHtml(t("Modifier : {n} ml, {h}", { n: w.amount_ml, h }))}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button></td></tr>`; }).join("")}</tbody></table>`
      : unread ? "" : `<p class="wl-empty">${dayIsPast() ? t("Rien de noté ce jour-là.") : t("Rien de noté aujourd'hui. Chaque ajout apparaîtra ici avec son heure.")}</p>`);
  if (back){ const b = [...box.querySelectorAll("[data-id]")].find(x => x.dataset.id === back.dataset.id); if (b) b.focus({ preventScroll: true }); }

  // 7 derniers jours : toucher un jour pour l'ouvrir
  const days = Object.keys(waterWeek), top = Math.max(goal, ...Object.values(waterWeek)), wk = wlEl("day-water-week");
  const day = f && f.closest && f.closest("#day-water-week [data-day]");
  wk.innerHTML = days.map(d => { const v = waterWeek[d], date = dayLocal(d, 12);
    const name = date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    return `<button type="button" class="wl-col${d === key ? " sel" : ""}${v >= goal ? " ok" : ""}" data-day="${d}" onclick="dayGo('${d}')" aria-pressed="${d === key}" aria-label="${escHtml(`${name} : ${v ? wlL(v) : t("rien de noté")}${v >= goal ? ", " + t("objectif atteint") : ""}`)}">
      <span class="n">${v ? wlL(v).replace(" L", "") : "—"}</span><span class="b"><i style="height:${v > 0 ? Math.max(4, v / top * 100) : 0}%"></i><em style="bottom:${goal / top * 100}%"></em></span><span class="d">${escHtml(date.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", ""))}</span></button>`; }).join("");
  if (day){ const b = wk.querySelector(`[data-day="${day.dataset.day}"]`); if (b) b.focus({ preventScroll: true }); }
  const noted = days.filter(d => waterWeek[d] > 0), hit = noted.filter(d => waterWeek[d] >= goal).length;
  wlEl("day-water-avg").textContent = noted.length > 1
    ? t("Moyenne : {a} par jour noté.", { a: wlL(noted.reduce((s, d) => s + waterWeek[d], 0) / noted.length) })
      + (hit ? " " + (hit > 1 ? t("Objectif atteint {n} jours sur 7.", { n: hit }) : t("Objectif atteint 1 jour sur 7.")) : "") : "";
}

// ---------- ajouter, annuler ----------
async function dayWaterAdd(ml){
  if (!currentUser || dayWaterBusy) return;
  dayWaterBusy = true;
  try {
    const row = { user_id: currentUser.id, amount_ml: ml };
    if (dayIsPast()){
      // À midi, ou juste après la dernière quantité notée, à la seconde ronde : « Annuler » retire toujours le dernier ajout
      const last = DAY_WATER.length ? Math.floor(new Date(DAY_WATER[DAY_WATER.length - 1].logged_at).getTime() / 1000) * 1000 + 1000 : 0;
      row.logged_at = new Date(Math.min(Math.max(dayLocal(DAY_KEY, 12).getTime(), last), Math.floor(dayEnd().getTime() / 1000) * 1000)).toISOString();
    }
    const { error } = await supabaseClient.from("water_logs").insert(row);
    wlMsg(error ? t("Erreur : {e}", { e: error.message }) : t("+{n} ml ajoutés ✓", { n: ml }));
    await dayWaterLoad();
    if (!error) dayWaterGoal();
  } finally { dayWaterBusy = false; }
}
// Objectif du jour atteint : mêmes points que sur l'accueil (une seule fois par jour, vérifié par la base)
function dayWaterGoal(){
  if (!dayIsPast() && DAY_WATER.reduce((s, w) => s + (w.amount_ml || 0), 0) >= DAY_WATER_GOAL) awardXp("water_goal", localISODate(), 20);
}
const wlAmount = v => { const ml = Math.round(Number(String(v).replace(",", "."))); return ml >= 10 && ml <= 3000 ? ml : null; };
async function dayWaterCustom(){
  const input = wlEl("day-water-input"), ml = wlAmount(input.value);
  if (!ml){ wlMsg(t("Indique une quantité entre 10 et 3000 ml.")); input.focus(); return; }
  input.value = "";
  await dayWaterAdd(ml);
}
async function waterRemove(w){
  if (!w || dayWaterBusy) return;
  dayWaterBusy = true;
  try {
    const { error } = await supabaseClient.from("water_logs").delete().eq("id", w.id);
    wlMsg(error ? t("Erreur : {e}", { e: error.message }) : "");
    if (!error) waterRemoved({ id: w.id, user_id: currentUser.id, amount_ml: w.amount_ml, logged_at: w.logged_at }, dayWaterLoad); // undo.js : « Remettre »
    await dayWaterLoad();
  } finally { dayWaterBusy = false; }
}
function dayWaterUndo(){ return waterRemove(DAY_WATER[DAY_WATER.length - 1]); }

// ---------- corriger une ligne ----------
function waterEdit(id){
  const w = DAY_WATER.find(x => x.id === id), key = dayViewKey();
  if (!w || document.querySelector(".wl-dialog")) return;
  const late = wlLate(w), d = document.createElement("dialog");
  d.className = "wl-dialog"; d.setAttribute("aria-labelledby", "wl-title");
  d.innerHTML = `<form novalidate><h2 id="wl-title">${t("Modifier cet ajout d'eau")}</h2>
    <div class="wl-fields"><label>${t("Quantité (ml)")}<input type="number" inputmode="numeric" id="wl-ml" min="10" max="3000" value="${w.amount_ml}"></label>
    <label>${t("Heure")}<input type="time" id="wl-time" value="${late ? "" : wlTime(w)}"></label></div>
    ${late ? `<p class="wl-empty">${t("Ajouté après coup : tu peux indiquer l'heure si tu t'en souviens.")}</p>` : ""}
    <p class="wl-err" role="alert"></p>
    <button type="submit" class="wl-ok">${t("Enregistrer")}</button>
    <div class="wl-row"><button type="button" data-a="del">${t("Supprimer")}</button><button type="button" data-a="no">${t("Annuler")}</button></div></form>`;
  document.body.appendChild(d);
  const err = d.querySelector(".wl-err"), time = d.querySelector("#wl-time"), was = time.value;
  d.addEventListener("close", () => { d.remove(); const b = [...document.querySelectorAll(".wl-edit")].find(x => x.dataset.id === id) || wlEl("day-water-input"); b.focus({ preventScroll: true }); });
  d.addEventListener("click", e => { if (e.target === d) d.close(); });
  d.querySelector('[data-a="no"]').onclick = () => d.close();
  d.querySelector('[data-a="del"]').onclick = async () => { await waterRemove(w); d.close(); };
  d.querySelector("form").onsubmit = async e => {
    e.preventDefault();
    const ml = wlAmount(d.querySelector("#wl-ml").value), patch = {};
    if (!ml){ err.textContent = t("Indique une quantité entre 10 et 3000 ml."); return; }
    if (ml !== w.amount_ml) patch.amount_ml = ml;
    if (time.value && time.value !== was){
      const [h, m] = time.value.split(":").map(Number), at = dayLocal(key, h, m);
      if (at > new Date()){ err.textContent = t("Cette heure n'est pas encore passée."); return; }
      at.setMilliseconds(1);   // heure indiquée par la personne : plus « ajouté après »
      patch.logged_at = at.toISOString();
    }
    if (!Object.keys(patch).length){ d.close(); return; }
    const ok = d.querySelector(".wl-ok"); if (ok.disabled) return; ok.disabled = true;
    const { error } = await supabaseClient.from("water_logs").update(patch).eq("id", w.id);
    if (error){ ok.disabled = false; err.textContent = t("Erreur : {e}", { e: error.message }); return; }
    await dayWaterLoad(); dayWaterGoal(); d.close(); wlMsg(t("C'est corrigé ✓"));
  };
  d.showModal();
}
