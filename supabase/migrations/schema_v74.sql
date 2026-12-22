-- schema_v74 : corrections du contrôle de sécurité du 21 déc. 2026 + code ami
-- Aucune donnée existante des utilisateurs n'est modifiée.
-- À savoir : les nouvelles fonctions ne sont plus ouvertes par défaut (§ 12) : chaque nouvelle fonction
-- appelée par l'app doit avoir son « grant execute … to authenticated ».

-- § 1. Suppression de compte ou d'aliment perso bloquée par une recette (nom et valeurs sont déjà copiés dans la ligne)
alter table public.recipe_items drop constraint recipe_items_food_library_id_fkey;
alter table public.recipe_items add constraint recipe_items_food_library_id_fkey
  foreign key (food_library_id) references public.food_library(id) on delete set null;

-- § 2. Tables réservées au serveur : codes amis, essais de recherche, refus de demandes
create table public.friend_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[2-9A-HJ-NP-Z]{8}$'),
  created_at timestamptz not null default now()
);
create table public.friend_lookups (
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index friend_lookups_user_idx on public.friend_lookups (user_id, created_at);
create table public.friend_refusals (
  requester uuid not null references auth.users(id) on delete cascade,
  target uuid not null references auth.users(id) on delete cascade,
  refused_at timestamptz not null default now(),
  primary key (requester, target)
);
create index friend_refusals_target_idx on public.friend_refusals (target);
alter table public.friend_codes enable row level security;
alter table public.friend_lookups enable row level security;
alter table public.friend_refusals enable row level security;
revoke all on public.friend_codes, public.friend_lookups, public.friend_refusals from anon, authenticated;

-- § 3. Mon code ami (créé au premier affichage ; p_renew = true en crée un nouveau)
create function public.my_friend_code(p_renew boolean default false) returns text
language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  v_code text; v_bytes bytea; v_try int := 0;
  c_abc constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; -- 32 signes, sans 0 O 1 I
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not coalesce(p_renew, false) then
    select fc.code into v_code from public.friend_codes fc where fc.user_id = v_uid;
    if v_code is not null then return substr(v_code, 1, 4) || '-' || substr(v_code, 5); end if;
  end if;
  loop
    v_try := v_try + 1;
    v_bytes := uuid_send(gen_random_uuid());
    -- octets 6 et 8 évités : ils contiennent la version de l'uuid, pas du hasard
    select string_agg(substr(c_abc, get_byte(v_bytes, i) % 32 + 1, 1), '') into v_code
      from unnest(array[0,1,2,3,4,5,9,10]) i;
    begin
      insert into public.friend_codes (user_id, code) values (v_uid, v_code)
      on conflict (user_id) do update set code = excluded.code, created_at = now()
        where coalesce(p_renew, false);
      select fc.code into v_code from public.friend_codes fc where fc.user_id = v_uid;
      return substr(v_code, 1, 4) || '-' || substr(v_code, 5);
    exception when unique_violation then
      if v_try >= 5 then raise; end if;
    end;
  end loop;
end; $$;

-- Trouve UNE personne par son code ami ou son pseudo exact (majuscules ignorées), 30 essais par heure
create function public.friend_find(p_query text) returns uuid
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
  return v_id;
end; $$;

-- § 4. Recherche : une seule personne, trouvée par son code ou son pseudo exact ; prénom seulement
create or replace function public.search_users_by_username(p_query text)
returns table(id uuid, username text, full_name text)
language plpgsql volatile security definer set search_path to '' as $$
declare v_id uuid := public.friend_find(p_query);
begin
  return query select p.id, p.username, left(split_part(btrim(p.full_name), ' ', 1), 60)
    from public.profiles p where p.id = v_id and p.id <> auth.uid();
end; $$;

-- § 5. Demandes d'ami : code ou pseudo, 20 en attente au plus, 30 jours d'attente après un refus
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
  -- la personne qui avait refusé change d'avis : l'autre pourra de nouveau l'inviter
  delete from public.friend_refusals r where r.requester = v_target and r.target = v_uid;
  return json_build_object('ok', true);
end; $$;

-- § 6. Retirer un ami ou refuser une demande : coupe aussi la séance à deux et les défis entre les deux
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
  update public.duo_sessions s set status = 'ended', ended_at = now()
   where s.status in ('invited', 'active')
     and ((s.host_id = v_row.user_a and s.guest_id = v_row.user_b) or (s.host_id = v_row.user_b and s.guest_id = v_row.user_a));
  delete from public.challenge_participants cp using public.challenges c
   where c.id = cp.challenge_id
     and ((c.creator_id = v_row.user_a and cp.user_id = v_row.user_b) or (c.creator_id = v_row.user_b and cp.user_id = v_row.user_a));
  delete from public.friendships where id = p_friendship_id;
  return true;
end; $$;

-- § 7. Ce que voient les autres
-- Avant acceptation : le demandeur ne voit que le prénom, sans les XP
create or replace function public.get_friends_list()
returns table(friendship_id uuid, friend_id uuid, username text, full_name text, xp_total integer, status text, is_incoming_request boolean, created_at timestamptz)
language sql security definer set search_path to '' as $$
  select f.id, p.id, p.username,
    case when f.status = 'accepted' then left(p.full_name, 60) else left(split_part(btrim(p.full_name), ' ', 1), 60) end,
    case when f.status = 'accepted' then p.xp_total end,
    f.status, (f.status = 'pending' and f.requested_by <> auth.uid()), f.created_at
  from public.friendships f
  join public.profiles p on p.id = (case when f.user_a = auth.uid() then f.user_b else f.user_a end)
  where f.user_a = auth.uid() or f.user_b = auth.uid()
  order by f.created_at desc;
$$;

-- Classement d'un défi : nom des invités qui n'ont pas répondu réservé au créateur
create or replace function public.get_challenge_scores(p_challenge_id uuid)
returns table(user_id uuid, username text, full_name text, status text, score numeric)
language plpgsql stable security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  c public.challenges%rowtype;
  v_from timestamptz;
  v_to timestamptz;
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

  return query
  select cp.user_id,
    case when cp.status = 'accepted' or c.creator_id = v_uid then pr.username end,
    case when cp.status = 'accepted' or c.creator_id = v_uid then pr.full_name end,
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

-- XP de la semaine : au jour près (pas d'heure exacte), 8 jours au plus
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
        select case when f.user_a = auth.uid() then f.user_b else f.user_a end
        from public.friendships f
        where (f.user_a = auth.uid() or f.user_b = auth.uid()) and f.status = 'accepted'
      )
    )
  group by xe.user_id;
