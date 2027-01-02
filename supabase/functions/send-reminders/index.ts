// Calosport — fonction « send-reminders » : envoi des notifications push.
//
// Trois usages (corps JSON { action }) :
//   - "public-key" : renvoie la clé publique VAPID (utilisée par le navigateur pour s'abonner).
//                    Au tout premier appel, génère les clés et les range dans le coffre Supabase.
//   - "test"       : envoie une notification d'essai sur les appareils de l'utilisateur connecté.
//   - "cron"       : appelée toutes les heures par la tâche planifiée (en-tête x-cron-secret) ;
//                    envoie les rappels prévus pour l'heure en cours (heure de Paris).
//
// Les rappels suivent les réglages du profil (notifications_enabled + notif_settings : mode
// intelligent ou heures choisies) et ne partent qu'aux comptes ayant donné leur accord sur
// les données de santé. Chaque rappel part au plus une fois par jour ; 3 par jour au maximum
// en mode intelligent. Compléments (notif_settings.hours.supplements, null = coupé) : un rappel par
// horaire de prise (user_supplements.times), au passage horaire le plus proche, seulement si la prise
// n'est pas cochée (supplement_logs), hors limite de 3 par jour. Pendant une pause (profiles.pause_periods) : rien,
// sauf les compléments si la période a supp: true. Stock de compléments (schema_v62, chantier 41) : à 10 h, si un pot suivi
// finit dans 7 jours ou moins, une notification (une fois par pot et par semaine), même interrupteur et même règle de pause
// que les rappels de compléments. Choix de l'usage (profiles.app_mode) :
// « sport » = pas de rappels de repas / eau / protéines, « nutrition » = pas de rappel de séance. Photo du mois (chantier 44,
// notif_settings.hours.photo) : le premier dimanche du mois, seulement si aucune photo de progression depuis 25 jours (en mode
// intelligent : seulement si la personne a déjà pris au moins une photo), pour tous les usages ; texte générique, compte dans
// la limite de 3 par jour. Encouragements d'amis (schema_v81, chantier 77, notif_settings.hours.cheers, null = coupé) : à chaque
// passage entre 8 h et 20 h, une seule notification par personne pour tous ceux reçus depuis le passage précédent, 3 par jour au
// plus, hors limite des rappels ; la nuit ils attendent le matin ; en pause ou coupé : visibles dans l'appli seulement.
// Jamais de rappel pour une chose déjà faite : lecture en erreur = pas de rappel (on ne sait pas), envoi urgent pour qu'un
// téléphone en veille ne le reçoive pas en retard, et « need » + « at » + « day » dans la notification pour que l'appareil
// la retire ou ne l'affiche pas si c'est noté entre-temps (offline.js : noteDone, sw.js : alreadyDone).
// Textes en anglais si profiles.lang = 'en' (schema_v40), sinon en français.

import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
// Clé du serveur : nouvelle clé secrète de Supabase (nommée « default »), à défaut l'ancienne « service_role » que Supabase retire en 2027
const SERVICE_KEY = (() => {
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default; } catch { return ""; }
})() || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const TZ = "Europe/Paris";
const CONTACT = "mailto:noreply@calosport.app"; // exigé par le protocole ; jamais affiché aux utilisateurs

// ---------- clés ----------
type PushConfig = { calosport_vapid_public?: string; calosport_vapid_private?: string; calosport_cron_secret?: string };

async function getConfig(): Promise<PushConfig> {
  const { data, error } = await admin.rpc("get_push_config");
  if (error) throw error;
  return (data || {}) as PushConfig;
}

async function ensureKeys(): Promise<PushConfig> {
  let cfg = await getConfig();
  if (!cfg.calosport_vapid_private) {
    const keys = webpush.generateVAPIDKeys();
    await admin.rpc("set_vapid_keys", { p_public: keys.publicKey, p_private: keys.privateKey });
    cfg = await getConfig(); // relu : si un autre appel a gagné la course, on garde ses clés
  }
  webpush.setVapidDetails(CONTACT, cfg.calosport_vapid_public!, cfg.calosport_vapid_private!);
  return cfg;
}

// ---------- envoi ----------
type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
type Msg = { title: string; body: string; url: string; tag: string; need?: string[]; day?: string }; // need : ce qui, une fois fait, rend le rappel inutile

// Services de notification connus des navigateurs (Google, Mozilla, Apple, Microsoft) : on n'écrit à aucune autre adresse
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
function pushEndpointOk(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && !u.username && PUSH_HOSTS.test(u.hostname);
  } catch { return false; }
}
const MAX_SUBS = 10; // appareils par personne

// Une lecture par personne, 10 à la fois. La base renvoie 1 000 lignes au maximum par réponse : lues toutes ensemble,
// les lignes d'un seul compte très chargé (ou malveillant) cacheraient celles des autres et fausseraient leurs rappels.
// deno-lint-ignore no-explicit-any
async function eachUser(ids: string[], read: (id: string) => PromiseLike<{ data: any[] | null; error: unknown }>): Promise<{ data: any[]; failed: Set<string> }> {
  // deno-lint-ignore no-explicit-any
  const data: any[] = [], failed = new Set<string>(); // failed : lecture en erreur, on ne sait pas ce que la personne a noté
  for (let i = 0; i < ids.length; i += 10) {
    const part = ids.slice(i, i + 10);
    for (const [j, r] of (await Promise.all(part.map(read))).entries()) {
      if (r.error) { console.error("read", r.error); failed.add(part[j]); }
      for (const row of r.data || []) data.push(row);
    }
  }
  return { data, failed };
}

