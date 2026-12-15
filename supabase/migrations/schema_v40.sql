-- schema_v40 : langue de l'utilisateur dans le profil (notifications en anglais)
--
-- Le serveur (fonction send-reminders) doit connaître la langue choisie dans l'appli
-- pour écrire les rappels en français ou en anglais. L'appli recopie ici la langue
-- choisie (Réglages → Apparence, boutons de la page de connexion, langue du navigateur).
-- Colonne ajoutée seulement : aucune donnée existante modifiée ('fr' par défaut).
-- profiles est déjà protégée par RLS : chacun ne lit / modifie que son profil.

alter table public.profiles
  add column if not exists lang text not null default 'fr';

do $$ begin
  alter table public.profiles add constraint profiles_lang_check check (lang in ('fr', 'en'));
exception when duplicate_object then null; end $$;

comment on column public.profiles.lang is
  'Langue de l''appli et des notifications : fr (par défaut) ou en';
