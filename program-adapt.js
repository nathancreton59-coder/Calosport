// « Programme recalculé » (Calosport+) : séances ratées ou fatigue → la suite du programme s'adapte. Chargé par sport.html après redo-workout.js.
//
// Un programme = au moins 3 séances nommées « Nom du programme — Séance » (program-generator.js, sport-programs.js, run-program.js).
// - 2 séances ratées ou plus sur 14 jours : tout repart d'aujourd'hui, dans l'ordre, aux jours habituels (rien n'est sauté).
// - Forme basse 2 fois sur les 3 dernières, ou reprise après 10 jours d'arrêt : les 7 prochains jours passent en séances allégées (is_deload).
// Ne change que workouts.scheduled_at et is_deload de séances pas terminées, après accord. Jamais de suppression.
// localStorage calosport-adapt-<id> = { hide: jour du « Plus tard », prev: [[id, date, allégée]], at } : retour en arrière possible 24 h.

const PA_SEP = " — ";
const paName = w => { const i = (w.name || "").indexOf(PA_SEP); return i > 0 ? w.name.slice(0, i) : null; };

// Calcul pur. planned / done : séances { id, name, scheduled_at, is_deload } ; low = formes basses parmi les 3 dernières ; today = AAAA-MM-JJ
function paCompute(planned, done, low, today){
  const groups = {};
  planned.forEach(w => { const n = paName(w); if (n) (groups[n] = groups[n] || []).push(w); });
  const since = rsAddDays(today, -14), old = rsAddDays(today, -28);
  const best = Object.entries(groups).map(([name, l]) => {
    const list = l.filter(w => rsDayKey(w.scheduled_at) >= old).sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at));
    return { name, list, missed: list.filter(w => rsDayKey(w.scheduled_at) < today), future: list.filter(w => rsDayKey(w.scheduled_at) >= today) };
  }).filter(g => g.list.length >= 3 && g.future.length).sort((a, b) => b.missed.length - a.missed.length || b.future.length - a.future.length)[0];
  if (!best) return null;
  const recent = best.missed.filter(w => rsDayKey(w.scheduled_at) >= since).length;
  const lastDone = done.reduce((m, w) => Math.max(m, +new Date(w.scheduled_at)), 0);
  const pause = lastDone > 0 && rsDayDiff(rsDayKey(lastDone), today) >= 10 && best.missed.length >= 2;
  const why = { missed: recent >= 2 ? best.missed.length : 0, tired: low >= 2, pause };
  if (!why.missed && !why.tired) return { ...best, why, moves: [], light: [] };
  // Jours habituels : les plus fréquents du programme, autant que de séances par semaine
  const all = [...best.list, ...done.filter(w => paName(w) === best.name)], count = {}, weeks = {};
  all.forEach(w => { const d = new Date(w.scheduled_at), wd = d.getDay(), mon = rsAddDays(rsDayKey(d), -((wd + 6) % 7)); count[wd] = (count[wd] || 0) + 1; weeks[mon] = (weeks[mon] || 0) + 1; });
  const per = Math.max(1, ...Object.values(weeks)), days = Object.keys(count).map(Number).sort((a, b) => count[b] - count[a]).slice(0, per);
  const mine = new Set(best.list.map(w => w.id)), taken = new Set([...planned.filter(w => !mine.has(w.id)), ...done].map(w => rsDayKey(w.scheduled_at)));
  const moves = [];
  if (why.missed){
    let day = today;
    for (const w of best.list){
      let n = 0;
      while ((!days.includes(new Date(day + "T12:00:00").getDay()) || taken.has(day)) && n++ < 60) day = rsAddDays(day, 1);
      const to = rsMoveIso(w.scheduled_at, day);
      if (day !== rsDayKey(w.scheduled_at)) moves.push({ id: w.id, from: w.scheduled_at, to });
      day = rsAddDays(day, 1);
    }
  }
  const at = id => { const m = moves.find(x => x.id === id); return m ? m.to : best.list.find(w => w.id === id).scheduled_at; };
  const list = best.list.filter(w => why.missed || rsDayKey(w.scheduled_at) >= today).map(w => ({ ...w, to: at(w.id) }));
  const end = rsAddDays(rsDayKey(list[0].to), 6);
  const light = why.tired || why.pause ? list.filter(w => rsDayKey(w.to) <= end && !w.is_deload).map(w => w.id) : [];
  return { ...best, why, moves, light, list };
}
async function paRead(){
  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const [planned, done, form] = await Promise.all([rsPlanned(), pdAll(() => supabaseClient.from("workouts").select("id, name, scheduled_at").eq("user_id", currentUser.id).eq("completed", true).gte("scheduled_at", since).order("scheduled_at")),
    supabaseClient.from("readiness_logs").select("sleep, energy, soreness, logged_at").eq("user_id", currentUser.id).gte("logged_at", new Date(Date.now() - 10 * 864e5).toISOString()).order("logged_at", { ascending: false }).limit(3)]);
  if (!planned || !done) return null;
  const p = paCompute(planned, done, deloadActive() ? 0 : (form.data || []).filter(r => readinessLevel(r) === "low").length, localISODate());
  if (p && deloadActive()) p.light = []; // déjà en semaine de décharge (deload.js)
  return p;
}
const paPaused = async () => { try { await loadPausePeriods(currentUser.id); return !!pauseCurrent(); } catch (e){ return false; } };
const paWhy = p => p.why.missed && p.why.tired ? t("{n} séances ratées et une forme basse : on reprend en douceur.", { n: p.why.missed })
  : p.why.missed ? t(p.why.missed > 1 ? "{n} séances ratées : on reprend là où tu t'es arrêté." : "{n} séance ratée : on reprend là où tu t'es arrêté.", { n: p.why.missed }) : t("Ta forme est basse en ce moment : une semaine plus légère t'aidera à récupérer.");

