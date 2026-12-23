// Ce que mes amis voient (chantier 79, schema_v83). Chargé par Réglages, Sport, Calendrier et Social.
//
// profiles.friend_sees = liste de ce que mes amis voient : "workouts" (mes séances), "loads" (charges soulevées),
// "records", "level" (niveau et points), "streak" (semaines d'affilée, absent au départ : personne ne la voyait).
// workouts.friends_hidden = séance cachée. Le tri est fait par la BASE (get_feed, get_friends_list…) : ici, on règle
// et on affiche seulement. Colonnes absentes (migration pas encore passée) : rien de tout ça ne s'affiche.
const FV_ITEMS = [
  ["workouts", "Mes séances", "Date, durée, calories brûlées, muscles et exercices. Tes amis peuvent réagir et commenter."],
  ["loads", "Les charges soulevées", "Le volume total d'une séance, et les kilos de tes séries pendant une séance à deux."],
  ["records", "Mes records", "Le nombre de records battus ce jour-là."],
  ["streak", "Ma série de semaines", "Le nombre de semaines d'affilée avec une séance. Si tu l'actives, elle s'affiche dans la liste d'amis."],
  ["level", "Mon niveau", "Ton niveau, tes points et ta place dans leur classement."],
];
const FV_NET = "Pas de réseau : ce réglage n'a pas changé. Réessaie une fois connecté.";
const FV_READY = "calosport-friend-view";   // repère : la base connaît ces réglages
let fvSees = null, fvChain = Promise.resolve();

function fvReady(){ try { return localStorage.getItem(FV_READY) === "1"; } catch (e){ return false; } }
function fvNote(row, col){
  const on = !!row && col in row;
  if (on) try { localStorage.setItem(FV_READY, "1"); } catch (e) {}
  return on;
}
const fvEsc = s => escHtml(s == null ? "" : String(s));

// ---------- Réglages → Confidentialité ----------
function fvSettings(profile){
  fvStyle();
  const box = document.getElementById("friend-view");
  if (!box || !fvNote(profile, "friend_sees") || !Array.isArray(profile.friend_sees)) return;
  fvSees = profile.friend_sees;
  box.style.display = "";
  document.getElementById("friend-view-rows").innerHTML = FV_ITEMS.map(([k, name, sub]) => `
    <div class="settings-row" data-fv="${k}">
      <div class="settings-row-body"><div class="settings-row-label" id="fv-l-${k}">${name}</div><div class="settings-row-sub" id="fv-s-${k}">${sub}</div></div>
      <label class="switch"><input type="checkbox" id="fv-${k}" aria-labelledby="fv-l-${k}" aria-describedby="fv-s-${k}" onchange="fvSet('${k}', this.checked)"><span class="slider"></span></label>
    </div>`).join("");
  fvPaint();
}
function fvPaint(){
  FV_ITEMS.forEach(([k]) => { document.getElementById("fv-" + k).checked = fvSees.includes(k); });
  // Sans les séances, les charges et les records ne se voient plus dans le fil : le choix est gardé, mais grisé
  const off = !fvSees.includes("workouts");
  document.querySelector('[data-fv="records"]').classList.toggle("fv-off", off);
  document.getElementById("friend-view-note").textContent = off
    ? t("Tes séances n'apparaissent plus chez tes amis. Les réactions et commentaires déjà reçus sont gardés : toi seul les vois.") : "";
}
function fvMsg(text, bad){
  const m = document.getElementById("friend-view-msg");
  m.textContent = text; m.classList.toggle("fv-bad", !!bad); m.style.display = "block";
  clearTimeout(fvMsg.timer); fvMsg.timer = setTimeout(() => { m.style.display = "none"; }, bad ? 7000 : 2500);
}
// Un réglage à la fois, à partir de ce que la base contient (il a pu changer sur un autre appareil)
function fvSet(key, on){
  fvChain = fvChain.then(async () => {
    try {
      if (navigator.onLine === false) throw new Error(FV_NET);
      const served = window.offlineUndo ? offlineUndo.copiesServed() : 0;
      const cur = await supabaseClient.from("profiles").select("friend_sees").eq("id", currentUser.id).single();
      if (cur.error || !Array.isArray(cur.data.friend_sees) || (window.offlineUndo && offlineUndo.copiesServed() !== served)) throw new Error(FV_NET);
      const list = FV_ITEMS.map(i => i[0]).filter(k => k === key ? on : cur.data.friend_sees.includes(k));
      const { error } = await supabaseClient.from("profiles").update({ friend_sees: list }).eq("id", currentUser.id);
      if (error) throw new Error(FV_NET);
      fvSees = list;
      fvMsg(t("C'est enregistré."));
    } catch (e){ fvMsg(t(FV_NET), true); }
    fvPaint();
  });
  return fvChain;
}

