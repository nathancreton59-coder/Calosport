-- schema_v92 : Calosport+ (offre payante)
-- PAS ENCORE EXÉCUTÉE : attend l'accord de Nathan. Aucune donnée existante n'est modifiée par la migration.
--
-- Tant que l'interrupteur private.plus_config.launched_at est vide, RIEN n'est bloqué : tout le monde a tout, comme avant.
-- Le lancement se fait à part, avec « select private.plus_launch(); » : les comptes déjà inscrits deviennent
-- « Membre fondateur » (tout gratuit à vie), et leur mail de remerciement est mis dans la file d'envoi.
--
-- Qui a accès (private.plus_active) : membre fondateur ou compte offert, achat à vie, abonnement en cours, essai de 14 jours.
-- L'appli ne peut rien écrire ici : elle lit son propre état (my_plus) et lance son essai (start_plus_trial).
-- Un paiement n'est inscrit que par la fonction Supabase « plus », après confirmation de Stripe.

-- § 1. Interrupteur de lancement (une seule ligne)
create table private.plus_config (
  id boolean primary key default true check (id),
  launched_at timestamptz                -- vide = pas lancé, tout est ouvert à tous
);
insert into private.plus_config default values;
revoke all on private.plus_config from public, anon, authenticated;

-- § 2. Droits de chaque compte. Table fermée : lue et écrite seulement par les fonctions ci-dessous et par « plus ».
create table public.plus_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  gift text check (gift in ('founder', 'gift')),        -- offert à vie : déjà inscrit au lancement, ou cadeau
  trial_until timestamptz,                              -- fin de l'essai ; vide = essai jamais utilisé
  life_at timestamptz,                                  -- achat à vie
  life_payment text,                                    -- numéro du paiement Stripe (pour un remboursement)
  stripe_customer text unique,
  sub_id text unique,
  sub_plan text check (sub_plan in ('month', 'year')),
  sub_status text,                                      -- état donné par Stripe : active, trialing, past_due, canceled…
  sub_until timestamptz,                                -- fin de la période payée
  sub_cancel boolean not null default false,            -- résilié : s'arrête à sub_until
  bought_at timestamptz,                                -- date de l'achat en cours (abonnement ou à vie)
  withdraw_until timestamptz,                           -- « Renoncer au contrat ici » : 14 jours après le premier paiement, plus une marge
  withdraw_at timestamptz,                              -- rétractation reçue, remboursement pas encore fait
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.plus_accounts enable row level security;
revoke all on public.plus_accounts from public, anon, authenticated;
grant select, insert, update on public.plus_accounts to service_role;

-- § 3. Mails à envoyer (remerciement des fondateurs, renouvellement annuel, résiliation, rétractation) : même principe que « Signaler »
create table public.plus_mails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('founder', 'renewal', 'canceled', 'withdrawn')),
  ref text not null default '',                         -- date concernée : un seul mail par personne, sorte et date
  info jsonb,                                           -- accusé de réception d'une rétractation : ce que la personne a déclaré
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts int not null default 0,
  next_try_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
create index plus_mails_todo_idx on public.plus_mails (next_try_at) where sent_at is null;
alter table public.plus_mails enable row level security;
revoke all on public.plus_mails from public, anon, authenticated;
grant select, insert, update on public.plus_mails to service_role;

-- § 4. Abonnement d'un compte supprimé : à arrêter chez Stripe, sinon la personne continuerait de payer.
-- Aucun lien avec le compte supprimé, seulement le numéro de l'abonnement.
create table public.plus_orphans (
  sub_id text primary key,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  next_try_at timestamptz not null default now()
);
alter table public.plus_orphans enable row level security;
revoke all on public.plus_orphans from public, anon, authenticated;
grant select, insert, update on public.plus_orphans to service_role;

create function private.plus_keep_orphan() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if old.sub_id is not null and coalesce(old.sub_status, '') not in ('canceled', 'incomplete_expired') then
    insert into public.plus_orphans (sub_id) values (old.sub_id) on conflict do nothing;
  end if;
  return old;
end; $$;
create trigger plus_accounts_orphan before delete on public.plus_accounts
  for each row execute function private.plus_keep_orphan();

