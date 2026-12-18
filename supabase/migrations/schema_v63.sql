-- schema_v63 : partager une recette perso avec un ami (chantier 42, sur le modèle du chantier 29 / schema_v52)
--
-- L'expéditeur envoie à un ou plusieurs amis (amitié acceptée obligatoire) une COPIE d'une de ses recettes
-- (« Mes recettes » de la page Recettes) : nom (+ nom anglais facultatif), type, nombre de parts, temps,
-- étapes (+ étapes anglaises facultatives) et ingrédients (nom, poids, calories et macros de l'ingrédient).
-- Rien d'autre n'est partagé : ni repas notés, ni objectifs, ni poids, ni date de création.
-- Le contenu est nettoyé côté serveur (shared_clean_recipe) : toute autre clé est jetée ; un lien vers
-- un aliment n'est gardé que s'il s'agit d'un aliment commun (food_library.user_id NULL).
-- L'ami voit l'envoi dans Social et sur la page Recettes, et peut le copier dans ses recettes (nouvelle
-- recette à lui). Conservation : 60 jours, supprimé dès que l'un des deux le supprime, que l'amitié est
-- retirée ou que l'un des comptes est supprimé (cascade). Aucune donnée existante n'est modifiée.

create table if not exists public.shared_recipes (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  copied_at timestamptz,
  check (sender_id <> recipient_id)
);

create index if not exists shared_recipes_recipient_idx on public.shared_recipes(recipient_id, created_at desc);
create index if not exists shared_recipes_sender_idx on public.shared_recipes(sender_id);

alter table public.shared_recipes enable row level security;

-- Lecture seule par l'expéditeur et le destinataire ; toute écriture passe par les fonctions ci-dessous.
drop policy if exists "shared_recipes_select_own" on public.shared_recipes;
create policy "shared_recipes_select_own" on public.shared_recipes
  for select to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

-- ---------- Nettoyage du contenu : on ne garde que les champs autorisés ----------
create or replace function public.shared_clean_recipe(p jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'name_en', nullif(left(btrim(coalesce(p->>'name_en', '')), 80), ''),
    'category', case when p->>'category' in ('plat', 'petit-dej', 'collation', 'dessert') then p->>'category' else 'plat' end,
    'parts', case when jsonb_typeof(p->'parts') = 'number'
                  then least(greatest(round((p->>'parts')::numeric), 1), 50)::int else 1 end,
    'prep_min', case when jsonb_typeof(p->'prep_min') = 'number'
                     then least(greatest(round((p->>'prep_min')::numeric), 0), 600)::int else 0 end,
    'steps', left(coalesce(p->>'steps', ''), 3000),
    'steps_en', nullif(left(coalesce(p->>'steps_en', ''), 3000), ''),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', left(btrim(i.v->>'name'), 120),
        'food_library_id', (select f.id from public.food_library f
                            where f.user_id is null
                              and f.id::text = i.v->>'food_library_id'
                              and (i.v->>'food_library_id') ~ '^[0-9a-fA-F-]{36}$'),
        'weight_g', case when jsonb_typeof(i.v->'weight_g') = 'number'
                         then least(greatest(round((i.v->>'weight_g')::numeric, 1), 0), 5000) else 0 end,
        'calories', case when jsonb_typeof(i.v->'calories') = 'number'
                         then least(greatest(round((i.v->>'calories')::numeric), 0), 20000) else 0 end,
        'protein_g', case when jsonb_typeof(i.v->'protein_g') = 'number'
                          then least(greatest(round((i.v->>'protein_g')::numeric, 1), 0), 2000) else 0 end,
        'carbs_g', case when jsonb_typeof(i.v->'carbs_g') = 'number'
                        then least(greatest(round((i.v->>'carbs_g')::numeric, 1), 0), 2000) else 0 end,
        'fat_g', case when jsonb_typeof(i.v->'fat_g') = 'number'
                      then least(greatest(round((i.v->>'fat_g')::numeric, 1), 0), 2000) else 0 end
      ) order by i.n)
      from jsonb_array_elements(case when jsonb_typeof(p->'items') = 'array' then p->'items' else '[]'::jsonb end)
           with ordinality as i(v, n)
      where i.n <= 40 and btrim(coalesce(i.v->>'name', '')) <> ''
    ), '[]'::jsonb));
