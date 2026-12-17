-- schema_v46 : plats de fast-food en aliments communs (chantier 22, 17 déc. 2026)
-- Ajout seulement (insert … where not exists sur lower(name)) : aucune ligne existante ni donnée d'utilisateur modifiée.
-- Une unité « 1 burger / 1 boîte / 1 portion… » (unit_label / unit_g) et le nom anglais (name_en / unit_label_en)
-- sont remplis pour chaque plat. Même liste dans names-en.js.
--
-- SOURCES (valeurs jamais inventées) :
--  * Burger King : carte officielle https://www.burgerking.fr/carte/... (valeurs « par portion » et « pour 100 g »
--    publiées par l'enseigne, relevées le 17 déc. 2026). Poids d'une portion = kcal portion / kcal pour 100 g × 100 ;
--    valeurs pour 100 g recalculées depuis la portion pour qu'1 portion redonne exactement les chiffres publiés.
--  * McDonald's et KFC : Open Food Facts (fiches France, code-barres de chaque fiche en commentaire), valeurs pour
--    100 g et poids de la portion (serving_quantity) de la fiche. Les sites mcdonalds.fr et kfc.fr refusent les
--    accès automatiques ; seules les fiches Open Food Facts complètes (valeurs + poids de portion) ont été gardées.
--  * Non ajoutés (source inaccessible ou valeurs non publiées en ligne) : Quick (PDF sur assets.quick.fr non
--    accessible), Subway (redirige vers subwayfrance.fr, non accessible), Domino's (valeurs non affichées sans
--    magasin choisi), O'Tacos (site refusé, aucune fiche Open Food Facts), Master Poulet (aucune source).

insert into public.food_library (user_id, name, calories_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g,
                                 unit_label, unit_g, name_en, unit_label_en)
