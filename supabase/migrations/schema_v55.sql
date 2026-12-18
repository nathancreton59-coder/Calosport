-- schema_v55 : mode pause / vacances (chantier 36)
-- profiles.pause_periods = liste de périodes [{ "start": "AAAA-MM-JJ", "end": "AAAA-MM-JJ" }, …] (dates de Paris, incluses).
-- Pendant une pause : rappels coupés (send-reminders), séries de jours protégées (streaks.js),
-- ajustement automatique de l'objectif suspendu (goal-auto.js). Les pauses passées restent pour protéger les séries.
-- Lecture / écriture : règles RLS déjà en place sur profiles (chacun son profil).
alter table public.profiles
  add column if not exists pause_periods jsonb not null default '[]'::jsonb;

alter table public.profiles drop constraint if exists profiles_pause_periods_check;
alter table public.profiles
  add constraint profiles_pause_periods_check
  check (jsonb_typeof(pause_periods) = 'array' and jsonb_array_length(pause_periods) <= 20);
