-- schema_v32 : note libre sur une séance (ressenti, temps par tour, matériel…)
-- Colonne facultative : les règles RLS existantes de « workouts » s'appliquent (chacun ne voit/modifie que ses séances).
alter table public.workouts add column if not exists notes text;
alter table public.workouts drop constraint if exists workouts_notes_length;
alter table public.workouts add constraint workouts_notes_length check (notes is null or char_length(notes) <= 1000);