$$;

-- Fil : 50 séances au plus ; muscle lu seulement dans les exercices communs ou ceux du propriétaire
create or replace function public.get_feed(p_scope text default 'friends', p_limit integer default 30)
returns table(workout_id uuid, user_id uuid, username text, full_name text, scheduled_at timestamptz, duration_min integer, calories_burned integer, muscle_groups text, exercise_names text, volume_kg numeric, records_count integer, reactions_count integer, my_reaction boolean, comments_count integer)
language plpgsql security definer set search_path to '' as $$
declare v_owner_filter uuid[];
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
    (select count(*)::int from public.workout_reactions r where r.workout_id = w.id) as reactions_count,
    exists(select 1 from public.workout_reactions r2 where r2.workout_id = w.id and r2.user_id = auth.uid()) as my_reaction,
    (select count(*)::int from public.workout_comments c where c.workout_id = w.id) as comments_count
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

-- § 8. Commentaires : 100 par jour, suppression par l'auteur ou par le propriétaire de la séance
create or replace function public.add_workout_comment(p_workout_id uuid, p_body text) returns json
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_owner uuid;
begin
  select w.user_id into v_owner from public.workouts w where w.id = p_workout_id;
  if v_owner is null or not public.can_view_workouts(v_uid, v_owner) then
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

create function public.delete_workout_comment(p_id uuid) returns boolean
language plpgsql security definer set search_path to '' as $$
begin
  delete from public.workout_comments c
   where c.id = p_id and (c.user_id = auth.uid()
     or exists (select 1 from public.workouts w where w.id = c.workout_id and w.user_id = auth.uid()));
  return found;
end; $$;

-- § 9. XP : sources et montants connus, 200 gains par jour au plus, plus d'écriture directe
create or replace function public.award_xp(p_source text, p_related_key text, p_amount integer) returns boolean
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_rows int; v_max int;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  v_max := case
    when p_source = 'workout_completed' then 50
    when p_source = 'personal_record' then 40
    when p_source = 'calorie_goal' then 30
    when p_source = 'water_goal' then 20
    when p_source = 'quest' then 150
    when p_source = 'monthly_join' then 0
    when p_source = 'monthly_done' then 150
    when p_source in ('streak_3', 'streak_7', 'streak_30') then 100
    when p_source ~ '^(meal|week)_streak_[0-9]{1,3}$' then 500
  end;
  if v_max is null or p_amount is null or p_amount < 0 or p_amount > v_max
     or char_length(coalesce(p_related_key, '')) not between 1 and 300 then return false; end if;
  if p_source = 'workout_completed' and not exists (
    select 1 from public.workouts w where w.id::text = p_related_key and w.user_id = v_uid and w.completed) then return false; end if;
  if (select count(*) from public.xp_events e where e.user_id = v_uid and e.created_at > now() - interval '1 day') >= 200 then return false; end if;
  insert into public.xp_events (user_id, source, related_key, amount) values (v_uid, p_source, p_related_key, p_amount)
  on conflict (user_id, source, related_key) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows > 0 then update public.profiles set xp_total = xp_total + p_amount where id = v_uid; end if;
  return v_rows > 0;
