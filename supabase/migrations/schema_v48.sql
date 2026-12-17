-- schema_v48 : allergies et régimes alimentaires (chantier 24)
--
-- Préférences choisies dans Réglages → Allergies et régimes : les recettes et le plan de la semaine
-- évitent les ingrédients concernés. Les allergies / intolérances sont des données de santé (RGPD art. 9) :
-- collectées seulement après l'accord santé (consent.html), jamais partagées, effacées avec le compte
-- (la ligne profiles disparaît avec le compte). Registre des traitements : traitement n° 2.
-- Colonne ajoutée seulement : aucune donnée existante modifiée (tableau vide par défaut).
-- profiles est déjà protégée par RLS : chacun ne lit / modifie que son profil.

alter table public.profiles
  add column if not exists diet_prefs text[] not null default '{}';

do $$ begin
  alter table public.profiles add constraint profiles_diet_prefs_check check (
    diet_prefs <@ array['gluten', 'lactose', 'porc', 'fruits_coque', 'oeuf', 'poisson', 'vegetarien']::text[]
  );
exception when duplicate_object then null; end $$;

comment on column public.profiles.diet_prefs is
  'Allergies / régimes (donnée de santé) : gluten, lactose, porc, fruits_coque, oeuf, poisson, vegetarien';
