-- schema_v87 : « Signaler » (chantier 88)
-- Aucune donnée existante n'est modifiée.
--
-- Un message écrit dans l'appli (bug, personne ou commentaire, idée, autre) est rangé ici, puis envoyé par mail à
-- contact@calosport.fr par la fonction Supabase « send-reports ». Tant que le mail n'est pas parti (panne, clé
-- absente), la ligne reste et l'envoi est retenté : rien n'est perdu.
-- La personne signalée n'en sait jamais rien : la table est fermée, aucune fonction ne lui en parle, et la réponse
-- est la même qu'elle existe encore ou non. L'adresse de l'auteur n'est jamais copiée ici : elle est lue au moment
-- de l'envoi, seulement s'il a demandé une réponse.
-- Conservation : 90 jours après l'envoi du mail, 6 mois au plus s'il n'a jamais pu partir. Effacé avec le compte.

-- § 1. Table fermée : lue et écrite uniquement par les fonctions ci-dessous
create table public.reports (
  id uuid primary key,                  -- choisi par l'appareil : un message renvoyé n'est jamais compté deux fois
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('bug', 'person', 'idea', 'other')),
  message text not null check (char_length(btrim(message)) between 5 and 1500),
  wants_reply boolean not null default false,
  tech text check (char_length(tech) <= 300),
  lang text not null default 'fr' check (lang in ('fr', 'en')),
  -- personne visée depuis Social (pas de déclencheur refuse_blocked_pair : on peut signaler quelqu'un qu'on bloque)
  reported_id uuid references auth.users(id) on delete set null,
  comment_text text check (char_length(comment_text) <= 500),   -- copie du commentaire visé, au cas où il serait supprimé
  created_at timestamptz not null default now(),
  sent_at timestamptz,                  -- mail accepté par le service d'envoi
  attempts int not null default 0,
  next_try_at timestamptz not null default now(),
  check (reported_id is null or kind = 'person'),
  check (comment_text is null or kind = 'person')
);
create index reports_user_idx on public.reports (user_id, created_at);
create index reports_reported_idx on public.reports (reported_id) where reported_id is not null;
create index reports_todo_idx on public.reports (next_try_at) where sent_at is null;
alter table public.reports enable row level security;
revoke all on public.reports from public, anon, authenticated;

-- La personne visée supprime son compte : son commentaire copié ici disparaît aussi
create function private.report_forget_person() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if old.reported_id is not null and new.reported_id is null then new.comment_text := null; end if;
  return new;
end; $$;
create trigger reports_forget_person before update of reported_id on public.reports
  for each row execute function private.report_forget_person();

-- § 2. Écrire. p_user_id : personne vue dans Social (p_query = code ou pseudo tapé si elle vient de la recherche) ;
-- p_comment_id : commentaire que je peux lire, l'auteur est retrouvé ici. p_block : la bloquer aussi, juste après.
-- Rien de ce que renvoie la fonction ne permet d'identifier quelqu'un.
create function public.send_report(p_id uuid, p_kind text, p_message text, p_wants_reply boolean default false,
  p_tech text default null, p_lang text default 'fr', p_user_id uuid default null, p_comment_id uuid default null,
  p_query text default null, p_block boolean default false) returns json
