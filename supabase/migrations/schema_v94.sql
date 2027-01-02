-- schema_v94 : rubrique « Paiements » de l'espace administrateur (accès offerts, codes promo, offre aux premiers inscrits)
-- PAS ENCORE EXÉCUTÉE. Demande d'abord schema_v92 (espace administrateur) ET la migration de Calosport+
-- (branche claude/project-thread-4exlv6, appelée elle aussi v92 : à renommer v93). Aucune donnée existante n'est modifiée.
--
-- Un accès offert « à vie » utilise plus_accounts.gift = 'gift'. Un accès offert pour quelques mois allonge plus_accounts.trial_until :
-- l'appli, les limites en base et la page de paiement le comprennent déjà (les jours offerts restants sont gardés avant le premier paiement).
-- Tout est décidé ici, jamais par la page : require_admin() vérifie le compte et le code à usage unique à chaque action.

-- § 1. Journal des actions faites depuis la page (un an)
create table private.admin_actions (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin_id uuid references auth.users(id) on delete set null,
  target uuid references auth.users(id) on delete cascade,
  what text not null check (char_length(what) <= 300)
);
create index admin_actions_at on private.admin_actions (at desc);
create index admin_actions_target on private.admin_actions (target);
create index admin_actions_admin on private.admin_actions (admin_id);

