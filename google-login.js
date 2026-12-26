// Connexion avec Google au nom de calosport.fr (chargé dans le <head> de login.html AVANT vendor/supabase.js).
// Google affiche l'adresse vers laquelle il renvoie la personne : on lui demande donc de revenir sur notre page, et non
// chez Supabase. Aucun script de Google n'est chargé. Google renvoie une preuve d'identité (id_token) après le #, donc jamais
// envoyée à l'hébergeur ; elle est retirée de l'adresse tout de suite, puis vérifiée par Supabase (signInWithIdToken).
//   - state : le retour doit correspondre à une demande faite ici (sinon n'importe qui pourrait fabriquer un lien)
//   - nonce : Google reçoit son empreinte, Supabase l'original : une preuve volée ne peut pas être réutilisée
// Google Cloud → Clients → URI de redirection autorisés : https://calosport.fr/login.html
(function(){
  const CLIENT_ID = "587681468908-a3tujkqp587c79papvbkrmkje400rtkq.apps.googleusercontent.com";   // identifiant public ; vide = ancien passage par Supabase
  const SITE = "https://calosport.fr", KEY = "calosport-google", MAX_AGE = 10 * 60 * 1000;
  let back = null;   // retour de Google : { token, nonce } ; token null = retour refusé

  const hex = (bytes) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
  const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));

  (function capture(){
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.has("id_token")) return;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e){}
    let asked = null;
    try { asked = JSON.parse(localStorage.getItem(KEY)); localStorage.removeItem(KEY); } catch (e){}   // une seule utilisation
    const age = asked ? Date.now() - asked.at : -1;
    const ok = asked && asked.state && asked.state === p.get("state") && age >= 0 && age < MAX_AGE;
    back = { token: ok ? p.get("id_token") : null, nonce: ok ? asked.nonce : null };
  })();

  window.googleLoginReady = () => !!CLIENT_ID && location.origin === SITE;
  window.googleLoginBack = () => back;

  // Part vers Google
  window.googleLoginStart = async function(){
    const nonce = random(), state = random();
    const hashed = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce)));
    localStorage.setItem(KEY, JSON.stringify({ nonce, state, at: Date.now() }));
    location.href = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
      client_id: CLIENT_ID, redirect_uri: SITE + "/login.html", response_type: "id_token",
      scope: "openid email profile", state, nonce: hashed,
    });
  };

  // Au retour : ouvre la session. Renvoie true si c'est fait.
  window.googleLoginFinish = async function(){
    const b = back; back = null;
    if (!b || !b.token) return false;
    try {
      const { error } = await supabaseClient.auth.signInWithIdToken({ provider: "google", token: b.token, nonce: b.nonce });
      return !error;
    } catch (e){ return false; }
  };
})();
