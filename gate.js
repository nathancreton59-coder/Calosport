// Entrée de l'appli : décide AVANT le premier affichage si la page peut être montrée.
// Chargé dans le <head> des 11 pages de l'appli, avant les feuilles de style (sur social.html : juste après friend-link.js,
// qui doit d'abord lire le code ami de l'adresse).
//  - pas de session sur cet appareil : on part tout de suite, sans dessiner la page (l'accueil apparaissait un instant) ;
//    l'accueil mène à bienvenue.html, les autres pages à login.html ;
//  - session, mais compte jamais entré jusqu'au bout ici (accord santé ou inscription à finir) : logo sur fond uni jusqu'à la
//    réponse de requireAuth (événement calosport-auth-ready), 8 s au plus ;
//  - sinon : rien, la page s'affiche comme d'habitude (hors ligne compris).
// Simple confort d'affichage : la vraie vérification reste requireAuth() et les règles de la base.
(function(){
  const SESSION = "sb-chudgiyvesnjftggbpyx-auth-token", KNOWN = "calosport-entry-ok";
  const html = document.documentElement;
  let raw = null, uid = null, known = null, closed = null;
  try {
    if (localStorage.getItem("simdb")) return;   // tests : fausse base, sans session enregistrée
    raw = localStorage.getItem(SESSION); known = localStorage.getItem(KNOWN); closed = localStorage.getItem("calosport-session-closed");
  } catch (e){ return; }                         // stockage bloqué : requireAuth décidera

  const cover = document.createElement("style");
  cover.textContent = `html.gate-wait{ background:#141A15; min-height:100%; } html.gate-wait[data-theme="light"]{ background:#EFE9DC; }
    html.gate-wait body{ visibility:hidden; }
    html.gate-wait.gate-logo::after{ content:""; position:fixed; left:50%; top:50%; width:84px; height:84px; margin:-42px 0 0 -42px; background:url("calosport-icon.svg") center/contain no-repeat; }`;
  document.head.appendChild(cover);

  if (!raw){
    if (new URLSearchParams(location.search).has("code")) return;   // retour d'un e-mail : supabase.js lit d'abord le code
    html.classList.add("gate-wait");
    const page = location.pathname.split("/").pop();
    const home = !page || page === "index.html";
    // Session fermée par le serveur : la page de connexion explique pourquoi (offline.js)
    location.replace(home && !closed ? "bienvenue.html" : "login.html");
    return;
  }

  try { const s = JSON.parse(raw); uid = ((s.currentSession || s).user || {}).id || null; } catch (e){}
  const show = () => html.classList.remove("gate-wait", "gate-logo");
  if (!uid || known !== uid){
    html.classList.add("gate-wait", "gate-logo");
    setTimeout(show, 8000);
  }
  document.addEventListener("calosport-auth-ready", () => {
    try { if (uid) localStorage.setItem(KNOWN, uid); } catch (e){}
    show();
  });
})();
