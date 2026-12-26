// Onglets communs aux pages longues (chantier 86) : Sport, Progression, Nutrition ; cartes et rubriques repliées (aussi Réglages, Objectifs, Accueil).
// Chargé dans le <head>, après les feuilles de style. Aucune liste ici : tout est lu dans le HTML.
//   <div class="page-tabs" role="tablist" aria-label="…">
//     <button type="button" class="ptab" role="tab" data-ptab="corps" id="…" aria-controls="ID-DU-PANNEAU" aria-selected="true">Corps</button> …
//   </div>
//   <div class="ptab-panel" role="tabpanel" id="ID-DU-PANNEAU" aria-labelledby="…"> … </div>   (hidden sur les autres)
// Le premier bouton est l'onglet par défaut. L'onglet ouvert est gardé dans l'adresse (?tab=corps) :
// recharger ou revenir en arrière rouvre le même ; toucher « Sport » dans le menu rouvre le premier.
// Un onglet propre à la nutrition ou au sport porte only-nut / only-sport (app-mode.js) et disparaît avec eux.
//   pageTabShow("corps")   ouvre un onglet
//   pageReveal(élément)    ouvre l'onglet et les blocs repliés (<details>) qui contiennent cet élément
// Carte repliée : <details class="card fold" data-keep="nom"><summary><div>titre…</div></summary>…</details> ;
// ouverte ou fermée par la personne, elle le reste sur cet appareil (localStorage « calosport-open ») ;
// data-visit au lieu de data-keep : seulement pendant la visite.
//   pageFoldOpen("nom")    true si la personne a laissé ouverte cette carte (pour une carte écrite plus tard par un script)
//   événement « calosport-tab » (detail : nom de l'onglet) à chaque ouverture, pour ce qui se mesure à l'écran
(function(){
  const st = document.createElement("style");
  st.id = "page-tabs-style";
  st.textContent = `
    .page-tabs{ display:flex; flex-wrap:wrap; gap:4px; background: var(--surface); border:1px solid var(--line); border-radius:24px; padding:4px; margin:0 0 20px; scroll-margin-top:12px; }
    .ptab{ flex:1 1 auto; min-width:0; min-height:44px; border:none; background:none; color: var(--text-muted); border-radius:20px; padding:8px 10px;
      font:700 13.5px 'Work Sans', sans-serif; cursor:pointer; }
    .ptab[aria-selected="true"]{ background: var(--lime); color: var(--on-accent); }
    .ptab:focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }
    .ptab-panel[hidden]{ display:none !important; }
    .ptab-panel:focus{ outline:none; }
    /* carte repliée : titre et chiffre du moment visibles, le reste au toucher */
    details.fold > summary{ list-style:none; cursor:pointer; display:flex; align-items:center; gap:12px; min-height:44px; margin:-6px 0; border-radius:12px; }
    details.fold > summary::-webkit-details-marker{ display:none; }
    details.fold > summary > :first-child{ flex:1; min-width:0; }
    details.fold > summary::after{ content:""; flex:none; width:8px; height:8px; margin:0 6px 4px; border:solid var(--text-muted); border-width:0 2px 2px 0; transform:rotate(45deg); }
    details.fold[open] > summary::after{ transform:rotate(-135deg); margin-bottom:-4px; }
    details.fold > summary:focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }
    @media (max-width: 600px){ .ptab{ font-size:12.5px; padding:8px 4px; } }
  `;
  document.head.appendChild(st);

  let tabs = [], current = null;
  const panel = (b) => document.getElementById(b.getAttribute("aria-controls"));
  const usable = (b) => !b.hidden && getComputedStyle(b).display !== "none";   // onglet retiré par le choix de l'usage

  function show(name, { user = false } = {}){
    const list = tabs.filter(usable);
    const b = list.find(x => x.dataset.ptab === name) || list[0];
    if (!b) return;
    const changed = current !== b;
    current = b;
    tabs.forEach(x => {
      x.setAttribute("aria-selected", String(x === b));
      x.tabIndex = x === b ? 0 : -1;
      panel(x).hidden = x !== b;
    });
    if (changed) window.dispatchEvent(new CustomEvent("calosport-tab", { detail: b.dataset.ptab }));
    if (!user) return;
    const p = new URLSearchParams(location.search);
    if (b === tabs[0]) p.delete("tab"); else p.set("tab", b.dataset.ptab);
    try { history.replaceState(history.state, "", location.pathname + (p.toString() ? "?" + p : "")); } catch (e) {}
    // Retour en haut du contenu, sans bouger si la barre d'onglets est déjà visible
    const bar = b.parentElement;
    if (changed && bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ block: "start", behavior: "instant" });
  }

  window.pageTabShow = (name) => { if (setup()) show(name, { user: true }); };
  window.pageTabCurrent = () => current ? current.dataset.ptab : null;

  window.pageReveal = function(el){
    if (!el) return;
    foldsInit();   // une cible peut être demandée avant la fin du chargement de la page
    if (setup()){
      const p = el.closest(".ptab-panel"), b = p && tabs.find(x => panel(x) === p);
      if (b && p.hidden) show(b.dataset.ptab, { user: true });
    }
    // Bloc de l'accueil : sa carte repliée est dedans
    if (el.closest("[data-block]")) el.querySelectorAll("details.fold").forEach(d => { d.open = true; });
    for (let d = el.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
  };

  function onKey(e){
    const list = tabs.filter(usable), i = list.indexOf(current);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const b = list[(to + list.length) % list.length];
    show(b.dataset.ptab, { user: true });
    b.focus();
  }

  // Ancre de l'adresse (progress.html#photos, calories.html#prepared-section…) : l'onglet qui la contient s'ouvre
  function fromHash(scroll){
    if (!/^#[\w-]+$/.test(location.hash)) return;
    const el = document.getElementById(location.hash.slice(1));
    if (!el) return;
    const wanted = location.hash;
    window.pageReveal(el);
    if (location.hash !== wanted) try { history.replaceState(history.state, "", location.pathname + location.search + wanted); } catch (e) {}
    if (scroll) el.scrollIntoView({ block: "start" });
  }

  // Cartes repliées : data-keep = choix gardé sur l'appareil ; data-visit = seulement pendant la visite (rechargement, retour)
  const STORES = [["keep", "calosport-open", () => localStorage], ["visit", "calosport-open-visit", () => sessionStorage]];
  const readOpen = ([, key, store]) => { try { return JSON.parse(store().getItem(key) || "{}") || {}; } catch (e) { return {}; } };
  let foldsDone = false;
  window.pageFoldOpen = (name) => !!readOpen(STORES[0])[name];
  function foldsInit(){
    if (foldsDone) return;
    foldsDone = true;
    for (const s of STORES){
      const saved = readOpen(s);
      document.querySelectorAll(`details[data-${s[0]}]`).forEach(d => { if (d.dataset[s[0]] in saved) d.open = !!saved[d.dataset[s[0]]]; });
    }
    const save = (s, d, open) => {
      const o = readOpen(s);
      o[d.dataset[s[0]]] = open ? 1 : 0;
      try { s[2]().setItem(s[1], JSON.stringify(o)); } catch (err) {}
    };
    // Sur l'appareil : seulement un appui de la personne (le clic n'a pas encore basculé la carte)
    document.addEventListener("click", e => {
      const sum = e.target.closest("summary"), d = sum && sum.parentElement;
      if (d && d.dataset.keep) save(STORES[0], d, !d.open);
    });
    // Pendant la visite : aussi une rubrique ouverte par la recherche ou un lien (« toggle » ne remonte pas : écoute en capture)
    document.addEventListener("toggle", e => { if (e.target.dataset && e.target.dataset.visit) save(STORES[1], e.target, e.target.open); }, true);
  }

  function setup(){
    if (tabs.length) return true;
    const bar = document.querySelector(".page-tabs");
    if (!bar) return false;
    tabs = [...bar.querySelectorAll(".ptab")];
    bar.addEventListener("click", e => { const b = e.target.closest(".ptab"); if (b) show(b.dataset.ptab, { user: true }); });
    bar.addEventListener("keydown", onKey);
    show(new URLSearchParams(location.search).get("tab"));
    return true;
  }
  function start(){ setup(); foldsInit(); fromHash(false); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.addEventListener("hashchange", () => fromHash(true));
  // Usage lu dans le compte (auth-guard.js) : l'onglet ouvert a pu disparaître
  document.addEventListener("calosport-auth-ready", () => { if (tabs.length && !usable(current)) show(null); });
})();
