-- schema_v34 : cardio dans les séances (chantier 2 Sport)
-- Pour les exercices du groupe « Cardio » : distance (km) et durée (secondes) par série ;
-- l'allure (min/km) est calculée dans l'appli. Table déjà protégée par RLS (mêmes règles que les autres séries).
alter table public.workout_sets
  add column if not exists distance_km numeric(7,3) check (distance_km is null or (distance_km >= 0 and distance_km < 1000)),
  add column if not exists duration_sec integer check (duration_sec is null or (duration_sec >= 0 and duration_sec < 86400));
