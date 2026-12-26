-- MacKrillion: a server-enforced time limit on every question.
-- Run after 20261223000000_init.sql.

-- To change the length later:
--   alter table public.questions alter column time_limit_seconds set default 45;
--   update public.questions set time_limit_seconds = 45 where play_date > '2026-12-24';
alter table public.questions
  add column time_limit_seconds smallint not null default 25
  check (time_limit_seconds between 5 and 3600);

-- When each player first saw each question. The deadline is fixed at that moment,
-- so refreshing or changing the limit cannot move it.
create table public.question_starts (
  player_id   uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  ends_at     timestamptz not null,
  primary key (player_id, question_id)
);
alter table public.question_starts enable row level security;
revoke all on public.question_starts from public, anon, authenticated;

-- One row per question today: 'ready' (not shown yet), 'open', 'answered' or 'timed_out'.
create function public.player_day(p_player uuid, p_date date)
returns table (id uuid, "position" smallint, prompt text, time_limit_seconds smallint,
               ends_at timestamptz, answer text, points smallint, status text, reached boolean)
language sql stable set search_path = ''
as $$
  with day as (
    select q.id, q.position, q.prompt, q.time_limit_seconds, st.ends_at, a.answer, a.points,
      case when a.id is not null then 'answered'
           when st.ends_at is null then 'ready'
           when st.ends_at <= now() then 'timed_out'
           else 'open' end as status
    from public.questions q
    left join public.question_starts st on st.question_id = q.id and st.player_id = p_player
    left join public.submissions s
      on s.question_id = q.id and s.player_id = p_player and s.answer_id is not null
    left join public.accepted_answers a on a.id = s.answer_id
    where q.play_date = p_date
  )
  -- Reached: every finished question, then the first unfinished one.
  select d.*, count(*) filter (where d.status in ('ready', 'open'))
                over (order by d.position) <= 1
  from day d
$$;

create or replace function public.get_today() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_player uuid := auth.uid();
  v_today  date := (now() at time zone 'America/Toronto')::date;
  v_iso    constant text := 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"';
  v_result jsonb;
begin
  if v_player is null then
    raise sqlstate 'PT401' using message = 'NOT_SIGNED_IN';
  end if;

  select jsonb_build_object(
    'challenge_date', v_today,
    'server_time', to_char(now() at time zone 'UTC', v_iso),
    'next_challenge_at',
      to_char(((v_today + 1)::timestamp at time zone 'America/Toronto') at time zone 'UTC', v_iso),
    'questions', jsonb_agg(jsonb_build_object(
      'id', d.id,
      'position', d.position,
      'status', d.status,
      'prompt', case when d.status <> 'ready' then d.prompt end,
      'time_limit_seconds', d.time_limit_seconds,
      'ends_at', case when d.status = 'open' then to_char(d.ends_at at time zone 'UTC', v_iso) end,
      'result', case when d.status = 'answered' then jsonb_build_object(
        'answer', d.answer, 'points', d.points, 'tier', public.tier_for(d.points)) end
    ) order by d.position) filter (where d.reached),
    'total_questions', count(*),
    'total_points', coalesce(sum(d.points), 0),
    'max_points', count(*) * 100,
    'completed', bool_and(d.status in ('answered', 'timed_out'))
  ) into v_result
  from public.player_day(v_player, v_today) d
  having count(*) > 0;

  if v_result is null then
    raise sqlstate 'PT404' using message = 'NO_CHALLENGE';
  end if;
  return v_result;
end $$;

-- Checks shared by start_question and submit_answer. Returns the question's status.
create function public.check_question(p_player uuid, p_question_id uuid) returns text
language plpgsql set search_path = ''
as $$
declare
  v_today     date := (now() at time zone 'America/Toronto')::date;
  v_play_date date;
  v_status    text;
begin
  if p_player is null then
    raise sqlstate 'PT401' using message = 'NOT_SIGNED_IN';
  end if;

  select play_date into v_play_date from public.questions where id = p_question_id;
  if v_play_date < v_today then
    raise sqlstate 'PT409' using message = 'DAY_CLOSED';
  end if;

  -- One request at a time per player, so parallel requests cannot dodge the checks.
  perform pg_advisory_xact_lock(hashtextextended(p_player::text, 0));

  -- Unknown, future and not-yet-reached questions all look the same to the player.
  select d.status into v_status from public.player_day(p_player, v_today) d
  where d.id = p_question_id and d.reached;
  if v_status is null then
    raise sqlstate 'PT404' using message = 'QUESTION_NOT_FOUND';
  end if;
  return v_status;
end $$;

-- Reveals the prompt and starts the clock. Calling it again changes nothing.
create function public.start_question(p_question_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_player uuid := auth.uid();
begin
  if public.check_question(v_player, p_question_id) = 'ready' then
    insert into public.question_starts (player_id, question_id, ends_at)
    select v_player, id, now() + make_interval(secs => time_limit_seconds)
    from public.questions where id = p_question_id;
  end if;
  return public.get_today();
end $$;

create or replace function public.submit_answer(p_question_id uuid, p_answer text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player    uuid := auth.uid();
  v_guess     text := btrim(coalesce(p_answer, ''));
  v_status    text := public.check_question(v_player, p_question_id);
  v_answer_id uuid;
begin
  if v_status = 'ready' then
    raise sqlstate 'PT409' using message = 'QUESTION_NOT_STARTED';
  elsif v_status = 'answered' then
    raise sqlstate 'PT409' using message = 'QUESTION_CLOSED';
  elsif v_status = 'timed_out' then
    return jsonb_build_object('outcome', 'timed_out', 'today', public.get_today());
  end if;

  if length(v_guess) > 80 or public.normalize_answer(v_guess) = '' then
    raise sqlstate 'PT400' using message = 'INVALID_ANSWER';
  end if;

  -- Proposed limit: 20 wrong answers in any 60 seconds.
  if (select count(*) from public.submissions
      where player_id = v_player and answer_id is null
        and created_at > now() - interval '60 seconds') >= 20 then
    raise sqlstate 'PT429' using message = 'RATE_LIMITED';
  end if;

  select answer_id into v_answer_id from public.answer_aliases
  where question_id = p_question_id and alias_key = public.normalize_answer(v_guess);

  insert into public.submissions (player_id, question_id, guess, answer_id)
  values (v_player, p_question_id, v_guess, v_answer_id);

  return jsonb_build_object(
    'outcome', case when v_answer_id is null then 'incorrect' else 'correct' end,
    'today', public.get_today());
end $$;

revoke execute on function
  public.player_day(uuid, date), public.check_question(uuid, uuid),
  public.get_today(), public.start_question(uuid), public.submit_answer(uuid, text)
from public, anon, authenticated;

grant execute on function
  public.get_today(), public.start_question(uuid), public.submit_answer(uuid, text)
to authenticated;
