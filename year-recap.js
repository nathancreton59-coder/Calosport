// « Ton année 2026 » (chantier 32) : récap de fin d'année en écrans à faire défiler.
// Visible depuis l'accueil du 20 décembre au 15 janvier (bouton sous « Bonjour ») ; index.html?annee=1 l'ouvre à tout moment.
// Tout est calculé sur l'appareil à partir des tables déjà lues ailleurs (workouts, workout_sets, meals, xp_events) :
// rien n'est enregistré, aucune migration. L'image à partager ne montre jamais le poids corporel.
// Besoin de : auth-guard.js (localISODate, unités), pwa.js (escHtml), i18n.js (t, nameEn).

const yrT = (s, v) => (typeof t === "function" ? t(s, v) : s.replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : "")));
const yrName = s => (typeof nameEn === "function" ? nameEn(s) : s);
const YR_COLORS = { bg: "#2F5A3E", bg2: "#1F3D2A", cream: "#F5F0E4", muted: "#C9D6C0", gold: "#E3B45C", card: "rgba(245,240,228,0.09)" };

// Année montrée : du 20 déc. au 31 déc. → l'année en cours ; du 1er au 15 janv. → l'année d'avant ; sinon rien.
function yearRecapYear(now = new Date()){
  const m = now.getMonth(), d = now.getDate();
  if (m === 11 && d >= 20) return now.getFullYear();
  if (m === 0 && d <= 15) return now.getFullYear() - 1;
  return null;
}
// Pour ?annee=1 hors période : l'année en cours à partir de juillet, sinon la précédente
function yearRecapAnyYear(now = new Date()){
  return yearRecapYear(now) || (now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1);
}

// Bouton sous « Bonjour » (appelé par index.html) ; ?annee=1 ouvre le récap directement
async function maybeShowYearRecap(){
  const params = new URLSearchParams(location.search);
  const forced = params.get("annee") === "1";
  const year = forced ? yearRecapAnyYear() : yearRecapYear();
  if (!year) return;
  // compte créé dans les 14 derniers jours : pas assez de choses à raconter
  if (!forced && currentUser && currentUser.created_at && Date.now() - new Date(currentUser.created_at) < 14 * 86400000) return;
  const box = document.getElementById("year-recap-ready");
  if (box) box.innerHTML = `<button type="button" class="bilan-ready-btn" onclick="openYearRecap(${year})">🎉 ${escHtml(yrT("Ton année {n} en résumé", { n: year }))} <b>Voir</b></button>`;
  if (forced){
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    if (window.tutoFinished) await window.tutoFinished;
    openYearRecap(year);
  }
}

// ---------- Lecture des données (par paquets de 1 000) ----------
async function yrFetchAll(build){
  const rows = [];
  for (let from = 0; ; from += 1000){
    const { data, error } = await build().range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000 || rows.length > 60000) break;
  }
  return rows;
}

const yrNorm = s => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");

// Plus longue suite de clés consécutives (jours ou semaines), prev(k) = clé d'avant
function yrLongestRun(keys, prev){
  let best = 0, run = 0, last = null;
  [...keys].sort().forEach(k => {
    run = (last && prev(k) === last) ? run + 1 : 1;
    if (run > best) best = run;
    last = k;
  });
  return best;
}
const yrPrevDay = k => { const d = new Date(k + "T12:00:00"); d.setDate(d.getDate() - 1); return localISODate(d); };
const yrPrevWeek = k => { const d = new Date(k + "T12:00:00"); d.setDate(d.getDate() - 7); return localISODate(d); };
function yrWeekKey(iso){ const d = new Date(iso); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return localISODate(d); }

