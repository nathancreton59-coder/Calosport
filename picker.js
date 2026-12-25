// Listes de choix de Calosport : remplace le menu du téléphone pour tous les <select> de l'application.
// Le <select> reste dans la page (valeur, onchange, options) : seul son affichage change, il n'y a rien à faire ailleurs.
// Un appui ouvre une fenêtre aux couleurs de l'appli, avec une recherche quand la liste est longue.
(function(){
  const SEARCH_FROM = 12; // nombre de choix à partir duquel on affiche la recherche
  const tr = s => window.t ? window.t(s) : s;
  const norm = s => String(s || "").toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  let ov = null, sel = null;

  const css = document.createElement("style");
  css.textContent = `
  select{ pointer-events: none; }
  .pk-overlay{ position:fixed; inset:0; z-index:8000; background: var(--overlay, rgba(10,14,11,.7)); display:flex; align-items:flex-end; justify-content:center; }
  .pk-sheet{ width:100%; max-width:480px; max-height:78%; display:flex; flex-direction:column; background: var(--bg); color: var(--text); border:1px solid var(--line); border-bottom:0;
    border-radius:24px 24px 0 0; padding:18px 14px calc(12px + env(safe-area-inset-bottom, 0px)); font-family:'Work Sans', sans-serif; }
  @media (min-width:700px){ .pk-overlay{ align-items:center; } .pk-sheet{ border-radius:24px; border-bottom:1px solid var(--line); padding-bottom:18px; } }
  .pk-head{ display:flex; align-items:center; justify-content:space-between; gap:12px; padding:0 6px 10px; }
  .pk-title{ font-family:'Fraunces'; font-weight:700; font-size:18px; line-height:1.25; min-width:0; }
  .pk-close{ flex:none; width:44px; height:44px; border-radius:50%; border:1px solid var(--line); background: var(--surface); color: var(--text); font-size:16px; cursor:pointer; }
  .pk-search{ flex:none; width:100%; min-height:46px; margin-bottom:10px; padding:0 14px; box-sizing:border-box; border-radius:14px; border:1px solid var(--line); background: var(--surface); color: var(--text); font:16px 'Work Sans'; }
  .pk-list{ overflow-y:auto; overscroll-behavior:contain; min-height:0; }
  .pk-group{ font-size:12.5px; font-weight:600; color: var(--text-muted); padding:12px 8px 6px; }
  .pk-opt{ display:flex; align-items:center; justify-content:space-between; gap:12px; width:100%; min-height:50px; margin-bottom:6px; padding:10px 14px; box-sizing:border-box; text-align:left;
    border-radius:14px; border:1px solid var(--line); background: var(--surface); color: var(--text); font:600 14.5px/1.35 'Work Sans'; cursor:pointer; overflow-wrap:anywhere; }
  .pk-opt[aria-selected="true"]{ background: var(--lime-dim); border-color: var(--lime); }
  .pk-opt[aria-selected="true"]::after{ content:"✓"; color: var(--lime); font-weight:700; }
  .pk-opt:disabled{ opacity:.45; cursor:default; }
  .pk-none{ padding:18px 8px; color: var(--text-muted); font-size:14px; }
  .pk-opt:focus-visible, .pk-close:focus-visible, .pk-search:focus-visible{ outline:2px solid var(--lime); outline-offset:-2px; }`;
  document.head.appendChild(css);

  const mk = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text != null) e.textContent = text; return e; };

  function titleOf(s){
    const lab = s.labels && s.labels[0];
    const near = s.closest(".modal-field, .field");
    const own = lab ? [...lab.childNodes].filter(n => !n.contains(s)).map(n => n.textContent).join(" ").trim() : "";
    const field = near && near.querySelector("label");
    const row = s.closest(".settings-row"), rowLab = row && row.querySelector(".settings-row-label");
    return s.getAttribute("aria-label") || own || (field && field.textContent.trim()) || (rowLab && rowLab.textContent.trim()) || tr("Choisir");
  }

  function close(){
    if (!ov) return;
    const back = sel;
    ov.remove(); ov = sel = null;
    if (back && back.isConnected) back.focus({ preventScroll: true });
  }
  function choose(value){
    const s = sel;
    close();
    if (!s || s.value === value) return;
    s.value = value;
    s.dispatchEvent(new Event("input", { bubbles: true }));
    s.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function draw(list, query){
    list.textContent = "";
    const words = norm(query).split(/\s+/).filter(Boolean);
    let group = null, count = 0;
    for (const o of sel.options){
      if (o.hidden) continue;
      const text = o.textContent.trim();
      if (words.length && !words.every(w => norm(text).includes(w))) continue;
      const g = o.parentElement.tagName === "OPTGROUP" ? o.parentElement.label : "";
      if (g && g !== group) list.appendChild(mk("div", "pk-group", g));
      group = g; count++;
      const b = mk("button", "pk-opt");
      b.type = "button"; b.disabled = o.disabled || (o.parentElement.disabled === true);
      b.setAttribute("role", "option"); b.setAttribute("aria-selected", String(o.selected));
      b.appendChild(mk("span", "", text));
      b.addEventListener("click", () => choose(o.value));
      list.appendChild(b);
    }
    if (!count) list.appendChild(mk("div", "pk-none", tr("Aucun résultat")));
  }

  function open(s){
    if (ov || s.disabled || !s.options.length) return;
    sel = s;
    ov = mk("div", "pk-overlay"); ov.setAttribute("translate", "no"); // textes déjà traduits dans la page
    const sheet = mk("div", "pk-sheet"), head = mk("div", "pk-head"), list = mk("div", "pk-list");
    const title = titleOf(s);
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", title);
    list.setAttribute("role", "listbox"); list.setAttribute("aria-label", title);
    const x = mk("button", "pk-close", "✕"); x.type = "button"; x.setAttribute("aria-label", tr("Fermer")); x.addEventListener("click", close);
    head.append(mk("div", "pk-title", title), x); sheet.appendChild(head);
    if (s.options.length >= SEARCH_FROM){
      const q = mk("input", "pk-search"); q.type = "search"; q.placeholder = tr("Rechercher"); q.setAttribute("aria-label", tr("Rechercher"));
      q.addEventListener("input", () => { draw(list, q.value); list.scrollTop = 0; });
      sheet.appendChild(q);
    }
    draw(list, ""); sheet.appendChild(list); ov.appendChild(sheet);
    ov.addEventListener("click", e => { e.stopPropagation(); if (e.target === ov) close(); });
    document.body.appendChild(ov);
    const cur = list.querySelector('[aria-selected="true"]');
    if (cur) list.scrollTop = cur.offsetTop - list.offsetTop - list.clientHeight / 2 + cur.offsetHeight / 2;
    (cur || x).focus({ preventScroll: true });
  }

  // Les <select> ne reçoivent plus l'appui (pointer-events) : c'est leur parent qui le reçoit, on retrouve la liste par sa position.
  document.addEventListener("click", e => {
    if (ov || !(e.target instanceof Element)) return;
    let s = e.target.closest("select");
    if (!s) s = [...e.target.querySelectorAll("select")].find(x => {
      const r = x.getBoundingClientRect();
      return r.width && getComputedStyle(x).visibility !== "hidden" && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    });
    if (!s) return;
    e.preventDefault(); e.stopPropagation();
    open(s);
  }, true);

  document.addEventListener("keydown", e => {
    if (ov){
      if (e.key === "Escape"){ e.preventDefault(); e.stopPropagation(); close(); return; }
      const items = [...ov.querySelectorAll("button:not(:disabled), input")], i = items.indexOf(document.activeElement);
      if (e.key === "Tab" || e.key === "ArrowDown" || e.key === "ArrowUp"){
        e.preventDefault(); e.stopPropagation();
        const d = e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey) ? -1 : 1;
        items[(i + d + items.length) % items.length].focus();
      }
      return;
    }
    if (e.target instanceof HTMLSelectElement && ["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)){ e.preventDefault(); open(e.target); }
  }, true);
})();
