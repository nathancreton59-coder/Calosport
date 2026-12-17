-- schema_v51 : douleurs et blessures (chantier 28, page Sport)
-- Une ligne = une zone douloureuse signalée par l'utilisateur, avec une date de fin.
-- Donnée de santé : visible par son auteur seulement (RLS), effacée avec le compte (cascade),
-- et effacée automatiquement le lendemain de la date de fin (tâche pg_cron quotidienne).

create table if not exists public.pain_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  zone text not null check (char_length(zone) between 1 and 40),
  intensity smallint not null default 1 check (intensity between 1 and 3),  -- 1 légère, 2 moyenne, 3 forte
  start_date date not null default current_date,
  end_date date not null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date and end_date <= start_date + 90)
);

create index if not exists pain_reports_user_end_idx on public.pain_reports (user_id, end_date);

alter table public.pain_reports enable row level security;

drop policy if exists "pain_reports_select_own" on public.pain_reports;
create policy "pain_reports_select_own" on public.pain_reports
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "pain_reports_insert_own" on public.pain_reports;
create policy "pain_reports_insert_own" on public.pain_reports
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "pain_reports_update_own" on public.pain_reports;
create policy "pain_reports_update_own" on public.pain_reports
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "pain_reports_delete_own" on public.pain_reports;
create policy "pain_reports_delete_own" on public.pain_reports
  for delete to authenticated using (user_id = (select auth.uid()));

-- Effacement automatique des douleurs terminées (chaque nuit à 3 h 17 UTC)
select cron.unschedule('calosport-clean-pain-reports')
  where exists (select 1 from cron.job where jobname = 'calosport-clean-pain-reports');
select cron.schedule('calosport-clean-pain-reports', '17 3 * * *',
  $$delete from public.pain_reports where end_date < current_date - 1$$);
