// Mails de Calosport+ (schema_v92) : remerciement des membres fondateurs, renouvellement annuel, résiliation, rétractation.
// Français, ou anglais si profiles.lang = 'en'. Tout texte venu de la base passe par esc().
// Aperçu : node outils/apercu-mails-plus.js écrit docs/emails/plus-*.html

export type Mail = { kind: string; ref: string; name: string; lang: string; info?: Record<string, string> | null };
export const PLUS_PAGE = "https://calosport.fr/plus.html";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"'{}%]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\s+/g, " ");
const day = (ref: string, lang: string) => /^\d{4}-\d{2}-\d{2}$/.test(ref)
  ? new Date(ref + "T12:00:00Z").toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";

type Text = { subject: string; title: string; lines: string[]; box?: string; list?: string[]; after?: string[]; button: string };

function text(m: Mail): Text {
  const en = m.lang === "en", d = day(m.ref, m.lang), name = esc(m.name);
  const hi = name ? (en ? `Hi ${name},` : `Bonjour ${name},`) : (en ? "Hi," : "Bonjour,");
  if (m.kind === "founder") return en ? {
    subject: "Thank you for being here from the start: Calosport+ is yours for life",
    title: "You are a founding member 💚",
    lines: [hi, "Calosport now has a paid option, Calosport+. You were here before it existed, so to thank you, your account gets it <b>free, for life</b>.",
      "There is nothing to do: no bank card, nothing to renew. Everything you already use stays open."],
    list: ["Meal plan for the week and all the recipes", "All the programs, and one made for you", "Suggested weights and automatic goal adjustment", "Weekly coach, advanced statistics, full monthly report and PDF", "Unlimited photos and saved meals, app colors"],
    after: ["Thank you for your trust and your feedback: they shape the app.", "This gift belongs to your account: if you delete it, it cannot be recovered."],
    button: "See my Calosport+",
  } : {
    subject: "Merci d'être là depuis le début : Calosport+ est à toi, à vie",
    title: "Tu es membre fondateur 💚",
    lines: [hi, "Calosport a maintenant une offre payante, Calosport+. Toi, tu étais là avant. Pour te remercier, ton compte l'a <b>gratuitement, à vie</b>.",
      "Tu n'as rien à faire : pas de carte bancaire, rien à renouveler. Tout ce que tu utilises déjà reste ouvert."],
    list: ["Plan de repas de la semaine et toutes les recettes", "Tous les programmes, et un programme créé pour toi", "Charges proposées et objectif ajusté automatiquement", "Coach de la semaine, statistiques avancées, bilan mensuel complet et PDF", "Photos et repas enregistrés sans limite, couleurs de l'appli"],
    after: ["Merci pour ta confiance et tes retours : ce sont eux qui font avancer l'appli.", "Ce cadeau est lié à ton compte : si tu le supprimes, il ne pourra pas être récupéré."],
    button: "Voir mon Calosport+",
  };
  if (m.kind === "renewal") return en ? {
    subject: `Your Calosport+ subscription renews on ${d}`,
    title: "Your yearly subscription renews soon",
    lines: [hi, `Your yearly Calosport+ subscription renews automatically on <b>${d}</b>, for one year, at €19.99.`,
      `You want to keep it? There is nothing to do. You would rather stop? Cancel free of charge on the Calosport+ page of the app, with "Cancel my subscription".`],
    box: `To avoid being renewed: cancel <b>before ${d}</b>.`,   // encadré demandé par l'article L215-1 du code de la consommation
    button: "Manage my subscription",
  } : {
    subject: `Ton abonnement Calosport+ se renouvelle le ${d}`,
    title: "Ton abonnement annuel se renouvelle bientôt",
    lines: [hi, `Ton abonnement annuel Calosport+ se renouvelle automatiquement le <b>${d}</b>, pour un an, au prix de 19,99 €.`,
      `Tu veux le garder ? Tu n'as rien à faire. Tu préfères arrêter ? Résilie-le sans frais sur la page Calosport+ de l'appli, avec « Résilier mon abonnement ».`],
    box: `Date limite pour ne pas être renouvelé : résilie <b>avant le ${d}</b>.`,
    button: "Gérer mon abonnement",
  };
  if (m.kind === "withdrawn") {   // accusé de réception : contenu de la déclaration, date et heure (article D221-5)
    const i = m.info || {}, loc = en ? "en-GB" : "fr-FR", paris = { timeZone: "Europe/Paris" }, at = new Date(i.at);
    const on = (x: Date) => x.toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric", ...paris });
    const hour = at.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit", ...paris }).replace(":", en ? ":" : " h ");
    const plan = { month: en ? "monthly plan" : "formule mensuelle", year: en ? "yearly plan" : "formule annuelle", life: en ? "for life" : "à vie" }[i.plan] || "";
    const what = `Calosport+, ${plan}${i.bought ? (en ? `, bought on ${on(new Date(i.bought))}` : `, achat du ${on(new Date(i.bought))}`) : ""}`;
    return en ? {
      subject: "Your withdrawal has been received",
      title: "Your withdrawal has been received",
      lines: [hi, `We received your withdrawal statement on <b>${on(at)} at ${hour}</b> (Paris time). Here is what it says:`],
      list: ["“I withdraw from the contract below.”", `Contract: ${what}`, ...(i.name ? [`Name: ${esc(i.name)}`] : []), `Acknowledgement sent to: ${esc(i.email)}`],
      after: ["You get a full refund on the payment method you used. It usually shows up within 5 to 10 days, depending on your bank.", "Calosport+ has stopped. None of your data is deleted: your account simply goes back to the free version."],
      button: "Open Calosport",
    } : {
      subject: "Ta rétractation est bien enregistrée",
      title: "Ta rétractation est bien enregistrée",
      lines: [hi, `Ta déclaration de rétractation a été reçue le <b>${on(at)} à ${hour}</b> (heure de Paris). Voici ce qu'elle contient :`],
      list: ["« Je renonce au contrat ci-dessous. »", `Contrat : ${what}`, ...(i.name ? [`Nom : ${esc(i.name)}`] : []), `Accusé de réception envoyé à : ${esc(i.email)}`],
      after: ["Tu es remboursé en entier, sur le moyen de paiement utilisé. Le remboursement apparaît en général sous 5 à 10 jours, selon ta banque.", "Calosport+ s'est arrêté. Aucune de tes données n'est supprimée : ton compte repasse simplement à la version gratuite."],
      button: "Ouvrir Calosport",
    };
  }
  return en ? {
    subject: "Your Calosport+ subscription has been cancelled",
    title: "Your cancellation is confirmed",
    lines: [hi, `Your cancellation has been received. You keep Calosport+ until <b>${d}</b>, then your account goes back to the free version. You will not be charged again.`,
      "None of your data is deleted: your meals, workouts, photos and weigh-ins stay in your account."],
    button: "Open Calosport",
  } : {
    subject: "Ton abonnement Calosport+ est résilié",
    title: "Ta résiliation est confirmée",
    lines: [hi, `Ta résiliation est bien enregistrée. Tu gardes Calosport+ jusqu'au <b>${d}</b>, puis ton compte repasse à la version gratuite. Tu ne seras plus débité.`,
      "Aucune de tes données n'est supprimée : tes repas, tes séances, tes photos et tes pesées restent dans ton compte."],
    button: "Ouvrir Calosport",
  };
}