$$;
revoke all on function public.shared_clean_recipe(jsonb) from public, anon, authenticated;

-- ---------- Envoyer à des amis ----------
create or replace function public.share_recipe(p_friend_ids uuid[], p_title text, p_payload jsonb)
returns integer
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
  if char_length(v_title) < 1 or char_length(v_title) > 80 then raise exception 'Nom invalide (1 à 80 caractères)'; end if;
  if p_payload is null or octet_length(p_payload::text) > 100000 then raise exception 'Recette trop grande'; end if;
  if coalesce(array_length(p_friend_ids, 1), 0) = 0 or array_length(p_friend_ids, 1) > 50 then raise exception 'Choisis au moins un ami'; end if;
  if (select count(*) from public.shared_recipes r
      where r.sender_id = v_uid and r.created_at > now() - interval '1 day') >= 100 then
    raise exception 'Trop d''envois aujourd''hui, réessaie demain';
  end if;

  v_payload := public.shared_clean_recipe(p_payload);
  if jsonb_array_length(v_payload->'items') = 0 then raise exception 'Aucun ingrédient à envoyer'; end if;

  -- seuls les vrais amis (amitié acceptée) reçoivent ; les autres identifiants sont ignorés
  insert into public.shared_recipes (sender_id, recipient_id, title, payload)
  select distinct v_uid, f_id, v_title, v_payload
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
revoke all on function public.share_recipe(uuid[], text, jsonb) from public, anon;
grant execute on function public.share_recipe(uuid[], text, jsonb) to authenticated;

-- ---------- Ce que j'ai reçu (avec le nom de l'expéditeur) ----------
create or replace function public.get_shared_recipes()
returns table (id uuid, title text, payload jsonb, created_at timestamptz, copied_at timestamptz, sender_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  -- conservation limitée à 60 jours
  delete from public.shared_recipes r
  where (r.recipient_id = v_uid or r.sender_id = v_uid) and r.created_at < now() - interval '60 days';

  return query
  select r.id, r.title, r.payload, r.created_at, r.copied_at,
         coalesce(nullif(p.full_name, ''), p.username, 'Ami')::text
  from public.shared_recipes r
  left join public.profiles p on p.id = r.sender_id
  where r.recipient_id = v_uid
  order by r.created_at desc
  limit 50;
end;
$$;
revoke all on function public.get_shared_recipes() from public, anon;
grant execute on function public.get_shared_recipes() to authenticated;

-- ---------- Marquer comme copié / supprimer ----------
create or replace function public.mark_shared_recipe_copied(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.shared_recipes set copied_at = now()
  where id = p_id and recipient_id = (select auth.uid());
$$;
revoke all on function public.mark_shared_recipe_copied(uuid) from public, anon;
grant execute on function public.mark_shared_recipe_copied(uuid) to authenticated;

create or replace function public.delete_shared_recipe(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.shared_recipes
  where id = p_id and (recipient_id = (select auth.uid()) or sender_id = (select auth.uid()));
$$;
revoke all on function public.delete_shared_recipe(uuid) from public, anon;
grant execute on function public.delete_shared_recipe(uuid) to authenticated;

-- ---------- Amitié retirée : les envois entre les deux sont supprimés ----------
create or replace function public.shared_recipes_on_unfriend()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.shared_recipes r
  where (r.sender_id = old.user_a and r.recipient_id = old.user_b)
     or (r.sender_id = old.user_b and r.recipient_id = old.user_a);
  return old;
end;
$$;
revoke all on function public.shared_recipes_on_unfriend() from public, anon, authenticated;

drop trigger if exists shared_recipes_unfriend on public.friendships;
create trigger shared_recipes_unfriend
  after delete on public.friendships
  for each row execute function public.shared_recipes_on_unfriend();