async function sendTo(subs: Sub[], msg: Msg): Promise<number> {
  let ok = 0;
  for (const s of subs.filter((x) => pushEndpointOk(x.endpoint)).slice(0, MAX_SUBS)) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...msg, at: Date.now() }),
        { TTL: 3600, timeout: 8000, urgency: "high" }, // « high » : sinon Android garde le rappel jusqu'au réveil du téléphone
      );
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      // 404 / 410 : l'appareil s'est désabonné (appli désinstallée, autorisation retirée) → on oublie l'abonnement
      if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
      else console.error("push error", code, (e as Error).message);
    }
  }
  return ok;
}

// ---------- dates (heure de Paris) ----------
function parisParts(d: Date) {
  const f = new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
// Date illisible : « jamais », pour qu'une seule ligne abîmée n'arrête pas les rappels de tout le monde
const okDate = (iso: string) => !Number.isNaN(new Date(iso).getTime());
const parisDay = (iso: string) => okDate(iso) ? parisParts(new Date(iso)).day : "";
const parisHour = (iso: string) => okDate(iso) ? parisParts(new Date(iso)).hour : -1;

// ---------- réglages des rappels ----------
// profiles.notif_settings = { mode: "smart" | "custom", hours: { breakfast, lunch, dinner, water, workout, weighin, weekly, protein } }
// protein = « il te manque des protéines » le soir (chantier 12), compte dans la limite de 3 par jour.
// weekly = bilan de la semaine, le dimanche seulement (hors limite de 3 rappels par jour).
// Heure à null = rappel coupé. Colonne vide : mode intelligent, rappels déduits des anciens interrupteurs.
// photo = photo de progression du mois (chantier 44), le premier dimanche du mois seulement.
type Key = "breakfast" | "lunch" | "dinner" | "water" | "workout" | "weighin" | "weekly" | "protein" | "photo";
const DEFAULT_HOURS: Record<Key, number> = { weighin: 8, breakfast: 9, lunch: 13, water: 16, workout: 18, dinner: 20, weekly: 19, protein: 19, photo: 11 };
// Mode intelligent : heure fixe de chaque rappel
const SMART_HOURS: Record<Key, number> = { weighin: 8, breakfast: 10, lunch: 14, water: 16, workout: 18, dinner: 21, weekly: 19, protein: 19, photo: 11 };
const SMART_MAX_PER_DAY = 3;

type Settings = { mode: "smart" | "custom"; hours: Record<Key, number | null> };
// Réglages lus avec méfiance : « hours » peut manquer ou ne pas être un objet
// deno-lint-ignore no-explicit-any
function notifOf(p: any): { mode?: unknown; hours: Record<string, any> } {
  const s = p.notif_settings && typeof p.notif_settings === "object" ? p.notif_settings : {};
  return { mode: s.mode, hours: s.hours && typeof s.hours === "object" ? s.hours : {} };
}
// deno-lint-ignore no-explicit-any
function settingsOf(p: any): Settings {
  const s = notifOf(p);
  const old: Record<Key, boolean | null> = {
    breakfast: p.notif_meals, lunch: p.notif_meals, dinner: p.notif_meals,
    water: p.notif_water, workout: p.notif_workouts, weighin: p.notif_weighin, weekly: null, protein: null, photo: null,
  };
  const hours = {} as Record<Key, number | null>;
  for (const k of Object.keys(DEFAULT_HOURS) as Key[]) {
    if (k in s.hours) hours[k] = s.hours[k] == null ? null : Number(s.hours[k]);
    else hours[k] = old[k] === false ? null : DEFAULT_HOURS[k];
  }
  return { mode: s.mode === "custom" ? "custom" : "smart", hours };
}

// Choix de l'usage (profiles.app_mode, schema_v67, chantier 46) : « sport » = pas de rappels de repas / eau / protéines,
// « nutrition » = pas de rappel de séance. Pesée, bilan et compléments : pour tous.
const NUTRITION_KEYS: Key[] = ["breakfast", "lunch", "dinner", "water", "protein"];
function modeAllows(mode: string | null | undefined, k: Key): boolean {
  if (mode === "sport") return !NUTRITION_KEYS.includes(k);
  if (mode === "nutrition") return k !== "workout";
  return true;
}

// Textes génériques : jamais de chiffre de santé dans une notification (voir registre RGPD)
const TEXTS: Record<Key, Msg> = {
  weighin:   { tag: "weighin", url: "progress.html", title: "⚖️ Pesée", body: "Pense à noter ton poids." },
  breakfast: { tag: "meal", url: "calories.html?add=1", title: "🌅 Ton petit-déjeuner", body: "Pense à noter ce que tu as mangé ce matin." },
  lunch:     { tag: "meal", url: "calories.html?add=1", title: "☀️ Ton déjeuner", body: "Tu n'as pas encore noté ton déjeuner." },
  dinner:    { tag: "meal", url: "calories.html?add=1", title: "🌙 Ton dîner", body: "Pense à noter ton repas du soir." },
  water:     { tag: "water", url: "index.html", title: "💧 Pense à boire", body: "Tu es en retard sur ton objectif d'eau du jour." },
  workout:   { tag: "workout", url: "sport.html", title: "🏋️ Séance prévue aujourd'hui", body: "Ta séance t'attend." },
  weekly:    { tag: "weekly", url: "index.html?bilan=1", title: "📊 Ta semaine en 30 secondes", body: "Ton bilan de la semaine est prêt." },
  protein:   { tag: "protein", url: "calories.html?protein=1", title: "🥩 Tes protéines du jour", body: "Il t'en manque encore un peu : quelques idées t'attendent." },
  photo:     { tag: "photo", url: "progress.html?photo=1#photos", title: "📸 Ta photo du mois", body: "C'est le moment de prendre ta photo de progression." },
};

// Même textes en anglais, pour les profils dont la langue est 'en' (profiles.lang, schema_v40)
const TEXTS_EN: Record<Key, Msg> = {
  weighin:   { tag: "weighin", url: "progress.html", title: "⚖️ Weigh-in", body: "Remember to log your weight." },
  breakfast: { tag: "meal", url: "calories.html?add=1", title: "🌅 Your breakfast", body: "Remember to log what you ate this morning." },
  lunch:     { tag: "meal", url: "calories.html?add=1", title: "☀️ Your lunch", body: "You haven't logged your lunch yet." },
  dinner:    { tag: "meal", url: "calories.html?add=1", title: "🌙 Your dinner", body: "Remember to log your evening meal." },
  water:     { tag: "water", url: "index.html", title: "💧 Time to drink", body: "You're behind on today's water goal." },
  workout:   { tag: "workout", url: "sport.html", title: "🏋️ Workout planned today", body: "Your workout is waiting for you." },
  weekly:    { tag: "weekly", url: "index.html?bilan=1", title: "📊 Your week in 30 seconds", body: "Your weekly summary is ready." },
  protein:   { tag: "protein", url: "calories.html?protein=1", title: "🥩 Today's protein", body: "You're still a bit short: a few ideas are waiting for you." },
  photo:     { tag: "photo", url: "progress.html?photo=1#photos", title: "📸 Your monthly photo", body: "Time to take your progress photo." },
};
const TEST_TEXT = {
  fr: "Les notifications fonctionnent sur cet appareil ✅",
  en: "Notifications are working on this device ✅",
};
// Langue du profil : anglais seulement si 'en', sinon français
const langOf = (p: { lang?: string | null } | null | undefined): "fr" | "en" => (p?.lang === "en" ? "en" : "fr");

// ---------- compléments ----------
// Heure d'envoi d'un horaire « HH:MM » : la tâche passe à HH:05 → arrondi au passage le plus proche
// (08:00-08:34 → 8 h, 08:35-08:59 → 9 h).
function suppSendHour(time: string): number | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time || "");
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return min >= 35 && h < 23 ? h + 1 : h; // 23:35-23:59 : à 23 h, pour rester le même jour
}
const SUPP_TEXT = {
  fr: { title: "💊 Tes compléments", body: (l: string) => `${l} : c'est l'heure.` },
  en: { title: "💊 Your supplements", body: (l: string) => `${l}: time to take them.` },
};

