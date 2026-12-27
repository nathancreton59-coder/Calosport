// Calosport — annuler une suppression (chantier 52).
//
// Après une suppression, un bandeau « Aliment supprimé · Annuler » reste 5 secondes en bas de l'écran.
// Une seule suppression annulable à la fois : la suivante rend la précédente définitive.
//
// Deux chemins, selon le réseau :
// - en ligne : copie complète des lignes lue sur le serveur AVANT la suppression (toutes les colonnes, nombre de lignes
//   vérifié), suppression tout de suite, puis « Annuler » remet les mêmes lignes (mêmes id) dans l'ordre ;
// - sans réseau : la suppression est retenue sur l'appareil le temps du bandeau ; « Annuler » la retire, rien n'est parti.
// Si la copie ne peut pas être lue en entier : confirmation classique, et pas d'« Annuler ».
// Une remise en place passe par la file de offline.js, écrite d'un seul coup : page fermée ou réseau coupé, elle se termine
// plus tard. Refusée par le serveur, elle est mise de côté et le bandeau propose « Réessayer ».
//
// Ne peuvent PAS être remises (effacées par la base avec une séance, écrites par d'autres personnes) :
// les réactions et les commentaires des amis (workout_reactions, workout_comments).
//
// Chargé après pwa.js (appConfirm). Appel : undoableDelete({ table, id, label, confirm, refresh }).

