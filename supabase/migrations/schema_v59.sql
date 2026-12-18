-- schema_v59 : objectifs de force (chantier 38, page Sport)
-- Une ligne = un objectif « X kg de 1RM estimé à tel exercice d'ici telle date ».
-- Visible par son auteur seulement (RLS), effacée avec le compte (cascade).
-- start_e1rm = 1RM estimé au moment où l'objectif a été fixé (point de départ de la barre de progression).

create table if not exists public.strength_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_key text not null check (char_length(exercise_key) between 1 and 120),   -- nom normalisé (sans accents ni majuscules)
  exercise_name text not null check (char_length(exercise_name) between 1 and 120),
  target_kg numeric(6,2) not null check (target_kg > 0 and target_kg <= 500),
  target_date date not null,
  start_e1rm numeric(6,2) not null default 0 check (start_e1rm >= 0 and start_e1rm <= 1000),
  created_at timestamptz not null default now(),
  achieved_at timestamptz
);

create index if not exists strength_goals_user_idx on public.strength_goals (user_id);

alter table public.strength_goals enable row level security;

drop policy if exists "strength_goals_select_own" on public.strength_goals;
create policy "strength_goals_select_own" on public.strength_goals
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "strength_goals_insert_own" on public.strength_goals;
create policy "strength_goals_insert_own" on public.strength_goals
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "strength_goals_update_own" on public.strength_goals;
create policy "strength_goals_update_own" on public.strength_goals
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "strength_goals_delete_own" on public.strength_goals;
create policy "strength_goals_delete_own" on public.strength_goals
  for delete to authenticated using (user_id = (select auth.uid()));
