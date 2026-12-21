// Protège un texte avant de l'insérer dans du HTML (noms saisis par l'utilisateur ou ses amis).
function escHtml(s){
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Couleur du thème en cours (variables CSS du style Nature), pour les graphiques et dessins en JS.
function themeColor(name){
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim();
    if (v) return v;
  } catch(e){}
  return { lime: "#2F5A3E", volt: "#2E4A62", flame: "#8C4A2F", grape: "#6B4E7A", text: "#20291F", "text-muted": "#555D4E", bg: "#EFE9DC", surface: "#F8F4EB", line: "#DDD3BF", "on-accent": "#F5F0E4" }[name] || "#888";
}

// Calosport — application installable (PWA) et abonnement aux notifications.
// Chargé par toutes les pages, après config.js.

// ---------- version mobile forcée ----------
// Sur certains téléphones (option « Version pour ordinateur » de Chrome, y compris dans
// l'appli installée), la page reçoit une largeur d'ordinateur (≈ 980 px) : la mise en page
// ordinateur s'affiche, toute petite. Ici, si on détecte un téléphone (écran tactile, petit
// écran) ou si l'utilisateur a choisi « Toujours la version mobile » dans les Réglages :
//  1. on recopie les règles CSS « mobile » (@media max-width) sous la classe html.force-mobile ;
//  2. on agrandit la page (zoom) pour qu'elle ait la largeur réelle du téléphone.
// Préférence (par appareil) : localStorage « calosport-layout » = "auto" (défaut) ou "mobile".
const LAYOUT_PREF_KEY = "calosport-layout";
function layoutPref(){
  try { return localStorage.getItem(LAYOUT_PREF_KEY) || "auto"; } catch (e) { return "auto"; }
}
function setLayoutPref(v){
  try { localStorage.setItem(LAYOUT_PREF_KEY, v); } catch (e) {}
  location.reload();
}
function deviceLooksLikePhone(){
  const touch = (navigator.maxTouchPoints || 0) > 0 || window.matchMedia("(pointer: coarse)").matches;
  const shortSide = Math.min(screen.width || 9999, screen.height || 9999);
  return touch && shortSide <= 600;
}
(function forceMobileLayout(){
  const pref = layoutPref();
  const phone = deviceLooksLikePhone();
  if (pref !== "mobile" && !phone) return;
  // Règles mobiles à recopier : celles prévues pour la largeur du téléphone tenu droit
  const target = phone ? Math.min(screen.width, screen.height) : 412;
  // Largeur à retrouver par le zoom : celle de l'écran dans le sens actuel (droit ou couché)
  const zoomTarget = () => phone ? (screen.width || target) : target;
  let copied = false;

  function prefixSelector(sel){
    return sel.split(",").map((s) => {
      s = s.trim();
      if (s.startsWith(":root")) return "html.force-mobile" + s.slice(5);
      if (s.startsWith("html")) return "html.force-mobile" + s.slice(4);
      return "html.force-mobile " + s;
    }).join(", ");
  }
  function copyMobileRules(){
    if (copied) return;
    copied = true;
    for (const sheet of document.styleSheets){
      let rules;
      try { rules = sheet.cssRules; } catch (e) { continue; } // feuille d'un autre site : ignorée
      if (!rules) continue;
      const toAdd = [];
      for (const rule of rules){
        if (!(rule instanceof CSSMediaRule)) continue;
        const media = rule.media.mediaText;
        const max = media.match(/max-width:\s*(\d+)px/);
        if (!max || /min-width|print/.test(media) || Number(max[1]) < target) continue;
        for (const inner of rule.cssRules){
          if (inner instanceof CSSStyleRule){
            toAdd.push(`${prefixSelector(inner.selectorText)}{${inner.style.cssText}}`);
          }
        }
      }
      for (const css of toAdd){
        try { sheet.insertRule(css, sheet.cssRules.length); } catch (e) {}
      }
    }
  }
  function apply(){
    const html = document.documentElement;
    html.style.zoom = "";
    if (window.innerWidth <= 768){          // la page a déjà une largeur de téléphone : rien à faire
      html.classList.remove("force-mobile");
      return;
    }
    copyMobileRules();
    html.classList.add("force-mobile");
    const zoom = window.innerWidth / zoomTarget();
    if (zoom > 1.05) html.style.zoom = String(zoom);
  }
  window.calosportForcedMobile = true;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
  else apply();
  window.addEventListener("load", apply);    // au cas où une feuille de style arrive en dernier
  window.addEventListener("resize", () => { clearTimeout(window._fmT); window._fmT = setTimeout(apply, 150); });
})();

// ---------- enregistrement du service worker ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Service worker non enregistré :", e));
  });
}

// ---------- installation ----------
// Android / Chrome : le navigateur propose l'installation ; on garde l'événement pour un bouton « Installer ».
window.calosportInstallPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  window.calosportInstallPrompt = e;
  document.dispatchEvent(new Event("calosport-installable"));
});

function pwaIsInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}
function pwaIsIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
async function pwaInstall() {
  const p = window.calosportInstallPrompt;
  if (!p) return false;
  p.prompt();
  const choice = await p.userChoice;
  window.calosportInstallPrompt = null;
  return choice && choice.outcome === "accepted";
}

// ---------- notifications push ----------
const PUSH_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/send-reminders`;

function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function callPushFunction(action) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  const res = await fetch(PUSH_FUNCTION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${session ? session.access_token : SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ action }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Erreur ${res.status}`);
  return body;
}

function urlBase64ToUint8Array(base64) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

// Abonnement actuel de cet appareil (ou null)
async function pushCurrentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

