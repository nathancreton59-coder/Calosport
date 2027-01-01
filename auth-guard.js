// Garde d'authentification — à inclure sur toutes les pages protégées
// (index.html, calories.html, sport.html) après config.js

let currentUser = null;
window.userUnits = { weight: "kg", energy: "kcal", distance: "km" };

// Recopie la langue de l'appli dans profiles.lang (le serveur écrit les notifications dans cette langue).
// Une seule fois par compte et par langue (repère localStorage) ; réessayé au prochain chargement si l'envoi échoue.
// setAppLang() recharge la page : la nouvelle langue est donc envoyée tout de suite.
function syncProfileLang(userId) {
  const lang = window.i18nLang === "en" ? "en" : "fr";
  const KEY = "calosport-lang-synced", mark = userId + ":" + lang;
  try { if (localStorage.getItem(KEY) === mark) return; } catch (e) {}
  if (navigator.onLine === false) return;
  supabaseClient.from("profiles").update({ lang }).eq("id", userId)
    .then(({ error }) => { if (!error) { try { localStorage.setItem(KEY, mark); } catch (e) {} } })
    .catch(() => {});
}

async function requireAuth(opts = {}) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) {
    // Lien de l'e-mail ouvert sur un autre appareil : l'adresse est confirmée, il reste à se connecter
    window.location.href = "login.html" + (new URLSearchParams(location.search).has("code") ? "?confirme=1" : "");
    return null;
  }
  currentUser = session.user;
  syncProfileLang(session.user.id);

  // Compte déjà entré ici (accord santé vu, inscription finie, unités connues) : la page part tout de suite,
  // la même vérification se fait pendant ce temps et renvoie vers le bon écran si quelque chose a changé.
  const units = knownUnits(session.user.id);
  if (units && !opts.skipConsentCheck){
    window.userUnits = { ...units };
    checkAccount(session, opts, units).catch(() => {});
    document.dispatchEvent(new Event("calosport-auth-ready"));
    return session.user;
  }
  if (!(await checkAccount(session, opts))) return null;
  document.dispatchEvent(new Event("calosport-auth-ready")); // search.js : compte et unités connus, la page peut ouvrir la cible demandée
  return session.user;
}

// Unités gardées sur l'appareil, seulement si l'accord santé y a déjà été vu ; sinon null
function knownUnits(uid) {
  try {
    if (localStorage.getItem("calosport-consent-ok-" + uid) !== "1") return null;
    const u = JSON.parse(localStorage.getItem("calosport-units-" + uid));
    return u && u.weight && u.energy && u.distance ? u : null;
  } catch (e) { return null; }
}
function rememberUnits(uid) {
  try { localStorage.setItem("calosport-units-" + uid, JSON.stringify(window.userUnits)); } catch (e) {}
}

// Lit le profil, applique ses réglages et vérifie accord santé et inscription. « early » = unités avec lesquelles la page est déjà partie.
async function checkAccount(session, opts, early) {
  // Accord santé lu en même temps que le profil, vérifié plus bas (rien d'autre n'est lu avant)
  const consentRead = opts.skipConsentCheck ? null : supabaseClient
    .from("profiles").select("health_consent_at").eq("id", session.user.id).single().then(r => r);
  const { data: profile } = await supabaseClient
    .from("profiles")
    .select("onboarding_completed, weight_unit, energy_unit, distance_unit, theme_preference, app_mode, tutorial_done_at")
    .eq("id", session.user.id).single();

  if (profile){
    // Tuto déjà vu (tuto.js) : retenu ici, pour ne pas relire le profil à chaque ouverture
    if (profile.tutorial_done_at) try { localStorage.setItem("calosport-tuto-done-" + session.user.id, "1"); } catch (e) {}
    const now = {
      weight: profile.weight_unit || "kg",
      energy: profile.energy_unit || "kcal",
      distance: profile.distance_unit || "km",
    };
    // Unité changée depuis un autre appareil : la page est déjà dessinée avec l'ancienne, on la relit
    const stale = early && JSON.stringify(early) === JSON.stringify(window.userUnits) && JSON.stringify(early) !== JSON.stringify(now);
    window.userUnits = now;
    if (profile.onboarding_completed) rememberUnits(session.user.id);
    if (stale) { location.reload(); return null; }
    applyTheme(profile.theme_preference || "dark");
    // Choix de l'usage (app-mode.js, schema_v67) : la valeur du compte remplace la copie locale
    if (typeof appModeFromProfile === "function") appModeFromProfile(session.user.id, profile.app_mode);
  }

  // Accord explicite sur les données de santé (RGPD) : sans lui, on renvoie vers l'écran d'accord.
  // Lecture impossible (réseau) : on continue seulement si l'accord a déjà été vu sur cet appareil.
  if (!opts.skipConsentCheck){
    const KEY = "calosport-consent-ok-" + session.user.id;
    const { data: consent, error: consentError } = await consentRead;
    let known = false;
    try {
      if (!consentError && consent){
        if (consent.health_consent_at) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY);
      }
      known = localStorage.getItem(KEY) === "1";
    } catch (e) {}
    if (!consentError && consent && !consent.health_consent_at){
      window.location.href = "consent.html";
      return null;
    }
    if (consentError && !known){
      alert("Impossible de vérifier ton accord pour le moment. Vérifie ta connexion puis recharge la page.");
      return null;
    }
  }

  if (!opts.skipOnboardingCheck && profile && !profile.onboarding_completed){
    window.location.href = "onboarding.html";
    return null;
  }
  return session.user;
}

