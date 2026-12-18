-- schema_v67 : choix de l'usage (chantier 46)
-- 'both' = compteur de calories + carnet de sport (par défaut, comptes existants compris)
-- 'nutrition' = compteur de calories seul ; 'sport' = carnet de sport seul.
-- Sert à n'afficher que la partie utilisée (menus, accueil, tuto) et à choisir les rappels (send-reminders).
-- Rien n'est supprimé quand on change d'usage. Colonne lisible/modifiable par la personne seule (RLS existante de profiles).
alter table public.profiles
  add column if not exists app_mode text not null default 'both';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_app_mode_check') then
    alter table public.profiles
      add constraint profiles_app_mode_check check (app_mode in ('both', 'nutrition', 'sport'));
  end if;
end $$;
