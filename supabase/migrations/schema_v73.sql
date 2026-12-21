-- schema_v73 : majuscules autorisées dans les pseudos (demande de Nathan, 21 déc. 2026)
-- « Julien » et « julien » restent le même pseudo : index unique profiles_username_lower_idx (déjà en place).
-- Aucune donnée existante n'est modifiée.
alter table public.profiles drop constraint profiles_username_format_check;
alter table public.profiles add constraint profiles_username_format_check
  check (username is null or username ~ '^[A-Za-z0-9_.]{1,30}$');
