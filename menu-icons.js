// Icônes au trait des menus (menu « Plus », Réglages, Recherche) : même dessin que la barre du bas, à la place des emojis.
// menuIcon("nom") rend le SVG. Dans une page : <span class="mi" data-mi="nom"></span>, rempli au chargement.
// Le menu « Plus » est rempli tout seul d'après l'adresse de chaque lien (HREF).
// Nouvelle entrée de menu ou nouvelle rubrique de Réglages : lui donner une icône ici.
(function(){
  const P = {
    nutrition: '<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3Zm0 0v7"/>',
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9"/>',
    sport: '<rect x="1.5" y="9" width="2.3" height="6" rx="1"/><rect x="4.3" y="7" width="2" height="10" rx="1"/><path d="M7.3 12h9.4"/><rect x="17.7" y="7" width="2" height="10" rx="1"/><rect x="20.2" y="9" width="2.3" height="6" rx="1"/>',
    social: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>',
    progress: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    recipes: '<path d="M6 13.9A4 4 0 0 1 7.4 6a5 5 0 0 1 9.2 0 4 4 0 0 1 1.4 7.9V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1Z"/><path d="M6 17h12"/>',
    library: '<path d="M12 6.5C10.5 5 8 4.5 3 4.5V18c5 0 7.5.5 9 2 1.5-1.5 4-2 9-2V4.5c-5 0-7.5.5-9 2Z"/><path d="M12 6.5V20"/>',
    settings: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>',
    help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.2 9.3a2.9 2.9 0 0 1 5.6.9c0 1.9-2.8 2.5-2.8 4"/><path d="M12 17.5h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
    target: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.5"/>',
    compass: '<circle cx="12" cy="12" r="9.5"/><path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4Z"/>',
    shield: '<path d="M12 21.5c5-1.7 8-4.7 8-9.5V5.5L12 2.5l-8 3V12c0 4.8 3 7.8 8 9.5Z"/><path d="m9 11.8 2.2 2.2 4-4.2"/>',
    cycle: '<path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1L20.5 8.5"/><path d="M20.5 3.5v5h-5"/>',
    bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9"/><path d="M10 20.5a2.3 2.3 0 0 0 4 0"/>',
    pause: '<circle cx="12" cy="12" r="9.5"/><path d="M10 9v6M14 9v6"/>',
    look: '<circle cx="12" cy="12" r="9.5"/><path d="M12 2.5v19a9.5 9.5 0 0 0 0-19Z" fill="currentColor"/>',
    ruler: '<rect x="1.5" y="8" width="21" height="8.5" rx="2"/><path d="M6 8v3.5M10 8v4.5M14 8v3.5M18 8v4.5"/>',
    drop: '<path d="M12 2.5S5 9.7 5 14.5a7 7 0 0 0 14 0C19 9.7 12 2.5 12 2.5Z"/>',
    plus: '<circle cx="12" cy="12" r="9.5"/><path d="M12 8v8M8 12h8"/>',
    cart: '<path d="M2 3h2.5l2.6 12h11.4l2.5-8.5H5.3"/><circle cx="8.5" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',
    trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0Z"/><path d="M7 5H3.5v1.5A3.5 3.5 0 0 0 7 10M17 5h3.5v1.5A3.5 3.5 0 0 1 17 10M12 14v4M8 21h8M9.5 18h5"/>',
    scale: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7.5 10a6.3 6.3 0 0 1 9 0l-2.5 2.5h-4Z"/>',
    food: '<path d="M12 20.9c1.5 0 2.7 1.1 4 1.1 3 0 6-8 6-12.2A4.9 4.9 0 0 0 17 5c-2.2 0-4 1.4-5 2-1-.6-2.8-2-5-2a4.9 4.9 0 0 0-5 4.8C2 14 5 22 8 22c1.3 0 2.5-1.1 4-1.1Z"/><path d="M10 2c1 .5 2 2 2 5"/>',
    logout: '<path d="M10 3.5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h4"/><path d="m15.5 16.5 4.5-4.5-4.5-4.500M20 12H9.5"/>',
    trash: '<path d="M4 6.5h16M9 6.5V4h6v2.5M6 6.5 7 20.500h10l1-14M10 11v5.500M14 11v5.5"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z"/>',
  };
  const HREF = { "calendar.html": "calendar", "progress.html": "progress", "recettes.html": "recipes", "library.html": "library", "settings.html": "settings", "aide.html": "help" };
  // Icône d'une page de l'appli (résultats de la recherche)
  const PAGE = { "plus.html": "star", "index.html": "home", "calories.html": "nutrition", "sport.html": "sport", "social.html": "social", "objectifs.html": "target", "monthly-report.html": "progress", ...HREF };

  window.menuIcon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.star}</svg>`;
  window.menuIconForPage = (page) => PAGE[page] || "star";

  const st = document.createElement("style");
  st.id = "menu-icons-style";
  st.textContent = `
    .mi{ flex:none; display:grid; place-items:center; width:38px; height:38px; border-radius:12px; background:var(--lime-dim); color:var(--lime); }
    .mi svg{ width:20px; height:20px; }
    .more-grid{ display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; }
    .more-grid .more-item{ flex-direction:column; justify-content:center; gap:8px; min-height:96px; padding:12px 4px; border:1px solid var(--line); border-radius:18px; background:var(--surface); font-size:13px; line-height:1.2; text-align:center; overflow-wrap:anywhere; }
    .more-grid .more-add{ display:none; border-style:dashed; }
    html.mode-sport .more-grid .add-nut, html.mode-nutrition .more-grid .add-sport{ display:flex; }
    .more-grid .more-item:hover{ background:var(--surface-2); }
    .more-plus{ display:flex; align-items:center; justify-content:center; gap:8px; min-height:48px; margin-top:10px; border:1.5px solid color-mix(in srgb, var(--plus) 55%, transparent); border-radius:18px; background:color-mix(in srgb, var(--plus) 8%, var(--surface)); color:var(--text); font-size:14px; font-weight:700; text-decoration:none; }
    .more-plus:focus-visible{ outline:2px solid var(--plus); outline-offset:2px; }
    .more-item.srch-open{ justify-content:flex-start; gap:12px; min-height:50px; margin-bottom:12px; padding:0 18px; border:1px solid var(--line); border-radius:999px; background:var(--surface); color:var(--text-muted); }
    .more-item.srch-open svg{ width:18px; height:18px; color:var(--lime); }
    .more-item:focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }`;
  (document.head || document.documentElement).appendChild(st);

  // Une seule partie affichée (app-mode.js) : proposer l'autre dans le menu « Plus »
  function addPart(){
    const grid = document.querySelector("#more-overlay .more-grid");
    if (!grid || grid.querySelector(".more-add")) return;
    grid.insertAdjacentHTML("beforeend", `<a class="more-item more-add add-nut" href="settings.html#usage"><span class="mi">${menuIcon("nutrition")}</span>Ajouter la nutrition</a>
      <a class="more-item more-add add-sport" href="settings.html#usage"><span class="mi">${menuIcon("sport")}</span>Ajouter le sport</a>`);
  }

  function fill(){
    addPart();
    document.querySelectorAll(".mi[data-mi]:empty").forEach(e => { e.innerHTML = menuIcon(e.dataset.mi); });
    document.querySelectorAll(".more-grid .more-item[href]").forEach(a => {
      const n = HREF[a.getAttribute("href")];
      if (n && !a.querySelector(".mi")) a.insertAdjacentHTML("afterbegin", `<span class="mi">${menuIcon(n)}</span>`);
    });
    // Calosport+ : une ligne sous les tuiles, visible seulement une fois lancé (plus.js)
    document.querySelectorAll(".more-sheet .more-grid").forEach(g => {
      if (window.plusReady && !g.parentNode.querySelector(".more-plus")) g.insertAdjacentHTML("afterend", '<a class="more-plus plus-only" href="plus.html"><span class="plus-mark" aria-hidden="true">✦</span><span translate="no">Calosport+</span></a>');
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fill); else fill();
})();
