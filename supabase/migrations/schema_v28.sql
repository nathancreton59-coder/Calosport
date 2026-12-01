-- schema_v28 : notifications push (application installable / PWA)
--
-- 1. push_subscriptions : un abonnement par appareil où l'utilisateur a accepté les notifications.
-- 2. reminder_sends    : journal technique pour ne jamais envoyer deux fois le même rappel le même jour.
-- 3. Clés d'envoi rangées dans le coffre (vault) de Supabase, lisibles seulement par le serveur.
-- 4. Tâche planifiée (pg_cron) qui appelle toutes les heures la fonction Supabase « send-reminders ».

-- ---------- 1. abonnements push ----------
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- 2. journal des rappels envoyés ----------
-- Accessible uniquement par la fonction serveur (aucune règle = aucun accès depuis l'application).
create table if not exists public.reminder_sends (
  user_id  uuid not null references auth.users(id) on delete cascade,
  code     text not null,
  day      date not null,
  sent_at  timestamptz not null default now(),
  primary key (user_id, code, day)
);
alter table public.reminder_sends enable row level security;

-- ---------- 3. clés d'envoi (lues seulement par la fonction serveur) ----------
-- Les clés VAPID et le secret de la tâche planifiée sont dans le coffre (vault) :
-- calosport_vapid_public, calosport_vapid_private, calosport_cron_secret.
-- Le secret de la tâche est tiré au hasard ici ; les clés VAPID sont générées par la
-- fonction « send-reminders » à son premier lancement (set_vapid_keys). Aucune clé ne
-- transite donc ailleurs que dans Supabase.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'calosport_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'calosport_cron_secret');
  end if;
end $$;

create or replace function public.set_vapid_keys(p_public text, p_private text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from vault.secrets where name = 'calosport_vapid_private') then
    return false;                       -- déjà créées : on ne les remplace jamais
  end if;
  perform vault.create_secret(p_public, 'calosport_vapid_public');
  perform vault.create_secret(p_private, 'calosport_vapid_private');
  return true;
end;
$$;
revoke execute on function public.set_vapid_keys(text, text) from public, anon, authenticated;
grant execute on function public.set_vapid_keys(text, text) to service_role;

create or replace function public.get_push_config()
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_object_agg(name, decrypted_secret)
  from vault.decrypted_secrets
  where name in ('calosport_vapid_public', 'calosport_vapid_private', 'calosport_cron_secret');
$$;
revoke execute on function public.get_push_config() from public, anon, authenticated;
grant execute on function public.get_push_config() to service_role;

-- ---------- 4. envoi planifié ----------
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Toutes les heures à la 5e minute ; la fonction décide elle-même (heure de Paris) quoi envoyer.
select cron.schedule(
  'calosport-send-reminders',
  '5 * * * *',
  $$
  select net.http_post(
    url := 'https://chudgiyvesnjftggbpyx.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'calosport_cron_secret')
    ),
    body := '{"action":"cron"}'::jsonb
  );
  $$
);

-- Le journal ne sert qu'à éviter les doublons : on efface ce qui a plus de 7 jours, chaque nuit.
select cron.schedule(
  'calosport-clean-reminder-sends',
  '30 3 * * *',
  $$ delete from public.reminder_sends where day < current_date - 7 $$
);
