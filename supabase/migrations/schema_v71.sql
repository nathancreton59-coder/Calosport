-- schema_v71 : liste de courses partagée avec des amis (chantier 35)
--
-- Le propriétaire partage sa liste de courses (page Recettes → 🛒 Courses) avec un ou plusieurs amis
-- (amitié acceptée obligatoire). L'ami reçoit une invitation et choisit de rejoindre ou non.
-- Une fois rejoint, tous voient la même liste et peuvent cocher / ajouter / retirer des articles.
-- Contenu partagé : seulement les articles de la liste (nom, quantité, rayon, coché ou non).
-- Rien d'autre : ni plan de repas, ni objectifs, ni repas notés, ni poids.
-- La liste personnelle de l'ami (meal_plans.shopping) n'est jamais modifiée ; il la retrouve en quittant.
-- Le propriétaire garde la liste partagée dans sa propre liste quand le partage s'arrête.
-- Fin du partage : un membre quitte, le propriétaire arrête, l'amitié est supprimée (le membre est retiré),
-- un compte est supprimé (cascade). Toute écriture passe par les fonctions ci-dessous.
-- Aucune donnée existante n'est modifiée.

create table if not exists public.shopping_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  version integer not null default 0,
  recent_ops text[] not null default '{}',   -- identifiants des dernières modifications (pas de double envoi)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shopping_share_members (
  share_id uuid not null references public.shopping_shares(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'accepted')),
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  primary key (share_id, user_id)
);
create index if not exists shopping_share_members_user_idx on public.shopping_share_members(user_id);

alter table public.shopping_shares enable row level security;
alter table public.shopping_share_members enable row level security;

-- Lecture directe : chacun ses propres lignes ; la liste commune se lit par get_shopping_share().
drop policy if exists "shopping_shares_select_owner" on public.shopping_shares;
create policy "shopping_shares_select_owner" on public.shopping_shares
  for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "shopping_share_members_select_own" on public.shopping_share_members;
create policy "shopping_share_members_select_own" on public.shopping_share_members
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------- Nettoyage d'un article : seuls les champs connus, tailles limitées ----------
create or replace function public.shopping_clean_item(x jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(x) <> 'object'
              or btrim(coalesce(x->>'k', '')) = '' or btrim(coalesce(x->>'n', '')) = '' then null
  else jsonb_strip_nulls(jsonb_build_object(
    'k', left(x->>'k', 120),
    'n', left(btrim(x->>'n'), 80),
    'g', case when jsonb_typeof(x->'g') = 'number' then least(greatest(round((x->>'g')::numeric, 1), 0), 100000) end,
    'r', left(coalesce(x->>'r', '📝 Autres'), 40),
    'ml', case when x->>'ml' = 'true' then true end,
    'pc', case when jsonb_typeof(x->'pc') = 'number' then least(greatest(round((x->>'pc')::numeric), 1), 5000) end,
    'm', case when x->>'m' = 'true' then true end,
    'c', coalesce(x->>'c', 'false') = 'true'
  )) end;
$$;
revoke all on function public.shopping_clean_item(jsonb) from public, anon, authenticated;

create or replace function public.shopping_clean_items(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(c order by i), '[]'::jsonb)
  from (
    select public.shopping_clean_item(v) as c, i
    from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality as a(v, i)
    where i <= 300
  ) s
  where c is not null;
$$;
revoke all on function public.shopping_clean_items(jsonb) from public, anon, authenticated;

-- Partage dont je fais partie (propriétaire, ou membre ayant rejoint)
create or replace function public.shopping_my_share(p_uid uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select s.id from public.shopping_shares s where s.owner_id = p_uid),
    (select m.share_id from public.shopping_share_members m where m.user_id = p_uid and m.status = 'accepted' limit 1));
$$;
revoke all on function public.shopping_my_share(uuid) from public, anon, authenticated;

