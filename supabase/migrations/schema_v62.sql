-- schema_v62 : stock de compléments (chantier 41, 18 déc. 2026)
-- Colonnes facultatives sur user_supplements (null = stock non suivi). Le reste n'est jamais enregistré :
-- il est calculé = stock_qty − stock_dose × (nombre de prises cochées dans supplement_logs depuis stock_since).
-- Décocher une prise remet donc la dose dans le pot ; « J'ai racheté un pot » : stock_qty = reste + stock_pot, stock_since = maintenant.
-- RLS : déjà active sur user_supplements (propriétaire seul), rien à changer.
alter table public.user_supplements
  add column if not exists stock_pot   numeric check (stock_pot   is null or (stock_pot   > 0 and stock_pot   <= 100000)),
  add column if not exists stock_qty   numeric check (stock_qty   is null or (stock_qty   >= 0 and stock_qty   <= 200000)),
  add column if not exists stock_dose  numeric check (stock_dose  is null or (stock_dose  > 0 and stock_dose  <= 10000)),
  add column if not exists stock_unit  text    check (stock_unit  is null or stock_unit in ('g', 'gelules', 'ml', 'doses')),
  add column if not exists stock_since timestamptz;

comment on column public.user_supplements.stock_pot   is 'Taille d''un pot (dans stock_unit), chantier 41';
comment on column public.user_supplements.stock_qty   is 'Quantité dans le pot à stock_since (dans stock_unit)';
comment on column public.user_supplements.stock_dose  is 'Quantité par prise (dans stock_unit)';
comment on column public.user_supplements.stock_unit  is 'g | gelules | ml | doses';
comment on column public.user_supplements.stock_since is 'Début du comptage des prises (création ou rachat du pot)';

-- Pour compter vite les prises depuis stock_since
create index if not exists supplement_logs_supp_taken_idx on public.supplement_logs (supplement_id, taken_at);
