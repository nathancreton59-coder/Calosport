-- schema_v85 : durcissement après le contrôle de sécurité du 26 décembre
-- Aucune donnée d'utilisateur n'est modifiée ni supprimée. Les limites ajoutées sont bien au-dessus de l'usage réel.

-- 1. Droits : sans compte, plus aucun accès aux tables (les règles RLS bloquaient déjà ; ceinture et bretelles).
--    Un compte connecté ne garde que lire / ajouter / modifier / supprimer, toujours filtrés par les règles RLS.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;

do $$ begin   -- droit « maintain », propre à Postgres 17
  if current_setting('server_version_num')::int >= 170000 then
    execute 'revoke maintain on all tables in schema public from authenticated';
    execute 'alter default privileges in schema public revoke maintain on tables from authenticated';
  end if;
end $$;

--    Tables écrites uniquement par des fonctions : plus de droit d'écriture direct
revoke insert, update, delete on public.friendships, public.challenges, public.challenge_participants,
  public.duo_sessions, public.duo_sets, public.shared_workouts, public.shared_recipes,
  public.shopping_shares, public.shopping_share_members, public.workout_comments, public.workout_reactions,
  public.xp_events from authenticated;
--    Table du serveur
revoke all on public.reminder_sends from authenticated;

-- 2. Défis : la lecture directe donnait à une personne seulement invitée l'identifiant des autres participants.
--    L'appli passe par get_my_challenges, get_challenge_scores et get_my_team_challenges ; l'export ne lit que ses propres lignes.
drop policy if exists challenge_participants_select_members on public.challenge_participants;
drop policy if exists challenge_participants_select_own on public.challenge_participants;
create policy challenge_participants_select_own on public.challenge_participants
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists challenges_select_members on public.challenges;
drop policy if exists challenges_select_own on public.challenges;
create policy challenges_select_own on public.challenges
  for select to authenticated using (creator_id = (select auth.uid()));
revoke execute on function public.is_challenge_member(uuid) from authenticated;

-- 3. Un exercice ne peut être rangé que dans un superset de sa propre séance
alter policy "Gérer les exercices de ses séances" on public.exercises
  with check (
    exists (select 1 from public.workouts w where w.id = exercises.workout_id and w.user_id = (select auth.uid()))
    and (block_id is null or exists (select 1 from public.workout_blocks b where b.id = exercises.block_id and b.workout_id = exercises.workout_id)));

-- 4. Compléments : horaires au bon format et en nombre limité (un compte pouvait en créer des milliers et gêner les rappels de tous)
alter table public.user_supplements
  add constraint user_supplements_times_check check (cardinality(times) <= 12 and array_position(times, null) is null
    and char_length(array_to_string(times, '')) = 5 * cardinality(times) and array_to_string(times, ',') ~ '^(([01][0-9]|2[0-3]):[0-5][0-9](,|$))*$'),
  add constraint user_supplements_text_check check (char_length(name) <= 80 and char_length(coalesce(dosage, '')) <= 60 and char_length(coalesce(notes, '')) <= 300);

create or replace function private.limit_rows()
returns trigger language plpgsql security definer set search_path to '' as $$
-- Nombre de lignes par compte : tg_argv[0] = maximum. Le verrou évite que des envois simultanés passent à côté.
declare n int;
begin
  perform pg_advisory_xact_lock(hashtextextended(tg_table_name || new.user_id::text, 0));
  if tg_table_name = 'push_subscriptions' then
    -- même appareil réenregistré : mise à jour, pas un ajout
    if exists (select 1 from public.push_subscriptions s where s.endpoint = to_jsonb(new)->>'endpoint') then return new; end if;
    select count(*) into n from public.push_subscriptions s where s.user_id = new.user_id;
  else
    select count(*) into n from public.user_supplements s where s.user_id = new.user_id;
  end if;
  if n >= tg_argv[0]::int then raise exception 'Nombre maximum atteint (%)', tg_argv[0] using errcode = 'check_violation'; end if;
  return new;
