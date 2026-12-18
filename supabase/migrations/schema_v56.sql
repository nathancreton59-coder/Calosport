-- schema_v56 : défis du mois communs à tous (chantier 34)
-- Aucune nouvelle table : la participation est un événement xp_events (source 'monthly_join', clé 'AAAA-MM', 0 XP)
-- et le badge un événement 'monthly_done' (clé 'AAAA-MM'), écrits par award_xp (déjà existante, RLS propriétaire).
-- Cette fonction renvoie seulement le NOMBRE de participants d'un mois : aucune autre donnée d'un autre utilisateur.

create or replace function public.get_monthly_challenge_count(p_month text)
returns integer
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if p_month is null or p_month !~ '^\d{4}-\d{2}$' then
    return 0;
  end if;
  return (
    select count(distinct e.user_id)::integer
    from public.xp_events e
    where e.source = 'monthly_join' and e.related_key = p_month
  );
end;
$$;

revoke all on function public.get_monthly_challenge_count(text) from public, anon;
grant execute on function public.get_monthly_challenge_count(text) to authenticated;

-- Recherche rapide par (source, related_key)
create index if not exists xp_events_source_key_idx on public.xp_events (source, related_key);
