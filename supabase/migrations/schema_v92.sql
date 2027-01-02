-- schema_v92 : espace administrateur (admin.html)
-- Aucune donnée existante n'est modifiée, aucune nouvelle donnée n'est collectée sur les utilisateurs :
-- tout est compté à partir de ce qui est déjà enregistré.
--
-- Le dépôt est public et la page aussi : la protection est ICI. Un seul droit, la présence du compte dans
-- private.admins, une table que ni l'appli ni l'API ne peuvent lire ou écrire. Lecture seule : rien ne permet de
-- modifier, supprimer ou ouvrir le compte de quelqu'un.
-- Jamais renvoyé : repas, poids, mesures, photos, messages, identifiant de compte, adresse e-mail complète.
-- Le mot de passe ne suffit pas : il faut aussi le code à 6 chiffres d'une appli d'authentification (session « aal2 »).
-- Chaque entrée dans la page est notée (date et appareil, un an), pour que l'administrateur repère une connexion inconnue.
-- Aliments signalés : ce qui est faux et la valeur proposée, jamais l'auteur. Messages : leur nombre par type, jamais le texte.
-- Fonctions délicates (humeur, douleurs, sommeil…) : en dessous de 5 personnes, seul « moins de 5 » est renvoyé.

create table private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table private.admins enable row level security;
revoke all on private.admins from public, anon, authenticated;

-- Le compte de contact@calosport.fr. S'il n'existe pas encore : relancer cette seule ligne après sa création.
insert into private.admins (user_id)
  select id from auth.users where lower(email) = 'contact@calosport.fr' and email_confirmed_at is not null
  on conflict do nothing;

-- Entrées dans la page : seulement celles de l'administrateur, jamais celles des utilisateurs
create table private.admin_logins (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  agent text check (char_length(agent) <= 300)
);
create index admin_logins_user_at on private.admin_logins (user_id, at desc);
alter table private.admin_logins enable row level security;
revoke all on private.admin_logins from public, anon, authenticated;

-- Seule porte d'entrée : administrateur ET code à usage unique donné pour cette session
create function private.require_admin() returns void
language plpgsql stable security definer set search_path to '' as $$
begin
  if auth.uid() is null or not exists (select 1 from private.admins a where a.user_id = auth.uid()) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'Code requis' using errcode = '42501';
  end if;
end; $$;
revoke all on function private.require_admin() from public, anon, authenticated;

-- Note l'entrée (une fois par session) et rend l'historique
create function public.admin_open() returns json
language plpgsql security definer set search_path to '' as $$
declare v_session uuid := (auth.jwt() ->> 'session_id')::uuid;
begin
  perform private.require_admin();
  delete from private.admin_logins where at < now() - interval '1 year';
  insert into private.admin_logins (session_id, user_id, agent)
    values (v_session, auth.uid(), left(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'user-agent', ''), 300))
    on conflict do nothing;
  return json_build_object(
    'logins', (select coalesce(json_agg(json_build_object('at', x.at, 'agent', x.agent, 'here', x.session_id = v_session) order by x.at desc), '[]'::json)
                 from (select * from private.admin_logins l where l.user_id = auth.uid() order by l.at desc limit 20) x),
    'others', (select count(*) from auth.sessions s where s.user_id = auth.uid() and s.id <> v_session),
    -- mot de passe juste mais code jamais donné, depuis 30 jours
    'no_code', (select count(*) from auth.sessions s where s.user_id = auth.uid() and s.id <> v_session
                  and s.aal::text = 'aal1' and s.created_at > now() - interval '30 days'));
end; $$;
revoke all on function public.admin_open() from public, anon;
grant execute on function public.admin_open() to authenticated;

create function public.get_admin_stats(p_days int default 30) returns json
language plpgsql stable security definer set search_path to '' as $$
declare
  v_days int := case when p_days in (7, 30, 90) then p_days else 30 end;
  v_unit text; v_today date := (now() at time zone 'Europe/Paris')::date;
  v_from timestamptz; v_prev timestamptz; v_out json;