const SUPP_MAX = 60;       // compléments lus par personne (même limite en base, schema_v85)
const SUPP_MAX_SLOTS = 6;  // notifications de compléments par personne et par passage
// Quantité propre à chaque horaire (time_doses + dose_unit, schema_v86) ; sinon le texte libre « dosage » d'avant
const SUPP_UNITS: Record<"fr" | "en", Record<string, [string, string]>> = {
  fr: { gelules: ["gélule", "gélules"], comprimes: ["comprimé", "comprimés"], g: ["g", "g"], mg: ["mg", "mg"], ml: ["ml", "ml"], gouttes: ["goutte", "gouttes"], doses: ["dose", "doses"] },
  en: { gelules: ["capsule", "capsules"], comprimes: ["tablet", "tablets"], g: ["g", "g"], mg: ["mg", "mg"], ml: ["ml", "ml"], gouttes: ["drop", "drops"], doses: ["serving", "servings"] },
};
type Supp = { name: string; dosage?: string | null; time_doses?: Record<string, unknown> | null; dose_unit?: string | null; stock_dose?: unknown };
function suppDose(s: Supp, time: string): number {
  const n = s.time_doses && typeof s.time_doses === "object" ? Number(s.time_doses[time]) : 0;
  return n > 0 ? n : 0;
}
function suppLabel(s: Supp, time: string, lang: "fr" | "en"): string {
  const n = suppDose(s, time), unit = SUPP_UNITS[lang][s.dose_unit || ""];
  const qty = n && unit ? `${lang === "en" ? n : String(n).replace(".", ",")} ${unit[(lang === "en" ? n === 1 : n < 2) ? 0 : 1]}` : "";
  const extra = [qty, String(s.dosage || "").slice(0, 60)].filter(Boolean).join(", ");
  return String(s.name || "").slice(0, 80) + (extra ? ` (${extra})` : "");
}

