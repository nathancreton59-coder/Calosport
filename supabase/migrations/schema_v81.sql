-- schema_v81 : encourager un ami (chantier 77)
-- Aucune donnée existante n'est modifiée.
--
-- Un ami accepté peut envoyer un encouragement : une phrase choisie dans une liste fixe (jamais de texte libre).
-- Limites : une fois par jour et par ami, 10 par jour en tout (jour de Paris). La personne le voit dans Social, et
-- par notification si elle les a activées : c'est la tâche horaire « send-reminders » qui l'envoie, jamais entre
-- 21 h et 8 h. Celui qui envoie ne sait jamais si l'autre a coupé ses notifications, est en pause ou l'a lu.
-- Conservation : 7 jours. Effacé aussi dès que l'amitié est retirée, que l'un bloque l'autre, ou avec un compte.
--
-- ATTENTION : § 2 remplace private.refuse_blocked_pair (schema_v75) pour y ajouter le cas « cheers ». Si une autre
-- migration l'a modifiée entre-temps, garder les cas des deux.

-- § 1. Table fermée : lue et écrite uniquement par les fonctions ci-dessous
create table public.cheers (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  phrase text not null check (phrase in ('bravo', 'courage', 'ensemble', 'pas', 'energie', 'repos')), -- textes : cheers.js et send-reminders
  day date not null default (now() at time zone 'Europe/Paris')::date,
  created_at timestamptz not null default now(),
  seen_at timestamptz,   -- vu dans l'appli par le destinataire (jamais montré à l'expéditeur)
  push_at timestamptz,   -- pris en charge par la tâche horaire, qu'une notification soit partie ou non
  unique (sender_id, recipient_id, day),
  check (sender_id <> recipient_id)
);
create index cheers_recipient_idx on public.cheers (recipient_id, created_at desc);
create index cheers_push_idx on public.cheers (created_at) where push_at is null;
alter table public.cheers enable row level security;
revoke all on public.cheers from public, anon, authenticated;

-- § 2. Personnes bloquées : même garde que les autres liens entre deux personnes
create or replace function private.refuse_blocked_pair() returns trigger
language plpgsql security definer set search_path to '' as $$
declare v_a uuid; v_b uuid;
begin
  case tg_table_name
    when 'friendships' then v_a := new.user_a; v_b := new.user_b;
    when 'shared_workouts', 'shared_recipes', 'cheers' then v_a := new.sender_id; v_b := new.recipient_id;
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
create trigger cheers_no_blocked before insert on public.cheers
  for each row execute function private.refuse_blocked_pair();

-- § 3. Amitié retirée (ou blocage, qui la retire) : les encouragements entre les deux sont effacés
create function private.cheers_on_unfriend() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  delete from public.cheers c
   where (c.sender_id = old.user_a and c.recipient_id = old.user_b)
      or (c.sender_id = old.user_b and c.recipient_id = old.user_a);
  return old;
end; $$;
create trigger cheers_unfriend after delete on public.friendships
  for each row execute function private.cheers_on_unfriend();

-- § 4. Encourager. La réponse est la même que l'autre personne reçoive ou non une notification.
create function public.send_cheer(p_friend_id uuid, p_phrase text) returns json
language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'Europe/Paris')::date;
  v_count int;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_phrase is null or p_phrase not in ('bravo', 'courage', 'ensemble', 'pas', 'energie', 'repos') then
    return json_build_object('ok', false, 'error', 'Message inconnu.');
  end if;
  if p_friend_id is null or p_friend_id = v_uid then
    return json_build_object('ok', false, 'error', 'Cette personne n''est plus dans tes amis.');
  end if;
  -- mes envois l'un après l'autre (limites), puis la paire (blocage), puis l'amitié gardée jusqu'à la fin :
  -- un retrait ou un blocage au même instant attend, et efface ensuite cet encouragement
  perform pg_advisory_xact_lock(hashtextextended('cheer:' || v_uid::text, 0));
  perform pg_advisory_xact_lock_shared(private.pair_key(v_uid, p_friend_id));
  perform 1 from public.friendships f
   where f.user_a = least(v_uid, p_friend_id) and f.user_b = greatest(v_uid, p_friend_id) and f.status = 'accepted'
   for share;
  if not found then
    return json_build_object('ok', false, 'error', 'Cette personne n''est plus dans tes amis.');
  end if;
  -- déjà fait aujourd'hui (double appui, réponse perdue en route) : rien de plus n'est envoyé
  if exists (select 1 from public.cheers c where c.sender_id = v_uid and c.recipient_id = p_friend_id and c.day = v_day) then
    return json_build_object('ok', true, 'already', true);
  end if;
  if (select count(*) from public.cheers c where c.sender_id = v_uid and c.day = v_day) >= 10 then
    return json_build_object('ok', false, 'error', 'Tu as déjà envoyé 10 encouragements aujourd''hui : reviens demain.');
  end if;
  insert into public.cheers (sender_id, recipient_id, phrase, day) values (v_uid, p_friend_id, p_phrase, v_day);
  get diagnostics v_count = row_count;
  if v_count = 0 then   -- refusé par le déclencheur (blocage)
    return json_build_object('ok', false, 'error', 'Cette personne n''est plus dans tes amis.');
  end if;
  return json_build_object('ok', true);
