// Calosport — partager une séance ou un programme avec un ami (chantier 29).
// Sport : « 👥 Envoyer à un ami » (détail d'une séance, programmes préconstruits) → fenêtre de choix des amis.
// Social : section « 📥 Reçu de tes amis » dans le Flux, « Copier dans mon Sport » en un appui.
// Seuls sont envoyés : nom de la séance, type, durée, et par exercice nom / muscle / repos / séries
// (répétitions, charges seulement si on coche la case, distance / durée pour le cardio). Le serveur
// (RPC share_workout, schema_v52) nettoie le contenu et vérifie que le destinataire est un ami accepté.

let SW_FRIENDS = null;     // amis acceptés (chargés à la première ouverture)
let SW_PENDING = null;     // { kind, title, payload, hasWeights } en cours d'envoi
let SW_RECEIVED = [];      // envois reçus (page Social)
let SW_ME = null;

// ===================== ENVOI (page Sport) =====================
async function swLoadFriends(){
  if (SW_FRIENDS) return SW_FRIENDS;
  const { data } = await supabaseClient.rpc("get_friends_list");
  SW_FRIENDS = (data || []).filter(f => f.status === "accepted")
    .map(f => ({ id: f.friend_id, name: f.full_name || f.username || "Ami" }));
  return SW_FRIENDS;
}

function swOverlay(){
  let ov = document.getElementById("sw-send-overlay");
  if (ov) return ov;
  ov = document.createElement("div");
  ov.className = "modal-overlay";
  ov.id = "sw-send-overlay";
  ov.innerHTML = `
    <div class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="sw-send-title">
      <div class="modal-title" id="sw-send-title">Envoyer à un ami</div>
      <div class="sw-what" id="sw-what"></div>
      <div class="sw-friends" id="sw-friends"><div class="sw-note">Chargement…</div></div>
      <label class="sw-friend" id="sw-weights-row">
        <input type="checkbox" id="sw-with-weights">
        <span>Inclure mes charges</span>
      </label>
      <div class="sw-note">Ton ami reçoit seulement les exercices, les séries et les répétitions (et tes charges si tu coches la case). Pas tes notes, ni ton poids, ni la date.</div>
      <div class="modal-actions">
        <button type="button" class="modal-btn cancel" onclick="swCloseSend()">Annuler</button>
        <button type="button" class="modal-btn save" id="sw-send-go" onclick="swSend(this)">Envoyer</button>
      </div>
    </div>`;
  ov.addEventListener("click", e => { if (e.target === ov) swCloseSend(); });
  document.body.appendChild(ov);
  return ov;
}

async function swOpenSend(kind, title, payload, hasWeights){
  SW_PENDING = { kind, title, payload, hasWeights: !!hasWeights };
  const ov = swOverlay();
  const exoCount = payload.days.reduce((n, d) => n + d.exercises.length, 0);
  document.getElementById("sw-what").innerHTML = `<b translate="no">${escHtml(title)}</b><br>` + (kind === "program"
    ? t("{n} séances · {a} exercices", { n: payload.days.length, a: exoCount })
    : t("{n} exercices", { n: exoCount }));
  document.getElementById("sw-weights-row").style.display = hasWeights ? "" : "none";
  document.getElementById("sw-with-weights").checked = false;
  document.getElementById("sw-send-go").disabled = true;
  ov.classList.add("open");
  const box = document.getElementById("sw-friends");
  box.innerHTML = `<div class="sw-note">Chargement…</div>`;
  const friends = await swLoadFriends();
  if (!friends.length){
    box.innerHTML = `<div class="sw-note">Ajoute d'abord des amis dans Social pour leur envoyer tes séances.
      <a class="link-btn" href="social.html">Aller dans Social →</a></div>`;
    return;
  }
  box.innerHTML = friends.map(f => `
    <label class="sw-friend">
      <input type="checkbox" value="${escHtml(f.id)}">
      <span translate="no">${escHtml(f.name)}</span>
    </label>`).join("");
  document.getElementById("sw-send-go").disabled = false;
}

function swCloseSend(){
  const ov = document.getElementById("sw-send-overlay");
  if (ov) ov.classList.remove("open");
}

