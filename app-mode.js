// Choix de l'usage (chantier 46) : « Les deux » (both), « Compteur de calories » (nutrition) ou « Carnet de sport » (sport).
// Enregistré dans profiles.app_mode (schema_v67) et copié dans localStorage « calosport-app-mode »
// pour l'affichage immédiat (avant la réponse du serveur) et hors ligne.
// Chargé dans le <head> de chaque page, juste après i18n-en.js : pose la classe html.mode-sport / html.mode-nutrition
// avant l'affichage, et masque (sans rien supprimer) les liens et blocs de la partie non utilisée.
// Dans le HTML : classe « only-nut » = seulement si la nutrition est utilisée, « only-sport » = seulement si le sport l'est.
// Dans le JS : appModeHas("nutrition") / appModeHas("sport").
// Les pages restent accessibles par leur adresse ; repasser à « Les deux » remet tout.
(function(){
  const KEY = "calosport-app-mode";
  const MODES = ["both", "nutrition", "sport"];

  function read(){
    try { const v = localStorage.getItem(KEY); return MODES.includes(v) ? v : "both"; } catch (e) { return "both"; }
  }
  function apply(m){
    const h = document.documentElement;
    h.classList.toggle("mode-sport", m === "sport");
    h.classList.toggle("mode-nutrition", m === "nutrition");
  }

  window.appMode = read;
  // part = "nutrition" ou "sport" : cette partie est-elle utilisée ?
  window.appModeHas = (part) => { const m = read(); return m === "both" || m === part; };
  // Copie locale (appelée par auth-guard.js avec la valeur du profil)
  window.appModeStore = function(m){
    if (!MODES.includes(m)) m = "both";
    try { localStorage.setItem(KEY, m); } catch (e) {}
    apply(m);
    return m;
  };
  // Changement pas encore envoyé (hors ligne) : { id, m } dans « calosport-app-mode-pending »
  const PENDING = "calosport-app-mode-pending";
  const getPending = () => { try { return JSON.parse(localStorage.getItem(PENDING) || "null"); } catch (e) { return null; } };
  const setPending = (v) => { try { v ? localStorage.setItem(PENDING, JSON.stringify(v)) : localStorage.removeItem(PENDING); } catch (e) {} };
  async function send(id, m){
    try {
      const { error } = await supabaseClient.from("profiles").update({ app_mode: m }).eq("id", id);
      if (!error){ setPending(null); return true; }
    } catch (e) {}
    setPending({ id, m });
    return false;
  }

  // Changement par la personne (onboarding, Réglages) : copie locale + profil (renvoyé plus tard si hors ligne)
  window.setAppMode = async function(m){
    m = window.appModeStore(m);
    if (typeof supabaseClient === "undefined" || typeof currentUser === "undefined" || !currentUser) return true;
    return send(currentUser.id, m);
  };

  // Valeur lue dans le profil (auth-guard.js) : elle remplace la copie locale,
  // sauf si un changement fait hors ligne sur ce compte attend encore d'être envoyé.
  window.appModeFromProfile = function(userId, value){
    const p = getPending();
    if (p && p.id === userId){
      window.appModeStore(p.m);
      if (navigator.onLine !== false && value !== p.m) send(userId, p.m);
      else if (value === p.m) setPending(null);
      return;
    }
    if (value) window.appModeStore(value);
  };

  apply(read());

  const st = document.createElement("style");
  st.id = "app-mode-style";
  st.textContent = `
    html.mode-sport .only-nut, html.mode-nutrition .only-sport{ display:none !important; }
    html.mode-sport .sidebar-link.cal, html.mode-sport .sidebar-link.recettes,
    html.mode-sport .bn-item[href="calories.html"], html.mode-sport .more-item[href="recettes.html"]{ display:none !important; }
    html.mode-nutrition .sidebar-link.sport, html.mode-nutrition .sidebar-link.calendar,
    html.mode-nutrition .bn-item[href="sport.html"], html.mode-nutrition .more-item[href="calendar.html"]{ display:none !important; }
    html.mode-sport .home-block[data-block="workout"]{ grid-column: 1 / -1; }
  `;
  (document.head || document.documentElement).appendChild(st);
})();