end; $$;
revoke all on function private.limit_rows() from public;
drop trigger if exists user_supplements_limit on public.user_supplements;
create trigger user_supplements_limit before insert on public.user_supplements for each row execute function private.limit_rows('60');
drop trigger if exists push_subscriptions_limit on public.push_subscriptions;
create trigger push_subscriptions_limit before insert on public.push_subscriptions for each row execute function private.limit_rows('30');

-- 5. Longueur des textes : un compte ne peut plus enregistrer des textes géants
alter table public.profiles add constraint profiles_pause_size_check check (octet_length(pause_periods::text) <= 5000);
alter table public.body_measurements add constraint body_measurements_type_check check (char_length(measure_type) <= 40);
alter table public.favorite_meals add constraint favorite_meals_name_check check (char_length(name) <= 300);
alter table public.food_library add constraint food_library_text_check check (char_length(name) <= 300 and char_length(coalesce(barcode, '')) <= 64
  and char_length(coalesce(name_en, '')) <= 300 and char_length(coalesce(unit_label_en, '')) <= 60);
alter table public.exercise_library add constraint exercise_library_name_en_check check (char_length(name_en) <= 200);
alter table public.recipes add constraint recipes_text_check check (char_length(name) <= 200 and char_length(coalesce(category, '')) <= 60 and char_length(coalesce(steps, '')) <= 10000);
alter table public.recipe_items add constraint recipe_items_name_check check (char_length(name) <= 300);
alter table public.progress_photos add constraint progress_photos_path_check check (char_length(storage_path) <= 300);
alter table public.push_subscriptions add constraint push_subscriptions_agent_check check (char_length(user_agent) <= 500);
alter table public.supplement_logs add constraint supplement_logs_time_check check (char_length(scheduled_time) <= 10);

-- 6. Commentaires et défis : nom complet entre amis seulement ; sinon le prénom, comme partout ailleurs dans l'appli
create or replace function public.get_workout_comments(p_workout_id uuid)
returns table(id uuid, user_id uuid, username text, full_name text, body text, created_at timestamptz)
language sql security definer set search_path to '' as $$
  select c.id, case when x.known then c.user_id end, p.username,
    case when x.known then p.full_name else nullif(split_part(btrim(p.full_name), ' ', 1), '') end,
    c.body, c.created_at
  from public.workout_comments c
  join public.profiles p on p.id = c.user_id
  cross join lateral (select c.user_id = auth.uid() or private.are_friends(auth.uid(), c.user_id) as known) x
  where c.workout_id = p_workout_id and private.workout_open_to(auth.uid(), p_workout_id)
    and c.user_id <> all(private.blocked_ids(auth.uid()))
  order by c.created_at asc;
$$;

create or replace function public.get_my_challenges()
returns table(id uuid, title text, metric text, start_date date, end_date date, creator_id uuid, creator_name text, my_status text, accepted_count bigint, invited_count bigint)
language sql stable security definer set search_path to '' as $$
  select c.id, c.title, c.metric, c.start_date, c.end_date, c.creator_id,
         case when c.creator_id = auth.uid() or private.are_friends(auth.uid(), c.creator_id) then coalesce(p.full_name, p.username)
              else coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), p.username) end as creator_name,
         me.status as my_status,
         (select count(*) from public.challenge_participants x where x.challenge_id = c.id and x.status = 'accepted'),
         (select count(*) from public.challenge_participants x where x.challenge_id = c.id and x.status = 'invited')
  from public.challenge_participants me
  join public.challenges c on c.id = me.challenge_id
  left join public.profiles p on p.id = c.creator_id
  where me.user_id = auth.uid() and c.mode = 'solo'
  order by c.end_date desc, c.created_at desc
  limit 50;
$$;

-- 7. Trois anciennes fonctions : chemin de recherche vide, comme toutes les autres (leur code nomme déjà les tables en entier)
alter function public.accept_friend_request(uuid) set search_path to '';
alter function public.toggle_workout_reaction(uuid) set search_path to '';
alter function public.can_view_workouts(uuid, uuid) set search_path to '';