// deno-lint-ignore no-explicit-any
async function runSupplements(profileRows: any[], byUser: Map<string, Sub[]>, today: string, hour: number): Promise<number> {
  const users = profileRows.filter((p) => {
    if (p.notifications_enabled === false || !p.health_consent_at) return false;
    const s = notifOf(p);
    return !("supplements" in s.hours && s.hours.supplements == null); // activé par défaut
  });
  if (!users.length) return 0;
  const ids = users.map((p) => p.id);
  const { data: supps } = await eachUser(ids, (id) => admin.from("user_supplements").select("id, user_id, name, dosage, times, time_doses, dose_unit, active")
    .eq("user_id", id).neq("active", false).order("created_at").limit(SUPP_MAX));
  if (!supps.length) return 0;
  // Prises de cette heure-ci, regroupées par personne et par horaire
  const slots = new Map<string, { uid: string; time: string; items: { id: string; label: string }[] }>();
  const perUser = new Map<string, number>();
  const lang = new Map(profileRows.map((p) => [p.id, langOf(p)]));
  for (const s of supps) for (const t of (Array.isArray(s.times) ? s.times : []) as string[]) {
    if (suppSendHour(t) !== hour) continue;
    const k = `${s.user_id}|${t}`;
    if (!slots.has(k)) {
      const n = perUser.get(s.user_id) || 0;
      if (n >= SUPP_MAX_SLOTS) continue;
      perUser.set(s.user_id, n + 1);
      slots.set(k, { uid: s.user_id, time: t, items: [] });
    }
    slots.get(k)!.items.push({ id: s.id, label: suppLabel(s, t, lang.get(s.user_id) || "fr") });
  }
  if (!slots.size) return 0;
  const slotIds = [...perUser.keys()];
  const [logs, sent] = await Promise.all([
    eachUser(slotIds, (id) => admin.from("supplement_logs").select("supplement_id, scheduled_time").eq("user_id", id).eq("log_date", today).limit(1000)),
    eachUser(slotIds, (id) => admin.from("reminder_sends").select("user_id, code").eq("user_id", id).eq("day", today).like("code", "supp:%").limit(1000)),
  ]);
  const taken = new Set((logs.data || []).map((l) => `${l.supplement_id}|${l.scheduled_time}`));
  const already = new Set((sent.data || []).map((r) => `${r.user_id}:${r.code}`));
  let total = 0;
  for (const { uid, time, items } of slots.values()) {
    const left = items.filter((i) => !taken.has(`${i.id}|${time}`));
    const code = `supp:${time}`;
    if (!left.length || logs.failed.has(uid) || already.has(`${uid}:${code}`)) continue;
    const { error } = await admin.from("reminder_sends").insert({ user_id: uid, code, day: today });
    if (error) continue;
    const tx = SUPP_TEXT[lang.get(uid) || "fr"];
    total += await sendTo(byUser.get(uid) || [], {
      title: tx.title, body: tx.body(left.map((i) => i.label).join(", ")), url: "calories.html?tab=supplements", tag: `supp-${time}`,
      need: left.map((i) => `supp:${i.id}|${time}`), day: today,
    });
  }
  return total;
}

// ---------- stock de compléments (chantier 41) ----------
// reste = stock_qty − somme des quantités des prises cochées depuis stock_since ; jours = reste ÷ total d'une journée
// (quantité de chaque horaire : time_doses, schema_v86 ; à défaut stock_dose)
const STOCK_HOUR = 10;
const STOCK_ALERT_DAYS = 7;
const STOCK_TEXT = {
  fr: { title: (n: string) => `📦 Bientôt plus de ${n}`, body: (d: number) => d <= 0 ? "Ton pot est vide : pense à en racheter un." : d === 1 ? "Il en reste pour environ 1 jour. Pense à racheter un pot." : `Il en reste pour environ ${d} jours. Pense à racheter un pot.` },
  en: { title: (n: string) => `📦 Running low on ${n}`, body: (d: number) => d <= 0 ? "Your tub is empty: time to buy a new one." : d === 1 ? "About 1 day left. Time to buy a new tub." : `About ${d} days left. Time to buy a new tub.` },
};

