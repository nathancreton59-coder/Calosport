-- schema_v35 : heures des rappels et rappels intelligents
--
-- Une colonne de réglages dans profiles (déjà protégée par RLS : chacun ne lit / modifie que son profil).
-- Format :
--   { "mode": "smart" | "custom",
--     "hours": { "breakfast": 9, "lunch": 13, "dinner": 20, "water": 16, "workout": 18, "weighin": 8 } }
-- Une heure à null = rappel coupé. En mode « smart », les heures ne servent pas (seul null = coupé compte).
-- Colonne vide (comptes existants) : mode « smart », rappels déduits des anciens interrupteurs
-- notif_meals / notif_workouts / notif_water / notif_weighin (gardés pour compatibilité).

alter table public.profiles
  add column if not exists notif_settings jsonb;

comment on column public.profiles.notif_settings is
  'Réglages des rappels : { mode: smart|custom, hours: { breakfast, lunch, dinner, water, workout, weighin } } ; null = coupé';