// Carte de l'onglet Séance
async function paRender(){
  const box = document.getElementById("adapt-card"); if (!box) return;
  box.setAttribute("translate", "no");
  const s = pdRead("adapt") || {};
  if (s.prev && Date.now() - s.at < 864e5){
    box.innerHTML = `<div class="pdc"><div class="pdc-t">✅ ${t("Programme recalculé")}</div><p>${t("Ça ne te convient pas ? Tu peux revenir aux dates d'avant jusqu'à demain.")}</p><div class="pd-act"><button type="button" class="pd-btn small" onclick="paBack(this)">${t("Revenir en arrière")}</button></div></div>`;
    return;
  }
  box.innerHTML = "";
  if (plusLocked("adapt") || (s.hide && rsDayDiff(s.hide, localISODate()) < 7)) return;
  let p = null; try { p = await paRead(); } catch (e){ return; }
  if (!p || (!p.moves.length && !p.light.length) || await paPaused()) return;
  box.innerHTML = `<div class="pdc"><div class="pdc-t">🔁 ${t("Adapter la suite de ton programme ?")}</div><p>${paWhy(p)}</p><div class="pd-act"><button type="button" class="pd-btn small" onclick="paLater()">${t("Plus tard")}</button><button type="button" class="pd-btn ok small" onclick="paOpen()">${t("Voir la proposition")}</button></div></div>`;
}
function paLater(){ pdWrite("adapt", { hide: localISODate() }); paRender(); }

