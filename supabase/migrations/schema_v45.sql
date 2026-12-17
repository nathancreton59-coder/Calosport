-- schema_v45 : séance à deux en direct (chantier 20)
--
-- Pendant une séance en cours, on invite un ami (amitié acceptée obligatoire). S'il accepte, chacun voit
-- en direct les séries validées de l'autre (nom de l'exercice, kg × reps ou durée / distance), relues
-- toutes les quelques secondes.
-- Confidentialité :
--   - les deux tables ne sont lisibles que par les deux participants (RLS) et toute écriture passe par
--     les fonctions ci-dessous ;
--   - une invitation expire au bout de 15 minutes, une séance à deux au bout de 3 heures ;
--   - quand la séance à deux se termine (l'un des deux la quitte ou la termine, ou 3 h passées), les séries
--     partagées sont effacées ; la ligne de la séance est effacée 1 heure après ;
--   - les vraies séries restent dans workout_sets (privées), rien n'est modifié dans les données existantes.

create table if not exists public.duo_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'active', 'ended', 'declined')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ends_at timestamptz not null default now() + interval '15 minutes',
  ended_at timestamptz,
  ended_by uuid,
  check (host_id <> guest_id)
);

create table if not exists public.duo_sets (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.duo_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise text not null check (char_length(exercise) between 1 and 80),
  set_number int,
  is_warmup boolean not null default false,
  weight_kg numeric(6,2),
  reps int,
  duration_sec int,
  distance_km numeric(7,3),
  created_at timestamptz not null default now()
);

create index if not exists duo_sessions_host_idx on public.duo_sessions(host_id);
create index if not exists duo_sessions_guest_idx on public.duo_sessions(guest_id);
create index if not exists duo_sets_session_idx on public.duo_sets(session_id);
create index if not exists duo_sets_user_idx on public.duo_sets(user_id);

alter table public.duo_sessions enable row level security;
alter table public.duo_sets enable row level security;

-- Lecture : les deux participants seulement, et seulement tant que la séance à deux n'est pas finie.
drop policy if exists "duo_sessions_select_members" on public.duo_sessions;
create policy "duo_sessions_select_members" on public.duo_sessions
  for select to authenticated
  using ((select auth.uid()) in (host_id, guest_id));

drop policy if exists "duo_sets_select_members" on public.duo_sets;
create policy "duo_sets_select_members" on public.duo_sets
  for select to authenticated
  using (exists (
    select 1 from public.duo_sessions s
    where s.id = session_id and s.status = 'active' and s.ends_at > now()
      and (select auth.uid()) in (s.host_id, s.guest_id)
  ));
-- Aucune règle insert / update / delete : écriture uniquement par les fonctions SECURITY DEFINER.

-- ---------- Ménage : invitations expirées, séances finies ----------
create or replace function public.duo_cleanup()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.duo_sessions
     set status = 'ended', ended_at = coalesce(ended_at, now())
   where status in ('invited', 'active') and ends_at <= now();
  delete from public.duo_sets d
   using public.duo_sessions s
   where d.session_id = s.id and s.status <> 'active';
  delete from public.duo_sessions
   where status in ('ended', 'declined') and coalesce(ended_at, created_at) < now() - interval '1 hour';
$$;
revoke all on function public.duo_cleanup() from public, anon, authenticated;

