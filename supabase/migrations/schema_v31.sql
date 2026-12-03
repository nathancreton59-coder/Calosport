-- schema_v31 : tuto des nouveaux inscrits.
-- Date à laquelle le compte a vu (ou passé) le tuto. NULL = jamais vu : le tuto s'affiche à l'accueil.
-- Les règles RLS existantes de profiles (chacun lit et modifie sa propre ligne) suffisent.
alter table public.profiles add column if not exists tutorial_done_at timestamptz;