-- § 5. A-t-il Calosport+ ? (3 jours de marge : la confirmation d'un renouvellement peut arriver en retard)
create function private.plus_launched() returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce((select c.launched_at <= now() from private.plus_config c), false);
$$;
create function private.plus_active(p_uid uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select not private.plus_launched() or exists (
    select 1 from public.plus_accounts a where a.user_id = p_uid and (
      a.gift is not null or a.life_at is not null or a.trial_until > now()
      or (a.sub_status in ('active', 'trialing', 'past_due') and a.sub_until > now() - interval '3 days')));
$$;

-- § 5 bis. Les 12 recettes gratuites, choisies par la personne : identifiants de recettes-data.js, et date du dernier échange.
-- Table fermée : écrite seulement par pick_recipe. Gardée si la personne prend Calosport+, pour les retrouver ensuite.
create table public.plus_picks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  recipes text[] not null default '{}' check (cardinality(recipes) <= 12),
  swapped_at timestamptz
);
alter table public.plus_picks enable row level security;
revoke all on public.plus_picks from public, anon, authenticated;

-- Jour du prochain échange (le 1er du mois suivant, heure de Paris), ou vide s'il est possible aujourd'hui
create function private.plus_swap_on(p_last timestamptz) returns date
language sql stable set search_path to '' as $$
  select x.d from (select (date_trunc('month', p_last at time zone 'Europe/Paris') + interval '1 month')::date as d) x
   where x.d > (now() at time zone 'Europe/Paris')::date;
$$;

-- § 6. Mon état, pour l'appli
create function public.my_plus() returns json
language plpgsql stable security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); a public.plus_accounts; k public.plus_picks; v_sub boolean; v_trial boolean; v_source text;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not private.plus_launched() then return json_build_object('launched', false, 'active', true); end if;
  select * into a from public.plus_accounts x where x.user_id = v_uid;
  select * into k from public.plus_picks x where x.user_id = v_uid;
  v_sub := coalesce(a.sub_status in ('active', 'trialing', 'past_due') and a.sub_until > now() - interval '3 days', false);
  v_trial := coalesce(a.trial_until > now(), false);
  v_source := case when a.gift is not null then a.gift when a.life_at is not null then 'life'
                   when v_sub then 'sub' when v_trial then 'trial' end;
  return json_build_object(
    'launched', true, 'active', v_source is not null, 'source', v_source,
    'plan', case when v_sub then a.sub_plan end, 'status', case when v_sub then a.sub_status end,
    'until', case when v_source = 'sub' then a.sub_until when v_source = 'trial' then a.trial_until end,
    'cancel', v_sub and a.sub_cancel,
    'trial_until', a.trial_until, 'trial_used', a.trial_until is not null or a.sub_id is not null,
    'billing', a.stripe_customer is not null,
    'picks', coalesce(k.recipes, '{}'), 'swap_on', private.plus_swap_on(k.swapped_at),
    'bought', a.bought_at, 'withdrawn', a.withdraw_at is not null,
    'withdraw', a.withdraw_at is null and a.gift is null and (v_sub or a.life_at is not null) and coalesce(a.withdraw_until > now(), false));
end; $$;

-- § 7. Essai de 14 jours : une fois par compte, sans carte bancaire, s'arrête tout seul
create function public.start_plus_trial() returns json
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not private.plus_launched() then return json_build_object('ok', false, 'error', 'Calosport+ n''est pas encore ouvert.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('plus:' || v_uid::text, 0));
  if private.plus_active(v_uid) then return json_build_object('ok', false, 'error', 'Tu as déjà Calosport+.'); end if;
  if exists (select 1 from public.plus_accounts a where a.user_id = v_uid and (a.trial_until is not null or a.sub_id is not null)) then
    return json_build_object('ok', false, 'error', 'Tu as déjà utilisé ton essai gratuit.');
  end if;
  insert into public.plus_accounts (user_id, trial_until) values (v_uid, now() + interval '14 days')
  on conflict (user_id) do update set trial_until = excluded.trial_until, updated_at = now();
  return json_build_object('ok', true, 'state', public.my_plus());
end; $$;

-- § 7 bis. Choisir une recette gratuite, ou en échanger une quand les 12 sont prises (un échange par mois).
-- La même demande envoyée deux fois ne compte qu'une fois.
create function public.pick_recipe(p_recipe text, p_drop text default null) returns json
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); k public.plus_picks; v_error text;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_recipe is null or p_recipe !~ '^[a-z0-9-]{1,60}$' then raise exception 'Recette inconnue'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plus:' || v_uid::text, 0));
  if private.plus_active(v_uid) then
    return json_build_object('ok', false, 'error', 'Toutes les recettes te sont déjà ouvertes.', 'state', public.my_plus());
  end if;
  insert into public.plus_picks (user_id) values (v_uid) on conflict do nothing;
  select * into k from public.plus_picks x where x.user_id = v_uid;
  if p_recipe = any (k.recipes) then null;
  elsif cardinality(k.recipes) < 12 then
    update public.plus_picks x set recipes = x.recipes || p_recipe where x.user_id = v_uid;
  elsif p_drop is null or not p_drop = any (k.recipes) then v_error := 'Tes 12 recettes sont déjà choisies.';
  elsif private.plus_swap_on(k.swapped_at) is not null then v_error := 'Tu as déjà fait ton échange ce mois-ci.';
  else
    update public.plus_picks x set recipes = array_replace(x.recipes, p_drop, p_recipe), swapped_at = now() where x.user_id = v_uid;
  end if;
  return json_build_object('ok', v_error is null, 'error', v_error, 'state', public.my_plus());
