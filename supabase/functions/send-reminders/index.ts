// Calosport — fonction « send-reminders » : envoi des notifications push.
//
// Trois usages (corps JSON { action }) :
//   - "public-key" : renvoie la clé publique VAPID (utilisée par le navigateur pour s'abonner).
//                    Au tout premier appel, génère les clés et les range dans le coffre Supabase.
//   - "test"       : envoie une notification d'essai sur les appareils de l'utilisateur connecté.
//   - "cron"       : appelée toutes les heures par la tâche planifiée (en-tête x-cron-secret) ;
//                    envoie les rappels prévus pour l'heure en cours (heure de Paris).
//
// Les rappels respectent les préférences du profil (notifications_enabled, notif_meals,
// notif_workouts, notif_water, notif_weighin) et ne partent qu'aux comptes ayant donné
// leur accord sur les données de santé. Chaque rappel part au plus une fois par jour.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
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
type Msg = { title: string; body: string; url: string; tag: string };

async function sendTo(subs: Sub[], msg: Msg): Promise<number> {
  let ok = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(msg),
        { TTL: 3600 },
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
const parisDay = (iso: string) => parisParts(new Date(iso)).day;
const parisHour = (iso: string) => parisParts(new Date(iso)).hour;

// ---------- rappels planifiés ----------
const WATER_SLOTS: Record<number, number> = { 11: 0.25, 15: 0.5, 18: 0.75 };

async function runCron() {
  const now = new Date();
  const { day: today, hour } = parisParts(now);
  const relevant = [9, 13, 20].includes(hour) || hour in WATER_SLOTS;
  if (!relevant) return { hour, sent: 0 };

  await ensureKeys();

  const { data: subs } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth");
  if (!subs?.length) return { hour, sent: 0 };
  const byUser = new Map<string, Sub[]>();
  for (const s of subs as Sub[]) byUser.set(s.user_id, [...(byUser.get(s.user_id) || []), s]);
  const userIds = [...byUser.keys()];

  const { data: profiles } = await admin.from("profiles")
    .select("id, full_name, notifications_enabled, notif_meals, notif_workouts, notif_water, notif_weighin, water_goal_ml, health_consent_at")
    .in("id", userIds);

  // Données des dernières 36 h, triées ensuite par jour de Paris
  const since = new Date(now.getTime() - 36 * 3600 * 1000).toISOString();
  const [meals, water, weights, workouts, sent] = await Promise.all([
    admin.from("meals").select("user_id, logged_at").in("user_id", userIds).gte("logged_at", since),
    admin.from("water_logs").select("user_id, amount_ml, logged_at").in("user_id", userIds).gte("logged_at", since),
    admin.from("weight_logs").select("user_id, logged_at").in("user_id", userIds).gte("logged_at", since),
    admin.from("workouts").select("user_id, name, scheduled_at, completed").in("user_id", userIds)
      .gte("scheduled_at", since).lte("scheduled_at", new Date(now.getTime() + 36 * 3600 * 1000).toISOString()),
    admin.from("reminder_sends").select("user_id, code").eq("day", today).in("user_id", userIds),
  ]);
  const already = new Set((sent.data || []).map((r) => `${r.user_id}:${r.code}`));
  const todayRows = <T extends { user_id: string }>(rows: T[] | null, uid: string, col: keyof T) =>
    (rows || []).filter((r) => r.user_id === uid && parisDay(r[col] as unknown as string) === today);

  let total = 0;
  for (const p of profiles || []) {
    if (p.notifications_enabled === false || !p.health_consent_at) continue;
    const msgs: (Msg & { code: string })[] = [];
    const prenom = p.full_name ? ` ${String(p.full_name).split(" ")[0]}` : "";

    if (hour === 9 && p.notif_weighin !== false && !todayRows(weights.data, p.id, "logged_at").length) {
      msgs.push({ code: "weighin", tag: "weighin", url: "progress.html", title: "⚖️ Pesée du matin", body: `Bonjour${prenom} ! Pense à noter ton poids.` });
    }
    if (hour === 9 && p.notif_workouts !== false) {
      const w = todayRows(workouts.data, p.id, "scheduled_at").find((x) => !x.completed);
      if (w) msgs.push({ code: "workout", tag: "workout", url: "sport.html", title: "🏋️ Séance prévue aujourd'hui", body: w.name || "Ta séance t'attend." });
    }
    if (hour === 13 && p.notif_meals !== false && !todayRows(meals.data, p.id, "logged_at").length) {
      msgs.push({ code: "meal_lunch", tag: "meal", url: "calories.html", title: "🍽️ Ton déjeuner", body: "Tu n'as encore rien noté aujourd'hui. Ajoute ton repas !" });
    }
    if (hour === 20 && p.notif_meals !== false &&
        !todayRows(meals.data, p.id, "logged_at").some((m) => parisHour(m.logged_at) >= 17)) {
      msgs.push({ code: "meal_dinner", tag: "meal", url: "calories.html", title: "🍽️ Ton dîner", body: "Pense à noter ton repas du soir." });
    }
    if (hour in WATER_SLOTS && p.notif_water !== false) {
      const goal = p.water_goal_ml || 2000;
      const drunk = todayRows(water.data, p.id, "logged_at").reduce((s, r) => s + (r.amount_ml || 0), 0);
      if (drunk < goal * WATER_SLOTS[hour]) {
        msgs.push({ code: `water_${hour}`, tag: "water", url: "index.html", title: "💧 Pense à boire", body: `${(drunk / 1000).toFixed(1).replace(".", ",")} L sur ${(goal / 1000).toFixed(1).replace(".", ",")} L pour l'instant.` });
      }
    }

    for (const m of msgs) {
      if (already.has(`${p.id}:${m.code}`)) continue;
      // On réserve le créneau avant d'envoyer : si la fonction est relancée, pas de doublon
      const { error } = await admin.from("reminder_sends").insert({ user_id: p.id, code: m.code, day: today });
      if (error) continue;
      total += await sendTo(byUser.get(p.id) || [], { title: m.title, body: m.body, url: m.url, tag: m.tag });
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
      const { data: subs } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").eq("user_id", user.id);
      const sent = await sendTo((subs || []) as Sub[], {
        title: "Calosport", body: "Les notifications fonctionnent sur cet appareil ✅", url: "settings.html", tag: "test",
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
