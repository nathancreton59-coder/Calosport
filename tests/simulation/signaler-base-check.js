// « Signaler » (chantier 88), côté serveur : vraie migration schema_v87.sql dans un Postgres local jetable, avec les vraies
// fonctions de blocage et de recherche d'amis (schema_v75, v82, v83), puis vraie fonction send-reports avec un faux service de mail.
// Aucun accès à la vraie base ni à Brevo. Lancer : node tests/simulation/signaler-base-check.js (Node 22+, PostgreSQL installé, lancé en root)
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync, spawnSync } = require("child_process");
const ROOT = path.join(__dirname, "../.."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
let bad = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) bad++; };

// ---------- Postgres jetable ----------
const bins = fs.existsSync("/usr/lib/postgresql") ? fs.readdirSync("/usr/lib/postgresql").sort().map(v => `/usr/lib/postgresql/${v}/bin`) : [];
if (!bins.length){ console.log("PostgreSQL absent : test impossible ici."); process.exit(2); }
const BIN = bins.pop(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "signaler-")), data = path.join(dir, "d");
fs.chmodSync(dir, 0o777);
const root = process.getuid() === 0;
const as = (cmd, args, o = {}) => root ? execFileSync("setpriv", ["--reuid=postgres", "--regid=postgres", "--clear-groups", cmd, ...args], o) : execFileSync(cmd, args, o);
const stop = () => { try { as(BIN + "/pg_ctl", ["-D", data, "-m", "immediate", "stop"], { stdio: "ignore" }); } catch (e){} fs.rmSync(dir, { recursive: true, force: true }); };
process.on("exit", stop);
as(BIN + "/initdb", ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C.UTF-8"], { stdio: "ignore", cwd: dir });
as(BIN + "/pg_ctl", ["-D", data, "-o", `-c listen_addresses='' -k ${dir}`, "-l", path.join(dir, "log"), "-w", "start"], { stdio: "ignore", cwd: dir });
const raw = (sql) => spawnSync(BIN + "/psql", ["-h", dir, "-U", "postgres", "-d", "postgres", "-qAtX", "-v", "ON_ERROR_STOP=1"], { input: sql, encoding: "utf8" });
const sql = (s) => { const r = raw(s); if (r.status) throw new Error(r.stderr + "\n" + s.slice(0, 300)); return r.stdout.trim(); };

const fn = (file, name) => { const m = read("supabase/migrations/" + file).match(new RegExp(`create (?:or replace )?function ${name.replace(".", "\\.")}\\([\\s\\S]*?\\$\\$;`)); if (!m) throw new Error("introuvable : " + name); return m[0]; };
const v75 = n => fn("schema_v75.sql", n);
sql(`create role anon; create role authenticated; create role service_role;
create schema auth; create schema private; create schema vault; create schema cron; create schema net;
grant usage on schema public, auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
create table vault.decrypted_secrets (name text, decrypted_secret text); insert into vault.decrypted_secrets values ('calosport_cron_secret', 'le-secret');
create table cron.job (jobname text, schedule text, command text);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ insert into cron.job values (a, b, c); select 1::bigint $$;
create table net.calls (url text, headers jsonb);
create function net.http_post(url text, headers jsonb, body jsonb) returns bigint language sql as $$ insert into net.calls values (url, headers); select 1::bigint $$;
create table profiles (id uuid primary key references auth.users(id) on delete cascade, username text, full_name text, friend_sees text[] not null default '{workouts,loads,records,level}');
create table friendships (id uuid primary key default gen_random_uuid(), user_a uuid references auth.users(id) on delete cascade, user_b uuid references auth.users(id) on delete cascade, status text, requested_by uuid);
create table friend_refusals (requester uuid, target uuid, refused_at timestamptz default now(), primary key (requester, target));
create table friend_lookups (user_id uuid, created_at timestamptz default now()); create table friend_codes (user_id uuid, code text);
create table workouts (id uuid primary key, user_id uuid, friends_hidden boolean not null default false);
create table workout_comments (id uuid primary key, workout_id uuid, user_id uuid references auth.users(id) on delete cascade, body text);
create table duo_sessions (host_id uuid, guest_id uuid, status text, ended_at timestamptz);
create table challenges (id uuid, creator_id uuid); create table challenge_participants (challenge_id uuid, user_id uuid);
create function public.can_view_workouts(a uuid, b uuid) returns boolean language sql stable as $$ select a = b or exists (select 1 from public.friendships f where f.status = 'accepted' and f.user_a = least(a, b) and f.user_b = greatest(a, b)) $$;
${read("supabase/migrations/schema_v75.sql").match(/create table public\.user_blocks \([\s\S]*?\n\);/)[0]}
${["private.is_blocked_pair", "private.pair_key", "private.cut_social_ties", "public.friend_find", "public.delete_friendship", "public.block_user"].map(v75).join("\n")}
${["private.friend_sees", "private.workout_open_to"].map(n => fn("schema_v83.sql", n)).join("\n")}
alter default privileges in schema public revoke execute on functions from public;`);
sql(read("supabase/migrations/schema_v87.sql"));
ok(true, "la migration passe");

// ---------- personnes ----------
const U = { ana: 1, bob: 2, cleo: 3, dan: 4, eve: 5 }, id = n => `${String(U[n] || n).repeat(8)}-0000-4000-8000-000000000000`;
sql(Object.keys(U).map(n => `insert into auth.users values ('${id(n)}', '${n}@exemple.test'); insert into profiles (id, username, full_name) values ('${id(n)}', ${n === "dan" ? "null" : `'${n}'`}, '${n.toUpperCase()} Nom');`).join("\n") + `
insert into friendships (user_a, user_b, status, requested_by) values ('${id("ana")}', '${id("bob")}', 'accepted', '${id("ana")}'), ('${id("bob")}', '${id("cleo")}', 'accepted', '${id("bob")}');
insert into workouts values ('${id(8)}', '${id("bob")}'), ('${id(9)}', '${id("eve")}');
insert into workout_comments values ('a0000000-0000-4000-8000-000000000001', '${id(8)}', '${id("cleo")}', 'méchant <b>commentaire</b>'), ('a0000000-0000-4000-8000-000000000002', '${id(9)}', '${id("eve")}', 'caché'), ('a0000000-0000-4000-8000-000000000003', '${id(8)}', '${id("ana")}', 'le mien');`);
const C = n => `a0000000-0000-4000-8000-00000000000${n}`;
let seq = 0; const uuid = () => `b0000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const q = v => v === null || v === undefined ? "null" : typeof v === "boolean" ? String(v) : `$q$${v}$q$`;
const call = (who, o, role = "authenticated") => { const a = { p_id: uuid(), p_kind: "bug", p_message: "Ça ne marche pas", ...o };
  const r = raw(`set app.uid = '${who ? id(who) : ""}'; set role ${role}; select public.send_report(${Object.entries(a).map(([k, v]) => `${k} => ${q(v)}`).join(", ")});`);
  return r.status ? { err: r.stderr } : JSON.parse(r.stdout); };
const row = (i) => JSON.parse(sql(`select coalesce((select row_to_json(r) from reports r where id = '${i}'), 'null'::json)`));
const reset = () => sql("delete from reports; delete from user_blocks; delete from friend_lookups;");

// ---------- écrire ----------
let i = uuid(), r = call("ana", { p_id: i, p_message: "  Salut\r\nça bloque\u0007\u202e ici  ", p_tech: "Version : 1\nPage : Sport", p_wants_reply: true });
let l = row(i);
ok(r.ok && l.message === "Salut\nça bloque   ici" && l.tech === "Version : 1 Page : Sport" && l.wants_reply, "message rangé, caractères invisibles retirés");
ok(call("ana", { p_id: i }).already && sql("select count(*) from reports") === "1", "même numéro renvoyé : pas de doublon");
ok(call("bob", { p_id: i }).ok === false && row(i).user_id === id("ana"), "numéro déjà pris par une autre personne : refusé, rien n'est touché");
ok(!call("ana", { p_message: " a \n " }).ok && !call("ana", { p_message: "x".repeat(1501) }).ok && !call("ana", { p_kind: "spam" }).ok && !call("ana", { p_kind: null }).ok && !call("ana", { p_message: null }).ok, "trop court, trop long, type inconnu ou vide : refusés");
i = uuid(); call("ana", { p_id: i, p_kind: "idea", p_tech: "Version", p_user_id: id("bob"), p_comment_id: C(1) }); l = row(i);
ok(l.tech === null && l.reported_id === null && l.comment_text === null, "une idée ne garde ni informations techniques ni personne");
for (let k = 0; k < 3; k++) call("ana", {});
r = call("ana", {}); ok(!r.ok && r.code === "limit" && sql(`select count(*) from reports where user_id = '${id("ana")}'`) === "5", "5 messages par 24 heures au plus");
ok(call("bob", {}).ok, "la limite est par personne");
ok(/Non connecté|permission/.test(call(null, {}).err || "") && /permission denied/.test(call("ana", {}, "anon").err || ""), "sans compte : refusé");
for (const s of ["select * from public.reports", `insert into public.reports (id, user_id, kind, message) values ('${uuid()}', '${id("ana")}', 'bug', 'direct')`, "select public.claim_reports(5)", `select public.mark_report_sent('${i}')`, "select public.is_cron_secret('x')"])
  ok(/permission denied/.test(raw(`set app.uid = '${id("ana")}'; set role authenticated; ${s};`).stderr), "fermé à l'appli : " + s.slice(0, 45));

// ---------- personne visée ----------
reset();
i = uuid(); r = call("ana", { p_id: i, p_kind: "person", p_user_id: id("bob") });
ok(r.ok && Object.keys(r).join() === "ok" && row(i).reported_id === id("bob"), "un ami");
ok(!call("ana", { p_kind: "person", p_user_id: id("eve") }).ok, "un identifiant quelconque : introuvable");
ok(!call("ana", { p_kind: "person", p_user_id: id("eve"), p_query: "bob" }).ok, "le pseudo doit être celui de la personne visée");
ok(call("ana", { p_kind: "person", p_user_id: id("eve"), p_query: "eve" }).ok, "trouvée par la recherche");
ok(!call("ana", { p_kind: "person", p_user_id: id("ana") }).ok, "soi-même : refusé");
sql(`delete from reports; insert into user_blocks (blocker, blocked) values ('${id("ana")}', '${id("dan")}'), ('${id("eve")}', '${id("ana")}')`);
ok(call("ana", { p_kind: "person", p_user_id: id("dan") }).ok, "une personne que j'ai bloquée");
ok(JSON.stringify(call("ana", { p_kind: "person", p_user_id: id("eve"), p_query: "eve" })) === JSON.stringify(call("ana", { p_kind: "person", p_user_id: id(7) })), "une personne qui m'a bloqué : même réponse que si elle n'existait pas");
sql(`insert into friend_lookups select '${id("ana")}' from generate_series(1, 30)`);
r = call("ana", { p_kind: "person", p_user_id: id(7), p_query: "rien" }); ok(!r.ok && r.code === "limit" && /recherches/.test(r.error), "limite des recherches : dite, sans erreur technique");

// ---------- commentaire ----------
reset();
i = uuid(); r = call("ana", { p_id: i, p_kind: "person", p_comment_id: C(1) }); l = row(i);
ok(r.ok && l.reported_id === id("cleo") && l.comment_text === "méchant <b>commentaire</b>", "commentaire : auteur retrouvé par le serveur, texte copié");
ok(!JSON.stringify(r).includes(id("cleo").slice(0, 8)), "l'identité de l'auteur n'est pas renvoyée");
ok(!call("ana", { p_kind: "person", p_comment_id: C(2) }).ok && !call("ana", { p_kind: "person", p_comment_id: C(9) }).ok, "commentaire que je ne vois pas, ou disparu : refusé");
ok(!call("ana", { p_kind: "person", p_comment_id: C(3) }).ok, "mon propre commentaire : refusé");
sql(`insert into user_blocks (blocker, blocked) values ('${id("cleo")}', '${id("ana")}')`);
ok(!call("ana", { p_kind: "person", p_comment_id: C(1) }).ok, "auteur qui m'a bloqué : refusé");

// ---------- bloquer aussi ----------
reset();
r = call("ana", { p_kind: "person", p_comment_id: C(1), p_block: true });
ok(r.ok && r.blocked && sql("select name from user_blocks") === "CLEO", "bloquer l'auteur d'un commentaire, même sans être ami (prénom seul gardé)");
r = call("ana", { p_kind: "person", p_user_id: id("bob"), p_block: true });
ok(r.ok && r.blocked && sql(`select count(*) from friendships where user_a = '${id("ana")}'`) === "0", "bloquer un ami : l'amitié s'arrête");
r = call("ana", { p_kind: "person", p_user_id: id("eve"), p_query: "eve", p_block: true }); ok(r.ok && r.blocked, "bloquer une personne trouvée par la recherche");
reset(); sql(`insert into friendships (user_a, user_b, status, requested_by) values ('${id("ana")}', '${id("bob")}', 'accepted', '${id("ana")}'); insert into friend_lookups select '${id("ana")}' from generate_series(1, 30)`);
i = uuid(); r = call("ana", { p_id: i, p_kind: "person", p_comment_id: C(1), p_block: true });
ok(r.ok && r.blocked === false && row(i), "blocage impossible : c'est dit, et le message est gardé quand même");

// ---------- effacement et export ----------
let mine = raw(`set app.uid = '${id("ana")}'; set role authenticated; select public.get_my_reports();`).stdout;
ok(JSON.parse(mine).length === 1 && !mine.includes(id("cleo")) && !/reported|cleo/i.test(mine), "export : mes messages, sans l'identité de la personne visée");
ok(JSON.parse(raw(`set app.uid = '${id("cleo")}'; set role authenticated; select public.get_my_reports();`).stdout).length === 0, "la personne visée ne voit rien dans le sien");
sql(`delete from auth.users where id = '${id("cleo")}'`); l = row(i);
ok(l && l.reported_id === null && l.comment_text === null, "la personne visée supprime son compte : son nom et son commentaire partent, le message reste");
sql(`insert into reports (id, user_id, kind, message, created_at, sent_at) values ('${uuid()}', '${id("eve")}', 'bug', 'ancien', now() - interval '91 days', now() - interval '91 days'), ('${uuid()}', '${id("eve")}', 'bug', 'attend', now() - interval '100 days', null), ('${uuid()}', '${id("eve")}', 'bug', 'trop vieux', now() - interval '7 months', null)`);
sql(sql("select command from cron.job where jobname = 'calosport-clean-reports'"));
ok(sql(`select string_agg(message, ',') from reports where user_id = '${id("eve")}'`) === "attend", "ménage : 90 jours après l'envoi, 6 mois au plus ; un message pas encore parti est gardé");
sql(`delete from auth.users where id = '${id("eve")}'`); ok(sql("select count(*) from reports where message = 'attend'") === "0", "compte supprimé : ses messages aussi");

// ---------- tâche planifiée ----------
const cron = sql("select command from cron.job where jobname = 'calosport-send-reports'");
sql("update reports set next_try_at = now(); delete from net.calls;"); raw(cron);
ok(sql("select url || (headers ->> 'x-cron-secret') from net.calls").endsWith("/functions/v1/send-reportsle-secret"), "tâche : appelle la fonction avec le secret");
sql("update reports set sent_at = now(); delete from net.calls;"); raw(cron); ok(sql("select count(*) from net.calls") === "0", "tâche : aucun appel quand il n'y a rien à envoyer");

// ---------- fonction send-reports ----------
reset();
sql(`insert into reports (id, user_id, kind, message, wants_reply, reported_id, comment_text, created_at) values ('${id(6)}', '${id("ana")}', 'person', $q$<script>alert(1)</script> {{contact.EMAIL}} %NAME%\nBcc: x@y.z$q$, true, '${id("bob")}', $q$<img src=x> & "$q$, now() - interval '1 minute'), ('${uuid()}', '${id("dan")}', 'bug', 'sans réponse', false, null, null, now())`);
fs.writeFileSync(path.join(dir, "f.ts"), read("supabase/functions/send-reports/index.ts").replace(/^import \{ createClient \} from .*$/m, "const { createClient } = globalThis.__fake;"));
fs.writeFileSync(path.join(dir, "run.mjs"), `
import { spawnSync } from "node:child_process";
const [bin, dir, plan] = process.argv.slice(2), P = JSON.parse(plan), out = [], logs = [];
const sql = (s) => { const r = spawnSync(bin + "/psql", ["-h", dir, "-U", "postgres", "-d", "postgres", "-qAtX"], { input: "set role service_role;" + s, encoding: "utf8" }); if (r.status || r.stderr) throw new Error(r.stderr); return r.stdout.trim(); };
globalThis.__fake = { createClient: () => ({ rpc: async (n, a = {}) => { const v = sql("select public." + n + "(" + Object.entries(a).map(([k, x]) => k + " => " + (typeof x === "number" ? x : "'" + x + "'")).join(", ") + ");"); return { data: n === "is_cron_secret" ? v === "t" : v ? JSON.parse(v) : null, error: null }; } }) };
let h; globalThis.Deno = { env: { get: k => k === "BREVO_API_KEY" ? P.key : k === "REPORT_FROM" ? "" : "x" }, serve: f => { h = f; } };
globalThis.fetch = async (u, o) => { const st = P.answers.shift(); out.push({ u, key: o.headers["api-key"], body: JSON.parse(o.body) }); if (st === "coupure") throw new Error("réseau"); return new Response(st === "doublon" ? '{"message":"idempotency key already used"}' : "{}", { status: st === "doublon" ? 400 : st }); };
console.error = (...a) => logs.push(a.join(" "));
await import("./f.ts");
const res = await h(new Request("http://x", { method: "POST", headers: { "x-cron-secret": P.secret ?? "le-secret" } }));
console.log(JSON.stringify({ status: res.status, res: await res.json(), out, logs }));`);
const send = (o) => { const x = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", path.join(dir, "run.mjs"), BIN, dir, JSON.stringify({ key: "cle", answers: [201, 201], ...o })], { encoding: "utf8" }); if (x.status) throw new Error(x.stderr); return JSON.parse(x.stdout); };
const again = () => sql("update reports set next_try_at = now()"), waiting = () => +sql("select count(*) from reports where sent_at is null");
r = send({ secret: "faux" }); ok(r.status === 401 && !r.out.length, "mauvais secret : refusé"); r = send({ secret: "" }); ok(r.status === 401, "sans secret : refusé");
r = send({ key: "" }); ok(r.status === 200 && !r.out.length && waiting() === 2 && sql("select sum(attempts) from reports") === "0", "clé absente : rien n'est pris, les messages attendent");
r = send({ answers: [401, "coupure"] }); ok(r.res.failed === 2 && waiting() === 2 && !/alert|exemple|cle\b/.test(r.logs.join(" ")), "service en panne : messages gardés, rien de personnel dans les journaux");
ok(!send({}).out.length, "pas de nouvel essai avant quelques minutes");
again(); r = send({});
ok(r.res.sent === 2 && waiting() === 0, "nouvel essai : tout part");
const [m1, m2] = r.out.map(x => x.body);
ok(r.out[0].u === "https://api.brevo.com/v3/smtp/email" && r.out[0].key === "cle" && m1.to.length === 1 && m1.to[0].email === "contact@calosport.fr" && !m1.cc && !m1.bcc, "destinataire unique : contact@calosport.fr");
ok(m1.subject === "[Calosport] Une personne ou un contenu (n° 66666666)", "objet sans aucun texte saisi");
ok(!/<script|<img|\{\{|%NAME/.test(m1.htmlContent) && /&#60;script&#62;/.test(m1.htmlContent) && /@bob/.test(m1.htmlContent), "texte neutralisé dans le mail, personne visée indiquée");
ok(m1.replyTo.email === "ana@exemple.test" && /ana@exemple/.test(m1.htmlContent), "réponse demandée : adresse donnée");
ok(!m2.replyTo && !/exemple\.test|dan/i.test(JSON.stringify(m2)), "réponse non demandée : ni adresse ni nom de l'auteur");
if (process.env.SHOW) console.log(m1.htmlContent);
ok(!send({}).out.length, "déjà envoyé : ne repart pas");
sql("update reports set sent_at = null"); again(); r = send({ answers: ["doublon", 201] }); ok(waiting() === 0, "doublon reconnu par le service : considéré comme envoyé");
sql(`insert into reports (id, user_id, kind, message, sent_at) select gen_random_uuid(), '${id("ana")}', 'bug', 'plein', now() from generate_series(1, 58); insert into reports (id, user_id, kind, message) values ('${uuid()}', '${id("ana")}', 'bug', 'attend son tour')`);
ok(!send({}).out.length && waiting() === 1, "60 mails par 24 heures au plus : le suivant attend");
sql(`update auth.users set email = E'a@b.fr\\nBcc: z@z.fr'; delete from reports where message = 'plein'; update reports set wants_reply = true;`); again(); r = send({ answers: [201] });
ok(r.out.length === 1 && !r.out[0].body.replyTo, "adresse mal formée : jamais mise en réponse");
console.log(bad ? bad + " échec(s)" : "Tout est bon."); process.exit(bad ? 1 : 0);
