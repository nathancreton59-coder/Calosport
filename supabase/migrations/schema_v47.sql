-- schema_v47 : calories selon le jour (séance / repos), chantier 23 du 17 déc. 2026.
-- Option de la page Objectifs, coupée par défaut. Rien d'autre n'est stocké : l'objectif d'un jour est calculé
-- dans le navigateur (day-goal.js) à partir de calorie_goal, carbs_goal_g, weekly_workout_goal et des séances du jour.
-- La table profiles a déjà ses règles RLS (chacun ne lit / modifie que sa ligne).
alter table public.profiles
  add column if not exists calorie_cycling boolean not null default false;

comment on column public.profiles.calorie_cycling is
  'Calories selon le jour : objectif plus haut les jours de séance, plus bas les jours de repos (même moyenne sur la semaine).';
