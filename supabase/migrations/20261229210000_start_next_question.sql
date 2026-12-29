-- MacKrillion: ranked players start each next question themselves.
-- Run after 20261225230000_username_filter_v2.sql, and BEFORE the frontend with the ranked
-- "Next question" button goes live. Safe to run while games are being played: it changes no
-- questions, answers, scores or finished dives. A question that is open keeps its deadline.
--
-- After questions 1 to 6 a dive now waits, with no clock running, until start_next_question.
-- A waiting dive has current_question_started_at = null, current_question_index = the question to
-- start, and current_question_deadline = when the wait ends. That is midnight in Toronto after the
-- game's day, or 30 minutes after the last question ended if that is later. When it passes, the
-- unanswered questions score 0 and the dive counts for the day it began.
--
-- game_settings.transition_seconds is no longer used.

begin;
set local lock_timeout = '10s';  -- give up instead of holding up players; nothing changes, run it again

do $$ begin
  if to_regprocedure('private.suggest_answer(uuid, text)') is null then
    raise exception 'Run 20261225070000_did_you_mean.sql first, then this file.';
  end if;
  if to_regprocedure('public.start_next_question(uuid, int)') is not null then
    raise exception 'This file has already been run. Nothing was changed.';
  end if;
end $$;

-- 1. Let an active dive have no open question ---------------------------------------------

do $$
declare v_name text;
begin
  for v_name in select conname from pg_constraint
                where conrelid = 'public.dive_attempts'::regclass and contype = 'c'
                  and pg_get_constraintdef(oid) like '%current_question_started_at%' loop
    execute format('alter table public.dive_attempts drop constraint %I', v_name);
  end loop;
end $$;

alter table public.dive_attempts add constraint dive_attempts_question_state check (
  case when status = 'active'
    then current_question_index is not null and current_question_deadline is not null
         and (current_question_started_at is not null or current_question_index > 0)
    else num_nonnulls(current_question_index, current_question_started_at, current_question_deadline) = 0
  end);

-- 2. Waiting, opening and closing ------------------------------------------------------------

-- Records the result of the current question, then waits for the player or ends the dive.
-- The caller must hold the row lock.
create or replace function private.finish_question(
  d public.dive_attempts, p_at timestamptz, p_answer_id uuid, p_tier text, p_depth int
) returns public.dive_attempts
language plpgsql set search_path = ''
as $$
begin
  insert into public.dive_responses
    (dive_id, question_index, question_id, accepted_answer_id, rarity_tier, depth_awarded, timed_out, answered_at)
  select d.id, d.current_question_index, question_id, p_answer_id, p_tier, p_depth, p_answer_id is null, p_at
  from public.daily_game_questions
  where daily_game_id = d.daily_game_id and question_index = d.current_question_index;

  if d.current_question_index = 6 then
    update public.dive_attempts set
      total_depth = total_depth + p_depth, status = 'completed', completed_at = p_at, wrong_guesses = 0,
      current_question_index = null, current_question_started_at = null, current_question_deadline = null
    where id = d.id returning * into d;
  else
    update public.dive_attempts set
      total_depth = total_depth + p_depth, wrong_guesses = 0,
      current_question_index = current_question_index + 1,
      current_question_started_at = null,
      current_question_deadline = greatest(
        p_at + interval '30 minutes',
        (select private.midnight(g.game_date + 1) from public.daily_games g where g.id = d.daily_game_id))
    where id = d.id returning * into d;
  end if;
  return d;
end $$;

-- Reveals the waiting question and starts its clock. The caller must hold the row lock.
create function private.open_question(d public.dive_attempts) returns public.dive_attempts
language plpgsql set search_path = ''
as $$
begin
  update public.dive_attempts set
    current_question_started_at = private.clock(),
    current_question_deadline = private.clock()
      + make_interval(secs => (select question_seconds from public.game_settings))
  where id = d.id returning * into d;
  return d;
end $$;

-- Ends a dive that waited too long: every question left scores 0. The caller must hold the row lock.
create function private.close_waiting_dive(d public.dive_attempts) returns public.dive_attempts
language plpgsql set search_path = ''
as $$
begin
  insert into public.dive_responses (dive_id, question_index, question_id, depth_awarded, timed_out, answered_at)
  select d.id, question_index, question_id, 0, true, d.current_question_deadline
  from public.daily_game_questions
  where daily_game_id = d.daily_game_id and question_index >= d.current_question_index;

  update public.dive_attempts set
    status = 'completed', completed_at = d.current_question_deadline, wrong_guesses = 0,
    current_question_index = null, current_question_started_at = null, current_question_deadline = null
  where id = d.id returning * into d;
  return d;
