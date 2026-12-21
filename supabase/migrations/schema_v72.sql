-- schema_v72 : protections pseudos et photos (contrôle de sécurité du 21 déc. 2026)
-- Pseudo : lettres minuscules, chiffres, « _ » et « . », 30 caractères au plus (même règle que l'app).
-- Photos de progression : JPEG seulement (l'app convertit toujours en JPEG), 5 Mo au plus.
-- Aucune donnée existante n'est modifiée.
alter table public.profiles add constraint profiles_username_format_check
  check (username is null or username ~ '^[a-z0-9_.]{1,30}$');
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg']
  where id = 'progress-photos';