async function swSend(btn){
  if (!SW_PENDING) return;
  const ids = [...document.querySelectorAll("#sw-friends input:checked")].map(i => i.value);
  if (!ids.length){ appAlert("Choisis au moins un ami."); return; }
  if (!navigator.onLine){ appAlert("Pas de connexion : réessaie quand tu auras du réseau."); return; }
  const withWeights = SW_PENDING.hasWeights && document.getElementById("sw-with-weights").checked;
  btn.disabled = true;
  const { data, error } = await supabaseClient.rpc("share_workout", {
    p_friend_ids: ids, p_kind: SW_PENDING.kind, p_title: SW_PENDING.title.slice(0, 80),
    p_payload: SW_PENDING.payload, p_with_weights: withWeights
  });
  btn.disabled = false;
  if (error){ appAlert(t("Envoi impossible : {e}", { e: error.message })); return; }
  swCloseSend();
  const msg = data > 1 ? t("📤 Envoyé à {n} amis", { n: data }) : t("📤 Envoyé à ton ami");
  if (typeof showPRToast === "function") showPRToast(msg); else appAlert(msg);
}

// Depuis le détail d'une séance (données préparées par viewWorkoutDetail de sport-main.js)
let swDetailData = null;
function swShareDetail(){
  if (swDetailData) swOpenSend("workout", swDetailData.title, swDetailData.payload, swDetailData.hasWeights);
}

// Prépare le contenu d'une séance enregistrée (exercises + workout_sets)
function swWorkoutPayload(workout, exercises, sets){
  const lib = typeof EXERCISE_LIBRARY !== "undefined" ? EXERCISE_LIBRARY : [];
  let hasWeights = false;
  const day = {
    name: workout.name || "", type: workout.workout_type || "", duration: workout.duration_min || null,
    exercises: exercises.map(ex => {
      const l = lib.find(x => x.id === ex.exercise_library_id);
      const exSets = (sets || []).filter(s => s.exercise_id === ex.id).map(s => {
        if (s.weight_kg != null && Number(s.weight_kg) > 0) hasWeights = true;
        return {
          reps: s.reps != null ? Number(s.reps) : null,
          kg: s.weight_kg != null ? Number(s.weight_kg) : null,
          km: s.distance_km != null ? Number(s.distance_km) : null,
          sec: s.duration_sec != null ? Number(s.duration_sec) : null,
          warmup: !!s.is_warmup
        };
      });
      // Séance sans série détaillée : on reprend « séries × répétitions » de l'exercice
      if (!exSets.length && ex.sets) for (let i = 0; i < Math.min(ex.sets, 15); i++) exSets.push({ reps: ex.reps ?? null, kg: null, km: null, sec: null, warmup: false });
      return { name: ex.name, muscle: l ? l.muscle_group || "" : "", rest: ex.rest_seconds ?? null, sets: exSets.slice(0, 15) };
    }).slice(0, 20)
  };
  return { payload: { days: [day] }, hasWeights };
}

// Programme préconstruit (sport-programs.js)
function swShareProgram(pi){
  const p = PROGRAMS[pi];
  const payload = { days: p.days.map(d => ({
    name: `${p.short} — ${d.name.split(" — ")[0]}`, type: "Force", duration: programDayDuration(d),
    exercises: d.exercises.map(([key, sets, reps, rest]) => {
      const def = PROGRAM_EXERCISES[key];
      const lib = findLibraryExercise(def);
      return { name: lib ? lib.name : def.name, muscle: def.group, rest,
        sets: Array.from({ length: sets }, () => ({ reps, kg: null, km: null, sec: null, warmup: false })) };
    })
  })) };
  swOpenSend("program", p.name, payload, false);
}

// ===================== RÉCEPTION (page Social) =====================
function swSetsText(sets){
  const work = sets.filter(s => !s.warmup);
  if (!work.length) return "";
  const s0 = work[0];
  if (s0.km != null || s0.sec != null){
    const parts = [];
    if (s0.km != null) parts.push(`${s0.km} km`);
    if (s0.sec != null) parts.push(`${Math.round(s0.sec / 60)} min`);
    return parts.join(" · ");
  }
  const same = work.every(s => s.reps === s0.reps && s.kg === s0.kg);
  const one = s => `${s.reps != null ? s.reps : "?"}${s.kg != null ? ` × ${String(s.kg).replace(".", ",")} kg` : ""}`;
  return same ? `${work.length} × ${one(s0)}` : work.map(one).join(", ");
}