end $$;

-- Brings a dive up to date: times out the open question once its deadline has passed, and closes
-- the dive once its wait has ended. The caller must hold the row lock.
create or replace function private.settle(d public.dive_attempts) returns public.dive_attempts
language plpgsql set search_path = ''
as $$
begin
  while d.status = 'active' and d.current_question_deadline <= private.clock() loop
    if d.current_question_started_at is null then
      d := private.close_waiting_dive(d);
    else
      d := private.finish_question(d, d.current_question_deadline, null, null, 0);
    end if;
  end loop;
  return d;
end $$;

-- 3. What the player may see: a waiting question's number, but not its category or prompt -----------

create or replace function private.dive_state(p_dive_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'diveId', d.id,
    'gameNumber', g.game_number,
    'gameDate', g.game_date,
    'status', d.status,
    'totalDepth', d.total_depth,
    'questionCount', 7,
    'startedAt', private.iso(d.started_at),
    'completedAt', private.iso(d.completed_at),
    'serverTime', private.iso(private.clock()),
    'currentQuestion', (
      select jsonb_build_object(
        'questionIndex', gq.question_index, 'category', q.category, 'prompt', q.prompt,
        'startsAt', private.iso(d.current_question_started_at),
        'deadline', private.iso(d.current_question_deadline))
      from public.daily_game_questions gq join public.questions q on q.id = gq.question_id
      where gq.daily_game_id = d.daily_game_id and gq.question_index = d.current_question_index
        and d.current_question_started_at is not null),
    'nextQuestionIndex', case when d.current_question_started_at is null then d.current_question_index end,
    'waitingUntil', case when d.current_question_started_at is null then private.iso(d.current_question_deadline) end,
    'responses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'questionIndex', r.question_index, 'category', q.category, 'prompt', q.prompt,
        'timedOut', r.timed_out, 'answer', a.display_answer, 'rarityTier', r.rarity_tier,
        'rarityLabel', t.label, 'depthAwarded', r.depth_awarded, 'answeredAt', private.iso(r.answered_at)
      ) order by r.question_index)
      from public.dive_responses r
      join public.questions q on q.id = r.question_id
      left join public.accepted_answers a on a.id = r.accepted_answer_id
      left join public.rarity_tiers t on t.tier = r.rarity_tier
      where r.dive_id = d.id), '[]'))
  from public.dive_attempts d join public.daily_games g on g.id = d.daily_game_id
  where d.id = p_dive_id
$$;

-- 4. API ------------------------------------------------------------------------------------------

-- Repeated calls for a question that is already open return it with the same deadline, so double
-- taps, retries and second tabs cannot restart the clock.
create function public.start_next_question(p_dive_id uuid, p_question_index int) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_player uuid := auth.uid(); d public.dive_attempts;
begin
  if v_player is null then return private.unauthorized(); end if;
  d := private.lock_dive(v_player, p_dive_id);
  if d.id is null then return private.fail('DIVE_NOT_FOUND', 'That dive does not exist.'); end if;
  if d.status = 'completed' then
    return private.fail('ALREADY_COMPLETED', 'This dive is finished.');
  elsif p_question_index is distinct from d.current_question_index then
    return private.fail('INVALID_QUESTION_INDEX', 'That is not the next question.');
  end if;
  if d.current_question_started_at is null then d := private.open_question(d); end if;
  return private.ok(private.dive_state(d.id));
end $$;

-- As before, except that it also opens a waiting question.
create or replace function public.start_daily_dive() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player uuid := auth.uid(); v_now timestamptz := private.clock();
  v_game uuid; d public.dive_attempts; s public.game_settings;