end; $$;

-- § 5. Mes encouragements des 7 derniers jours : reçus, et envoyés (sans dire s'ils ont été vus)
create function public.get_cheers() returns json
language plpgsql stable security definer set search_path to '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  return json_build_object(
    'today', (now() at time zone 'Europe/Paris')::date,
    'received', coalesce((
      select json_agg(json_build_object('id', c.id, 'friend_id', c.sender_id,
          'name', left(coalesce(nullif(btrim(p.full_name), ''), p.username), 60),
          'phrase', c.phrase, 'created_at', c.created_at, 'seen', c.seen_at is not null) order by c.created_at desc)
      from public.cheers c left join public.profiles p on p.id = c.sender_id
      where c.recipient_id = v_uid and c.created_at > now() - interval '7 days'), '[]'::json),
    'sent', coalesce((
      select json_agg(json_build_object('friend_id', c.recipient_id, 'phrase', c.phrase, 'day', c.day,
          'created_at', c.created_at) order by c.created_at desc)
      from public.cheers c
      where c.sender_id = v_uid and c.created_at > now() - interval '7 days'), '[]'::json));
end; $$;

create function public.mark_cheers_seen(p_ids uuid[]) returns void
language sql security definer set search_path to '' as $$
  update public.cheers c set seen_at = now()
   where c.recipient_id = auth.uid() and c.id = any(p_ids) and c.seen_at is null;
$$;

-- § 6. Pour la tâche horaire seulement : prend les encouragements en attente, une seule fois, regroupés par personne.
-- Déjà vus dans l'appli ou trop anciens (tâche arrêtée un moment) : pris aussi, mais pas de notification.
create function public.claim_cheers() returns json
language sql security definer set search_path to '' as $$
  with pris as (
    update public.cheers c set push_at = now() where c.push_at is null
    returning c.sender_id, c.recipient_id, c.phrase, c.created_at, c.seen_at
  ), par_personne as (
    select x.recipient_id, count(distinct x.sender_id)::int as n,
           (array_agg(x.sender_id order by x.created_at desc))[1] as sender_id,
           (array_agg(x.phrase order by x.created_at desc))[1] as phrase
    from pris x where x.seen_at is null and x.created_at > now() - interval '14 hours'
    group by x.recipient_id
  )
  select coalesce(json_agg(json_build_object('recipient_id', g.recipient_id, 'n', g.n, 'phrase', g.phrase,
      -- prénom seulement : la notification peut s'afficher sur un écran verrouillé
      'name', left(coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), p.username), 30))), '[]'::json)
  from par_personne g left join public.profiles p on p.id = g.sender_id;
$$;

-- § 7. Ménage de nuit : 7 jours de conservation
select cron.schedule('calosport-clean-cheers', '47 3 * * *',
  $$ delete from public.cheers where created_at < now() - interval '7 days' $$);

-- § 8. Droits
revoke all on function private.refuse_blocked_pair(), private.cheers_on_unfriend() from public, anon, authenticated;
revoke all on function public.send_cheer(uuid, text), public.get_cheers(), public.mark_cheers_seen(uuid[]),
  public.claim_cheers() from public, anon, authenticated;
grant execute on function public.send_cheer(uuid, text), public.get_cheers(), public.mark_cheers_seen(uuid[]) to authenticated;
grant execute on function public.claim_cheers() to service_role;