export function mail(m: Mail): { subject: string; html: string } {
  const t = text(m), en = m.lang === "en";
  const p = (x: string) => `<p style="font-size:15px; line-height:1.6; margin:0 0 16px; color:#555D4E;">${x}</p>`;
  const box = t.box ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;"><tr><td style="padding:14px 16px; border:2px solid #2F5A3E; border-radius:12px; font-size:15px; line-height:1.5; color:#20291F;">${t.box}</td></tr></table>` : "";
  const list = t.list ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;">${t.list.map((x) =>
    `<tr><td valign="top" style="padding:3px 10px 3px 0; font-size:15px; color:#B8862B;">✦</td><td style="padding:3px 0; font-size:15px; line-height:1.5; color:#20291F;">${x}</td></tr>`).join("")}</table>` : "";
  return {
    subject: t.subject,
    html: `<!DOCTYPE html>
<html lang="${en ? "en" : "fr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><title>${t.title}</title></head>
<body style="margin:0; padding:0; background:#EFE9DC;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EFE9DC;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px; background:#F8F4EB; border-radius:20px; overflow:hidden; border:1px solid #DDD3BF;">
<tr><td align="center" style="background:#2F5A3E; padding:28px 24px 22px;"><img src="https://calosport.fr/calosport-icon-192.png" width="64" height="64" alt="" style="display:block; border-radius:16px; border:0;"><div style="font-family:Georgia,'Times New Roman',serif; font-size:24px; font-weight:bold; color:#F5F0E4; margin-top:12px;">Calosport<span style="color:#E9C46A;">+</span></div></td></tr>
<tr><td style="padding:30px 32px 6px; font-family:Arial,Helvetica,sans-serif;"><h1 style="font-family:Georgia,'Times New Roman',serif; font-size:22px; line-height:1.3; margin:0 0 14px; color:#20291F;">${t.title}</h1>
${t.lines.map(p).join("\n")}
${box}${list}${(t.after || []).map(p).join("\n")}</td></tr>
<tr><td align="center" style="padding:8px 32px 30px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:#2F5A3E; border-radius:999px;"><a href="${PLUS_PAGE}" style="display:inline-block; padding:14px 30px; font-family:Arial,Helvetica,sans-serif; font-size:16px; font-weight:bold; color:#F5F0E4; text-decoration:none; border-radius:999px;">${t.button}</a></td></tr></table></td></tr>
<tr><td style="padding:18px 32px 24px; border-top:1px solid #DDD3BF; font-family:Arial,Helvetica,sans-serif;"><p style="font-size:12px; line-height:1.6; margin:0; color:#555D4E;">${en
      ? "You are receiving this email because you have a Calosport account. A question? Just reply to this email." : "Tu reçois ce mail parce que tu as un compte Calosport. Une question ? Réponds simplement à ce mail."}</p></td></tr>
</table></td></tr></table></body></html>`,
  };
}