select null, v.name, v.kcal, v.p, v.c, v.f, v.unit_label, v.unit_g, v.name_en, v.unit_label_en
from (values
  ('Whopper (Burger King)', 226.3, 10.1, 17.6, 12.6, 'burger', 278, 'Whopper (Burger King)', 'burger'),  -- portion 629 kcal
  ('Whopper Cheese (Burger King)', 234.2, 10.9, 17.9, 13.3, 'burger', 300, 'Whopper Cheese (Burger King)', 'burger'),  -- portion 702.69 kcal
  ('Double Whopper Cheese (Burger King)', 245.8, 13.7, 12.9, 15.3, 'burger', 380, 'Double Whopper Cheese (Burger King)', 'burger'),  -- portion 934 kcal
  ('Veggie Whopper (Burger King)', 205.9, 9.3, 19.7, 10.0, 'burger', 289, 'Veggie Whopper (Burger King)', 'burger'),  -- portion 595 kcal
  ('Big King (Burger King)', 269.3, 15.1, 16.8, 15.6, 'burger', 179, 'Big King (Burger King)', 'burger'),  -- portion 482 kcal
  ('Big King XXL (Burger King)', 267.0, 15.5, 13.6, 16.3, 'burger', 361, 'Big King XXL (Burger King)', 'burger'),  -- portion 964 kcal
  ('Steakhouse (Burger King)', 294.0, 13.1, 19.1, 18.1, 'burger', 282, 'Steakhouse (Burger King)', 'burger'),  -- portion 829 kcal
  ('Double Steakhouse (Burger King)', 295.1, 15.8, 14.2, 19.1, 'burger', 387, 'Double Steakhouse (Burger King)', 'burger'),  -- portion 1142 kcal
  ('Hamburger (Burger King)', 250.9, 13.2, 27.4, 9.4, 'burger', 106, 'Hamburger (Burger King)', 'burger'),  -- portion 266 kcal
  ('Cheeseburger (Burger King)', 278.7, 14.8, 26.9, 12.0, 'burger', 108, 'Cheeseburger (Burger King)', 'burger'),  -- portion 301 kcal
  ('Cheeseburger bacon (Burger King)', 270.3, 14.8, 24.2, 12.5, 'burger', 128, 'Bacon cheeseburger (Burger King)', 'burger'),  -- portion 346 kcal
  ('Big Fish (Burger King)', 249.5, 10.3, 21.1, 13.4, 'burger', 194, 'Big Fish (Burger King)', 'burger'),  -- portion 484 kcal
  ('Chicken Louisiane Steakhouse (Burger King)', 266.9, 12.0, 21.5, 14.5, 'burger', 317, 'Chicken Louisiane Steakhouse (Burger King)', 'burger'),  -- portion 846 kcal
  ('Crispy Chicken Cheese (Burger King)', 272.4, 9.9, 22.9, 15.1, 'burger', 192, 'Crispy Chicken Cheese (Burger King)', 'burger'),  -- portion 523 kcal
  ('Wrap Chicken Louisiane (Burger King)', 289.2, 9.2, 21.1, 17.5, 'wrap', 251, 'Chicken Louisiane wrap (Burger King)', 'wrap'),  -- portion 726 kcal
  ('King Nuggets x4 (Burger King)', 257.4, 14.7, 22.1, 13.2, 'boîte', 68, 'King Nuggets x4 (Burger King)', 'box'),  -- portion 175 kcal
  ('King Nuggets x7 (Burger King)', 256.9, 15.7, 21.6, 12.7, 'boîte', 102, 'King Nuggets x7 (Burger King)', 'box'),  -- portion 262 kcal
  ('King Nuggets x10 (Burger King)', 256.9, 15.7, 21.6, 12.4, 'boîte', 153, 'King Nuggets x10 (Burger King)', 'box'),  -- portion 393 kcal
  ('Chili Cheese x6 (Burger King)', 295.0, 9.2, 25.8, 17.5, 'boîte', 120, 'Chili Cheese x6 (Burger King)', 'box'),  -- portion 354 kcal
  ('Onion Rings x6 (Burger King)', 278.9, 4.8, 38.9, 12.2, 'boîte', 90, 'Onion rings x6 (Burger King)', 'box'),  -- portion 251 kcal
  ('Petites frites (Burger King)', 265.6, 3.3, 40.0, 11.1, 'portion', 90, 'Small fries (Burger King)', 'portion'),  -- portion 239 kcal
  ('Moyennes frites (Burger King)', 266.4, 3.3, 39.7, 11.2, 'portion', 116, 'Medium fries (Burger King)', 'portion'),  -- portion 309 kcal
  ('Grandes frites (Burger King)', 266.0, 3.3, 39.6, 11.3, 'portion', 159, 'Large fries (Burger King)', 'portion'),  -- portion 423 kcal
  ('Triple Cheeseburger (McDonald''s)', 265.0, 17.1, 14.4, 15.3, 'burger', 223, 'Triple Cheeseburger (McDonald''s)', 'burger'),  -- OFF 2000000116377
  ('Filet-O-Fish (McDonald''s)', 251.1, 11.5, 27.5, 10.7, 'burger', 131, 'Filet-O-Fish (McDonald''s)', 'burger'),  -- OFF 2000000151288
  ('McFish Mayo (McDonald''s)', 261.1, 11.5, 31.0, 9.7, 'burger', 113, 'McFish Mayo (McDonald''s)', 'burger'),  -- OFF 2000000151290
  ('Chicken McNuggets x20 (McDonald''s)', 244.9, 14.3, 18.3, 12.6, 'boîte', 356, 'Chicken McNuggets x20 (McDonald''s)', 'box'),  -- OFF 2000000151285
  ('Sundae vanille nappage chocolat (McDonald''s)', 209.0, 4.8, 29.7, 7.7, 'pot', 155, 'Vanilla sundae with chocolate topping (McDonald''s)', 'pot'),  -- OFF 2000000151319
  ('Sundae vanille nappage caramel (McDonald''s)', 207.6, 4.1, 34.4, 6.0, 'pot', 157, 'Vanilla sundae with caramel topping (McDonald''s)', 'pot'),  -- OFF 2000000151322
  ('McFlurry vanille KitKat (McDonald''s)', 172.6, 4.1, 26.8, 5.3, 'pot', 164, 'Vanilla McFlurry KitKat (McDonald''s)', 'pot'),  -- OFF 2000000151309
  ('McFlurry vanille M&Ms (McDonald''s)', 189.4, 4.4, 27.6, 6.5, 'pot', 170, 'Vanilla McFlurry M&Ms (McDonald''s)', 'pot'),  -- OFF 2000000151315
  ('Muffin aux myrtilles (McDonald''s)', 378.0, 4.8, 49.6, 17.3, 'muffin', 127, 'Blueberry muffin (McDonald''s)', 'muffin'),  -- OFF 2000000116392
  ('Tower Original (KFC)', 239.2, 13.2, 27.6, 8, 'burger', 250, 'Tower Original (KFC)', 'burger'),  -- OFF 2000000035292
  ('Colonel Original (KFC)', 254.1, 13.4, 21.2, 12.6, 'burger', 231, 'Colonel Original (KFC)', 'burger'),  -- OFF 2000000116557
  ('Colonel Original Bacon (KFC)', 264.0, 14.0, 20.8, 13.1, 'burger', 236, 'Colonel Original Bacon (KFC)', 'burger'),  -- OFF 2000000116558
  ('Double Stacker (KFC)', 223.0, 15.4, 16.0, 10.5, 'burger', 344, 'Double Stacker (KFC)', 'burger'),  -- OFF 2000000116553
  ('Krunchy (KFC)', 275.6, 12.7, 28.2, 12.7, 'burger', 103, 'Krunchy (KFC)', 'burger'),  -- OFF 2000000116559
  ('Double Krunch BBQ (KFC)', 212.1, 11.2, 26.8, 6.3, 'burger', 206, 'Double Krunch BBQ (KFC)', 'burger'),  -- OFF 2000000116560
  ('Bucket 10 tenders (KFC)', 258.4, 22.7, 11.5, 13.5, 'bucket', 381, 'Bucket of 10 tenders (KFC)', 'bucket')  -- OFF 3728620019208
) as v(name, kcal, p, c, f, unit_label, unit_g, name_en, unit_label_en)
where not exists (select 1 from public.food_library x where lower(x.name) = lower(v.name));
