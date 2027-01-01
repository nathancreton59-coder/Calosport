// Calosport+, côté serveur : vraie migration schema_v92.sql dans un Postgres local jetable, puis vraie fonction « plus »
// avec un faux Stripe (en mémoire) et un faux service de mail. Aucun accès à la vraie base, à Stripe ni à Brevo.
// Lancer : node tests/simulation/plus-base-check.js (Node 22+, PostgreSQL installé, lancé en root)
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const { execFileSync, spawnSync } = require("child_process");
if (!process.execArgv.includes("--experimental-strip-types")){
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", __filename, ...process.argv.slice(2)], { stdio: "inherit" }); process.exit(r.status);
}
const ROOT = path.join(__dirname, "../.."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
let bad = 0; const ok = (c, m, x) => { console.log((c ? "OK    " : "ÉCHEC ") + m + (c || x === undefined ? "" : "  → " + JSON.stringify(x))); if (!c) bad++; };

// ---------- Postgres jetable ----------
const bins = fs.existsSync("/usr/lib/postgresql") ? fs.readdirSync("/usr/lib/postgresql").sort().map(v => `/usr/lib/postgresql/${v}/bin`) : [];
if (!bins.length){ console.log("PostgreSQL absent : test impossible ici."); process.exit(2); }
const BIN = bins.pop(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "plus-")), data = path.join(dir, "d");
fs.chmodSync(dir, 0o777);
const as = (cmd, args, o = {}) => process.getuid() === 0 ? execFileSync("setpriv", ["--reuid=postgres", "--regid=postgres", "--clear-groups", cmd, ...args], o) : execFileSync(cmd, args, o);
process.on("exit", () => { try { as(BIN + "/pg_ctl", ["-D", data, "-m", "immediate", "stop"], { stdio: "ignore" }); } catch (e){} fs.rmSync(dir, { recursive: true, force: true }); });
as(BIN + "/initdb", ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C.UTF-8"], { stdio: "ignore", cwd: dir });
as(BIN + "/pg_ctl", ["-D", data, "-o", `-c listen_addresses='' -k ${dir}`, "-l", path.join(dir, "log"), "-w", "start"], { stdio: "ignore", cwd: dir });
const raw = (s) => spawnSync(BIN + "/psql", ["-h", dir, "-U", "postgres", "-d", "postgres", "-qAtX", "-v", "ON_ERROR_STOP=1"], { input: s, encoding: "utf8" });
const sql = (s) => { const r = raw(s); if (r.status) throw new Error(r.stderr + "\n" + s.slice(0, 400)); return r.stdout.trim(); };

sql(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema private; create schema vault; create schema cron; create schema net;
grant usage on schema public, auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
create table vault.decrypted_secrets (name text, decrypted_secret text); insert into vault.decrypted_secrets values ('calosport_cron_secret', 'le-secret');
create table cron.job (jobname text, schedule text, command text);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ insert into cron.job values (a, b, c); select 1::bigint $$;
create table net.calls (url text, headers jsonb);
create function net.http_post(url text, headers jsonb, body jsonb) returns bigint language sql as $$ insert into net.calls values (url, headers); select 1::bigint $$;
create table profiles (id uuid primary key references auth.users(id) on delete cascade, full_name text, lang text);
create table progress_photos (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade);
create table recipes (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, name text, kind text not null default 'repas');
grant select, insert on progress_photos, recipes to authenticated;
grant select on profiles to service_role;
create function public.is_cron_secret(p_secret text) returns boolean language sql stable security definer as $$ select exists (select 1 from vault.decrypted_secrets where name = 'calosport_cron_secret' and decrypted_secret = p_secret) $$;
revoke all on function public.is_cron_secret(text) from public; grant execute on function public.is_cron_secret(text) to service_role;
alter default privileges in schema public revoke execute on functions from public;
alter default privileges revoke execute on functions from public;`);
const id = n => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const add = (n, name, lang, conf = true) => sql(`insert into auth.users values ('${id(n)}', 'p${n}@exemple.test', ${conf ? "now()" : "null"}); insert into profiles values ('${id(n)}', ${name === null ? "null" : `$q$${name}$q$`}, '${lang}')`);
add(1, "Ana <b>Dupont</b>", "fr"); add(2, "Bob Martin", "en"); add(3, "", "fr", false);
sql(`insert into recipes (user_id, name) select '${id(1)}', 'r' || g from generate_series(1, 7) g`);
sql(read("supabase/migrations/schema_v92.sql"));
ok(true, "la migration passe, même avec 7 repas déjà enregistrés");

const me = (n, s, role = "authenticated") => { const r = raw(`set app.uid = '${n ? id(n) : ""}'; set role ${role}; ${s};`); return r.status ? { err: r.stderr } : r.stdout.trim(); };
const mine = n => JSON.parse(me(n, "select public.my_plus()"));
const trial = n => JSON.parse(me(n, "select public.start_plus_trial()"));
const acc = n => JSON.parse(sql(`select coalesce((select row_to_json(a) from plus_accounts a where user_id = '${id(n)}'), 'null'::json)`));

// ---------- avant le lancement ----------
ok(JSON.stringify(mine(1)) === '{"launched":false,"active":true}', "avant le lancement : tout est ouvert", mine(1));
ok(!trial(1).ok && !acc(1), "avant le lancement : pas d'essai à lancer");
ok(!me(1, `insert into recipes (user_id, name) values ('${id(1)}', 'de plus')`).err, "avant le lancement : aucune limite");
ok(sql("select count(*) from plus_mails") === "0" && sql("select count(*) from plus_accounts") === "0", "la migration n'envoie rien et n'inscrit personne");
for (const s of ["select * from public.plus_accounts", `insert into public.plus_accounts (user_id, gift) values ('${id(1)}', 'gift')`, "update public.plus_accounts set gift = 'gift'", "select * from public.plus_mails", "select * from public.plus_orphans", "select * from public.plus_picks", `insert into public.plus_picks (user_id) values ('${id(1)}')`, "select private.plus_swap_on(now())",
  "select public.claim_plus_jobs()", "select public.plus_is_launched()", "select private.plus_launch()", "select private.plus_active(null)", "select * from private.plus_config"])
  ok(/permission denied/.test(me(1, s).err || ""), "fermé à l'appli : " + s.slice(0, 60));
ok(/permission denied/.test(me(null, "select public.my_plus()", "anon").err || ""), "sans compte : refusé");

// ---------- lancement ----------
ok(sql("select private.plus_launch()") === "3 membres fondateurs, 2 mails à envoyer.", "lancement : tous les inscrits deviennent fondateurs, mail aux adresses confirmées seulement");
ok(sql("select private.plus_launch()") === "Déjà lancé." && sql("select count(*) from plus_mails") === "2", "lancer une deuxième fois ne fait rien");
ok(mine(1).active && mine(1).source === "founder" && mine(1).until === null, "fondateur : tout, sans date de fin", mine(1));
ok(!me(1, `insert into recipes (user_id, name) values ('${id(1)}', 'encore')`).err, "fondateur : aucune limite");
add(4, "Zoé", "fr"); add(5, "Tom", "en"); add(6, "Léa", "fr"); add(7, "Max", "fr"); add(8, "Sam", "fr");
let s = mine(4); ok(s.launched && !s.active && s.source === null && !s.trial_used, "nouveau compte : version gratuite, essai disponible", s);

// ---------- limites ----------
const many = (n, t, k) => { let done = 0; for (let i = 0; i < k; i++) if (!me(n, t === "recipes" ? `insert into recipes (user_id, name) values ('${id(n)}', 'x')` : `insert into progress_photos (user_id) values ('${id(n)}')`).err) done++; return done; };
ok(many(4, "recipes", 7) === 5 && many(4, "progress_photos", 7) === 5, "gratuit : 5 repas enregistrés et 5 photos au plus");
ok(/plus_limit/.test(me(4, `insert into progress_photos (user_id) values ('${id(4)}')`).err), "le refus dit pourquoi (plus_limit)");
ok(!me(4, `insert into recipes (user_id, name, kind) values ('${id(4)}', 'ma recette', 'recette')`).err, "« Mes recettes » : sans limite");

// ---------- 12 recettes au choix ----------
const pick = (n, r, d) => { const x = me(n, `select public.pick_recipe('${r}'${d ? `, '${d}'` : ""})`); return x.err ? x : JSON.parse(x); };
ok(mine(4).picks.length === 0 && mine(4).swap_on === null, "au départ : aucune recette choisie");
s = pick(4, "chili"); ok(s.ok && s.state.picks.join() === "chili" && pick(4, "chili").state.picks.length === 1, "choisir ; la même demande deux fois ne compte qu'une fois", s);
for (let i = 2; i <= 12; i++) pick(4, "recette-" + i); s = pick(4, "de-trop"); ok(!s.ok && s.state.picks.length === 12 && !s.state.picks.includes("de-trop"), "la 13e est refusée", s);
ok(!pick(4, "de-trop", "pas-choisie").ok, "échange contre une recette qu'on n'a pas : refusé");
s = pick(4, "nouvelle", "chili"); ok(s.ok && s.state.picks.length === 12 && s.state.picks[0] === "nouvelle" && !s.state.picks.includes("chili") && /^\d{4}-\d\d-01$/.test(s.state.swap_on), "échange : une contre une, prochain le 1er du mois", s);
ok(pick(4, "nouvelle", "recette-2").ok && mine(4).picks.includes("recette-2"), "échange renvoyé après une coupure : rien de plus");
ok(!pick(4, "encore", "recette-2").ok && mine(4).picks.includes("recette-2"), "deuxième échange du mois : refusé");
sql(`update plus_picks set swapped_at = date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris' - interval '1 minute' where user_id = '${id(4)}'`);
ok(mine(4).swap_on === null && pick(4, "encore", "recette-2").ok, "mois suivant (heure de Paris) : échange possible");
ok(sql("select private.plus_swap_on(date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris') is not null") === "t", "échange du 1er à minuit : compte pour le mois qui commence");
ok(pick(4, "PAS bon").err && pick(4, "x".repeat(61)).err ? true : false, "identifiant mal écrit : refusé");
ok(!pick(1, "chili").ok, "fondateur : rien à choisir");
ok(mine(5).picks.length === 0, "chacun ne voit que ses choix");

// ---------- essai ----------
s = trial(4); ok(s.ok && s.state.active && s.state.source === "trial" && Math.abs(Date.parse(s.state.until) - Date.now() - 14 * 864e5) < 6e4, "essai de 14 jours lancé", s);
ok(many(4, "progress_photos", 2) === 2, "pendant l'essai : plus de limite");
ok(!trial(4).ok, "un essai déjà en cours ne se relance pas");
sql(`update plus_accounts set trial_until = now() - interval '1 second' where user_id = '${id(4)}'`);
s = mine(4); ok(!s.active && s.trial_used, "essai fini : retour à la version gratuite tout seul", s);
ok(!trial(4).ok && many(4, "progress_photos", 1) === 0 && sql(`select count(*) from progress_photos where user_id = '${id(4)}'`) === "7", "un seul essai par compte ; les photos déjà là restent");
ok(!trial(1).ok, "fondateur : l'essai n'est pas proposé");

// ---------- fausse base et faux Stripe pour la vraie fonction ----------
const lit = v => v === null || v === undefined ? "null" : typeof v === "object" ? `$q$${JSON.stringify(v)}$q$::jsonb` : typeof v === "number" || typeof v === "boolean" ? String(v) : `$q$${v}$q$`;
const srv = s => { const r = raw("set role service_role; " + s); if (r.status) throw new Error(r.stderr + s); return r.stdout.trim(); };
globalThis.__fake = { createClient: () => ({
  auth: { getUser: async t => { const m = /^jeton-(\d)$/.exec(t); const u = m && sql(`select email from auth.users where id = '${id(m[1])}'`); return u ? { data: { user: { id: id(m[1]), email: u } }, error: null } : { data: { user: null }, error: { code: "bad_jwt" } }; } },
  rpc: async (n, a = {}) => { const v = srv(`select to_json(public.${n}(${Object.entries(a).map(([k, x]) => k + " => " + lit(x)).join(", ")}))`); return { data: JSON.parse(v), error: null }; },
  from: t => ({
    select: c => ({ eq: (k, v) => ({ maybeSingle: async () => ({ data: JSON.parse(srv(`select coalesce((select row_to_json(x) from (select ${c} from ${t} where ${k} = ${lit(v)}) x), 'null'::json)`)), error: null }) }) }),
    update: o => ({ eq: async (k, v) => { srv(`update ${t} set ${Object.entries(o).map(([a, b]) => `${a} = ${lit(b)}`).join(", ")} where ${k} = ${lit(v)}`); return { error: null }; } }),
    upsert: async (o, { onConflict }) => { srv(`insert into ${t} (${Object.keys(o)}) values (${Object.values(o).map(lit)}) on conflict (${onConflict}) do update set ${Object.keys(o).map(k => `${k} = excluded.${k}`)}`); return { error: null }; },
  }) }) };
const S = { prices: [], customers: [], subs: [], sessions: [], pis: {}, charges: [], confs: [], calls: [], down: false }; let seq = 0;
const now = () => Math.floor(Date.now() / 1000);
const nest = body => { const o = {}; for (const [k, v] of new URLSearchParams(body)){ const p = k.replace(/\]/g, "").split("["); let c = o; p.slice(0, -1).forEach(x => c = c[x] ??= {}); c[p[p.length - 1]] = v; } return o; };
const E = { STRIPE_SECRET_KEY: "", STRIPE_WEBHOOK_SECRET: "whsec_test", BREVO_API_KEY: "" }, mails = [], logs = []; let brevo = [];
globalThis.Deno = { env: { get: k => k in E ? E[k] : "x" }, serve: f => { globalThis.__h = f; } };
globalThis.fetch = async (u, o) => {
  if (u.startsWith("https://api.brevo.com")){ const st = brevo.length ? brevo.shift() : 201; mails.push(JSON.parse(o.body)); if (st === "coupure") throw new Error("réseau"); return new Response("{}", { status: st }); }
  const url = new URL(u), p = url.pathname.slice(4).split("/"), q = nest(o.method === "GET" ? url.search.slice(1) : o.body || "");
  S.calls.push({ m: o.method, p: p.join("/"), q, h: o.headers });
  const R = (x, st = 200) => new Response(JSON.stringify(x), { status: st });
  if (S.down) return R({ error: { type: "api_error" } }, 500);
  if (o.headers.Authorization !== "Bearer sk_test") return R({ error: { type: "auth" } }, 401);
  const L = x => R({ data: x });
  if (p[0] === "prices") return o.method === "GET" ? L(S.prices.filter(x => x.lookup_key === q.lookup_keys["0"])) : (S.prices.push({ id: "price_" + ++seq, ...q }), R(S.prices.at(-1)));
  if (p[0] === "customers"){ S.customers.push({ id: "cus_" + ++seq, ...q }); return R(S.customers.at(-1)); }
  if (p[0] === "checkout"){
    if (o.method === "GET") return L(S.sessions.filter(x => x.customer === q.customer && (!q.status || x.status === q.status)).reverse());
    if (p[3] === "expire"){ S.sessions.find(x => x.id === p[2]).status = "expired"; return R({}); }
    S.sessions.push({ id: "cs_" + ++seq, status: "open", payment_status: "unpaid", url: "https://checkout.stripe.com/c/" + seq, ...q }); return R(S.sessions.at(-1));
  }
  if (p[0] === "subscriptions"){
    if (o.method === "GET" && !p[1]) return L(S.subs.filter(x => x.customer === q.customer));
    const x = S.subs.find(x => x.id === p[1]); if (!x) return R({ error: { code: "resource_missing" } }, 404);
    if (o.method === "DELETE") x.status = "canceled"; else if (o.method === "POST") x.cancel_at_period_end = q.cancel_at_period_end === "true";
    return R(x);
  }
  if (p[0] === "payment_intents") return R(S.pis[p[1]]);
  if (p[0] === "disputes") return L([{ status: S.dispute }]);
  if (p[0] === "charges") return p[1] ? R({ customer: S.customers.at(-1).id }) : L(S.charges.filter(c => c.customer === q.customer && c.created >= +q.created.gte));
  if (p[0] === "refunds"){ const c = S.charges.find(c => c.id === q.charge); if (c.refunded) return R({ error: { code: "charge_already_refunded" } }, 400); c.refunded = true; return R({ id: "re_1" }); }
  if (p[0] === "billing_portal"){ if (p[1] === "configurations") return o.method === "GET" ? L(S.confs) : (S.confs.push({ id: "bpc_1", ...q }), R(S.confs[0])); return R({ url: "https://billing.stripe.com/p/" + q.customer }); }
  throw new Error("appel inattendu : " + o.method + " " + u);
};
console.error = (...a) => logs.push(a.join(" "));
// La personne paie sur la page de Stripe
const pay = (n) => { const x = S.sessions.filter(x => x.client_reference_id === id(n) && x.status === "open").at(-1); x.status = "complete";
  if (x.mode === "payment"){ x.payment_status = "paid"; x.payment_intent = "pi_" + ++seq; const ch = { id: "ch_" + seq, customer: x.customer, created: now(), paid: true, refunded: false, disputed: false }; S.charges.push(ch); S.pis[x.payment_intent] = { id: x.payment_intent, status: "succeeded", created: now(), latest_charge: ch }; }
  else { const pr = S.prices.find(y => y.id === x.line_items["0"].price), t = +x.subscription_data.trial_end || 0;
    S.subs.push({ id: "sub_" + ++seq, customer: x.customer, created: now() + seq, status: t ? "trialing" : "active", cancel_at_period_end: false, cancel_at: null, metadata: x.subscription_data.metadata,
      items: { data: [{ price: pr, current_period_end: t || now() + (pr.recurring.interval === "year" ? 365 : 30) * 86400 }] }, trial_end: t || null }); if (!t) S.charges.push({ id: "ch_" + seq, customer: x.customer, created: now(), paid: true, refunded: false, disputed: false }); }
  return x; };
const call = async (n, body, h = {}) => { const r = await __h(new Request("http://x", { method: "POST", headers: { ...(n ? { authorization: "Bearer jeton-" + n } : {}), ...h }, body: JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
const sign = (t, at = now(), key = E.STRIPE_WEBHOOK_SECRET) => `t=${at},v1=${crypto.createHmac("sha256", key).update(`${at}.${t}`).digest("hex")}`;
const event = async (type, object, sig) => { const t = JSON.stringify({ type, data: { object } }); const r = await __h(new Request("http://x", { method: "POST", headers: { "stripe-signature": sig ? sig(t) : sign(t) }, body: t })); return r.status; };
const cus = n => acc(n).stripe_customer, sub = n => S.subs.filter(x => x.customer === cus(n)).at(-1);

(async () => {
  for (const f of ["index.ts", "mails.ts"]) fs.writeFileSync(path.join(dir, f), read("supabase/functions/plus/" + f).replace(/^import \{ createClient \} from .*$/m, "const { createClient } = globalThis.__fake;"));
  await import(path.join(dir, "index.ts"));
  let r = await call(5, { action: "checkout", plan: "year" });
  ok(r.status === 503 && r.code === "closed" && !S.calls.length, "clé Stripe absente : « pas encore ouvert », aucun appel", r);
  E.STRIPE_SECRET_KEY = "sk_test";
  ok((await call(null, { action: "checkout", plan: "year" })).status === 401 && (await call(null, {}, { authorization: "Bearer faux" })).status === 401, "sans connexion : refusé");
  ok((await call(5, { action: "checkout", plan: "gratuit" })).status === 400 && (await call(5, { action: "checkout", plan: "constructor" })).status === 400 && (await call(5, { action: "portal" })).status === 404 && (await call(5, { action: "cancel" })).status === 404, "offre inconnue, portail ou résiliation sans paiement : refusés");
  r = await call(1, { action: "checkout", plan: "month" }); ok(r.status === 409, "un fondateur ne peut pas payer par erreur", [r, logs]);

  // ---------- abonnement ----------
  r = await call(5, { action: "checkout", plan: "month", amount: 1, price: "price_pirate", lang: "en" });
  let x = S.sessions.at(-1);
  ok(r.url.startsWith("https://checkout.stripe.com/") && S.prices.at(-1).unit_amount === "299" && x.line_items["0"].price === S.prices.at(-1).id && x.locale === "en", "le prix vient du serveur, jamais de la page", x);
  ok(S.customers.length === 1 && !/Tom|nom|poids/i.test(JSON.stringify(S.customers)), "Stripe reçoit l'adresse et l'identifiant du compte, rien d'autre", S.customers);
  ok(!mine(5).active, "ouvrir la page de paiement ne donne rien");
  r = await call(5, { action: "checkout", plan: "year" });
  ok(S.sessions.filter(y => y.status === "open").length === 1 && S.customers.length === 1, "une seule page de paiement ouverte à la fois, un seul client");
  pay(5); ok(!mine(5).active, "tant que Stripe n'a pas confirmé : rien");
  const o5 = { customer: cus(5) };
  ok(await event("checkout.session.completed", o5, t => sign(t, now(), "whsec_faux")) === 400 && await event("checkout.session.completed", o5, t => sign(t, now() - 400)) === 400 && await event("checkout.session.completed", o5, t => sign("autre")) === 400 && !mine(5).active, "message mal signé, trop vieux ou modifié : refusé");
  ok(await event("checkout.session.completed", o5) === 200, "message signé accepté");
  s = mine(5); ok(s.active && s.source === "sub" && s.plan === "year" && !s.cancel && s.billing && Math.abs(Date.parse(s.until) - Date.now() - 365 * 864e5) < 6e4, "abonnement annuel ouvert", s);
  await event("customer.subscription.created", o5); ok(mine(5).plan === "year" && S.subs.length === 1, "message reçu deux fois : même résultat");
  ok((await call(5, { action: "checkout", plan: "month" })).status === 409, "déjà abonné : pas de deuxième abonnement");
  r = await call(5, { action: "portal", lang: "fr" }); ok(r.url.includes(cus(5)) && S.confs.length === 1, "page des factures"); await call(5, { action: "portal" }); ok(S.confs.length === 1, "réglages de cette page créés une seule fois");
  ok(await event("product.created", { id: "x" }) === 200, "message sans rapport : ignoré");

  // ---------- résilier, reprendre ----------
  r = await call(5, { action: "cancel" }); s = mine(5);
  ok(r.ok && s.active && s.cancel && sub(5).status === "active", "résiliation : l'accès reste jusqu'à la fin de la période payée", s);
  ok(sql(`select count(*) from plus_mails where user_id = '${id(5)}' and kind = 'canceled' and sent_at is null`) === "1", "mail de confirmation de résiliation prévu");
  await call(5, { action: "resume" }); ok(!mine(5).cancel, "reprendre avant la fin : l'abonnement continue");
  ok((await call(4, { action: "cancel" })).status === 404 && !mine(5).cancel, "impossible de résilier l'abonnement de quelqu'un d'autre");
  await call(5, { action: "cancel" }); sub(5).status = "canceled"; await event("customer.subscription.deleted", o5);
  s = mine(5); ok(!s.active && s.trial_used && s.billing, "abonnement fini : version gratuite, factures toujours accessibles", s);

  // ---------- essai puis abonnement ----------
  trial(6); await call(6, { action: "checkout", plan: "month" }); x = S.sessions.at(-1);
  ok(Math.abs(+x.subscription_data.trial_end - now() - 14 * 86400) < 60, "abonnement pendant l'essai : premier paiement à la fin de l'essai");
  pay(6); await event("customer.subscription.created", { customer: cus(6) }); s = mine(6); ok(s.source === "sub" && s.status === "trialing", "essai prolongé en abonnement", s);
  sub(6).status = "past_due"; await event("invoice.payment_failed", { customer: cus(6) }); ok(mine(6).active && mine(6).status === "past_due", "carte refusée : l'accès reste pendant les nouveaux essais de Stripe");
  sub(6).status = "unpaid"; await event("customer.subscription.updated", { customer: cus(6) }); s = mine(6); ok(s.source === "trial", "abonnement impayé : il ne compte plus (ici l'essai court encore)", s);
  sql(`update plus_accounts set trial_until = now() + interval '30 hours', sub_status = 'canceled' where user_id = '${id(6)}'`); sub(6).status = "canceled";
  await call(6, { action: "checkout", plan: "month" }); ok(!S.sessions.at(-1).subscription_data.trial_end, "moins de 2 jours d'essai restants : pas de report (Stripe le refuse)");

  // ---------- achat à vie ----------
  await call(7, { action: "checkout", plan: "month" }); pay(7); await event("checkout.session.completed", { customer: cus(7) });
  r = await call(7, { action: "checkout", plan: "life" }); x = S.sessions.at(-1);
  ok(r.url && x.mode === "payment" && x.invoice_creation.enabled === "true" && !x.subscription_data && S.prices.at(-1).unit_amount === "4999" && !S.prices.at(-1).recurring, "achat à vie possible en étant abonné : paiement unique, avec facture");
  pay(7); await call(7, { action: "sync" }); s = mine(7);
  ok(s.source === "life" && s.until === null && sub(7).status === "canceled", "à vie : ouvert, et l'abonnement mensuel s'arrête tout de suite", s);
  ok((await call(7, { action: "checkout", plan: "life" })).status === 409, "pas de deuxième achat à vie");
  const c7 = S.pis[acc(7).life_payment].latest_charge; c7.disputed = true; S.dispute = "needs_response"; await event("charge.dispute.created", { charge: "ch_1" }); x = mine(7).active;
  S.dispute = "won"; await event("charge.dispute.closed", { charge: "ch_1" }); ok(!x && mine(7).source === "life", "paiement contesté : l'accès s'arrête, puis revient si la contestation est rejetée");
  c7.refunded = true; await event("charge.refunded", { customer: cus(7) }); ok(!mine(7).active, "remboursé : l'accès s'arrête");

  // ---------- « Renoncer au contrat ici » ----------
  add(9, "Eva Petit", "fr"); await call(9, { action: "checkout", plan: "year" }); pay(9); await event("checkout.session.completed", { customer: cus(9) }); s = mine(9);
  ok(s.withdraw && Math.abs(Date.parse(s.bought) - Date.now()) < 6e4 && !mine(1).withdraw && !mine(4).withdraw, "rétractation proposée après un achat, pas à un fondateur ni sans achat", s);
  S.charges.push({ id: "ch_vieux", customer: cus(9), created: now() - 40 * 86400, paid: true, refunded: false });
  S.down = true; r = await call(9, { action: "withdraw" }); S.down = false; s = mine(9);
  ok(r.ok && s.withdrawn && !s.withdraw && sql(`select info ->> 'name' || '|' || (info ->> 'plan') || '|' || (info ->> 'email') from plus_mails where user_id = '${id(9)}' and kind = 'withdrawn'`) === "Eva Petit|year|p9@exemple.test", "Stripe en panne : la déclaration est quand même enregistrée, avec son accusé de réception", [r, s]);
  sql("delete from net.calls"); raw(sql("select command from cron.job")); const woke = sql("select count(*) from net.calls") === "1"; sql("delete from net.calls");
  r = await call(null, {}, { "x-cron-secret": "le-secret" }); const mine9 = S.charges.filter(c => c.customer === cus(9));
  ok(woke && r.refunded === 1 && sub(9).status === "canceled" && mine9.filter(c => c.refunded).length === 1 && !mine9.find(c => c.id === "ch_vieux").refunded && !mine(9).active && !mine(9).withdrawn, "la tâche reprend : abonnement arrêté, ce paiement remboursé en entier, pas les anciens", [r, mine9]);
  r = await call(9, { action: "withdraw" }); ok(r.status === 409, "une deuxième fois : plus rien à rembourser");
  await call(9, { action: "checkout", plan: "life" }); pay(9); await call(9, { action: "sync" }); r = mine(9); await call(9, { action: "withdraw" });
  ok(r.source === "life" && r.withdraw && !mine(9).active && S.charges.filter(c => c.customer === cus(9)).filter(c => c.refunded).length === 2, "achat à vie : remboursé et arrêté tout de suite");
  await call(9, { action: "checkout", plan: "month" }); pay(9); sub(9).created -= 19 * 86400; await call(9, { action: "sync" }); r = await call(9, { action: "withdraw" });
  ok(mine(9).active && !mine(9).withdraw && r.status === 409 && sub(9).status === "active", "délai passé : refusé, l'abonnement continue", r);
  sub(9).trial_end = now() - 86400; await call(9, { action: "sync" }); ok(mine(9).withdraw, "abonnement pris pendant l'essai : les 14 jours partent du premier paiement");
  ok((await call(4, { action: "withdraw" })).status === 409 || (await call(4, { action: "withdraw" })).status === 404, "sans achat : refusé");

  // ---------- compte supprimé, pannes ----------
  await call(8, { action: "checkout", plan: "year" }); pay(8); await event("checkout.session.completed", { customer: cus(8) });
  S.down = true; r = await call(8, { action: "cancel" }); ok(r.status === 502 && /Réessaie/.test(r.error) && !mine(8).cancel, "Stripe en panne : message clair, rien de changé"); S.down = false;
  ok(await (async () => { S.down = true; const z = await event("customer.subscription.updated", { customer: cus(8) }); S.down = false; return z; })() === 502, "panne pendant un message de Stripe : erreur renvoyée, Stripe réessaiera");
  const c8 = cus(8), sub8 = sub(8); sql(`delete from auth.users where id = '${id(8)}'`);
  ok(sql("select count(*) from plus_orphans where done_at is null") === "1" && !sql("select * from plus_orphans").includes(id(8)), "compte supprimé : abonnement à arrêter, sans lien avec la personne");
  const cron = sql("select command from cron.job"); raw(cron); ok(sql("select url || (headers ->> 'x-cron-secret') from net.calls").endsWith("/functions/v1/plusle-secret"), "tâche : appelle la fonction avec le secret");
  ok((await call(null, {}, { "x-cron-secret": "faux" })).status === 401, "tâche : mauvais secret refusé");
  r = await call(null, {}, { "x-cron-secret": "le-secret" });
  ok(r.stopped === 1 && sub8.status === "canceled" && sql("select count(*) from plus_orphans where done_at is null") === "0", "abonnement du compte supprimé arrêté", r);
  ok(r.sent === 0 && !mails.length && sql("select max(attempts) from plus_mails") === "0", "service de mail pas réglé : les mails attendent");
  sub8.status = "active"; await event("invoice.paid", { customer: c8 }); ok(sub8.status === "canceled", "client sans compte : abonnement arrêté aussi à la réception d'un message");

  // ---------- mails ----------
  E.BREVO_API_KEY = "cle"; brevo = [500, "coupure"]; r = await call(null, {}, { "x-cron-secret": "le-secret" });
  const todo = +sql("select count(*) from plus_mails"); ok(r.failed === 2 && r.sent === todo - 2, "service de mail en panne : les mails refusés attendent", r);
  ok((await call(null, {}, { "x-cron-secret": "le-secret" })).sent === 0, "pas de nouvel essai avant une heure");
  sql("update plus_mails set next_try_at = now()"); r = await call(null, {}, { "x-cron-secret": "le-secret" }); ok(r.sent === 2 && sql("select count(*) from plus_mails where sent_at is null") === "0", "nouvel essai : tout part, rien n'est renvoyé deux fois");
  const f1 = mails.find(m => m.to[0].email === "p1@exemple.test"), f2 = mails.find(m => m.to[0].email === "p2@exemple.test"), c5 = mails.find(m => m.to[0].email === "p5@exemple.test");
  ok(/membre fondateur/.test(f1.htmlContent) && /à vie/.test(f1.subject) && !/<b>Dupont/.test(f1.htmlContent) && /Bonjour Ana,/.test(f1.htmlContent), "mail des fondateurs en français, nom neutralisé", f1.subject);
  ok(/founding member/.test(f2.htmlContent) && /Hi Bob,/.test(f2.htmlContent) && /cancel/i.test(c5.subject), "mails en anglais pour un compte en anglais");
  const w9 = mails.find(m => m.to[0].email === "p9@exemple.test" && /annuelle/.test(m.htmlContent));
  ok(/rétractation/.test(w9.subject) && /Je renonce au contrat/.test(w9.htmlContent) && /Nom : Eva Petit/.test(w9.htmlContent) && /reçue le <b>\d+ \S+ 20\d\d à \d\d h \d\d<\/b>/.test(w9.htmlContent), "accusé de réception : contenu de la déclaration, date et heure", w9.htmlContent.slice(900, 2600));
  ok(!/\{\{|undefined|null|NaN|Invalid/.test(mails.map(m => m.subject + m.htmlContent).join(" ")), "aucun trou dans les textes");
  sql(`update plus_accounts set sub_plan = 'year', sub_status = 'active', sub_cancel = false, sub_until = now() + interval '40 days' where user_id = '${id(5)}'`); sql("delete from net.calls"); raw(cron);
  ok(sql("select count(*) from net.calls") === "1", "renouvellement annuel dans 40 jours : la tâche se réveille"); mails.length = 0;
  await call(null, {}, { "x-cron-secret": "le-secret" }); await call(null, {}, { "x-cron-secret": "le-secret" });
  ok(mails.length === 1 && /renews on \d+ \w+ 20/.test(mails[0].subject) && /€19\.99/.test(mails[0].htmlContent), "un seul mail avant le renouvellement annuel, avec la date et le prix", mails.map(m => m.subject));
  sql("delete from net.calls"); raw(cron); ok(sql("select count(*) from net.calls") === "0", "rien à faire : la tâche n'appelle rien");
  ok(!/exemple|cle\b|sk_test|cus_|sub_|\bpi_/.test(logs.join(" ")), "journaux : ni adresse, ni clé, ni numéro de client", logs);
  sql("update private.plus_config set launched_at = null"); ok(mine(4).active && !mine(4).launched && many(4, "progress_photos", 1) === 1, "retour en arrière : tout est de nouveau ouvert");
  console.log(bad ? bad + " échec(s)" : "Tout est bon."); process.exit(bad ? 1 : 0);
})().catch(e => { console.log("ERREUR", e); process.exit(1); });