-- § 2. Codes promo : un nombre de mois offerts, ou à vie. Sans date de fin ni nombre maximal si les cases sont vides.
create table private.plus_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{4,24}$'),
  months int check (months between 1 and 24),          -- vide = à vie
  max_uses int check (max_uses between 1 and 100000),  -- vide = sans limite
  uses int not null default 0,                         -- ne redescend pas si un compte est supprimé
  ends_at timestamptz,                                 -- vide = sans date de fin
  stopped_at timestamptz,
  created_at timestamptz not null default now()
);
create table private.plus_code_uses (
  code_id uuid not null references private.plus_codes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (code_id, user_id)
);
create index plus_code_uses_user on private.plus_code_uses (user_id);
create table private.plus_code_tries (                 -- contre les essais au hasard : 10 par heure, effacés après un jour
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index plus_code_tries_user on private.plus_code_tries (user_id, at);

-- § 3. Offre aux premiers inscrits : « les 100 premiers », membres fondateurs compris
create table private.plus_early (
  id boolean primary key default true check (id),
  active boolean not null default false,
  places int not null default 100 check (places between 1 and 100000),
  months int default 6 check (months between 1 and 24) -- durée réglable dans la page ; vide = à vie
);
insert into private.plus_early default values;
create table private.plus_early_uses (
  user_id uuid primary key references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['admin_actions', 'plus_codes', 'plus_code_uses', 'plus_code_tries', 'plus_early', 'plus_early_uses'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- § 4. Donner l'accès. Rend 'ok', 'already' (déjà à vie) ou 'sub' (abonnement payant en cours : il continuerait de débiter la personne).
create function private.plus_give(p_uid uuid, p_months int) returns text
language plpgsql security definer set search_path to '' as $$
declare a public.plus_accounts;
begin
  perform pg_advisory_xact_lock(hashtextextended('plus:' || p_uid::text, 0));
  select * into a from public.plus_accounts x where x.user_id = p_uid;
  if a.gift is not null or a.life_at is not null then return 'already'; end if;
  if a.sub_id is not null and a.sub_status in ('active', 'trialing', 'past_due', 'unpaid', 'incomplete') then return 'sub'; end if;
  if p_months is null then
    insert into public.plus_accounts (user_id, gift) values (p_uid, 'gift')
      on conflict (user_id) do update set gift = 'gift', updated_at = now();
  else   -- ajouté à la suite de ce qui reste, 24 mois d'avance au plus
    insert into public.plus_accounts (user_id, trial_until) values (p_uid, now() + make_interval(months => p_months))
      on conflict (user_id) do update set updated_at = now(),
        trial_until = least(greatest(public.plus_accounts.trial_until, now()) + make_interval(months => p_months), now() + interval '24 months');
  end if;
  return 'ok';
end; $$;
create function private.plus_length(p_months int) returns text language sql immutable set search_path to '' as $$
  select case when p_months is null then 'à vie' else p_months || ' mois' end;
$$;

-- § 5. Premiers inscrits : places prises = membres fondateurs (hors administrateurs) + places déjà données
create function private.plus_early_used() returns int
language sql stable security definer set search_path to '' as $$
  select ((select count(*) from public.plus_accounts a where a.gift = 'founder' and not exists (select 1 from private.admins d where d.user_id = a.user_id))
        + (select count(*) from private.plus_early_uses))::int;
$$;
-- Donne les places libres, dans l'ordre d'inscription, aux comptes dont l'inscription est terminée
create function private.plus_early_fill() returns int
language plpgsql security definer set search_path to '' as $$
declare e private.plus_early; r record; v_left int; n int := 0;
begin
  select * into e from private.plus_early;
  if not e.active or not private.plus_launched() then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('plus_early', 0));
  v_left := e.places - private.plus_early_used();
  if v_left <= 0 then return 0; end if;
  for r in select u.id from auth.users u join public.profiles p on p.id = u.id
            where p.onboarding_completed and not exists (select 1 from private.plus_early_uses x where x.user_id = u.id)
              and not exists (select 1 from private.admins d where d.user_id = u.id)
              and not exists (select 1 from public.plus_accounts a where a.user_id = u.id and (a.gift is not null or a.life_at is not null
                    or (a.sub_id is not null and a.sub_status in ('active', 'trialing', 'past_due', 'unpaid', 'incomplete'))))
            order by u.created_at limit v_left loop
    if private.plus_give(r.id, e.months) = 'ok' then
      insert into private.plus_early_uses (user_id) values (r.id); n := n + 1;
    end if;
  end loop;
  return n;
end; $$;
-- À la fin d'une inscription. Une erreur ici ne doit jamais empêcher quelqu'un de s'inscrire.
create function private.plus_early_join() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  begin perform private.plus_early_fill(); exception when others then raise warning 'plus_early : %', sqlerrm; end;
  return null;
end; $$;
create trigger profiles_plus_early_new after insert on public.profiles for each row when (new.onboarding_completed) execute function private.plus_early_join();
create trigger profiles_plus_early after update of onboarding_completed on public.profiles for each row
  when (new.onboarding_completed and old.onboarding_completed is distinct from true) execute function private.plus_early_join();

-- § 6. Pour l'appli : utiliser un code. Une fois par compte et par code.
create function public.use_plus_code(p_code text) returns json
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); v_code text := upper(regexp_replace(left(coalesce(p_code, ''), 60), '[\s-]', '', 'g')); c private.plus_codes; v_res text;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not private.plus_launched() then return json_build_object('ok', false, 'error', 'closed'); end if;
  perform pg_advisory_xact_lock(hashtextextended('plus-code:' || v_uid::text, 0));
  delete from private.plus_code_tries t where t.at < now() - interval '1 day';
  if (select count(*) from private.plus_code_tries t where t.user_id = v_uid and t.at > now() - interval '1 hour') >= 10 then
    return json_build_object('ok', false, 'error', 'tries');
  end if;
  insert into private.plus_code_tries (user_id) values (v_uid);
  select * into c from private.plus_codes x where x.code = v_code for update;   -- jamais plus d'utilisations que prévu
  if c.id is null or c.stopped_at is not null then v_res := 'unknown';
  elsif exists (select 1 from private.plus_code_uses u where u.code_id = c.id and u.user_id = v_uid) then v_res := 'used';
  elsif c.ends_at <= now() then v_res := 'ended';
  elsif c.uses >= c.max_uses then v_res := 'full';
  else v_res := private.plus_give(v_uid, c.months); end if;
  if v_res <> 'ok' then return json_build_object('ok', false, 'error', v_res); end if;
  insert into private.plus_code_uses (code_id, user_id) values (c.id, v_uid);
  update private.plus_codes x set uses = x.uses + 1 where x.id = c.id;
  return json_build_object('ok', true, 'months', c.months, 'state', public.my_plus());
end; $$;

-- § 7. Pour la page administrateur
create function public.get_admin_plus() returns json
language plpgsql stable security definer set search_path to '' as $$
begin
  perform private.require_admin();
  return (with people as (
    select u.id, u.email, u.created_at, p.full_name, a.trial_until, a.sub_until, a.sub_cancel, a.sub_status,
           case when a.gift is not null then a.gift when a.life_at is not null then 'life'
                when a.sub_status in ('active', 'trialing', 'past_due') and a.sub_until > now() - interval '3 days' then a.sub_plan
                when a.trial_until > now() then 'trial' else 'free' end as plan
      from auth.users u left join public.profiles p on p.id = u.id left join public.plus_accounts a on a.user_id = u.id
     where not exists (select 1 from private.admins d where d.user_id = u.id))
  select json_build_object(
    'launched', private.plus_launched(),
    'plans', (select coalesce(json_object_agg(x.plan, x.n), '{}'::json) from (select plan, count(*) as n from people group by plan) x),
    'paying', json_build_object(   -- abonnements réellement débités : sans ceux résiliés ni encore en période offerte
        'month', (select count(*) from people where plan = 'month' and sub_status = 'active' and not sub_cancel),
        'year', (select count(*) from people where plan = 'year' and sub_status = 'active' and not sub_cancel),
        'late', (select count(*) from people where plan in ('month', 'year') and sub_status = 'past_due'),
        'stopping', (select count(*) from people where plan in ('month', 'year') and sub_cancel)),
    'people', (select coalesce(json_agg(json_build_object('id', x.id, 'name', left(split_part(btrim(coalesce(x.full_name, '')), ' ', 1), 40),
        'mail', left(x.email, 2) || '…@' || split_part(x.email, '@', 2), 'plan', x.plan,
        'until', case when x.plan = 'trial' then x.trial_until when x.plan in ('month', 'year') then x.sub_until end) order by x.created_at desc), '[]'::json)
        from (select * from people order by created_at desc limit 1000) x),
    'codes', (select coalesce(json_agg(json_build_object('id', c.id, 'code', c.code, 'months', c.months, 'max', c.max_uses, 'uses', c.uses, 'ends', c.ends_at,
        'state', case when c.stopped_at is not null then 'stopped' when c.ends_at <= now() then 'ended' when c.uses >= c.max_uses then 'full' else 'on' end) order by c.created_at desc), '[]'::json)
        from (select * from private.plus_codes order by created_at desc limit 200) c),
    'early', (select json_build_object('active', e.active, 'places', e.places, 'months', e.months, 'used', private.plus_early_used()) from private.plus_early e),
    'actions', (select coalesce(json_agg(json_build_object('at', x.at, 'what', x.what) order by x.id desc), '[]'::json)
        from (select * from private.admin_actions order by id desc limit 30) x)));
end; $$;

-- Note l'action ; le compte concerné est cité comme dans la page (prénom et adresse masquée), et la ligne disparaît avec lui
create function private.admin_note(p_what text, p_target uuid default null) returns void
language plpgsql security definer set search_path to '' as $$
begin
  delete from private.admin_actions where at < now() - interval '1 year';
  insert into private.admin_actions (admin_id, target, what) values (auth.uid(), p_target, left(p_what || coalesce((
    select ' : ' || coalesce(nullif(left(split_part(btrim(coalesce(p.full_name, '')), ' ', 1), 40), '') || ', ', '') || left(u.email, 2) || '…@' || split_part(u.email, '@', 2)
      from auth.users u left join public.profiles p on p.id = u.id where u.id = p_target), ''), 300));
end; $$;
create function private.plus_check_months(p_months int) returns void language plpgsql immutable set search_path to '' as $$
begin if p_months is not null and p_months not between 1 and 24 then raise exception 'Durée impossible : 1 à 24 mois, ou à vie.'; end if; end; $$;

create function public.admin_plus_give(p_user uuid, p_months int) returns json
language plpgsql security definer set search_path to '' as $$
declare v text;
begin
  perform private.require_admin(); perform private.plus_check_months(p_months);
  if not exists (select 1 from auth.users u where u.id = p_user) then raise exception 'Ce compte n''existe plus.'; end if;
  v := private.plus_give(p_user, p_months);
  if v = 'already' then raise exception 'Cette personne a déjà Calosport+ à vie.'; end if;
  if v = 'sub' then raise exception 'Cette personne paie un abonnement. Il faut d''abord l''arrêter dans Stripe, sinon elle continuerait de payer.'; end if;
  perform private.admin_note('Calosport+ offert (' || private.plus_length(p_months) || ')', p_user);
  return public.get_admin_plus();
end; $$;

-- Retirer un accès offert ou un essai. Jamais un membre fondateur (promis à vie) ni un achat.
create function public.admin_plus_take(p_user uuid) returns json
language plpgsql security definer set search_path to '' as $$
begin
  perform private.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('plus:' || p_user::text, 0));
  update public.plus_accounts a set gift = null, trial_until = least(a.trial_until, now()), updated_at = now()
   where a.user_id = p_user and a.gift is distinct from 'founder' and (a.gift = 'gift' or a.trial_until > now());
  if not found then raise exception 'Rien à retirer sur ce compte.'; end if;
  perform private.admin_note('Accès offert retiré', p_user);
  return public.get_admin_plus();
