// Bilan PDF à partager (chantier 18) : page Bilan mensuel → « 📄 Télécharger en PDF ».
// Tout est calculé et mis en page sur l'appareil, puis imprimé par le navigateur (« Enregistrer au format PDF »).
// Rien n'est envoyé à un serveur : on lit seulement les données de l'utilisateur, comme le reste de la page.

(function(){
  let pdfPeriod = "month"; // "month" (mois affiché) | "3" | "6" | "12" (derniers mois)
  let pdfBusy = false;

  const esc = (s) => (window.escHtml ? escHtml(s) : String(s == null ? "" : s));
  const lang = () => (window.i18nLang === "en" ? "en-GB" : "fr-FR");
  const fmtDate = (d) => d.toLocaleDateString(lang(), { day: "numeric", month: "long", year: "numeric" });
  const fmtShort = (d) => d.toLocaleDateString(lang(), { day: "numeric", month: "short" });
  const nf = (n, dec = 0) => Number(n).toLocaleString(lang(), { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const wDisp = (kg, dec = 1) => nf(kgToDisplayWeight(kg), dec);

  // Bornes de la période choisie : [début, fin[ en heure locale
  function periodRange(){
    if (pdfPeriod === "month"){
      return { start: new Date(viewYear, viewMonth, 1), end: new Date(viewYear, viewMonth + 1, 1),
               label: `${MONTH_NAMES[viewMonth].charAt(0).toUpperCase()}${MONTH_NAMES[viewMonth].slice(1)} ${viewYear}` };
    }
    const n = parseInt(pdfPeriod, 10);
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const start = new Date(now.getFullYear(), now.getMonth() - n, now.getDate() + 1);
    return { start, end, label: `${fmtDate(start)} → ${fmtDate(new Date(end - 86400000))}` };
  }

  function periodOptionLabel(p){
    if (p === "month") return t("Mois affiché ({x})", { x: `${MONTH_NAMES[viewMonth]} ${viewYear}` });
    return t("{n} derniers mois", { n: parseInt(p, 10) });
  }

  window.openPdfDialog = function(){
    if (plusLocked("report")) return plusAsk("report");
    const box = document.getElementById("pdf-periods");
    box.innerHTML = ["month", "3", "6", "12"].map(p =>
      `<button type="button" class="pdf-period btn-reset${p === pdfPeriod ? " active" : ""}" aria-pressed="${p === pdfPeriod}" onclick="setPdfPeriod('${p}')">${esc(periodOptionLabel(p))}</button>`).join("");
    document.getElementById("pdf-status").textContent = "";
    document.getElementById("pdf-overlay").classList.add("open");
  };
  window.closePdfDialog = function(){ document.getElementById("pdf-overlay").classList.remove("open"); };
  window.setPdfPeriod = function(p){
    pdfPeriod = p;
    document.querySelectorAll("#pdf-periods .pdf-period").forEach((b, i) => {
      const on = ["month", "3", "6", "12"][i] === p;
      b.classList.toggle("active", on); b.setAttribute("aria-pressed", on);
    });
  };

  // Lecture paginée (par 1 000 lignes)
  async function fetchAll(build){
    const rows = [];
    for (let from = 0; ; from += 1000){
      const { data, error } = await build().range(from, from + 999);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < 1000) break;
      if (rows.length > 50000) break;
    }
    return rows;
  }

  async function collect(start, end){
    const uid = currentUser.id, s = start.toISOString(), e = end.toISOString();
    const [profRes, weights, before, meals, workouts, sets] = await Promise.all([
      supabaseClient.from("profiles").select("full_name, calorie_goal, protein_goal_g, carbs_goal_g, calorie_cycling, weekly_workout_goal, sex, target_weight_kg").eq("id", uid).maybeSingle(),
      fetchAll(() => supabaseClient.from("weight_logs").select("weight_kg, logged_at").eq("user_id", uid)
        .gte("logged_at", s).lt("logged_at", e).order("logged_at", { ascending: true })),
      supabaseClient.from("weight_logs").select("weight_kg, logged_at").eq("user_id", uid)
        .lt("logged_at", s).order("logged_at", { ascending: false }).limit(1),
      fetchAll(() => supabaseClient.from("meals").select("calories, protein_g, logged_at").eq("user_id", uid)
        .gte("logged_at", s).lt("logged_at", e).order("logged_at", { ascending: true })),
      fetchAll(() => supabaseClient.from("workouts").select("id, scheduled_at").eq("user_id", uid).eq("completed", true)
        .gte("scheduled_at", s).lt("scheduled_at", e).order("scheduled_at", { ascending: true })),
      // toutes les séries de travail jusqu'à la fin de la période (pour savoir si un record est nouveau)
      fetchAll(() => supabaseClient.from("workout_sets")
        .select("weight_kg, reps, exercises!inner(name, workouts!inner(id, user_id, scheduled_at, created_at))")
        .eq("exercises.workouts.user_id", uid).eq("completed", true).eq("is_warmup", false)
        .not("weight_kg", "is", null).gt("weight_kg", 0)),
    ]);
    if (profRes.error) throw profRes.error;
    if (before.error) throw before.error;
    return { profile: profRes.data || {}, weights, prevWeight: (before.data || [])[0] || null, meals, workouts, sets };
  }

  // ---------- Calculs ----------
  function e1rm(kg, reps){ return reps && reps > 1 ? kg * (1 + reps / 30) : kg; }
  const normName = (s) => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");

  function analyse(d, start, end){
    const out = {};
    // Poids
    const w = d.weights.map(r => ({ kg: parseFloat(r.weight_kg), date: new Date(r.logged_at) })).filter(r => r.kg > 0);
    out.weights = w;
    if (w.length){
      const first = d.prevWeight ? parseFloat(d.prevWeight.weight_kg) : w[0].kg;
      out.wStart = first; out.wEnd = w[w.length - 1].kg;
      out.wMin = Math.min(...w.map(r => r.kg)); out.wMax = Math.max(...w.map(r => r.kg));
    }
    out.target = d.profile.target_weight_kg ? parseFloat(d.profile.target_weight_kg) : null;

    // Nutrition : moyenne sur les jours où au moins un repas est noté
    const days = {};
    d.meals.forEach(m => {
      const k = localISODate(m.logged_at);
      const day = days[k] || (days[k] = { kcal: 0, prot: 0 });
      day.kcal += parseFloat(m.calories) || 0; day.prot += parseFloat(m.protein_g) || 0;
    });
    const dayList = Object.values(days).filter(x => x.kcal > 0);
    out.mealDays = dayList.length;
    out.totalDays = Math.max(1, Math.round((Math.min(end, new Date(new Date().setHours(24, 0, 0, 0))) - start) / 86400000));
    if (dayList.length){
      out.avgKcal = dayList.reduce((a, x) => a + x.kcal, 0) / dayList.length;
      out.avgProt = dayList.reduce((a, x) => a + x.prot, 0) / dayList.length;
      const g = d.profile.calorie_goal;
      // option « calories selon le jour » : chaque jour comparé à son objectif (séance / repos)
      const train = typeof trainingDaySet === "function" ? trainingDaySet(d.workouts) : new Set();
      const goalOf = k => (d.profile.calorie_cycling && typeof dayGoalFor === "function") ? dayGoalFor(d.profile, train.has(k)).kcal : g;
      if (g) out.inGoal = Object.entries(days).filter(([k, x]) => x.kcal > 0 && Math.abs(x.kcal - goalOf(k)) <= goalOf(k) * 0.1).length;
    }
    out.kcalGoal = d.profile.calorie_goal || null;
    out.protGoal = d.profile.protein_goal_g || null;

    // Sport
    out.workouts = d.workouts.length;
    out.weeks = Math.max(1, out.totalDays / 7);
    let volume = 0, nSets = 0;
    const best = {}; // nom normalisé -> { name, before, inPeriod, set, date }
    d.sets.forEach(r => {
      const ex = r.exercises, wk = ex && ex.workouts;
      if (!wk) return;
      const date = new Date(wk.scheduled_at || wk.created_at);
      if (date >= end) return;
      const kg = parseFloat(r.weight_kg), reps = r.reps != null ? parseInt(r.reps, 10) : null;
      const key = normName(ex.name);
      if (!key) return;
      const b = best[key] || (best[key] = { name: ex.name.trim(), before: 0, inPeriod: 0, set: null, date: null });
      const v = e1rm(kg, reps);
      if (date < start){ if (v > b.before) b.before = v; return; }
      if (reps) volume += kg * reps;
      nSets++;
      if (v > b.inPeriod){ b.inPeriod = v; b.set = { kg, reps }; b.date = date; }
    });
    out.volume = volume; out.sets = nSets;
    out.records = Object.values(best).filter(b => b.inPeriod > 0)
      .map(b => ({ ...b, isNew: b.before > 0 && b.inPeriod > b.before + 0.01, gain: b.before > 0 ? (b.inPeriod - b.before) / b.before * 100 : null }))
      .sort((a, b) => (b.isNew - a.isNew) || (b.inPeriod - a.inPeriod))
      .slice(0, 10);
    return out;
  }

  // ---------- Courbe de poids (SVG, couleurs fixes pour l'impression) ----------
  function weightChart(points, start, end){
    if (points.length < 2) return "";
    const W = 640, H = 170, pl = 44, pr = 12, pt = 12, pb = 26;
    const vals = points.map(p => kgToDisplayWeight(p.kg));
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1){ lo -= 0.5; hi += 0.5; }
    const x = (d) => pl + (d - start) / (end - start) * (W - pl - pr);
    const y = (v) => pt + (hi - v) / (hi - lo) * (H - pt - pb);
    const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(vals[i]).toFixed(1)}`).join(" ");
    const grid = [hi, (hi + lo) / 2, lo].map(v =>
      `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="#DDD3BF" stroke-width="1"/>` +
      `<text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#555D4E">${nf(v, 1)}</text>`).join("");
    const lastDay = new Date(end - 86400000);
    return `<svg class="pdf-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t("Courbe de poids"))}">
      ${grid}
      <path d="${path}" fill="none" stroke="#2F5A3E" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${points.map((p, i) => `<circle cx="${x(p.date).toFixed(1)}" cy="${y(vals[i]).toFixed(1)}" r="2.6" fill="#2F5A3E"/>`).join("")}
      <text x="${pl}" y="${H - 6}" font-size="11" fill="#555D4E">${esc(fmtShort(start))}</text>
      <text x="${W - pr}" y="${H - 6}" text-anchor="end" font-size="11" fill="#555D4E">${esc(fmtShort(lastDay))}</text>
    </svg>`;
  }

  function stat(v, k){ return `<div class="pdf-stat"><div class="pdf-v">${v}</div><div class="pdf-k">${esc(k)}</div></div>`; }

  function render(a, d, range){
    const u = weightUnitLabel();
    const name = (d.profile.full_name || "").trim();
    let html = `<header class="pdf-head">
        <div><div class="pdf-brand">Calosport</div>
        <h1>${esc(t("Mon bilan"))}</h1>
        <div class="pdf-period-lbl">${esc(range.label)}</div></div>
        <div class="pdf-meta">${name ? `<div translate="no">${esc(name)}</div>` : ""}<div>${esc(t("Créé le {x}", { x: fmtDate(new Date()) }))}</div></div>
      </header>
      <div class="pdf-warn">${esc(t("Document personnel contenant des données de santé. À partager seulement avec des personnes de confiance (coach, médecin, diététicien)."))}</div>`;

    // Poids
    html += `<section class="pdf-sec"><h2>${esc(t("Poids"))}</h2>`;
    if (a.weights.length){
      const diff = a.wEnd - a.wStart;
      const sign = diff > 0.05 ? "+" : diff < -0.05 ? "−" : "";
      html += `<div class="pdf-stats">
          ${stat(`${wDisp(a.wStart)} ${u}`, t("Début"))}
          ${stat(`${wDisp(a.wEnd)} ${u}`, t("Fin"))}
          ${stat(`${sign}${wDisp(Math.abs(diff))} ${u}`, t("Évolution"))}
          ${a.target ? stat(`${wDisp(a.target)} ${u}`, t("Poids visé")) : stat(String(a.weights.length), t("Pesées"))}
        </div>${weightChart(a.weights, range.start, range.end)}`;
    } else {
      html += `<p class="pdf-empty">${esc(t("Aucune pesée sur cette période."))}</p>`;
    }
    html += `</section>`;

    // Nutrition
    html += `<section class="pdf-sec"><h2>${esc(t("Alimentation"))}</h2>`;
    if (a.mealDays){
      html += `<div class="pdf-stats">
          ${stat(`${nf(a.avgKcal)} kcal`, a.kcalGoal ? t("Calories / jour (objectif {n})", { n: a.kcalGoal }) : t("Calories / jour"))}
          ${stat(`${nf(a.avgProt)} g`, a.protGoal ? t("Protéines / jour (objectif {n} g)", { n: a.protGoal }) : t("Protéines / jour"))}
          ${stat(`${a.mealDays} / ${a.totalDays}`, t("Jours avec repas notés"))}
          ${a.inGoal != null ? stat(`${a.inGoal}`, t("Jours dans l'objectif (± 10 %)")) : ""}
        </div><p class="pdf-note">${esc(t("Moyennes calculées sur les jours où des repas ont été notés."))}</p>`;
    } else {
      html += `<p class="pdf-empty">${esc(t("Aucun repas noté sur cette période."))}</p>`;
    }
    html += `</section>`;

    // Sport
    html += `<section class="pdf-sec"><h2>${esc(t("Entraînement"))}</h2>`;
    if (a.workouts || a.sets){
      html += `<div class="pdf-stats">
          ${stat(String(a.workouts), t("Séances terminées"))}
          ${stat(nf(a.workouts / a.weeks, 1), t("Séances / semaine"))}
          ${stat(String(a.sets), t("Séries réalisées"))}
          ${stat(`${nf(kgToDisplayWeight(a.volume))} ${u}`, t("Volume total"))}
        </div>`;
    } else {
      html += `<p class="pdf-empty">${esc(t("Aucune séance terminée sur cette période."))}</p>`;
    }
    html += `</section>`;

    // Records
    if (a.records.length){
      const dispName = (n) => (window.nameEn ? nameEn(n) : n);
      html += `<section class="pdf-sec"><h2>${esc(t("Meilleures performances"))}</h2>
        <table class="pdf-table"><thead><tr>
          <th>${esc(t("Exercice"))}</th><th>${esc(t("Meilleure série"))}</th><th>${esc(t("1RM estimé"))}</th><th>${esc(t("Date"))}</th><th></th>
        </tr></thead><tbody>
        ${a.records.map(r => `<tr>
          <td translate="no">${esc(dispName(r.name))}</td>
          <td>${wDisp(r.set.kg, 1)} ${u}${r.set.reps ? ` × ${r.set.reps}` : ""}</td>
          <td>${wDisp(r.inPeriod, 0)} ${u}</td>
          <td>${esc(pdfPeriod === "month" ? fmtShort(r.date) : r.date.toLocaleDateString(lang(), { day: "numeric", month: "short", year: "numeric" }))}</td>
          <td>${r.isNew ? `<span class="pdf-badge">${esc(t("🏆 Record"))}${r.gain >= 0.5 ? ` +${nf(r.gain)} %` : ""}</span>` : ""}</td>
        </tr>`).join("")}
        </tbody></table>
        <p class="pdf-note">${esc(t("1RM estimé = charge maximale théorique pour une seule répétition (formule d'Epley). « Record » = mieux que tout ce qui avait été fait avant la période."))}</p>
      </section>`;
    }

    html += `<footer class="pdf-foot">${esc(t("Créé avec Calosport, sur l'appareil, sans envoi à un serveur. Ces chiffres sont des estimations et ne remplacent pas l'avis d'un professionnel de santé."))}</footer>`;
    return html;
  }

  window.generatePdfReport = async function(){
    if (pdfBusy) return;
    pdfBusy = true;
    const status = document.getElementById("pdf-status");
    const btn = document.getElementById("pdf-go");
    status.textContent = t("Préparation du bilan…");
    btn.disabled = true;
    try {
      const range = periodRange();
      const data = await collect(range.start, range.end);
      const a = analyse(data, range.start, range.end);
      document.getElementById("pdf-report").innerHTML = render(a, data, range);
      closePdfDialog();
      const previousTitle = document.title;
      document.title = t("Calosport — Bilan {x}", { x: range.label });
      document.body.classList.add("pdf-printing");
      const done = () => {
        document.body.classList.remove("pdf-printing");
        document.title = previousTitle;
        window.removeEventListener("afterprint", done);
      };
      window.addEventListener("afterprint", done);
      // petit délai : laisse le navigateur mettre en page le bilan avant d'ouvrir l'impression.
      // La classe pdf-printing n'agit qu'à l'impression : on peut la laisser jusqu'à « afterprint ».
      setTimeout(() => window.print(), 60);
    } catch (e){
      console.error("Bilan PDF", e);
      status.textContent = t("Impossible de préparer le bilan. Vérifie ta connexion et réessaie.");
    } finally {
      pdfBusy = false;
      btn.disabled = false;
    }
  };
})();