begin
  if v_player is null then return private.unauthorized(); end if;
  -- Locking the profile makes double taps and second tabs wait their turn.
  perform 1 from public.profiles where id = v_player for update;
  if not found then return private.fail('PROFILE_NOT_FOUND', 'Create a profile first.'); end if;

  select * into d from public.dive_attempts where player_id = v_player and status = 'active'
  order by started_at limit 1 for update;
  if found then
    d := private.settle(d);
    if d.status = 'active' then
      -- The frontend from before start_next_question moves on by calling this function.
      if d.current_question_started_at is null then d := private.open_question(d); end if;
      return private.ok(private.dive_state(d.id));
    end if;
  end if;

  select id into v_game from public.daily_games where game_date = private.today() and status = 'published';
  if not found then return private.fail('NO_DAILY_GAME', 'There is no game today.'); end if;

  select * into s from public.game_settings;
  insert into public.dive_attempts
    (player_id, daily_game_id, started_at, current_question_started_at, current_question_deadline)
  values (v_player, v_game, v_now, v_now + make_interval(secs => s.intro_seconds),
          v_now + make_interval(secs => s.intro_seconds + s.question_seconds))
  on conflict (player_id, daily_game_id) do nothing returning * into d;
  if not found then
    return private.fail('ALREADY_COMPLETED', 'You have already finished today''s dive.');
  end if;
  return private.ok(private.dive_state(d.id));
end $$;

-- As before, except that it refuses a question whose clock has not started.
create or replace function public.submit_answer(p_dive_id uuid, p_question_index int, p_answer text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player uuid := auth.uid(); v_key text := private.normalize_answer(coalesce(p_answer, ''));
  d public.dive_attempts; a record; v_suggestion text;
begin
  if v_player is null then return private.unauthorized(); end if;
  d := private.lock_dive(v_player, p_dive_id);
  if d.id is null then return private.fail('DIVE_NOT_FOUND', 'That dive does not exist.'); end if;

  if exists (select 1 from public.dive_responses
             where dive_id = d.id and question_index = p_question_index and timed_out) then
    return private.fail('QUESTION_EXPIRED', 'Time ran out on that question.');
  elsif d.status = 'completed' then
    return private.fail('ALREADY_COMPLETED', 'This dive is finished.');
  elsif p_question_index is distinct from d.current_question_index then
    return private.fail('INVALID_QUESTION_INDEX', 'That is not the current question.');
  elsif d.current_question_started_at is null then
    return private.fail('QUESTION_NOT_STARTED', 'Start the next question first.');
  elsif v_key = '' or length(p_answer) > 120 then
    return private.fail('INVALID_ANSWER', 'Enter an answer of up to 120 characters.');
  elsif d.wrong_guesses >= (select guesses_per_question from public.game_settings) then
    return private.fail('RATE_LIMITED', 'Too many guesses on this question.');
  end if;

  select aa.id, aa.display_answer, t.tier, t.label, coalesce(aa.depth_awarded, t.depth) as depth into a
  from public.daily_game_questions gq
  join public.accepted_answers aa on aa.id = private.match_answer(gq.question_id, p_answer)
  join public.rarity_tiers t on t.tier = aa.rarity_tier
  where gq.daily_game_id = d.daily_game_id and gq.question_index = d.current_question_index;

  if not found then
    update public.dive_attempts set wrong_guesses = wrong_guesses + 1 where id = d.id;
    -- No offer after the last allowed guess, because there is no guess left to say yes with.
    if d.wrong_guesses + 1 < (select guesses_per_question from public.game_settings) then
      select private.suggest_answer(gq.question_id, p_answer) into v_suggestion
      from public.daily_game_questions gq
      where gq.daily_game_id = d.daily_game_id and gq.question_index = d.current_question_index;
    end if;
    return private.ok(jsonb_build_object('correct', false, 'answer', null, 'rarityTier', null,
      'rarityLabel', null, 'depthAwarded', 0, 'suggestion', v_suggestion, 'dive', private.dive_state(d.id)));
  end if;

  perform private.finish_question(d, private.clock(), a.id, a.tier, a.depth);
  return private.ok(jsonb_build_object('correct', true, 'answer', a.display_answer, 'rarityTier', a.tier,
    'rarityLabel', a.label, 'depthAwarded', a.depth, 'suggestion', null, 'dive', private.dive_state(d.id)));
end $$;

revoke execute on function private.open_question(public.dive_attempts),
  private.close_waiting_dive(public.dive_attempts) from public, anon, authenticated;
revoke execute on function public.start_next_question(uuid, int) from public, anon;
grant execute on function public.start_next_question(uuid, int) to authenticated;

commit;

notify pgrst, 'reload schema';

-- 5. A quick look that it worked -------------------------------------------------------------------

select has_function_privilege('authenticated', 'public.start_next_question(uuid, int)', 'execute')
   and not has_function_privilege('anon', 'public.start_next_question(uuid, int)', 'execute') as "Should be true";
