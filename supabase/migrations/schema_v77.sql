-- schema_v77 : signaler un aliment faux (chantier 71, page Nutrition)
-- Aucune donnée existante n'est modifiée.
--
-- Une ligne = une personne signale une erreur sur un aliment de la bibliothèque commune (food_library.user_id NULL).
-- Rien ici ne change food_library : les corrections proposées sont vérifiées puis appliquées à la main.
-- Chacun n'ajoute et ne voit que ses signalements, sans pouvoir les modifier ni les retirer (sinon la limite
-- par jour et « une seule fois » se contourneraient). Effacés avec le compte, et au bout de 12 mois.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.food_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  food_id uuid not null references public.food_library(id) on delete cascade,
  wrong text[] not null check (cardinality(wrong) between 1 and 6
    and wrong <@ array['calories', 'proteines', 'glucides', 'lipides', 'nom', 'portion']),
  -- bonnes valeurs proposées, toutes facultatives (pour 100 g), seulement pour ce qui est coché dans « wrong »
  calories numeric(5,1) check (calories between 0 and 900),
  protein_g numeric(5,2) check (protein_g between 0 and 100),
  carbs_g numeric(5,2) check (carbs_g between 0 and 100),
  fat_g numeric(5,2) check (fat_g between 0 and 100),
  name text check (char_length(btrim(name)) between 2 and 80 and name !~ '[[:cntrl:]<>@]'),
  unit_label text check (char_length(btrim(unit_label)) between 1 and 40 and unit_label !~ '[[:cntrl:]<>@]'),
  unit_g numeric(5,1) check (unit_g > 0 and unit_g <= 5000),
  created_at timestamptz not null default now(),
  handled_at timestamptz,   -- rempli à la main une fois le signalement vérifié : la personne peut alors signaler à nouveau
  check (coalesce(protein_g, 0) + coalesce(carbs_g, 0) + coalesce(fat_g, 0) <= 101),   -- 1 g de marge d'arrondi
  check ((unit_label is null) = (unit_g is null)),
  check ((calories is null or 'calories' = any(wrong)) and (protein_g is null or 'proteines' = any(wrong))
    and (carbs_g is null or 'glucides' = any(wrong)) and (fat_g is null or 'lipides' = any(wrong))
    and (name is null or 'nom' = any(wrong)) and (unit_g is null or 'portion' = any(wrong)))
);

-- Un seul signalement en attente par personne et par aliment
create unique index food_reports_once_idx on public.food_reports (user_id, food_id) where handled_at is null;
create index food_reports_user_idx on public.food_reports (user_id, created_at);
create index food_reports_food_idx on public.food_reports (food_id);

alter table public.food_reports enable row level security;
-- L'appli ne peut remplir ni created_at ni handled_at
revoke all on public.food_reports from public, anon, authenticated;
grant select on public.food_reports to authenticated;
grant insert (id, user_id, food_id, wrong, calories, protein_g, carbs_g, fat_g, name, unit_label, unit_g)
  on public.food_reports to authenticated;
create policy "food_reports_select_own" on public.food_reports
  for select to authenticated using (user_id = (select auth.uid()));
create policy "food_reports_insert_own" on public.food_reports
  for insert to authenticated with check (user_id = (select auth.uid()));

-- Aliment commun seulement, et 10 signalements par 24 h et par personne
-- (verrou par personne : deux envois au même instant ne passent pas la limite)
create function private.check_food_report() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  -- ligne au nom de quelqu'un d'autre : la règle RLS la refuse, ne rien laisser deviner de ses signalements
  if auth.uid() is not null and new.user_id is distinct from auth.uid() then return new; end if;
  if not exists (select 1 from public.food_library f where f.id = new.food_id and f.user_id is null) then
    raise exception 'food_report_food';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('food_report:' || new.user_id::text, 0));
  -- déjà signalé : laisser l'index unique répondre, plutôt que « limite atteinte »
  if (select count(*) from public.food_reports r
       where r.user_id = new.user_id and r.created_at > now() - interval '24 hours') >= 10
     and not exists (select 1 from public.food_reports r
       where r.user_id = new.user_id and r.food_id = new.food_id and r.handled_at is null) then
    raise exception 'food_report_limit';
  end if;
  return new;
end; $$;
revoke all on function private.check_food_report() from public, anon, authenticated;
create trigger food_reports_check before insert on public.food_reports
  for each row execute function private.check_food_report();

-- Effacement automatique au bout de 12 mois (chaque nuit à 3 h 27 UTC)
select cron.unschedule('calosport-clean-food-reports')
  where exists (select 1 from cron.job where jobname = 'calosport-clean-food-reports');
select cron.schedule('calosport-clean-food-reports', '27 3 * * *',
  $$delete from public.food_reports where created_at < now() - interval '12 months'$$);

-- ---------------------------------------------------------------------------------------------------------
-- À lancer à la main dans Supabase (SQL Editor), rien de ce qui suit ne fait partie de la migration.
--
-- 1. Signalements en attente, regroupés par aliment (les plus signalés d'abord) : valeur actuelle → valeur
--    proposée (celle du milieu quand il y en a plusieurs)
--
--   select f.id, f.name as aliment, count(*) as signalements, max(r.created_at)::date as dernier,
--     count(*) filter (where 'calories'  = any(r.wrong)) as calories_fausses,
--     f.calories_per_100g as kcal, percentile_cont(0.5) within group (order by r.calories) as kcal_proposees,
--     count(*) filter (where 'proteines' = any(r.wrong)) as proteines_fausses,
--     f.protein_per_100g as prot, percentile_cont(0.5) within group (order by r.protein_g) as prot_proposees,
--     count(*) filter (where 'glucides'  = any(r.wrong)) as glucides_faux,
--     f.carbs_per_100g as gluc, percentile_cont(0.5) within group (order by r.carbs_g) as gluc_proposes,
--     count(*) filter (where 'lipides'   = any(r.wrong)) as lipides_faux,
--     f.fat_per_100g as lip, percentile_cont(0.5) within group (order by r.fat_g) as lip_proposes,
--     count(*) filter (where 'nom'       = any(r.wrong)) as nom_faux,
--     string_agg(distinct r.name, ' | ') as noms_proposes,
--     count(*) filter (where 'portion'   = any(r.wrong)) as portion_fausse,
--     f.unit_label || ' = ' || f.unit_g || ' g' as portion,
--     string_agg(distinct r.unit_label || ' = ' || r.unit_g || ' g', ' | ') as portions_proposees
--   from public.food_reports r join public.food_library f on f.id = r.food_id
--   where r.handled_at is null
--   group by f.id order by count(*) desc, max(r.created_at) desc;
--
-- 2. Aliment vérifié (corrigé ou non) : le sortir de la liste
--
--   update public.food_reports set handled_at = now() where handled_at is null and food_id = 'IDENTIFIANT';