end; $$;

-- § 8. Limites de la version gratuite, vérifiées par la base : 5 photos de progression et 5 « Mes repas ».
-- Ce qui existe déjà n'est jamais supprimé ni caché : on ne peut simplement plus en ajouter au-delà.
create function private.plus_limit() returns trigger
language plpgsql security definer set search_path to '' as $$
declare n int;
begin
  if tg_table_name = 'recipes' then
    if coalesce(to_jsonb(new) ->> 'kind', 'repas') <> 'repas' then return new; end if;   -- « Mes recettes » : sans limite
  end if;
  if private.plus_active(new.user_id) then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('plus-limit:' || new.user_id::text, 0));
  if tg_table_name = 'recipes' then
    select count(*) into n from public.recipes r where r.user_id = new.user_id and r.kind = 'repas';
  else
    select count(*) into n from public.progress_photos p where p.user_id = new.user_id;
  end if;
  if n >= 5 then raise exception 'Limite de la version gratuite atteinte (5). Calosport+ est sans limite.' using errcode = 'P0001', hint = 'plus_limit'; end if;
  return new;
end; $$;
create trigger progress_photos_plus before insert on public.progress_photos for each row execute function private.plus_limit();
create trigger recipes_plus before insert on public.recipes for each row execute function private.plus_limit();

-- § 9. Lancement : à exécuter une seule fois, le jour choisi par Nathan. Une deuxième fois ne fait rien.
create function private.plus_launch() returns text
language plpgsql security definer set search_path to '' as $$
declare n int; m int;
begin
  perform pg_advisory_xact_lock(hashtextextended('plus_launch', 0));
  if (select c.launched_at from private.plus_config c) is not null then return 'Déjà lancé.'; end if;
  insert into public.plus_accounts (user_id, gift) select u.id, 'founder' from auth.users u
  on conflict (user_id) do update set gift = coalesce(public.plus_accounts.gift, 'founder');
  get diagnostics n = row_count;
  insert into public.plus_mails (user_id, kind) select u.id, 'founder' from auth.users u
   where u.email is not null and u.email_confirmed_at is not null
  on conflict do nothing;
  get diagnostics m = row_count;
  update private.plus_config set launched_at = now();
  return format('%s membres fondateurs, %s mails à envoyer.', n, m);
end; $$;

-- § 10. Pour la fonction « plus » seulement
create function public.plus_is_launched() returns boolean
language sql stable security definer set search_path to '' as $$ select private.plus_launched(); $$;