language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  v_msg text; v_tech text; v_target uuid; v_comment text; v_query text := p_query;
  v_block json;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_id is null or p_kind is null or p_kind not in ('bug', 'person', 'idea', 'other') then
    return json_build_object('ok', false, 'error', 'Message illisible. Réessaie.');
  end if;
  -- caractères invisibles retirés (sauf les retours à la ligne)
  v_msg := btrim(regexp_replace(replace(coalesce(p_message, ''), E'\r\n', E'\n'), '[\u0001-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]', ' ', 'g'), E' \n');
  if char_length(v_msg) < 5 then return json_build_object('ok', false, 'error', 'Écris quelques mots pour expliquer.'); end if;
  if char_length(v_msg) > 1500 then return json_build_object('ok', false, 'error', 'Message trop long.'); end if;
  if p_kind = 'bug' then
    v_tech := nullif(left(btrim(regexp_replace(coalesce(p_tech, ''), '[\u0001-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]', ' ', 'g')), 300), '');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('report:' || v_uid::text, 0));
  -- déjà reçu (réponse perdue en route, renvoi de la file hors ligne)
  if exists (select 1 from public.reports r where r.id = p_id and r.user_id = v_uid) then
    return json_build_object('ok', true, 'already', true);
  end if;
  if (select count(*) from public.reports r where r.user_id = v_uid and r.created_at > now() - interval '24 hours') >= 5 then
    return json_build_object('ok', false, 'code', 'limit', 'error', 'Tu as déjà envoyé 5 messages en 24 heures. Réessaie demain.');
  end if;

  if p_kind = 'person' and p_comment_id is not null then
    select c.user_id, left(c.body, 500) into v_target, v_comment
      from public.workout_comments c
     where c.id = p_comment_id and private.workout_open_to(v_uid, c.workout_id);
    if v_target is null or v_target = v_uid
       or exists (select 1 from public.user_blocks b where b.blocker = v_target and b.blocked = v_uid) then
      return json_build_object('ok', false, 'code', 'gone', 'error', 'Ce commentaire n''est plus visible.');
    end if;
    -- pour bloquer quelqu'un qui n'est pas un ami, block_user demande le pseudo affiché à côté du commentaire
    select p.username into v_query from public.profiles p where p.id = v_target;
  elsif p_kind = 'person' and p_user_id is not null then
    v_target := p_user_id;
    if v_target = v_uid then return json_build_object('ok', false, 'code', 'gone', 'error', 'Utilisateur introuvable.'); end if;
    -- seulement quelqu'un que je vois : ami ou demande en cours, personne que j'ai bloquée, ou trouvée par la recherche
    if not exists (select 1 from public.friendships f where f.user_a = least(v_uid, v_target) and f.user_b = greatest(v_uid, v_target))
       and not exists (select 1 from public.user_blocks b where b.blocker = v_uid and b.blocked = v_target) then
      begin
        if p_query is null or public.friend_find(p_query) is distinct from v_target then v_target := null; end if;
      exception when raise_exception then   -- 30 recherches par heure
        return json_build_object('ok', false, 'code', 'limit', 'error', sqlerrm);
      end;
      if v_target is null then return json_build_object('ok', false, 'code', 'gone', 'error', 'Utilisateur introuvable.'); end if;
    end if;
  end if;

  insert into public.reports (id, user_id, kind, message, wants_reply, tech, lang, reported_id, comment_text)
  values (p_id, v_uid, p_kind, v_msg, coalesce(p_wants_reply, false), v_tech,
    case when p_lang = 'en' then 'en' else 'fr' end, v_target, v_comment)
  on conflict (id) do nothing;
  if not found then return json_build_object('ok', false, 'error', 'Message illisible. Réessaie.'); end if;

  -- Bloquer aussi : dans la même demande, donc jamais avant le signalement. Un échec ne perd pas le message.
  if coalesce(p_block, false) and v_target is not null then
    begin
      v_block := public.block_user(v_target, v_query);
    exception when raise_exception then v_block := null;
    end;
    return json_build_object('ok', true, 'blocked', coalesce((v_block ->> 'ok')::boolean, false));
  end if;
  return json_build_object('ok', true);
end; $$;

-- § 3. Mes messages, pour l'export de mes données (sans l'identité de la personne visée)
create function public.get_my_reports() returns json
language plpgsql stable security definer set search_path to '' as $$
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  return coalesce((select json_agg(json_build_object('id', r.id, 'kind', r.kind, 'message', r.message, 'wants_reply', r.wants_reply,
      'tech', r.tech, 'lang', r.lang, 'comment_text', r.comment_text, 'created_at', r.created_at, 'sent_at', r.sent_at) order by r.created_at)
    from public.reports r where r.user_id = auth.uid()), '[]'::json);
end; $$;

