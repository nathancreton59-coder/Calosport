// Calosport — « Me déconnecter partout » (chantier 83, chargé par settings.html après auth-guard.js et pwa.js).
//
// Deux choix : « others » = mes autres appareils (je reste connecté ici), « all » = tous, celui-ci compris.
// Le serveur ferme les sessions tout de suite, mais l'autorisation déjà donnée à un appareil (jeton d'accès) reste
// valable jusqu'à son expiration : sa durée est lue dans la session (expires_in, 1 h par défaut) et affichée.
// Sur l'autre appareil, c'est offline.js (checkSessionRefused) qui efface les copies quand le serveur refuse la session.
// Aucune liste d'appareils, rien de nouveau n'est enregistré.

const SO_OFFLINE = "Pas de connexion internet : impossible de déconnecter tes autres appareils. Réessaie dès que tu as du réseau.";

async function openSignoutAll(){
  soTips(currentUser);
  const { data } = await supabaseClient.auth.getSession();
  const sec = Number(data && data.session && data.session.expires_in) || 3600;
  document.getElementById("so-delay").textContent = t("L'accès à ton compte s'y coupe au plus tard {n} minutes après, pas tout de suite.", { n: Math.ceil(sec / 60) });
  openModal("signout-all-overlay");
  if (navigator.onLine === false) return;
  const { data: fresh } = await supabaseClient.auth.getUser();   // un mot de passe a pu être ajouté depuis la connexion
  if (fresh && fresh.user) soTips(fresh.user);
}
// Conseils selon la façon de se connecter ; si on ne la connaît pas, on montre les deux
function soTips(user){
  const p = ((user && user.identities) || []).map(i => i.provider);
  const show = (id, on) => { document.getElementById(id).style.display = on ? "" : "none"; };
  show("so-tip-password", !p.length || p.includes("email"));
  show("so-password-btn", !p.length || p.includes("email"));
  show("so-tip-google", !p.length || p.includes("google"));
}

// Ferme les autres sessions. auth.signOut({ scope: "others" }) cache les refus 401 / 403 / 404 du serveur :
// on passe par l'appel direct pour ne jamais annoncer une déconnexion qui n'a pas eu lieu.
async function soCloseOthers(){
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("session");
  const res = await supabaseClient.auth.admin.signOut(data.session.access_token, "others");
  if (res.error) throw res.error;
}
// Coupe les rappels des autres appareils (mes abonnements seulement) ; celui de cet appareil est gardé
async function soDropOtherPush(){
  const here = await pushCurrentSubscription();
  let q = supabaseClient.from("push_subscriptions").delete().eq("user_id", currentUser.id);
  if (here) q = q.neq("endpoint", here.endpoint);
  const { error } = await q;
  if (error) throw error;
}

let soBusy = false;
async function signoutAll(which){
  if (soBusy || !currentUser) return;
  if (navigator.onLine === false){ appAlert(SO_OFFLINE); return; }
  const all = which === "all";
  if (!(await appConfirm(all
    ? "Déconnecter tous tes appareils, celui-ci compris ? Il faudra te reconnecter partout."
    : "Déconnecter tous tes autres appareils ? Tu restes connecté ici.", { ok: all ? "Tout déconnecter" : "Déconnecter", danger: true }))) return;
  const btns = [document.getElementById("so-others"), document.getElementById("so-all")];
  soBusy = true; btns.forEach(b => { b.disabled = true; });
  try {
    if (all && !(await confirmPendingLoss())) return;
    try { await soCloseOthers(); }
    catch (e){
      appAlert(navigator.onLine === false || (e && e.name === "AuthRetryableFetchError" && !e.status) ? SO_OFFLINE
        : "Tes appareils n'ont pas pu être déconnectés. Réessaie dans un moment, ou déconnecte-toi puis reconnecte-toi ici avant de recommencer.");
      return;
    }
    try { await soDropOtherPush(); }
    catch (e){ appAlert("Tes autres appareils sont déconnectés, mais leurs rappels n'ont pas pu être coupés. Recommence dans un moment."); return; }
    if (all){
      await signOutDevice();
      window.location.href = "bienvenue.html";
      return;
    }
    closeModal("signout-all-overlay");
    const pw = document.getElementById("so-tip-password").style.display !== "none";
    appAlert(pw ? "C'est fait : tes autres appareils sont déconnectés et leurs rappels sont coupés. Pense à changer ton mot de passe."
      : "C'est fait : tes autres appareils sont déconnectés et leurs rappels sont coupés. Pense à sécuriser ton compte Google.");
  } finally { soBusy = false; btns.forEach(b => { b.disabled = false; }); }
}