// deno-lint-ignore no-explicit-any
async function runSuppStock(profileRows: any[], byUser: Map<string, Sub[]>, today: string): Promise<number> {
  const users = profileRows.filter((p) => {
    if (p.notifications_enabled === false || !p.health_consent_at) return false;
    const s = notifOf(p);
    return !("supplements" in s.hours && s.hours.supplements == null);
  });
  if (!users.length) return 0;
  const ids = users.map((p) => p.id);
  const { data: supps } = await eachUser(ids, (id) => admin.from("user_supplements")
    .select("id, user_id, name, times, time_doses, active, stock_pot, stock_qty, stock_dose, stock_since")
    .eq("user_id", id).neq("active", false).not("stock_qty", "is", null).not("stock_since", "is", null).gt("stock_dose", 0)
    .order("created_at").limit(SUPP_MAX));
  if (!supps.length) return 0;
  const stockIds = [...new Set(supps.map((s) => s.user_id as string))];
  const sinceOf = (id: string) => supps.filter((s) => s.user_id === id).map((s) => s.stock_since as string).sort()[0];
  const [logs, sent] = await Promise.all([
    eachUser(stockIds, (id) => admin.from("supplement_logs").select("supplement_id, scheduled_time, taken_at").eq("user_id", id).gte("taken_at", sinceOf(id)).order("taken_at", { ascending: false }).limit(1000)),
    eachUser(stockIds, (id) => admin.from("reminder_sends").select("user_id, code").eq("user_id", id).like("code", "stock:%").limit(1000)), // gardé 7 jours (pg_cron)
  ]);
  const already = new Set((sent.data || []).map((r) => `${r.user_id}:${r.code}`));
  const lang = new Map(profileRows.map((p) => [p.id, langOf(p)]));
  let total = 0;
  for (const s of supps) {
    const since = new Date(s.stock_since).getTime(), dose = (time: string) => suppDose(s, time) || Number(s.stock_dose);
    const taken = (logs.data || []).filter((l) => l.supplement_id === s.id && new Date(l.taken_at).getTime() >= since)
      .reduce((sum, l) => sum + dose(l.scheduled_time), 0);
    const left = Math.max(0, Number(s.stock_qty) - taken);
    const perDay = (s.times?.length ? s.times as string[] : [""]).reduce((sum, time) => sum + dose(time), 0);
    const days = Math.floor(left / perDay + 1e-9);
    const code = `stock:${s.id}`;
    if (days > STOCK_ALERT_DAYS || already.has(`${s.user_id}:${code}`)) continue;
    const { error } = await admin.from("reminder_sends").insert({ user_id: s.user_id, code, day: today });
    if (error) continue;
    const tx = STOCK_TEXT[lang.get(s.user_id) || "fr"];
    total += await sendTo(byUser.get(s.user_id) || [], {
      title: tx.title(String(s.name || "").slice(0, 80)), body: tx.body(days), url: "calories.html?tab=supplements", tag: `stock-${s.id}`,
    });
  }
  return total;
}

// ---------- encouragements d'amis (chantier 77) ----------
// Les textes sont choisis ici d'après une clé (mêmes textes dans cheers.js) : rien d'écrit par une personne, sauf son prénom.
const CHEER_FROM = 8, CHEER_UNTIL = 21; // heures calmes : 21 h - 8 h
const CHEER_MAX_PER_DAY = 3;            // notifications par personne
const CHEER_TEXT: Record<"fr" | "en", { one: (x: string) => string; many: (x: string, n: number) => string; body: string; noName: string; phrases: Record<string, string> }> = {
  fr: {
    one: (x) => `${x} t'encourage 💪`, many: (x, n) => n === 1 ? `${x} et 1 autre ami t'encouragent 💪` : `${x} et ${n} autres amis t'encouragent 💪`,
    body: "Leurs messages t'attendent dans Calosport.", noName: "Un ami",
    phrases: {
      bravo: "Bravo, continue comme ça !", courage: "Courage, tu vas y arriver !", ensemble: "Je suis avec toi !",
      pas: "Un petit pas chaque jour, ça paie !", energie: "Je t'envoie plein d'énergie !", repos: "Prends soin de toi, le repos compte aussi !",
    },
  },
  en: {
    one: (x) => `${x} is cheering you on 💪`, many: (x, n) => n === 1 ? `${x} and 1 other friend are cheering you on 💪` : `${x} and ${n} other friends are cheering you on 💪`,
    body: "Their messages are waiting for you in Calosport.", noName: "A friend",
    phrases: {
      bravo: "Well done, keep it up!", courage: "Hang in there, you'll make it!", ensemble: "I'm with you!",
      pas: "One small step a day pays off!", energie: "Sending you lots of energy!", repos: "Take care of yourself, rest counts too!",
    },
  },
};

// deno-lint-ignore no-explicit-any
async function runCheers(profileRows: any[], byUser: Map<string, Sub[]>, today: string, hour: number): Promise<number> {
  if (hour < CHEER_FROM || hour >= CHEER_UNTIL) return 0; // la nuit : rien n'est pris, ils partiront le matin
  // Pris une seule fois, notification ou non : rien ne ressort plus tard (fin de pause, réglage réactivé, nouvel appareil)
  const { data, error } = await admin.rpc("claim_cheers");
  if (error) throw error;
  const cheers = (Array.isArray(data) ? data : []) as { recipient_id: string; n: number; phrase: string; name: string | null }[];
  const profiles = new Map(profileRows.map((p) => [p.id, p]));
  const todo = cheers.filter((c) => {
    const p = profiles.get(c.recipient_id); // absent : aucun appareil abonné, ou en pause
    if (!p || p.notifications_enabled === false || !p.health_consent_at) return false;
    const s = notifOf(p);
    return !("cheers" in s.hours && s.hours.cheers == null); // activé par défaut
  });
  if (!todo.length) return 0;
  const { data: sent } = await admin.from("reminder_sends").select("user_id, code").eq("day", today)
    .in("user_id", todo.map((c) => c.recipient_id)).like("code", "cheer:%");
  let total = 0;
  for (const c of todo) {
    if ((sent || []).filter((r) => r.user_id === c.recipient_id).length >= CHEER_MAX_PER_DAY) continue;
    const { error: dup } = await admin.from("reminder_sends").insert({ user_id: c.recipient_id, code: `cheer:${hour}`, day: today });
    if (dup) continue;
    const tx = CHEER_TEXT[langOf(profiles.get(c.recipient_id))];
    const who = c.name || tx.noName;
    total += await sendTo(byUser.get(c.recipient_id) || [], {
      title: c.n > 1 ? tx.many(who, c.n - 1) : tx.one(who),
      body: c.n > 1 ? tx.body : tx.phrases[c.phrase] || "", url: "social.html", tag: "cheer",
    });
  }
  return total;
}