-- Arrêt d'un partage : la liste commune revient dans la liste du propriétaire, puis le partage est supprimé
create or replace function public.shopping_share_close(p_share uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid; v_items jsonb;
begin
  select owner_id, items into v_owner, v_items from public.shopping_shares where id = p_share;
  if v_owner is null then return; end if;
  insert into public.meal_plans (user_id, shopping, updated_at) values (v_owner, v_items, now())
  on conflict (user_id) do update set shopping = excluded.shopping, updated_at = now();
  delete from public.shopping_shares where id = p_share;
end;
$$;
revoke all on function public.shopping_share_close(uuid) from public, anon, authenticated;

-- ---------- Inviter des amis (crée le partage avec la liste actuelle si besoin) ----------
create or replace function public.shopping_share_invite(p_friend_ids uuid[], p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_share uuid;
  v_count integer;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if coalesce(array_length(p_friend_ids, 1), 0) = 0 then raise exception 'Choisis au moins un ami'; end if;
  if exists (select 1 from public.shopping_share_members m where m.user_id = v_uid and m.status = 'accepted') then
    raise exception 'Tu utilises déjà la liste d''un ami : quitte-la d''abord';
  end if;
  if p_items is not null and octet_length(p_items::text) > 200000 then raise exception 'Liste trop grande'; end if;

  select id into v_share from public.shopping_shares where owner_id = v_uid;
  if v_share is null then
    insert into public.shopping_shares (owner_id, items) values (v_uid, public.shopping_clean_items(p_items))
    returning id into v_share;
  end if;

  insert into public.shopping_share_members (share_id, user_id)
  select distinct v_share, f_id
  from unnest(p_friend_ids) as f_id
  where f_id is not null and f_id <> v_uid
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.user_a = v_uid and f.user_b = f_id) or (f.user_b = v_uid and f.user_a = f_id)))
  on conflict (share_id, user_id) do nothing;
  get diagnostics v_count = row_count;

  if (select count(*) from public.shopping_share_members where share_id = v_share) > 10 then
    raise exception '10 amis au maximum';
  end if;
  if not exists (select 1 from public.shopping_share_members where share_id = v_share) then
    delete from public.shopping_shares where id = v_share;
    raise exception 'Aucun ami valide';
  end if;
  return v_count;
end;
$$;
revoke all on function public.shopping_share_invite(uuid[], jsonb) from public, anon;
grant execute on function public.shopping_share_invite(uuid[], jsonb) to authenticated;

