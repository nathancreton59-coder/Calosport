-- schema_v52 : partager une séance ou un programme avec un ami (chantier 29)
--
-- L'expéditeur envoie à un ou plusieurs amis (amitié acceptée obligatoire) une COPIE de la séance :
-- nom de la séance, type, durée prévue, et pour chaque exercice : nom, muscle, repos, séries
-- (répétitions, charge seulement si l'expéditeur l'a choisi, distance / durée pour le cardio).
-- Rien d'autre n'est partagé : ni notes, ni date, ni poids corporel, ni repas.
-- Le contenu est nettoyé côté serveur (shared_clean_payload) : toute autre clé est jetée.
-- L'ami voit l'envoi dans Social et peut le copier dans son Sport (nouvelle séance à lui).
-- Conservation : 60 jours, supprimé dès que l'un des deux le supprime, que l'amitié est retirée
-- ou que l'un des comptes est supprimé (cascade). Aucune donnée existante n'est modifiée.

create table if not exists public.shared_workouts (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('workout', 'program')),
  title text not null check (char_length(title) between 1 and 80),
  payload jsonb not null,
  with_weights boolean not null default false,
  created_at timestamptz not null default now(),
  copied_at timestamptz,
  check (sender_id <> recipient_id)
);

create index if not exists shared_workouts_recipient_idx on public.shared_workouts(recipient_id, created_at desc);
create index if not exists shared_workouts_sender_idx on public.shared_workouts(sender_id);

alter table public.shared_workouts enable row level security;

-- Lecture seule par l'expéditeur et le destinataire ; toute écriture passe par les fonctions ci-dessous.
drop policy if exists "shared_workouts_select_own" on public.shared_workouts;
create policy "shared_workouts_select_own" on public.shared_workouts
  for select to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

-- ---------- Nettoyage du contenu : on ne garde que les champs autorisés ----------
create or replace function public.shared_clean_payload(p jsonb, p_with_weights boolean)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('days', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', left(coalesce(d.v->>'name', ''), 80),
      'type', left(coalesce(d.v->>'type', ''), 30),
      'duration', case when jsonb_typeof(d.v->'duration') = 'number'
                       then least(greatest(round((d.v->>'duration')::numeric), 0), 600)::int end,
      'exercises', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', left(btrim(coalesce(e.v->>'name', '')), 80),
          'muscle', left(coalesce(e.v->>'muscle', ''), 30),
          'rest', case when jsonb_typeof(e.v->'rest') = 'number'
                       then least(greatest(round((e.v->>'rest')::numeric), 0), 900)::int end,
          'sets', coalesce((
            select jsonb_agg(jsonb_build_object(
              'reps', case when jsonb_typeof(s.v->'reps') = 'number'
                           then least(greatest(round((s.v->>'reps')::numeric), 0), 500)::int end,
              'kg', case when p_with_weights and jsonb_typeof(s.v->'kg') = 'number'
                         then least(greatest(round((s.v->>'kg')::numeric, 2), 0), 1000) end,
              'km', case when jsonb_typeof(s.v->'km') = 'number'
                         then least(greatest(round((s.v->>'km')::numeric, 2), 0), 500) end,
              'sec', case when jsonb_typeof(s.v->'sec') = 'number'
                          then least(greatest(round((s.v->>'sec')::numeric), 0), 86400)::int end,
              'warmup', coalesce(s.v->>'warmup', 'false') = 'true'
            ) order by s.i)
            from jsonb_array_elements(case when jsonb_typeof(e.v->'sets') = 'array' then e.v->'sets' else '[]'::jsonb end)
                 with ordinality as s(v, i)
            where s.i <= 15
          ), '[]'::jsonb)
        ) order by e.i)
        from jsonb_array_elements(case when jsonb_typeof(d.v->'exercises') = 'array' then d.v->'exercises' else '[]'::jsonb end)
             with ordinality as e(v, i)
        where e.i <= 20 and btrim(coalesce(e.v->>'name', '')) <> ''
      ), '[]'::jsonb)
    ) order by d.i)
    from jsonb_array_elements(case when jsonb_typeof(p->'days') = 'array' then p->'days' else '[]'::jsonb end)
         with ordinality as d(v, i)
    where d.i <= 7
  ), '[]'::jsonb));
$$;
revoke all on function public.shared_clean_payload(jsonb, boolean) from public, anon, authenticated;

