// Calosport — fonction « send-reports » (chantier 88) : envoie par mail à contact@calosport.fr les messages écrits dans
// l'appli avec « Signaler » (table public.reports, schema_v87).
//
// Appelée toutes les 5 minutes par la tâche planifiée calosport-send-reports, seulement s'il y a un message en attente
// (en-tête x-cron-secret, comme send-reminders : déployer sans vérification JWT).
// Un message n'est marqué « envoyé » qu'après l'accord du service d'envoi ; sinon il reste en base et repart plus tard.
//
// Secret à créer dans Supabase (Edge Functions → Secrets) : BREVO_API_KEY. Absent = rien n'est pris ni perdu.
// Facultatif : REPORT_FROM, adresse d'expédition (par défaut contact@calosport.fr).
// Ne jamais écrire le contenu d'un message, une adresse ou la clé dans les journaux.

import { createClient } from "npm:@supabase/supabase-js@2.119.0";

// Clé du serveur : nouvelle clé secrète de Supabase (nommée « default »), à défaut l'ancienne « service_role » que Supabase retire en 2027
const SERVICE_KEY = (() => {
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default; } catch { return ""; }
})() || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE_KEY, { auth: { persistSession: false } });
const TO = "contact@calosport.fr";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Report = {
  id: string; kind: string; message: string; tech: string | null; lang: string; created_at: string;
  comment_text: string | null; email: string | null; reported: string | null;
};
const KINDS: Record<string, string> = { bug: "Un bug", person: "Une personne ou un contenu", idea: "Une idée", other: "Autre chose" };

// Texte saisi → HTML sans aucune balise ni variable de modèle ({{ … }}, % … %) interprétable par le service d'envoi
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"'{}%]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\r?\n/g, "<br>");
// Adresse de réponse : une seule adresse simple, sinon rien (aucun retour à la ligne ni séparateur possible)
const cleanEmail = (s: string | null) => s && s.length <= 254 && /^[^\s<>"',;:()[\]\\]+@[^\s<>"',;:()[\]\\@]+\.[^\s<>"',;:()[\]\\@]+$/.test(s) ? s : null;

function mail(r: Report, from: string) {
  const kind = KINDS[r.kind] || KINDS.other, ref = r.id.slice(0, 8), reply = cleanEmail(r.email);
  const when = new Date(r.created_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" });
  const row = (label: string, value: string) => `<p style="margin:0 0 12px"><b>${label}</b><br>${value}</p>`;
  return {
    sender: { name: "Calosport", email: from },
    to: [{ email: TO }],
    ...(reply ? { replyTo: { email: reply } } : {}),
    // Objet : jamais de texte saisi
    subject: `[Calosport] ${kind} (n° ${ref})`,
    htmlContent: `<div style="font-family:sans-serif;font-size:15px;line-height:1.5">` +
      row("Type", kind) + row("Message", esc(r.message)) +
      (r.reported ? row("Personne signalée", esc(r.reported)) : "") +
      (r.comment_text ? row("Commentaire signalé", esc(r.comment_text)) : "") +
      row("Réponse", reply ? `Demandée : réponds simplement à ce mail (${esc(reply)}).` : "Non demandée : la personne n'a pas donné son adresse.") +
      (r.tech ? row("Informations techniques", esc(r.tech)) : "") +
      row("Envoyé le", `${esc(when)} · appli en ${r.lang === "en" ? "anglais" : "français"} · n° ${ref}`) +
      `<p style="margin:0;color:#666">Texte écrit par un utilisateur : méfie-toi des liens.</p></div>`,
    // Même numéro si le mail repart après une coupure : le service d'envoi peut écarter le doublon
    headers: { idempotencyKey: r.id },
  };
}

async function run() {
  const key = (Deno.env.get("BREVO_API_KEY") || "").trim();
  if (!key) return { sent: 0, waiting: "BREVO_API_KEY absente" };
  const from = cleanEmail((Deno.env.get("REPORT_FROM") || "").trim()) || TO;
  const { data, error } = await admin.rpc("claim_reports", { p_limit: 10 });
  if (error) throw new Error("claim_reports " + error.code);
  let sent = 0, failed = 0;
  for (const r of (data || []) as Report[]) {
    let status = 0, dup = false;
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(mail(r, from)), signal: AbortSignal.timeout(10000),
      });
      status = res.status;
      const text = await res.text().catch(() => "");
      dup = !res.ok && /idempoten/i.test(text);   // déjà accepté la fois d'avant
    } catch { /* pas de réponse : le message repartira */ }
    if ((status >= 200 && status < 300) || dup) {
      const done = await admin.rpc("mark_report_sent", { p_id: r.id });
      if (done.error) console.error("send-reports : marquage impossible", r.id.slice(0, 8), done.error.code);
      sent++;
      continue;
    }
    failed++;
    console.error("send-reports : envoi refusé", r.id.slice(0, 8), "code", status);
  }
  return { sent, failed };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  try {
    const secret = req.headers.get("x-cron-secret") || "";
    const { data: ok } = secret ? await admin.rpc("is_cron_secret", { p_secret: secret }) : { data: false };
    if (ok !== true) return json({ error: "Non autorisé" }, 401);
    return json(await run());
  } catch (e) {
    console.error("send-reports", e instanceof Error ? e.message : "erreur");
    return json({ error: "Erreur serveur" }, 500);
  }
});
