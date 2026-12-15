-- schema_v37 : défis entre amis (chantier 6)
--
-- Un défi : un titre, une mesure (séances, jours où l'on a noté ses repas, eau bue, XP gagnée),
-- une date de début et de fin. Le créateur invite des amis (amitié acceptée obligatoire).
-- Confidentialité : les tables ne sont lisibles qu'à travers les règles RLS ci-dessous et les
-- fonctions RPC. Le score est CALCULÉ côté serveur (get_challenge_scores) et seul ce nombre est
-- renvoyé aux participants : jamais le détail des séances, repas ou verres d'eau.
-- Aucune donnée existante n'est modifiée.

create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references auth.users(id) on delete set null,
  title text not null check (char_length(title) between 1 and 60),
  metric text not null check (metric in ('workouts', 'meal_days', 'water_ml', 'xp')),
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date <= 92)
);

create table if not exists public.challenge_participants (
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'accepted')),
  invited_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (challenge_id, user_id)
);

create index if not exists challenge_participants_user_idx on public.challenge_participants(user_id);
create index if not exists challenges_creator_idx on public.challenges(creator_id);

alter table public.challenges enable row level security;
alter table public.challenge_participants enable row level security;

-- Aide (SECURITY DEFINER pour éviter une boucle entre les règles RLS des deux tables)
create or replace function public.is_challenge_member(p_challenge_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.challenge_participants cp
    where cp.challenge_id = p_challenge_id and cp.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_challenge_member(uuid) from public, anon;
grant execute on function public.is_challenge_member(uuid) to authenticated;

-- Lecture seule pour les membres du défi ; toute écriture passe par les fonctions ci-dessous.
drop policy if exists "challenges_select_members" on public.challenges;
create policy "challenges_select_members" on public.challenges
  for select to authenticated
  using (creator_id = (select auth.uid()) or public.is_challenge_member(id));

drop policy if exists "challenge_participants_select_members" on public.challenge_participants;
create policy "challenge_participants_select_members" on public.challenge_participants
  for select to authenticated
  using (public.is_challenge_member(challenge_id));

-- ---------- Créer un défi et inviter des amis ----------
create or replace function public.create_challenge(
  p_title text, p_metric text, p_start date, p_end date, p_friend_ids uuid[]
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_title text := btrim(coalesce(p_title, ''));
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if char_length(v_title) < 1 or char_length(v_title) > 60 then raise exception 'Titre invalide (1 à 60 caractères)'; end if;
  if p_metric not in ('workouts', 'meal_days', 'water_ml', 'xp') then raise exception 'Type de défi inconnu'; end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 92 then raise exception 'Dates invalides (3 mois maximum)'; end if;
  if p_start < v_today - 1 or p_start > v_today + 60 then raise exception 'Le défi doit commencer bientôt'; end if;
  if coalesce(array_length(p_friend_ids, 1), 0) < 1 then raise exception 'Invite au moins un ami'; end if;
  if array_length(p_friend_ids, 1) > 20 then raise exception '20 amis maximum par défi'; end if;
  -- limite anti-abus : 10 défis créés par jour
  if (select count(*) from public.challenges c where c.creator_id = v_uid and c.created_at > now() - interval '1 day') >= 10 then
    raise exception 'Trop de défis créés aujourd''hui';
  end if;

  insert into public.challenges (creator_id, title, metric, start_date, end_date)
  values (v_uid, v_title, p_metric, p_start, p_end)
  returning id into v_id;

  insert into public.challenge_participants (challenge_id, user_id, status, responded_at)
  values (v_id, v_uid, 'accepted', now());

  -- seuls les vrais amis (amitié acceptée) sont invités ; les autres identifiants sont ignorés
  insert into public.challenge_participants (challenge_id, user_id, status)
  select distinct v_id, f_id, 'invited'
  from unnest(p_friend_ids) as f_id
  where f_id <> v_uid
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.user_a = v_uid and f.user_b = f_id) or (f.user_b = v_uid and f.user_a = f_id))
    )
  on conflict do nothing;

  if (select count(*) from public.challenge_participants cp where cp.challenge_id = v_id) < 2 then
    raise exception 'Aucun ami valide à inviter';
  end if;
  return v_id;