async function loadYearRecapData(year){
  const uid = currentUser.id;
  const start = new Date(year, 0, 1), end = new Date(year + 1, 0, 1);
  const s = start.toISOString(), e = end.toISOString();
  const inYear = iso => { const d = new Date(iso); return d >= start && d < end; };

  const [workouts, sets, meals, prs] = await Promise.all([
    yrFetchAll(() => supabaseClient.from("workouts").select("id, scheduled_at, duration_min").eq("user_id", uid).eq("completed", true)
      .gte("scheduled_at", s).lt("scheduled_at", e).order("scheduled_at", { ascending: true })),
    // toutes les séries de travail (y compris avant l'année, pour savoir si un record est nouveau)
    yrFetchAll(() => supabaseClient.from("workout_sets")
      .select("weight_kg, reps, exercises!inner(name, workouts!inner(id, user_id, scheduled_at))")
      .eq("exercises.workouts.user_id", uid).eq("completed", true).eq("is_warmup", false)
      .not("weight_kg", "is", null).gt("weight_kg", 0)),
    yrFetchAll(() => supabaseClient.from("meals").select("name, logged_at").eq("user_id", uid)
      .gte("logged_at", s).lt("logged_at", e).order("logged_at", { ascending: true })),
    supabaseClient.from("xp_events").select("created_at").eq("user_id", uid).eq("source", "personal_record")
      .gte("created_at", s).lt("created_at", e).limit(1000),
  ]);

  // Séances, minutes, semaines d'affilée, mois le plus actif
  const wk = workouts.filter(w => inYear(w.scheduled_at));
  const minutes = wk.reduce((t, w) => t + (parseInt(w.duration_min) || 0), 0);
  const weekRun = yrLongestRun(new Set(wk.map(w => yrWeekKey(w.scheduled_at))), yrPrevWeek);
  const byMonth = Array(12).fill(0);
  wk.forEach(w => byMonth[new Date(w.scheduled_at).getMonth()]++);

  // Kilos soulevés et records (charge la plus lourde battue, au plus un par exercice et par séance)
  const rows = sets.map(r => {
    const ex = r.exercises || {}, w = ex.workouts || {};
    return { name: ex.name || "", key: yrNorm(ex.name), wid: w.id, date: w.scheduled_at, kg: parseFloat(r.weight_kg) || 0, reps: parseInt(r.reps) || 0 };
  }).filter(r => r.kg > 0 && r.date && new Date(r.date) < end)
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  let tonnage = 0, heaviest = null;
  const best = {}, firstOfYear = {}, bestOfYear = {}, recordHits = new Set();
  rows.forEach(r => {
    const yearSet = new Date(r.date) >= start;
    if (yearSet){
      tonnage += r.kg * Math.max(r.reps, 1);
      if (!heaviest || r.kg > heaviest.kg || (r.kg === heaviest.kg && r.reps > heaviest.reps)) heaviest = r;
      if (best[r.key] != null && r.kg > best[r.key]) recordHits.add(r.key + "|" + r.wid);
      if (firstOfYear[r.key] == null) firstOfYear[r.key] = best[r.key] != null ? best[r.key] : r.kg;
      if (!bestOfYear[r.key] || r.kg > bestOfYear[r.key].kg) bestOfYear[r.key] = { name: r.name, kg: r.kg };
    }
    if (best[r.key] == null || r.kg > best[r.key]) best[r.key] = r.kg;
  });
  // Plus gros progrès de l'année : meilleure charge de l'année − point de départ (meilleure d'avant, ou première de l'année)
  const progress = Object.keys(bestOfYear)
    .map(k => ({ name: bestOfYear[k].name, kg: bestOfYear[k].kg, gain: bestOfYear[k].kg - firstOfYear[k] }))
    .filter(x => x.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 3);
  const records = Math.max(recordHits.size, ((prs && prs.data) || []).length);

  // Nutrition : aliment le plus noté, jours notés, plus longue série de jours avec un repas noté
  const counts = {};
  const mealDays = new Set();
  const mealDaysByMonth = Array(12).fill(null).map(() => new Set());
  meals.forEach(m => {
    if (!inYear(m.logged_at)) return;
    const day = localISODate(new Date(m.logged_at));
    mealDays.add(day);
    mealDaysByMonth[new Date(m.logged_at).getMonth()].add(day);
    const k = yrNorm(m.name);
    if (!k || k === "ajout rapide") return;
    (counts[k] = counts[k] || { name: String(m.name).trim(), n: 0 }).n++;
  });
  const topFood = Object.values(counts).sort((a, b) => b.n - a.n)[0] || null;
  const dayRun = yrLongestRun(mealDays, yrPrevDay);

  // Mois le plus actif : le plus de séances ; sans séance, le plus de jours avec un repas noté
  let monthIdx = null, monthCount = 0, monthKind = "workouts";
  if (wk.length){
    monthCount = Math.max(...byMonth); monthIdx = byMonth.indexOf(monthCount);
  } else if (mealDays.size){
    const md = mealDaysByMonth.map(x => x.size);
    monthCount = Math.max(...md); monthIdx = md.indexOf(monthCount); monthKind = "meals";
  }

  return { year, workouts: wk.length, minutes, weekRun, byMonth, tonnage, heaviest, records, progress,
    topFood, mealDays: mealDays.size, dayRun, monthIdx, monthCount, monthKind };
}