// ---------- préférences d'unités (kg/lb, kcal/kJ, km/mi) ----------
// Les données restent TOUJOURS stockées en kg / kcal / km en base.
// Ces fonctions ne convertissent que ce qui est affiché ou saisi par l'utilisateur.
const KG_TO_LB = 2.2046226218;
const KCAL_TO_KJ = 4.184;
const KM_TO_MI = 0.621371;

function weightUnitLabel(){ return window.userUnits.weight === "lb" ? "lb" : "kg"; }
function energyUnitLabel(){ return window.userUnits.energy === "kj" ? "kJ" : "kcal"; }
function distanceUnitLabel(){ return window.userUnits.distance === "mi" ? "mi" : "km"; }

function kgToDisplayWeight(kg){
  if (kg == null || isNaN(kg)) return kg;
  return window.userUnits.weight === "lb" ? kg * KG_TO_LB : kg;
}
function displayWeightToKg(val){
  if (val == null || isNaN(val)) return val;
  return window.userUnits.weight === "lb" ? val / KG_TO_LB : val;
}
function kcalToDisplayEnergy(kcal){
  if (kcal == null || isNaN(kcal)) return kcal;
  return window.userUnits.energy === "kj" ? kcal * KCAL_TO_KJ : kcal;
}
function displayEnergyToKcal(val){
  if (val == null || isNaN(val)) return val;
  return window.userUnits.energy === "kj" ? val / KCAL_TO_KJ : val;
}
function kmToDisplayDistance(km){
  if (km == null || isNaN(km)) return km;
  return window.userUnits.distance === "mi" ? km * KM_TO_MI : km;
}

// Formatte un poids en kg (valeur brute stockée) dans l'unité choisie par l'utilisateur.
function formatWeight(kg, decimals){
  if (kg == null || isNaN(kg)) return "—";
  const d = decimals != null ? decimals : 1;
  return kgToDisplayWeight(kg).toFixed(d) + " " + weightUnitLabel();
}
// Formatte une énergie en kcal (valeur brute stockée) dans l'unité choisie par l'utilisateur.
function formatEnergy(kcal){
  if (kcal == null || isNaN(kcal)) return "—";
  return Math.round(kcalToDisplayEnergy(kcal)).toLocaleString("fr-FR") + " " + energyUnitLabel();
}

// Réagit si l'utilisateur se déconnecte depuis un autre onglet
supabaseClient.auth.onAuthStateChange((event) => {
  // Déconnexion lancée ici : signOutDevice() finit d'effacer, puis la page appelante part elle-même
  if (event === "SIGNED_OUT" && !window.deviceSigningOut) {
    window.location.href = "login.html";
  }
});

// Enregistrements faits hors ligne pas encore envoyés : on prévient avant de les perdre (false = l'utilisateur renonce)
async function confirmPendingLoss() {
  try {
    const pending = window.offlinePendingCount ? await window.offlinePendingCount() : 0;
    if (pending){
      if (navigator.onLine !== false && window.offlineFlush) await window.offlineFlush();
      const left = await window.offlinePendingCount();
      if (left && !(await appConfirm(`${left} enregistrement(s) fait(s) hors ligne ne sont pas encore envoyés. Si tu te déconnectes maintenant, ils seront perdus.`, { ok: "Me déconnecter quand même", danger: true }))) return false;
    }
  } catch (e) {}
  return confirmCycleLoss();   // dates gardées seulement ici (offline.js)
}

