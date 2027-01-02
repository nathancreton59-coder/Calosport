// Calendrier de régularité (chantier 39). Chargé par progress.html (carte #reg-card).
// Grille des 12 derniers mois (une colonne par semaine, lundi en haut), chaque jour coloré
// selon le nombre d'habitudes tenues : séance terminée, au moins un repas noté, pesée (0 à 3).
// On ne se pèse pas tous les jours : une pesée compte pour 7 jours (le jour même et les 6 suivants), mais seule elle ne rend actif que son jour.
// Jours de pause (pause.js) marqués à part. Rien d'enregistré : lecture seule de
// workouts (completed), meals et weight_logs.
const REG_WEEKS = 53;          // ≈ 1 an
const REG_PAGE = 1000;         // taille d'une page de lecture (limite Supabase)
let regDays = {};              // "AAAA-MM-JJ" → { w, m, p }
let regSelected = null;

// Date AAAA-MM-JJ d'une valeur de la base (date seule gardée telle quelle)
function regKey(v){
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  return localISODate(v);
}

// Lit toutes les lignes (par pages de 1 000) d'une table depuis une date
async function regFetchAll(table, cols, dateCol, sinceIso, extra){
  const rows = [];
  for (let page = 0; page < 30; page++){
    let q = supabaseClient.from(table).select(cols).eq("user_id", currentUser.id).gte(dateCol, sinceIso);
    if (extra) q = extra(q);
    const { data, error } = await q.order(dateCol, { ascending: true }).range(page * REG_PAGE, page * REG_PAGE + REG_PAGE - 1);
    if (error || !data) break;
    rows.push(...data);
    if (data.length < REG_PAGE) break;
  }
  return rows;
}

// Premier lundi de la grille
function regGridStart(){
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7 - (REG_WEEKS - 1) * 7);
  return d;
}

async function loadRegularityCalendar(){
  const card = document.getElementById("reg-card");
  if (!card || !currentUser) return;
  const start = regGridStart();
  const since = new Date(start); since.setHours(0, 0, 0, 0);
  const sinceIso = since.toISOString();
  regDays = {};
  const mark = (key, k) => { (regDays[key] = regDays[key] || { w: 0, m: 0, p: 0 })[k] = 1; };
  try {
    const [workouts, meals, weights] = await Promise.all([
      regFetchAll("workouts", "scheduled_at", "scheduled_at", sinceIso, q => q.eq("completed", true)),
      regFetchAll("meals", "logged_at", "logged_at", sinceIso),
      regFetchAll("weight_logs", "logged_at", "logged_at", sinceIso),
    ]);
    workouts.forEach(r => r.scheduled_at && mark(regKey(r.scheduled_at), "w"));
    meals.forEach(r => r.logged_at && mark(regKey(r.logged_at), "m"));
    weights.forEach(r => r.logged_at && mark(regKey(r.logged_at), "p"));
  } catch (e) {}
  Object.keys(regDays).filter(k => regDays[k].p).forEach(k => {
    const d = new Date(k + "T12:00:00");
    for (let i = 1; i < 7; i++){ d.setDate(d.getDate() + 1); mark(localISODate(d), "pw"); }
  });
  if (typeof loadPausePeriods === "function"){
    try { await loadPausePeriods(currentUser.id); } catch (e) {}
  }
  renderRegularityCalendar();
}

function regScore(key){ const d = regDays[key]; return d ? d.w + d.m + (d.p || (d.pw && (d.w || d.m)) ? 1 : 0) : 0; }
function regIsPause(key){ return typeof pauseIsDay === "function" && pauseIsDay(key); }