// ---------- fenêtre commune ----------
function fvDialog(html, label){
  fvStyle();
  const d = document.createElement("dialog");
  d.className = "fv-dialog"; d.setAttribute("aria-label", t(label));
  d.innerHTML = html;
  d.addEventListener("click", e => { if (e.target === d) d.close(); });
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  d.showModal();
  return d;
}

// ---------- aperçu : la base répond exactement ce qu'elle répondrait à un ami ----------
function fvStats(w){
  const out = [["Durée", w.duration_min ? w.duration_min + " min" : "—"],
    [energyUnitLabel(), w.calories_burned ? Math.round(kcalToDisplayEnergy(w.calories_burned)) : "—"]];
  if (w.volume_kg != null) out.push(["Volume", Math.round(kgToDisplayWeight(w.volume_kg)).toLocaleString("fr-FR") + " " + weightUnitLabel()]);
  if (w.records_count != null) out.push(["Records", w.records_count]);
  return out;
}
function fvWeeks(n){ return n === 1 ? t("1 semaine d'affilée") : t("{n} semaines d'affilée", { n }); }
async function fvPreview(){
  const d = fvDialog(`<h2>${t("Ce que voit un ami")}</h2><div id="fv-body" aria-live="polite">${t("Chargement…")}</div>
    <button type="button" class="fv-btn ok" onclick="this.closest('dialog').close()">${t("Fermer")}</button>`, "Ce que voit un ami");
  await fvChain;
  const [me, feed] = navigator.onLine === false ? [{ error: 1 }, { error: 1 }] : await Promise.all([
    supabaseClient.rpc("get_friend_preview"), supabaseClient.rpc("get_feed", { p_scope: "preview", p_limit: 5 })]);
  const body = d.querySelector("#fv-body");
  if (me.error || feed.error || !me.data){ body.textContent = t("L'aperçu n'est pas disponible sans réseau. Réessaie une fois connecté."); return; }
  const p = me.data, list = feed.data || [];
  const lvl = p.xp_total == null ? null : getXpProgress(p.xp_total);
  body.innerHTML = `
    <div class="fv-me"><b translate="no">${fvEsc(p.full_name || p.username || "—")}</b>${p.username ? ` <span translate="no">@${fvEsc(p.username)}</span>` : ""}
      <div>${lvl ? `${t("Niveau {n}", { n: lvl.level })} · ${Number(p.xp_total).toLocaleString("fr-FR")} XP` : t("Niveau et points cachés")}</div>
      ${p.week_streak ? `<div>🔥 ${fvWeeks(p.week_streak)}</div>` : ""}</div>
    ${list.length ? `<h3>${t("Tes dernières séances dans leur fil")}</h3>` + list.map(w => `
      <div class="fv-card"><small>${new Date(w.scheduled_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</small>
        <b>${fvEsc(w.muscle_groups)}</b>
        <div translate="no">${fvEsc(String(w.exercise_names || "").split(", ").map(n => window.nameEn ? nameEn(n) : n).join(", "))}</div>
        <dl>${fvStats(w).map(([k, v]) => `<div><dt>${k}</dt><dd>${fvEsc(v)}</dd></div>`).join("")}</dl></div>`).join("")
      : `<p>${t("Aucune séance visible.")}</p>`}
    <p class="fv-small">${t("Jamais visibles : tes repas, ton poids, tes mesures, ton sommeil, tes photos, tes notes de séance.")}</p>`;
}

// ---------- cacher ou montrer les séances passées d'un coup (séances importées comprises) ----------
function fvPast(){
  const d = fvDialog(`<h2>${t("Mes séances passées")}</h2>
    <p>${t("Pratique après un import : toutes tes séances avant cette date changent d'un coup.")}</p>
    <label class="fv-field">${t("Séances avant le")}<input type="date" id="fv-date" max="${localISODate()}" value="${localISODate()}"></label>
    <p class="fv-small">${t("« Montrer » remet aussi celles que tu avais cachées une par une.")}</p>
    <div class="fv-actions"><button type="button" class="fv-btn ok" data-h="1">${t("Les cacher")}</button>
      <button type="button" class="fv-btn" data-h="0">${t("Les montrer")}</button>
      <button type="button" class="fv-btn" data-x="1">${t("Annuler")}</button></div>
    <p id="fv-past-msg" role="status"></p>`, "Mes séances passées");
  const msg = d.querySelector("#fv-past-msg"), btns = d.querySelectorAll("[data-h]");
  d.querySelector("[data-x]").onclick = () => d.close();
  btns.forEach(b => b.onclick = async () => {
    const hide = b.dataset.h === "1", date = d.querySelector("#fv-date").value;
    if (!date){ msg.textContent = t("Choisis une date."); return; }
    if (navigator.onLine === false){ msg.textContent = t(FV_NET); return; }
    btns.forEach(x => { x.disabled = true; });
    // Une modification faite sans réseau part d'abord : elle ne doit pas passer après celle-ci
    if (window.offlinePendingCount && await window.offlinePendingCount()){
      msg.textContent = t("Des modifications faites sans réseau sont encore en attente. Réessaie dans un instant.");
      btns.forEach(x => { x.disabled = false; }); return;
    }
    const { data, error } = await supabaseClient.rpc("set_past_workouts_hidden", { p_before: new Date(date + "T00:00:00").toISOString(), p_hidden: hide });
    btns.forEach(x => { x.disabled = false; });
    msg.textContent = error ? t("Rien n'a changé : réessaie dans un instant.")
      : !data ? t("Aucune séance à changer avant cette date.")
      : hide ? (data === 1 ? t("✓ 1 séance cachée.") : t("✓ {n} séances cachées.", { n: data }))
      : (data === 1 ? t("✓ 1 séance de nouveau visible.") : t("✓ {n} séances de nouveau visibles.", { n: data }));
    if (!error) d.querySelector("[data-x]").textContent = t("Fermer");
  });
}

// ---------- une séance précise ----------
const fvLabel = hidden => hidden ? "👁️ Montrer cette séance à mes amis" : "🙈 Cacher cette séance à mes amis";
// w : ligne de « workouts » lue en entier ; "" si la base ne connaît pas encore la colonne
function fvButton(w, cls){
  if (!fvNote(w, "friends_hidden")) return "";
  fvStyle();
  return `<div class="fv-one"><button type="button" class="${cls}" data-hidden="${w.friends_hidden ? 1 : 0}" onclick="fvToggle('${fvEsc(w.id)}', this)">${fvLabel(w.friends_hidden)}</button>
    <small role="status">${w.friends_hidden ? "Cachée : toi seul la vois." : ""}</small></div>`;
}
async function fvToggle(id, btn){
  const hide = btn.dataset.hidden !== "1", note = btn.parentElement.querySelector("small");
  btn.disabled = true;
  const { error } = await supabaseClient.from("workouts").update({ friends_hidden: hide }).eq("id", id);
  btn.disabled = false;
  if (error){ note.textContent = "Rien n'a changé : réessaie dans un instant."; return; }
  btn.dataset.hidden = hide ? 1 : 0;
  btn.textContent = fvLabel(hide);
  const waiting = window.offlinePendingCount && await window.offlinePendingCount();
  note.textContent = waiting ? (hide ? "📴 Sans réseau : elle sera cachée dès ton retour en ligne. D'ici là, tes amis peuvent encore la voir." : "📴 Sans réseau : elle sera montrée dès ton retour en ligne.")
    : hide ? "Cachée : toi seul la vois. Les réactions et commentaires reçus sont gardés, mais invisibles pour tes amis." : "Tes amis peuvent de nouveau la voir, avec ses réactions et ses commentaires.";
  window.dispatchEvent(new CustomEvent("calosport-friend-view", { detail: { id, hidden: hide } }));
}

// ---------- Social ----------
// Mes séances du fil, pour le bouton « Cacher » ; rien si la base ne connaît pas encore la colonne
async function fvMine(ids){
  if (!ids.length) return {};
  const { data } = await supabaseClient.from("workouts").select("*").in("id", ids);
  return Object.fromEntries((data || []).filter(w => "friends_hidden" in w).map(w => [w.id, w]));
}
// Semaines d'affilée des amis qui ont choisi de les montrer
async function fvStreaks(){
  if (!fvReady()) return;
  const { data, error } = await supabaseClient.rpc("get_friends_streaks");
  if (error || !Array.isArray(data)) return;
  data.forEach(r => document.querySelectorAll("[data-streak]").forEach(el => {
    if (el.dataset.streak === r.user_id && r.weeks > 0) el.textContent = "🔥 " + fvWeeks(r.weeks);
  }));
}

// Case à cocher (fin de séance, formulaire) : la séance n'est jamais visible, même un instant
function fvCheck(id, checked){
  if (!fvReady()) return "";
  fvStyle();
  return `<label class="fv-check"><input type="checkbox" id="${id}"${checked ? " checked" : ""}><span>🙈 Cacher cette séance à mes amis</span></label>`;
}
// Colonne à ajouter à l'enregistrement ; rien si la case n'est pas à l'écran
function fvField(id){
  const el = document.getElementById(id);
  return el ? { friends_hidden: el.checked } : {};
}
// Formulaire de séance de la page Sport
function fvForm(hidden){
  const box = document.getElementById("w-hidden-box");
  if (box) box.innerHTML = fvCheck("w-hidden", hidden);
}

function fvStyle(){
  if (document.getElementById("fv-style")) return;
  const s = document.createElement("style"); s.id = "fv-style";
  s.textContent = `
    .fv-dialog{ box-sizing:border-box; border:1px solid var(--line); border-radius:22px; padding:22px 20px 18px; width:100%; max-width:min(440px, calc(100vw - 32px)); max-height:calc(100dvh - 40px); overflow:auto;
      background:var(--surface); color:var(--text); font:14px/1.5 'Work Sans', system-ui, sans-serif; }
    .fv-dialog::backdrop{ background:var(--overlay, rgba(20,26,21,0.55)); }
    .fv-dialog h2{ font-family:'Fraunces', serif; font-size:20px; margin:0 0 10px; }
    .fv-dialog h3{ font-size:14px; margin:16px 0 8px; }
    .fv-dialog p{ margin:0 0 12px; }
    .fv-small, .fv-one small, .fv-card small{ color:var(--text-muted); font-size:12.5px; }
    .fv-me, .fv-card{ border:1px solid var(--line); border-radius:14px; padding:12px 14px; margin-bottom:10px; overflow-wrap:anywhere; }
    .fv-me span{ color:var(--text-muted); }
    .fv-card small, .fv-card b{ display:block; }
    .fv-card dl{ display:flex; flex-wrap:wrap; gap:6px 18px; margin:8px 0 0; }
    .fv-card dt{ font-size:11px; color:var(--text-muted); } .fv-card dd{ margin:0; font-weight:700; }
    .fv-field{ display:block; font-weight:600; margin-bottom:10px; }
    .fv-field input{ box-sizing:border-box; display:block; width:100%; min-height:44px; margin-top:6px; padding:0 12px; border:1px solid var(--line); border-radius:12px; background:var(--surface-2); color:var(--text); font:inherit; font-size:16px; }
    .fv-actions{ display:flex; flex-wrap:wrap; gap:8px; }
    .fv-btn{ min-height:44px; padding:0 18px; border-radius:999px; border:1px solid var(--line); background:transparent; color:var(--text); font:700 14px 'Work Sans', system-ui, sans-serif; cursor:pointer; }
    .fv-btn.ok{ background:var(--lime); border-color:var(--lime); color:var(--on-accent, #fff); }
    .fv-btn:disabled{ opacity:.5; }
    .fv-btn:focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }
    .fv-off{ opacity:.5; }
    .fv-bad{ color:var(--flame); }
    #friend-view-note:empty{ display:none; }
    #fv-past-msg{ margin:12px 0 0; }
    .fv-day-btn{ width:100%; } .day-workout .fv-one{ margin:8px 0; }
    .fv-one{ margin-top:10px; } .fv-one small{ display:block; margin-top:4px; line-height:1.4; } .fv-one small:empty{ display:none; }
    .fv-check{ display:flex; gap:10px; align-items:center; min-height:44px; margin:10px 0; font-size:14px; text-align:left; cursor:pointer; color:var(--text); }
    .fv-check input{ width:20px; height:20px; flex-shrink:0; accent-color:var(--lime); }`;
  document.head.appendChild(s);
}
