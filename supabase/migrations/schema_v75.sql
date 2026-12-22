-- schema_v75 : bloquer une personne (chantier 54)
-- Aucune donnée existante n'est modifiée.
--
-- Bloquer quelqu'un coupe tout lien entre les deux comptes, dans les deux sens : amitié ou demande, séance à
-- deux, défis lancés par l'un à l'autre, liste de courses partagée, séances et recettes envoyées. Ensuite,
-- chacun est introuvable pour l'autre et ne voit plus ses commentaires, ses réactions ni son nom.
-- L'autre personne n'est pas prévenue. Débloquer ne rétablit pas l'amitié.

-- § 1. Table des blocages : lue et écrite uniquement par les fonctions ci-dessous
-- name / username : copie de ce que la personne voyait déjà au moment du blocage. On n'affiche jamais le nom
-- actuel : bloquer quelqu'un ne doit pas servir à suivre ses changements de pseudo.
create table public.user_blocks (
  blocker uuid not null references auth.users(id) on delete cascade,
  blocked uuid not null references auth.users(id) on delete cascade,
  name text check (char_length(name) <= 60),
  username text check (char_length(username) <= 30),
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index user_blocks_blocked_idx on public.user_blocks (blocked);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from public, anon, authenticated;

-- § 2. Aides internes, dans un schéma que l'API n'expose pas : appelables par l'app, elles permettraient
-- à quelqu'un de vérifier s'il a été bloqué.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.is_blocked_pair(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.user_blocks b
    where (b.blocker = p_a and b.blocked = p_b) or (b.blocker = p_b and b.blocked = p_a));
$$;

-- Personnes que p_uid ne doit pas voir (bloquées par lui, ou qui l'ont bloqué)
create function private.blocked_ids(p_uid uuid) returns uuid[]
language sql stable security definer set search_path to '' as $$
  select coalesce(array_agg(case when b.blocker = p_uid then b.blocked else b.blocker end), '{}'::uuid[])
  from public.user_blocks b where p_uid in (b.blocker, b.blocked);
$$;

create function private.pair_key(p_a uuid, p_b uuid) returns bigint
language sql immutable set search_path to '' as $$
  select hashtextextended('social_pair:' || least(p_a, p_b)::text || ':' || greatest(p_a, p_b)::text, 0);
$$;

-- Séance à deux et défis entre deux personnes (repris de delete_friendship, schema_v74)
create function private.cut_social_ties(p_a uuid, p_b uuid) returns void
language plpgsql security definer set search_path to '' as $$
begin
  update public.duo_sessions s set status = 'ended', ended_at = now()
   where s.status in ('invited', 'active')
     and ((s.host_id = p_a and s.guest_id = p_b) or (s.host_id = p_b and s.guest_id = p_a));
  delete from public.challenge_participants cp using public.challenges c
   where c.id = cp.challenge_id
     and ((c.creator_id = p_a and cp.user_id = p_b) or (c.creator_id = p_b and cp.user_id = p_a));
end; $$;

-- § 3. Aucun nouveau lien entre deux personnes bloquées, quelle que soit la fonction qui l'écrit.
-- Verrou par paire : partagé ici, exclusif dans block_user. Une demande ou un envoi simultané est donc soit
-- terminé avant le blocage (qui l'efface), soit refusé après.
create function private.refuse_blocked_pair() returns trigger
language plpgsql security definer set search_path to '' as $$
declare v_a uuid; v_b uuid;
begin
  case tg_table_name
    when 'friendships' then v_a := new.user_a; v_b := new.user_b;
    when 'shared_workouts', 'shared_recipes' then v_a := new.sender_id; v_b := new.recipient_id;
    when 'duo_sessions' then v_a := new.host_id; v_b := new.guest_id;
    when 'challenge_participants' then
      v_b := new.user_id; select c.creator_id into v_a from public.challenges c where c.id = new.challenge_id;
    when 'shopping_share_members' then
      v_b := new.user_id; select s.owner_id into v_a from public.shopping_shares s where s.id = new.share_id;
  end case;
  if v_a is null or v_a = v_b then return new; end if;
  perform pg_advisory_xact_lock_shared(private.pair_key(v_a, v_b));
  if private.is_blocked_pair(v_a, v_b) then return null; end if;   -- ligne ignorée
  return new;
end; $$;
create trigger friendships_no_blocked before insert on public.friendships
  for each row execute function private.refuse_blocked_pair();
create trigger shared_workouts_no_blocked before insert on public.shared_workouts
  for each row execute function private.refuse_blocked_pair();
create trigger shared_recipes_no_blocked before insert on public.shared_recipes
  for each row execute function private.refuse_blocked_pair();
create trigger duo_sessions_no_blocked before insert on public.duo_sessions
  for each row execute function private.refuse_blocked_pair();
create trigger challenge_participants_no_blocked before insert on public.challenge_participants
  for each row execute function private.refuse_blocked_pair();
create trigger shopping_share_members_no_blocked before insert on public.shopping_share_members
  for each row execute function private.refuse_blocked_pair();

-- § 4. Retirer un ami ou refuser une demande : inchangé, la partie commune est dans cut_social_ties
create or replace function public.delete_friendship(p_friendship_id uuid) returns boolean
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_row public.friendships%rowtype;
begin
  select * into v_row from public.friendships where id = p_friendship_id;
  if not found or v_uid is null or v_uid not in (v_row.user_a, v_row.user_b) then return false; end if;
  if v_row.status = 'pending' and v_row.requested_by <> v_uid then
    insert into public.friend_refusals (requester, target) values (v_row.requested_by, v_uid)
    on conflict (requester, target) do update set refused_at = now();
  end if;
  perform private.cut_social_ties(v_row.user_a, v_row.user_b);
  delete from public.friendships where id = p_friendship_id;
  return true;
end; $$;

-- § 5. Bloquer. On ne peut bloquer que quelqu'un qu'on voit déjà : un ami, une demande en cours, ou la personne
-- trouvée par la recherche (p_query = le code ou le pseudo tapé, revérifié et compté dans les 30 recherches
-- par heure). Un identifiant quelconque donne « introuvable » : impossible d'en tirer un nom.
create function public.block_user(p_user_id uuid, p_query text default null) returns json
language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  v_f public.friendships%rowtype;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_user_id is null or p_user_id = v_uid then
    return json_build_object('ok', false, 'error', 'Utilisateur introuvable.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('block:' || v_uid::text, 0));
  if exists (select 1 from public.user_blocks b where b.blocker = v_uid and b.blocked = p_user_id) then
    return json_build_object('ok', true);
  end if;
  if not exists (select 1 from public.friendships f
                 where f.user_a = least(v_uid, p_user_id) and f.user_b = greatest(v_uid, p_user_id))
     and (p_query is null or public.friend_find(p_query) is distinct from p_user_id) then
    return json_build_object('ok', false, 'error', 'Utilisateur introuvable.');
  end if;
  if (select count(*) from public.user_blocks b where b.blocker = v_uid) >= 200 then
    return json_build_object('ok', false, 'error', 'Trop de personnes bloquées (200 au maximum).');
  end if;

  perform pg_advisory_xact_lock(private.pair_key(v_uid, p_user_id));
  -- l'autre personne vient de bloquer au même instant : même réponse que si elle avait disparu
  if private.is_blocked_pair(v_uid, p_user_id) then
    return json_build_object('ok', false, 'error', 'Utilisateur introuvable.');
  end if;
  select * into v_f from public.friendships f
   where f.user_a = least(v_uid, p_user_id) and f.user_b = greatest(v_uid, p_user_id);
  insert into public.user_blocks (blocker, blocked, name, username)
  select v_uid, p.id, case when v_f.status = 'accepted' then left(p.full_name, 60)
                           else left(split_part(btrim(p.full_name), ' ', 1), 60) end, left(p.username, 30)
    from public.profiles p where p.id = p_user_id;
  if not found then return json_build_object('ok', false, 'error', 'Utilisateur introuvable.'); end if;
  if v_f.id is not null then
    perform public.delete_friendship(v_f.id);   -- mêmes effets que « Retirer » ou « Refuser »
  else
    perform private.cut_social_ties(v_uid, p_user_id);
  end if;
  return json_build_object('ok', true);
end; $$;

-- Débloquer : seulement ses propres blocages ; l'amitié n'est pas rétablie
create function public.unblock_user(p_user_id uuid) returns boolean
language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  delete from public.user_blocks b where b.blocker = auth.uid() and b.blocked = p_user_id;
  return found;
end; $$;

-- Les personnes que J'AI bloquées (jamais celles qui m'ont bloqué)
create function public.get_blocked_users()
returns table(user_id uuid, name text, username text, blocked_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select b.blocked, b.name, b.username, b.created_at
  from public.user_blocks b where b.blocker = auth.uid() order by b.created_at desc;
$$;

-- § 6. Recherche et demandes d'ami
create or replace function public.friend_find(p_query text) returns uuid
language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  v_q text := btrim(coalesce(p_query, ''));
  v_code text; v_id uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if left(v_q, 1) = '@' then v_q := substr(v_q, 2); end if;
  if char_length(v_q) not between 1 and 40 then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('friend_find:' || v_uid::text, 0));
  delete from public.friend_lookups l where l.user_id = v_uid and l.created_at < now() - interval '1 hour';
  if (select count(*) from public.friend_lookups l where l.user_id = v_uid) >= 30 then
    raise exception 'Trop de recherches : réessaie dans une heure.';
  end if;
  insert into public.friend_lookups (user_id) values (v_uid);
  v_code := upper(regexp_replace(v_q, '[\s-]', '', 'g'));
  if v_code ~ '^[2-9A-HJ-NP-Z]{8}$' then
    select fc.user_id into v_id from public.friend_codes fc where fc.code = v_code;
  end if;
  if v_id is null then
    select p.id into v_id from public.profiles p where lower(p.username) = lower(v_q);
  end if;
  -- blocage, dans un sens ou dans l'autre : même réponse que « personne à ce nom »
  if v_id is not null and private.is_blocked_pair(v_uid, v_id) then return null; end if;
  return v_id;
end; $$;

create or replace function public.send_friend_request(p_username text) returns json
language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  v_target uuid := public.friend_find(p_username);
  v_a uuid; v_b uuid; v_status text;
begin
  if v_target is null then
    return json_build_object('ok', false, 'error', 'Utilisateur introuvable.');
  end if;
  if v_target = v_uid then
    return json_build_object('ok', false, 'error', 'Tu ne peux pas t''ajouter toi-même.');
  end if;
  v_a := least(v_uid, v_target);
  v_b := greatest(v_uid, v_target);
  select f.status into v_status from public.friendships f where f.user_a = v_a and f.user_b = v_b;
  if v_status = 'accepted' then
    return json_build_object('ok', false, 'error', 'Vous êtes déjà amis.');
  elsif v_status is not null then
    return json_build_object('ok', false, 'error', 'Une demande est déjà en attente.');
  end if;
  if exists (select 1 from public.friend_refusals r where r.requester = v_uid and r.target = v_target
             and r.refused_at > now() - interval '30 days') then
    return json_build_object('ok', false, 'error', 'Demande impossible pour le moment.');
  end if;
  if (select count(*) from public.friendships f where f.requested_by = v_uid and f.status = 'pending') >= 20 then
    return json_build_object('ok', false, 'error', 'Trop de demandes en attente.');
  end if;
  insert into public.friendships (user_a, user_b, status, requested_by) values (v_a, v_b, 'pending', v_uid)
  on conflict (user_a, user_b) do nothing;
  -- blocage posé au même instant : le déclencheur friendships_no_blocked a refusé la ligne
  if private.is_blocked_pair(v_uid, v_target) then
    return json_build_object('ok', false, 'error', 'Utilisateur introuvable.');
  end if;
  -- la personne qui avait refusé change d'avis : l'autre pourra de nouveau l'inviter
  delete from public.friend_refusals r where r.requester = v_target and r.target = v_uid;
  return json_build_object('ok', true);
end; $$;

-- § 7. Défi créé par une troisième personne : ni nom ni identifiant de l'un pour l'autre
create or replace function public.get_challenge_scores(p_challenge_id uuid)
returns table(user_id uuid, username text, full_name text, status text, score numeric)
language plpgsql stable security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  c public.challenges%rowtype;
  v_from timestamptz;
  v_to timestamptz;
  v_hidden uuid[];
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not exists (
    select 1 from public.challenge_participants cp
    where cp.challenge_id = p_challenge_id and cp.user_id = v_uid and cp.status = 'accepted'
  ) then
    raise exception 'Accepte le défi pour voir le classement';
  end if;

  select * into c from public.challenges where id = p_challenge_id;
  v_from := (c.start_date::timestamp) at time zone 'Europe/Paris';
  v_to := ((c.end_date + 1)::timestamp) at time zone 'Europe/Paris';

  v_hidden := private.blocked_ids(v_uid);
  return query
  select case when cp.user_id <> all(v_hidden) then cp.user_id end,
    case when cp.user_id <> all(v_hidden) and (cp.status = 'accepted' or c.creator_id = v_uid) then pr.username end,
    case when cp.user_id <> all(v_hidden) and (cp.status = 'accepted' or c.creator_id = v_uid) then pr.full_name end,
    cp.status,
    case
      when cp.status <> 'accepted' then null
      when c.metric = 'workouts' then (
        select count(*)::numeric from public.workouts w
        where w.user_id = cp.user_id and w.completed = true
          and w.scheduled_at >= v_from and w.scheduled_at < v_to)
      when c.metric = 'meal_days' then (
        select count(distinct (m.logged_at at time zone 'Europe/Paris')::date)::numeric from public.meals m
        where m.user_id = cp.user_id and m.logged_at >= v_from and m.logged_at < v_to)
      when c.metric = 'water_ml' then (
        select coalesce(sum(wl.amount_ml), 0)::numeric from public.water_logs wl
        where wl.user_id = cp.user_id and wl.logged_at >= v_from and wl.logged_at < v_to)
      when c.metric = 'xp' then (
        select coalesce(sum(xe.amount), 0)::numeric from public.xp_events xe
        where xe.user_id = cp.user_id and xe.created_at >= v_from and xe.created_at < v_to)
    end as score
  from public.challenge_participants cp
  left join public.profiles pr on pr.id = cp.user_id
  where cp.challenge_id = p_challenge_id;
end; $$;
alter policy "challenge_participants_select_members" on public.challenge_participants
  using (public.is_challenge_member(challenge_id)
    and (user_id = (select auth.uid()) or not private.is_blocked_pair((select auth.uid()), user_id)));

-- § 8. Fil et commentaires : ceux d'une personne bloquée ne sont ni montrés ni comptés (rien n'est supprimé)
create or replace function public.get_feed(p_scope text default 'friends', p_limit integer default 30)
returns table(workout_id uuid, user_id uuid, username text, full_name text, scheduled_at timestamptz, duration_min integer, calories_burned integer, muscle_groups text, exercise_names text, volume_kg numeric, records_count integer, reactions_count integer, my_reaction boolean, comments_count integer)
language plpgsql security definer set search_path to '' as $$
declare v_owner_filter uuid[]; v_hidden uuid[] := private.blocked_ids(auth.uid());
begin
  if p_scope = 'self' then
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
    coalesce(sum(ws.weight_kg * ws.reps) filter (where ws.is_warmup = false and ws.completed = true), 0) as volume_kg,
    (select count(*)::int from public.xp_events xe where xe.user_id = w.user_id and xe.source = 'personal_record'
       and xe.created_at::date = w.scheduled_at::date) as records_count,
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
  group by w.id, w.user_id, p.username, p.full_name, w.scheduled_at, w.duration_min, w.calories_burned
  order by w.scheduled_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
end; $$;

create or replace function public.get_workout_comments(p_workout_id uuid)
returns table(id uuid, user_id uuid, username text, full_name text, body text, created_at timestamptz)
language sql security definer set search_path to '' as $$
  select c.id, c.user_id, p.username, p.full_name, c.body, c.created_at
  from public.workout_comments c
  join public.profiles p on p.id = c.user_id
  join public.workouts w on w.id = c.workout_id
  where c.workout_id = p_workout_id and public.can_view_workouts(auth.uid(), w.user_id)
    and c.user_id <> all(private.blocked_ids(auth.uid()))
  order by c.created_at asc;
$$;

-- § 9. Séance à deux : la fin de séance (affichée 1 h) ne montre plus le nom ; pas d'acceptation après coup
create or replace function public.duo_respond(p_session_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  perform public.duo_cleanup();
  if not exists (select 1 from public.duo_sessions s where s.id = p_session_id and s.guest_id = v_uid and s.status = 'invited') then
    raise exception 'Invitation expirée';
  end if;
  if p_accept then
    -- on quitte une éventuelle autre séance à deux en cours
    update public.duo_sessions set status = 'ended', ended_at = now(), ended_by = v_uid
     where status in ('active', 'invited') and id <> p_session_id and v_uid in (host_id, guest_id);
    update public.duo_sessions
       set status = 'active', started_at = now(), ends_at = now() + interval '3 hours'
     where id = p_session_id and status = 'invited';
    -- invitation annulée au même instant (amitié retirée, blocage) : ne pas la rouvrir
    if not found then raise exception 'Invitation expirée'; end if;
  else
    update public.duo_sessions set status = 'declined', ended_at = now(), ended_by = v_uid
     where id = p_session_id and status = 'invited';
  end if;
  perform public.duo_cleanup();
end;
$$;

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
    v_result := jsonb_build_object(
      'id', v_s.id, 'status', v_s.status, 'is_host', v_s.host_id = v_uid,
      'partner_name', (select coalesce(nullif(p.full_name, ''), p.username, 'Ami') from public.profiles p where p.id = v_partner),
      'started_at', v_s.started_at, 'ends_at', v_s.ends_at, 'ended_at', v_s.ended_at,
      'ended_by_partner', v_s.ended_by = v_partner,
      'partner_sets', coalesce((
        select jsonb_agg(jsonb_build_object(
          'exercise', d.exercise, 'set_number', d.set_number, 'is_warmup', d.is_warmup, 'weight_kg', d.weight_kg,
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

-- § 10. Droits
revoke all on all functions in schema private from public, anon, authenticated;
-- utilisée par la règle de lecture de challenge_participants ; le schéma reste fermé, donc pas d'appel direct
grant execute on function private.is_blocked_pair(uuid, uuid) to authenticated;
revoke all on function public.friend_find(text) from public, anon, authenticated;
revoke all on function public.block_user(uuid, text), public.unblock_user(uuid), public.get_blocked_users() from public, anon;
grant execute on function public.block_user(uuid, text), public.unblock_user(uuid), public.get_blocked_users() to authenticated;
