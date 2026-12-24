// Liens reçus par e-mail (chantier 30), chargé dans le <head> AVANT vendor/supabase.js par :
//   - mot-de-passe.html#jeton=…        → choisir un nouveau mot de passe
//   - login.html#confirmation=…        → valider son adresse (modèle docs/emails/confirmation-inscription-v2.html)
//
// Le jeton est placé après le # : il n'est jamais envoyé à l'hébergeur du site. Il est retiré de l'adresse tout de suite,
// gardé seulement en mémoire (jamais en localStorage, jamais dans un journal), et n'est présenté au serveur que lorsque
// la personne appuie sur un bouton : les robots de messagerie qui ouvrent les liens ne l'usent donc pas.
(function(){
  const RESET_PAGE = /\/mot-de-passe(\.html)?$/.test(location.pathname);
  const CARRY = "calosport-email-saisi";
  let link = null;   // { kind: "jeton" | "confirmation", token } ; token null = lien abîmé ou d'un autre modèle

  function capture(){
    const m = /^#(jeton|confirmation)=(.*)$/.exec(location.hash);
    const mine = m && (m[1] === "jeton") === RESET_PAGE;
    if (mine) link = { kind: m[1], token: /^[A-Za-z0-9_-]{16,200}$/.test(m[2]) ? m[2] : null };
    // Autre modèle de mail (?code=…, #access_token=…, erreur) : jamais utilisé ici, donc jamais de session ouverte
    else if (RESET_PAGE && /[?&#](code|access_token|error|error_code|token_hash)=/.test(location.search + location.hash)) link = { kind: "jeton", token: null };
    else return false;
    try { history.replaceState(null, "", location.pathname + (RESET_PAGE ? "" : location.search)); } catch (e){}
    return true;
  }
  capture();
  // Lien ouvert alors que la page est déjà affichée
  window.addEventListener("hashchange", () => { if (capture() && window.emailLinkOpen) window.emailLinkOpen(); });

  // Lien en attente (null s'il n'y en a pas), et oubli une fois utilisé
  window.emailLink = () => link;
  window.emailLinkForget = () => { link = null; };

  // Client Supabase à part, tout en mémoire : la session ouverte par le lien n'est jamais enregistrée, aucune autre page
  // ni aucun autre onglet ne peut s'en servir, et elle disparaît en quittant la page. Sans offline.js : rien n'est mis en file.
  let isolated = null;
  window.emailLinkClient = function(){
    return isolated || (isolated = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { flowType: "pkce", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "calosport-lien-mail" },
    }));
  };

  // Pourquoi le serveur n'a pas répondu oui : tout sauf « refus » = le lien reste bon, on peut réessayer
  // (supabase-js nomme AuthRetryableFetchError une coupure, sans statut, comme une panne 5xx : seul le statut les distingue)
  window.emailLinkErrorKind = function(err){
    if (navigator.onLine === false || !err || !err.status) return "reseau";
    if (err.status === 429) return "trop";
    return err.status >= 500 ? "panne" : "refus";
  };

  // Adresse déjà tapée, passée d'une page à l'autre (lue une seule fois)
  window.emailCarry = (email) => { try { if (email) sessionStorage.setItem(CARRY, email); } catch (e){} };
  window.emailCarryTake = () => { try { const v = sessionStorage.getItem(CARRY) || ""; sessionStorage.removeItem(CARRY); return v; } catch (e){ return ""; } };
})();
