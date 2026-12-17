-- schema_v50 : forme du jour avant la séance (chantier 26)
--
-- Au lancement d'une séance, la personne peut noter en 3 curseurs (1 à 5) son sommeil, son énergie et ses
-- courbatures (facultatif, bouton « Passer »). Si la forme est basse, l'appli propose d'alléger la séance
-- (-1 série ou -10 % de charge). L'historique est visible dans Progression.
-- Donnée de santé (état de forme) :
--   - lisible et modifiable uniquement par la personne elle-même (RLS) ;
--   - effacée avec le compte (clé étrangère « on delete cascade » vers auth.users, delete_user supprime auth.users) ;
--   - incluse dans l'export des données (Réglages → Confidentialité).
-- L'id (uuid) et logged_at sont fournis par l'appli pour le mode hors ligne (pas de doublon au renvoi).

create table if not exists public.readiness_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_id uuid references public.workouts(id) on delete set null,
  logged_at timestamptz not null default now(),
  sleep smallint not null check (sleep between 1 and 5),        -- 1 = très mal dormi, 5 = très bien dormi
  energy smallint not null check (energy between 1 and 5),      -- 1 = à plat, 5 = au top
  soreness smallint not null check (soreness between 1 and 5),  -- 1 = aucune courbature, 5 = très courbaturé
  lightened text check (lightened in ('sets', 'load'))          -- allègement accepté : -1 série ou -10 % de charge
);

create index if not exists readiness_logs_user_idx on public.readiness_logs(user_id, logged_at desc);
create index if not exists readiness_logs_workout_idx on public.readiness_logs(workout_id);

alter table public.readiness_logs enable row level security;

drop policy if exists readiness_logs_own on public.readiness_logs;
create policy readiness_logs_own on public.readiness_logs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (workout_id is null or exists (
      select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid())
    ))
  );

grant select, insert, update, delete on public.readiness_logs to authenticated;