-- ---------- Inviter un ami ----------
create or replace function public.duo_invite(p_friend_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  perform public.duo_cleanup();
  if p_friend_id is null or p_friend_id = v_uid then raise exception 'Ami invalide'; end if;
  if not exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.user_a = v_uid and f.user_b = p_friend_id) or (f.user_b = v_uid and f.user_a = p_friend_id))
  ) then raise exception 'Cette personne n''est pas dans tes amis'; end if;
  if exists (select 1 from public.duo_sessions s where s.status = 'active' and v_uid in (s.host_id, s.guest_id)) then
    raise exception 'Tu es déjà en séance à deux';
  end if;
  if exists (select 1 from public.duo_sessions s where s.status = 'active' and p_friend_id in (s.host_id, s.guest_id)) then
    raise exception 'Ton ami est déjà en séance à deux';
  end if;
  -- limite anti-abus : 20 invitations par jour
  if (select count(*) from public.duo_sessions s where s.host_id = v_uid and s.created_at > now() - interval '1 day') >= 20 then
    raise exception 'Trop d''invitations aujourd''hui';
  end if;
  -- une seule invitation en attente à la fois : la précédente est annulée
  update public.duo_sessions set status = 'ended', ended_at = now(), ended_by = v_uid
   where host_id = v_uid and status = 'invited';

  insert into public.duo_sessions (host_id, guest_id, status, ends_at)
  values (v_uid, p_friend_id, 'invited', now() + interval '15 minutes')
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------- Accepter / refuser une invitation ----------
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
     where id = p_session_id;
  else
    update public.duo_sessions set status = 'declined', ended_at = now(), ended_by = v_uid
     where id = p_session_id;
  end if;
  perform public.duo_cleanup();
end;
$$;

-- ---------- Partager une série validée ----------
create or replace function public.duo_add_set(
  p_session_id uuid, p_exercise text, p_set_number int, p_is_warmup boolean,
  p_weight_kg numeric, p_reps int, p_duration_sec int, p_distance_km numeric
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not exists (
    select 1 from public.duo_sessions s
    where s.id = p_session_id and s.status = 'active' and s.ends_at > now() and v_uid in (s.host_id, s.guest_id)
  ) then return; end if; -- séance à deux finie : on n'envoie plus rien, sans erreur
  if (select count(*) from public.duo_sets d where d.session_id = p_session_id and d.user_id = v_uid) >= 300 then return; end if;
  insert into public.duo_sets (session_id, user_id, exercise, set_number, is_warmup, weight_kg, reps, duration_sec, distance_km)
  values (
    p_session_id, v_uid, left(btrim(coalesce(nullif(btrim(p_exercise), ''), 'Exercice')), 80), p_set_number, coalesce(p_is_warmup, false),
    case when p_weight_kg between 0 and 2000 then p_weight_kg end,
    case when p_reps between 0 and 1000 then p_reps end,
    case when p_duration_sec between 0 and 86400 then p_duration_sec end,
    case when p_distance_km between 0 and 1000 then p_distance_km end
  );
end;
$$;

-- ---------- Quitter / terminer (vaut pour les deux) ----------
create or replace function public.duo_end(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  update public.duo_sessions set status = 'ended', ended_at = now(), ended_by = v_uid
   where id = p_session_id and status in ('invited', 'active') and v_uid in (host_id, guest_id);
  perform public.duo_cleanup();
end;
$$;

-- ---------- État complet, relu régulièrement par la page Sport ----------
-- Renvoie : la séance à deux en cours (ou l'invitation envoyée / la fin récente), les invitations reçues,
-- et les séries de l'ami (jamais celles d'une autre personne).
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
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  perform public.duo_cleanup();

  -- séance active d'abord, sinon invitation envoyée, sinon séance finie depuis moins d'une heure
  select * into v_s from public.duo_sessions s
   where v_uid in (s.host_id, s.guest_id)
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

revoke all on function public.duo_invite(uuid) from public, anon;
revoke all on function public.duo_respond(uuid, boolean) from public, anon;
revoke all on function public.duo_add_set(uuid, text, int, boolean, numeric, int, int, numeric) from public, anon;
revoke all on function public.duo_end(uuid) from public, anon;
revoke all on function public.duo_state() from public, anon;
grant execute on function public.duo_invite(uuid) to authenticated;
grant execute on function public.duo_respond(uuid, boolean) to authenticated;
grant execute on function public.duo_add_set(uuid, text, int, boolean, numeric, int, int, numeric) to authenticated;
grant execute on function public.duo_end(uuid) to authenticated;
grant execute on function public.duo_state() to authenticated;