-- § 4. Pour la fonction « send-reports » seulement
-- Prend les messages à envoyer : chacun est réservé avant l'envoi et retenté 5 min, 15 min, 1 h, puis toutes les 6 h.
-- 60 mails par 24 h au plus en tout : le service d'envoi sert aussi aux mails d'inscription et de mot de passe,
-- une avalanche de signalements ne doit pas épuiser son quota du jour. Les suivants attendent.
create function public.claim_reports(p_limit int default 10) returns json
language plpgsql security definer set search_path to '' as $$
declare v_left int; v_out json;
begin
  perform pg_advisory_xact_lock(hashtextextended('claim_reports', 0));
  select 60 - count(*) into v_left from public.reports r where r.sent_at > now() - interval '24 hours';
  with pris as (
    update public.reports r set attempts = r.attempts + 1, next_try_at = now() + case r.attempts
        when 0 then interval '5 minutes' when 1 then interval '15 minutes' when 2 then interval '1 hour' else interval '6 hours' end
     where r.id in (select x.id from public.reports x where x.sent_at is null and x.next_try_at <= now()
                     order by x.created_at limit greatest(0, least(p_limit, 20, v_left)) for update skip locked)
    returning r.*
  )
  select coalesce(json_agg(json_build_object('id', g.id, 'kind', g.kind, 'message', g.message, 'tech', g.tech, 'lang', g.lang,
      'created_at', g.created_at, 'comment_text', g.comment_text,
      'email', case when g.wants_reply then u.email end,
      -- personne visée : son pseudo, à défaut son prénom
      'reported', case when g.reported_id is not null then
        left(coalesce('@' || nullif(p.username, ''), nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'sans pseudo'), 40) end)
      order by g.created_at), '[]'::json) into v_out
    from pris g join auth.users u on u.id = g.user_id left join public.profiles p on p.id = g.reported_id;
  return v_out;
end; $$;

create function public.mark_report_sent(p_id uuid) returns void
language sql security definer set search_path to '' as $$
  update public.reports r set sent_at = now() where r.id = p_id and r.sent_at is null;
$$;

-- Le secret de la tâche planifiée est-il le bon ? (la fonction n'a pas besoin de lire le coffre)
create function public.is_cron_secret(p_secret text) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from vault.decrypted_secrets s where s.name = 'calosport_cron_secret' and s.decrypted_secret = p_secret);
$$;

-- § 5. Toutes les 5 minutes, seulement s'il y a quelque chose à envoyer
select cron.schedule('calosport-send-reports', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://chudgiyvesnjftggbpyx.supabase.co/functions/v1/send-reports',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'calosport_cron_secret')),
    body := '{}'::jsonb)
  where exists (select 1 from public.reports r where r.sent_at is null and r.next_try_at <= now())
$$);

-- § 6. Ménage de nuit
select cron.schedule('calosport-clean-reports', '37 3 * * *', $$
  delete from public.reports where sent_at < now() - interval '90 days' or created_at < now() - interval '6 months'
$$);

-- § 7. Droits
revoke all on function private.report_forget_person() from public, anon, authenticated;
revoke all on function public.send_report(uuid, text, text, boolean, text, text, uuid, uuid, text, boolean), public.get_my_reports(),
  public.claim_reports(int), public.mark_report_sent(uuid), public.is_cron_secret(text) from public, anon, authenticated;
grant execute on function public.send_report(uuid, text, text, boolean, text, text, uuid, uuid, text, boolean), public.get_my_reports() to authenticated;
grant execute on function public.claim_reports(int), public.mark_report_sent(uuid), public.is_cron_secret(text) to service_role;

-- ---------------------------------------------------------------------------------------------------------
-- À lancer à la main dans Supabase (SQL Editor), rien de ce qui suit ne fait partie de la migration.
-- 1. Retrouver un message d'après le numéro écrit dans l'objet du mail (8 premiers signes) :
--   select r.*, a.username as auteur, v.username as personne_visee from public.reports r
--     left join public.profiles a on a.id = r.user_id left join public.profiles v on v.id = r.reported_id
--    where left(r.id::text, 8) = 'NUMERO';
-- 2. Messages pas encore partis : select id, kind, attempts, next_try_at from public.reports where sent_at is null;
-- 3. Les renvoyer sans attendre : update public.reports set next_try_at = now() where sent_at is null;