end; $$;

create function public.admin_plus_code(p_code text, p_months int, p_max int default null, p_ends date default null) returns json
language plpgsql security definer set search_path to '' as $$
declare v_code text := upper(regexp_replace(left(coalesce(p_code, ''), 60), '[\s-]', '', 'g')); v_ends timestamptz := (p_ends + 1)::timestamp at time zone 'Europe/Paris';   -- dernier jour compris
begin
  perform private.require_admin(); perform private.plus_check_months(p_months);
  if v_code !~ '^[A-Z0-9]{4,24}$' then raise exception 'Le code doit avoir 4 à 24 lettres sans accent ou chiffres.'; end if;
  if p_max not between 1 and 100000 then raise exception 'Nombre de personnes impossible.'; end if;
  if v_ends <= now() then raise exception 'La date de fin est déjà passée.'; end if;
  if exists (select 1 from private.plus_codes c where c.code = v_code) then raise exception 'Ce code existe déjà. Choisis-en un autre.'; end if;
  insert into private.plus_codes (code, months, max_uses, ends_at) values (v_code, p_months, p_max, v_ends);
  perform private.admin_note('Code ' || v_code || ' créé (' || private.plus_length(p_months) || ')');
  return public.get_admin_plus();
end; $$;

create function public.admin_plus_code_stop(p_id uuid) returns json
language plpgsql security definer set search_path to '' as $$
declare v_code text;
begin
  perform private.require_admin();
  update private.plus_codes c set stopped_at = now() where c.id = p_id and c.stopped_at is null returning c.code into v_code;
  if v_code is null then raise exception 'Ce code est déjà arrêté.'; end if;
  perform private.admin_note('Code ' || v_code || ' arrêté');
  return public.get_admin_plus();
