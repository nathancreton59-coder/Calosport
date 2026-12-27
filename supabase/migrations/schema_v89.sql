-- schema_v89 : portions toutes prêtes des aliments de la table Ciqual (27 déc. 2026)
-- « 1 tranche (28 g) », « 1 pot (125 g) »… : unit_label, unit_label_en et unit_g, colonnes créées par schema_v39 et v41.
-- Ne remplit que les aliments communs venus de Ciqual qui n'ont pas encore d'unité : aucun aliment, repas ou réglage
-- d'un utilisateur n'est touché. Peut être relancée sans risque. Données : node outils/portions.js.
--
-- Comme schema_v88, en deux temps. Temps 1, à part, avec le numéro du commit poussé :
--   select net.http_get('https://raw.githubusercontent.com/nathancreton59-coder/calosport/c73ff1c4c63cea9fbd2e92a2b85ab88c58a3ab1a/outils/donnees/portions.json', timeout_milliseconds := 30000);
-- Temps 2 : le bloc ci-dessous, qui vérifie l'empreinte du fichier reçu.
do $$
declare doc jsonb; n int;
begin
  select content::jsonb into doc from net._http_response
   where status_code = 200 and md5(content) = '2f0c08daef63d6f3c7191131a60f7c03' order by created desc limit 1;
  if doc is null then raise exception 'portions.json pas encore reçu ou différent : relancer le temps 1'; end if;

  update public.food_library f
     set unit_label = u.v->>0, unit_label_en = u.v->>1, unit_g = (u.v->>2)::numeric
    from jsonb_each_text(doc->'f') x(name, i)
    cross join lateral (select doc->'u'->(x.i::int) as v) u
   where f.user_id is null and f.source = 'ciqual' and f.unit_label is null and f.name = x.name;
  get diagnostics n = row_count; raise notice '% aliments avec une portion', n;
end $$;