function swDayHtml(item, di, multi){
  const d = item.payload.days[di];
  return `<div class="sw-day">
    ${multi ? `<div class="sw-day-head"><span class="sw-day-name" translate="no">${escHtml(nameEnSafe(d.name))}</span>
      <button type="button" class="link-btn btn-reset" onclick="swCopy('${item.id}', ${di}, this)">Copier</button></div>` : ""}
    ${d.exercises.map(e => `<div class="sw-exo"><span translate="no">${escHtml(nameEnSafe(e.name))}</span><span>${escHtml(swSetsText(e.sets))}</span></div>`).join("")}
  </div>`;
}

function nameEnSafe(s){ return typeof nameEn === "function" ? nameEn(s) : s; }

function swCardHtml(item){
  const multi = item.kind === "program" && item.payload.days.length > 1;
  const date = new Date(item.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  return `<div class="ch-card sw-card" id="sw-card-${item.id}">
    <div class="ch-head">
      <div class="ch-icon">${item.kind === "program" ? "📋" : "🏋️"}</div>
      <div class="ch-body">
        <div class="ch-title" translate="no">${escHtml(item.title)}</div>
        <div class="ch-sub">${escHtml(t("De {x} · {y}", { x: item.sender_name, y: date }))}${item.copied_at ? ` · <span class="sw-copied">✓ Copié</span>` : ""}</div>
      </div>
    </div>
    <details class="sw-details"><summary>${multi ? t("Voir les {n} séances", { n: item.payload.days.length }) : t("Voir les exercices")}</summary>
      ${item.payload.days.map((_, di) => swDayHtml(item, di, multi)).join("")}
      ${item.with_weights ? "" : `<div class="sw-note">Sans charges : à toi de choisir les tiennes.</div>`}
    </details>
    <div class="ch-actions">
      <button type="button" class="pbtn accept" onclick="swCopy('${item.id}', -1, this)">${multi ? "📥 Tout copier dans mon Sport" : "📥 Copier dans mon Sport"}</button>
      <button type="button" class="pbtn remove" onclick="swDelete('${item.id}')">Supprimer</button>
    </div>
  </div>`;
}

function swRender(){
  const box = document.getElementById("sw-received");
  if (!box) return;
  if (!SW_RECEIVED.length){ box.style.display = "none"; box.innerHTML = ""; return; }
  box.style.display = "block";
  box.innerHTML = `<div class="section-title">📥 Reçu de tes amis</div>` + SW_RECEIVED.map(swCardHtml).join("");
}

async function swLoadReceived(){
  const { data, error } = await supabaseClient.rpc("get_shared_workouts");
  SW_RECEIVED = error ? [] : (data || []).filter(x => x.payload && Array.isArray(x.payload.days));
  swRender();
  const tab = document.getElementById("social-tab-flux");
  if (tab) tab.classList.toggle("has-badge", SW_RECEIVED.some(x => !x.copied_at));
}

async function swInit(meId){
  SW_ME = meId;
  await swLoadReceived();
}

let swLibrary = null;
async function swLibraryId(name, muscle){
  if (!swLibrary){
    const { data } = await supabaseClient.from("exercise_library").select("id, name, name_en, user_id, muscle_group");
    swLibrary = data || [];
  }
  const low = name.trim().toLowerCase();
  const found = swLibrary.find(e => e.name.trim().toLowerCase() === low)
    || swLibrary.find(e => !e.user_id && e.name_en && e.name_en.trim().toLowerCase() === low);
  if (found) return { id: found.id, name: found.name };
  // Exercice absent de sa bibliothèque : on l'y ajoute (comme à la création d'une séance)
  const { data: created, error } = await supabaseClient.from("exercise_library")
    .insert({ user_id: SW_ME, name: name.trim(), muscle_group: swPlain(muscle, "Autre") }).select().single();
  if (error || !created) return { id: null, name: name.trim() };
  swLibrary.push(created);
  return { id: created.id, name: created.name };
}

// Type de séance et muscle : texte simple seulement (lettres, chiffres, espace, ' / & -)
function swPlain(v, fallback){ return /^[\p{L}\p{N} '\/&-]{1,30}$/u.test(v || "") ? v : fallback; }

// Crée une séance à soi (planifiée à la date donnée) depuis une séance reçue
async function swCreateWorkout(day, when){
  const { data: w, error } = await supabaseClient.from("workouts").insert({
    user_id: SW_ME, name: (day.name || "Séance").slice(0, 120), workout_type: swPlain(day.type, "Force"),
    duration_min: day.duration || null, scheduled_at: when.toISOString(), completed: false
  }).select().single();
  if (error || !w) throw new Error(error ? error.message : "séance");

  const exoRows = [];
  for (let i = 0; i < day.exercises.length; i++){
    const e = day.exercises[i];
    const lib = await swLibraryId(e.name, e.muscle);
    const work = e.sets.filter(s => !s.warmup);
    exoRows.push({ workout_id: w.id, name: lib.name, exercise_library_id: lib.id,
      sets: work.length || e.sets.length || 3, reps: (work[0] || e.sets[0] || {}).reps ?? null,
      rest_seconds: e.rest ?? null, position: i });
  }
  if (!exoRows.length) return;
  const { data: inserted, error: exErr } = await supabaseClient.from("exercises").insert(exoRows).select();
  if (exErr) throw new Error(exErr.message);
  const idByPos = {};
  (inserted || []).forEach(x => { idByPos[x.position] = x.id; });
  const setRows = [];
  day.exercises.forEach((e, i) => {
    e.sets.forEach((s, si) => setRows.push({
      exercise_id: idByPos[i], set_number: si + 1, is_warmup: !!s.warmup,
      weight_kg: s.kg ?? null, reps: s.reps ?? null, distance_km: s.km ?? null, duration_sec: s.sec ?? null,
      completed: false, completed_at: null
    }));
  });
  if (setRows.length){
    const { error: setErr } = await supabaseClient.from("workout_sets").insert(setRows.filter(s => s.exercise_id));
    if (setErr) throw new Error(setErr.message);
  }
}

let swCopying = false;
async function swCopy(id, dayIdx, btn){
  if (swCopying) return;
  const item = SW_RECEIVED.find(x => x.id === id);
  if (!item) return;
  const days = dayIdx >= 0 ? [item.payload.days[dayIdx]] : item.payload.days;
  if (days.length > 1 && !await appConfirm(
    t("Les {n} séances seront planifiées un jour sur deux à partir d'aujourd'hui. Tu pourras changer les dates dans Sport.", { n: days.length }),
    { ok: "Copier" })) return;
  swCopying = true;
  if (btn) btn.disabled = true;
  try {
    for (let i = 0; i < days.length; i++){
      const when = new Date();
      when.setDate(when.getDate() + i * 2);
      await swCreateWorkout(days[i], when);
    }
    await supabaseClient.rpc("mark_shared_workout_copied", { p_id: id });
    item.copied_at = new Date().toISOString();
    swRender();
    const ok = await appConfirm(days.length > 1 ? "Séances ajoutées à ton Sport ✓" : "Séance ajoutée à ton Sport pour aujourd'hui ✓", { ok: "Ouvrir Sport", cancel: "Rester ici" });
    if (ok) location.href = "sport.html";
  } catch (e) {
    appAlert(t("Copie impossible : {e}", { e: e.message }));
  } finally {
    swCopying = false;
    if (btn) btn.disabled = false;
  }
}

async function swDelete(id){
  if (!await appConfirm("Supprimer cet envoi ? (les séances déjà copiées dans ton Sport restent)", { ok: "Supprimer", danger: true })) return;
  const { error } = await supabaseClient.rpc("delete_shared_workout", { p_id: id });
  if (error){ appAlert(t("Erreur : {e}", { e: error.message })); return; }
  SW_RECEIVED = SW_RECEIVED.filter(x => x.id !== id);
  swRender();
}