-- ---------- Répondre à une invitation ----------
create or replace function public.shopping_share_respond(p_share_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select s.owner_id into v_owner from public.shopping_shares s
  join public.shopping_share_members m on m.share_id = s.id and m.user_id = v_uid and m.status = 'invited'
  where s.id = p_share_id;
  if v_owner is null then raise exception 'Invitation introuvable'; end if;
  if not coalesce(p_accept, false) then
    delete from public.shopping_share_members where share_id = p_share_id and user_id = v_uid;
    return;
  end if;
  if not exists (select 1 from public.friendships f where f.status = 'accepted'
      and ((f.user_a = v_uid and f.user_b = v_owner) or (f.user_b = v_uid and f.user_a = v_owner))) then
    delete from public.shopping_share_members where share_id = p_share_id and user_id = v_uid;
    raise exception 'Vous n''êtes plus amis';
  end if;
  if public.shopping_my_share(v_uid) is not null then
    raise exception 'Tu partages déjà une liste : arrête ce partage d''abord';
  end if;
  update public.shopping_share_members set status = 'accepted', joined_at = now()
  where share_id = p_share_id and user_id = v_uid;
end;
$$;
revoke all on function public.shopping_share_respond(uuid, boolean) from public, anon;
grant execute on function public.shopping_share_respond(uuid, boolean) to authenticated;

-- ---------- Quitter (membre) ou arrêter le partage (propriétaire) ----------
create or replace function public.shopping_share_leave()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_share uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select id into v_share from public.shopping_shares where owner_id = v_uid;
  if v_share is not null then
    perform public.shopping_share_close(v_share);
  else
    delete from public.shopping_share_members where user_id = v_uid and status = 'accepted';
  end if;
end;
$$;
revoke all on function public.shopping_share_leave() from public, anon;
grant execute on function public.shopping_share_leave() to authenticated;

-- ---------- Lire : ma liste partagée + invitations reçues ----------
create or replace function public.get_shopping_share()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_share uuid;
  v_owner uuid;
  v_res jsonb;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  v_share := public.shopping_my_share(v_uid);
  -- propriétaire resté seul (amis partis, amitié ou compte supprimé) : le partage s'arrête
  if v_share is not null and exists (select 1 from public.shopping_shares where id = v_share and owner_id = v_uid)
     and not exists (select 1 from public.shopping_share_members where share_id = v_share) then
    perform public.shopping_share_close(v_share);
    v_share := null;
  end if;

  if v_share is not null then
    select owner_id into v_owner from public.shopping_shares where id = v_share;
    select jsonb_build_object(
      'id', s.id, 'role', case when s.owner_id = v_uid then 'owner' else 'member' end,
      'items', s.items, 'version', s.version,
      'owner_name', coalesce(nullif(po.full_name, ''), po.username, 'Ami'),
      -- noms des membres : visibles seulement par le propriétaire (ses amis) ; un membre voit le nombre
      'members', case when s.owner_id = v_uid then coalesce((
          select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(nullif(p.full_name, ''), p.username, 'Ami'), 'status', m.status)
                           order by m.invited_at)
          from public.shopping_share_members m left join public.profiles p on p.id = m.user_id
          where m.share_id = s.id), '[]'::jsonb) else '[]'::jsonb end,
      'others', (select count(*) from public.shopping_share_members m
                 where m.share_id = s.id and m.status = 'accepted' and m.user_id <> v_uid)
    ) into v_res
    from public.shopping_shares s left join public.profiles po on po.id = s.owner_id
    where s.id = v_share;
  end if;

  return jsonb_build_object('share', v_res, 'invitations', coalesce((
    select jsonb_agg(jsonb_build_object('share_id', s.id, 'owner_name', coalesce(nullif(p.full_name, ''), p.username, 'Ami'),
                                        'count', jsonb_array_length(s.items)) order by m.invited_at desc)
    from public.shopping_share_members m
    join public.shopping_shares s on s.id = m.share_id
    left join public.profiles p on p.id = s.owner_id
    where m.user_id = v_uid and m.status = 'invited'), '[]'::jsonb));
end;
$$;
revoke all on function public.get_shopping_share() from public, anon;
grant execute on function public.get_shopping_share() to authenticated;

