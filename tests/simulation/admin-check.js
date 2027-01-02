// Espace administrateur (admin.html, schema_v92) : vraie migration dans un Postgres local jetable, puis vraie page dans un navigateur
// nourrie par la vraie réponse de la fonction. Aucun accès à la vraie base.
// Lancer : node tests/simulation/admin-check.js (Node 22+, PostgreSQL installé). SHOTS=dossier pour les captures.
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http");
const { execFileSync, spawnSync } = require("child_process");
const ROOT = path.join(__dirname, "../.."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
let bad = 0; const ok = (c, m) => { console.log((c ? "OK    " : "ÉCHEC ") + m); if (!c) bad++; };

const bins = fs.existsSync("/usr/lib/postgresql") ? fs.readdirSync("/usr/lib/postgresql").sort().map(v => `/usr/lib/postgresql/${v}/bin`) : [];
if (!bins.length){ console.log("PostgreSQL absent : test impossible ici."); process.exit(2); }
const BIN = bins.pop(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "admin-")), data = path.join(dir, "d");
fs.chmodSync(dir, 0o777);
const as = (cmd, args) => process.getuid() === 0 ? execFileSync("setpriv", ["--reuid=postgres", "--regid=postgres", "--clear-groups", cmd, ...args], { stdio: "ignore", cwd: dir }) : execFileSync(cmd, args, { stdio: "ignore", cwd: dir });
process.on("exit", () => { try { as(BIN + "/pg_ctl", ["-D", data, "-m", "immediate", "stop"]); } catch (e){} fs.rmSync(dir, { recursive: true, force: true }); });
as(BIN + "/initdb", ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C.UTF-8"]);
as(BIN + "/pg_ctl", ["-D", data, "-o", `-c listen_addresses='' -k ${dir}`, "-l", path.join(dir, "log"), "-w", "start"]);
const raw = s => spawnSync(BIN + "/psql", ["-h", dir, "-U", "postgres", "-d", "postgres", "-qAtX", "-v", "ON_ERROR_STOP=1"], { input: s, encoding: "utf8" });
const sql = s => { const r = raw(s); if (r.status) throw new Error(r.stderr + "\n" + s.slice(0, 300)); return r.stdout.trim(); };

// ---------- base : seulement les colonnes lues par la fonction ----------
const T = { meals: "logged_at", water_logs: "logged_at", weight_logs: "logged_at", readiness_logs: "logged_at", sleep_logs: "created_at", step_logs: "updated_at", mood_logs: "updated_at",
  pain_reports: "created_at", body_measurements: "measured_at", progress_photos: "created_at", self_letters: "created_at", supplement_logs: "taken_at", fitness_tests: "created_at",
  strength_goals: "created_at", machine_notes: "updated_at", favorite_exercises: "created_at", exercise_library: "created_at", favorite_meals: "created_at", food_library: "created_at",
  recurring_meals: "created_at", prepared_meals: "created_at", meal_plans: "updated_at", workout_comments: "created_at", workout_reactions: "created_at" };
const W = { shopping_shares: "owner_id", friendships: "requested_by", cheers: "sender_id", challenges: "creator_id", duo_sessions: "host_id", shared_workouts: "sender_id", shared_recipes: "sender_id" };
sql(`create schema storage; create schema cron; create schema net; create table storage.objects (metadata jsonb); create table cron.job (jobid int, jobname text);
create table cron.job_run_details (jobid int, status text, start_time timestamptz); create table net._http_response (status_code int); create table reminder_sends (sent_at timestamptz); create table mail_sends (sent_at timestamptz);
create role anon; create role authenticated; create schema auth; create schema private; grant usage on schema public, auth to anon, authenticated;
create table auth.users (id uuid primary key, email text, created_at timestamptz, last_sign_in_at timestamptz, email_confirmed_at timestamptz, raw_app_meta_data jsonb default '{"provider":"email"}');
create table auth.sessions (id uuid default gen_random_uuid(), user_id uuid, refreshed_at timestamp, aal text default 'aal2', created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('app.jwt', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
create table profiles (id uuid primary key, full_name text, app_mode text default 'both', lang text default 'fr', onboarding_completed boolean, health_consent_at timestamptz, calorie_cycling boolean default false);
${Object.entries(T).map(([t, c]) => `create table ${t} (user_id uuid, ${c} timestamptz default now());`).join("\n")}
${Object.entries(W).map(([t, c]) => `create table ${t} (${c} uuid, created_at timestamptz default now());`).join("\n")}
create table workouts (user_id uuid, scheduled_at timestamptz, completed boolean, created_at timestamptz);
create table recipes (user_id uuid, kind text, created_at timestamptz); create table xp_events (user_id uuid, source text, created_at timestamptz);
create table push_subscriptions (user_id uuid); create table mail_subscribers (user_id uuid, stopped_at timestamptz);
alter table food_library add id uuid, add name text; alter table water_logs add amount_ml int default 250; alter table friendships add status text default 'accepted';
create table food_reports (handled_at timestamptz, food_id uuid, wrong text[], calories numeric, protein_g numeric, carbs_g numeric, fat_g numeric, name text, unit_label text, unit_g numeric, created_at timestamptz default now(), user_id uuid);
create table reports (kind text, message text, created_at timestamptz default now(), sent_at timestamptz);
alter default privileges in schema public revoke execute on functions from public;`);
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const user = (n, mail, ago, o = {}) => `insert into auth.users values ('${id(n)}', '${mail}', now() - interval '${ago} days', now() - interval '${ago} days', ${o.unconfirmed ? "null" : "now()"}, '{"provider":"${n % 2 ? "google" : "email"}"}');
  insert into profiles values ('${id(n)}', $q$${o.name || "Prénom" + n + " Nomsecret"}$q$, '${n % 3 ? "both" : "sport"}', 'fr', ${o.onboarded !== false}, ${o.onboarded === false ? "null" : "now()"});`;
sql(user(99, "Contact@calosport.fr", 1));
sql(read("supabase/migrations/schema_v92.sql")); ok(true, "la migration passe");

// 12 personnes, de 1 à 89 jours d'ancienneté
sql(Array.from({ length: 12 }, (_, i) => user(i + 1, `personne${i + 1}@exemple.test`, 1 + i * 8, { name: i === 2 ? "<img/src=x/onerror=window.PWNED=1> X" : "", onboarded: i !== 0 })).join("\n"));
sql(`insert into meals select ('00000000-0000-4000-8000-' || lpad(u::text, 12, '0'))::uuid, now() - d * interval '1 day' from generate_series(2, 9) u, generate_series(0, 60) d;
insert into water_logs select user_id, logged_at from meals where extract(day from logged_at)::int % 2 = 0 and user_id <> '${id(9)}';
insert into workouts select ('00000000-0000-4000-8000-' || lpad(u::text, 12, '0'))::uuid, now() - d * interval '3 day', true, now() - d * interval '3 day' from generate_series(5, 10) u, generate_series(0, 12) d;
insert into workouts values ('${id(11)}', now() + interval '3 days', false, now()), ('${id(11)}', now() + interval '3 days', true, now() - interval '400 days');
insert into mood_logs values ('${id(4)}'), ('${id(5)}'); insert into sleep_logs select ('00000000-0000-4000-8000-' || lpad(u::text, 12, '0'))::uuid from generate_series(2, 7) u;
insert into cheers values ('${id(6)}'); insert into food_library values (null), ('${id(3)}'); insert into food_library (id, name) values ('${id(500)}', 'Riz blanc cuit'); insert into food_reports (handled_at, food_id, wrong, calories, name, user_id) values (null, '${id(500)}', '{calories,nom}', 130, '<b>Riz</b>', '${id(3)}'), (now(), '${id(500)}', '{nom}', null, null, '${id(3)}');
insert into reports (kind, message, sent_at) values ('bug', 'message-prive', now()), ('idea', 'message-prive', now()); insert into storage.objects values ('{"size": 3145728}');
insert into cron.job values (1, 'calosport-send-reminders'), (2, 'calosport-send-reports'), (3, 'calosport-send-mails'), (4, 'autre'); insert into cron.job_run_details values (1, 'succeeded', now()), (2, 'succeeded', now() - interval '3 hours'), (2, 'failed', now());
insert into net._http_response values (200), (500);
insert into meals values ('${id(99)}'); insert into auth.sessions (user_id, refreshed_at) values ('${id(12)}', now() at time zone 'utc');`);

const S = n => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`, jwtOf = (aal, sid) => `set app.jwt = '${JSON.stringify({ aal, session_id: S(sid) })}';`;
const call = (who, days = 30, role = "authenticated", aal = "aal2", fn = `get_admin_stats(${days})`, sid = 1) => { const r = raw(`set app.uid = '${who || ""}'; set request.headers = '{"user-agent":"Mozilla/5.0 (Linux; Android 15) Chrome/140.0"}'; ${jwtOf(aal, sid)} set role ${role}; select public.${fn};`); return r.status ? { err: r.stderr } : JSON.parse(r.stdout); };
ok(/Accès refusé/.test(call(id(1)).err) && /Accès refusé/.test(call("").err), "compte ordinaire ou sans compte : refusé");
ok(/permission denied/.test(call(id(99), 30, "anon").err), "visiteur non connecté : fonction fermée");
ok(/Code requis/.test(call(id(99), 30, "authenticated", "aal1").err) && /Code requis/.test(call(id(99), 30, "authenticated", "aal1", "admin_open()").err), "mot de passe sans le code à usage unique : rien n'est renvoyé");
ok(/Accès refusé/.test(call(id(1), 30, "authenticated", "aal1").err) && /Accès refusé/.test(call(id(1), 30, "authenticated", "aal2", "admin_open()").err), "compte ordinaire : refusé sans lui demander de code");
sql(`insert into auth.sessions (id, user_id, aal) values ('${S(1)}', '${id(99)}', 'aal2'), ('${S(2)}', '${id(99)}', 'aal1')`);
call(id(99), 30, "authenticated", "aal2", "admin_open()", 3); call(id(99), 30, "authenticated", "aal2", "admin_open()"); const o = call(id(99), 30, "authenticated", "aal2", "admin_open()");
ok(o.logins.length === 2 && o.logins.filter(l => l.here).length === 1 && /Android/.test(o.logins[0].agent) && o.others === 1 && o.no_code === 1, "historique : une ligne par connexion, connexion sans code repérée");
const no = s => raw(`set app.uid = '${id(1)}'; set role authenticated; ${s}`).status !== 0;
ok(no("select * from private.admin_logins") && no("select private.require_admin()") && no("select * from private.admins") && no(`insert into private.admins values ('${id(1)}')`), "liste des administrateurs : ni lisible ni modifiable depuis l'appli");
sql(`update auth.users set email = 'contact@calosport.fr' where id = '${id(1)}'`);
ok(/Accès refusé/.test(call(id(1)).err), "la même adresse sur un autre compte ne donne aucun droit");
sql(`update auth.users set email = 'personne1@exemple.test' where id = '${id(1)}'`);

const s = call(id(99)), f = k => s.features.find(x => x.k === k), S7 = call(id(99), 7), S90 = call(id(99), 90);
ok(s.total === 12 && s.new === 4 && s.new_before === 4, `comptes ${s.total}, nouveaux ${s.new}, période d'avant ${s.new_before} (administrateur non compté)`);
ok(s.active === 10 && f("meals").people === 8 && f("meals").ever === 8, `actives ${s.active}, repas ${f("meals").people}`);
ok(f("workouts").people === 6 && f("planned").people === 1 && f("cheers").people === 1 && f("own_foods").people === 1, "séances, séances prévues, encouragements, aliments créés");
ok(f("mood").people === null && f("mood").uses === null && f("mood").ever === null && f("pain").people === 0 && f("sleep").people === 6, "fonction délicate sous 5 personnes : chiffre non transmis ; 0 et 6 affichés");
ok(s.chart.length === 30 && S7.chart.length === 7 && S90.unit === "week" && S90.chart.length >= 13 && S90.chart.length <= 14 && s.chart.reduce((a, c) => a + c.new, 0) === s.new, "graphiques : 7 et 30 jours, 13 ou 14 semaines, total exact");
ok(call(id(99), 100000).days === 30 && call(id(99), "null").days === 30, "période inconnue : 30 jours");
ok(s.steps.onboarded === 11 && s.steps.old === 11 && s.steps.first === 9 && s.todo.foods === 1, "parcours et aliments à vérifier " + JSON.stringify(s.steps));
ok(s.people.length === 12 && s.people[0].mail === "pe…@exemple.test" && s.people[0].step === "created" && s.people[1].step === "used" && s.people[11].seen > s.people[10].since.slice(0, 10), "inscrits : du plus récent au plus ancien, adresse masquée, dernière visite");
ok(s.steps.back30 >= 7 && s.steps.old30 === 8 && JSON.stringify(Object.entries(s.stages).sort()) === '[["created",1],["ready",2],["used",9]]', "retour après un mois, étape de chaque compte " + JSON.stringify([s.steps, s.stages]));
ok(s.week.length === 7 && s.hours.length === 8 && s.hours.reduce((a, b) => a + b) >= s.week.reduce((a, b) => a + b) && s.today === 10, `jours et heures d'utilisation, actives aujourd'hui ${s.today}, inactives ${s.away}`);
ok(f("mood").before === 0 && f("meals").before === 5 && s.totals.workouts > 0 && s.totals.litres > 0, "période d'avant et totaux");
ok(s.todo.food_list.length === 1 && s.todo.food_list[0].food === "Riz blanc cuit" && s.todo.kinds.bug === 1 && !/message-prive|user_id/.test(JSON.stringify(s)), "aliment signalé sans son auteur, messages comptés sans leur texte");
ok(s.state.files === 3145728 && s.state.jobs.length === 3 && s.state.refused === 1 && s.state.db > 0, "état de l'appli");
ok(!/Nomsecret|personne\d|00000000-0000/.test(JSON.stringify(s)), "ni nom de famille, ni adresse complète, ni identifiant dans la réponse");
const names = [...read("admin.js").match(/const FEATURES = \{([\s\S]*?)\n\};/)[1].matchAll(/(\w+): "/g)].map(m => m[1]).sort();
ok(names.join() === s.features.map(x => x.k).sort().join(), `chaque fonctionnalité a son nom (${names.length})`);

// ---------- Paiements : vraie migration de Calosport+ (dans le dépôt, sinon sur sa branche) puis schema_v94 ----------
const plusSql = (() => { const d = path.join(ROOT, "supabase/migrations"); for (const f of fs.readdirSync(d)) { const t = fs.readFileSync(path.join(d, f), "utf8"); if (/create table public\.plus_accounts/.test(t)) return t; }
  const g = spawnSync("git", ["show", "origin/claude/project-thread-4exlv6:supabase/migrations/schema_v92.sql"], { cwd: ROOT, encoding: "utf8" }); return g.status ? null : g.stdout; })();
const rpc = (who, fn, a = {}, aal = "aal2") => { const lit = v => v == null ? "null" : `$q$${v}$q$`; return call(who, 0, "authenticated", aal, `${fn}(${Object.entries(a).map(([k, v]) => `${k} => ${lit(v)}`).join(", ")})`); };
if (!plusSql) ok(false, "migration de Calosport+ introuvable (git fetch origin claude/project-thread-4exlv6)");
else {
  sql(`create role service_role bypassrls; create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text); create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ select 1::bigint $$;`);
  sql(plusSql); sql(read("supabase/migrations/schema_v94.sql")); ok(true, "Paiements : la migration passe après celle de Calosport+");
  const A = id(99), E = x => (x.err || "").split("\n")[0], src = n => rpc(id(n), "my_plus");
  for (const [f, a] of [["get_admin_plus", {}], ["admin_plus_give", { p_user: id(2), p_months: 1 }], ["admin_plus_take", { p_user: id(2) }], ["admin_plus_code", { p_code: "ABCD", p_months: 1 }], ["admin_plus_code_stop", { p_id: id(2) }], ["admin_plus_early", { p_active: true, p_places: 5, p_months: 1 }]])
    ok(/Accès refusé/.test(E(rpc(id(1), f, a))) && /Code requis/.test(E(rpc(A, f, a, "aal1"))), `${f} : refusé à un compte ordinaire, et sans le code à usage unique`);
  ok(["select * from private.plus_codes", "select private.plus_give(auth.uid(), null)", "select * from private.admin_actions", "update private.plus_early set active = true", "select private.plus_early_fill()"].every(no), "codes, historique et dons directs : fermés à l'appli");
  ok(rpc(id(2), "use_plus_code", { p_code: "ABCD" }).error === "closed" && rpc(A, "get_admin_plus").launched === false, "avant le lancement : aucun code utilisable");
  sql(`update private.plus_config set launched_at = now(); insert into plus_accounts (user_id, gift) select id, 'founder' from auth.users where id in ('${id(2)}', '${id(3)}', '${A}');
    insert into plus_accounts (user_id, sub_id, sub_plan, sub_status, sub_until) values ('${id(4)}', 's1', 'month', 'active', now() + interval '20 days'), ('${id(5)}', 's2', 'year', 'active', now() + interval '200 days');`);
  let g = rpc(A, "admin_plus_give", { p_user: id(6), p_months: null }); ok(g.plans.gift === 1 && src(6).source === "gift" && /offert \(à vie\) : Prénom6, pe…@exemple\.test/.test(g.actions[0].what), "offrir à vie, noté dans l'historique", g);
  rpc(A, "admin_plus_give", { p_user: id(7), p_months: 1 }); g = rpc(A, "admin_plus_give", { p_user: id(7), p_months: 3 }); const left = (new Date(src(7).until) - Date.now()) / 864e5; ok(left > 118 && left < 125, "mois offerts : ils s'additionnent");
  ok(/déjà Calosport\+ à vie/.test(E(rpc(A, "admin_plus_give", { p_user: id(2), p_months: 1 }))) && /paie un abonnement/.test(E(rpc(A, "admin_plus_give", { p_user: id(4), p_months: null }))) && /Durée/.test(E(rpc(A, "admin_plus_give", { p_user: id(8), p_months: 99 }))), "refus clairs : déjà à vie, abonné, durée impossible");
  ok(/Rien à retirer/.test(E(rpc(A, "admin_plus_take", { p_user: id(2) }))) && /Rien à retirer/.test(E(rpc(A, "admin_plus_take", { p_user: id(4) }))), "membre fondateur et abonné : jamais retirés");
  rpc(A, "admin_plus_take", { p_user: id(6) }); rpc(A, "admin_plus_take", { p_user: id(7) }); ok(!src(6).active && !src(7).active, "accès offerts retirés");
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  rpc(A, "admin_plus_code", { p_code: "noel 2027", p_months: 2, p_max: 2, p_ends: tomorrow }); g = rpc(A, "admin_plus_code", { p_code: "AVIE", p_months: null });
  ok(g.codes.length === 2 && g.codes.some(c => c.code === "NOEL2027" && c.max === 2 && c.ends) && g.codes.some(c => c.code === "AVIE" && !c.months && !c.max && !c.ends), "codes créés, avec et sans limite");
  ok(/existe déjà/.test(E(rpc(A, "admin_plus_code", { p_code: "Noel-2027", p_months: 1 }))) && /passée/.test(E(rpc(A, "admin_plus_code", { p_code: "VIEUX", p_months: 1, p_ends: "2020-01-01" }))) && /4 à 24/.test(E(rpc(A, "admin_plus_code", { p_code: "é!", p_months: 1 }))), "codes refusés : doublon, date passée, caractères");
  const use = (n, c) => rpc(id(n), "use_plus_code", { p_code: c });
  ok(use(6, " noel-2027 ").ok && use(6, "NOEL2027").error === "used" && use(7, "NOEL2027").ok && use(8, "NOEL2027").error === "full", "code : une fois par compte, deux personnes au plus");
  ok(use(4, "AVIE").error === "sub" && use(2, "AVIE").error === "already" && use(8, "RIEN").error === "unknown", "code refusé à un abonné, à un fondateur, code inconnu");
  ok(use(8, "AVIE").ok && src(8).source === "gift", "code à vie");
  sql(`update private.plus_codes set ends_at = now() - interval '1 second', max_uses = null where code = 'NOEL2027'`); ok(use(9, "NOEL2027").error === "ended", "code périmé");
  rpc(A, "admin_plus_code_stop", { p_id: g.codes.find(c => c.code === "AVIE").id }); ok(use(9, "AVIE").error === "unknown" && src(8).source === "gift", "code arrêté : inutilisable, les accès déjà donnés restent");
  for (let i = 0; i < 9; i++) use(9, "ESSAI" + i); ok(use(9, "AVIE").error === "tries", "pas plus de 10 essais par heure");
  // 2 fondateurs (l'administrateur ne prend pas de place) ; 3 places en plus, données aux plus anciens inscrits sans rien à vie
  g = rpc(A, "admin_plus_early", { p_active: true, p_places: 5, p_months: null });
  ok(g.early.used === 5 && [12, 11, 10].every(n => src(n).source === "gift") && !src(9).active && g.plans.life === undefined, "premiers inscrits : servis dans l'ordre, fondateurs comptés", g.early);
  rpc(A, "admin_plus_early", { p_active: true, p_places: 6, p_months: 6 }); ok(src(9).source === "trial", "une place de plus : la personne suivante");
  rpc(A, "admin_plus_early", { p_active: true, p_places: 8, p_months: 6 }); const before = rpc(A, "get_admin_plus").early.used;   // 7 et 6 : mois déjà offerts par code, servis aussi
  rpc(A, "admin_plus_early", { p_active: true, p_places: 9, p_months: 6 }); sql(user(20, "nouveau@exemple.test", 0, { onboarded: false })); const avant = src(20).active;
  sql(`update profiles set onboarding_completed = true where id = '${id(20)}'`); ok(before === 8 && !avant && src(20).source === "trial", "nouvel inscrit : servi tout seul, à la fin de son inscription");
  sql(user(21, "tard@exemple.test", 0)); ok(!src(21).active, "plus de place : rien");
  rpc(A, "admin_plus_early", { p_active: true, p_places: 100, p_months: 6 }); ok(src(21).active, "places ajoutées : servi");
  sql("alter table private.plus_early_uses rename to x"); ok(!raw(user(22, "panne@exemple.test", 0)).status, "une panne de l'offre n'empêche jamais une inscription"); sql("alter table private.x rename to plus_early_uses");
  rpc(A, "admin_plus_early", { p_active: false, p_places: 100, p_months: 6 }); sql(user(23, "apres@exemple.test", 0)); ok(!src(23).active, "offre arrêtée : plus rien pour les suivants");
  sql(`delete from auth.users where id = '${id(20)}'`); g = rpc(A, "get_admin_plus"); ok(!g.err && g.paying.month === 1 && g.paying.year === 1, "compte supprimé : tout suit", g.err);
  ok(!/Nomsecret|personne\d/.test(JSON.stringify(g)) && g.people.every(p => p.id !== A), "ni nom de famille ni adresse complète ; l'administrateur n'est pas dans la liste");
}

// ---------- page ----------
(async () => {
  const server = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split("?")[0])); if (!p.startsWith(ROOT) || !fs.existsSync(p)) return r.writeHead(404).end();
    r.setHeader("content-type", { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2" }[path.extname(p)] || "application/octet-stream"); r.end(fs.readFileSync(p)); });
  await new Promise(r => server.listen(0, r)); const url = `http://localhost:${server.address().port}/admin.html`;
  const b = await require("playwright").chromium.launch(), SH = process.env.SHOTS;
  const jwt = "x." + Buffer.from(JSON.stringify({ sub: id(99), exp: 4e9 })).toString("base64url") + ".x";
  for (const [name, w, theme] of [["ordinateur", 1280, "light"], ["telephone", 390, "dark"], ["petit", 320, "light"]]){
    const ctx = await b.newContext({ viewport: { width: w, height: 850 }, deviceScaleFactor: SH ? 2 : 1, locale: "fr-FR" }), p = await ctx.newPage();
    const errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => m.type() === "error" && !/status of 4[0-9]/.test(m.text()) && errs.push(m.text()));
    let installed = name !== "petit", admin = false, coded = false, enrolled = name !== "ordinateur", wrong = 0;
    const fac = () => ({ id: id(77), factor_type: "totp", status: enrolled ? "verified" : "unverified", friendly_name: "x" });
    const userNow = () => ({ id: id(99), email: "contact@calosport.fr", factors: enrolled ? [fac()] : [] });
    await ctx.addInitScript(t => { localStorage.setItem("calosport-theme-resolved", t); localStorage.setItem("sb-chudgiyvesnjftggbpyx-auth-token", "perso"); }, theme);
    await ctx.route("https://chudgiyvesnjftggbpyx.supabase.co/**", r => { const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
      const send = (status, j) => r.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(j) });
      if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
      const grant = { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4e9, user: userNow() };
      if (/\/challenge/.test(u)) return send(200, { id: id(78), type: "totp", expires_at: 4e9 });
      if (/\/verify/.test(u)){ if (!/123456/.test(r.request().postData())){ wrong++; return send(422, { code: "mfa_verification_failed", error_code: "mfa_verification_failed", msg: "Invalid TOTP code entered" }); }
        enrolled = coded = true; return send(200, { ...grant, user: userNow() }); }
      if (/\/factors/.test(u)) return send(200, { ...fac(), type: "totp", totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h9v9H0z"/></svg>', secret: "CLESECRETE", uri: "otpauth://x" } });
      if (/\/logout/.test(u)) return send(200, {});
      if (/\/user/.test(u)) return send(200, userNow());
      if (/plus/.test(u) && /rpc/.test(u)){ if (!plusSql || !installed) return send(404, { code: "PGRST202", message: "not found" });
        const x = rpc(id(99), u.match(/rpc\/(\w+)/)[1], JSON.parse(r.request().postData() || "{}")); return x.err ? send(400, { code: "P0001", message: x.err.split("\n")[0].replace(/^.*ERROR:\s*/, "") }) : send(200, x); }
      if (/admin_open/.test(u)) return send(200, o);
      if (/\/token/.test(u)) return /faux/.test(r.request().postData()) ? send(400, { code: "invalid_credentials", error_code: "invalid_credentials", msg: "Invalid login credentials" })
        : send(200, { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4e9, user: userNow() });
      if (/get_admin_stats/.test(u)) return admin && !coded ? send(403, { code: "42501", message: "Code requis" }) : admin ? send(200, { 7: S7, 30: s, 90: S90 }[JSON.parse(r.request().postData()).p_days]) : send(403, { code: "42501", message: "Accès refusé" });
      return send(200, {}); });
    await p.goto(url); await p.waitForSelector("#login:not([hidden])");
    const enter = async pw => { await p.fill("#mail", "contact@calosport.fr"); await p.fill("#pass", pw); await p.click("#go"); };
    if (name === "ordinateur"){
      await enter("faux"); await p.waitForFunction(() => /incorrect/.test(document.getElementById("msg").textContent)); ok(true, "mauvais mot de passe : message clair");
      await enter("bon"); await p.waitForFunction(() => /pas accès/.test(document.getElementById("msg").textContent));
      ok(await p.isHidden("#board") && !(await p.evaluate(() => sessionStorage.getItem("calosport-admin-auth"))), "compte sans droit : rien d'affiché, déconnecté de cette page");
    }
    admin = true; await enter("bon"); await p.waitForSelector("#code:not([hidden])");
    const over = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (name === "ordinateur"){
      ok(await p.isVisible("#qr") && await p.evaluate(() => document.getElementById("qr").naturalWidth > 0) && await p.textContent("#secret") === "CLESECRETE", "première fois : QR code et clé affichés");
      if (SH) await p.screenshot({ path: path.join(SH, "code.png") });
      await p.fill("#otp", "000000"); await p.click("#go2"); await p.waitForFunction(() => /pas bon/.test(document.getElementById("msg2").textContent)); ok(wrong === 1 && await p.isHidden("#board"), "mauvais code : refusé");
    } else ok(await p.isHidden("#enroll") && await over() <= 0, `${name} : ensuite, seulement le code`);
    await p.fill("#otp", "123 456"); await p.click("#go2");
    await p.waitForSelector("#board:not([hidden])"); await p.waitForFunction(() => document.querySelectorAll("#logins div").length === 2); await p.waitForSelector("#chart-new svg");
    const tab = t => p.click(`.tabs [data-tab="${t}"]`);
    for (const t of ["resume", "inscrits", "fonctions", "paiements", "messages", "securite"]){ await tab(t); if (t === "paiements" && installed) await p.waitForSelector("#pay-people li"); await p.waitForTimeout(150);
      ok(await over() <= 0 && await p.locator("[data-panel]:visible").count() === 1, `${name} : ${t}, rien ne déborde`);
      if (SH) await p.screenshot({ path: path.join(SH, `${name}-${t}.png`), fullPage: true }); }
    ok(await p.evaluate(() => localStorage.getItem("sb-chudgiyvesnjftggbpyx-auth-token")) === "perso", `${name} : compte personnel de l'appli intact`);
    if (name === "petit") ok(/pas encore installé/.test(await p.textContent("#pay-note")) && await p.isHidden("#pay"), "Calosport+ pas installé : message, rien d'autre");
    if (name === "ordinateur"){
      ok((await p.textContent("#top li")).startsWith("Repas notés") && /0 personne/.test(await p.textContent("#low li")) && /moins de 5/.test(await p.textContent("#all")), "classement : plus utilisées, moins utilisées, chiffre caché");
      ok(!(await p.evaluate(() => window.PWNED)) && /<img/.test(await p.textContent("#people")), "prénom piégé affiché comme du texte");
      ok(/Riz blanc cuit.*<b>Riz/.test(await p.textContent("#foods")) && await p.locator("#foods b").count() === 0, "aliment signalé affiché comme du texte");
      ok(await p.locator("#state .bad").count() === 3, "tâche en retard, tâche jamais passée et envoi refusé signalés");
      const rows = () => p.locator("#people tbody tr").count();
      await tab("inscrits"); await p.fill("#q", "PRENOM4"); ok(await rows() === 1, "recherche d'un prénom, sans accent ni majuscule");
      await p.fill("#q", "personne7@exemple.test"); ok(await rows() === 10 && /^12 comptes/.test(await p.textContent("#found")), "recherche d'une adresse entière : comptes possibles");
      await p.fill("#q", "zz@ailleurs.fr"); ok(await rows() === 0 && /Aucun compte/.test(await p.textContent("#found")), "recherche sans résultat");
      await p.fill("#q", ""); await p.selectOption("#who", "unfinished"); ok(await rows() === 1, "filtre : inscription pas terminée"); await p.selectOption("#who", "");
      await tab("paiements"); await p.waitForSelector("#pay-people li"); const txt = q => p.textContent(q), db1 = q => sql(q);
      await p.fill("#pq", "tard@exemple.test"); await p.fill("#pq", "prenom23"); await p.click("#pay-people button"); ok(await p.isVisible("#dlg") && /Prénom23/.test(await txt("#dlg-text")), "offrir : demande de confirmation avec le prénom");
      await p.keyboard.press("Escape"); await p.waitForTimeout(100); ok(db1(`select count(*) from plus_accounts where user_id = '${id(23)}'`) === "0", "annuler ne donne rien");
      await p.click("#pay-people button"); await p.selectOption("#dlg-months", ""); await p.click("#dlg-ok"); await p.waitForFunction(() => /Offert à vie/.test(document.getElementById("pay-people").textContent)); ok(db1(`select gift from plus_accounts where user_id = '${id(23)}'`) === "gift", "offrir à vie depuis la page");
      await p.click("#c-gen"); const made = await p.inputValue("#c-code"); await p.selectOption("#c-months", "3"); await p.click("#code-form .main-btn"); await p.waitForFunction(c => document.getElementById("codes").textContent.includes(c), made); ok(/^[A-Z2-9]{10}$/.test(made), "code généré et créé " + made);
      await p.fill("#c-code", made); await p.click("#code-form .main-btn"); await p.waitForFunction(() => /existe déjà/.test(document.getElementById("code-msg").textContent)); ok(true, "code en double : message clair");
      await p.fill("#e-places", "150"); await p.selectOption("#e-months", "12"); await p.click("#e-on"); await p.click("#dlg-ok"); await p.waitForFunction(() => /Offre active : 12 mois pour les 150/.test(document.getElementById("early-now").textContent)); ok(/Offre aux 150 premiers/.test(await txt("#actions")), "offre aux premiers inscrits activée, notée dans l'historique");
      await tab("resume"); ok(await p.locator("#todo li").count() === 4, "à regarder : " + await p.textContent("#todo")); await p.click("#todo button"); ok(await p.isVisible("#logins"), "une alerte ouvre sa rubrique");
      ok(/Chrome sur Android \(maintenant\)/.test(await p.textContent("#logins")) && /sans le code/.test(await p.textContent("#sec-note")), "historique lisible");
      await p.click("#close-others"); await p.waitForFunction(() => /C'est fait/.test(document.getElementById("sec-msg").textContent)); ok(await p.isHidden("#close-others"), "autres connexions fermées"); await tab("fonctions");
      await p.click("[data-days='90']"); await p.waitForFunction(() => /90 derniers/.test(document.getElementById("feat-sub").textContent)); ok(await p.getAttribute("[data-days='90']", "aria-pressed") === "true", "changement de période");
      await tab("inscrits"); await p.click("#more"); ok(await p.locator("#people tbody tr").count() === 12 && await p.isHidden("#more"), "voir plus");
      await p.reload(); await p.waitForSelector("#board:not([hidden])"); ok(true, "toujours connecté après un rechargement");
      await p.click("#out"); await p.waitForSelector("#login:not([hidden])"); ok(await p.locator("#people tr").count() === 0, "déconnexion : tableau effacé");
    }
    ok(!errs.length, `${name} : aucune erreur ${errs.join(" | ")}`); await ctx.close();
  }
  await b.close(); server.close(); console.log(bad ? `\n${bad} échec(s)` : "\nTout est bon"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