-- ---------- Envoyer à des amis ----------
create or replace function public.share_workout(
  p_friend_ids uuid[], p_kind text, p_title text, p_payload jsonb, p_with_weights boolean
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_payload jsonb;
  v_count integer;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_kind not in ('workout', 'program') then raise exception 'Type inconnu'; end if;
  if char_length(v_title) < 1 or char_length(v_title) > 80 then raise exception 'Nom invalide (1 à 80 caractères)'; end if;
  if p_payload is null or octet_length(p_payload::text) > 100000 then raise exception 'Séance trop grande'; end if;
  if coalesce(array_length(p_friend_ids, 1), 0) = 0 or array_length(p_friend_ids, 1) > 50 then raise exception 'Choisis au moins un ami'; end if;
  if (select count(*) from public.shared_workouts w
      where w.sender_id = v_uid and w.created_at > now() - interval '1 day') >= 100 then
    raise exception 'Trop d''envois aujourd''hui, réessaie demain';
  end if;

  v_payload := public.shared_clean_payload(p_payload, coalesce(p_with_weights, false));
  if jsonb_array_length(v_payload->'days') = 0
     or not exists (select 1 from jsonb_array_elements(v_payload->'days') d where jsonb_array_length(d->'exercises') > 0) then
    raise exception 'Aucun exercice à envoyer';
  end if;

  -- seuls les vrais amis (amitié acceptée) reçoivent ; les autres identifiants sont ignorés
  insert into public.shared_workouts (sender_id, recipient_id, kind, title, payload, with_weights)
  select distinct v_uid, f_id, p_kind, v_title, v_payload, coalesce(p_with_weights, false)
  from unnest(p_friend_ids) as f_id
  where f_id is not null and f_id <> v_uid
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.user_a = v_uid and f.user_b = f_id) or (f.user_b = v_uid and f.user_a = f_id))
    );
  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'Aucun ami valide'; end if;
  return v_count;
end;
$$;
revoke all on function public.share_workout(uuid[], text, text, jsonb, boolean) from public, anon;
grant execute on function public.share_workout(uuid[], text, text, jsonb, boolean) to authenticated;

-- ---------- Ce que j'ai reçu (avec le nom de l'expéditeur) ----------
create or replace function public.get_shared_workouts()
returns table (id uuid, kind text, title text, payload jsonb, with_weights boolean,
               created_at timestamptz, copied_at timestamptz, sender_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  -- conservation limitée à 60 jours
  delete from public.shared_workouts w
  where (w.recipient_id = v_uid or w.sender_id = v_uid) and w.created_at < now() - interval '60 days';

  return query
  select w.id, w.kind, w.title, w.payload, w.with_weights, w.created_at, w.copied_at,
         coalesce(nullif(p.full_name, ''), p.username, 'Ami')::text
  from public.shared_workouts w
  left join public.profiles p on p.id = w.sender_id
  where w.recipient_id = v_uid
  order by w.created_at desc
  limit 50;
end;
$$;
revoke all on function public.get_shared_workouts() from public, anon;
grant execute on function public.get_shared_workouts() to authenticated;

-- ---------- Marquer comme copié / supprimer ----------
create or replace function public.mark_shared_workout_copied(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.shared_workouts set copied_at = now()
  where id = p_id and recipient_id = (select auth.uid());
$$;
revoke all on function public.mark_shared_workout_copied(uuid) from public, anon;
grant execute on function public.mark_shared_workout_copied(uuid) to authenticated;

create or replace function public.delete_shared_workout(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.shared_workouts
  where id = p_id and (recipient_id = (select auth.uid()) or sender_id = (select auth.uid()));
$$;
revoke all on function public.delete_shared_workout(uuid) from public, anon;
grant execute on function public.delete_shared_workout(uuid) to authenticated;

-- ---------- Amitié retirée : les envois entre les deux sont supprimés ----------
create or replace function public.shared_workouts_on_unfriend()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.shared_workouts w
  where (w.sender_id = old.user_a and w.recipient_id = old.user_b)
     or (w.sender_id = old.user_b and w.recipient_id = old.user_a);
  return old;
end;
$$;
revoke all on function public.shared_workouts_on_unfriend() from public, anon, authenticated;

drop trigger if exists shared_workouts_unfriend on public.friendships;
create trigger shared_workouts_unfriend
  after delete on public.friendships
  for each row execute function public.shared_workouts_on_unfriend();