-- ---------- Modifier la liste commune ----------
-- p_ops : tableau d'opérations { id, op, … } appliquées dans l'ordre :
--   set {item} (ajoute ou remplace l'article de même clé k) · merge {item} (additionne la quantité, décoche)
--   check {k, c} · remove {k} · remove_checked · clear · replace_auto {items} (garde les articles ajoutés à la main)
-- Une opération déjà appliquée (même id) est ignorée : renvoyer après une coupure ne fait pas de doublon.
create or replace function public.shopping_share_apply(p_ops jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_share uuid;
  v_items jsonb;
  v_recent text[];
  v_op jsonb;
  v_it jsonb;
  v_k text;
  v_n integer := 0;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  v_share := public.shopping_my_share(v_uid);
  if v_share is null then raise exception 'Liste partagée introuvable'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 200 or octet_length(p_ops::text) > 200000 then
    raise exception 'Modifications invalides';
  end if;

  select items, recent_ops into v_items, v_recent from public.shopping_shares where id = v_share for update;

  for v_op in select value from jsonb_array_elements(p_ops) loop
    if coalesce(v_op->>'id', '') <> '' then
      if left(v_op->>'id', 60) = any(v_recent) then continue; end if;
      v_recent := array_append(v_recent, left(v_op->>'id', 60));
    end if;
    v_n := v_n + 1;
    v_k := left(coalesce(v_op->>'k', v_op->'item'->>'k', ''), 120);
    case v_op->>'op'
      when 'set' then
        v_it := public.shopping_clean_item(v_op->'item');
        if v_it is not null then
          v_items := coalesce((select jsonb_agg(x) from jsonb_array_elements(v_items) x where x->>'k' <> v_it->>'k'), '[]'::jsonb)
                     || jsonb_build_array(v_it);
        end if;
      when 'merge' then
        v_it := public.shopping_clean_item(v_op->'item');
        if v_it is not null then
          if exists (select 1 from jsonb_array_elements(v_items) x where x->>'k' = v_it->>'k' and x->>'m' is null) then
            v_items := (select jsonb_agg(case when x->>'k' = v_it->>'k' and x->>'m' is null
                          then x || jsonb_build_object('c', false, 'g',
                               least(coalesce((x->>'g')::numeric, 0) + coalesce((v_it->>'g')::numeric, 0), 100000))
                          else x end)
                        from jsonb_array_elements(v_items) x);
          else
            v_items := v_items || jsonb_build_array(v_it || '{"c": false}'::jsonb);
          end if;
        end if;
      when 'check' then
        v_items := coalesce((select jsonb_agg(case when x->>'k' = v_k
                     then x || jsonb_build_object('c', coalesce(v_op->>'c', 'false') = 'true') else x end)
                   from jsonb_array_elements(v_items) x), '[]'::jsonb);
      when 'remove' then
        v_items := coalesce((select jsonb_agg(x) from jsonb_array_elements(v_items) x where x->>'k' <> v_k), '[]'::jsonb);
      when 'remove_checked' then
        v_items := coalesce((select jsonb_agg(x) from jsonb_array_elements(v_items) x where coalesce(x->>'c', 'false') <> 'true'), '[]'::jsonb);
      when 'clear' then
        v_items := '[]'::jsonb;
      when 'replace_auto' then
        v_items := coalesce((select jsonb_agg(x) from jsonb_array_elements(v_items) x where x->>'m' = 'true'), '[]'::jsonb)
                   || public.shopping_clean_items(v_op->'items');
      else null;
    end case;
  end loop;

  if jsonb_array_length(v_items) > 300 then raise exception 'Liste trop longue (300 articles au maximum)'; end if;
  v_recent := v_recent[greatest(1, coalesce(array_length(v_recent, 1), 0) - 299):];

  update public.shopping_shares
  set items = v_items, recent_ops = v_recent,
      version = version + case when v_n > 0 then 1 else 0 end,
      updated_at = case when v_n > 0 then now() else updated_at end
  where id = v_share;

  return jsonb_build_object('items', v_items, 'version', (select version from public.shopping_shares where id = v_share));
end;
$$;
revoke all on function public.shopping_share_apply(jsonb) from public, anon;
grant execute on function public.shopping_share_apply(jsonb) to authenticated;

-- ---------- Amitié retirée : l'ami quitte la liste (et l'invitation disparaît) ----------
create or replace function public.shopping_share_on_unfriend()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.shopping_share_members m
  using public.shopping_shares s
  where s.id = m.share_id
    and ((s.owner_id = old.user_a and m.user_id = old.user_b) or (s.owner_id = old.user_b and m.user_id = old.user_a));
  return old;
end;
$$;
revoke all on function public.shopping_share_on_unfriend() from public, anon, authenticated;

drop trigger if exists shopping_share_unfriend on public.friendships;
create trigger shopping_share_unfriend
  after delete on public.friendships
  for each row execute function public.shopping_share_on_unfriend();
