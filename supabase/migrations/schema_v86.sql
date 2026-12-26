-- schema_v86 : compléments, une quantité par horaire et un seul stock (demande de Nathan, 27 déc. 2026)
-- time_doses : quantité de chaque prise, rangée par horaire : {"06:30": 4, "12:00": 2, "16:00": 2} (dans dose_unit).
--   Vide (null) = complément d'avant, ou sans quantité : le texte libre « dosage » reste affiché.
-- stock_dose reste rempli (moyenne par prise) pour les anciennes versions de l'appli gardées sur les appareils.
-- merge_supplements : réunit plusieurs lignes du même complément en une seule, historique des prises gardé.
-- Aucune donnée existante n'est modifiée par cette migration.

alter table public.user_supplements
  add column if not exists time_doses jsonb,
  add column if not exists dose_unit text;

alter table public.user_supplements
  add constraint user_supplements_dose_unit_check check (dose_unit in ('g', 'mg', 'ml', 'gelules', 'comprimes', 'gouttes', 'doses')),
  add constraint user_supplements_time_doses_check check (time_doses is null or (
    dose_unit is not null and jsonb_typeof(time_doses) = 'object' and octet_length(time_doses::text) <= 600
    and not jsonb_path_exists(time_doses,
      '$.keyvalue() ? (@.value.type() != "number" || @.value <= 0 || @.value > 10000 || !(@.key like_regex "^([01][0-9]|2[0-3]):[0-5][0-9]$"))')));

-- Mêmes unités pour le stock
alter table public.user_supplements drop constraint if exists user_supplements_stock_unit_check;
alter table public.user_supplements add constraint user_supplements_stock_unit_check
  check (stock_unit is null or stock_unit in ('g', 'mg', 'ml', 'gelules', 'comprimes', 'gouttes', 'doses'));

comment on column public.user_supplements.time_doses is 'Quantité par horaire {"HH:MM": nombre}, dans dose_unit (null = pas de quantité par horaire)';
comment on column public.user_supplements.dose_unit  is 'g | mg | ml | gelules | comprimes | gouttes | doses';

-- Regrouper : tout ou rien (une seule opération). Droits de la personne connectée : les règles RLS s'appliquent.
create or replace function public.merge_supplements(
  p_keep uuid, p_others uuid[], p_name text, p_dosage text, p_notes text, p_times text[], p_time_doses jsonb, p_dose_unit text,
  p_stock_pot numeric default null, p_stock_qty numeric default null, p_stock_dose numeric default null, p_stock_unit text default null)
returns boolean language plpgsql security invoker set search_path to '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_ids uuid[];
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select array_agg(distinct x) into v_ids from unnest(p_others) x where x is not null and x <> p_keep;
  if p_keep is null or v_ids is null or cardinality(v_ids) > 20 then raise exception 'Regroupement impossible'; end if;
  perform 1 from public.user_supplements s where s.user_id = v_uid and s.id = any(v_ids || p_keep) for update;
  if (select count(*) from public.user_supplements s where s.user_id = v_uid and s.id = any(v_ids || p_keep)) <> cardinality(v_ids) + 1 then
    raise exception 'Complément introuvable'; -- supprimé entre-temps : rien n'est changé
  end if;

  update public.user_supplements set name = p_name, dosage = p_dosage, notes = p_notes, times = p_times, time_doses = p_time_doses, dose_unit = p_dose_unit,
    active = true, stock_pot = p_stock_pot, stock_qty = p_stock_qty, stock_dose = p_stock_dose, stock_unit = p_stock_unit,
    stock_since = case when p_stock_qty is null then null else now() end
  where id = p_keep and user_id = v_uid;

  -- Historique : les prises passent sur le complément gardé (une prise notée deux fois au même horaire ne compte qu'une fois)
  foreach v_id in array v_ids loop
    update public.supplement_logs l set supplement_id = p_keep
    where l.supplement_id = v_id and l.user_id = v_uid
      and not exists (select 1 from public.supplement_logs k where k.supplement_id = p_keep and k.log_date = l.log_date and k.scheduled_time = l.scheduled_time);
  end loop;
  delete from public.user_supplements where id = any(v_ids) and user_id = v_uid;
  return true;
end; $$;
revoke all on function public.merge_supplements(uuid, uuid[], text, text, text, text[], jsonb, text, numeric, numeric, numeric, text) from public, anon;
grant execute on function public.merge_supplements(uuid, uuid[], text, text, text, text[], jsonb, text, numeric, numeric, numeric, text) to authenticated;
