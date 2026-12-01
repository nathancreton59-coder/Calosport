-- schema_v29 : pg_net rangé dans le schéma « extensions » (et non « public »), comme le recommande Supabase.
-- Les fonctions restent appelées par net.http_post : la tâche planifiée de la v28 n'est pas modifiée.
drop extension if exists pg_net;
create extension pg_net with schema extensions;
