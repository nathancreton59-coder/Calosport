-- schema_v44 : plats préparés / batch cooking (chantier 14, 17 déc. 2026)
-- « J'ai préparé N portions » : le plat garde ses macros par portion et un stock de portions.
-- Ajout seulement : aucune donnée existante n'est modifiée.
create table if not exists public.prepared_meals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 120),
  name_en        text check (name_en is null or char_length(name_en) <= 120),
  source         text not null default 'aliments' check (source in ('recette', 'repas', 'aliments')),
  portions_total numeric(5,1) not null check (portions_total > 0 and portions_total <= 50),
  portions_left  numeric(5,1) not null check (portions_left >= 0 and portions_left <= 50),
  -- valeurs pour UNE portion
  calories       integer not null default 0 check (calories >= 0 and calories <= 10000),
  protein_g      numeric(6,1) not null default 0 check (protein_g >= 0),
  carbs_g        numeric(6,1) not null default 0 check (carbs_g >= 0),
  fat_g          numeric(6,1) not null default 0 check (fat_g >= 0),
  weight_g       integer check (weight_g is null or (weight_g >= 0 and weight_g <= 5000)),
  prepared_on    date not null default current_date,
  created_at     timestamptz not null default now()
);

create index if not exists prepared_meals_user_idx on public.prepared_meals (user_id, prepared_on desc);

alter table public.prepared_meals enable row level security;

-- Chacun ne voit et ne modifie que ses propres plats
create policy prepared_meals_own on public.prepared_meals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
