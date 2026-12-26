// « Installer l'appli ? » : petite fenêtre en bas de l'accueil, seulement si Calosport n'est pas installée.
// Android / ordinateur : le navigateur prévient quand l'installation est possible (événement gardé par pwa.js), jamais si
// elle est déjà faite. iPhone : pas d'installation automatique, on montre les gestes à faire.
// « Plus tard » : reproposée après 14 jours, puis 60 jours, puis plus jamais. Toujours possible dans Réglages.
// Attend la fin du tuto et des autres fenêtres. Rien d'enregistré côté serveur.
(function(){
  const KEY = "calosport-install-later", DAY = 86400000, WAITS = [14, 60];
  const T = (s) => (typeof window.t === "function" ? window.t(s) : s);
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { n: 0, at: 0 }; } catch (e) { return { n: 0, at: 0 }; } };
  const allowed = () => { const s = read(); return !s.n || (WAITS[s.n - 1] && Date.now() - s.at > WAITS[s.n - 1] * DAY); };
  const later = () => { try { localStorage.setItem(KEY, JSON.stringify({ n: read().n + 1, at: Date.now() })); } catch (e) {} };
  const possible = () => !pwaIsInstalled() && (!!window.calosportInstallPrompt || pwaIsIos());
  const busy = () => document.querySelector("dialog[open], .more-overlay.open, .quick-overlay.open, .modal-overlay.open, .celebrate-banner") || document.hidden;
  let started = false, box = null;

  async function start(){
    if (started || !possible() || !allowed()) return;
    started = true;
    if (window.tutoFinished) await window.tutoFinished;
    // L'accueil a 6 secondes pour s'afficher et poser ses propres questions ; ensuite on attend que tout soit fermé
    await new Promise(r => setTimeout(r, 6000));
    while (busy()) await new Promise(r => setTimeout(r, 1500));
    if (possible() && allowed()) show();
  }

  function show(){
    const ios = !window.calosportInstallPrompt;
    const st = document.createElement("style");
    st.textContent = `
      #install-pop{ position:fixed; z-index:45; left:12px; right:12px; bottom:calc(84px + env(safe-area-inset-bottom)); max-width:440px; margin:0 auto; padding:16px;
        background:var(--surface); color:var(--text); border:1px solid var(--line); border-radius:22px; box-shadow:0 14px 40px rgba(0,0,0,.28); font-family:'Work Sans',sans-serif; }
      #install-pop .ip-top{ display:flex; gap:12px; align-items:center; }
      #install-pop img{ width:52px; height:52px; border-radius:13px; flex:none; }
      #install-pop b{ display:block; font-size:16px; }
      #install-pop p{ margin:3px 0 0; font-size:13.5px; line-height:1.45; color:var(--text-muted); }
      #install-pop ol{ margin:12px 0 0; padding-left:22px; font-size:14px; line-height:1.7; }
      #install-pop .ip-btns{ display:flex; gap:10px; margin-top:14px; }
      #install-pop button{ flex:1; min-height:46px; border-radius:999px; border:1px solid var(--line); background:none; color:var(--text); font:700 14px 'Work Sans',sans-serif; cursor:pointer; }
      #install-pop button.ok{ background:var(--lime); border-color:var(--lime); color:var(--on-accent); }
      #install-pop button:focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }
      @media (min-width: 769px){ #install-pop{ left:auto; right:24px; bottom:24px; margin:0; width:400px; } }`;
    document.head.appendChild(st);
    box = document.createElement("div");
    box.id = "install-pop"; box.setAttribute("role", "region"); box.setAttribute("aria-label", T("Installer l'application"));
    box.innerHTML = `<div class="ip-top"><img src="calosport-icon-192.png" alt=""><div><b>${T("Installer l'appli ?")}</b><p>${T("Calosport s'ouvre alors d'un geste, en plein écran, depuis ton écran d'accueil.")}</p></div></div>
      ${ios ? `<ol><li>${T("Touche le bouton Partager de Safari")}</li><li>${T("Choisis « Sur l'écran d'accueil »")}</li><li>${T("Touche « Ajouter »")}</li></ol>` : ""}
      <div class="ip-btns"><button type="button" class="no">${T("Plus tard")}</button><button type="button" class="ok">${T(ios ? "J'ai compris" : "Installer")}</button></div>`;
    box.querySelector(".no").onclick = () => { later(); close(); };
    box.querySelector(".ok").onclick = async () => {
      if (ios) { later(); close(); return; }
      const ok = await pwaInstall();
      if (!ok) later();
      close();
    };
    document.body.appendChild(box);
  }
  const close = () => { if (box) box.remove(); box = null; };

  document.addEventListener("calosport-installable", start);
  window.addEventListener("appinstalled", close);
  start();
})();
