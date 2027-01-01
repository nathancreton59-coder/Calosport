// Calosport — fonction « plus » (schema_v92) : paiement de Calosport+ avec Stripe. À déployer sans vérification JWT :
// elle fait ses propres contrôles. Trois usages, reconnus à leur en-tête :
//  - l'appli (Authorization: Bearer …) : { action: "checkout" (+ plan) | "portal" | "cancel" | "resume" | "withdraw" | "sync" } ;
//  - Stripe (stripe-signature) : un paiement, un abonnement ou un remboursement a changé ;
//  - la tâche planifiée calosport-plus (x-cron-secret) : mails à envoyer, abonnements de comptes supprimés à arrêter, remboursements à reprendre.
//
// Règles : le prix vient d'ici, jamais de la page ; l'accès n'est donné qu'après relecture de l'état réel chez Stripe (refresh),
// jamais d'après ce que dit la page ni l'ordre des messages reçus ; aucune donnée de santé n'est envoyée à Stripe.
//
// Secrets (Supabase → Edge Functions → Secrets) : STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, BREVO_API_KEY (déjà là).
// Une clé absente = l'action répond « pas encore ouvert », rien n'est perdu.
// Ne jamais écrire une clé, une adresse ou un numéro de client dans les journaux.

import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import { mail } from "./mails.ts";