async function logout() {
  if (!(await confirmPendingLoss())) return;
  // Rappels coupés, copies locales effacées, session fermée (offline.js)
  await signOutDevice();
  window.location.href = "bienvenue.html";
}

// Petits utilitaires de dates réutilisés sur plusieurs pages
function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
function endOfToday() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}
function startOfWeek() {
  const d = new Date();
  const day = (d.getDay() + 6) % 7; // lundi = 0
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

// Heure réelle affichée en haut de chaque écran (au lieu d'une heure fixe)
function updateStatusTime() {
  const el = document.getElementById("status-time");
  if (!el) return;
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  el.textContent = `${h}:${m}`;
}
updateStatusTime();
setInterval(updateStatusTime, 15000);

// ---------- XP & niveaux ----------
// Niveau 1 = "Nouveau", puis 10 paliers façon LoL à 3 sous-niveaux chacun (30 niveaux),
// puis "Prestige N" au-delà sans limite.
const XP_TIERS = ["Bois", "Fer", "Bronze", "Argent", "Or", "Platine", "Diamant", "Champion", "Grand Champion", "Olympien"];
const XP_TIER_COLORS = ["#8B5E34", "#8A93A0", "#B5651D", "#B0B7C3", "#E5B93B", "#4FD1C5", "#6FA8FF", "#B794F4", "#FF7A59", "#D4F252"];
const XP_PRESTIGE_COLOR = "#F2D06B";

// XP cumulé nécessaire pour ATTEINDRE le niveau n (n=1 -> 0 XP).
function xpForLevel(n){
  if (n <= 1) return 0;
  return Math.round(100 * Math.pow(n, 1.5));
}

// Déduit le niveau courant à partir de l'XP total cumulé.
function levelFromXp(xp){
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  return level;
}

// Infos d'affichage (nom, couleur, sous-niveau) pour un niveau donné.
function getLevelInfo(level){
  if (level <= 1) return { name: "Nouveau", tier: "nouveau", sub: null, color: "#8A93A0" };
  const idx = level - 2; // 0-based parmi les 30 niveaux à paliers
  if (idx < XP_TIERS.length * 3){
    const tierIdx = Math.floor(idx / 3);
    const sub = (idx % 3) + 1;
    return { name: `${XP_TIERS[tierIdx]} ${sub}`, tier: XP_TIERS[tierIdx], sub, color: XP_TIER_COLORS[tierIdx] };
  }
  const prestige = idx - XP_TIERS.length * 3 + 1;
  return { name: `Prestige ${prestige}`, tier: "prestige", sub: null, color: XP_PRESTIGE_COLOR };
}

// Résumé complet prêt à afficher (niveau courant, progression vers le suivant).
function getXpProgress(xpTotal){
  const level = levelFromXp(xpTotal || 0);
  const currentFloor = xpForLevel(level);
  const nextCeil = xpForLevel(level + 1);
  const info = getLevelInfo(level);
  const nextInfo = getLevelInfo(level + 1);
  return {
    level, xpTotal: xpTotal || 0,
    name: info.name, color: info.color,
    nextName: nextInfo.name,
    xpIntoLevel: (xpTotal || 0) - currentFloor,
    xpForNextLevel: nextCeil - currentFloor,
    pct: Math.max(0, Math.min(100, Math.round(((xpTotal - currentFloor) / (nextCeil - currentFloor)) * 100))),
  };
}

// Attribue de l'XP une seule fois par (source, related_key) — la dédup est gérée
// côté base (contrainte unique), donc un appel en double ici est sans risque.
async function awardXp(source, relatedKey, amount){
  try {
    const { data, error } = await supabaseClient.rpc("award_xp", {
      p_source: source, p_related_key: relatedKey, p_amount: amount
    });
    if (error){ console.error("awardXp", source, error); return false; }
    return !!data;
  } catch (e){
    console.error("awardXp", source, e);
    return false;
  }
}

// ---------- quêtes ----------
// S'appuient entièrement sur les événements déjà enregistrés dans xp_events —
// aucune table supplémentaire nécessaire. "target" = nombre de jours distincts
// (identifiés par related_key) requis dans la période pour valider la quête.
const QUEST_DEFS = [
  { code: "daily_workout", type: "daily", title: "Termine une séance", xp: 20, source: "workout_completed", target: 1 },
  { code: "daily_calorie", type: "daily", title: "Reste dans ton objectif calorique", xp: 15, source: "calorie_goal", target: 1 },
  { code: "daily_water", type: "daily", title: "Bois ton objectif d'eau", xp: 10, source: "water_goal", target: 1 },
  { code: "weekly_3_workouts", type: "weekly", title: "Termine 3 séances", xp: 80, source: "workout_completed", target: 3 },
  { code: "weekly_pr", type: "weekly", title: "Bats un record personnel", xp: 50, source: "personal_record", target: 1 },
  { code: "weekly_5_calorie", type: "weekly", title: "5 jours dans ton objectif calorique", xp: 60, source: "calorie_goal", target: 5 },
  { code: "weekly_5_water", type: "weekly", title: "Bois ton eau 5 jours", xp: 50, source: "water_goal", target: 5 },
];

// Défis de la semaine : 2 défis tirés de cette liste, différents chaque semaine.
// "source" = compté à partir des événements d'XP ; "table" = compté à partir d'une table.
// target / title peuvent dépendre de l'objectif hebdomadaire de séances (g).
const CHALLENGE_POOL = [
  { code: "ch_workouts_plus", title: g => `Dépasse ton objectif : ${g + 1} séances`, xp: 120, source: "workout_completed", target: g => g + 1 },
  { code: "ch_2_pr", title: "Bats 2 records personnels", xp: 90, source: "personal_record", target: 2 },
  { code: "ch_7_water", title: "Atteins ton objectif d'eau 7 jours sur 7", xp: 90, source: "water_goal", target: 7 },
  { code: "ch_7_calorie", title: "7 jours sur 7 dans ton objectif calorique", xp: 100, source: "calorie_goal", target: 7 },
  { code: "ch_weighins", title: "Pèse-toi 2 fois cette semaine", xp: 40, table: "weight_logs", dateCol: "logged_at", target: 2 },
  { code: "ch_meal_days", title: "Enregistre tes repas 6 jours", xp: 70, table: "meals", dateCol: "logged_at", distinctDays: true, target: 6 },
];

function weeklyChallengeDefs(weekKey, workoutGoal){
  const n = CHALLENGE_POOL.length;
  const weekNum = Math.floor(new Date(weekKey + "T12:00:00").getTime() / (7 * 86400000));
  const first = weekNum % n;
  const second = (first + 1 + (Math.floor(weekNum / n) % (n - 1))) % n; // toujours différent du premier
  return [first, second].map(i => {
    const c = CHALLENGE_POOL[i];
    return {
      ...c,
      type: "challenge",
      title: typeof c.title === "function" ? c.title(workoutGoal) : c.title,
      target: typeof c.target === "function" ? c.target(workoutGoal) : c.target,
    };
  });
}

// Date locale au format AAAA-MM-JJ. toISOString() donne la date UTC, qui est
// encore la veille entre minuit et 1 h (2 h en été) en France.
function localISODate(d = new Date()){
  d = d instanceof Date ? d : new Date(d);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// Date (lundi) du début de la semaine en cours, utilisée comme clé de période.
function getWeekKey(){
  const d = new Date();
  const day = (d.getDay() + 6) % 7; // lundi = 0
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return localISODate(d);
}

// Calcule l'état de toutes les quêtes et attribue automatiquement l'XP bonus
// des quêtes qui viennent d'être validées (la contrainte unique de xp_events
// empêche tout doublon même si cette fonction est appelée plusieurs fois).
async function evaluateQuests(){
  const todayStr = localISODate();
  const weekKey = getWeekKey();

  const { data: todayEvents } = await supabaseClient
    .from("xp_events").select("source, related_key")
    .eq("user_id", currentUser.id)
    .gte("created_at", todayStr + "T00:00:00")
    .lte("created_at", todayStr + "T23:59:59.999");

  const { data: weekEvents } = await supabaseClient
    .from("xp_events").select("source, related_key")
    .eq("user_id", currentUser.id)
    .gte("created_at", weekKey + "T00:00:00");

  const results = [];
  for (const q of QUEST_DEFS){
    const periodKey = q.type === "daily" ? todayStr : weekKey;
    const periodEvents = q.type === "daily" ? (todayEvents || []) : (weekEvents || []);
    const matching = periodEvents.filter(e => e.source === q.source);
    const uniqueCount = new Set(matching.map(e => e.related_key)).size;

    const questKey = `${q.code}:${periodKey}`;
    let completed = periodEvents.some(e => e.source === "quest" && e.related_key === questKey);
    if (!completed && uniqueCount >= q.target){
      await awardXp("quest", questKey, q.xp);
      completed = true;
    }
    results.push({ ...q, current: Math.min(uniqueCount, q.target), completed });
  }

  // Défis de la semaine
  try {
    const { data: goalProfile } = await supabaseClient
      .from("profiles").select("weekly_workout_goal").eq("id", currentUser.id).single();
    const workoutGoal = (goalProfile && goalProfile.weekly_workout_goal) || 3;
    for (const c of weeklyChallengeDefs(weekKey, workoutGoal)){
      let count = 0;
      if (c.table){
        const { data: rows } = await supabaseClient
          .from(c.table).select(c.dateCol)
          .eq("user_id", currentUser.id)
          .gte(c.dateCol, weekKey + "T00:00:00");
        const list = rows || [];
        count = c.distinctDays ? new Set(list.map(r => String(r[c.dateCol]).slice(0, 10))).size : list.length;
      } else {
        const matching = (weekEvents || []).filter(e => e.source === c.source);
        count = new Set(matching.map(e => e.related_key)).size;
      }
      const questKey = `${c.code}:${weekKey}`;
      let completed = (weekEvents || []).some(e => e.source === "quest" && e.related_key === questKey);
      if (!completed && count >= c.target){
        await awardXp("quest", questKey, c.xp);
        completed = true;
      }
      results.push({ code: c.code, type: "challenge", title: c.title, xp: c.xp, target: c.target, current: Math.min(count, c.target), completed });
    }
  } catch (e) { /* les défis sont un bonus : ils ne doivent jamais bloquer les quêtes */ }

  return results;
}


// pour appliquer le thème avant l'affichage (évite le flash). Cette fonction,
// appelée après le chargement du profil, applique la préférence réelle et
// met le cache à jour pour la prochaine visite / les autres pages.
function resolveTheme(pref){
  if (pref === "auto"){
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return pref === "light" ? "light" : "dark";
}

function applyTheme(pref){
  const resolved = resolveTheme(pref);
  document.documentElement.setAttribute("data-theme", resolved);
  try {
    localStorage.setItem("calosport-theme-pref", pref);
    localStorage.setItem("calosport-theme-resolved", resolved);
  } catch (e){ /* stockage indisponible, tant pis pour le cache anti-flash */ }
}

async function setThemePreference(pref){
  applyTheme(pref);
  if (currentUser){
    await supabaseClient.from("profiles").update({ theme_preference: pref }).eq("id", currentUser.id);
  }
}

// Si l'OS change de thème en direct et que la préférence est "auto", on suit.
if (window.matchMedia){
  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    const cachedPref = (() => { try { return localStorage.getItem("calosport-theme-pref"); } catch(e){ return null; } })();
    if (cachedPref === "auto") applyTheme("auto");
  });
}

// ---------- blocs de l'accueil (choix et ordre, par appareil) ----------
// Réglés dans Réglages → Accueil ou « Modifier l'accueil » (home-edit.js), appliqués par index.html. Clé localStorage « calosport-home-blocks ».
const HOME_BLOCKS = [
  { key: "reminders", label: "Rappels" },
  { key: "week",      label: "Ta semaine" },
  { key: "coach",     label: "Coach de la semaine" },   // Calosport+ (coach.js), absent tant qu'il n'est pas lancé
  { key: "today",     label: "Aujourd'hui (calories, activité, score)" },
  { key: "workout",   label: "Prochaine séance" },
  { key: "water",     label: "Hydratation" },
  { key: "sleep",     label: "Sommeil" },
  { key: "steps",     label: "Nombre de pas" },   // affiché seulement si la personne l'a choisi (steps.js)
  { key: "mood",      label: "Humeur du jour" },   // affiché seulement si la personne l'a choisi (mood.js)
  { key: "flex",      label: "Souplesse" },        // affiché seulement si la personne a un objectif (flex-goal.js)
];
const HOME_BLOCKS_KEY = "calosport-home-blocks";
function homeBlocksPref(){
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(HOME_BLOCKS_KEY) || "null"); } catch (e) {}
  const plus = typeof plusReady === "function" && plusReady();   // Calosport+ pas lancé : le coach n'existe pas
  const known = HOME_BLOCKS.map(b => b.key).filter(k => k !== "coach" || plus);
  const order = (saved && Array.isArray(saved.order) ? saved.order.filter(k => known.includes(k)) : []);
  for (const k of known) if (!order.includes(k)) order.push(k);   // bloc ajouté plus tard : à la fin
  const hidden = (saved && Array.isArray(saved.hidden) ? saved.hidden.filter(k => known.includes(k)) : []);
  return { order, hidden };
}
function saveHomeBlocksPref(pref){
  try { localStorage.setItem(HOME_BLOCKS_KEY, JSON.stringify(pref)); } catch (e) {}
}