-- Travail en attente : mails, abonnements à arrêter, rétractations dont le remboursement n'a pas pu se faire. Chacun est réservé avant l'envoi, et retenté s'il échoue.
-- Renouvellement annuel : la loi demande de prévenir entre 3 mois et 1 mois avant ; on le fait environ 45 jours avant.
-- 100 mails par 24 h au plus : le service d'envoi sert aussi aux inscriptions et aux mots de passe.
-- p_mails = false (service d'envoi pas réglé) : aucun mail n'est pris, ils attendent.
create function public.claim_plus_jobs(p_limit int default 10, p_mails boolean default true) returns json
language plpgsql security definer set search_path to '' as $$
declare v_mails json; v_orphans json; v_back json; v_left int;
begin
  perform pg_advisory_xact_lock(hashtextextended('claim_plus_jobs', 0));
  delete from public.plus_orphans o where o.done_at < now() - interval '90 days';
  insert into public.plus_mails (user_id, kind, ref)
    select a.user_id, 'renewal', to_char(a.sub_until at time zone 'Europe/Paris', 'YYYY-MM-DD') from public.plus_accounts a
     where a.sub_plan = 'year' and a.sub_status = 'active' and not a.sub_cancel and a.life_at is null and a.gift is null
       and a.sub_until between now() + interval '31 days' and now() + interval '45 days'
  on conflict do nothing;
  select case when p_mails then 100 - count(*) else 0 end into v_left from public.plus_mails m where m.sent_at > now() - interval '24 hours';
  with pris as (
    update public.plus_mails m set attempts = m.attempts + 1, next_try_at = now() + case when m.attempts < 3 then interval '1 hour' else interval '12 hours' end
     where m.id in (select x.id from public.plus_mails x where x.sent_at is null and x.next_try_at <= now() and x.attempts < 20
                     order by x.created_at limit greatest(0, least(p_limit, v_left)) for update skip locked)
    returning m.*
  )
  select coalesce(json_agg(json_build_object('id', g.id, 'kind', g.kind, 'ref', g.ref, 'info', g.info, 'email', u.email,
      'name', left(split_part(btrim(coalesce(p.full_name, '')), ' ', 1), 40), 'lang', case when p.lang = 'en' then 'en' else 'fr' end)), '[]'::json) into v_mails
    from pris g join auth.users u on u.id = g.user_id left join public.profiles p on p.id = g.user_id;
  with pris as (
    update public.plus_orphans o set next_try_at = now() + interval '1 hour'
     where o.done_at is null and o.next_try_at <= now() returning o.sub_id
  )
  select coalesce(json_agg(g.sub_id), '[]'::json) into v_orphans from pris g;
  select coalesce(json_agg(a.user_id), '[]'::json) into v_back from public.plus_accounts a where a.withdraw_at is not null;
  return json_build_object('mails', v_mails, 'orphans', v_orphans, 'withdrawals', v_back);
end; $$;

-- § 11. Toutes les 15 minutes, seulement s'il y a quelque chose à faire
select cron.schedule('calosport-plus', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://chudgiyvesnjftggbpyx.supabase.co/functions/v1/plus',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'calosport_cron_secret')),
    body := '{}'::jsonb)
  where exists (select 1 from public.plus_mails m where m.sent_at is null and m.next_try_at <= now() and m.attempts < 20)
     or exists (select 1 from public.plus_orphans o where o.done_at is null and o.next_try_at <= now())
     or exists (select 1 from public.plus_accounts a where a.withdraw_at is not null)
     or exists (select 1 from public.plus_accounts a where a.sub_plan = 'year' and a.sub_status = 'active' and not a.sub_cancel
                  and a.life_at is null and a.gift is null and a.sub_until between now() + interval '31 days' and now() + interval '45 days'
                  and not exists (select 1 from public.plus_mails m where m.user_id = a.user_id and m.kind = 'renewal'
                                    and m.ref = to_char(a.sub_until at time zone 'Europe/Paris', 'YYYY-MM-DD')))
$$);

-- § 12. Droits
revoke all on function private.plus_keep_orphan(), private.plus_launched(), private.plus_active(uuid), private.plus_limit(), private.plus_launch(), private.plus_swap_on(timestamptz)
  from public, anon, authenticated;
revoke all on function public.my_plus(), public.start_plus_trial(), public.pick_recipe(text, text), public.plus_is_launched(), public.claim_plus_jobs(int, boolean) from public, anon, authenticated;
grant execute on function public.my_plus(), public.start_plus_trial(), public.pick_recipe(text, text) to authenticated;
grant execute on function public.plus_is_launched(), public.claim_plus_jobs(int, boolean) to service_role;

-- ---------------------------------------------------------------------------------------------------------
-- À lancer à la main dans Supabase, rien de ce qui suit ne fait partie de la migration.
-- 1. LANCER Calosport+ (une seule fois, après l'accord de Nathan) : select private.plus_launch();
-- 2. Revenir en arrière (tout redevient ouvert à tous) : update private.plus_config set launched_at = null;
-- 3. Offrir Calosport+ à vie à quelqu'un :
--   insert into public.plus_accounts (user_id, gift) select id, 'gift' from auth.users where email = 'ADRESSE'
--     on conflict (user_id) do update set gift = coalesce(public.plus_accounts.gift, 'gift');
-- 4. Combien de comptes dans chaque cas : select gift, sub_plan, sub_status, life_at is not null as a_vie, count(*) from public.plus_accounts group by 1, 2, 3, 4;
