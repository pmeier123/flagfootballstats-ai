-- 0002: role priorities move from players to the game day roster.
-- Players keep number, name and active. Priorities are stored per game day on public.roster.

alter table public.roster
  add column offense_prio int not null default 9 check (offense_prio between 1 and 9),
  add column defense_prio int not null default 9 check (defense_prio between 1 and 9),
  add column qb_prio int not null default 9 check (qb_prio between 1 and 9),
  add column blitz_prio int not null default 9 check (blitz_prio between 1 and 9);

-- Existing priorities are copied onto every game day in which the player is present.
-- The update also bumps srv_ts, so devices pull the new values on their next sync.
update public.roster r set
  offense_prio = p.offense_prio, defense_prio = p.defense_prio, qb_prio = p.qb_prio, blitz_prio = p.blitz_prio
from public.players p
where p.id = r.player_id and r.present;

alter table public.players
  drop column offense_prio, drop column defense_prio, drop column qb_prio, drop column blitz_prio;

create or replace function public.push_rows(p_table text, p_rows jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.current_app_role();
begin
  if v_role is null then raise exception 'Nicht angemeldet' using errcode = '28000'; end if;

  if p_table = 'typists' then
    if v_role <> 'admin' and (
      v_role <> 'typist' or exists (
        select 1 from jsonb_populate_recordset(null::public.typists, p_rows) r
        where not exists (
          select 1 from public.typists t where t.game_id = r.game_id and t.user_id = auth.uid() and t.to_ts is null
        )
      )
    ) then
      raise exception 'Keine Berechtigung für Typisten-Zuweisung' using errcode = '42501';
    end if;
    insert into public.typists (id, game_id, user_id, from_ts, to_ts, updated_at)
    select r.id, r.game_id, r.user_id, r.from_ts, r.to_ts, r.updated_at from jsonb_populate_recordset(null::public.typists, p_rows) r
    on conflict (id) do update set game_id = excluded.game_id, user_id = excluded.user_id, from_ts = excluded.from_ts,
      to_ts = excluded.to_ts, updated_at = excluded.updated_at
      where public.typists.updated_at <= excluded.updated_at;
    return;
  end if;

  if v_role <> 'admin' then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;

  if p_table = 'players' then
    insert into public.players (id, number, name, active, updated_at)
    select r.id, r.number, r.name, r.active, r.updated_at
    from jsonb_populate_recordset(null::public.players, p_rows) r
    on conflict (id) do update set number = excluded.number, name = excluded.name, active = excluded.active,
      updated_at = excluded.updated_at
      where public.players.updated_at <= excluded.updated_at;
  elsif p_table = 'teams' then
    insert into public.teams (id, name, is_own, updated_at)
    select r.id, r.name, r.is_own, r.updated_at from jsonb_populate_recordset(null::public.teams, p_rows) r
    on conflict (id) do update set name = excluded.name, is_own = excluded.is_own, updated_at = excluded.updated_at
      where public.teams.updated_at <= excluded.updated_at;
  elsif p_table = 'games' then
    insert into public.games (id, opponent_team_id, date, occasion, venue, status, ticker_token, updated_at)
    select r.id, r.opponent_team_id, r.date, r.occasion, r.venue, r.status, r.ticker_token, r.updated_at
    from jsonb_populate_recordset(null::public.games, p_rows) r
    on conflict (id) do update set opponent_team_id = excluded.opponent_team_id, date = excluded.date,
      occasion = excluded.occasion, venue = excluded.venue, status = excluded.status,
      ticker_token = excluded.ticker_token, updated_at = excluded.updated_at
      where public.games.updated_at <= excluded.updated_at;
    insert into public.game_seq (game_id) select r.id from jsonb_populate_recordset(null::public.games, p_rows) r
    on conflict (game_id) do nothing;
  elsif p_table = 'roster' then
    insert into public.roster (game_id, player_id, present, offense_prio, defense_prio, qb_prio, blitz_prio, updated_at)
    select r.game_id, r.player_id, r.present, r.offense_prio, r.defense_prio, r.qb_prio, r.blitz_prio, r.updated_at
    from jsonb_populate_recordset(null::public.roster, p_rows) r
    on conflict (game_id, player_id) do update set present = excluded.present,
      offense_prio = excluded.offense_prio, defense_prio = excluded.defense_prio, qb_prio = excluded.qb_prio,
      blitz_prio = excluded.blitz_prio, updated_at = excluded.updated_at
      where public.roster.updated_at <= excluded.updated_at;
  else
    raise exception 'Unbekannte Tabelle %', p_table;
  end if;
end $$;

