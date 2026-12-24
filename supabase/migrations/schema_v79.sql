-- schema_v79 : nombre de pas du jour (chantier 64, accueil)
-- Une ligne = le nombre de pas d'un jour, noté à la main. Un seul nombre par jour : noter à nouveau remplace.
-- Visible par son auteur seulement (RLS), effacé avec le compte (cascade). Aucune donnée existante n'est modifiée.
-- Les pas ne sont utilisés dans aucun calcul de calories.

create table public.step_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  step_date date not null check (step_date >= date '2015-01-01'),
  steps integer not null check (steps between 1 and 100000),
  updated_at timestamptz not null default now(),   -- moment de la saisie (sur l'appareil)
  unique (user_id, step_date)
);

alter table public.step_logs enable row level security;
revoke all on public.step_logs from public, anon, authenticated;
grant select, insert, update, delete on public.step_logs to authenticated;

create policy "step_logs_select_own" on public.step_logs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "step_logs_insert_own" on public.step_logs
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "step_logs_update_own" on public.step_logs
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "step_logs_delete_own" on public.step_logs
  for delete to authenticated using (user_id = (select auth.uid()));

-- Pas de jour futur (un jour de marge pour les fuseaux en avance sur l'heure du serveur).
-- Deux appareils : une saisie ancienne, restée hors ligne, ne remplace pas un nombre noté plus tard.
create function public.step_logs_guard() returns trigger
language plpgsql set search_path to '' as $$
begin
  if new.step_date > (now() at time zone 'utc')::date + 1 then
    raise exception 'Jour futur' using errcode = 'check_violation';
  end if;
  new.updated_at := least(coalesce(new.updated_at, now()), now());   -- horloge du téléphone en avance
  if tg_op = 'UPDATE' then
    if new.updated_at < old.updated_at then return null; end if;     -- ligne gardée telle quelle
    new.id := old.id;
  end if;
  return new;
end; $$;
revoke all on function public.step_logs_guard() from public, anon, authenticated;
create trigger step_logs_guard before insert or update on public.step_logs
  for each row execute function public.step_logs_guard();

-- Réglages : carte affichée (null = pas encore proposée, false = refusée ou masquée) et objectif (8 000 dans l'appli si null)
alter table public.profiles
  add column steps_enabled boolean,
  add column steps_goal integer constraint profiles_steps_goal_check check (steps_goal between 1000 and 50000);
