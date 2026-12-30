// Mails de conseils et de nouvelles (schema_v91, fonction send-mails) : case facultative, jamais cochée d'avance.
// Case aussi sur login.html (« Créer un compte ») : choix gardé avec le compte (user_metadata.news_mail) et repris à l'inscription, où il reste modifiable.
// Chargé par onboarding.html (#news-card) et settings.html (#news-row). Rien ne s'affiche si la base ne connaît pas ce réglage.
(function(){
  const box = () => document.getElementById("news-mail"), wrap = () => document.getElementById("news-wrap");
  // Affiche la case (dans les Réglages : avec le choix enregistré)
  window.newsMailLoad = async function(){
    if (!box()) return;
    const { data, error } = await supabaseClient.rpc("get_news_mail");
    if (error || !data || typeof data.on !== "boolean") return;
    // Inscription : déjà cochée seulement si la personne l'a cochée en créant son compte (et ne s'est pas désinscrite depuis)
    const asked = wrap().classList.contains("news-row") && !data.stopped_at && currentUser?.user_metadata?.news_mail === true;
    box().checked = data.on || asked; wrap().style.display = "";
  };
  // Réglages : enregistré à l'appui ; en cas d'échec la case revient à sa vraie valeur
  window.newsMailToggle = async function(el){
    el.disabled = true;
    const { error } = await supabaseClient.rpc("set_news_mail", { p_on: el.checked, p_source: "settings" });
    el.disabled = false;
    if (error){ el.checked = !el.checked; appAlert(t("Ton choix n'a pas pu être enregistré. Vérifie ta connexion, puis réessaie.")); }
  };
  // Inscription : envoyé avec le reste, seulement si la case est cochée ; un échec ne bloque pas l'inscription
  window.newsMailSaveNew = async function(){
    if (!box() || !box().checked || wrap().style.display === "none") return;
    try { await supabaseClient.rpc("set_news_mail", { p_on: true, p_source: "onboarding" }); } catch (e){}
  };
})();
