// Menu de gauche (ordinateur) repliable : seulement les icônes, ou en entier.
// Choix propre à l'appareil, gardé d'une page à l'autre : localStorage « calosport-side-menu » = "mini" (rien = en entier).
// Chargé dans le <head> juste après display-prefs.js : la bonne largeur est posée avant le premier affichage.
// Replié, le texte de chaque lien reste lu par les lecteurs d'écran et s'affiche en étiquette au survol ou au clavier.
// Sur téléphone le menu de gauche n'existe pas (barre du bas) : rien ne change.
(function(){
  const KEY = "calosport-side-menu", html = document.documentElement;
  const read = () => { try { return localStorage.getItem(KEY) === "mini"; } catch (e) { return false; } };
  const apply = (mini) => {
    html.classList.toggle("side-mini", mini);
    const b = document.querySelector(".side-toggle");
    if (b){ b.setAttribute("aria-expanded", String(!mini)); b.setAttribute("aria-label", t(mini ? "Déplier le menu" : "Replier le menu")); b.dataset.tip = b.getAttribute("aria-label"); }
  };
  apply(read());

  const TIP = (sel) => sel.map(s => `${s}:hover::after, ${s}:focus-visible::after`).join(",");
  const st = document.createElement("style");
  st.id = "side-menu-style";
  st.textContent = `
    .sidebar{ z-index:5; }
    .side-toggle{ position:absolute; top:39px; right:-14px; width:28px; height:28px; padding:0; border-radius:50%; border:1px solid var(--line); background:var(--surface); color:var(--text-muted); display:grid; place-items:center; cursor:pointer; }
    .side-toggle::before{ content:""; position:absolute; inset:-9px; border-radius:50%; }
    .side-toggle:hover{ color:var(--text); background:var(--surface-2); }
    .side-toggle:focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }
    .side-toggle svg{ width:14px; height:14px; }
    html.side-mini .side-toggle svg{ transform:rotate(180deg); }
    html.side-mini .sidebar{ width:76px; padding-left:14px; padding-right:14px; }
    html.side-mini .main-inner{ margin-left:auto; margin-right:auto; }
    html.side-mini .sidebar-brand{ padding-left:0; padding-right:0; justify-content:center; }
    html.side-mini .brand-name, html.side-mini .sidebar-link .dot{ display:none; }
    html.side-mini .sidebar-link, html.side-mini .sidebar-logout{ position:relative; justify-content:center; gap:0; min-height:44px; padding:0; font-size:0; }
    html.side-mini .sidebar-link svg{ width:20px; height:20px; }
    html.side-mini .sidebar-logout svg{ width:18px; height:18px; }
    html.side-mini .sidebar-link:hover{ background:var(--surface); color:var(--text); }
    ${TIP(["html.side-mini .sidebar-link", "html.side-mini .sidebar-logout", ".side-toggle"])}{
      content:attr(data-tip); content:attr(data-tip) / ""; position:absolute; left:calc(100% + 10px); top:50%; transform:translateY(-50%); z-index:6; pointer-events:none;
      padding:7px 11px; border-radius:10px; background:var(--text); color:var(--bg); font-family:'Work Sans', sans-serif; font-size:12.5px; font-weight:600; line-height:1.2; white-space:nowrap; }
    @media (max-height: 700px){
      html.side-mini .sidebar{ padding-top:14px; padding-bottom:10px; }
      html.side-mini .side-toggle{ top:25px; }
      html.side-mini .sidebar-brand{ padding-bottom:10px; }
      html.side-mini .sidebar-nav{ gap:0; }
      html.side-mini .sidebar-footer{ padding-top:4px; }
    }
    @media print{ .side-toggle{ display:none; } }`;
  document.head.appendChild(st);

  function start(){
    const side = document.querySelector(".sidebar");
    if (!side) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "side-toggle";
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>`;
    b.onclick = () => { const mini = !read(); try { mini ? localStorage.setItem(KEY, "mini") : localStorage.removeItem(KEY); } catch (e) {} apply(mini); };
    side.prepend(b);
    apply(read());
    // Étiquette = le texte du lien au moment du survol (français ou anglais, « Rechercher » ajouté après coup compris)
    const tip = (e) => { const a = e.target.closest && e.target.closest(".sidebar-link, .sidebar-logout"); if (a) a.dataset.tip = a.textContent.trim(); };
    side.addEventListener("pointerover", tip); side.addEventListener("focusin", tip);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.addEventListener("storage", (e) => { if (e.key === KEY) apply(read()); });   // autre onglet ouvert
})();
