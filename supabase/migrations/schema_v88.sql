-- schema_v88 : grande bibliothèque commune (27 déc. 2026)
-- +2 804 aliments (table officielle Ciqual 2025 de l'Anses, licence CC BY 4.0, https://zenodo.org/records/17550133)
-- +461 exercices (musculation, poids du corps, cardio). Ajout seulement : aucune ligne existante n'est modifiée.
-- Les données sont dans outils/donnees/bibliotheque.json (fabriqué par outils/ciqual.py puis outils/bibliotheque.js).
-- Trop gros pour être écrit ici : la base lit ce fichier sur GitHub (à un commit fixe) et vérifie son empreinte md5.
-- DEUX TEMPS obligatoires : une demande de pg_net ne part qu'après la fin de la transaction.

-- ===== Temps 1 : lancer à part, noter le numéro rendu (COMMIT = 5899259642d8e9918733b6a4dce96de286639408 le 27 déc.) =====
-- select net.http_get('https://raw.githubusercontent.com/nathancreton59-coder/calosport/COMMIT/outils/donnees/bibliotheque.json',
--   timeout_milliseconds := 30000);

-- ===== Temps 2 : la migration =====
-- Origine d'un aliment commun : 'ciqual' = classé après les aliments courants dans la recherche, source affichée
alter table public.food_library add column if not exists source text;
alter table public.food_library drop constraint if exists food_library_source_check;
alter table public.food_library add constraint food_library_source_check check (char_length(source) <= 20);

do $$
declare doc jsonb; n int;
begin
  select content::jsonb into doc from net._http_response
   where status_code = 200 and md5(content) = '02eb56bdbf58a3a8bf1b508edac7dcc9' order by created desc limit 1;
  if doc is null then raise exception 'bibliotheque.json pas encore reçu ou différent : relancer le temps 1'; end if;

  insert into public.food_library (user_id, name, name_en, calories_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, source)
  select null, f->>0, f->>1, (f->>2)::numeric, (f->>3)::numeric, (f->>4)::numeric, (f->>5)::numeric, 'ciqual'
    from jsonb_array_elements(doc->'foods') f
   where not exists (select 1 from public.food_library x where x.user_id is null and lower(x.name) = lower(f->>0));
  get diagnostics n = row_count; raise notice '% aliments ajoutés', n;

  insert into public.exercise_library (user_id, name, name_en, muscle_group, equipment)
  select null, e->>0, e->>1, e->>2, e->>3
    from jsonb_array_elements(doc->'exercises') e
   where not exists (select 1 from public.exercise_library x where x.user_id is null and lower(x.name) = lower(e->>0));
  get diagnostics n = row_count; raise notice '% exercices ajoutés', n;
end $$;
