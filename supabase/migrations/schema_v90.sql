-- schema_v90 : objectif souplesse (flex-goal.js, retour d'une testeuse, 28 déc. 2026)
-- Nombre de routines d'étirements par semaine. null = jamais choisi, 0 = coupé, 1 à 7 = objectif.
-- Une colonne vide ajoutée au profil : aucune donnée existante n'est modifiée. Lue et écrite par son propriétaire (règles de profiles).
alter table public.profiles
  add column flex_goal smallint constraint profiles_flex_goal_check check (flex_goal between 0 and 7);
