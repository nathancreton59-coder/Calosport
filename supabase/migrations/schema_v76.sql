-- schema_v76 : section « Goûter » dans Nutrition (chantier 84)
-- Les règles qui limitent meal_type à une liste de repas acceptent aussi 'gouter' : recurring_meals (schema_v43),
-- et meals / favorite_meals (créées avant les migrations du dépôt) si une règle semblable y existe.
-- Chaque règle garde son nom et tout ce qu'elle acceptait déjà. Aucune donnée n'est lue pour être changée ni modifiée.
-- Peut être relancée sans effet.
do $$
declare
  r record;
begin
  -- Règles CHECK qui ne portent que sur meal_type et énumèrent les repas
  for r in
    select c.conname, c.conrelid::regclass as tab, c.convalidated,
           pg_catalog.pg_get_expr(c.conbin, c.conrelid) as expr
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a
      on a.attrelid = c.conrelid and a.attname = 'meal_type' and c.conkey = array[a.attnum]
    where c.contype = 'c'
      and c.conrelid in (to_regclass('public.meals'), to_regclass('public.recurring_meals'), to_regclass('public.favorite_meals'))
      and pg_catalog.pg_get_expr(c.conbin, c.conrelid) like '%''collation''%'
      and pg_catalog.pg_get_expr(c.conbin, c.conrelid) not like '%''gouter''%'
  loop
    execute format(
      'alter table %s drop constraint %I, add constraint %I check ((%s) or meal_type = ''gouter'')%s',
      r.tab, r.conname, r.conname, r.expr, case when r.convalidated then '' else ' not valid' end);
  end loop;

  -- Colonne déclarée avec un type énuméré plutôt qu'en texte
  for r in
    select distinct a.atttypid::regtype as typ
    from pg_catalog.pg_attribute a
    join pg_catalog.pg_type ty on ty.oid = a.atttypid and ty.typtype = 'e'
    where a.attname = 'meal_type'
      and a.attrelid in (to_regclass('public.meals'), to_regclass('public.recurring_meals'), to_regclass('public.favorite_meals'))
  loop
    execute format('alter type %s add value if not exists ''gouter''', r.typ);
  end loop;
end
$$;
