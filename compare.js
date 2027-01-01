// « Comparer » (Calosport+) : deux séances ou deux mois côte à côte. Chargé par progress.html après habit-link.js.
// Lecture seule. Seuls les progrès en sport sont mis en couleur : calories et poids sont montrés sans jugement. Lecture incomplète = message, jamais un chiffre faux.

const cmpNum = (n, d = 0) => Number(n).toLocaleString("fr-FR", { maximumFractionDigits: d });
const cmpKg = kg => cmpNum(kgToDisplayWeight(kg), 1) + " " + weightUnitLabel();
const cmpDate = (iso, o) => new Date(iso).toLocaleDateString("fr-FR", o || { day: "numeric", month: "short", year: "numeric" });
const cmpMin = m => m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + String(Math.round(m % 60)).padStart(2, "0") : "") : t("{n} min", { n: Math.round(m) });
const cmpMonth = k => { const [y, m] = k.split("-").map(Number), s = new Date(y, m - 1, 15).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }); return s[0].toUpperCase() + s.slice(1); };
const cmpKey = iso => localISODate(new Date(iso)).slice(0, 7);
const cmpVol = l => l.reduce((n, s) => n + (+s.weight_kg || 0) * (+s.reps || 0), 0);
// Meilleure série : la plus lourde, puis le plus de répétitions ; cardio : la plus longue
const cmpBest = l => l.reduce((b, s) => !b || (+s.weight_kg || 0) > (+b.weight_kg || 0) || ((+s.weight_kg || 0) === (+b.weight_kg || 0) && ((+s.reps || 0) > (+b.reps || 0) || (+s.duration_sec || 0) > (+b.duration_sec || 0))) ? s : b, null);
const cmpSet = s => !s ? "—" : s.duration_sec || s.distance_km ? [s.duration_sec && cmpMin(s.duration_sec / 60), s.distance_km && cmpNum(kmToDisplayDistance(s.distance_km), 2) + " " + distanceUnitLabel()].filter(Boolean).join(" · ") : (+s.weight_kg ? cmpKg(s.weight_kg) + " × " : "") + t("{n} reps", { n: s.reps || 0 });

// Séries faites (hors échauffement) par séance : { id de séance: [{ name, sets }] }, null si incomplet
async function cmpRead(ids){
  if (!ids.length) return {};
  const ex = await pdIn(ids, l => supabaseClient.from("exercises").select("id, workout_id, name, position").in("workout_id", l).order("position").order("id"));
  const sets = ex && await pdIn(ex.map(e => e.id), l => supabaseClient.from("workout_sets").select("*").in("exercise_id", l).eq("completed", true).order("id"));
  if (!sets) return null;
  const by = {}, out = Object.fromEntries(ids.map(i => [i, []]));
  sets.forEach(s => { if (!s.is_warmup) (by[s.exercise_id] = by[s.exercise_id] || []).push(s); });
  ex.forEach(e => { if (by[e.id]) out[e.workout_id].push({ name: e.name, sets: by[e.id] }); });
  return out;
}
// Différence affichée : up = coloré si ça monte, fmt = écriture
function cmpDiff(a, b, fmt, up){
  if (a == null || b == null) return "";
  const d = b - a, txt = fmt(Math.abs(d));
  if (txt === fmt(0)) return `<span class="d">=</span>`;
  return `<span class="d${up && d > 0 ? " up" : ""}">${d > 0 ? "+" : "−"} ${txt}</span>`;
}
const cmpRow = (label, a, b, fmt, up) => `<tr><th scope="row">${escHtml(label)}</th><td>${a == null ? "—" : fmt(a)}</td><td>${b == null ? "—" : fmt(b)}${cmpDiff(a, b, fmt, up)}</td></tr>`;
const cmpTable = (h1, h2, rows) => `<table class="pd-table"><thead><tr><th><span class="sr-only">${t("Mesure")}</span></th><th scope="col">${escHtml(h1)}</th><th scope="col">${escHtml(h2)}</th></tr></thead><tbody>${rows}</tbody></table>`;

