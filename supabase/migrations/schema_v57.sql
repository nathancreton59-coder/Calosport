-- schema_v57 : réglages des machines (chantier 37, page Sport)
-- Une ligne = une note de réglage pour un exercice (« siège cran 4 »), affichée dans la séance en cours.
-- Visible par son auteur seulement (RLS), effacée avec le compte (cascade).
-- Pas de contrainte d'unicité sur (user_id, exercise_key) : le mode hors ligne renvoie les écritures avec
-- « ignore-duplicates » sur la clé primaire ; l'appli garde la note la plus récente et efface les doublons.

create table if not exists public.machine_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_key text not null check (char_length(exercise_key) between 1 and 120),   -- nom normalisé (sans accents ni majuscules)
  exercise_name text not null check (char_length(exercise_name) between 1 and 120),
  note text not null check (char_length(note) between 1 and 80),
  updated_at timestamptz not null default now()
);

create index if not exists machine_notes_user_idx on public.machine_notes (user_id);

alter table public.machine_notes enable row level security;

drop policy if exists "machine_notes_select_own" on public.machine_notes;
create policy "machine_notes_select_own" on public.machine_notes
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "machine_notes_insert_own" on public.machine_notes;
create policy "machine_notes_insert_own" on public.machine_notes
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "machine_notes_update_own" on public.machine_notes;
create policy "machine_notes_update_own" on public.machine_notes
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "machine_notes_delete_own" on public.machine_notes;
create policy "machine_notes_delete_own" on public.machine_notes
  for delete to authenticated using (user_id = (select auth.uid()));
