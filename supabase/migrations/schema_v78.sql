-- schema_v78 : tests de forme (chantier 60, page Sport)
-- Une ligne = un résultat : pompes maximum (sur les pieds ou sur les genoux, notées à part), gainage, course de 12 minutes.
-- value : répétitions (pompes), secondes (gainage) ou mètres (course).
-- Visible par son auteur seulement (RLS), effacée avec le compte (cascade). Aucune donnée existante n'est modifiée.
-- Pas de « un seul résultat par jour » : un résultat noté hors ligne serait refusé à l'envoi, donc perdu.

create table if not exists public.fitness_tests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  test text not null,
  value numeric(7,1) not null,
  tested_on date not null check (tested_on >= date '2000-01-01'),
  created_at timestamptz not null default now(),
  constraint fitness_tests_value_check check (
    case test
      when 'pushups' then value between 1 and 1000 and value = trunc(value)
      when 'pushups_knees' then value between 1 and 1000 and value = trunc(value)
      when 'plank' then value between 1 and 36000 and value = trunc(value)
      when 'run12' then value between 100 and 5500
      else false
    end)
);

create index if not exists fitness_tests_user_idx on public.fitness_tests (user_id, tested_on);

alter table public.fitness_tests enable row level security;

drop policy if exists "fitness_tests_select_own" on public.fitness_tests;
create policy "fitness_tests_select_own" on public.fitness_tests
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "fitness_tests_insert_own" on public.fitness_tests;
create policy "fitness_tests_insert_own" on public.fitness_tests
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "fitness_tests_update_own" on public.fitness_tests;
create policy "fitness_tests_update_own" on public.fitness_tests
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "fitness_tests_delete_own" on public.fitness_tests;
create policy "fitness_tests_delete_own" on public.fitness_tests
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.fitness_tests from anon, authenticated;
grant select, insert, update, delete on public.fitness_tests to authenticated;
