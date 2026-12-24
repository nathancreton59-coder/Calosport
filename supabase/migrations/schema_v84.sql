-- schema_v84 : humeur du jour (chantier 72, accueil)
-- Une ligne = l'humeur d'un jour, de 1 (très bas) à 5 (très bien). Une seule par jour : noter à nouveau remplace.
-- Donnée de santé : visible par son auteur seulement (RLS), jamais par ses amis, effacée avec le compte (cascade).
-- Aucun texte libre. Aucune donnée existante n'est modifiée.

create table public.mood_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mood_date date not null check (mood_date >= date '2015-01-01'),
  mood smallint not null check (mood between 1 and 5),
  updated_at timestamptz not null default now(),   -- moment de la saisie (sur l'appareil)
  unique (user_id, mood_date)
);

alter table public.mood_logs enable row level security;
revoke all on public.mood_logs from public, anon, authenticated;
grant select, insert, update, delete on public.mood_logs to authenticated;

create policy "mood_logs_select_own" on public.mood_logs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "mood_logs_insert_own" on public.mood_logs
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "mood_logs_update_own" on public.mood_logs
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "mood_logs_delete_own" on public.mood_logs
  for delete to authenticated using (user_id = (select auth.uid()));

-- Pas de jour futur (un jour de marge pour les fuseaux en avance sur l'heure du serveur).
-- Deux appareils : une saisie ancienne, restée hors ligne, ne remplace pas une humeur notée plus tard.
create function public.mood_logs_guard() returns trigger
language plpgsql set search_path to '' as $$
begin
  -- Accord exprès obligatoire (profiles.mood_consent_at) ; effacer reste toujours possible
  if not exists (select 1 from public.profiles p where p.id = new.user_id and p.mood_consent_at is not null) then
    raise exception 'Accord manquant' using errcode = 'insufficient_privilege';
  end if;
  if new.mood_date > (now() at time zone 'utc')::date + 1 then
    raise exception 'Jour futur' using errcode = 'check_violation';
  end if;
  new.updated_at := least(coalesce(new.updated_at, now()), now());   -- horloge du téléphone en avance
  if tg_op = 'UPDATE' then
    if new.updated_at < old.updated_at then return null; end if;     -- ligne gardée telle quelle
    new.id := old.id;
  end if;
  return new;
end; $$;
revoke all on function public.mood_logs_guard() from public, anon, authenticated;
create trigger mood_logs_guard before insert or update on public.mood_logs
  for each row execute function public.mood_logs_guard();

-- Réglage : carte affichée sur l'accueil (null ou false = coupée, choix de la personne dans Réglages → Accueil)
-- mood_consent_at : accord exprès donné à la première activation (preuve), null = pas d'accord
alter table public.profiles
  add column mood_enabled boolean,
  add column mood_consent_at timestamptz;

-- La date de l'accord est toujours celle du serveur et ne change plus ensuite. Retirer l'accord santé retire aussi
-- celui-ci et coupe la carte ; sans accord, la carte ne peut pas être activée. Les autres colonnes ne sont pas touchées.
create function public.profiles_mood_consent() returns trigger
language plpgsql set search_path to '' as $$
begin
  if new.health_consent_at is null then
    new.mood_consent_at := null;
  elsif new.mood_consent_at is not null then
    new.mood_consent_at := now();
    if tg_op = 'UPDATE' and old.mood_consent_at is not null then new.mood_consent_at := old.mood_consent_at; end if;
  end if;
  if new.mood_consent_at is null and new.mood_enabled then new.mood_enabled := false; end if;
  return new;
end; $$;
revoke all on function public.profiles_mood_consent() from public, anon, authenticated;
create trigger profiles_mood_consent before insert or update on public.profiles
  for each row execute function public.profiles_mood_consent();
