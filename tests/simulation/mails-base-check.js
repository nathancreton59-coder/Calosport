// Mails de conseils (schema_v91), côté serveur : vraie migration dans un Postgres local jetable, puis vraie fonction send-mails
// avec un faux service d'envoi, et rappel « premier pas » de send-reminders. Aucun accès à la vraie base ni à Brevo.
// Lancer : node tests/simulation/mails-base-check.js   (Node 22+, PostgreSQL installé, lancé en root)
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync, spawnSync } = require("child_process");
const ROOT = path.join(__dirname, "../.."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
let bad = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) bad++; };
const bins = fs.existsSync("/usr/lib/postgresql") ? fs.readdirSync("/usr/lib/postgresql").sort().map(v => `/usr/lib/postgresql/${v}/bin`) : [];
if (!bins.length){ console.log("PostgreSQL absent : test impossible ici."); process.exit(2); }
const BIN = bins.pop(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "mails-")), data = path.join(dir, "d");
fs.chmodSync(dir, 0o777);
const as = (cmd, args, o = {}) => process.getuid() === 0 ? execFileSync("setpriv", ["--reuid=postgres", "--regid=postgres", "--clear-groups", cmd, ...args], o) : execFileSync(cmd, args, o);
process.on("exit", () => { try { as(BIN + "/pg_ctl", ["-D", data, "-m", "immediate", "stop"], { stdio: "ignore" }); } catch (e){} fs.rmSync(dir, { recursive: true, force: true }); });
as(BIN + "/initdb", ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C.UTF-8"], { stdio: "ignore", cwd: dir });
as(BIN + "/pg_ctl", ["-D", data, "-o", `-c listen_addresses='' -k ${dir}`, "-l", path.join(dir, "log"), "-w", "start"], { stdio: "ignore", cwd: dir });
const raw = s => spawnSync(BIN + "/psql", ["-h", dir, "-U", "postgres", "-d", "postgres", "-qAtX", "-v", "ON_ERROR_STOP=1"], { input: s, encoding: "utf8" });
const sql = s => { const r = raw(s); if (r.status) throw new Error(r.stderr + "\n" + s.slice(0, 300)); return r.stdout.trim(); };
sql(`create role anon; create role authenticated; create role service_role;
create schema auth; create schema vault; create schema cron; create schema net; grant usage on schema public, auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, last_sign_in_at timestamptz);
create table auth.sessions (user_id uuid, updated_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
create table vault.decrypted_secrets (name text, decrypted_secret text);
create table cron.job (jobname text, schedule text, command text);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ insert into cron.job values (a, b, c); select 1::bigint $$;
create table profiles (id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz, app_mode text, lang text, pause_periods jsonb, health_consent_at timestamptz, onboarding_completed boolean);
create table meals (user_id uuid); create table workouts (user_id uuid, completed boolean);
alter default privileges in schema public revoke execute on functions from public;`);
sql(read("supabase/migrations/schema_v91.sql"));
ok(true, "la migration passe");

const id = n => `${String(n).repeat(8)}-0000-4000-8000-000000000000`, T0 = "2027-01-04T09:00:00Z";   // 10 h à Paris
const at = h => new Date(Date.parse(T0) + h * 3600e3).toISOString();
const user = (n, { created = T0, mode = "both", lang = "fr", pause = "null", consent = "now()", mail = "now()", onb = true, visit = T0 } = {}) => sql(`delete from auth.users where id = '${id(n)}';
insert into auth.users values ('${id(n)}', 'u${n}@exemple.test', ${mail}, '${visit}'); insert into profiles values ('${id(n)}', '${created}', '${mode}', '${lang}', ${pause}, ${consent}, ${onb});`);
const sub = (n, when = T0) => sql(`insert into mail_subscribers (user_id, source, consent_at) values ('${id(n)}', 'onboarding', '${when}')`);
const claim = (h, lim = 20) => JSON.parse(sql(`select claim_mails(${lim}, '${at(h)}')`));
const sent = () => sql("update mail_sends set sent_at = created_at where sent_at is null");
const wipe = () => sql("delete from auth.users; delete from meals; delete from workouts; delete from news_campaigns; delete from auth.sessions");
const codes = r => r.map(x => x.email[1] + x.code).sort().join(" ");

// ---------- mon choix ----------
user(1);
const rpc = (n, q, role = "authenticated") => raw(`set app.uid = '${n ? id(n) : ""}'; set role ${role}; select ${q};`);
ok(JSON.parse(rpc(1, "get_news_mail()").stdout).on === false, "coupé au départ");
rpc(1, "set_news_mail(true, 'onboarding')"); const g = JSON.parse(rpc(1, "get_news_mail()").stdout);
ok(g.on && !!g.consent_at, "case cochée : accord daté");
rpc(1, "set_news_mail(true)"); ok(JSON.parse(rpc(1, "get_news_mail()").stdout).consent_at === g.consent_at, "déjà inscrit : date de l'accord gardée");
rpc(1, "set_news_mail(false)"); ok(JSON.parse(rpc(1, "get_news_mail()").stdout).on === false, "coupé dans les Réglages");
ok(rpc(null, "set_news_mail(true)").status !== 0 && rpc(1, "set_news_mail(true)", "anon").status !== 0, "refusé sans compte");
for (const q of ["claim_mails()", `stop_news_mail('${id(1)}')`, `mark_mail_sent('${id(1)}')`, "(select count(*) from mail_subscribers)", "(select count(*) from mail_sends)", "(select count(*) from news_campaigns)"]) ok(rpc(1, q).status !== 0, "fermé à l'appli : " + q);

// ---------- les 4 premiers mails ----------
wipe(); user(1); user(2, { mode: "sport", lang: "en" }); user(3); sub(1); sub(2);   // 3 : jamais inscrite
ok(claim(-3).length === 0 && claim(12).length === 0, "rien avant 9 h ni après 20 h (heure de Paris)");
let r = claim(0);
ok(codes(r) === "1welcome1 2welcome1", "jour 0 : premier pas, seulement aux inscrits : " + codes(r));
ok(r.find(x => x.email[1] === "2").lang === "en" && r.find(x => x.email[1] === "2").mode === "sport", "langue et usage transmis");
sent(); ok(claim(0.5).length === 0, "jamais deux fois");
sql(`insert into workouts values ('${id(2)}', true)`);
r = claim(25); ok(codes(r) === "1welcome2", "24 h sans rien noter : une relance, pas à celui qui a commencé : " + codes(r)); sent();
ok(claim(26).length === 0, "une seule relance");
r = claim(49); ok(codes(r) === "1welcome3", "jour 2 : séance, sauf si elle est déjà faite : " + codes(r)); sent();
r = claim(6 * 24 + 1); ok(codes(r) === "2welcome4", "jour 6 : bilan, seulement si quelque chose est noté : " + codes(r)); sent();
ok(claim(7 * 24 + 2).length === 0 && sql(`select max(n) from (select count(*) n from mail_sends group by user_id) x`) <= 4, "4 mails au plus");

// ---------- à qui on n'écrit pas ----------
wipe();
user(1, { consent: "null" }); user(2, { mail: "null" }); user(3, { onb: false }); user(4, { pause: `'[{"start":"2027-01-01","end":"2027-01-10"}]'` }); user(5); user(6, { created: at(-24 * 40) }); user(7);
for (const n of [1, 2, 3, 4, 5, 6, 7]) sub(n);
sql(`update mail_subscribers set stopped_at = now() where user_id = '${id(5)}'`);
r = claim(0); ok(codes(r) === "7welcome1", "pas d'accord santé, mail non confirmé, inscription non finie, pause, désinscrit, ancien compte : rien : " + codes(r));

// ---------- nouvelles ----------
wipe(); const old = { created: at(-24 * 90) };
user(1, old); user(2, { ...old, mode: "sport" }); user(3, { ...old, visit: at(-24 * 70) }); user(4, { ...old, mode: "nutrition" }); user(5, { ...old, visit: at(-24 * 70) });
sql(`insert into auth.sessions values ('${id(5)}', '${at(-24)}')`);
for (const n of [1, 2, 3, 4, 5]) sub(n, at(-24 * 80));
const news = (s, aud, ready, h) => sql(`insert into news_campaigns (subject, body, audience, ready, send_after) values ('${s}', 'Un texte assez long pour passer.', '${aud}', ${ready}, '${at(h)}')`);
news("Pas prête", "all", false, -1); ok(claim(0).length === 0, "nouvelle non validée : rien ne part");
news("Sport", "sport", true, -1);
r = claim(0); ok(codes(r) === "1news 2news 5news", "nouvelle « sport » : ni nutrition seule, ni absent depuis 60 jours ; session récente comptée : " + codes(r)); sent();
news("Tout le monde", "all", true, 0);
r = claim(1); ok(codes(r) === "4news", "une par semaine au plus : " + codes(r)); sent();
ok(claim(24 * 4).length === 0, "pas la même semaine");
news("Suivante", "all", true, 24 * 7);
ok(codes(claim(24 * 7 + 1)) === "1news 2news 4news 5news", "la semaine d'après"); 
ok(raw("insert into news_campaigns (subject, body, url) values ('Titre', 'Un texte assez long pour passer.', 'https://calosport.fr.pirate.test/')").status !== 0, "lien vers un autre site refusé");

// ---------- pannes et plafond ----------
wipe(); user(1); sub(1); claim(0);
ok(claim(0.5).length === 0 && claim(1.1).length === 1 && claim(2.2).length === 1 && claim(3.3).length === 0, "envoi raté : 2 nouveaux essais, à une heure d'écart");
wipe(); user(1); sub(1); claim(0); sql(`update mail_subscribers set stopped_at = now()`); ok(claim(1.1).length === 0, "désinscrit entre-temps : pas de nouvel essai");
wipe(); user(1); sub(1); sql(`insert into mail_sends (user_id, code, created_at, sent_at) select '${id(1)}', 'x' || g, '${at(-1)}', '${at(-1)}' from generate_series(1, 100) g`);
user(2); sub(2); ok(claim(0).length === 0, "100 mails par 24 h au plus");
wipe(); for (const n of [1, 2, 3]){ user(n); sub(n); } ok(claim(0, 2).length === 2, "limite par passage respectée");
sql(`delete from auth.users where id = '${id(1)}'`); ok(sql("select count(*) from mail_subscribers") === "2" && sql(`select count(*) from mail_sends where user_id = '${id(1)}'`) === "0", "compte supprimé : tout est effacé");

// ---------- vraie fonction send-mails, faux service d'envoi ----------
const claims = [
  ...["welcome1", "welcome2", "welcome3", "welcome4"].flatMap(code => ["fr", "en"].flatMap(lang => ["both", "nutrition", "sport"].map(mode => ({ id: `${code}-${lang}-${mode}`, code, email: "a@exemple.test", token: id(1), lang, mode, news: null })))),
  { id: "n", code: "news", email: "a@exemple.test", token: id(1), lang: "fr", mode: "both", news: { subject: "Du <b>neuf</b> {{ x }}", body: "Un {{ secret }} <script>\n\nDeux", button: "Voir", url: "https://calosport.fr/recettes.html" } },
  { id: "p", code: "news", email: "a@exemple.test", token: id(1), lang: "fr", mode: "both", news: { subject: "Piège", body: "x", button: "x", url: "https://ailleurs.test/" } },
];
let ts = read("supabase/functions/send-mails/index.ts").replace(/^import \{ createClient \} from .*$/m, "const { createClient } = globalThis.__fake;");
fs.writeFileSync(path.join(dir, "sm.ts"), ts);
fs.writeFileSync(path.join(dir, "run.mjs"), `
const calls = [], mails = []; let status = 201;
globalThis.__fake = { createClient: () => ({ rpc: async (n, a) => { calls.push([n, a]); return { data: n === "is_cron_secret" ? a.p_secret === "s" : n === "claim_mails" ? ${JSON.stringify(claims)} : null, error: null }; } }) };
let h; globalThis.Deno = { env: { get: k => k === "SUPABASE_URL" ? "https://x.supabase.co" : "cle" }, serve: f => { h = f; } };
globalThis.fetch = async (u, o) => { mails.push([u, JSON.parse(o.body)]); return new Response("{}", { status }); };
console.error = () => {};
await import("./sm.ts");
const go = async (m, q = "", hd = {}) => { const r = await h(new Request("https://f.test/send-mails" + q, { method: m, headers: hd })); return { s: r.status, l: r.headers.get("location"), b: await r.text() }; };
const out = {}; const T = "${id(1)}";
out.noSecret = (await go("POST", "", { "x-cron-secret": "faux" })).s; out.none = mails.length;
out.get = await go("GET", "?u=" + T); out.stopAfterGet = calls.filter(c => c[0] === "stop_news_mail").length;
out.post = await go("POST", "?u=" + T); out.stopAfterPost = calls.filter(c => c[0] === "stop_news_mail").length;
out.bad = (await go("POST", "?u=nimporte")).s;
out.run = await go("POST", "", { "x-cron-secret": "s" }); out.mails = mails.slice(); out.marked = calls.filter(c => c[0] === "mark_mail_sent").length;
calls.length = 0; status = 500; await go("POST", "", { "x-cron-secret": "s" }); out.markedDown = calls.filter(c => c[0] === "mark_mail_sent").length;
process.stdout.write(JSON.stringify(out));`);
const o = JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", path.join(dir, "run.mjs")], { encoding: "utf8" }));
ok(o.noSecret === 401 && o.none === 0, "sans le secret : refusé, rien ne part");
ok(o.get.s === 302 && o.get.l === `https://calosport.fr/desabonnement.html#${id(1)}` && o.stopAfterGet === 0, "lien ouvert par un robot : rien ne change");
ok(o.post.s === 200 && o.stopAfterPost === 1 && o.bad === 400, "désinscription en un appui, jeton mal formé refusé");
ok(o.mails.length === 25 && o.marked === 25 && o.markedDown === 0, `${o.mails.length} mails envoyés, lien vers un autre site jamais envoyé, panne = pas marqué envoyé`);
const M = o.mails.map(x => x[1]);
ok(M.every(m => m.htmlContent.includes("desabonnement.html#") && m.textContent.includes("desabonnement.html#") && /One-Click/.test(m.headers["List-Unsubscribe-Post"]) && m.sender.email === "contact@calosport.fr"), "lien de désinscription dans chaque mail");
const n = M.find(m => m.headers.idempotencyKey === "n"); ok(!/<script>|\{\{|<b>neuf/.test(n.htmlContent) && !/[{}]/.test(n.subject), "texte d'une nouvelle neutralisé");
ok(M.filter(m => /-en-/.test(m.headers.idempotencyKey)).every(m => !/[éèêç]/.test(m.textContent)) && M.filter(m => /-sport$/.test(m.headers.idempotencyKey)).every(m => !/repas|meal|recette|recipe/i.test(m.textContent)) && M.filter(m => /-nutrition$/.test(m.headers.idempotencyKey)).every(m => !/séance|workout/i.test(m.textContent)), "anglais complet, textes selon l'usage choisi");
if (process.env.SHOTS) M.forEach(m => fs.writeFileSync(path.join(process.env.SHOTS, `mail-${m.headers.idempotencyKey}.html`), m.htmlContent));
for (const p of new Set(M.flatMap(m => [...m.htmlContent.matchAll(/https:&#47;|https:\/\/calosport\.fr\/([\w-]+\.html)/g)].map(x => x[1]).filter(Boolean)))) ok(fs.existsSync(path.join(ROOT, p)), "page du lien : " + p);

// ---------- rappel « premier pas » (send-reminders) ----------
ts = read("supabase/functions/send-reminders/index.ts"); const cut = (a, b) => ts.slice(ts.indexOf(a), ts.indexOf(b, ts.indexOf(a)));
fs.writeFileSync(path.join(dir, "fs.ts"), `type Sub = any; const langOf = (p: any) => p?.lang === "en" ? "en" : "fr"; export const out: any[] = []; const dup = new Set();
const rows: any = { meals: ["mange"], workouts: ["sport"] };
const admin: any = { from: (t: string) => ({ select: () => ({ eq: (_: string, id: string) => ({ limit: async () => ({ data: rows[t].includes(id) ? [1] : [], error: null }) }) }), insert: async (r: any) => dup.has(r.user_id) ? { error: 1 } : (dup.add(r.user_id), { error: null }) }) };
const sendTo = async (_: any, m: any) => { out.push(m); return 1; };
` + cut("const START_HOUR", "// ---------- rappels planifiés").replace("async function runFirstStep", "export async function runFirstStep"));
fs.writeFileSync(path.join(dir, "fs.mjs"), `import { runFirstStep, out } from "./fs.ts"; const now = new Date("2027-01-04T17:05:00Z"), h = x => new Date(now - x * 3600e3).toISOString();
const p = (id, age, x = {}) => ({ id, created_at: h(age), health_consent_at: "x", onboarding_completed: true, notifications_enabled: true, ...x });
const L = [p("a", 30), p("b", 5), p("c", 60), p("mange", 30), p("sport", 30), p("d", 30, { notifications_enabled: false }), p("e", 30, { health_consent_at: null }), p("f", 30, { lang: "en", app_mode: "sport" })];
await runFirstStep(L, new Map(), "2027-01-04", now); await runFirstStep(L, new Map(), "2027-01-04", now); process.stdout.write(JSON.stringify(out));`);
const f = JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", path.join(dir, "fs.mjs")], { encoding: "utf8" }));
ok(f.length === 2 && /repas/.test(f[0].body) && /program/.test(f[1].body) && f[1].url === "sport.html", "rappel « premier pas » : une fois, entre 24 et 48 h, selon l'usage et la langue");
console.log(bad ? bad + " échec(s)" : "Tout est bon"); process.exit(bad ? 1 : 0);