// Demande l'autorisation, abonne l'appareil et l'enregistre en base. Renvoie true si c'est bon.
async function pushEnable() {
  if (!pushSupported()) throw new Error("Ce navigateur ne gère pas les notifications.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Autorisation refusée. Tu peux la réactiver dans les réglages du navigateur.");

  const reg = await navigator.serviceWorker.register("sw.js");
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { publicKey } = await callPushFunction("public-key");
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
  }
  const j = sub.toJSON();
  const { data: { user } } = await supabaseClient.auth.getUser();
  const { error } = await supabaseClient.from("push_subscriptions").upsert({
    user_id: user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth,
    user_agent: navigator.userAgent.slice(0, 200),
  }, { onConflict: "endpoint" });
  if (error) throw error;
  return true;
}

// Désabonne cet appareil (les autres appareils gardent leurs notifications)
async function pushDisable() {
  const sub = await pushCurrentSubscription();
  if (!sub) return;
  await supabaseClient.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

async function pushSendTest() {
  return callPushFunction("test");
}

// ---------- suppression de compte ----------
// Compte avec mot de passe : on le vérifie avant d'effacer (téléphone laissé déverrouillé). Compte Google seul : rien à vérifier.
async function accountHasPassword() {
  const { data: { user }, error } = await supabaseClient.auth.getUser();
  if (error || !user) throw new Error("Impossible de vérifier ton compte pour le moment. Réessaie.");
  return (user.identities || []).some((i) => i.provider === "email") ? user.email : null;
}
async function checkAccountPassword(password) {
  const email = await accountHasPassword();
  if (!email) return;
  if (!password) throw new Error("Tape ton mot de passe pour confirmer.");
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) throw new Error(/invalid/i.test(error.message || "") ? "Mot de passe incorrect." : "Impossible de vérifier ton mot de passe. Réessaie dans un moment.");
}

// ---------- fenêtres de l'appli (remplacent alert / confirm / prompt du navigateur) ----------
// appAlert(message), await appConfirm(message, { ok, danger }), await appPrompt(message, valeur)
// Les fenêtres suivent le thème (variables CSS de la page) et se ferment avec Échap.
(function(){
  let styled = false;
  function addStyle(){
    if (styled) return; styled = true;
    const st = document.createElement("style");
    st.textContent = `
      .app-dialog{ border:1px solid var(--line); border-radius:22px; padding:0; max-width:min(420px, calc(100vw - 32px)); width:100%;
        background: var(--surface); color: var(--text); font-family:'Work Sans', system-ui, sans-serif; box-shadow:0 20px 50px rgba(0,0,0,0.25); }
      .app-dialog::backdrop{ background: var(--overlay, rgba(20,26,21,0.55)); }
      .app-dialog form{ padding:22px 22px 18px; display:flex; flex-direction:column; gap:16px; margin:0; }
      .app-dialog p{ margin:0; font-size:15px; line-height:1.5; white-space:pre-line; }
      .app-dialog input{ font:inherit; font-size:15px; color:var(--text); background:var(--surface-2, var(--bg)); border:1px solid var(--line);
        border-radius:12px; padding:12px 14px; min-height:44px; }
      .app-dialog .row{ display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap; }
      .app-dialog button{ font:inherit; font-weight:700; font-size:14px; min-height:44px; padding:0 18px; border-radius:999px; cursor:pointer;
        border:1px solid var(--line); background:transparent; color:var(--text); }
      .app-dialog button.ok{ background: var(--lime); border-color: var(--lime); color: var(--on-accent, #fff); }
      .app-dialog button.ok.danger{ background: var(--flame); border-color: var(--flame); }
      .app-dialog button:focus-visible{ outline:2px solid var(--lime); outline-offset:2px; }`;
    document.head.appendChild(st);
  }
  function open({ message, ok = "OK", cancel = null, danger = false, input = null, type = "text" }){
    return new Promise(resolve => {
      addStyle();
      const d = document.createElement("dialog");
      d.className = "app-dialog";
      d.setAttribute("aria-label", cancel ? "Confirmation" : "Information");
      const f = document.createElement("form"); f.method = "dialog";
      const p = document.createElement("p"); p.textContent = String(message ?? ""); f.appendChild(p);
      let field = null;
      if (input !== null){ field = document.createElement("input"); field.type = type; if (type === "password") field.autocomplete = "current-password"; field.value = input || ""; field.setAttribute("aria-label", String(message ?? "")); f.appendChild(field); }
      const row = document.createElement("div"); row.className = "row";
      if (cancel){ const c = document.createElement("button"); c.type = "button"; c.textContent = cancel; c.onclick = () => d.close("cancel"); row.appendChild(c); }
      const b = document.createElement("button"); b.type = "submit"; b.value = "ok"; b.className = "ok" + (danger ? " danger" : ""); b.textContent = ok; row.appendChild(b);
      f.appendChild(row); d.appendChild(f); document.body.appendChild(d);
      d.addEventListener("close", () => {
        const yes = d.returnValue === "ok";
        resolve(input !== null ? (yes ? field.value : null) : yes);
        d.remove();
      });
      d.showModal();
      (field || b).focus();
    });
  }
  window.appAlert = (message) => open({ message });
  window.appConfirm = (message, opts = {}) => open({ message, ok: opts.ok || "Confirmer", cancel: opts.cancel || "Annuler", danger: !!opts.danger });
  window.appPrompt = (message, value = "", opts = {}) => open({ message, ok: "Valider", cancel: "Annuler", input: value, type: opts.type || "text" });
  // Les anciens alert() du code passent par la fenêtre de l'appli (elle ne bloque pas la page)
  window.alert = (message) => { window.appAlert(message); };
})();