(function(){
  const SHOW_MS = 5000;
  const PAUSE_MAX = 20000;   // bouton survolé ou atteint au clavier : le bandeau attend, mais pas plus longtemps
  const READ_MS = 4000;      // réseau trop lent pour lire la copie : traité comme hors ligne
  const PAGE = 1000;         // nombre de lignes maximum rendu par lecture
  const U = () => window.offlineUndo;
  const tr = (s, v) => (typeof window.t === "function" ? window.t(s, v) : s);
  const en = () => window.i18nLang === "en";

  // ---------- copie avant suppression ----------
  class Unreadable extends Error {}
  async function readAll(table, col, ids, cols){
    const rows = [];
    for (let i = 0; i < ids.length; i += 100){
      const part = ids.slice(i, i + 100), got = [];
      let total = null;
      do {
        const { data, error, count } = await supabaseClient.from(table).select(cols || "*", { count: "exact" })
          .in(col, part).order("id", { ascending: true }).range(got.length, got.length + PAGE - 1);
        if (error || !data || count == null) throw new Unreadable(error ? error.message : "lecture incomplète");
        if (total == null) total = count;
        if (!data.length && got.length < total) throw new Unreadable("lecture incomplète");
        got.push(...data);
      } while (got.length < total);
      if (got.length !== total) throw new Unreadable("lecture incomplète");
      rows.push(...got);
    }
    return rows;
  }
  // Rend les étapes de remise en place, dans l'ordre des dépendances, et le nombre de séries enregistrées
  async function readCopy(table, id){
    const root = await readAll(table, "id", [id]);
    if (!root.length) return { gone: true };
    if (table === "meals" || table === "fitness_tests") return { steps: [{ table, rows: root }], sets: 0 };
    if (table === "exercises"){
      const sets = await readAll("workout_sets", "exercise_id", [id]);
      return { steps: [{ table, rows: root }, { table: "workout_sets", rows: sets }], sets: sets.length };
    }
    const [blocks, exos, forme] = await Promise.all([
      readAll("workout_blocks", "workout_id", [id]),
      readAll("exercises", "workout_id", [id]),
      readAll("readiness_logs", "workout_id", [id], "id"),   // la base y efface seulement le lien vers la séance
    ]);
    const sets = exos.length ? await readAll("workout_sets", "exercise_id", exos.map(e => e.id)) : [];
    const steps = [{ table, rows: root }, { table: "workout_blocks", rows: blocks }, { table: "exercises", rows: exos }, { table: "workout_sets", rows: sets }];
    if (forme.length) steps.push({ table: "readiness_logs", query: `?id=in.(${forme.map(r => r.id).join(",")})`, patch: { workout_id: id } });
    return { steps, sets: sets.length };
  }
  // state : "copy" (copie complète), "hold" (pas de réseau sûr : suppression retenue), "none" (pas d'annulation), "gone" (déjà supprimé)
  async function prepare(table, id){
    if (!U() || !(await U().ready())) return { state: "none" };
    if (navigator.onLine === false) return { state: "hold" };
    const served = U().copiesServed();
    let timer;
    try {
      const copy = await Promise.race([readCopy(table, id), new Promise(r => { timer = setTimeout(r, READ_MS, "slow"); })]);
      // Une copie locale a pu servir, ou des écritures attendent encore : le serveur n'a pas tout, on n'utilise pas cette copie
      if (copy === "slow" || U().copiesServed() !== served || (await window.offlinePendingCount())) return { state: "hold" };
      return copy.gone ? { state: "gone" } : { state: "copy", ...copy };
    } catch (e){
      if (navigator.onLine === false || U().copiesServed() !== served || /failed to fetch|networkerror|load failed/i.test(e.message)) return { state: "hold" };
      return { state: "none" };
    } finally { clearTimeout(timer); }
  }

  // ---------- suppression ----------
  const busy = new Set();
  // confirm = { always, text, setsText } : always → toujours demander ; sinon seulement s'il y a (ou s'il peut y avoir) des séries
  // faites, ou si la suppression ne pourra pas être annulée
  async function undoableDelete({ table, id, label, confirm, refresh }){
    if (busy.has(id)) return;
    busy.add(id);
    try {
      const ask = (text) => appConfirm(text, { ok: "Supprimer", danger: true });
      if (confirm.always && !await ask(confirm.text)) return;
      let p = await prepare(table, id);
      if (!confirm.always && p.state !== "gone"){
        const maybeSets = table === "exercises" && (p.state !== "copy" || p.sets > 0);
        if (p.state === "none" || maybeSets){
          if (!await ask(p.sets > 0 && confirm.setsText ? confirm.setsText : confirm.text)) return;
          p = await prepare(table, id);   // des lignes ont pu changer pendant la question
        }
      }
      if (p.state === "gone"){ await refresh(); return; }
      let undo = null;
      if (p.state === "hold"){
        const seq = await U().holdDelete(table, id, PAUSE_MAX + 5000);
        if (seq != null) undo = { seq };
      }
      if (!undo){
        const { error } = await supabaseClient.from(table).delete().eq("id", id);
        if (error){ alert("Erreur : " + error.message); return; }
        if (p.state === "copy") undo = { steps: p.steps };
      }
      if (undo) show({ ...undo, table, id, label, refresh });
      await refresh();
    } finally { busy.delete(id); }
  }

  // ---------- bandeau ----------
  let bar = null, cur = null, timer = null, shownAt = 0, place = null, keyboard = false;
  document.addEventListener("keydown", () => { keyboard = true; }, true);
  document.addEventListener("pointerdown", () => { keyboard = false; }, true);

  function build(){
    if (bar) return;
    const st = document.createElement("style");
    st.textContent = `
      .undo-bar{ position:fixed; left:50%; transform:translateX(-50%); bottom:84px; z-index:9001; box-sizing:border-box;
        width:max-content; max-width:min(520px, calc(100vw - 32px)); padding:4px 6px 4px 18px; border-radius:16px; display:flex; gap:12px; align-items:center;
        justify-content:space-between; font:600 14px/1.4 'Work Sans', system-ui, sans-serif; background:var(--text, #1d2a22); color:var(--bg, #f6f1e6); box-shadow:0 8px 24px rgba(0,0,0,0.25); }
      .undo-bar.off{ visibility:hidden; pointer-events:none; }
      .undo-bar .undo-msg{ padding:8px 0; min-width:0; overflow-wrap:anywhere; }
      .undo-bar .undo-btns{ display:flex; flex-shrink:0; }
      .undo-bar button{ font:inherit; font-weight:700; color:inherit; background:none; border:0; border-radius:12px; min-height:44px; min-width:44px; padding:0 12px; cursor:pointer;
        text-decoration:underline; text-underline-offset:3px; }
      .undo-bar button[hidden]{ display:none; }
      .undo-bar button:disabled{ opacity:.6; cursor:default; }
      .undo-bar button:focus-visible{ outline:2px solid currentColor; outline-offset:-4px; }
      @media (max-width: 600px){ .undo-bar{ width:calc(100vw - 32px); } }`;
    document.head.appendChild(st);
    bar = document.createElement("div");
    bar.id = "undo-bar"; bar.className = "undo-bar off";
    // La zone annoncée existe avant son texte, sinon les lecteurs d'écran ne la lisent pas
    bar.innerHTML = `<span class="undo-msg" role="status" aria-live="polite" translate="no"></span>
      <span class="undo-btns"><button type="button" class="undo-drop" translate="no" hidden></button><button type="button" class="undo-btn" translate="no"></button></span>`;
    document.body.appendChild(bar);
    bar.querySelector(".undo-btn").addEventListener("click", () => { if (cur && cur.act) cur.act(); });
    bar.querySelector(".undo-drop").addEventListener("click", () => { if (cur && cur.drop) cur.drop(); });
  }
  // Au-dessus de la barre du bas, et du bandeau « Hors ligne » s'il est là
  function setPlace(){
    const nav = document.querySelector(".bottom-nav"), off = document.getElementById("offline-banner");
    const base = nav && nav.offsetHeight ? 84 : 24;
    bar.style.bottom = off && !off.hidden && off.offsetHeight
      ? `calc(${84 + off.offsetHeight + 8}px + env(safe-area-inset-bottom, 0px))` : `calc(${base}px + env(safe-area-inset-bottom, 0px))`;
  }
  function paint(state){
    build();
    cur = state;
    clearTimeout(timer); clearInterval(place);
    const btn = bar.querySelector(".undo-btn"), drop = bar.querySelector(".undo-drop");
    const hadFocus = bar.contains(document.activeElement);
    bar.querySelector(".undo-msg").textContent = state.text;
    btn.textContent = state.btn || ""; btn.hidden = !state.btn; btn.disabled = false;
    drop.textContent = state.dropText || ""; drop.hidden = !state.drop;
    bar.classList.remove("off");
    setPlace(); place = setInterval(setPlace, 250);
    // Au clavier, le bouton qui vient d'être actionné a disparu avec la ligne : on va directement sur « Annuler »
    if (state.btn && (keyboard || hadFocus)) btn.focus({ preventScroll: true });
    shownAt = Date.now();
    if (state.ms) timer = setTimeout(tick, state.ms);
  }
  function tick(){
    const btn = bar.querySelector(".undo-btn");
    const waiting = cur && cur.btn && (btn.matches(":hover") || btn.matches(":focus-visible"));
    if (waiting && Date.now() - shownAt < PAUSE_MAX){ timer = setTimeout(tick, 500); return; }
    hide();
  }
  function hide(){
    settle();
    cur = null;
    clearTimeout(timer); clearInterval(place);
    if (bar){ if (bar.contains(document.activeElement)) document.activeElement.blur(); bar.classList.add("off"); bar.querySelector(".undo-msg").textContent = ""; }
    checkFailed();
  }
  // La suppression en cours d'annulation devient définitive (bandeau fermé, page quittée ou nouvelle suppression)
  function settle(){ if (cur && cur.seq != null){ U().releaseHold(cur.seq); cur.seq = null; } }
  const note = (text, ms) => paint({ text, ms: ms || 4000 });

  function show(d){
    settle();
    const state = { text: tr(d.label), btn: en() ? "Undo" : "Annuler", ms: SHOW_MS, seq: d.seq };
    state.act = async () => {
      clearTimeout(timer);
      bar.querySelector(".undo-btn").disabled = true;
      let res;
      try {
        if (d.seq != null){
          state.seq = null;
          res = (await U().cancelHold(d.seq)) ? "ok" : "sent";
        } else res = (await U().restore(d.steps, { table: d.table, id: d.id })).state;
      } catch (e){ // l'appareil n'a rien pu enregistrer : la copie est encore en mémoire
        if (cur === state){ paint({ ...state, text: tr("La remise en place a échoué."), btn: tr("Réessayer"), ms: 0, seq: d.seq }); cur.act = state.act; }
        return;
      }
      if (cur === state || !cur || cur.act === state.act) report(res);
      if (res !== "sent") await d.refresh();
    };
    paint(state);
  }
  // Annuler un ajout fait en un appui (copy-day.js) : undo() retire les lignes ajoutées et rend { error }
  // btn et done : autres textes pour le bouton et la confirmation. Rend une fonction : ce bandeau est-il encore affiché ?
  function undoableAdd({ label, btn, done, undo, refresh }){
    settle();
    const state = { text: label, btn: btn || (en() ? "Undo" : "Annuler"), ms: SHOW_MS };
    state.act = async () => {
      clearTimeout(timer);
      bar.querySelector(".undo-btn").disabled = true;
      let error;
      try { ({ error } = await undo()); } catch (e){ error = e; }
      const mine = !cur || cur.act === state.act;   // un autre bandeau a pu prendre la place
      if (error){ if (mine) paint({ ...state, text: tr("Ça n'a pas marché. Réessaie dans un moment."), btn: tr("Réessayer"), ms: 8000 }); return; }
      if (mine) note(done || tr("C'est annulé."));
      await refresh();
    };
    paint(state);
    return () => !!cur && cur.act === state.act;
  }
  // Eau retirée avec « Annuler le dernier ajout » (accueil, jour passé) : « Remettre » pendant 5 s.
  // Plusieurs appuis de suite s'additionnent : tout ce qui vient d'être retiré revient en une fois.
  let waterGone = [], waterShown = null;
  function waterRemoved(row, refresh){
    if (!waterShown || !waterShown()) waterGone = [];
    waterGone.push(row);
    const rows = waterGone.slice();
    const n = rows.reduce((s, w) => s + (w.amount_ml || 0), 0);
    waterShown = undoableAdd({ label: tr("{n} ml retirés", { n }), btn: tr("Remettre"), done: tr("C'est remis en place."), refresh,
      undo: () => supabaseClient.from("water_logs").insert(rows) });
  }
  function report(res){
    if (res === "ok") note(tr("C'est remis en place."));
    else if (res === "pending") note(tr("C'est noté : remise en place dès le retour du réseau."), 5000);
    else if (res === "sent") note(tr("Trop tard : la suppression est déjà partie."), 5000);
    else hide();   // le bandeau « Réessayer » prend la suite
  }

  // ---------- remise en place refusée par le serveur ----------
  // Reste affiché, et revient à l'ouverture suivante, tant que la personne n'a pas choisi
  async function checkFailed(){
    if (!U() || cur) return;
    const f = (await U().stashed())[0];
    const copy = !!(f && f.info && f.info.kind === "copy");   // séance à refaire (redo-workout.js), pas une annulation
    if (!f || cur || (copy && window.rdSending)) return;
    const state = { text: tr(copy ? "Ta séance à refaire n'a pas été créée en entier." : "La remise en place n'est pas terminée."), btn: tr("Réessayer"), dropText: tr("Abandonner") };
    state.act = async () => {
      bar.querySelector(".undo-btn").disabled = true;
      let res = "failed";
      try { res = await U().retry(f.batch); } catch (e){}
      if (res === "failed"){ paint({ ...state, text: tr("Ça n'a pas marché. Réessaie dans un moment.") }); return; }
      if (copy && res === "ok") note(tr("C'est fait : ta séance est prévue.")); else report(res);
      if (res === "ok") window.dispatchEvent(new CustomEvent("calosport-restored"));
    };
    state.drop = async () => {
      if (!await appConfirm(copy ? "Abandonner ? La nouvelle séance ne sera pas créée. Celle d'origine ne change pas." : "Abandonner la remise en place ? Ce que tu avais supprimé sera perdu.", { ok: "Abandonner", danger: true })) return;
      // Rien ne doit rester à moitié remis
      if (f.info && f.info.table){
        const { error } = await supabaseClient.from(f.info.table).delete().eq("id", f.info.id);
        if (error){ alert("Erreur : " + error.message); return; }
      }
      await U().drop(f.batch);
      cur = null; hide();
      window.dispatchEvent(new CustomEvent("calosport-restored"));
    };
    paint(state);
  }
  window.addEventListener("calosport-restore-failed", () => { if (!cur) checkFailed(); });
  window.addEventListener("pagehide", settle);
  const start = () => { build(); if (U()) U().releaseAllHolds(); setTimeout(checkFailed, 2500); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();

  // Texte de confirmation d'une séance : honnête sur ce que « Annuler » ne peut pas ramener
  window.workoutDeleteText = (completed) => completed
    ? "Supprimer cette séance terminée et tout ce qu'elle contient (exercices, séries faites) ? Les réactions et commentaires de tes amis seront perdus, même si tu annules ensuite."
    : "Supprimer cette séance et tout ce qu'elle contient ?";
  window.undoableDelete = undoableDelete;
  window.undoableAdd = undoableAdd;
  window.waterRemoved = waterRemoved;
})();
