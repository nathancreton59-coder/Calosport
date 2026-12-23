-- schema_v83 : choisir ce que mes amis voient (chantier 79)
-- Aucune donnée existante n'est modifiée. Réglages de départ = exactement ce que les amis voyaient déjà.
--
-- Règles :
--   - « mes séances » coupé, ou séance cachée : plus dans le fil des amis, ni lue, ni commentée, ni « applaudie » ;
--     les réactions et commentaires déjà reçus sont gardés, visibles du propriétaire seul ;
--   - « les charges » : volume du fil et kilos d'une séance à deux ; « mes records » : nombre de records du fil ;
--   - « mon niveau » : points et niveau (liste d'amis, classement) ;
--   - « ma série » : absente au départ (elle n'était visible de personne) ;
--   - défis : le score reste un nombre, une séance cachée y compte ; envois à un ami : inchangés (choix à chaque envoi).

-- § 1. Réglages
alter table public.profiles add column friend_sees text[] not null default '{workouts,loads,records,level}';
alter table public.profiles add constraint profiles_friend_sees_check check (
  friend_sees <@ '{workouts,loads,records,level,streak}'::text[]
  and cardinality(friend_sees) <= 5 and array_position(friend_sees, null) is null);
alter table public.workouts add column friends_hidden boolean not null default false;

-- § 2. Aides internes (schéma private, non exposé). Toute fonction qui montre la séance d'une autre personne doit
-- passer par private.workout_open_to, et par private.blocked_ids pour les personnes bloquées.
create function private.friend_sees(p_owner uuid, p_what text) returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce((select p_what = any (p.friend_sees) from public.profiles p where p.id = p_owner), false);
$$;

create function private.workout_open_to(p_viewer uuid, p_workout uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.workouts w where w.id = p_workout and (w.user_id = p_viewer
    or (not w.friends_hidden and private.friend_sees(w.user_id, 'workouts') and public.can_view_workouts(p_viewer, w.user_id))));
$$;

-- Semaines d'affilée avec une séance terminée (même calcul que streaks.js, heure de Paris) : la semaine en cours
-- compte si elle est faite ; une semaine en pause (au moins 4 jours) sans séance ne coupe pas la série.
create function private.week_streak(p_uid uuid) returns integer
language plpgsql stable security definer set search_path to '' as $$
declare
  v_weeks date[]; v_pauses jsonb; v_first date; v_n int := 0;
  v_k date := date_trunc('week', now() at time zone 'Europe/Paris')::date;
begin
  select array_agg(distinct date_trunc('week', w.scheduled_at at time zone 'Europe/Paris')::date) into v_weeks
    from public.workouts w where w.user_id = p_uid and w.completed and w.scheduled_at is not null;
  if v_weeks is null then return 0; end if;
  select min(x) into v_first from unnest(v_weeks) x;
  select case when jsonb_typeof(p.pause_periods) = 'array' then p.pause_periods else '[]'::jsonb end into v_pauses
    from public.profiles p where p.id = p_uid;
  if not v_k = any (v_weeks) then v_k := v_k - 7; end if;
  while v_k >= v_first loop
    if v_k = any (v_weeks) then v_n := v_n + 1;
    elsif (select count(*) from generate_series(0, 6) d where exists (
             select 1 from jsonb_array_elements(coalesce(v_pauses, '[]'::jsonb)) x
             where to_char(v_k + d, 'YYYY-MM-DD') between x->>'start' and x->>'end')) < 4 then exit;
    end if;
    v_k := v_k - 7;
  end loop;
  return v_n;
end; $$;

-- § 3. Fil (repris de schema_v75). p_scope = 'preview' : mes séances, exactement comme un ami les reçoit.
create or replace function public.get_feed(p_scope text default 'friends', p_limit integer default 30)
returns table(workout_id uuid, user_id uuid, username text, full_name text, scheduled_at timestamptz, duration_min integer, calories_burned integer, muscle_groups text, exercise_names text, volume_kg numeric, records_count integer, reactions_count integer, my_reaction boolean, comments_count integer)
language plpgsql security definer set search_path to '' as $$
declare v_owner_filter uuid[]; v_hidden uuid[] := private.blocked_ids(auth.uid()); v_own boolean := p_scope is not distinct from 'self';
begin
  if v_own or p_scope = 'preview' then
    v_owner_filter := array[auth.uid()];
  else
    select array_agg(case when f.user_a = auth.uid() then f.user_b else f.user_a end)
      into v_owner_filter
      from public.friendships f
      where f.status = 'accepted' and (f.user_a = auth.uid() or f.user_b = auth.uid());
    if v_owner_filter is null then v_owner_filter := array[]::uuid[]; end if;
  end if;

  return query
  select
    w.id, w.user_id, p.username, p.full_name,
    w.scheduled_at, w.duration_min, w.calories_burned,
    coalesce(string_agg(distinct el.muscle_group, ', ' order by el.muscle_group), 'Séance') as muscle_groups,
    coalesce(string_agg(distinct ex.name, ', '), '') as exercise_names,
    case when v_own or 'loads' = any (p.friend_sees) then
      coalesce(sum(ws.weight_kg * ws.reps) filter (where ws.is_warmup = false and ws.completed = true), 0) end as volume_kg,
    case when v_own or 'records' = any (p.friend_sees) then
      (select count(*)::int from public.xp_events xe where xe.user_id = w.user_id and xe.source = 'personal_record'
         and xe.created_at::date = w.scheduled_at::date
         -- record d'un exercice fait seulement dans une séance cachée du même jour : pas compté (clé = « exercice:date »)
         and (v_own or not exists (
           select 1 from public.workouts hw join public.exercises hx on hx.workout_id = hw.id
            where hw.user_id = w.user_id and hw.friends_hidden and hw.scheduled_at::date = w.scheduled_at::date
              and hx.name = regexp_replace(xe.related_key, ':[^:]*$', '')
              and not exists (select 1 from public.exercises vx where vx.workout_id = w.id and vx.name = hx.name)))) end as records_count,
    (select count(*)::int from public.workout_reactions r where r.workout_id = w.id and r.user_id <> all(v_hidden)) as reactions_count,
    exists(select 1 from public.workout_reactions r2 where r2.workout_id = w.id and r2.user_id = auth.uid()) as my_reaction,
    (select count(*)::int from public.workout_comments c where c.workout_id = w.id and c.user_id <> all(v_hidden)) as comments_count
  from public.workouts w
  join public.profiles p on p.id = w.user_id
  left join public.exercises ex on ex.workout_id = w.id
  left join public.exercise_library el on el.id = ex.exercise_library_id and (el.user_id is null or el.user_id = w.user_id)
  left join public.workout_sets ws on ws.exercise_id = ex.id
  where w.completed = true
    and w.user_id = any(v_owner_filter)
    and (v_own or (not w.friends_hidden and 'workouts' = any (p.friend_sees)))
  group by w.id, w.user_id, p.username, p.full_name, p.friend_sees, w.scheduled_at, w.duration_min, w.calories_burned
  order by w.scheduled_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
end; $$;

-- § 4. Commentaires (repris de schema_v75 et v74) : une séance cachée n'est ni lue ni commentée par les amis
create or replace function public.get_workout_comments(p_workout_id uuid)
returns table(id uuid, user_id uuid, username text, full_name text, body text, created_at timestamptz)
language sql security definer set search_path to '' as $$
  select c.id, c.user_id, p.username, p.full_name, c.body, c.created_at
  from public.workout_comments c
  join public.profiles p on p.id = c.user_id
  where c.workout_id = p_workout_id and private.workout_open_to(auth.uid(), p_workout_id)
    and c.user_id <> all(private.blocked_ids(auth.uid()))
  order by c.created_at asc;
$$;

create or replace function public.add_workout_comment(p_workout_id uuid, p_body text) returns json
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.workout_open_to(v_uid, p_workout_id) then
    return json_build_object('ok', false, 'error', 'Non autorisé.');
  end if;
  if p_body is null or length(trim(p_body)) = 0 then
    return json_build_object('ok', false, 'error', 'Commentaire vide.');
  end if;
  if length(trim(p_body)) > 500 then
    return json_build_object('ok', false, 'error', 'Commentaire trop long.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('comment:' || v_uid::text, 0));
  if (select count(*) from public.workout_comments c where c.user_id = v_uid and c.created_at > now() - interval '1 day') >= 100 then
    return json_build_object('ok', false, 'error', 'Trop de commentaires aujourd''hui.');
  end if;
  insert into public.workout_comments (workout_id, user_id, body) values (p_workout_id, v_uid, trim(p_body));
  return json_build_object('ok', true);
end; $$;

-- § 5. Garde posé sur les tables elles-mêmes : vaut pour toggle_workout_reaction comme pour tout autre chemin
create function private.refuse_hidden_workout() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if not private.workout_open_to(new.user_id, new.workout_id) then raise exception 'Non autorisé.'; end if;
  return new;
end; $$;
create trigger workout_reactions_open before insert on public.workout_reactions
  for each row execute function private.refuse_hidden_workout();
create trigger workout_comments_open before insert on public.workout_comments
  for each row execute function private.refuse_hidden_workout();
-- « restrictive » : s'ajoute aux règles de lecture existantes sans jamais rien ouvrir de plus
create policy workout_reactions_hidden on public.workout_reactions as restrictive for select to authenticated
  using (user_id = (select auth.uid()) or private.workout_open_to((select auth.uid()), workout_id));
create policy workout_comments_hidden on public.workout_comments as restrictive for select to authenticated
  using (user_id = (select auth.uid()) or private.workout_open_to((select auth.uid()), workout_id));

-- § 6. Liste d'amis et classement (repris de schema_v74) : points vides si l'ami cache son niveau
create or replace function public.get_friends_list()
returns table(friendship_id uuid, friend_id uuid, username text, full_name text, xp_total integer, status text, is_incoming_request boolean, created_at timestamptz)
language sql security definer set search_path to '' as $$
  select f.id, p.id, p.username,
    case when f.status = 'accepted' then left(p.full_name, 60) else left(split_part(btrim(p.full_name), ' ', 1), 60) end,
    case when f.status = 'accepted' and 'level' = any (p.friend_sees) then p.xp_total end,
    f.status, (f.status = 'pending' and f.requested_by <> auth.uid()), f.created_at
  from public.friendships f
  join public.profiles p on p.id = (case when f.user_a = auth.uid() then f.user_b else f.user_a end)
  where f.user_a = auth.uid() or f.user_b = auth.uid()
  order by f.created_at desc;
$$;

create or replace function public.get_friends_weekly_xp(p_since timestamptz)
returns table(user_id uuid, weekly_xp bigint)
language sql security definer set search_path to '' as $$
  select xe.user_id, coalesce(sum(xe.amount), 0) as weekly_xp
  from public.xp_events xe
  where xe.created_at >= greatest(
      date_trunc('day', p_since at time zone 'Europe/Paris') at time zone 'Europe/Paris',
      date_trunc('day', (now() - interval '8 days') at time zone 'Europe/Paris') at time zone 'Europe/Paris')
    and (
      xe.user_id = auth.uid()
      or xe.user_id in (
        select p.id
        from public.friendships f
        join public.profiles p on p.id = (case when f.user_a = auth.uid() then f.user_b else f.user_a end)
        where (f.user_a = auth.uid() or f.user_b = auth.uid()) and f.status = 'accepted' and 'level' = any (p.friend_sees)
      )
    )
  group by xe.user_id;
$$;

-- Séries de semaines des amis qui ont choisi de les montrer
create function public.get_friends_streaks()
returns table(user_id uuid, weeks integer)
language sql stable security definer set search_path to '' as $$
  select p.id, private.week_streak(p.id)
  from public.friendships f
  join public.profiles p on p.id = (case when f.user_a = auth.uid() then f.user_b else f.user_a end)
  where (f.user_a = auth.uid() or f.user_b = auth.uid()) and f.status = 'accepted' and 'streak' = any (p.friend_sees);
$$;

-- Aperçu : mon profil comme un ami le reçoit (les séances viennent de get_feed('preview'))
create function public.get_friend_preview() returns json
language sql stable security definer set search_path to '' as $$
  select json_build_object('username', p.username, 'full_name', left(p.full_name, 60),
    'xp_total', case when 'level' = any (p.friend_sees) then p.xp_total end,
    'week_streak', case when 'streak' = any (p.friend_sees) then private.week_streak(p.id) end)
  from public.profiles p where p.id = auth.uid();
$$;

-- § 7. Cacher ou montrer toutes mes séances d'avant une date (les règles RLS de « workouts » s'appliquent)
create function public.set_past_workouts_hidden(p_before timestamptz, p_hidden boolean) returns integer
language plpgsql security invoker set search_path to '' as $$
declare v_n integer;
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  if p_before is null or p_hidden is null then raise exception 'Date manquante'; end if;
  update public.workouts set friends_hidden = p_hidden
   where user_id = auth.uid() and scheduled_at < p_before and friends_hidden <> p_hidden;
  get diagnostics v_n = row_count;
  return v_n;
end; $$;

-- § 8. Séance à deux : les kilos de l'ami sont vides s'il cache ses charges (reste repris de schema_v75)
create or replace function public.duo_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_s public.duo_sessions;
  v_partner uuid;
  v_result jsonb;
  v_hidden uuid[] := private.blocked_ids(auth.uid());
  v_loads boolean;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  perform public.duo_cleanup();

  -- séance active d'abord, sinon invitation envoyée, sinon séance finie depuis moins d'une heure
  select * into v_s from public.duo_sessions s
   where v_uid in (s.host_id, s.guest_id)
     and s.host_id <> all(v_hidden) and s.guest_id <> all(v_hidden)
     and (s.status = 'active' or (s.status = 'invited' and s.host_id = v_uid)
          or (s.status in ('ended', 'declined') and s.ended_at > now() - interval '1 hour'))
   order by (s.status = 'active') desc, (s.status = 'invited') desc, coalesce(s.ended_at, s.created_at) desc
   limit 1;

  if v_s.id is not null then
    v_partner := case when v_s.host_id = v_uid then v_s.guest_id else v_s.host_id end;
    v_loads := private.friend_sees(v_partner, 'loads');
    v_result := jsonb_build_object(
      'id', v_s.id, 'status', v_s.status, 'is_host', v_s.host_id = v_uid,
      'partner_name', (select coalesce(nullif(p.full_name, ''), p.username, 'Ami') from public.profiles p where p.id = v_partner),
      'started_at', v_s.started_at, 'ends_at', v_s.ends_at, 'ended_at', v_s.ended_at,
      'ended_by_partner', v_s.ended_by = v_partner,
      'partner_sets', coalesce((
        select jsonb_agg(jsonb_build_object(
          'exercise', d.exercise, 'set_number', d.set_number, 'is_warmup', d.is_warmup, 'weight_kg', case when v_loads then d.weight_kg end,
          'reps', d.reps, 'duration_sec', d.duration_sec, 'distance_km', d.distance_km, 'at', d.created_at) order by d.created_at desc)
        from public.duo_sets d
        where d.session_id = v_s.id and d.user_id = v_partner and v_s.status = 'active'), '[]'::jsonb),
      'my_count', (select count(*) from public.duo_sets d where d.session_id = v_s.id and d.user_id = v_uid)
    );
  end if;

  return jsonb_build_object(
    'session', v_result,
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'from_name', (select coalesce(nullif(p.full_name, ''), p.username, 'Ami') from public.profiles p where p.id = s.host_id),
        'expires_at', s.ends_at) order by s.created_at desc)
      from public.duo_sessions s
      where s.guest_id = v_uid and s.status = 'invited' and s.ends_at > now()), '[]'::jsonb)
  );
end;
$$;

-- lecture directe de la table : pas de contournement
alter policy "duo_sets_select_members" on public.duo_sets
  using (exists (
    select 1 from public.duo_sessions s
    where s.id = session_id and s.status = 'active' and s.ends_at > now()
      and (select auth.uid()) in (s.host_id, s.guest_id))
    and (user_id = (select auth.uid()) or weight_kg is null or private.friend_sees(user_id, 'loads')));

-- § 9. Droits
revoke all on function private.friend_sees(uuid, text), private.workout_open_to(uuid, uuid), private.week_streak(uuid),
  private.refuse_hidden_workout() from public, anon, authenticated;
-- utilisées par des règles de lecture ; le schéma reste fermé, donc pas d'appel direct
grant execute on function private.friend_sees(uuid, text), private.workout_open_to(uuid, uuid) to authenticated;
revoke all on function public.get_friends_streaks(), public.get_friend_preview(), public.set_past_workouts_hidden(timestamptz, boolean) from public, anon;
grant execute on function public.get_friends_streaks(), public.get_friend_preview(), public.set_past_workouts_hidden(timestamptz, boolean) to authenticated;