// ---------- Mise en forme ----------
const yrLoc = () => (window.i18nLang === "en" ? "en-GB" : "fr-FR");
const yrNum = n => Math.round(n).toLocaleString(yrLoc());
function yrMonthName(i){
  const s = new Date(2026, i, 15).toLocaleDateString("fr-FR", { month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
// Poids soulevé : tonnes au-delà de 1 000 kg (ou livres si l'unité est lb)
function yrTonnageText(kg){
  if (weightUnitLabel() === "lb") return yrNum(kgToDisplayWeight(kg)) + " lb";
  if (kg >= 1000) return (kg / 1000).toLocaleString(yrLoc(), { maximumFractionDigits: kg >= 100000 ? 0 : 1 }) + " t";
  return yrNum(kg) + " kg";
}
function yrWeightText(kg){
  const v = kgToDisplayWeight(kg);
  return (Math.round(v * 10) / 10).toLocaleString(yrLoc()) + " " + weightUnitLabel();
}
// (pas de t() ici : « {h} h » veut dire une heure de la journée dans le dictionnaire)
function yrHours(min){ return min >= 60 ? yrNum(min / 60) + (window.i18nLang === "en" ? " hrs" : " h") : yrNum(min) + " min"; }
function yrComparison(kg){
  if (kg >= 10000) { const n = Math.round(kg / 5000); return yrT(n > 1 ? "Autant que {n} éléphants 🐘" : "Autant qu'un éléphant 🐘", { n }); }
  if (kg >= 1200) { const n = Math.round(kg / 1200); return yrT(n > 1 ? "Autant que {n} voitures 🚗" : "Autant qu'une voiture 🚗", { n }); }
  if (kg >= 300) { const n = Math.round(kg / 300); return yrT(n > 1 ? "Autant que {n} pianos 🎹" : "Autant qu'un piano 🎹", { n }); }
  return "";
}
const yrPl = (n, one, many) => yrT(n > 1 ? many : one, { n: yrNum(n) });

// Écrans du récap (les écrans sans données sont retirés)
function yearRecapSlides(d){
  const S = [];
  const slide = (cls, eyebrow, big, sub, extra = "") => `<section class="yr-slide ${cls}" aria-roledescription="écran">
      <div class="yr-eyebrow">${eyebrow}</div><div class="yr-big">${big}</div>${sub ? `<div class="yr-sub">${sub}</div>` : ""}${extra}</section>`;
  const empty = !d.workouts && !d.mealDays;

  S.push(slide("yr-intro", escHtml(yrT("Ton année {n}", { n: d.year })),
    empty ? "👋" : "🎉",
    empty ? escHtml(yrT("Ton année Calosport commence maintenant. Note une séance ou un repas et l'an prochain, ton récap sera plein de souvenirs !"))
          : escHtml(yrT("Prêt à revoir tout ce que tu as accompli ? Fais défiler →"))));
  if (empty) return S;

  if (d.workouts) S.push(slide("", "🏋️ " + escHtml(yrT("Séances")), yrNum(d.workouts),
    escHtml(yrPl(d.workouts, "séance terminée cette année", "séances terminées cette année")),
    `<div class="yr-chips">${d.minutes ? `<span>⏱ ${escHtml(yrT("{x} d'entraînement", { x: yrHours(d.minutes) }))}</span>` : ""}
      ${d.weekRun > 1 ? `<span>🔥 ${escHtml(yrT("{n} semaines d'affilée avec une séance", { n: d.weekRun }))}</span>` : ""}</div>`));

  if (d.tonnage > 0) S.push(slide("", "💪 " + escHtml(yrT("Kilos soulevés au total")), escHtml(yrTonnageText(d.tonnage)),
    escHtml(yrComparison(d.tonnage)),
    d.heaviest ? `<div class="yr-chips"><span>${escHtml(yrT("Ta charge la plus lourde"))}${window.i18nLang === "en" ? ":" : " :"} <b translate="no">${escHtml(yrName(d.heaviest.name))}</b> ${escHtml(yrWeightText(d.heaviest.kg))} × ${d.heaviest.reps || 1}</span></div>` : ""));

  if (d.records || d.progress.length) S.push(slide("", "🏆 " + escHtml(yrT("Records")),
    d.records ? yrNum(d.records) : "📈",
    d.records ? escHtml(yrPl(d.records, "record battu", "records battus")) : escHtml(yrT("Tes plus gros progrès")),
    d.progress.length ? `<ul class="yr-list">${d.progress.map(p =>
      `<li><span translate="no">${escHtml(yrName(p.name))}</span><b>${escHtml(yrWeightText(p.kg))} <small>+${escHtml(yrWeightText(p.gain))}</small></b></li>`).join("")}</ul>` : ""));

  if (d.topFood && d.topFood.n >= 2) S.push(slide("", "🍽️ " + escHtml(yrT("Ton aliment de l'année")),
    `<span class="yr-food" translate="no">${escHtml(yrName(d.topFood.name))}</span>`,
    escHtml(yrPl(d.topFood.n, "noté {n} fois", "noté {n} fois")),
    `<div class="yr-chips"><span>📅 ${escHtml(yrPl(d.mealDays, "{n} jour avec des repas notés", "{n} jours avec des repas notés"))}</span></div>`));

  if (d.dayRun >= 2) S.push(slide("", "🔥 " + escHtml(yrT("Ta plus longue série")), yrNum(d.dayRun),
    escHtml(yrT("jours d'affilée avec un repas noté")),
    `<div class="yr-sub">${escHtml(yrT(d.dayRun >= 30 ? "Une régularité impressionnante !" : d.dayRun >= 7 ? "Belle régularité, bravo !" : "Chaque jour compte : vise plus long l'an prochain !"))}</div>`));

  if (d.monthIdx != null && d.monthCount > 0){
    const max = Math.max(...d.byMonth, 1);
    const bars = d.workouts ? `<div class="yr-bars" aria-hidden="true">${d.byMonth.map((n, i) =>
      `<i class="${i === d.monthIdx ? "on" : ""}" style="height:${Math.max(4, Math.round(n / max * 100))}%"></i>`).join("")}</div>` : "";
    S.push(slide("", "📆 " + escHtml(yrT("Ton mois le plus actif")), escHtml(yrMonthName(d.monthIdx)),
      escHtml(d.monthKind === "workouts" ? yrPl(d.monthCount, "{n} séance", "{n} séances") : yrPl(d.monthCount, "{n} jour avec des repas notés", "{n} jours avec des repas notés")),
      bars));
  }

  S.push(slide("yr-end", escHtml(yrT("Ton année {n}", { n: d.year })), "✨",
    escHtml(yrT("Merci d'avoir avancé avec Calosport. On continue ensemble l'an prochain ?")),
    `<div class="yr-end-actions">
      <button type="button" class="yr-share" onclick="shareYearRecap()">📸 ${escHtml(yrT("Partager mon année en image"))}</button>
      <div class="yr-hint">${escHtml(yrT("Ton poids n'apparaît pas sur l'image."))}</div>
    </div>`));
  return S;
}

// ---------- Fenêtre ----------
let yearRecapData = null;

async function openYearRecap(year){
  closeYearRecap();
  const ov = document.createElement("div");
  ov.className = "yr-overlay"; ov.id = "yr-overlay";
  ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", yrT("Ton année {n}", { n: year }));
  ov.innerHTML = `<div class="yr-card"><button type="button" class="yr-close" onclick="closeYearRecap()" aria-label="Fermer">✕</button>
    <div class="yr-loading">${escHtml(yrT("Préparation de ton année…"))}</div></div>`;
  document.body.appendChild(ov);
  document.addEventListener("keydown", yearRecapKey);

  let d;
  try { d = await loadYearRecapData(year); }
  catch (e){
    console.error(e);
    const l = ov.querySelector(".yr-loading"); if (l) l.textContent = yrT("Ton année n'a pas pu être chargée. Réessaie plus tard.");
    return;
  }
  if (!document.getElementById("yr-overlay")) return; // fermé pendant le chargement
  yearRecapData = d;
  const slides = yearRecapSlides(d);
  ov.innerHTML = `<div class="yr-card">
    <button type="button" class="yr-close" onclick="closeYearRecap()" aria-label="Fermer">✕</button>
    <div class="yr-track" id="yr-track">${slides.join("")}</div>
    <div class="yr-nav">
      <button type="button" class="yr-arrow" id="yr-prev" onclick="yearRecapGo(-1)" aria-label="Écran précédent">←</button>
      <div class="yr-dots" aria-hidden="true">${slides.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>
      <button type="button" class="yr-arrow" id="yr-next" onclick="yearRecapGo(1)" aria-label="Écran suivant">→</button>
    </div>
  </div>`;
  const track = document.getElementById("yr-track");
  track.addEventListener("scroll", yearRecapSync, { passive: true });
  yearRecapSync();
  const btn = ov.querySelector(".yr-next, #yr-next"); if (btn) btn.focus();
}

function yearRecapIndex(){
  const track = document.getElementById("yr-track");
  return track ? Math.round(track.scrollLeft / Math.max(track.clientWidth, 1)) : 0;
}
function yearRecapGo(step){
  const track = document.getElementById("yr-track"); if (!track) return;
  const n = track.children.length;
  const i = Math.max(0, Math.min(n - 1, yearRecapIndex() + step));
  const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  track.scrollTo({ left: i * track.clientWidth, behavior: smooth ? "smooth" : "auto" });
  if (!smooth) yearRecapSync();
}
function yearRecapSync(){
  const track = document.getElementById("yr-track"); if (!track) return;
  const i = yearRecapIndex(), n = track.children.length;
  document.querySelectorAll(".yr-dots i").forEach((dot, k) => dot.classList.toggle("on", k === i));
  [...track.children].forEach((sl, k) => sl.setAttribute("aria-hidden", k === i ? "false" : "true"));
  const prev = document.getElementById("yr-prev"), next = document.getElementById("yr-next");
  if (prev) prev.disabled = i === 0;
  if (next) next.disabled = i >= n - 1;
}
function yearRecapKey(ev){
  if (ev.key === "Escape") closeYearRecap();
  else if (ev.key === "ArrowRight") yearRecapGo(1);
  else if (ev.key === "ArrowLeft") yearRecapGo(-1);
}
function closeYearRecap(){
  const ov = document.getElementById("yr-overlay");
  if (ov) ov.remove();
  document.removeEventListener("keydown", yearRecapKey);
}

// ---------- Image à partager (1080 × 1350, sans poids corporel) ----------
function yrRoundRect(ctx, x, y, w, h, r){
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function yrFit(ctx, text, maxW){
  text = String(text || "");
  if (ctx.measureText(text).width <= maxW) return text;
  while (text.length > 1 && ctx.measureText(text + "…").width > maxW) text = text.slice(0, -1);
  return text.trim() + "…";
}
function yrLoadImage(src){
  return new Promise(res => { const img = new Image(); img.onload = () => res(img); img.onerror = () => res(null); img.src = src; });
}

async function drawYearCard(d){
  try { await document.fonts.load("700 60px Fraunces"); await document.fonts.load("600 30px 'Work Sans'"); } catch (e) {}
  const W = 1080, H = 1350, P = 80, C = YR_COLORS;
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, C.bg); grad.addColorStop(1, C.bg2);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(245,240,228,0.05)";
  ctx.beginPath(); ctx.arc(W - 40, 140, 320, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(60, H - 80, 220, 0, Math.PI * 2); ctx.fill();

  const logo = await yrLoadImage("calosport-icon-192.png");
  if (logo) ctx.drawImage(logo, P, 70, 76, 76);
  ctx.textBaseline = "middle"; ctx.fillStyle = C.cream; ctx.font = "700 40px Fraunces, serif";
  ctx.fillText("Calosport", P + (logo ? 96 : 0), 108);

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = C.gold; ctx.font = "600 34px 'Work Sans', sans-serif";
  ctx.fillText(yrT("Mon année en résumé"), P, 260);
  ctx.fillStyle = C.cream; ctx.font = "700 150px Fraunces, serif";
  ctx.fillText(String(d.year), P - 6, 400);

  // Tuiles (2 colonnes) : seulement ce qui a des données
  const tiles = [];
  if (d.workouts) tiles.push(["🏋️", yrNum(d.workouts), yrT(d.workouts > 1 ? "séances" : "séance")]);
  if (d.minutes) tiles.push(["⏱", yrHours(d.minutes), yrT("d'entraînement")]);
  if (d.tonnage > 0) tiles.push(["💪", yrTonnageText(d.tonnage), yrT("soulevés au total")]);
  if (d.records) tiles.push(["🏆", yrNum(d.records), yrT(d.records > 1 ? "records battus" : "record battu")]);
  if (d.dayRun >= 2) tiles.push(["🔥", yrT("{n} jours", { n: d.dayRun }), yrT("de série de repas notés")]);
  if (d.monthIdx != null && d.monthCount > 0) tiles.push(["📆", yrT(yrMonthName(d.monthIdx)), yrT("mon mois le plus actif")]);
  if (!tiles.length) tiles.push(["👋", yrT("C'est parti"), yrT("pour une nouvelle année")]);
  const shown = tiles.slice(0, 6);
  const gap = 28, tw = (W - 2 * P - gap) / 2, th = 170, top = 470;
  shown.forEach((tile, i) => {
    const x = P + (i % 2) * (tw + gap), y = top + Math.floor(i / 2) * (th + gap);
    ctx.fillStyle = C.card; yrRoundRect(ctx, x, y, tw, th, 30); ctx.fill();
    ctx.font = "44px sans-serif"; ctx.fillStyle = C.cream; ctx.fillText(tile[0], x + 30, y + 66);
    ctx.font = "700 54px Fraunces, serif"; ctx.fillStyle = C.cream;
    ctx.fillText(yrFit(ctx, tile[1], tw - 110), x + 96, y + 70);
    ctx.font = "500 28px 'Work Sans', sans-serif"; ctx.fillStyle = C.muted;
    ctx.fillText(yrFit(ctx, tile[2], tw - 60), x + 30, y + 132);
  });

  // Aliment de l'année (bandeau du bas)
  let y = top + Math.ceil(shown.length / 2) * (th + gap) + 10;
  if (d.topFood && d.topFood.n >= 2 && y < H - 260){
    ctx.fillStyle = C.card; yrRoundRect(ctx, P, y, W - 2 * P, 130, 30); ctx.fill();
    ctx.font = "500 28px 'Work Sans', sans-serif"; ctx.fillStyle = C.muted;
    ctx.fillText("🍽️ " + yrT("Mon aliment de l'année"), P + 30, y + 50);
    ctx.font = "700 40px Fraunces, serif"; ctx.fillStyle = C.cream;
    ctx.fillText(yrFit(ctx, yrName(d.topFood.name), W - 2 * P - 60), P + 30, y + 102);
  }

  ctx.font = "500 28px 'Work Sans', sans-serif"; ctx.fillStyle = C.muted; ctx.textAlign = "center";
  ctx.fillText(yrT("Suivi avec Calosport"), W / 2, H - 70);
  ctx.textAlign = "left";
  return canvas;
}

async function shareYearRecap(){
  const d = yearRecapData; if (!d) return;
  const btn = document.querySelector(".yr-share");
  if (btn) btn.disabled = true;
  try {
    const canvas = await drawYearCard(d);
    const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("toBlob");
    const name = `calosport-annee-${d.year}.png`;
    const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })){
      try { await navigator.share({ files: [file], title: yrT("Mon année {n} avec Calosport", { n: d.year }) }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (e){
    console.error(e);
    if (typeof appAlert === "function") appAlert(yrT("Impossible de créer l'image sur cet appareil."));
  } finally {
    if (btn) btn.disabled = false;
  }
}
