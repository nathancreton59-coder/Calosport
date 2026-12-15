-- schema_v38 : plan de repas de la semaine + liste de courses (chantier 7, 15 déc. 2026)
-- Une ligne par utilisateur. Ajout seulement : aucune donnée existante n'est modifiée.
create table if not exists public.meal_plans (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  plan       jsonb not null default '{}'::jsonb,   -- plan de 7 jours (recettes + parts par repas)
  shopping   jsonb not null default '[]'::jsonb,   -- liste de courses (articles, quantités, cochés)
  updated_at timestamptz not null default now()
);

alter table public.meal_plans enable row level security;

-- Chacun ne voit et ne modifie que sa propre ligne
create policy meal_plans_own on public.meal_plans
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