// ---------- premier pas ----------
// Une seule fois par compte : rien noté 24 à 48 h après l'inscription. À 18 h seulement, donc un seul passage possible
// dans cette fenêtre de 24 h (et reminder_sends empêche un doublon le même jour).
const START_HOUR = 18;
const START_TEXT = {
  fr: { title: "👋 On commence ensemble ?", nut: "Note ton prochain repas : moins d'une minute.", sport: "Choisis un programme tout prêt pour ta première séance." },
  en: { title: "👋 Shall we get started?", nut: "Log your next meal: it takes less than a minute.", sport: "Pick a ready-made program for your first workout." },
};
// deno-lint-ignore no-explicit-any
async function runFirstStep(profileRows: any[], byUser: Map<string, Sub[]>, today: string, now: Date): Promise<number> {
  let total = 0;
  for (const p of profileRows) {
    const age = now.getTime() - new Date(p.created_at || 0).getTime();
    if (p.notifications_enabled === false || !p.health_consent_at || !p.onboarding_completed || !(age >= 24 * 3600e3 && age < 48 * 3600e3)) continue;
    const [meals, workouts] = await Promise.all([
      admin.from("meals").select("id").eq("user_id", p.id).limit(1),
      admin.from("workouts").select("id").eq("user_id", p.id).limit(1),   // une séance prévue compte : son propre rappel existe déjà
    ]);
    if (meals.error || workouts.error || meals.data?.length || workouts.data?.length) continue;
    const { error } = await admin.from("reminder_sends").insert({ user_id: p.id, code: "start", day: today });
    if (error) continue;
    const tx = START_TEXT[langOf(p)], sport = p.app_mode === "sport";
    total += await sendTo(byUser.get(p.id) || [], { title: tx.title, body: sport ? tx.sport : tx.nut, url: sport ? "sport.html" : "calories.html?add=1", tag: "start", need: ["start"], day: today });
  }
  return total;
}

