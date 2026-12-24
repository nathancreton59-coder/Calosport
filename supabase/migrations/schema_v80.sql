-- schema_v80 : « Lettre à moi-même » (chantier 75, page Progression)
-- Une ligne = une lettre. Fermée tant que opened_at est vide ; elle peut s'ouvrir quand l'objectif de poids est
-- atteint (kind = 'goal') ou à partir d'un jour choisi (kind = 'date'). L'appli décide du moment à l'affichage.
-- Visible par son auteur seulement (RLS), effacée avec le compte (cascade). Le texte ne peut pas être modifié
-- après l'envoi : seules les colonnes de condition et d'ouverture le peuvent (droits par colonne).
-- Pas de contrainte « une seule lettre fermée » : une lettre écrite hors ligne sur un deuxième appareil serait
-- refusée au moment de l'envoi, donc perdue. L'appli n'en laisse écrire qu'une et sait en montrer deux.

create table if not exists public.self_letters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000 and btrim(body) <> ''),
  kind text not null check (kind in ('goal', 'date')),
  target_kg numeric(6,2) check (target_kg > 0 and target_kg <= 700),
  goal_dir text check (goal_dir in ('down', 'up')),     -- objectif à atteindre en perdant ou en prenant du poids
  goal_since timestamptz,                               -- seules les pesées faites depuis ce moment comptent
  open_on date,
  created_at timestamptz not null default now(),
  opened_at timestamptz,
  constraint self_letters_condition_check check (
    (kind = 'goal' and target_kg is not null and goal_dir is not null and goal_since is not null and open_on is null)
    or (kind = 'date' and open_on is not null and target_kg is null and goal_dir is null and goal_since is null))
);

create index if not exists self_letters_user_idx on public.self_letters (user_id, created_at desc);

alter table public.self_letters enable row level security;

revoke all on table public.self_letters from public, anon, authenticated;
grant select, insert, delete on table public.self_letters to authenticated;
grant update (kind, target_kg, goal_dir, goal_since, open_on, opened_at) on table public.self_letters to authenticated;

drop policy if exists "self_letters_select_own" on public.self_letters;
create policy "self_letters_select_own" on public.self_letters
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "self_letters_insert_own" on public.self_letters;
create policy "self_letters_insert_own" on public.self_letters
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "self_letters_update_own" on public.self_letters;
create policy "self_letters_update_own" on public.self_letters
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "self_letters_delete_own" on public.self_letters;
create policy "self_letters_delete_own" on public.self_letters
  for delete to authenticated using (user_id = (select auth.uid()));
