-- schema_v43 : repas habituels (chantier 13, 17 déc. 2026)
-- Un repas enregistré (« Mes repas », recipe_id) ou un aliment (copie de ses valeurs) marqué comme habituel
-- pour certains jours et un moment de la journée. Il est seulement PROPOSÉ dans Nutrition (« ✓ Je l'ai mangé »
-- / « Pas aujourd'hui ») : jamais ajouté au journal sans appui de l'utilisateur.
-- Ajout seulement : aucune donnée existante n'est modifiée.
create table if not exists public.recurring_meals (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipe_id       uuid references public.recipes(id) on delete cascade,            -- repas enregistré
  food_library_id uuid references public.food_library(id) on delete set null,      -- aliment (facultatif)
  name            text not null check (char_length(name) between 1 and 120),
  weight_g        numeric,
  calories        integer,
  protein_g       numeric,
  carbs_g         numeric,
  fat_g           numeric,
  meal_type       text not null check (meal_type in ('petit-dejeuner', 'dejeuner', 'diner', 'collation')),
  days            smallint[] not null default '{0,1,2,3,4,5,6}'   -- 0 = dimanche … 6 = samedi (getDay())
                  check (cardinality(days) between 1 and 7 and days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  done_on         date,   -- jour où « ✓ Je l'ai mangé » a été appuyé
  skipped_on      date,   -- jour où « Pas aujourd'hui » a été appuyé
  created_at      timestamptz not null default now()
);

create index if not exists recurring_meals_user_idx on public.recurring_meals (user_id);
create index if not exists recurring_meals_recipe_idx on public.recurring_meals (recipe_id);
create index if not exists recurring_meals_food_idx on public.recurring_meals (food_library_id);

alter table public.recurring_meals enable row level security;

-- Chacun ne voit et ne modifie que ses propres repas habituels
create policy recurring_meals_own on public.recurring_meals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