end; $$;

create function public.admin_plus_early(p_active boolean, p_places int, p_months int) returns json
language plpgsql security definer set search_path to '' as $$
declare n int;
begin
  perform private.require_admin(); perform private.plus_check_months(p_months);
  if p_active is null or p_places is null or p_places not between 1 and 100000 then raise exception 'Nombre de places impossible.'; end if;
  update private.plus_early set active = p_active, places = p_places, months = p_months where id;
  n := private.plus_early_fill();
  perform private.admin_note(case when p_active then 'Offre aux ' || p_places || ' premiers inscrits activée (' || private.plus_length(p_months) || ')'
    || case when n > 0 then ', ' || n || ' place(s) donnée(s) tout de suite' else '' end else 'Offre aux premiers inscrits arrêtée' end);
  return public.get_admin_plus();
end; $$;

-- § 8. Droits
revoke all on function private.plus_give(uuid, int), private.plus_length(int), private.plus_early_used(), private.plus_early_fill(), private.plus_early_join(),
  private.admin_note(text, uuid), private.plus_check_months(int) from public, anon, authenticated;
revoke all on function public.use_plus_code(text), public.get_admin_plus(), public.admin_plus_give(uuid, int), public.admin_plus_take(uuid),
  public.admin_plus_code(text, int, int, date), public.admin_plus_code_stop(uuid), public.admin_plus_early(boolean, int, int) from public, anon;
grant execute on function public.use_plus_code(text), public.get_admin_plus(), public.admin_plus_give(uuid, int), public.admin_plus_take(uuid),
  public.admin_plus_code(text, int, int, date), public.admin_plus_code_stop(uuid), public.admin_plus_early(boolean, int, int) to authenticated;
