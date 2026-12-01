// Calosport — application installable (PWA) et abonnement aux notifications.
// Chargé par toutes les pages, après config.js.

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