const env = (k: string) => (Deno.env.get(k) || "").trim();
const SERVICE_KEY = (() => {
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default; } catch { return ""; }
})() || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(env("SUPABASE_URL"), SERVICE_KEY, { auth: { persistSession: false } });
const SITE = "https://calosport.fr", FROM = "contact@calosport.fr", APP = "calosport";
const CORS = {
  "Access-Control-Allow-Origin": SITE, "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Prix en centimes. Les mêmes sont affichés par plus.js (PLUS_PRICES) et cités dans mails.ts et legal-texts.js : tout changer ensemble.
// Un nouveau prix crée un nouveau tarif chez Stripe ; les abonnés en cours gardent l'ancien.
const OFFERS: Record<string, { amount: number; interval?: string; name: string }> = {
  month: { amount: 299, interval: "month", name: "Calosport+ (mensuel)" },
  year: { amount: 1999, interval: "year", name: "Calosport+ (annuel)" },
  life: { amount: 4999, name: "Calosport+ à vie" },
};
// Rétractation : 14 jours, demandés par la loi. Quelques jours de marge, sans le dire : le délai s'allonge s'il finit un week-end ou un jour férié.
const WITHDRAW = 18 * 86400;
const LIVE = ["active", "trialing", "past_due", "unpaid", "incomplete"];   // abonnement qui peut encore débiter la personne

class Refus extends Error {
  code: string; status: number;
  constructor(code: string, message: string, status = 400) { super(message); this.code = code; this.status = status; }
}

// ---------- Stripe ----------
// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
async function stripe(method: string, path: string, params: Record<string, string | number | boolean> = {}, idem?: string): Promise<Obj> {
  const body = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  const res = await fetch("https://api.stripe.com/v1/" + path + (method === "GET" && body ? "?" + body : ""), {
    method, signal: AbortSignal.timeout(15000), ...(method === "GET" ? {} : { body }),
    headers: { Authorization: "Bearer " + env("STRIPE_SECRET_KEY"), "Stripe-Version": "2025-03-31.basil", "Content-Type": "application/x-www-form-urlencoded", ...(idem ? { "Idempotency-Key": idem } : {}) },
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Stripe ${method} ${path.split("/")[0]} : ${res.status} ${out?.error?.code || out?.error?.type || ""}`);
  return out;
}
const idOf = (x: unknown) => typeof x === "string" ? x : (x as Obj)?.id || null;
const iso = (sec: number | null | undefined) => sec ? new Date(sec * 1000).toISOString() : null;
// Fin de la période payée (selon la version de Stripe : sur l'abonnement ou sur sa ligne)
const periodEnd = (s: Obj) => s.items?.data?.[0]?.current_period_end ?? s.current_period_end ?? s.trial_end ?? null;

async function priceId(plan: string): Promise<string> {
  const o = OFFERS[plan], key = `calosport_plus_${plan}_${o.amount}`;
  const found = await stripe("GET", "prices", { "lookup_keys[0]": key, active: true, limit: 1 });
  if (found.data?.[0]) return found.data[0].id;
  const made = await stripe("POST", "prices", {
    currency: "eur", unit_amount: o.amount, tax_behavior: "inclusive", lookup_key: key, "product_data[name]": o.name, "metadata[app]": APP,
    ...(o.interval ? { "recurring[interval]": o.interval } : {}),
  }, "price-" + key);
  return made.id;
}

const SELECT = "user_id, gift, trial_until, life_at, life_payment, stripe_customer, sub_id, sub_plan, sub_status, sub_until, sub_cancel, bought_at, withdraw_until, withdraw_at";
async function account(uid: string): Promise<Obj | null> {
  const { data, error } = await admin.from("plus_accounts").select(SELECT).eq("user_id", uid).maybeSingle();
  if (error) throw new Error("plus_accounts " + error.code);
  return data;
}
async function save(uid: string, patch: Obj) {
  const { error } = await admin.from("plus_accounts").update({ ...patch, updated_at: new Date().toISOString() }).eq("user_id", uid);
  if (error) throw new Error("plus_accounts " + error.code);
}

// Relit l'état réel d'un client chez Stripe et le recopie en base. Peut être rejoué autant de fois qu'on veut.
async function refresh(customer: string) {
  const { data: acc, error } = await admin.from("plus_accounts").select(SELECT).eq("stripe_customer", customer).maybeSingle();
  if (error) throw new Error("plus_accounts " + error.code);
  const all = (await stripe("GET", "subscriptions", { customer, status: "all", limit: 20 })).data as Obj[];
  const subs = all.filter((s) => s.metadata?.app === APP).sort((a, b) => b.created - a.created);
  const live = subs.filter((s) => LIVE.includes(s.status));
  if (!acc) {   // compte supprimé : plus rien ne doit être débité
    for (const s of live) await stripe("DELETE", "subscriptions/" + s.id);
    return;
  }
  // Achat à vie payé et ni remboursé ni contesté
  const sessions = (await stripe("GET", "checkout/sessions", { customer, limit: 50 })).data as Obj[];
  let life: Obj | null = null;
  for (const s of sessions) {
    if (s.metadata?.app !== APP || s.metadata?.plan !== "life" || s.payment_status !== "paid" || !s.payment_intent) continue;
    const pi = await stripe("GET", "payment_intents/" + idOf(s.payment_intent), { "expand[0]": "latest_charge" });
    const c = pi.latest_charge;
    if (pi.status !== "succeeded" || !c || c.refunded) continue;
    if (c.disputed) {   // contesté auprès de la banque : l'accès s'arrête, sauf si la contestation est rejetée
      const d = (await stripe("GET", "disputes", { payment_intent: pi.id, limit: 10 })).data as Obj[];
      if (!d.length || d.some((x) => !["won", "warning_closed"].includes(x.status))) continue;
    }
    life = pi; break;
  }
  if (life) for (const s of live) await stripe("DELETE", "subscriptions/" + s.id);   // à vie : l'abonnement s'arrête tout de suite
  const s = (life ? null : live.find((x) => ["active", "trialing", "past_due"].includes(x.status))) || subs[0] || null;
  // Achat en cours, et jusqu'à quand on peut y renoncer (compté depuis le premier paiement, donc après l'essai)
  const deal = life ? { at: life.created, from: life.created } : s && LIVE.includes(s.status) ? { at: s.created, from: Math.max(s.created, s.trial_end || 0) } : null;
  await save(acc.user_id, {
    bought_at: iso(deal?.at), withdraw_until: iso(deal && deal.from + WITHDRAW),
    life_at: life ? iso(life.created) : null, life_payment: life ? life.id : null,
    ...(s ? {
      sub_id: s.id, sub_plan: s.items?.data?.[0]?.price?.recurring?.interval === "year" ? "year" : "month",
      sub_status: life && live.includes(s) ? "canceled" : s.status, sub_until: iso(periodEnd(s)),
      sub_cancel: !!(s.cancel_at_period_end || s.cancel_at),
    } : { sub_id: null, sub_plan: null, sub_status: null, sub_until: null, sub_cancel: false }),
  });
}

// ---------- actions de l'appli ----------
async function customerOf(user: Obj, acc: Obj | null): Promise<string> {
  if (acc?.stripe_customer) return acc.stripe_customer;
  const c = await stripe("POST", "customers", { email: user.email || "", "metadata[app]": APP, "metadata[user_id]": user.id }, "customer-" + user.id);
  const { error } = await admin.from("plus_accounts").upsert({ user_id: user.id, stripe_customer: c.id, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error("plus_accounts " + error.code);
  return c.id;
}
const subLive = (a: Obj | null) => !!a?.sub_id && LIVE.includes(a.sub_status);

async function checkout(user: Obj, plan: string, lang: string) {
  const o = Object.hasOwn(OFFERS, plan) ? OFFERS[plan] : null;
  if (!o) throw new Refus("plan", "Offre inconnue.");
  const { data: open } = await admin.rpc("plus_is_launched");
  if (open !== true) throw new Refus("closed", "Le paiement n'est pas encore ouvert.", 503);
  let acc = await account(user.id);
  if (acc?.gift || acc?.life_at) throw new Refus("already", "Tu as déjà Calosport+ à vie : tu n'as rien à payer.", 409);
  const customer = await customerOf(user, acc);
  if (acc?.stripe_customer) { await refresh(customer); acc = await account(user.id); }   // état à jour avant de laisser payer
  if (acc?.life_at) throw new Refus("already", "Tu as déjà Calosport+ à vie : tu n'as rien à payer.", 409);
  if (plan !== "life" && subLive(acc)) throw new Refus("already", "Tu as déjà un abonnement en cours.", 409);
  // Une seule page de paiement ouverte à la fois : jamais deux abonnements par erreur
  for (const s of (await stripe("GET", "checkout/sessions", { customer, status: "open", limit: 20 })).data as Obj[]) {
    if (s.metadata?.app === APP) await stripe("POST", `checkout/sessions/${s.id}/expire`).catch(() => {});
  }
  // Essai en cours : les jours qui restent sont gardés, premier paiement à la fin (Stripe demande au moins 48 h)
  const trialEnd = acc?.trial_until ? Math.floor(Date.parse(acc.trial_until) / 1000) : 0;
  const keepTrial = plan !== "life" && trialEnd > Date.now() / 1000 + 49 * 3600;
  const meta: Obj = {};
  for (const k of ["metadata", plan === "life" ? "payment_intent_data[metadata]" : "subscription_data[metadata]"]) {
    meta[`${k}[app]`] = APP; meta[`${k}[user_id]`] = user.id; meta[`${k}[plan]`] = plan;
  }
  const session = await stripe("POST", "checkout/sessions", {
    mode: o.interval ? "subscription" : "payment", customer, client_reference_id: user.id, locale: lang === "en" ? "en" : "fr",
    "line_items[0][price]": await priceId(plan), "line_items[0][quantity]": 1,
    success_url: SITE + "/plus.html?paiement=ok", cancel_url: SITE + "/plus.html?paiement=annule",
    expires_at: Math.floor(Date.now() / 1000) + 3600, ...meta,
    ...(o.interval ? {} : { "invoice_creation[enabled]": true }),
    ...(keepTrial ? { "subscription_data[trial_end]": trialEnd } : {}),
  });
  return { url: session.url };
}

async function portal(acc: Obj, lang: string) {
  if (!acc.stripe_customer) throw new Refus("none", "Aucun paiement sur ce compte.", 404);
  const list = (await stripe("GET", "billing_portal/configurations", { active: true, limit: 100 })).data as Obj[];
  let conf = list.find((c) => c.metadata?.app === APP);
  if (!conf) conf = await stripe("POST", "billing_portal/configurations", {
    "metadata[app]": APP, "business_profile[headline]": "Calosport+",
    "features[invoice_history][enabled]": true, "features[payment_method_update][enabled]": true,
    "features[subscription_cancel][enabled]": true, "features[subscription_cancel][mode]": "at_period_end",
  }, "portal-calosport-1");
  const s = await stripe("POST", "billing_portal/sessions", { customer: acc.stripe_customer, configuration: conf.id, return_url: SITE + "/plus.html", locale: lang === "en" ? "en" : "fr" });
  return { url: s.url };
}

async function setCancel(uid: string, acc: Obj, on: boolean) {
  if (!subLive(acc)) throw new Refus("none", "Aucun abonnement en cours.", 404);
  await stripe("POST", "subscriptions/" + acc.sub_id, { cancel_at_period_end: on });
  await refresh(acc.stripe_customer);
  if (on) {   // confirmation écrite de la résiliation
    const now = await account(uid), at = new Date().toISOString();
    const ref = new Date(now?.sub_until || at).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
    const { error } = await admin.from("plus_mails").upsert({ user_id: uid, kind: "canceled", ref, created_at: at, next_try_at: at, sent_at: null, attempts: 0 }, { onConflict: "user_id,kind,ref" });
    if (error) console.error("plus : mail de résiliation pas enregistré", error.code);
  }
  return { ok: true };
}

// ---------- « Renoncer au contrat ici » : rétractation en ligne (articles L221-21 et D221-5 du code de la consommation) ----------
// La déclaration est d'abord enregistrée, avec son accusé de réception ; le remboursement suit, et la tâche planifiée le reprend s'il échoue.
const PLAN_NAME = (a: Obj) => a.life_at ? "life" : a.sub_plan;
async function withdraw(user: Obj, acc: Obj) {
  if (acc.withdraw_at) return { ok: true };
  if (acc.gift || !(acc.life_at || subLive(acc)) || !(Date.parse(acc.withdraw_until || "") > Date.now())) {
    throw new Refus("late", "Le délai de 14 jours est passé. Écris à contact@calosport.fr si tu as un souci.", 409);
  }
  const { data: p } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const at = new Date().toISOString();
  const { error } = await admin.from("plus_mails").upsert({ user_id: user.id, kind: "withdrawn", ref: acc.bought_at || at, created_at: at, next_try_at: at, sent_at: null, attempts: 0,
    info: { at, plan: PLAN_NAME(acc), bought: acc.bought_at, name: String(p?.full_name || "").slice(0, 120), email: user.email || "" } }, { onConflict: "user_id,kind,ref" });
  if (error) throw new Error("plus_mails " + error.code);
  await save(user.id, { withdraw_at: at });
  await refund(user.id).catch((e) => console.error("plus : remboursement à reprendre", e instanceof Error ? e.message : ""));
  return { ok: true };
}
// Arrête l'abonnement et rembourse en entier ce qui a été payé dans le délai. Peut être rejoué : Stripe ne rembourse pas deux fois.
async function refund(uid: string) {
  const acc = await account(uid);
  if (!acc?.withdraw_at || !acc.stripe_customer) return;
  if (subLive(acc)) {
    const s = await stripe("GET", "subscriptions/" + acc.sub_id);
    if (LIVE.includes(s.status)) await stripe("DELETE", "subscriptions/" + acc.sub_id);
  }
  const since = Math.floor(Date.parse(acc.withdraw_at) / 1000) - WITHDRAW;
  const charges = (await stripe("GET", "charges", { customer: acc.stripe_customer, "created[gte]": since, limit: 100 })).data as Obj[];
  for (const c of charges) if (c.paid && !c.refunded && !c.disputed) await stripe("POST", "refunds", { charge: c.id, reason: "requested_by_customer", "metadata[app]": APP }, "refund-" + c.id);
  await refresh(acc.stripe_customer);
  await save(uid, { withdraw_at: null });
}

async function fromApp(req: Request, token: string) {
  const { data, error } = await admin.auth.getUser(token);
  const user = data?.user as Obj | null;
  if (error || !user) throw new Refus("auth", "Reconnecte-toi puis réessaie.", 401);
  if (!env("STRIPE_SECRET_KEY")) throw new Refus("closed", "Le paiement n'est pas encore ouvert.", 503);
  const body = await req.json().catch(() => ({})) as Obj;
  const lang = body.lang === "en" ? "en" : "fr";
  if (body.action === "checkout") return await checkout(user, String(body.plan || ""), lang);
  const acc = await account(user.id);
  if (body.action === "sync") { if (acc?.stripe_customer) await refresh(acc.stripe_customer); return { ok: true }; }
  if (!acc) throw new Refus("none", "Aucun paiement sur ce compte.", 404);
  if (body.action === "portal") return await portal(acc, lang);
  if (body.action === "cancel") return await setCancel(user.id, acc, true);
  if (body.action === "resume") return await setCancel(user.id, acc, false);
  if (body.action === "withdraw") return await withdraw(user, acc);
  throw new Refus("action", "Demande inconnue.");
}

// ---------- messages de Stripe ----------
// Signature : HMAC-SHA256 de « heure.texte » avec le secret du webhook, 5 minutes d'écart au plus
async function signed(text: string, header: string): Promise<boolean> {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  const parts = header.split(",").map((x) => x.trim().split("=")), at = Number(parts.find((p) => p[0] === "t")?.[1]);
  if (!secret || !at || Math.abs(Date.now() / 1000 - at) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const good = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${at}.${text}`)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return parts.filter((p) => p[0] === "v1").some(([, v]) => {
    if (!v || v.length !== good.length) return false;
    let diff = 0;
    for (let i = 0; i < good.length; i++) diff |= v.charCodeAt(i) ^ good.charCodeAt(i);
    return diff === 0;
  });
}
const EVENTS = /^(checkout\.session\.(completed|async_payment_succeeded)|customer\.subscription\.(created|updated|deleted|paused|resumed)|invoice\.(paid|payment_failed)|charge\.(refunded|dispute\.(created|closed)))$/;
async function fromStripe(req: Request, header: string) {
  const text = await req.text();
  if (!(await signed(text, header))) return json({ error: "Signature refusée" }, 400);
  const ev = JSON.parse(text) as Obj, o = ev.data?.object as Obj;
  if (!EVENTS.test(ev.type) || !o) return json({ ok: true, ignored: true });
  let customer = idOf(o.customer);
  if (!customer && ev.type.startsWith("charge.dispute.")) customer = idOf((await stripe("GET", "charges/" + idOf(o.charge))).customer);
  if (customer) await refresh(customer);
  return json({ ok: true });
}

// ---------- tâche planifiée ----------
async function jobs() {
  const brevo = env("BREVO_API_KEY");
  const { data, error } = await admin.rpc("claim_plus_jobs", { p_limit: 20, p_mails: !!brevo });
  if (error) throw new Error("claim_plus_jobs " + error.code);
  let sent = 0, failed = 0, stopped = 0, refunded = 0;
  for (const m of (data?.mails || []) as Obj[]) {
    const { subject, html } = mail(m as never);
    let status = 0, dup = false;
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", signal: AbortSignal.timeout(10000), headers: { "api-key": brevo, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ sender: { name: "Calosport", email: FROM }, replyTo: { email: FROM }, to: [{ email: m.email }], subject, htmlContent: html, headers: { idempotencyKey: m.id } }),
      });
      status = res.status;
      dup = !res.ok && /idempoten/i.test(await res.text().catch(() => ""));   // déjà accepté la fois d'avant
    } catch { /* pas de réponse : le mail repartira */ }
    if ((status >= 200 && status < 300) || dup) {
      const { error: e } = await admin.from("plus_mails").update({ sent_at: new Date().toISOString() }).eq("id", m.id);
      if (e) console.error("plus : marquage impossible", e.code);
      sent++;
    } else { failed++; console.error("plus : mail refusé", String(m.id).slice(0, 8), "code", status); }
  }
  if (env("STRIPE_SECRET_KEY")) for (const id of (data?.orphans || []) as string[]) {
    try {
      const s = await stripe("GET", "subscriptions/" + id);
      if (LIVE.includes(s.status)) await stripe("DELETE", "subscriptions/" + id);
      await admin.from("plus_orphans").update({ done_at: new Date().toISOString() }).eq("sub_id", id);
      stopped++;
    } catch (e) { console.error("plus : abonnement pas arrêté", e instanceof Error ? e.message : ""); }
  }
  if (env("STRIPE_SECRET_KEY")) for (const uid of (data?.withdrawals || []) as string[]) {
    try { await refund(uid); refunded++; } catch (e) { console.error("plus : remboursement à reprendre", e instanceof Error ? e.message : ""); }
  }
  return { sent, failed, stopped, refunded };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  try {
    const sig = req.headers.get("stripe-signature");
    if (sig) return await fromStripe(req, sig);
    const secret = req.headers.get("x-cron-secret");
    if (secret) {
      const { data: ok } = await admin.rpc("is_cron_secret", { p_secret: secret });
      return ok === true ? json(await jobs()) : json({ error: "Non autorisé" }, 401);
    }
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    return json(await fromApp(req, token));
  } catch (e) {
    if (e instanceof Refus) return json({ code: e.code, error: e.message }, e.status);
    console.error("plus", e instanceof Error ? e.message : "erreur");
    return json({ error: "Le service de paiement ne répond pas. Réessaie dans quelques minutes." }, 502);
  }
});
