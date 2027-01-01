-- schema_v91 : mails de conseils et de nouvelles (plan de communication, docs/plan-communication.md)
-- Aucune donnée existante n'est modifiée. Personne n'est inscrit d'office : seule une case cochée crée une ligne.
--
-- 4 mails au plus la première semaine (premier pas, relance si rien n'est noté après 24 h, séance ou recettes, bilan),
-- puis les nouvelles écrites dans news_campaigns, une par semaine au plus. Envoi : fonction Supabase « send-mails ».
-- Tri : usage choisi (profiles.app_mode) et date de dernière visite. Jamais une donnée de santé (poids, repas, objectif…) :
-- la seule chose lue dans le suivi est « a déjà noté quelque chose, oui ou non ».

-- § 1. Tables fermées
create table public.mail_subscribers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),       -- lien de désinscription, sans connexion
  consent_at timestamptz not null default now(),              -- preuve de l'accord
  source text not null check (source in ('onboarding', 'settings')),
  stopped_at timestamptz                                      -- désinscription (ligne gardée comme preuve jusqu'à la suppression du compte)
);
create table public.news_campaigns (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (char_length(subject) between 3 and 90),
  body text not null check (char_length(body) between 20 and 3000),            -- texte simple, une ligne vide entre deux paragraphes
  button text not null default 'Ouvrir Calosport' check (char_length(button) <= 40),
  subject_en text check (char_length(subject_en) <= 90),
  body_en text check (char_length(body_en) <= 3000),
  button_en text check (char_length(button_en) <= 40),
  url text not null default 'https://calosport.fr/index.html' check (url ~ '^https://calosport\.fr/[A-Za-z0-9_./?=&#-]*$'),
  audience text not null default 'all' check (audience in ('all', 'nutrition', 'sport')),   -- « nutrition » et « sport » comprennent « les deux »
  ready boolean not null default false,                       -- rien ne part tant que Nathan n'a pas dit oui
  send_after timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table public.mail_sends (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null check (char_length(code) <= 60),         -- welcome1 à welcome4, ou news:<campagne>
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts int not null default 1,
  next_try_at timestamptz not null default now() + interval '1 hour',
  unique (user_id, code)
);
create index mail_sends_day_idx on public.mail_sends (created_at);
alter table public.mail_subscribers enable row level security;
alter table public.news_campaigns enable row level security;
alter table public.mail_sends enable row level security;
revoke all on public.mail_subscribers, public.news_campaigns, public.mail_sends from public, anon, authenticated;

-- § 2. Mon choix (Réglages, inscription, export)
create function public.set_news_mail(p_on boolean, p_source text default 'settings') returns boolean
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if coalesce(p_on, false) then
    insert into public.mail_subscribers (user_id, source) values (v_uid, case when p_source = 'onboarding' then 'onboarding' else 'settings' end)
    on conflict (user_id) do update set consent_at = now(), source = excluded.source, stopped_at = null
      where public.mail_subscribers.stopped_at is not null;
  else
    update public.mail_subscribers m set stopped_at = now() where m.user_id = v_uid and m.stopped_at is null;
  end if;
  return coalesce(p_on, false);
end; $$;

create function public.get_news_mail() returns json
language plpgsql stable security definer set search_path to '' as $$
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  return coalesce((select json_build_object('on', m.stopped_at is null, 'consent_at', m.consent_at, 'stopped_at', m.stopped_at,
      'sent', coalesce((select json_agg(json_build_object('code', s.code, 'sent_at', s.sent_at) order by s.sent_at)
        from public.mail_sends s where s.user_id = m.user_id and s.sent_at is not null), '[]'::json))
    from public.mail_subscribers m where m.user_id = auth.uid()), json_build_object('on', false));
end; $$;

-- § 3. Pour la fonction « send-mails » seulement
create function public.stop_news_mail(p_token uuid) returns void
language sql security definer set search_path to '' as $$
  update public.mail_subscribers m set stopped_at = now() where m.token = p_token and m.stopped_at is null;
$$;

-- Qui doit recevoir quoi maintenant ? Réservé avant l'envoi, donc jamais deux fois. Un envoi refusé repart deux fois au plus,
-- à une heure d'écart, et seulement si la personne est toujours inscrite.
-- 100 mails par 24 h au plus : le service d'envoi sert aussi aux mails d'inscription et de mot de passe.
create function public.claim_mails(p_limit int default 20, p_now timestamptz default now()) returns json
language plpgsql security definer set search_path to '' as $$
declare v_left int; v_out json; v_hour int := extract(hour from p_now at time zone 'Europe/Paris');
  v_day text := to_char(p_now at time zone 'Europe/Paris', 'YYYY-MM-DD');
begin
  if v_hour < 9 or v_hour >= 20 then return '[]'::json; end if;
  perform pg_advisory_xact_lock(hashtextextended('claim_mails', 0));
  select least(greatest(p_limit, 0), 50, 100 - count(*)) into v_left from public.mail_sends s where coalesce(s.sent_at, s.created_at) > p_now - interval '24 hours';
  if v_left <= 0 then return '[]'::json; end if;

  with who as (
    select m.user_id, m.token, m.consent_at, u.email, p.created_at as since, coalesce(p.app_mode, 'both') as mode, case when p.lang = 'en' then 'en' else 'fr' end as lang,
      (select max(s.created_at) from public.mail_sends s where s.user_id = m.user_id) as last_mail,
      greatest(u.last_sign_in_at, (select max(z.updated_at) from auth.sessions z where z.user_id = m.user_id)) as last_visit
    from public.mail_subscribers m join auth.users u on u.id = m.user_id join public.profiles p on p.id = m.user_id
    where m.stopped_at is null and u.email is not null and u.email_confirmed_at is not null and p.health_consent_at is not null and p.onboarding_completed
      -- pause / vacances : rien
      and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p.pause_periods) = 'array' then p.pause_periods else '[]'::jsonb end) x
                       where x ->> 'start' <= v_day and v_day <= x ->> 'end')
  ), etat as (
    select w.*,
      exists (select 1 from public.workouts k where k.user_id = w.user_id and k.completed) as trained,
      exists (select 1 from public.meals k where k.user_id = w.user_id) as ate
    from who w
  ), choix as (
    select e.*, coalesce(
      -- premiers jours : seulement pour un compte récent, un mail par jour au plus
      case when e.since > p_now - interval '10 days' and (e.last_mail is null or e.last_mail < p_now - interval '20 hours') then
        case
          when e.consent_at > p_now - interval '3 days' and not e.ate and not e.trained and not exists (select 1 from public.mail_sends s where s.user_id = e.user_id and s.code = 'welcome1') then 'welcome1'
          when e.consent_at between p_now - interval '4 days' and p_now - interval '24 hours' and not e.ate and not e.trained and not exists (select 1 from public.mail_sends s where s.user_id = e.user_id and s.code = 'welcome2') then 'welcome2'
          when e.consent_at between p_now - interval '5 days' and p_now - interval '2 days' and not (e.mode <> 'nutrition' and e.trained) and not exists (select 1 from public.mail_sends s where s.user_id = e.user_id and s.code = 'welcome3') then 'welcome3'
          when e.consent_at between p_now - interval '9 days' and p_now - interval '6 days' and (e.ate or e.trained) and not exists (select 1 from public.mail_sends s where s.user_id = e.user_id and s.code = 'welcome4') then 'welcome4'
        end
      end,
      -- nouvelles : après la première semaine, une par semaine au plus, plus rien après 60 jours sans visite
      case when e.consent_at < p_now - interval '7 days' and (e.last_mail is null or e.last_mail < p_now - interval '6 days 12 hours') and e.last_visit > p_now - interval '60 days' then
        (select 'news:' || c.id from public.news_campaigns c
          where c.ready and c.send_after between p_now - interval '5 days' and p_now
            and (c.audience = 'all' or e.mode in (c.audience, 'both'))
            and not exists (select 1 from public.mail_sends s where s.user_id = e.user_id and s.code = 'news:' || c.id)
          order by c.send_after limit 1)
      end) as code
    from etat e
  ), refaits as (
    update public.mail_sends s set attempts = s.attempts + 1, next_try_at = p_now + interval '1 hour'
     where s.id in (select x.id from public.mail_sends x join who w on w.user_id = x.user_id
                     where x.sent_at is null and x.attempts < 3 and x.next_try_at <= p_now and x.created_at > p_now - interval '1 day' order by x.created_at limit v_left)
    returning s.id, s.user_id, s.code
  ), nouveaux as (
    insert into public.mail_sends (user_id, code, created_at, next_try_at)
    select c.user_id, c.code, p_now, p_now + interval '1 hour' from choix c where c.code is not null
     order by c.consent_at limit greatest(0, v_left - (select count(*) from refaits))
    on conflict (user_id, code) do nothing
    returning id, user_id, code
  )
  select coalesce(json_agg(json_build_object('id', g.id, 'code', split_part(g.code, ':', 1), 'email', w.email, 'token', w.token, 'lang', w.lang, 'mode', w.mode,
      'news', (select json_build_object('url', c.url, 'subject', case when w.lang = 'en' then coalesce(c.subject_en, c.subject) else c.subject end,
          'body', case when w.lang = 'en' then coalesce(c.body_en, c.body) else c.body end,
          'button', case when w.lang = 'en' then coalesce(c.button_en, 'Open Calosport') else c.button end)
        from public.news_campaigns c where g.code = 'news:' || c.id))), '[]'::json) into v_out
    from (select * from refaits union all select * from nouveaux) g join who w on w.user_id = g.user_id;
  return v_out;
end; $$;

create function public.mark_mail_sent(p_id uuid) returns void
language sql security definer set search_path to '' as $$
  update public.mail_sends s set sent_at = now() where s.id = p_id and s.sent_at is null;
$$;

-- § 4. Toutes les heures en journée, seulement s'il y a au moins un inscrit
select cron.schedule('calosport-send-mails', '20 7-18 * * *', $$
  select net.http_post(
    url := 'https://chudgiyvesnjftggbpyx.supabase.co/functions/v1/send-mails',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'calosport_cron_secret')),
    body := '{}'::jsonb)
  where exists (select 1 from public.mail_subscribers m where m.stopped_at is null)
$$);

-- § 5. Droits
revoke all on function public.set_news_mail(boolean, text), public.get_news_mail(), public.stop_news_mail(uuid),
  public.claim_mails(int, timestamptz), public.mark_mail_sent(uuid) from public, anon, authenticated;
grant execute on function public.set_news_mail(boolean, text), public.get_news_mail() to authenticated;
grant execute on function public.stop_news_mail(uuid), public.claim_mails(int, timestamptz), public.mark_mail_sent(uuid) to service_role;
