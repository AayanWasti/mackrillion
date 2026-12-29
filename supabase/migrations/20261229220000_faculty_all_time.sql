-- MacKrillion: the faculty leaderboard covers all time instead of today.
-- Run after 20261229210000_start_next_question.sql. Safe to run while games are being played, and
-- safe to run twice: it replaces one function that only reads. No dives, scores or profiles change.
--
-- averageDepth = every finished dive by the faculty's players, added up, divided by the number of
-- dives. participants = different players, and faculty_min_players still applies to that count.
-- A player's dives count for the faculty now on their profile.

create or replace function public.get_faculty_leaderboard() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_min int;
begin
  if auth.uid() is null then return private.unauthorized(); end if;
  perform private.settle_overdue();
  select faculty_min_players into v_min from public.game_settings;
  return private.ok(jsonb_build_object(
    'minimumParticipants', v_min,
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', place, 'faculty', faculty, 'averageDepth', average, 'participants', participants
      ) order by place, faculty)
      from (
        select faculty, average, participants, rank() over (order by average desc) as place
        from (
          -- standings has one row per player: their total depth and number of dives.
          select faculty, round(sum(depth)::numeric / sum(dives))::int as average, count(*)::int as participants
          from private.standings('-infinity', 'infinity')
          where faculty is not null group by faculty having count(*) >= v_min
        ) totals
      ) ranked), '[]')));
end $$;

-- Shows true when the update is in place.
select pg_get_functiondef('public.get_faculty_leaderboard()'::regprocedure) like '%-infinity%' as faculty_all_time;
