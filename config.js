// Configuration Supabase — partagée par toutes les pages
const SUPABASE_URL = "https://chudgiyvesnjftggbpyx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_QDQvVoRo42uwxTvH_vUAFA_0ay9nXqh";

// Client global réutilisé sur toutes les pages
// offlineFetch (offline.js) : copies locales des lectures + file d'attente des écritures sans réseau
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY,
  {
    // Le retour de Google ou d'un e-mail ne contient qu'un code à usage unique, inutilisable depuis un autre appareil
    auth: { flowType: "pkce" },
    ...(window.offlineFetch ? { global: { fetch: window.offlineFetch } } : {}),
  });
if (window.offlineInstall) window.offlineInstall(supabaseClient);

// Règles des mots de passe — identiques à celles réglées dans Supabase
// (Authentication → Sign In / Providers → Email) : 12 caractères minimum, avec au moins
// une minuscule, une majuscule, un chiffre et un symbole. Si on change l'un, changer l'autre.
const PASSWORD_RULES_TEXT = "12 caractères minimum, avec au moins une minuscule, une majuscule, un chiffre et un symbole (par ex. ! ? # @ - _).";
const PASSWORD_SYMBOLS = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";

// Renvoie un message en français si le mot de passe ne respecte pas les règles, sinon null
function passwordProblem(pw){
  const _t = s => (typeof t === "function" ? t(s) : s);   // traduction (i18n.js)
  const missing = [];
  if (!/[a-z]/.test(pw)) missing.push(_t("une minuscule"));
  if (!/[A-Z]/.test(pw)) missing.push(_t("une majuscule"));
  if (!/[0-9]/.test(pw)) missing.push(_t("un chiffre"));
  if (![...pw].some(c => PASSWORD_SYMBOLS.includes(c))) missing.push(_t("un symbole (par ex. ! ? # @ - _)"));
  if (pw.length < 12) return `Ton mot de passe doit faire au moins 12 caractères (il en fait ${pw.length}).` + (missing.length ? ` Il manque aussi ${missing.join(", ")}.` : "");
  if (missing.length) return `Il manque à ton mot de passe : ${missing.join(", ")}.`;
  return null;
}

// Traduit le refus « mot de passe trop faible » renvoyé par Supabase
function passwordErrorMessage(err){
  if (err && (err.code === "weak_password" || err.name === "AuthWeakPasswordError" || /weak/i.test(err.message || ""))){
    return "Mot de passe trop faible : " + PASSWORD_RULES_TEXT;
  }
  const m = (err && err.message) || "";
  if (/sending confirmation e?-?mail/i.test(m)) return "Le mail de confirmation n'a pas pu être envoyé. Réessaie dans quelques minutes.";
  if (/invalid login credentials/i.test(m)) return "E-mail ou mot de passe incorrect.";
  if (/email not confirmed/i.test(m)) return "Ton adresse n'est pas encore confirmée : ouvre le mail que nous t'avons envoyé.";
  if (/rate limit|only request this after/i.test(m)) return "Trop de demandes. Attends quelques minutes puis réessaie.";
  return m || "Une erreur est survenue.";
}