function cmpSessions(wa, wb, data){
  const A = data[wa.id] || [], B = data[wb.id] || [], all = l => l.flatMap(e => e.sets), n = s => cmpNum(s);
  const names = [...new Set([...A, ...B].map(e => e.name))], of = (l, x) => l.filter(e => e.name === x).flatMap(e => e.sets);
  const head = cmpRow(t("Durée"), wa.duration_min, wb.duration_min, cmpMin) + cmpRow(t("Séries"), all(A).length, all(B).length, n, true) + cmpRow(t("Poids soulevé"), cmpVol(all(A)), cmpVol(all(B)), v => cmpNum(kgToDisplayWeight(v)) + " " + weightUnitLabel(), true);
  const body = names.map(x => {
    const a = of(A, x), b = of(B, x), p = cmpBest(a), q = cmpBest(b), dk = p && q ? (+q.weight_kg || 0) - (+p.weight_kg || 0) : 0;
    const diff = !p || !q ? "" : p.duration_sec || q.duration_sec ? cmpDiff((p.duration_sec || 0) / 60, (q.duration_sec || 0) / 60, cmpMin, true) : Math.abs(dk) > .01 ? cmpDiff(+p.weight_kg || 0, +q.weight_kg || 0, cmpKg, true) : cmpDiff(+p.reps || 0, +q.reps || 0, v => t("{n} reps", { n: v }), true);
    return `<tr><th scope="row">${escHtml(nameEn(x))}<span class="d">${t("séries : {a} et {b}", { a: a.length, b: b.length })}</span></th><td>${cmpSet(p)}</td><td>${cmpSet(q)}${diff}</td></tr>`;
  }).join("");
  const h = w => cmpDate(w.scheduled_at, { day: "numeric", month: "short" });
  return cmpTable(h(wa), h(wb), head) + (body ? `<h3>${t("Meilleure série de chaque exercice")}</h3>` + cmpTable(h(wa), h(wb), body) : `<p class="sub">${t("Aucune série notée dans ces deux séances.")}</p>`);
}
// Chiffres d'un mois
function cmpMonthStats(k, ws, data, meals, weights){
  const w = ws.filter(x => cmpKey(x.scheduled_at) === k), sets = w.flatMap(x => (data[x.id] || []).flatMap(e => e.sets)), days = {};
  meals.filter(m => cmpKey(m.logged_at) === k).forEach(m => { const d = localISODate(new Date(m.logged_at)), x = days[d] = days[d] || [0, 0]; x[0] += +m.calories || 0; x[1] += +m.protein_g || 0; });
  const l = Object.values(days), avg = i => l.length ? l.reduce((n, x) => n + x[i], 0) / l.length : null, p = weights.filter(x => cmpKey(x.logged_at) === k).map(x => +x.weight_kg);
  return { n: w.length, min: w.reduce((n, x) => n + (+x.duration_min || 0), 0), sets: sets.length, vol: cmpVol(sets), days: l.length, kcal: avg(0), prot: avg(1), kg: p.length ? p.reduce((a, b) => a + b, 0) / p.length : null };
}
async function cmpMonths(a, b, ws){
  const range = k => { const [y, m] = k.split("-").map(Number); return [new Date(y, m - 1, 1).toISOString(), new Date(y, m, 1).toISOString()]; };
  const read = (table, cols, k) => { const [x, y] = range(k); return pdAll(() => supabaseClient.from(table).select(cols).eq("user_id", currentUser.id).gte("logged_at", x).lt("logged_at", y).order("logged_at").order("id")); };
  const ids = ws.filter(w => [a, b].includes(cmpKey(w.scheduled_at))).map(w => w.id), ks = a === b ? [a] : [a, b];
  const [data, ...r] = await Promise.all([cmpRead(ids), ...ks.map(k => read("meals", "id, calories, protein_g, logged_at", k)), ...ks.map(k => read("weight_logs", "id, weight_kg, logged_at", k))]);
  if (!data || r.some(x => !x)) return null;
  const meals = r.slice(0, ks.length).flat(), weights = r.slice(ks.length).flat(), A = cmpMonthStats(a, ws, data, meals, weights), B = cmpMonthStats(b, ws, data, meals, weights), n = v => cmpNum(v);
  const rows = (appModeHas("sport") ? cmpRow(t("Séances"), A.n, B.n, n, true) + cmpRow(t("Temps de sport"), A.min, B.min, cmpMin, true) + cmpRow(t("Séries"), A.sets, B.sets, n, true) + cmpRow(t("Poids soulevé"), A.vol, B.vol, v => cmpNum(kgToDisplayWeight(v)) + " " + weightUnitLabel(), true) : "")
    + (appModeHas("nutrition") ? cmpRow(t("Jours avec repas notés"), A.days, B.days, n, true) + cmpRow(t("Calories par jour noté"), A.kcal, B.kcal, formatEnergy) + cmpRow(t("Protéines par jour noté"), A.prot, B.prot, v => cmpNum(v) + " g") : "")
    + cmpRow(t("Poids moyen"), A.kg, B.kg, cmpKg);
  const now = cmpKey(new Date()), sh = k => { const [y, m] = k.split("-").map(Number); return new Date(y, m - 1, 15).toLocaleDateString("fr-FR", { month: "short", year: "2-digit" }); };
  return cmpTable(sh(a), sh(b), rows) + ([a, b].includes(now) ? `<div class="pd-note">${t("Le mois en cours n'est pas fini : ses totaux vont encore monter.")}</div>` : "");
}