// ---------- rappels planifiés ----------
async function runCron() {
  const now = new Date();
  const { day: today, hour } = parisParts(now);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay(); // 1 = lundi

  await ensureKeys();

  const subs: Sub[] = [];
  for (let from = 0; ; from += 1000) { // la base renvoie 1 000 lignes au maximum par appel
    const { data, error } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth")
      .order("id").range(from, from + 999);
    if (error) throw error;
    subs.push(...(data || []) as Sub[]);
    if (!data || data.length < 1000) break;
  }
  if (!subs.length) return { hour, sent: 0 };
  const byUser = new Map<string, Sub[]>();
  for (const s of subs) {
    const list = byUser.get(s.user_id);
    if (!list) byUser.set(s.user_id, [s]); else if (list.length < MAX_SUBS * 3) list.push(s);
  }

  // deno-lint-ignore no-explicit-any
  const profileRowsAll: any[] = [];
  const subUsers = [...byUser.keys()];
  for (let i = 0; i < subUsers.length; i += 100) { // par paquets : adresse de la requête et réponse de taille limitée
    const { data, error } = await admin.from("profiles")
      .select("id, notifications_enabled, notif_meals, notif_workouts, notif_water, notif_weighin, notif_settings, water_goal_ml, protein_goal_g, health_consent_at, lang, pause_periods, app_mode, created_at, onboarding_completed")
      .in("id", subUsers.slice(i, i + 100));
    if (error) console.error("profiles", error);
    profileRowsAll.push(...(data || []));
  }
  // Mode pause / vacances (schema_v55) : aucun rappel les jours de pause (dates de Paris, incluses),
  // sauf les rappels de compléments si la période a « supp: true » (option choisie par l'utilisateur)
  // deno-lint-ignore no-explicit-any
  const pauseOf = (p: any) => Array.isArray(p.pause_periods)
    ? p.pause_periods.find((x: any) => x && typeof x.start === "string" && typeof x.end === "string" && x.start <= today && today <= x.end)
    : undefined;
  const profileRows = profileRowsAll.filter((p) => !pauseOf(p));
  const suppRows = profileRowsAll.filter((p) => { const x = pauseOf(p); return !x || x.supp === true; });

  // Qui a un rappel possible à cette heure-ci ?
  const due = new Map<string, Key[]>();
  for (const p of profileRows || []) {
    if (p.notifications_enabled === false || !p.health_consent_at) continue;
    const st = settingsOf(p);
    const keys = (Object.keys(DEFAULT_HOURS) as Key[]).filter((k) => {
      if (st.hours[k] == null) return false;
      if (!modeAllows(p.app_mode, k)) return false;     // choix de l'usage (schema_v67)
      if (k === "weekly" && weekday !== 0) return false; // bilan : le dimanche seulement
      if (k === "photo" && (weekday !== 0 || Number(today.slice(8, 10)) > 7)) return false; // photo : 1er dimanche du mois
      if (k === "weighin" && weekday !== 1) return false; // pesée : une fois par semaine, dans les deux modes
      if (st.mode === "custom") return st.hours[k] === hour;
      return SMART_HOURS[k] === hour;
    });
    if (keys.length) due.set(p.id, keys);
  }
  const suppSent = await runSupplements(suppRows, byUser, today, hour)
    + (hour === STOCK_HOUR ? await runSuppStock(suppRows, byUser, today) : 0);
  // Une panne ici (ou une base pas encore à jour) ne doit pas arrêter les rappels
  const cheersSent = await runCheers(profileRows, byUser, today, hour).catch((e) => { console.error("cheers", e); return 0; });
  const startSent = hour === START_HOUR ? await runFirstStep(profileRows, byUser, today, now).catch((e) => { console.error("start", e); return 0; }) : 0;
  if (!due.size) return { hour, sent: suppSent + cheersSent + startSent };
  const userIds = [...due.keys()];
  // deno-lint-ignore no-explicit-any
  const profiles = new Map<string, any>((profileRows || []).map((p: { id: string }) => [p.id, p]));

  // Données récentes : 14 jours (pour savoir si la personne utilise encore le suivi), tri par jour de Paris
  const since = new Date(now.getTime() - 14 * 24 * 3600 * 1000).toISOString();
  const photoIds = userIds.filter((id) => due.get(id)!.includes("photo"));
  const [meals, water, weights, workouts, sent, photos] = await Promise.all([
    eachUser(userIds, (id) => admin.from("meals").select("user_id, logged_at, meal_type, protein_g").eq("user_id", id).gte("logged_at", since).order("logged_at", { ascending: false }).limit(1000)),
    eachUser(userIds, (id) => admin.from("water_logs").select("user_id, amount_ml, logged_at").eq("user_id", id).gte("logged_at", since).order("logged_at", { ascending: false }).limit(1000)),
    eachUser(userIds, (id) => admin.from("weight_logs").select("user_id, logged_at").eq("user_id", id).gte("logged_at", since).order("logged_at", { ascending: false }).limit(1000)),
    eachUser(userIds, (id) => admin.from("workouts").select("user_id, scheduled_at, completed, exercises(workout_sets(completed))").eq("user_id", id)
      .gte("scheduled_at", new Date(now.getTime() - 36 * 3600 * 1000).toISOString())
      .lte("scheduled_at", new Date(now.getTime() + 36 * 3600 * 1000).toISOString()).order("scheduled_at").limit(200)),
    eachUser(userIds, (id) => admin.from("reminder_sends").select("user_id, code").eq("user_id", id).eq("day", today).limit(1000)),
    // Photos de progression : seulement les dates, jamais l'image ni le poids (chantier 44)
    eachUser(photoIds, (id) => admin.from("progress_photos").select("user_id, taken_at, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(300)),
  ]);
  const unknown = (uid: string) => [meals, water, weights, workouts, photos].some((r) => r.failed.has(uid));
  const already = new Set((sent.data || []).map((r) => `${r.user_id}:${r.code}`));
  const sentToday = new Map<string, number>();
  for (const r of sent.data || []) if (r.code !== "weekly" && !r.code.startsWith("supp:") && !r.code.startsWith("stock:") && !r.code.startsWith("cheer:")) sentToday.set(r.user_id, (sentToday.get(r.user_id) || 0) + 1);

  type Row = { user_id: string; logged_at: string };
  const mine = <T extends Row>(rows: T[] | null, uid: string) => (rows || []).filter((r) => r.user_id === uid);
  const ofToday = <T extends Row>(rows: T[]) => rows.filter((r) => parisDay(r.logged_at) === today);
  const isMeal = (m: Row & { meal_type?: string }, type: string, fromHour: number, toHour = 24) =>
    m.meal_type ? m.meal_type === type : parisHour(m.logged_at) >= fromHour && parisHour(m.logged_at) < toHour;

  const weekAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  let total = suppSent + cheersSent + startSent;
  for (const [uid, keys] of due) {
    if (unknown(uid)) continue;
    const p = profiles.get(uid)!;
    const smart = settingsOf(p).mode === "smart";
    const userMeals = mine(meals.data, uid), mealsToday = ofToday(userMeals);
    const userWater = mine(water.data, uid), waterToday = ofToday(userWater);
    const userWeights = mine(weights.data, uid);

    // La chose est-elle déjà faite ? (true = rappel utile)
    const useful: Record<Key, () => boolean> = {
      // en jours de Paris : pesé lundi dernier, même plus tard dans la matinée = rappel ce lundi
      weighin: () => !userWeights.some((w) => parisDay(w.logged_at) > weekAgo),
      breakfast: () => {
        const isBreakfast = (m: Row & { meal_type?: string }) => isMeal(m, "petit-dejeuner", 0, 11);
        if (mealsToday.some(isBreakfast)) return false;
        // intelligent : seulement si un petit-déjeuner a été noté dans la dernière semaine
        return !smart || userMeals.some((m) => isBreakfast(m) && now.getTime() - new Date(m.logged_at).getTime() < 7 * 24 * 3600 * 1000);
      },
      lunch: () => smart
        ? userMeals.length > 0 && !mealsToday.length                      // suit ses repas mais rien aujourd'hui
        : !mealsToday.some((m) => isMeal(m, "dejeuner", 11, 16)),
      dinner: () => smart
        ? mealsToday.length > 0 && !mealsToday.some((m) => isMeal(m, "diner", 17))  // a noté la journée mais pas le soir
        : !mealsToday.some((m) => isMeal(m, "diner", 17)),
      water: () => {
        if (smart && !userWater.length) return false;                      // ne suit pas son eau : pas de rappel
        const goal = p.water_goal_ml || 2000;
        const drunk = waterToday.reduce((s, r) => s + ((r as { amount_ml?: number }).amount_ml || 0), 0);
        const part = smart ? 0.5 : Math.min(1, Math.max(0.25, (hour - 7) / 14)); // en retard sur la journée
        return drunk < goal * part;
      },
      // protéines : objectif connu, au moins un repas noté aujourd'hui, moins de 80 % de l'objectif et 20 g d'écart
      protein: () => {
        const goal = Number(p.protein_goal_g) || 0;
        if (!goal || !mealsToday.length) return false;
        const eaten = mealsToday.reduce((s, m) => s + (Number((m as { protein_g?: number }).protein_g) || 0), 0);
        return eaten < goal * 0.8 && goal - eaten >= 20;
      },
      // séance prévue aujourd'hui, ni terminée ni commencée (une série validée = elle est en cours)
      workout: () => (workouts.data || []).some((w) => w.user_id === uid && !w.completed && parisDay(w.scheduled_at) === today
        // deno-lint-ignore no-explicit-any
        && !(w.exercises || []).some((e: any) => (e.workout_sets || []).some((x: any) => x.completed))),
      // photo : aucune photo depuis 25 jours (intelligent : seulement si la personne en a déjà pris une)
      photo: () => {
        const mineP = (photos.data || []).filter((r) => r.user_id === uid);
        if (smart && !mineP.length) return false;
        const limit = now.getTime() - 25 * 24 * 3600 * 1000;
        return !mineP.some((r) => {
          const t = new Date(r.taken_at ? `${r.taken_at}`.slice(0, 10) + "T12:00:00Z" : (r.created_at || 0)).getTime();
          const c = r.created_at ? new Date(r.created_at).getTime() : 0;
          return Math.max(t, c) >= limit;
        });
      },
      // bilan : seulement si la personne a utilisé l'appli ces 14 derniers jours
      weekly: () => userMeals.length > 0 || userWeights.length > 0 || userWater.length > 0
        || (workouts.data || []).some((w) => w.user_id === uid && w.completed),
    };

    for (const k of keys) {
      if (smart && k !== "weekly" && (sentToday.get(uid) || 0) >= SMART_MAX_PER_DAY) continue;
      if (already.has(`${uid}:${k}`) || !useful[k]()) continue;
      // On réserve le créneau avant d'envoyer : si la fonction est relancée, pas de doublon
      const { error } = await admin.from("reminder_sends").insert({ user_id: uid, code: k, day: today });
      if (error) continue;
      if (k !== "weekly") sentToday.set(uid, (sentToday.get(uid) || 0) + 1);
      total += await sendTo(byUser.get(uid) || [], { ...(langOf(p) === "en" ? TEXTS_EN : TEXTS)[k], need: k === "weekly" ? [] : [k], day: today });
    }
  }
  return { hour, sent: total };
}

// ---------- point d'entrée ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  let action = "";
  try { action = (await req.json()).action; } catch { /* corps vide */ }

  try {
    if (action === "public-key") {
      const cfg = await ensureKeys();
      return json({ publicKey: cfg.calosport_vapid_public });
    }

    if (action === "test") {
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: { user } } = await admin.auth.getUser(token);
      if (!user) return json({ error: "Non connecté" }, 401);
      await ensureKeys();
      const { data: subs } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").eq("user_id", user.id).limit(MAX_SUBS);
      const { data: prof } = await admin.from("profiles").select("lang").eq("id", user.id).maybeSingle();
      const sent = await sendTo((subs || []) as Sub[], {
        title: "Calosport", body: TEST_TEXT[langOf(prof)], url: "settings.html", tag: "test",
      });
      return json({ sent });
    }

    if (action === "cron") {
      const cfg = await getConfig();
      if (!cfg.calosport_cron_secret || req.headers.get("x-cron-secret") !== cfg.calosport_cron_secret) {
        return json({ error: "Non autorisé" }, 401);
      }
      return json(await runCron());
    }

    return json({ error: "Action inconnue" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Erreur serveur" }, 500);
  }
});
