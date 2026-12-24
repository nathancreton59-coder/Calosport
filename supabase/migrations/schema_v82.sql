-- schema_v82 : défi d'équipe (chantier 78)
-- Aucune donnée existante n'est modifiée : les défis actuels restent en mode 'solo' et se comportent comme avant.
--
-- Deux nouvelles formes, dans les mêmes tables (blocage, amitié retirée et suppression de compte s'appliquent donc déjà) :
--   'duo'   : 2 contre 2. Équipe 1 = le créateur et son coéquipier, équipe 2 = les deux adversaires.
--   'group' : un objectif commun. L'objectif suit le nombre de participants (quelqu'un refuse ou s'en va : il baisse).
-- Les participants peuvent ne pas être amis entre eux : chacun voit le prénom (jamais le nom complet) ou le pseudo
-- des autres et leur part, un simple nombre. Rien de tout cela n'est montré avant d'avoir accepté.
-- Résultat définitif 24 h après le dernier jour : il ne change plus, même si quelqu'un quitte le défi ensuite.

-- § 1. Colonnes et tables
alter table public.challenges
  add column mode text not null default 'solo' check (mode in ('solo', 'duo', 'group')),
  add column goal integer check (goal between 1 and 10000000),
  add column planned smallint check (planned between 2 and 21),   -- personnes prévues au départ, créateur compris
  add constraint challenges_team_fields check (
    (mode = 'solo' and goal is null and planned is null)
    or (mode = 'duo' and goal is null and planned = 4)
    or (mode = 'group' and goal is not null and planned is not null));
alter table public.challenge_participants add column team smallint check (team in (1, 2));

-- Résultats définitifs. Tables fermées : lues seulement par get_my_team_challenges, donc après avoir accepté.
create table public.challenge_finals (
  challenge_id uuid primary key references public.challenges(id) on delete cascade,
  summary jsonb not null,             -- totaux seulement, aucun nom ni identifiant
  created_at timestamptz not null default now()
);
create table public.challenge_final_scores (
  challenge_id uuid not null,
  user_id uuid not null,
  score numeric not null,
  primary key (challenge_id, user_id),
  -- quitter le défi ou supprimer son compte efface sa part
  foreign key (challenge_id, user_id) references public.challenge_participants(challenge_id, user_id) on delete cascade
);
alter table public.challenge_finals enable row level security;
alter table public.challenge_final_scores enable row level security;
revoke all on public.challenge_finals, public.challenge_final_scores from public, anon, authenticated;

-- § 2. Aides internes (schéma fermé)
-- Part d'une personne, jours comptés en heure de Paris, jusqu'à aujourd'hui compris. Une séance ajoutée après coup ou
-- importée compte si sa date tombe pendant le défi. Au plus 2 séances et 3 litres d'eau par jour : un défi d'équipe
-- ne doit pousser personne à en faire trop pour les autres.
create function private.team_score(p_user uuid, p_metric text, p_start date, p_end date) returns numeric
language plpgsql stable security definer set search_path to '' as $$
declare
  v_last date := least(p_end, (now() at time zone 'Europe/Paris')::date);
  v_from timestamptz := p_start::timestamp at time zone 'Europe/Paris';
  v_to timestamptz := (v_last + 1)::timestamp at time zone 'Europe/Paris';
  v numeric := 0;
begin
  if v_last < p_start then return 0; end if;
  if p_metric = 'workouts' then
    select sum(least(d.n, 2)) into v from (
      select count(*) as n from public.workouts w
      where w.user_id = p_user and w.completed = true and w.scheduled_at >= v_from and w.scheduled_at < v_to
      group by (w.scheduled_at at time zone 'Europe/Paris')::date) d;
  elsif p_metric = 'meal_days' then
    select count(distinct (m.logged_at at time zone 'Europe/Paris')::date) into v from public.meals m
    where m.user_id = p_user and m.logged_at >= v_from and m.logged_at < v_to;
  elsif p_metric = 'water_ml' then
    select sum(least(d.ml, 3000)) into v from (
      select sum(wl.amount_ml) as ml from public.water_logs wl
      where wl.user_id = p_user and wl.logged_at >= v_from and wl.logged_at < v_to
      group by (wl.logged_at at time zone 'Europe/Paris')::date) d;
  elsif p_metric = 'xp' then
    select sum(xe.amount) into v from public.xp_events xe
    where xe.user_id = p_user and xe.created_at >= v_from and xe.created_at < v_to;
  end if;
  return coalesce(v, 0);
end; $$;

-- Parts en direct des personnes qui ont accepté : { "<id>": nombre }
create function private.team_live_scores(p_challenge_id uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_object_agg(cp.user_id, private.team_score(cp.user_id, c.metric, c.start_date, c.end_date)), '{}'::jsonb)
  from public.challenge_participants cp join public.challenges c on c.id = cp.challenge_id
  where cp.challenge_id = p_challenge_id and cp.status = 'accepted';
$$;

-- Totaux d'un défi à partir des parts.
-- group : objectif ramené au nombre de participants ; valable à partir de 2.
-- duo : à nombre égal on compare les totaux, sinon la moyenne par personne ; valable si chaque équipe a quelqu'un.
create function private.team_summary(p_challenge_id uuid, p_scores jsonb) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare
  c public.challenges%rowtype;
  n1 int; n2 int; t1 numeric; t2 numeric; v1 numeric; v2 numeric; v_goal numeric;
begin
  select * into c from public.challenges where id = p_challenge_id;
  select count(*) filter (where cp.team is distinct from 2), count(*) filter (where cp.team = 2),
         coalesce(sum((p_scores ->> cp.user_id::text)::numeric) filter (where cp.team is distinct from 2), 0),
         coalesce(sum((p_scores ->> cp.user_id::text)::numeric) filter (where cp.team = 2), 0)
    into n1, n2, t1, t2
  from public.challenge_participants cp where cp.challenge_id = p_challenge_id and cp.status = 'accepted';
  if c.mode = 'group' then
    v_goal := ceil(c.goal::numeric * n1 / c.planned);
    return jsonb_build_object('n', n1, 'total', t1, 'goal', v_goal, 'valid', n1 >= 2, 'reached', n1 >= 2 and t1 >= v_goal);
  end if;
  v1 := case when n1 = n2 then t1 else t1 / greatest(n1, 1) end;
  v2 := case when n1 = n2 then t2 else t2 / greatest(n2, 1) end;
  return jsonb_build_object('n1', n1, 'n2', n2, 'total1', t1, 'total2', t2, 'value1', round(v1, 2), 'value2', round(v2, 2),
    'average', n1 <> n2, 'valid', n1 > 0 and n2 > 0,
    'winner', case when n1 = 0 or n2 = 0 or (t1 = 0 and t2 = 0) then null when v1 > v2 then 1 when v2 > v1 then 2 else 0 end);
end; $$;

-- Fige le résultat une fois pour toutes, 24 h après la fin (le temps de noter une séance oubliée)
create function private.team_finalize(p_challenge_id uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare c public.challenges%rowtype; v_scores jsonb;
begin
  select * into c from public.challenges where id = p_challenge_id and mode <> 'solo' for update;
  if not found or (now() at time zone 'Europe/Paris')::date <= c.end_date + 1
     or exists (select 1 from public.challenge_finals f where f.challenge_id = p_challenge_id) then return; end if;
  v_scores := private.team_live_scores(p_challenge_id);
  insert into public.challenge_finals (challenge_id, summary) values (p_challenge_id, private.team_summary(p_challenge_id, v_scores));
  insert into public.challenge_final_scores (challenge_id, user_id, score)
  select p_challenge_id, cp.user_id, coalesce((v_scores ->> cp.user_id::text)::numeric, 0)
  from public.challenge_participants cp where cp.challenge_id = p_challenge_id and cp.status = 'accepted';
end; $$;

create function private.are_friends(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.friendships f where f.status = 'accepted'
    and f.user_a = least(p_a, p_b) and f.user_b = greatest(p_a, p_b));
$$;

-- § 3. Créer un défi d'équipe
-- duo : p_mates = 1 coéquipier, p_rivals = 2 adversaires. group : p_mates = les invités, p_goal = l'objectif prévu.
create function public.create_team_challenge(
  p_mode text, p_title text, p_metric text, p_start date, p_end date, p_goal integer, p_mates uuid[], p_rivals uuid[] default '{}'
) returns uuid
language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_title text := btrim(coalesce(p_title, ''));
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_mates uuid[] := coalesce(p_mates, '{}');
  v_rivals uuid[] := coalesce(p_rivals, '{}');
  v_all uuid[] := v_mates || v_rivals;
  v_n int := cardinality(v_all);
  v_max bigint;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_mode is null or p_mode not in ('duo', 'group') then raise exception 'Type de défi inconnu'; end if;
  if p_metric is null or p_metric not in ('workouts', 'meal_days', 'water_ml', 'xp') then raise exception 'Type de défi inconnu'; end if;
  if char_length(v_title) not between 1 and 60 then raise exception 'Titre invalide (1 à 60 caractères)'; end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 92 then raise exception 'Dates invalides (3 mois maximum)'; end if;
  if p_start < v_today or p_start > v_today + 60 then raise exception 'Le défi doit commencer bientôt'; end if;
  if p_mode = 'duo' and (cardinality(v_mates) <> 1 or cardinality(v_rivals) <> 2) then
    raise exception 'Il faut un coéquipier et deux adversaires'; end if;
  if p_mode = 'group' and (cardinality(v_rivals) <> 0 or v_n < 1) then raise exception 'Invite au moins un ami'; end if;
  if v_n > 20 then raise exception '20 amis maximum par défi'; end if;
  if (select count(distinct x) from unnest(v_all) x where x <> v_uid) <> v_n then raise exception 'Choisis des amis différents'; end if;
  if exists (select 1 from unnest(v_all) x where not private.are_friends(v_uid, x)) then
    raise exception 'Une de ces personnes n''est plus dans tes amis'; end if;
  if p_mode = 'group' then
    -- objectif atteignable sans excès, par personne et par jour
    v_max := (v_n + 1)::bigint * (p_end - p_start + 1)
      * case p_metric when 'workouts' then 1 when 'meal_days' then 1 when 'water_ml' then 3000 else 500 end;
    if p_goal is null or p_goal < 1 or p_goal > v_max then raise exception 'Objectif trop élevé ou invalide'; end if;
  end if;
  -- limite anti-abus commune à tous les défis : 10 par jour
  perform pg_advisory_xact_lock(hashtextextended('challenge:' || v_uid::text, 0));
  if (select count(*) from public.challenges c where c.creator_id = v_uid and c.created_at > now() - interval '1 day') >= 10 then
    raise exception 'Trop de défis créés aujourd''hui';
  end if;

  insert into public.challenges (creator_id, title, metric, start_date, end_date, mode, goal, planned)
  values (v_uid, v_title, p_metric, p_start, p_end, p_mode, case when p_mode = 'group' then p_goal end, v_n + 1)
  returning id into v_id;
  insert into public.challenge_participants (challenge_id, user_id, status, responded_at, team)
  values (v_id, v_uid, 'accepted', now(), case when p_mode = 'duo' then 1 end);
  insert into public.challenge_participants (challenge_id, user_id, status, team)
  select v_id, x, 'invited', case when p_mode = 'duo' then case when x = any(v_mates) then 1 else 2 end end
  from unnest(v_all) x;
  -- blocage posé au même instant : le déclencheur challenge_participants_no_blocked a ignoré une ligne
  if (select count(*) from public.challenge_participants cp where cp.challenge_id = v_id) <> v_n + 1 then
    raise exception 'Une de ces personnes n''est plus dans tes amis';
  end if;
  return v_id;
end; $$;

-- § 4. Accepter, refuser, quitter : même fonction pour tous les défis. Rien ne change pour les défis 'solo'.
create or replace function public.respond_challenge(p_challenge_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_end date;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  -- défi d'équipe dont je fais partie
  select c.end_date into v_end from public.challenges c join public.challenge_participants cp on cp.challenge_id = c.id
   where c.id = p_challenge_id and cp.user_id = v_uid and c.mode <> 'solo';
  if found then
    if p_accept and (now() at time zone 'Europe/Paris')::date > v_end then raise exception 'Ce défi est terminé'; end if;
    -- quitter un défi fini ne change pas le résultat des autres
    if not p_accept then perform private.team_finalize(p_challenge_id); end if;
  end if;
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

-- § 5. Liste des défis d'équipe (invitations comprises)
-- Avant d'avoir accepté : le nom de la personne qui invite, l'objectif, le nombre de personnes et combien ne sont pas
-- dans mes amis. Aucun autre nom, aucun score. Après : prénom ou pseudo et part de ceux qui ont accepté.
-- Aucun identifiant de compte n'est renvoyé. Personnes bloquées (dans un sens ou dans l'autre) : sans nom.
create function public.get_my_team_challenges() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_hidden uuid[] := private.blocked_ids(auth.uid());
  v_out jsonb := '[]'::jsonb;
  v_scores jsonb; v_sum jsonb; v_people jsonb; v_strangers int; v_accepted int; v_invited int; v_creator text;
  r record;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  for r in
    select c.*, me.status as my_status, me.team as my_team
    from public.challenge_participants me join public.challenges c on c.id = me.challenge_id
    where me.user_id = v_uid and c.mode <> 'solo' and (me.status = 'accepted' or c.end_date >= v_today)
    order by c.end_date desc, c.created_at desc limit 40
  loop
    select count(*) filter (where cp.status = 'accepted'), count(*) filter (where cp.status = 'invited'),
           count(*) filter (where cp.user_id <> v_uid and not private.are_friends(v_uid, cp.user_id))
      into v_accepted, v_invited, v_strangers
    from public.challenge_participants cp where cp.challenge_id = r.id;
    select coalesce(nullif(btrim(p.full_name), ''), p.username) into v_creator
    from public.profiles p where p.id = r.creator_id and p.id <> all(v_hidden);
    v_sum := null; v_people := null;
    if r.my_status = 'accepted' then
      if v_today > r.end_date + 1 then perform private.team_finalize(r.id); end if;
      select f.summary into v_sum from public.challenge_finals f where f.challenge_id = r.id;
      if found then
        select coalesce(jsonb_object_agg(s.user_id, s.score), '{}'::jsonb) into v_scores
        from public.challenge_final_scores s where s.challenge_id = r.id;
      else
        v_scores := private.team_live_scores(r.id);
        v_sum := private.team_summary(r.id, v_scores);
      end if;
      select jsonb_agg(jsonb_build_object('is_me', x.me, 'team', x.team, 'status', x.status, 'name', x.name, 'score', x.score)
                       order by x.status, x.score desc nulls last, x.me desc, x.name) into v_people
      from (
        select cp.user_id = v_uid as me, cp.team, cp.status,
          case when cp.user_id <> all(v_hidden) and (cp.status = 'accepted' or r.creator_id = v_uid) then
            coalesce(nullif(btrim(case when cp.user_id = v_uid or private.are_friends(v_uid, cp.user_id) then p.full_name
                                       else split_part(btrim(p.full_name), ' ', 1) end), ''), p.username) end as name,
          case when cp.status = 'accepted' then coalesce((v_scores ->> cp.user_id::text)::numeric, 0) end as score
        from public.challenge_participants cp left join public.profiles p on p.id = cp.user_id
        where cp.challenge_id = r.id) x;
    end if;
    v_out := v_out || jsonb_build_object(
      'id', r.id, 'mode', r.mode, 'title', r.title, 'metric', r.metric, 'start_date', r.start_date, 'end_date', r.end_date,
      'goal', r.goal, 'planned', r.planned, 'is_creator', r.creator_id is not distinct from v_uid, 'creator_name', v_creator,
      'my_status', r.my_status, 'my_team', r.my_team, 'accepted_count', v_accepted, 'invited_count', v_invited,
      'strangers', v_strangers, 'summary', v_sum, 'people', v_people,
      'final', exists (select 1 from public.challenge_finals f where f.challenge_id = r.id));
  end loop;
  return v_out;
end; $$;

-- § 6. Les fonctions des défis actuels ne voient pas les défis d'équipe (une ancienne version de l'app en copie sur un
-- téléphone n'affiche donc pas une invitation sans dire ce qui sera montré). Une condition ajoutée à chacune ; et le classement ne donne
-- plus que le prénom des participants qui ne sont pas mes amis.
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
  where me.user_id = auth.uid() and c.mode = 'solo'
  order by c.end_date desc, c.created_at desc
  limit 50;
$$;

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
      and exists (select 1 from public.challenges s where s.id = cp.challenge_id and s.mode = 'solo')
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
    -- nom complet entre amis seulement ; sinon le prénom, comme annoncé dans la politique de confidentialité
    case when cp.user_id <> all(v_hidden) and (cp.status = 'accepted' or c.creator_id = v_uid) then
      case when cp.user_id = v_uid or private.are_friends(v_uid, cp.user_id) then pr.full_name
           else nullif(split_part(btrim(pr.full_name), ' ', 1), '') end end,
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

-- § 7. Droits
revoke all on function private.team_score(uuid, text, date, date), private.team_live_scores(uuid), private.team_summary(uuid, jsonb),
  private.team_finalize(uuid), private.are_friends(uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_team_challenge(text, text, text, date, date, integer, uuid[], uuid[]),
  public.get_my_team_challenges() from public, anon;
grant execute on function public.create_team_challenge(text, text, text, date, date, integer, uuid[], uuid[]),
  public.get_my_team_challenges() to authenticated;