function renderRegularityCalendar(){
  const weeksEl = document.getElementById("reg-weeks");
  const monthsEl = document.getElementById("reg-months");
  if (!weeksEl || !monthsEl) return;
  if (window.i18nLang === "en"){
    const lbl = document.getElementById("reg-daylabels");
    if (lbl) lbl.innerHTML = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d => `<div>${d}</div>`).join("");
  }
  const locale = window.i18nLang === "en" ? "en-GB" : "fr-FR";
  const start = regGridStart();
  const todayKey = localISODate();
  let html = "", months = "", lastMonth = -1;
  let active = 0, full = 0, counted = 0, run = 0, best = 0, current = 0;
  for (let w = 0; w < REG_WEEKS; w++){
    const monday = new Date(start); monday.setDate(monday.getDate() + w * 7);
    // Étiquette du mois sur la première semaine qui contient le 1er
    for (let i = 0; i < 7; i++){
      const d = new Date(monday); d.setDate(d.getDate() + i);
      if (d.getDate() === 1 && d.getMonth() !== lastMonth && w < REG_WEEKS - 1){
        lastMonth = d.getMonth();
        months += `<div class="heatmap-month-lbl" style="left:${w * 16}px">${d.toLocaleDateString(locale, { month: "short" })}</div>`;
      }
    }
    html += '<div class="heatmap-week">';
    for (let i = 0; i < 7; i++){
      const d = new Date(monday); d.setDate(d.getDate() + i);
      const key = localISODate(d);
      if (key > todayKey){ html += '<div class="heatmap-cell reg-cell reg-future"></div>'; continue; }
      const score = regScore(key);
      const pause = regIsPause(key);
      counted++;
      if (score > 0){ active++; run++; if (run > best) best = run; }
      else if (!pause){ run = 0; }
      if (score === 3) full++;
      const cls = "heatmap-cell reg-cell reg-l" + score + (pause && score === 0 ? " reg-pause" : "") +
        (key === todayKey ? " reg-today" : "") + (key === regSelected ? " reg-sel" : "");
      html += `<div class="${cls}" data-day="${key}" title="${d.toLocaleDateString(locale)}"></div>`;
    }
    html += "</div>";
  }
  current = run; // série en cours (jours avec au moins une habitude, pauses non comptées comme ratées)
  weeksEl.innerHTML = html;
  // Un seul écouteur pour toute la grille (cases trop petites pour être des boutons)
  if (!weeksEl.dataset.bound){
    weeksEl.dataset.bound = "1";
    weeksEl.addEventListener("click", e => { const c = e.target.closest("[data-day]"); if (c) selectRegDay(c.dataset.day); });
  }
  monthsEl.innerHTML = months;
  document.getElementById("reg-count").textContent = t("{n} jours actifs", { n: active });
  document.getElementById("reg-sub").textContent = t("sur les 12 derniers mois");
  const pct = counted ? Math.round(active / counted * 100) : 0;
  document.getElementById("reg-stats").innerHTML =
    `<div class="reg-stat"><b>${pct} %</b><span>${t("des jours")}</span></div>` +
    `<div class="reg-stat"><b>${full}</b><span>${t("jours parfaits")}</span></div>` +
    `<div class="reg-stat"><b>${best}</b><span>${t("meilleure série")}</span></div>` +
    `<div class="reg-stat"><b>${current}</b><span>${t("série en cours")}</span></div>`;
  // Faire défiler jusqu'à aujourd'hui (à droite)
  const scroll = document.getElementById("reg-scroll");
  if (scroll) scroll.scrollLeft = scroll.scrollWidth;
  renderRegDetail();
}

function selectRegDay(key){
  regSelected = regSelected === key ? null : key;
  document.querySelectorAll("#reg-weeks .reg-sel").forEach(el => el.classList.remove("reg-sel"));
  if (regSelected){
    const el = document.querySelector(`#reg-weeks [data-day="${regSelected}"]`);
    if (el) el.classList.add("reg-sel");
  }
  renderRegDetail();
}

function renderRegDetail(){
  const box = document.getElementById("reg-detail");
  if (!box) return;
  if (!regSelected){ box.textContent = t("Touche un jour pour voir le détail."); box.classList.remove("on"); return; }
  const d = regDays[regSelected] || { w: 0, m: 0, p: 0 };
  const locale = window.i18nLang === "en" ? "en-GB" : "fr-FR";
  const date = new Date(regSelected + "T12:00:00").toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  const item = (ok, label) => `<span class="reg-item ${ok ? "ok" : ""}">${ok ? "✓" : "—"} ${t(label)}</span>`;
  box.classList.add("on");
  box.innerHTML = `<b class="notranslate">${escHtml(date)}</b>` +
    (regIsPause(regSelected) ? ` <span class="reg-item">⏸️ ${t("Pause")}</span>` : "") +
    `<div class="reg-items">${item(d.w, "Séance")}${item(d.m, "Repas notés")}${item(d.p || d.pw, d.pw && !d.p ? "Pesée de la semaine" : "Pesée")}</div>` +
    `<a class="reg-day-link only-nut" href="calories.html?jour=${encodeURIComponent(regSelected)}">${t("🍎 Voir ou compléter la nutrition de ce jour")}</a>`;
}
