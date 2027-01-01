// Calosport — fonction « send-mails » : mails de bienvenue et nouvelles, aux personnes qui ont coché la case (schema_v91).
//   - POST avec x-cron-secret : appelée toutes les heures en journée par la tâche calosport-send-mails ;
//     avec le corps {"test":"adresse"} : un exemplaire de chaque mail de bienvenue, à cette seule adresse, pour relecture ;
//   - POST ?u=<jeton>         : désinscription (page desabonnement.html, bouton « Se désabonner » des messageries) ;
//   - GET ?u=<jeton>          : renvoie vers la page de désinscription, sans rien changer (les robots de messagerie ouvrent les liens).
// Déployer sans vérification JWT : la fonction vérifie elle-même le secret. Secret Supabase : BREVO_API_KEY (déjà utilisé par send-reports).
// Jamais de donnée de suivi dans un mail, jamais d'adresse, de jeton ni de clé dans les journaux.

import { createClient } from "npm:@supabase/supabase-js@2.119.0";

const SB = Deno.env.get("SUPABASE_URL")!;
// Clé du serveur : nouvelle clé secrète de Supabase (nommée « default »), à défaut l'ancienne « service_role » que Supabase retire en 2027
const SERVICE_KEY = (() => {
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default; } catch { return ""; }
})() || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(SB, SERVICE_KEY, { auth: { persistSession: false } });
const SITE = "https://calosport.fr/", FROM = "contact@calosport.fr";
const CORS = { "Access-Control-Allow-Origin": "https://calosport.fr", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Text = { subject: string; body: string; button: string; url: string };
type Mail = { id: string; code: string; email: string; token: string; lang: "fr" | "en"; mode: "both" | "nutrition" | "sport"; news: Text | null };

function welcome(code: string, lang: "fr" | "en", mode: string): Text | null {
  const sport = mode === "sport", en = lang === "en";
  const t = (subject: string, body: string, button: string, page: string): Text => ({ subject, body, button, url: SITE + page });
  if (code === "welcome1") return sport
    ? en ? t("Your first step on Calosport", "Welcome!\n\nThe simplest way to start: pick a ready-made program. Your workouts are filled in, all you have to do is follow along.", "Pick a program", "sport.html")
         : t("Ton premier pas sur Calosport", "Bienvenue !\n\nLe plus simple pour commencer : choisis un programme tout prêt. Tes séances sont déjà remplies, tu n'as plus qu'à suivre.", "Choisir un programme", "sport.html")
    : en ? t("Your first step on Calosport", "Welcome!\n\nStart with a single thing: log your next meal. Search for a food or scan its barcode, the calories are worked out for you.", "Log a meal", "calories.html?add=1")
         : t("Ton premier pas sur Calosport", "Bienvenue !\n\nCommence par une seule chose : note ton prochain repas. Cherche un aliment ou scanne son code-barres, les calories se calculent toutes seules.", "Noter un repas", "calories.html?add=1");
  if (code === "welcome2") return en
    ? t("Need a hand getting started?", "You created your account but haven't logged anything yet. No worries, it takes less than a minute.\n\nIs something unclear or not working? Just reply to this email: a real person reads it.", "Get started", sport ? "sport.html" : "calories.html?add=1")
    : t("Un coup de main pour commencer ?", "Ton compte est créé, mais tu n'as encore rien noté. Pas de souci, ça prend moins d'une minute.\n\nQuelque chose n'est pas clair ou ne marche pas ? Réponds simplement à ce mail : une vraie personne le lit.", "Commencer", sport ? "sport.html" : "calories.html?add=1");
  if (code === "welcome3") return mode === "nutrition"
    ? en ? t("Out of ideas for tonight?", "Over 250 recipes are waiting for you, with calories and protein already counted.\n\nThe “My week” tab can even plan your meals and write your shopping list.", "See the recipes", "recettes.html")
         : t("Pas d'idée pour ce soir ?", "Plus de 250 recettes t'attendent, avec les calories et les protéines déjà comptées.\n\nL'onglet « Ma semaine » peut même prévoir tes repas et écrire ta liste de courses.", "Voir les recettes", "recettes.html")
    : en ? t("Your first workout, guided", "Pick a program or create your own workout. During the session, Calosport shows each set, times your rest and remembers your weights for next time.", "Start a workout", "sport.html")
         : t("Ta première séance, guidée", "Choisis un programme ou crée ta séance. Pendant l'entraînement, Calosport affiche chaque série, chronomètre ton repos et retient tes charges pour la prochaine fois.", "Lancer une séance", "sport.html");
  if (code === "welcome4") return en
    ? t("Your first week in 30 seconds", "One week already! Your summary is ready: take 30 seconds to look back on what you've done.\n\nThis is the last welcome email. After that, one update a week at most.", "See my summary", "index.html?bilan=1")
    : t("Ta première semaine en 30 secondes", "Déjà une semaine ! Ton bilan est prêt : prends 30 secondes pour revoir ce que tu as fait.\n\nC'est le dernier mail de bienvenue. Ensuite, une nouvelle par semaine au plus.", "Voir mon bilan", "index.html?bilan=1");
  return null;
}

// Texte → HTML sans balise ni variable de modèle interprétable par le service d'envoi
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"'{}%]/g, (c) => `&#${c.charCodeAt(0)};`);
function mail(m: Mail) {
  const x = m.code === "news" ? m.news : welcome(m.code, m.lang, m.mode);
  if (!x || !x.url.startsWith(SITE)) return null;
  const en = m.lang === "en", stop = `${SITE}desabonnement.html#${m.token}`;
  const why = en ? "You're receiving this email because you ticked the box for Calosport tips and news." : "Tu reçois ce mail parce que tu as coché la case des conseils et nouvelles de Calosport.";
  const out = en ? "Unsubscribe" : "Me désinscrire";
  const paras = x.body.split(/\r?\n\s*\r?\n/).map((p) => p.trim()).filter(Boolean);
  const font = "font-family:Arial,Helvetica,sans-serif";
  return {
    sender: { name: "Calosport", email: FROM }, replyTo: { email: FROM }, to: [{ email: m.email }],
    subject: x.subject.replace(/[\r\n{}]/g, " "),
    htmlContent: `<!DOCTYPE html><html lang="${m.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"></head>
<body style="margin:0;padding:0;background:#EFE9DC"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EFE9DC"><tr><td align="center" style="padding:28px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#F8F4EB;border:1px solid #DDD3BF;border-radius:20px;overflow:hidden">
<tr><td style="background:#2F5A3E;padding:18px 28px;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:bold;color:#F5F0E4">Calosport</td></tr>
<tr><td style="padding:28px 28px 8px;${font};color:#20291F"><h1 style="font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;margin:0 0 16px">${esc(x.subject)}</h1>
${paras.map((p) => `<p style="font-size:16px;line-height:1.6;margin:0 0 16px">${esc(p).replace(/\r?\n/g, "<br>")}</p>`).join("")}</td></tr>
<tr><td style="padding:4px 28px 30px"><a href="${esc(x.url)}" style="display:inline-block;background:#2F5A3E;color:#F5F0E4;text-decoration:none;${font};font-size:16px;font-weight:bold;padding:14px 26px;border-radius:999px">${esc(x.button)}</a></td></tr></table>
<p style="max-width:480px;margin:18px auto 0;${font};font-size:13px;line-height:1.5;color:#555D4E">${why}<br><a href="${stop}" style="color:#2F5A3E">${out}</a></p></td></tr></table></body></html>`,
    textContent: `${paras.join("\n\n")}\n\n${x.button} : ${x.url}\n\n--\n${why}\n${out} : ${stop}`,
    headers: { idempotencyKey: m.id, "List-Unsubscribe": `<${SB}/functions/v1/send-mails?u=${m.token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

const brevo = (key: string, body: unknown) => fetch("https://api.brevo.com/v3/smtp/email", { method: "POST",
  headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });

// Relecture : tous les textes différents, français puis anglais. Aucun abonné lu, rien d'écrit en base, lien de désinscription sans effet (jeton au hasard).
async function runTest(email: string) {
  const key = (Deno.env.get("BREVO_API_KEY") || "").trim();
  if (!key) return { sent: 0, waiting: "BREVO_API_KEY absente" };
  const list = (["fr", "en"] as const).flatMap((lang) => ([["welcome1", "both"], ["welcome1", "sport"], ["welcome2", "both"], ["welcome3", "both"], ["welcome3", "nutrition"], ["welcome4", "both"]] as const)
    .map(([code, mode]) => ({ code, mode, lang })));
  const refused: number[] = [];
  for (const [i, x] of list.entries()) {
    const body = mail({ ...x, id: crypto.randomUUID(), email, token: crypto.randomUUID(), news: null })!;
    const res = await brevo(key, { ...body, subject: `[Test ${i + 1}/${list.length}] ${body.subject}` }).catch(() => null);
    await res?.text().catch(() => "");
    if (!res?.ok) refused.push(res?.status ?? 0);
  }
  return { sent: list.length - refused.length, refused };
}

async function run() {
  const key = (Deno.env.get("BREVO_API_KEY") || "").trim();
  if (!key) return { sent: 0, waiting: "BREVO_API_KEY absente" };
  const { data, error } = await admin.rpc("claim_mails", { p_limit: 20 });
  if (error) throw new Error("claim_mails " + error.code);
  let sent = 0, failed = 0;
  for (const m of (data || []) as Mail[]) {
    const body = mail(m);
    if (!body) { failed++; continue; }
    let ok = false, status = 0;
    try {
      const res = await brevo(key, body);
      status = res.status;
      const text = await res.text().catch(() => "");
      ok = res.ok || /idempoten/i.test(text);   // déjà accepté la fois d'avant
    } catch { /* pas de réponse : nouvel essai dans une heure */ }
    if (ok) { sent++; const d = await admin.rpc("mark_mail_sent", { p_id: m.id }); if (d.error) console.error("send-mails : marquage impossible", d.error.code); }
    else { failed++; console.error("send-mails : envoi refusé", m.code, "code", status); }
  }
  return { sent, failed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const u = new URL(req.url).searchParams.get("u");
  if (u !== null) {
    const good = UUID.test(u);
    if (req.method === "GET") return new Response(null, { status: 302, headers: { Location: `${SITE}desabonnement.html${good ? "#" + u : ""}` } });
    if (req.method !== "POST" || !good) return json({ error: "Lien incomplet" }, 400);
    const { error } = await admin.rpc("stop_news_mail", { p_token: u });
    return error ? json({ error: "Erreur serveur" }, 500) : json({ ok: true });   // même réponse que le jeton existe ou non
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  try {
    const secret = req.headers.get("x-cron-secret") || "";
    const { data: ok } = secret ? await admin.rpc("is_cron_secret", { p_secret: secret }) : { data: false };
    if (ok !== true) return json({ error: "Non autorisé" }, 401);
    const { test } = await req.json().catch(() => ({}));
    if (test !== undefined) return typeof test === "string" && /^[^\s@,;<>]+@[^\s@,;<>]+$/.test(test) ? json(await runTest(test)) : json({ error: "Adresse invalide" }, 400);
    return json(await run());
  } catch (e) {
    console.error("send-mails", e instanceof Error ? e.message : "erreur");
    return json({ error: "Erreur serveur" }, 500);
  }
});
