// « Modifier l'accueil » : déplacer, masquer et remettre les blocs directement sur l'accueil (retour d'une testeuse, 28 déc.).
// Chargé par index.html après steps.js, mood.js et flex-goal.js. Même réglage que Réglages → Accueil (homeBlocksPref, auth-guard.js) ;
// pas, humeur et souplesse gardent le leur (compte). Pendant la modification, chaque bloc est réduit à sa barre.
(function(){
  const box = document.getElementById("home-blocks"), btn = document.getElementById("home-edit-btn"), bar = document.getElementById("home-edit-bar");
  const ICON = { up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>' };
  const svg = n => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
  const label = k => t(HOME_BLOCKS.find(b => b.key === k).label);
  const blockOf = k => box.querySelector(`[data-block="${k}"]`);
  const shown = k => k === "steps" ? stepsOn() : k === "mood" ? moodOn() : k === "flex" ? flexOn() : !homeBlocksPref().hidden.includes(k);
  // Blocs proposés : ceux de l'usage choisi (app-mode.js), et pas ceux que la base ne connaît pas encore
  const usable = k => { const el = blockOf(k);
    if (!el || (k === "steps" && !stepsState.available) || (k === "mood" && !moodState.available) || (k === "flex" && !flexState.available)) return false;
    return !(el.classList.contains("only-nut") && !appModeHas("nutrition")) && !(el.classList.contains("only-sport") && !appModeHas("sport")); };
  const keys = () => homeBlocksPref().order.filter(usable);
  let on = false;

  function draw(focus){
    box.querySelectorAll(".he-bar").forEach(b => b.remove());
    const list = keys();
    list.forEach((k, i) => {
      const vis = shown(k), el = blockOf(k), d = document.createElement("div");
      el.hidden = false;
      d.className = "he-bar" + (vis ? "" : " off");
      d.innerHTML = `<span class="he-name">${escHtml(label(k))}</span>
        <button type="button" class="he-move" data-a="up" ${i ? "" : "disabled"} aria-label="${escHtml(t("Monter « {x} »", { x: label(k) }))}">${svg("up")}</button>
        <button type="button" class="he-move" data-a="down" ${i < list.length - 1 ? "" : "disabled"} aria-label="${escHtml(t("Descendre « {x} »", { x: label(k) }))}">${svg("down")}</button>
        <label class="he-switch"><input type="checkbox" data-a="show" ${vis ? "checked" : ""} aria-label="${escHtml(t("Afficher « {x} »", { x: label(k) }))}"><span class="slider"></span></label>`;
      el.prepend(d);
      d.addEventListener("click", e => { const b = e.target.closest(".he-move"); if (b) move(k, b.dataset.a === "up" ? -1 : 1); });
      d.querySelector("input").addEventListener("change", e => show(k, e.target.checked));
    });
    if (focus){
      const b = blockOf(focus[0]).querySelector(`[data-a="${focus[1]}"]`), other = blockOf(focus[0]).querySelector(".he-move:not(:disabled)");
      const f = b.disabled ? other : b; if (f){ f.focus({ preventScroll: true }); blockOf(focus[0]).scrollIntoView({ block: "nearest" }); }
    }
  }
  // Le bloc change de place avec son voisin affiché ici (les blocs de l'autre usage gardent la leur)
  function move(k, dir){
    const list = keys(), other = list[list.indexOf(k) + dir];
    if (!other) return;
    const pref = homeBlocksPref(), a = pref.order.indexOf(k), b = pref.order.indexOf(other);
    [pref.order[a], pref.order[b]] = [pref.order[b], pref.order[a]];
    saveHomeBlocksPref(pref);
    applyHomeBlocks(); draw([k, dir < 0 ? "up" : "down"]);
  }
  async function show(k, yes){
    if (k === "steps"){ const s = stepsSaveSettings({ enabled: yes }); draw([k, "show"]); await s; }
    else if (k === "mood"){ await moodSetFromSettings(yes); if (on) draw([k, "show"]); }   // premier choix : accord demandé (mood.js)
    else if (k === "flex"){ const s = flexSave(yes ? flexState.goal || FLEX_DEFAULT : 0); draw([k, "show"]); await s; }
    else {
      const pref = homeBlocksPref();
      pref.hidden = pref.hidden.filter(x => x !== k);
      if (!yes) pref.hidden.push(k);
      saveHomeBlocksPref(pref); draw([k, "show"]);
    }
  }
  window.homeEdit = function(yes){
    on = yes;
    document.documentElement.classList.toggle("home-editing", on);
    bar.hidden = !on; btn.hidden = on;
    if (on){ draw(); bar.style.position = "static"; bar.scrollIntoView({ block: "start" }); bar.style.position = ""; bar.querySelector("button").focus({ preventScroll: true }); return; }
    box.querySelectorAll(".he-bar").forEach(b => b.remove());
    applyHomeBlocks(); stepsApply(); moodApply(); flexRender();
    if (stepsOn()) stepsRefresh();
    if (moodOn()) moodRefresh();
    btn.focus({ preventScroll: true });
    showQuickToast(t("Accueil enregistré sur cet appareil"));
  };
  document.addEventListener("keydown", e => { if (on && e.key === "Escape" && !document.querySelector("dialog[open]")) homeEdit(false); });
})();
