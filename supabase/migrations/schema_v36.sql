-- schema_v36 : version anglaise facultative des recettes perso (« Mes recettes » de la page Recettes)
-- Ajout seulement : deux colonnes facultatives, aucune donnée existante modifiée.
-- RLS : la règle existante recipes_own (chacun ne voit / modifie que ses lignes) s'applique.
alter table public.recipes add column if not exists name_en text;
alter table public.recipes add column if not exists steps_en text;
alter table public.recipes drop constraint if exists recipes_name_en_len;
alter table public.recipes add constraint recipes_name_en_len check (name_en is null or char_length(name_en) <= 80);
alter table public.recipes drop constraint if exists recipes_steps_en_len;
alter table public.recipes add constraint recipes_steps_en_len check (steps_en is null or char_length(steps_en) <= 3000);