begin
  perform private.require_admin();
  v_unit := case when v_days = 90 then 'week' else 'day' end;
  v_from := (v_today - v_days + 1)::timestamp at time zone 'Europe/Paris';      -- jours entiers, aujourd'hui compris
  v_prev := (v_today - 2 * v_days + 1)::timestamp at time zone 'Europe/Paris';

  with people as materialized (   -- tous les comptes, sauf les administrateurs
    select u.id, u.email, u.created_at, u.last_sign_in_at, u.raw_app_meta_data ->> 'provider' as provider,
           p.full_name, p.app_mode, p.lang, coalesce(p.onboarding_completed, false) as onboarded,
           p.health_consent_at is not null as consent, p.calorie_cycling
      from auth.users u left join public.profiles p on p.id = u.id
     where not exists (select 1 from private.admins a where a.user_id = u.id)
  ), raw_ev(k, uid, at) as (   -- chaque utilisation d'une fonctionnalité laissant une trace sur le serveur
    select 'meals', user_id, logged_at from public.meals
    union all select 'workouts', user_id, scheduled_at from public.workouts where completed
    union all select 'planned', user_id, created_at from public.workouts where scheduled_at > created_at + interval '12 hours'
    union all select 'water', user_id, logged_at from public.water_logs
    union all select 'weight', user_id, logged_at from public.weight_logs
    union all select 'sleep', user_id, created_at from public.sleep_logs
    union all select 'steps', user_id, updated_at from public.step_logs
    union all select 'mood', user_id, updated_at from public.mood_logs
    union all select 'pain', user_id, created_at from public.pain_reports
    union all select 'readiness', user_id, logged_at from public.readiness_logs
    union all select 'measures', user_id, measured_at from public.body_measurements
    union all select 'photos', user_id, created_at from public.progress_photos
    union all select 'letter', user_id, created_at from public.self_letters
    union all select 'supplements', user_id, taken_at from public.supplement_logs
    union all select 'fitness_tests', user_id, created_at from public.fitness_tests
    union all select 'strength_goals', user_id, created_at from public.strength_goals
    union all select 'machine_notes', user_id, updated_at from public.machine_notes
    union all select 'fav_exercises', user_id, created_at from public.favorite_exercises
    union all select 'own_exercises', user_id, created_at from public.exercise_library where user_id is not null
    union all select 'fav_meals', user_id, created_at from public.favorite_meals
    union all select 'own_foods', user_id, created_at from public.food_library where user_id is not null
    union all select 'my_meals', user_id, created_at from public.recipes where kind = 'repas'
    union all select 'my_recipes', user_id, created_at from public.recipes where kind = 'recette'
    union all select 'recurring', user_id, created_at from public.recurring_meals
    union all select 'prepared', user_id, created_at from public.prepared_meals
    union all select 'meal_plan', user_id, updated_at from public.meal_plans
    union all select 'shop_share', owner_id, created_at from public.shopping_shares
    union all select 'friends', requested_by, created_at from public.friendships
    union all select 'cheers', sender_id, created_at from public.cheers
    union all select 'comments', user_id, created_at from public.workout_comments
    union all select 'reactions', user_id, created_at from public.workout_reactions
    union all select 'challenges', creator_id, created_at from public.challenges
    union all select 'month_challenge', user_id, created_at from public.xp_events where source = 'monthly_join'
    union all select 'duo', host_id, created_at from public.duo_sessions
    union all select 'send_workout', sender_id, created_at from public.shared_workouts
    union all select 'send_recipe', sender_id, created_at from public.shared_recipes
  ), ev as materialized (
    select r.k, r.uid, r.at, date_trunc(v_unit, r.at at time zone 'Europe/Paris')::date as slot
      from raw_ev r join people p on p.id = r.uid
     -- rien avant l'inscription (séances importées, jours notés après coup) ni dans le futur
     where r.at <= now() and r.at >= p.created_at - interval '1 day'
  ), feat as (
    select k.k, k.delicate, count(distinct e.uid) as people, count(e.uid) as uses,
           (select count(distinct x.uid) from ev x where x.k = k.k) as ever,
           (select count(distinct x.uid) from ev x where x.k = k.k and x.at >= v_prev and x.at < v_from) as before
      from (values ('meals', false), ('workouts', false), ('planned', false), ('water', false), ('weight', false), ('sleep', true),
        ('steps', true), ('mood', true), ('pain', true), ('readiness', true), ('measures', true), ('photos', true), ('letter', true),
        ('supplements', true), ('fitness_tests', true), ('strength_goals', false), ('machine_notes', false), ('fav_exercises', false),
        ('own_exercises', false), ('fav_meals', false), ('own_foods', false), ('my_meals', false), ('my_recipes', false),
        ('recurring', false), ('prepared', false), ('meal_plan', false), ('shop_share', false), ('friends', false), ('cheers', false),
        ('comments', false), ('reactions', false), ('challenges', false), ('month_challenge', false), ('duo', false),
        ('send_workout', false), ('send_recipe', false)) as k(k, delicate)
      left join ev e on e.k = k.k and e.at >= v_from
     group by k.k, k.delicate
  ), seen as (   -- dernière trace : connexion, session rafraîchie à l'ouverture de l'appli ou chose notée
    select p.id, greatest(p.last_sign_in_at,
        (select max(s.refreshed_at) at time zone 'UTC' from auth.sessions s where s.user_id = p.id),
        (select max(e.at) from ev e where e.uid = p.id)) as at
      from people p
  ), stage as (   -- où en est chaque compte
    select p.id, case when exists (select 1 from ev e where e.uid = p.id and e.k in ('meals', 'workouts')) then 'used'
                      when p.onboarded then 'ready' when p.consent then 'consent' else 'created' end as step
      from people p
  ), moments as (   -- une personne compte une fois par jour et par tranche ; rien des fonctions délicates
    select distinct e.uid, (e.at at time zone 'Europe/Paris')::date as d, floor(extract(hour from e.at at time zone 'Europe/Paris') / 3)::int as h
      from ev e where e.at >= v_from and e.k in ('meals', 'workouts', 'water')
  ), slots as (
    select g::date as d from generate_series(date_trunc(v_unit, (v_from at time zone 'Europe/Paris')),
        v_today::timestamp, ('1 ' || v_unit)::interval) g
  )
  select json_build_object(
    'days', v_days, 'unit', v_unit, 'at', now(),
    'total', (select count(*) from people),
    'new', (select count(*) from people where created_at >= v_from),
    'new_today', (select count(*) from people where created_at >= v_today::timestamp at time zone 'Europe/Paris'),
    'new_before', (select count(*) from people where created_at >= v_prev and created_at < v_from),
    'active', (select count(distinct uid) from ev where at >= v_from),
    'active_before', (select count(distinct uid) from ev where at >= v_prev and at < v_from),
    'today', (select count(distinct uid) from ev where at >= v_today::timestamp at time zone 'Europe/Paris'),
    'away', (select count(*) from seen s where s.at < now() - interval '14 days' and exists (select 1 from ev e where e.uid = s.id)),
    'chart', (select json_agg(json_build_object('d', s.d,
        'new', (select count(*) from people p where date_trunc(v_unit, p.created_at at time zone 'Europe/Paris')::date = s.d),
        'active', (select count(distinct e.uid) from ev e where e.slot = s.d)) order by s.d) from slots s),
    'steps', json_build_object(
        'accounts', (select count(*) from people),
        'onboarded', (select count(*) from people where onboarded),
        'first', (select count(distinct uid) from ev where k in ('meals', 'workouts')),
        'old', (select count(*) from people where created_at < now() - interval '7 days'),
        'back', (select count(distinct e.uid) from ev e join people p on p.id = e.uid where e.at >= p.created_at + interval '7 days'),
        'old30', (select count(*) from people where created_at < now() - interval '30 days'),
        'back30', (select count(distinct e.uid) from ev e join people p on p.id = e.uid where e.at >= p.created_at + interval '30 days')),
    'stages', (select json_object_agg(x.step, x.n) from (select step, count(*) as n from stage group by step) x),
    'week', (select json_agg((select count(distinct (m.uid, m.d)) from moments m where extract(isodow from m.d) = g) order by g) from generate_series(1, 7) g),
    'hours', (select json_agg((select count(*) from moments m where m.h = g) order by g) from generate_series(0, 7) g),
    'totals', json_build_object(
        'meals', (select count(*) from ev where k = 'meals'), 'workouts', (select count(*) from ev where k = 'workouts'),
        'litres', (select coalesce(round(sum(w.amount_ml) / 1000.0), 0) from public.water_logs w join people p on p.id = w.user_id),
        'friends', (select count(*) from public.friendships where status = 'accepted')),
    'features', (select json_agg(json_build_object('k', f.k, 'delicate', f.delicate,
        'people', case when f.delicate and f.people between 1 and 4 then null else f.people end,
        'uses', case when f.delicate and f.people between 1 and 4 then null else f.uses end,
        'before', case when f.delicate and f.before between 1 and 4 then null else f.before end,
        'ever', case when f.delicate and f.ever between 1 and 4 then null else f.ever end) order by f.k) from feat f),
    'settings', json_build_object(
        'both', (select count(*) from people where coalesce(app_mode, 'both') = 'both'),
        'nutrition', (select count(*) from people where app_mode = 'nutrition'),
        'sport', (select count(*) from people where app_mode = 'sport'),
        'english', (select count(*) from people where lang = 'en'),
        'google', (select count(*) from people where provider = 'google'),
        'push', (select count(distinct s.user_id) from public.push_subscriptions s join people p on p.id = s.user_id),
        'mails', (select count(*) from public.mail_subscribers m join people p on p.id = m.user_id where m.stopped_at is null),
        'cycling', (select count(*) from people where calorie_cycling)),
    'todo', json_build_object(
        'foods', (select count(*) from public.food_reports where handled_at is null),
        'food_list', (select coalesce(json_agg(x.j order by x.created_at), '[]'::json) from (
            select r.created_at, json_build_object('food', l.name, 'wrong', r.wrong, 'kcal', r.calories, 'protein', r.protein_g,
                'carbs', r.carbs_g, 'fat', r.fat_g, 'name', r.name, 'unit', r.unit_label, 'unit_g', r.unit_g, 'since', r.created_at) as j
              from public.food_reports r join public.food_library l on l.id = r.food_id
             where r.handled_at is null order by r.created_at limit 50) x),
        'messages', (select count(*) from public.reports where created_at >= v_from),
        'kinds', (select coalesce(json_object_agg(x.kind, x.n), '{}'::json) from (select kind, count(*) as n from public.reports where created_at >= v_from group by kind) x),
        'unsent', (select count(*) from public.reports where sent_at is null and created_at < now() - interval '1 hour')),
    'state', json_build_object(
        'db', pg_database_size(current_database()),
        'files', (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o),
        'jobs', (select json_agg(json_build_object('k', j.jobname, 'at', (select max(d.start_time) from cron.job_run_details d where d.jobid = j.jobid and d.status = 'succeeded')) order by j.jobname)
                   from cron.job j where j.jobname in ('calosport-send-reminders', 'calosport-send-reports', 'calosport-send-mails')),
        'refused', (select count(*) from net._http_response h where h.status_code is distinct from 200),   -- réponses des 6 dernières heures
        'reminders', (select count(*) from public.reminder_sends where sent_at >= now() - interval '7 days'),
        'mails', (select count(*) from public.mail_sends where sent_at >= now() - interval '7 days')),
    'people', (select coalesce(json_agg(x.j order by x.created_at desc), '[]'::json) from (
        select p.created_at, json_build_object(
          'name', left(split_part(btrim(coalesce(p.full_name, '')), ' ', 1), 40),
          'mail', left(p.email, 2) || '…@' || split_part(p.email, '@', 2),
          'since', p.created_at, 'google', coalesce(p.provider = 'google', false),
          'step', g.step,
          'seen', (s.at at time zone 'Europe/Paris')::date) as j
          from people p join seen s on s.id = p.id join stage g on g.id = p.id
         order by p.created_at desc limit 1000) x)
  ) into v_out;
  return v_out;
end; $$;
revoke all on function public.get_admin_stats(int) from public, anon;
grant execute on function public.get_admin_stats(int) to authenticated;
