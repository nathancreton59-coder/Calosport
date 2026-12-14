-- schema_v33 : recettes créées par l'utilisateur (page Recettes)
-- La table recipes servait déjà aux « Mes repas » (groupes d'aliments). On ajoute de quoi en faire de vraies recettes.
-- kind : 'repas' (Mes repas, valeur par défaut, lignes existantes inchangées) ou 'recette' (page Recettes).
-- RLS : les règles existantes recipes_own / recipe_items_own (chacun ne voit que ses lignes) s'appliquent aussi.
alter table public.recipes add column if not exists kind text not null default 'repas';
alter table public.recipes add column if not exists parts integer;
alter table public.recipes add column if not exists category text;
alter table public.recipes add column if not exists prep_min integer;
alter table public.recipes add column if not exists steps text;
alter table public.recipes drop constraint if exists recipes_kind_check;
alter table public.recipes add constraint recipes_kind_check check (kind in ('repas', 'recette'));
alter table public.recipes drop constraint if exists recipes_parts_check;
alter table public.recipes add constraint recipes_parts_check check (parts is null or parts between 1 and 50);