end; $$;
drop policy xp_events_insert_own on public.xp_events;
revoke insert, update, delete on public.xp_events from anon, authenticated;

create function public.profiles_protect_xp() returns trigger
language plpgsql set search_path to '' as $$
begin
  if current_user in ('authenticated', 'anon') then new.xp_total := old.xp_total; end if;
  return new;
end; $$;
create trigger profiles_protect_xp before update on public.profiles
  for each row execute function public.profiles_protect_xp();

-- § 10. Tailles et formats (toutes les lignes actuelles respectent ces règles)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(regexp_replace(new.raw_user_meta_data->>'full_name', '[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]', '', 'g'), 60));
  return new;
end; $$;
alter table public.profiles
  add constraint profiles_full_name_check check (char_length(full_name) <= 60
    and full_name !~ '[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]'),
  add constraint profiles_username_reserved_check check (regexp_replace(username, '[0-9_.]', '', 'g') !~* '(calosport|^(admin|administrateur|administrator|support|moderateur|moderator|contact|aide|help)$)'),
  add constraint profiles_notif_settings_check check (notif_settings is null or (jsonb_typeof(notif_settings) = 'object'
    and coalesce(jsonb_typeof(notif_settings->'hours'), 'object') = 'object' and octet_length(notif_settings::text) <= 10000));
alter table public.workouts add constraint workouts_text_check check (char_length(name) <= 200 and char_length(workout_type) <= 60);
alter table public.exercises add constraint exercises_name_check check (char_length(name) <= 200);
alter table public.exercise_library add constraint exercise_library_text_check
  check (char_length(name) <= 200 and char_length(muscle_group) <= 60 and char_length(equipment) <= 100);
alter table public.meals add constraint meals_name_check check (char_length(name) <= 300);
alter table public.meal_plans add constraint meal_plans_size_check
  check (octet_length(plan::text) <= 600000 and octet_length(shopping::text) <= 600000);
alter table public.water_logs add constraint water_logs_amount_check check (amount_ml between -10000 and 10000);
alter table public.push_subscriptions add constraint push_subscriptions_check check (
  char_length(endpoint) <= 1000 and char_length(p256dh) <= 200 and char_length(auth) <= 100
  and endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))/');

-- § 11. Divers
-- une seule liste de courses partagée à la fois, même en cas d'appuis simultanés
create unique index shopping_share_one_accepted on public.shopping_share_members (user_id) where status = 'accepted';
-- une prise de complément ne peut concerner que ses propres compléments
alter policy supplement_logs_own on public.supplement_logs
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.user_supplements s where s.id = supplement_id and s.user_id = (select auth.uid())));
-- 300 photos de progression au plus par personne
create function public.photo_count_ok() returns boolean
language sql stable security definer set search_path to '' as $$
  select count(*) < 300 from storage.objects where bucket_id = 'progress-photos' and name like auth.uid()::text || '/%';
$$;
alter policy progress_photos_storage_insert on storage.objects
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and public.photo_count_ok());
-- ménage de nuit : partages de plus de 60 jours (déjà annoncé), séances à deux finies, anciens essais et refus
select cron.schedule('calosport-clean-social', '43 3 * * *', $$
  delete from public.shared_workouts where created_at < now() - interval '60 days';
  delete from public.shared_recipes where created_at < now() - interval '60 days';
  delete from public.friend_lookups where created_at < now() - interval '1 day';
  delete from public.friend_refusals where refused_at < now() - interval '30 days';
  select public.duo_cleanup();
$$);

-- § 12. Droits : rien d'ouvert par défaut
revoke all on function public.friend_find(text), public.profiles_protect_xp() from public, anon, authenticated;
revoke all on function public.my_friend_code(boolean), public.delete_workout_comment(uuid), public.photo_count_ok(),
  public.search_users_by_username(text), public.send_friend_request(text), public.award_xp(text, text, integer) from public, anon;
grant execute on function public.my_friend_code(boolean), public.delete_workout_comment(uuid), public.photo_count_ok(),
  public.search_users_by_username(text), public.send_friend_request(text), public.award_xp(text, text, integer) to authenticated;
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon;