async function paOpen(){
  if (plusLocked("adapt")) return plusAsk("adapt");
  const d = pdOpen(`<p>${t("Chargement…")}</p>`, t("Recalculer mon programme"));
  let p; try { p = await paRead(); } catch (e){ p = undefined; }
  if (!d.open) return;
  const head = `${pdX()}<h2>🔁 ${t("Recalculer mon programme")}</h2>`;
  if (!p || (!p.moves.length && !p.light.length)){
    d.innerHTML = head + `<p>${p === undefined ? t("Impossible de lire tes séances pour le moment. Réessaie dans un instant.") : !p ? t("Tu n'as pas de programme en cours. Crée-en un dans l'onglet Programmes : s'il prend du retard, il pourra être recalculé ici.") : t("Ton programme est à jour : rien à recalculer. Si tu rates deux séances ou si ta forme baisse, l'appli te proposera une suite adaptée.")}</p>
      <div class="pd-act"><button type="button" class="pd-btn ok" data-close>${t("D'accord")}</button></div>`;
    return;
  }
  const f = iso => rsDateText(rsDayKey(iso), { weekday: "short", day: "numeric", month: "short" }), lastOld = p.list.reduce((m, w) => w.scheduled_at > m ? w.scheduled_at : m, ""), last = p.list[p.list.length - 1];
  const row = w => `<li><span>${escHtml(w.name.slice(p.name.length + PA_SEP.length))}<small>${rsDayKey(w.to) !== rsDayKey(w.scheduled_at) ? t("prévue le {x}", { x: f(w.scheduled_at) }) : t("date inchangée")}${p.light.includes(w.id) || w.is_deload ? " · " + t("allégée") : ""}</small></span><b>${f(w.to)}</b></li>`;
  d.innerHTML = `${head}<p class="sub">${escHtml(p.name)}</p><p>${paWhy(p)}</p>
    <ul class="pd-list">${p.list.slice(0, 5).map(row).join("")}</ul>
    ${p.list.length > 5 ? `<details><summary>${t("Voir les {n} suivantes", { n: p.list.length - 5 })}</summary><ul class="pd-list">${p.list.slice(5).map(row).join("")}</ul></details>` : ""}
    <div class="pd-note">${p.light.length ? t("Séance allégée : moins de séries et des charges 10 % plus basses. Elle ne compte pas contre ta progression.") + " " : ""}${p.moves.length && rsDayKey(last.to) !== rsDayKey(lastOld) ? t("Ton programme finira le {x} au lieu du {y}.", { x: f(last.to), y: f(lastOld) }).replace(/\.\.$/, ".") : ""}</div>
    <div class="pd-act"><button type="button" class="pd-btn" data-close>${t("Ne rien changer")}</button><button type="button" class="pd-btn ok" data-ok>${t("Appliquer")}</button></div>`;
  d.querySelector("[data-ok]").onclick = async e => {
    e.target.disabled = true;
    const prev = p.list.filter(w => p.moves.some(m => m.id === w.id) || p.light.includes(w.id)).map(w => [w.id, w.scheduled_at, !!w.is_deload, w.to]);
    pdWrite("adapt", { prev, at: Date.now() });
    const ok = await paWrite(p.moves, p.light, true);
    d.close(); if (ok) pdToast(t("C'est fait : la suite de ton programme est à jour.")); else appAlert(t("Tout n'a pas pu être enregistré. Vérifie ta connexion : tu peux finir ou revenir en arrière depuis la page Sport."));
    await loadSport();
  };
}
async function paWrite(moves, ids, light){
  const r = moves.length ? await rsRun(moves) : { left: 0 };
  if (r.left) return false;
  if (!ids.length) return true;
  const { error } = await supabaseClient.from("workouts").update({ is_deload: light }).in("id", ids).eq("user_id", currentUser.id).eq("completed", false);
  return !error;
}
// Remet les dates d'avant ; une séance déplacée à la main depuis, ou terminée, n'est pas touchée
async function paBack(btn){
  const s = pdRead("adapt"); if (!s || !s.prev) return;
  btn.disabled = true;
  const now = await rsQuick(rsPlanned(), null);
  if (!now){ btn.disabled = false; return appAlert(t("Impossible de lire tes séances pour le moment. Réessaie dans un instant.")); }
  rsSetPending(null);
  const cur = Object.fromEntries(now.map(w => [w.id, w]));
  const keep = s.prev.filter(([id, , , to]) => cur[id] && +new Date(cur[id].scheduled_at) === +new Date(to));
  const ok = await paWrite(keep.filter(x => +new Date(x[1]) !== +new Date(x[3])).map(([id, from, , to]) => ({ id, from: to, to: from })), s.prev.filter(x => !x[2] && cur[x[0]] && cur[x[0]].is_deload).map(x => x[0]), false);
  if (!ok){ btn.disabled = false; return appAlert(t("Ça n'a pas marché cette fois. Réessaie un peu plus tard : rien n'est perdu.")); }
  pdWrite("adapt", { hide: localISODate() }); pdToast(t("Ton programme est revenu aux dates d'avant.")); await loadSport();
}