async function cmpOpen(mode){
  if (plusLocked("compare")) return plusAsk("compare");
  const st = { mode: mode || "s" }, d = pdOpen(`<p>${t("Chargement…")}</p>`, t("Comparer"), { full: true });
  const ws = await pdAll(() => supabaseClient.from("workouts").select("id, name, scheduled_at, duration_min").eq("user_id", currentUser.id).eq("completed", true).order("scheduled_at", { ascending: false }).order("id")).catch(() => null);
  if (!d.open) return;
  if (!ws){ d.innerHTML = `${pdX()}<h2>${t("Comparer")}</h2><p>${t("Impossible de lire toutes tes données pour le moment. Réessaie dans un instant.")}</p>`; return; }
  const list = ws.filter(w => w.scheduled_at).slice(0, 200);
  if (list.length > 1){ st.b = list[0].id; st.a = (list.slice(1).find(w => w.name === list[0].name) || list[1]).id; }
  const now = new Date(), months = Array.from({ length: 24 }, (_, i) => cmpKey(new Date(now.getFullYear(), now.getMonth() - i, 15)));
  st.mb = months[now.getDate() > 20 ? 0 : 1]; st.ma = months[now.getDate() > 20 ? 1 : 2];
  let turn = 0;
  const draw = async () => {
    const my = ++turn, s = st.mode === "s", opt = (v, l, cur) => `<option value="${v}" ${v === cur ? "selected" : ""}>${escHtml(l)}</option>`;
    const sel = (k, label) => `<label class="f"><span>${label}</span><select data-k="${k}">${s ? list.map(w => opt(w.id, cmpDate(w.scheduled_at) + " · " + (w.name || t("Séance")), st[k])).join("") : months.map(m => opt(m, cmpMonth(m), st[k])).join("")}</select></label>`;
    d.innerHTML = `${pdX()}<h2>↔️ ${t("Comparer")}</h2>${appModeHas("sport") ? pdChips("mode", [["s", t("Deux séances")], ["m", t("Deux mois")]], st.mode, t("Que comparer ?")) : ""}
      ${s && list.length < 2 ? `<p class="sub">${t("Termine au moins deux séances pour pouvoir les comparer.")}</p>` : `<div class="cmp-pick">${sel(s ? "a" : "ma", t("D'abord"))}${sel(s ? "b" : "mb", t("Ensuite"))}</div><div data-res aria-live="polite"><p class="sub">${t("Chargement…")}</p></div>`}`;
    const res = d.querySelector("[data-res]"); if (!res) return;
    d.querySelectorAll("[data-k]").forEach(x => x.onchange = () => { st[x.dataset.k] = x.value; draw(); });
    let html = null;
    try {
      if (s){ const data = await cmpRead([...new Set([st.a, st.b])]); html = data && cmpSessions(list.find(w => w.id === st.a), list.find(w => w.id === st.b), data); }
      else html = await cmpMonths(st.ma, st.mb, ws);
    } catch (e){ console.error("Comparer", e); }
    if (my === turn && d.open) res.innerHTML = html || `<p>${t("Impossible de lire toutes tes données pour le moment. Réessaie dans un instant.")}</p>`;
  };
  if (!appModeHas("sport")) st.mode = "m";
  d.addEventListener("click", e => { const b = e.target.closest("[data-mode]"); if (b && b.dataset.mode !== st.mode){ st.mode = b.dataset.mode; draw(); d.querySelector(`[data-mode="${st.mode}"]`).focus(); } });
  await draw();
}
