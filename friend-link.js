// Lien « ajoute-moi » du QR code ami (chantier 76) : social.html#ami=K7P4-X92M
// Chargé dans le <head> de social.html AVANT vendor/supabase.js, et par login, consent et onboarding, pour que le code
// survive à la connexion ou à l'inscription. Le code est placé après le # : il n'est jamais envoyé à l'hébergeur.
// Ici on ne fait que lire, vérifier et garder le code (24 h au plus) ; aucune demande d'ami n'est envoyée.
(function(){
  const KEY = "calosport-ami-link", MAX_AGE = 24 * 3600 * 1000;
  let memory = null;      // si le stockage du navigateur est bloqué
  let invalid = false;    // lien abîmé ou fabriqué : son texte n'est jamais affiché

  // Forme exacte d'un code ami (schema_v74 : 8 signes, sans 0 O 1 I), rendue « K7P4-X92M » ; sinon null
  window.friendCodeNormalize = function(text){
    const c = String(text == null ? "" : text).slice(0, 60).replace(/[\s-]/g, "").toUpperCase();
    return /^[2-9A-HJ-NP-Z]{8}$/.test(c) ? c.slice(0, 4) + "-" + c.slice(4) : null;
  };

  window.friendLinkForget = function(){
    memory = null;
    try { localStorage.removeItem(KEY); } catch (e){}
  };

  // Code en attente, sans l'oublier
  window.friendLinkPending = function(){
    let v = memory;
    try { v = JSON.parse(localStorage.getItem(KEY)) || memory; } catch (e){}
    if (!v) return null;
    const code = friendCodeNormalize(v.code), age = Date.now() - v.at;
    if (!code || !(age >= -60000 && age < MAX_AGE)){ friendLinkForget(); return null; }
    return code;
  };

  // Lien non valable ouvert à l'instant (vrai une seule fois)
  window.friendLinkInvalid = function(){ const i = invalid; invalid = false; return i; };

  // Page à ouvrir après la connexion, l'accord ou l'inscription : Social s'il y a un code en attente
  window.friendLinkNext = function(page){ return friendLinkPending() ? "social.html" : page; };

  function capture(){
    if (!/^#ami=/i.test(location.hash)) return false;
    let raw = location.hash.slice(5);
    try { raw = decodeURIComponent(raw); } catch (e){ raw = ""; }
    // Retiré de l'adresse tout de suite : recharger ou partager la page ne le rejoue pas
    try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e){}
    const code = friendCodeNormalize(raw);
    friendLinkForget();
    invalid = !code;
    if (code){
      memory = { code, at: Date.now() };
      try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch (e){}
    }
    return true;
  }
  capture();
  // Lien ouvert alors que la page Social est déjà affichée
  window.addEventListener("hashchange", () => { if (capture() && window.friendLinkOpen) window.friendLinkOpen(); });

  // Page de connexion : on dit que le code est gardé
  window.friendLinkNotice = function(el){
    const code = friendLinkPending();
    if (!el || !code) return;
    el.textContent = t("Code ami {x} gardé : connecte-toi ou crée ton compte, et tu verras la personne à ajouter. Si tu utilises déjà Calosport depuis son icône, tu peux aussi y taper ce code dans Social → Amis.", { x: code });
    el.style.display = "";
  };
})();