end;
$$;

-- ---------- Accepter / refuser une invitation, quitter un défi ----------
create or replace function public.respond_challenge(p_challenge_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_accept then
    update public.challenge_participants
       set status = 'accepted', responded_at = now()
     where challenge_id = p_challenge_id and user_id = v_uid;
  else
    -- refuser une invitation ou quitter le défi : on retire uniquement sa propre ligne
    delete from public.challenge_participants
     where challenge_id = p_challenge_id and user_id = v_uid;
    -- défi devenu vide : on le supprime
    delete from public.challenges c
     where c.id = p_challenge_id
       and not exists (select 1 from public.challenge_participants cp where cp.challenge_id = c.id);
  end if;
end;
$$;

-- ---------- Supprimer un défi (créateur seulement) ----------
create or replace function public.delete_challenge(p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  delete from public.challenges where id = p_challenge_id and creator_id = auth.uid();
end;
$$;

-- ---------- Mes défis (invitations comprises) ----------
create or replace function public.get_my_challenges()
returns table (
  id uuid, title text, metric text, start_date date, end_date date,
  creator_id uuid, creator_name text, my_status text,
  accepted_count bigint, invited_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.title, c.metric, c.start_date, c.end_date, c.creator_id,
         coalesce(p.full_name, p.username) as creator_name,
         me.status as my_status,
         (select count(*) from public.challenge_participants x where x.challenge_id = c.id and x.status = 'accepted'),
         (select count(*) from public.challenge_participants x where x.challenge_id = c.id and x.status = 'invited')
  from public.challenge_participants me
  join public.challenges c on c.id = me.challenge_id
  left join public.profiles p on p.id = c.creator_id
  where me.user_id = auth.uid()
  order by c.end_date desc, c.created_at desc
  limit 50;
$$;

-- ---------- Classement d'un défi : seul le score est renvoyé ----------
-- Réservé aux participants qui ont accepté. Les invités en attente apparaissent sans score.
create or replace function public.get_challenge_scores(p_challenge_id uuid)
returns table (user_id uuid, username text, full_name text, status text, score numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
  -- bornes en heure de Paris (début du premier jour → fin du dernier jour)
  v_from := (c.start_date::timestamp) at time zone 'Europe/Paris';
  v_to := ((c.end_date + 1)::timestamp) at time zone 'Europe/Paris';

  return query
  select cp.user_id, pr.username, pr.full_name, cp.status,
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
end;
$$;

revoke all on function public.create_challenge(text, text, date, date, uuid[]) from public, anon;
revoke all on function public.respond_challenge(uuid, boolean) from public, anon;
revoke all on function public.delete_challenge(uuid) from public, anon;
revoke all on function public.get_my_challenges() from public, anon;
revoke all on function public.get_challenge_scores(uuid) from public, anon;
grant execute on function public.create_challenge(text, text, date, date, uuid[]) to authenticated;
grant execute on function public.respond_challenge(uuid, boolean) to authenticated;
grant execute on function public.delete_challenge(uuid) to authenticated;
grant execute on function public.get_my_challenges() to authenticated;
grant execute on function public.get_challenge_scores(uuid) to authenticated;

-- ---------- Suppression de compte : nettoyer aussi les défis ----------
-- Définition reprise de la base (pg_get_functiondef) ; seuls les nettoyages des défis sont ajoutés avant.
CREATE OR REPLACE FUNCTION public.delete_user()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- défis : retirer sa participation, supprimer les défis qu'on a créés
  delete from public.challenge_participants where user_id = auth.uid();
  delete from public.challenges where creator_id = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$function$;
