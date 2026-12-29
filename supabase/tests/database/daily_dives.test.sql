-- Run with: supabase test db
-- Everything happens in one transaction that is rolled back. The clock is replaced,
-- so days, weeks and daylight saving changes can be tested without waiting.
begin;
create extension if not exists pgtap;
select no_plan();

delete from public.dive_attempts;
delete from public.daily_games;
delete from public.profiles;

create or replace function private.clock() returns timestamptz
language sql stable set search_path = '' as $$ select current_setting('test.now')::timestamptz $$;

create function pg_temp.at(t text) returns void language sql as $$ select set_config('test.now', t, true) $$;
create function pg_temp.skip(seconds numeric) returns void language sql as
  $$ select set_config('test.now', (private.clock() + make_interval(secs => seconds::float8))::text, true) $$;
create function pg_temp.uid(n int) returns uuid language sql as
  $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- Calls the API the way a browser does: as "authenticated", with a player's token.
create function pg_temp.api(n int, call text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claims', case when n is null then '{}' else json_build_object('sub', pg_temp.uid(n))::text end, true);
  set local role authenticated;
  execute 'select public.' || call into r;
  reset role;
  return r;
end $$;
create function pg_temp.code(n int, call text) returns text language sql as $$ select pg_temp.api(n, call) #>> '{error,code}' $$;
create function pg_temp.dive(n int) returns text language sql as
  $$ select quote_literal(id) from public.dive_attempts where player_id = pg_temp.uid(n) order by started_at desc limit 1 $$;
create function pg_temp.answer(n int, i int, a text) returns jsonb language sql as
  $$ select pg_temp.api(n, format('submit_answer(%s, %s, %L)', pg_temp.dive(n), i, a)) $$;
create function pg_temp.next(n int, i int) returns jsonb language sql as
  $$ select pg_temp.api(n, format('start_next_question(%s, %L)', pg_temp.dive(n), i)) $$;
-- Plays a whole dive with one answer per character: c, u, r, v, d, o, or - to let time run out.
create function pg_temp.play(n int, answers text) returns void language plpgsql as $$
declare i int; r jsonb;
begin
  r := pg_temp.api(n, 'start_daily_dive()');
  if r -> 'data' = 'null' then raise exception 'could not start: %', r; end if;
  for i in 0..6 loop
    if i > 0 then
      r := pg_temp.next(n, i);
      if r -> 'data' = 'null' then raise exception 'question % did not open: %', i, r; end if;
    end if;
    if substr(answers, i + 1, 1) = '-' then perform pg_temp.skip(30);
    else
      perform pg_temp.skip(5);
      r := pg_temp.answer(n, i, substr(answers, i + 1, 1));
      if r #>> '{data,correct}' is distinct from 'true' then raise exception 'answer % failed: %', i, r; end if;
    end if;
  end loop;
end $$;

create function pg_temp.sample_questions() returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('prompt', 'Prompt ' || n, 'category', 'Test', 'answers', jsonb_build_array(
    '{"answer":"McMaster University Student Centre","tier":"common","aliases":["MUSC","Student Centre","musc"]}'::jsonb,
    '{"answer":"C","tier":"common"}'::jsonb, '{"answer":"U","tier":"uncommon"}'::jsonb, '{"answer":"R","tier":"rare"}'::jsonb,
    '{"answer":"V","tier":"very_rare"}'::jsonb, '{"answer":"D","tier":"deep_cut"}'::jsonb,
    '{"answer":"O","tier":"one_in_a_mackrillion"}'::jsonb))) from generate_series(0, 6) n $$;

insert into auth.users (id) select pg_temp.uid(n) from generate_series(1, 80) n;

-- Daily game creation ------------------------------------------------------------------
select pg_temp.at('2027-03-08 12:00 America/Toronto');  -- a Monday
select is(pg_temp.code(1, 'get_daily_status()'), 'NO_DAILY_GAME', 'no game scheduled');
select lives_ok($$ select private.add_daily_game(d::date, pg_temp.sample_questions(), true)
  from generate_series('2027-03-08'::date, '2027-03-16', '1 day') d where d <> '2027-03-12' $$, 'seven-question games publish');
select throws_like($$ select private.add_daily_game('2027-04-01', pg_temp.sample_questions() - 0, true) $$,
  '%needs 7 questions%', 'six questions cannot be published');
select throws_ok($$ select private.add_daily_game('2027-03-08', pg_temp.sample_questions()) $$, '23505', null, 'one game per date');
select lives_ok($$ select private.add_daily_game('2027-03-12', pg_temp.sample_questions()) $$, 'drafts are allowed');

-- Profiles --------------------------------------------------------------------------------
select is(pg_temp.api(1, 'initialize_player()') -> 'data', jsonb_build_object('playerId', pg_temp.uid(1), 'profile', null), 'a new player has no profile');
select is(pg_temp.code(999, 'initialize_player()'), 'UNAUTHORIZED', 'a deleted account is refused');
select is(pg_temp.code(null, 'get_profile()'), 'UNAUTHORIZED', 'no player is refused');
select is(pg_temp.code(1, 'get_profile()'), 'PROFILE_NOT_FOUND', 'profile missing');
select is(pg_temp.code(1, 'start_daily_dive()'), 'PROFILE_NOT_FOUND', 'a profile is needed to dive');
select is(pg_temp.api(1, $$create_profile('Marauder_1', 'Engineering')$$) #>> '{data,username}', 'Marauder_1', 'profile created');
select is(pg_temp.code(1, $$create_profile('Another', null)$$), 'PROFILE_EXISTS', 'one profile per player');
select is(pg_temp.code(2, $$create_profile('mARAUDER_1', null)$$), 'USERNAME_TAKEN', 'usernames ignore capitals');
select is(pg_temp.code(2, format('create_profile(%L, null)', u)), 'INVALID_USERNAME', 'rejects ' || coalesce(u, 'null'))
  from unnest(array[null, '', 'ab', 'seventeen_letters', 'has space', 'dash-ed', 'émile', E'abc\n', 'admin', 'Adm1n', 'a_d_m_i_n', 'admin42', 'xX_sh1t_Xx', 'MacKrillionHQ']) u;
select is(pg_temp.api(n, format('create_profile(%L, %L)', u, f)) #>> '{data,username}', u, 'accepts ' || u)
  from (values (2, 'Badminton', 'Prefer not to say'), (3, 'therapist', 'Science'), (4, 'abc', null), (5, 'sixteen_letters_', 'Other')) x(n, u, f);
select is(pg_temp.code(6, $$create_profile('Player6', 'Wizardry')$$), 'INVALID_FACULTY', 'unknown faculty');
select is(pg_temp.api(4, $$update_profile('abc', 'Business')$$) #>> '{data,faculty}', 'Business', 'faculty can change');
select is(pg_temp.api(4, $$update_profile('abcd', 'Business')$$) #>> '{data,username}', 'abcd', 'first username change is allowed');
select is(pg_temp.code(4, $$update_profile('abcde', 'Business')$$), 'RATE_LIMITED', 'second change is too soon');
select is(pg_temp.api(4, $$update_profile('abcd', null)$$) #>> '{error}', null, 'faculty can still change');
select is(pg_temp.code(3, $$update_profile('ABCD', null)$$), 'USERNAME_TAKEN', 'cannot change to a taken name');

-- Playing ------------------------------------------------------------------------------------
select is(pg_temp.api(1, 'get_daily_status()') #>> '{data,diveStatus}', 'not_started', 'not started');
create temp table r as select pg_temp.api(1, 'start_daily_dive()') -> 'data' as d;
select is(d #>> '{currentQuestion,startsAt}', '2027-03-08T17:00:02.000Z', 'intro before the first question') from r;
select is(d #>> '{currentQuestion,deadline}', '2027-03-08T17:00:27.000Z', '25 seconds after the intro') from r;
select is(jsonb_path_query_array(d, '$.**.prompt'), '["Prompt 0"]', 'only the current prompt is sent') from r;
select pg_temp.skip(10);
select is(pg_temp.api(1, 'start_daily_dive()') #>> '{data,currentQuestion,deadline}', '2027-03-08T17:00:27.000Z', 'starting again keeps the deadline');
select is(pg_temp.api(1, 'get_daily_status()') #>> '{data,dive,currentQuestion,deadline}', '2027-03-08T17:00:27.000Z', 'refreshing keeps the deadline');
select is(pg_temp.answer(1, 0, 'CN Tower') #>> '{data,correct}', 'false', 'wrong answer');
select is(pg_temp.answer(1, 0, 'CN Tower') #>> '{data,dive,currentQuestion,deadline}', '2027-03-08T17:00:27.000Z', 'a wrong answer keeps the deadline');
select is(pg_temp.code(1, format('submit_answer(%s, 0, %L)', pg_temp.dive(1), a)), 'INVALID_ANSWER', 'malformed answer')
  from unnest(array['', '  ', '!?', repeat('a', 121)]) a;
select is(pg_temp.code(1, format('submit_answer(%s, 1, %L)', pg_temp.dive(1), 'musc')), 'INVALID_QUESTION_INDEX', 'cannot skip ahead');
select is(pg_temp.code(2, format('submit_answer(%s, 0, %L)', pg_temp.dive(1), 'musc')), 'DIVE_NOT_FOUND', 'cannot answer for someone else');
select is(pg_temp.code(2, format('get_dive_results(%s)', pg_temp.dive(1))), 'DIVE_NOT_FOUND', 'cannot read someone else''s dive');
select is(pg_temp.code(1, format('get_dive_results(%s)', pg_temp.dive(1))), 'DIVE_NOT_COMPLETED', 'no results yet');
select is(pg_temp.api(1, format('timeout_question(%s, 0)', pg_temp.dive(1))) #>> '{data,timedOut}', 'false', 'timing out early does nothing');
select is(pg_temp.code(1, format('timeout_question(%s, 3)', pg_temp.dive(1))), 'INVALID_QUESTION_INDEX', 'cannot time out a later question');
truncate r; insert into r select pg_temp.answer(1, 0, '  the MUSC! ') -> 'data';
select is(d - 'dive', '{"correct":true,"answer":"McMaster University Student Centre","rarityTier":"common","rarityLabel":"Common","depthAwarded":100,"suggestion":null}', 'an alias scores its official answer') from r;
select is(d #> '{dive,currentQuestion}', 'null', 'no question is open while waiting') from r;
select is(d #>> '{dive,nextQuestionIndex}', '1', 'the next question is waiting') from r;
select is(d #>> '{dive,status}', 'active', 'a waiting dive is still active') from r;
select is(d #>> '{dive,waitingUntil}', '2027-03-09T05:00:00.000Z', 'it waits until midnight in Toronto') from r;
select ok(d::text !~ 'Prompt 1', 'the waiting prompt is not sent') from r;
select is(pg_temp.code(1, format('submit_answer(%s, 1, %L)', pg_temp.dive(1), 'o')), 'QUESTION_NOT_STARTED', 'no answers before the clock starts');
select is(pg_temp.api(1, format('timeout_question(%s, 1)', pg_temp.dive(1))) #>> '{data,timedOut}', 'false', 'a waiting question cannot time out');
select is(pg_temp.code(1, format('submit_answer(%s, 0, %L)', pg_temp.dive(1), 'o')), 'INVALID_QUESTION_INDEX', 'a question scores once');
select pg_temp.skip(7200);
select is(pg_temp.api(1, 'get_daily_status()') #>> '{data,dive,nextQuestionIndex}', '1', 'refreshing two hours later leaves it waiting');
select is(pg_temp.api(1, 'get_daily_status()') #> '{data,dive,currentQuestion}', 'null', 'and does not open it');
select is(pg_temp.next(1, 2) #>> '{error,code}', 'INVALID_QUESTION_INDEX', 'cannot open a later question');
select is(pg_temp.next(1, 0) #>> '{error,code}', 'INVALID_QUESTION_INDEX', 'cannot reopen a finished question');
select is(pg_temp.next(1, null) #>> '{error,code}', 'INVALID_QUESTION_INDEX', 'a question number is needed');
select is(pg_temp.code(2, format('start_next_question(%s, 1)', pg_temp.dive(1))), 'DIVE_NOT_FOUND', 'cannot open someone else''s question');
select is(pg_temp.code(null, format('start_next_question(%s, 1)', pg_temp.dive(1))), 'UNAUTHORIZED', 'a session is needed');
truncate r; insert into r select pg_temp.next(1, 1) -> 'data';
select is(d #>> '{currentQuestion,prompt}', 'Prompt 1', 'starting reveals the question') from r;
select is(d #>> '{currentQuestion,deadline}', '2027-03-08T19:00:35.000Z', 'with a fresh 25 seconds') from r;
select is(d #> '{nextQuestionIndex}', 'null', 'nothing is waiting while a question is open') from r;
select is(d #> '{waitingUntil}', 'null', 'and no wait limit applies') from r;
select pg_temp.skip(10);
select is(pg_temp.next(1, 1) #>> '{data,currentQuestion,deadline}', '2027-03-08T19:00:35.000Z', 'a second tap keeps the deadline');
select is(pg_temp.api(1, 'start_daily_dive()') #>> '{data,currentQuestion,deadline}', '2027-03-08T19:00:35.000Z', 'and so does starting again');
select pg_temp.skip(14.999);
select is(pg_temp.api(1, format('timeout_question(%s, 1)', pg_temp.dive(1))) #>> '{data,timedOut}', 'false', 'one millisecond left');
select pg_temp.skip(0.001);
select is(pg_temp.code(1, format('submit_answer(%s, 1, %L)', pg_temp.dive(1), 'o')), 'QUESTION_EXPIRED', 'late answer refused at the deadline');
truncate r; insert into r select pg_temp.api(1, format('timeout_question(%s, 1)', pg_temp.dive(1))) -> 'data';
select is(d #>> '{timedOut}', 'true', 'timed out') from r;
select is(d #>> '{dive,totalDepth}', '100', 'a timeout adds nothing and removes nothing') from r;
select is(d #>> '{dive,nextQuestionIndex}', '2', 'waits after a timeout too') from r;
select is(pg_temp.api(1, 'start_daily_dive()') #>> '{data,currentQuestion,prompt}', 'Prompt 2', 'the earlier frontend moves on with start_daily_dive');
select pg_temp.answer(1, 2, 'wrong ' || g) from generate_series(1, 30) g;
select is(pg_temp.code(1, format('submit_answer(%s, 2, %L)', pg_temp.dive(1), 'o')), 'RATE_LIMITED', 'guess limit');
select pg_temp.skip(3600);
truncate r; insert into r select pg_temp.api(1, 'get_daily_status()') -> 'data';
select is(d #>> '{dive,nextQuestionIndex}', '3', 'an open question times out while the player is away, then the dive waits') from r;
select pg_temp.next(1, i), pg_temp.skip(30) from generate_series(3, 6) i;
truncate r; insert into r select pg_temp.api(1, 'get_daily_status()') -> 'data';
select is(d ->> 'diveStatus', 'completed', 'question seven ends the dive without another wait') from r;
select is(d #> '{dive,nextQuestionIndex}', 'null', 'nothing waits after question seven') from r;
select is(pg_temp.next(1, 6) #>> '{error,code}', 'ALREADY_COMPLETED', 'a finished dive cannot continue');
select is(jsonb_array_length(d #> '{dive,responses}'), 7, 'seven responses') from r;
select is(pg_temp.code(1, 'start_daily_dive()'), 'ALREADY_COMPLETED', 'one dive a day');
select is(pg_temp.code(1, format('submit_answer(%s, 0, %L)', pg_temp.dive(1), 'o')), 'ALREADY_COMPLETED', 'a finished dive is closed');
select throws_ok($$ insert into public.dive_attempts (player_id, daily_game_id, started_at, current_question_started_at, current_question_deadline)
  select player_id, daily_game_id, now(), now(), now() from public.dive_attempts limit 1 $$, '23505', null, 'the database refuses a second attempt');

-- Rankings on 8 March: player 1 has 100 ----------------------------------------------------------
truncate r; insert into r select pg_temp.api(1, format('get_dive_results(%s)', pg_temp.dive(1))) -> 'data';
select is(d ->> 'percentBeaten', null, 'nobody else to beat') from r;
select is((d ->> 'rank') || '/' || (d ->> 'totalPlayers'), '1/1', 'single player') from r;
select is(d ->> 'isPersonalBest', 'true', 'the first dive with depth is a personal best') from r;
select pg_temp.play(2, 'ooooooo'); select pg_temp.play(3, 'curvd--'); select pg_temp.play(4, 'curvd--'); select pg_temp.play(5, '-------');
truncate r; insert into r select pg_temp.api(3, 'get_daily_leaderboard()') -> 'data';
select is(jsonb_path_query_array(d, '$.entries[*].rank'), '[1, 2, 2, 4, 5]', 'ties share a rank') from r;
select is(jsonb_path_query_array(d, '$.entries[*].depth'), '[7000, 2300, 2300, 100, 0]', 'depths by tier') from r;
select is(d #> '{you}', '{"rank":2,"username":"therapist","faculty":"Science","depth":2300,"completedDives":1,"percentBeaten":50.0}', 'your ranking; ties are not beaten') from r;
select is(d #>> '{entries,0,faculty}', null, 'Prefer not to say is not shown') from r;
select is(d ->> 'totalPlayers', '5', 'total players') from r;
select ok(d::text !~ '[0-9a-f]{8}-[0-9a-f]{4}-', 'no player ids in the leaderboard') from r;
select is(d ->> 'resetsAt', '2027-03-09T05:00:00.000Z', 'daily reset at midnight') from r;
select is(pg_temp.api(6, 'get_daily_leaderboard()') #> '{data,you}', 'null', 'not ranked before diving');
select is(pg_temp.api(2, 'get_daily_leaderboard()') #>> '{data,you,percentBeaten}', '100.0', 'first beats everyone');
select is(pg_temp.api(5, 'get_daily_leaderboard()') #>> '{data,you,percentBeaten}', '0.0', 'last beats nobody');

select is(pg_temp.api(1, 'get_faculty_leaderboard()') #> '{data,entries}', '[]', 'faculties need five players');
select pg_temp.api(n, format('create_profile(%L, %L)', 'player_' || n, case when n < 16 then 'Humanities' else 'Prefer not to say' end)) from generate_series(11, 80) n;
select pg_temp.at('2027-03-08 13:30 America/Toronto');
insert into public.dive_attempts (player_id, daily_game_id, started_at, status, total_depth, completed_at, current_question_index)
  select pg_temp.uid(n), g.id, private.clock(), 'completed', case when n < 16 then n * 100 else 50 end, private.clock(), null
  from generate_series(11, 80) n, public.daily_games g where g.game_date = '2027-03-08';
select is(pg_temp.api(1, 'get_faculty_leaderboard()') #> '{data,entries}', '[{"rank":1,"faculty":"Humanities","averageDepth":1300,"participants":5}]', 'faculty average; hidden and small faculties excluded');
update public.profiles set faculty = 'Business' where id in (select pg_temp.uid(n) from generate_series(16, 20) n);
select is(pg_temp.api(1, 'get_faculty_leaderboard()') #> '{data}', '{"minimumParticipants":5,"entries":[{"rank":1,"faculty":"Humanities","averageDepth":1300,"participants":5},{"rank":2,"faculty":"Business","averageDepth":50,"participants":5}]}', 'faculties are ranked, with no reset time');
update public.profiles set faculty = 'Prefer not to say' where id in (select pg_temp.uid(n) from generate_series(16, 20) n);
select is(jsonb_array_length(pg_temp.api(5, 'get_daily_leaderboard()') #> '{data,entries}'), 50, 'top 50 only');
select is(pg_temp.api(5, 'get_daily_leaderboard()') #>> '{data,you,rank}', '75', 'your rank outside the top 50');

-- Days, weeks, streaks and daylight saving ----------------------------------------------------------
select pg_temp.at('2027-03-08 23:59:30 America/Toronto');
select pg_temp.api(6, $$create_profile('NightOwl', 'Other')$$); select pg_temp.api(6, 'start_daily_dive()');
select pg_temp.skip(20); select pg_temp.answer(6, 0, 'o'); select pg_temp.skip(20);
select is(pg_temp.api(6, 'get_daily_status()') #>> '{data,gameDate}', '2027-03-08', 'a dive continues past midnight');
select is(pg_temp.api(6, 'start_daily_dive()') #>> '{data,gameDate}', '2027-03-08', 'and must be finished first');
select is(pg_temp.api(1, 'get_daily_leaderboard()') #> '{data,entries}', '[]', 'the new day starts empty');
select is(pg_temp.api(1, 'get_faculty_leaderboard()') #> '{data,entries}', '[{"rank":1,"faculty":"Humanities","averageDepth":1300,"participants":5}]', 'faculties do not reset at midnight');
select is(pg_temp.api(6, 'get_daily_status()') #>> '{data,dive,currentQuestion,deadline}', '2027-03-09T05:00:35.000Z', 'opened after midnight');
select pg_temp.skip(25);
select is(pg_temp.api(6, 'get_daily_status()') #>> '{data,dive,waitingUntil}', '2027-03-09T05:30:35.000Z', 'near midnight the wait is 30 minutes');
select pg_temp.skip(1799);
select is(pg_temp.api(6, 'get_daily_status()') #>> '{data,dive,nextQuestionIndex}', '2', 'still waiting a second before the limit');
select pg_temp.skip(1);
truncate r; insert into r select private.dive_state((select id from public.dive_attempts where player_id = pg_temp.uid(6)));
select is(pg_temp.next(6, 2) #>> '{error,code}', 'ALREADY_COMPLETED', 'too late at the limit');
select is((select jsonb_build_array(status, total_depth, private.iso(completed_at)) from public.dive_attempts where player_id = pg_temp.uid(6)),
  '["completed", 1000, "2027-03-09T05:30:35.000Z"]', 'the dive closed at the limit and kept its depth');
select is((select count(*) || '/' || count(*) filter (where timed_out and depth_awarded = 0) from public.dive_responses r2 join public.dive_attempts a on a.id = r2.dive_id
  where a.player_id = pg_temp.uid(6)), '7/6', 'the other six questions scored 0');
select is(pg_temp.api(6, 'start_daily_dive()') #>> '{data,gameDate}', '2027-03-09', 'then the new day opens');
select is((select total_depth::int from public.dive_attempts a join public.daily_games g on g.id = a.daily_game_id
  where player_id = pg_temp.uid(6) and game_date = '2027-03-08'), 1000, 'the late dive counts for the day it began');

select pg_temp.skip(30); select pg_temp.next(6, i), pg_temp.skip(30) from generate_series(1, 6) i;
select pg_temp.at('2027-03-09 09:00 America/Toronto'); select pg_temp.play(1, 'uuuuuuu');
select is(pg_temp.api(1, 'get_dive_history()') #> '{data,stats}', '{"currentStreak":2,"longestStreak":2,"personalBestDepth":1750,"averageDepth":925,"totalCompletedDives":2,"dailyRank":1,"dailyPercentBeaten":100.0,"latestDiveIsPersonalBest":true}', 'statistics');
select pg_temp.at('2027-03-10 09:00 America/Toronto');
select is(pg_temp.api(1, 'get_dive_history()') #>> '{data,stats,currentStreak}', '2', 'the streak survives until today ends');
select is(pg_temp.api(1, 'get_dive_history()') #> '{data,stats,dailyRank}', 'null', 'no rank before today''s dive');
select pg_temp.at('2027-03-11 09:00 America/Toronto');
select is(pg_temp.api(1, 'get_dive_history()') #>> '{data,stats,currentStreak}', '0', 'missing a day breaks the streak');
select pg_temp.play(1, 'ccccccc');
select is(pg_temp.api(1, 'get_dive_history()') #>> '{data,stats,latestDiveIsPersonalBest}', 'false', 'not a personal best');
savepoint faculty;
select pg_temp.play(11, 'ooooooo');  -- a second dive for a player with 1100: (6500 + 7000) / 6 dives
select is(pg_temp.api(1, 'get_faculty_leaderboard()') #> '{data,entries,0}', '{"rank":1,"faculty":"Humanities","averageDepth":2250,"participants":5}', 'averages every dive, and counts a returning player once');
rollback to savepoint faculty;
select pg_temp.at('2027-03-12 09:00 America/Toronto');
select is(pg_temp.code(1, 'start_daily_dive()'), 'NO_DAILY_GAME', 'a draft is not playable');
select is(pg_temp.api(1, 'get_faculty_leaderboard()') #>> '{data,entries,0,averageDepth}', '1300', 'faculties still show on a day without a game');
select pg_temp.at('2027-03-13 23:59:59 America/Toronto');
select is(pg_temp.api(1, 'get_dive_history()') #>> '{data,stats,currentStreak}', '1', 'a day without a game does not break the streak');
select pg_temp.play(1, 'ccccccc');
select is(pg_temp.api(1, 'get_daily_status()') #>> '{data,nextGameAt}', '2027-03-15T04:00:00.000Z', 'spring forward: the 14th is 23 hours long');
select is(private.midnight('2027-03-15') - private.midnight('2027-03-14'), interval '23 hours', 'spring forward');
select is(private.midnight('2027-11-08') - private.midnight('2027-11-07'), interval '25 hours', 'fall back');
select pg_temp.at('2027-03-14 03:30 America/Toronto'); select pg_temp.play(1, 'ccccccc');
select is(pg_temp.api(1, 'get_dive_history()') #>> '{data,stats,currentStreak}', '3', 'streak across the clock change');
truncate r; insert into r select pg_temp.api(1, 'get_weekly_leaderboard()') -> 'data';
select is(d ->> 'weekStart', '2027-03-08', 'the week starts on Monday') from r;
select is(d ->> 'resetsAt', '2027-03-15T04:00:00.000Z', 'weekly reset') from r;
select is(d #>> '{you,depth}', '3950', 'weekly depth adds up') from r;
select is(d #>> '{you,completedDives}', '5', 'weekly dives') from r;
select pg_temp.at('2027-03-15 00:00 America/Toronto');
select is(pg_temp.api(1, 'get_weekly_leaderboard()') #> '{data}' ->> 'totalPlayers', '0', 'a new week starts empty');
select pg_temp.api(7, $$create_profile('Quitter', null)$$); select pg_temp.api(7, 'start_daily_dive()'); select pg_temp.answer(7, 0, 'r');
select pg_temp.at('2027-03-15 12:00 America/Toronto');
select is(pg_temp.api(1, 'get_daily_leaderboard()') #> '{data,entries}', '[]', 'a waiting dive is not ranked yet');
select is(pg_temp.api(1, 'get_weekly_leaderboard()') #>> '{data,totalPlayers}', '0', 'nor in the weekly ranking');
select pg_temp.at('2027-03-16 00:00 America/Toronto');
select is(pg_temp.api(1, 'get_weekly_leaderboard()') #>> '{data,entries,0,depth}', '450', 'abandoned dives are finished at midnight and ranked');
select is(pg_temp.api(7, 'get_dive_history()') #>> '{data,stats,currentStreak}', '1', 'and count for the streak');
select is(pg_temp.api(7, 'get_dive_history()') #>> '{data,dives,0,gameDate}', '2027-03-15', 'for the day they began');

-- Security ---------------------------------------------------------------------------------------------
select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0, 'every public table has row level security');
set local role authenticated;
select throws_ok(format('select * from public.%I', t), '42501', null, 'players cannot read ' || t)
  from unnest(array['profiles', 'daily_games', 'questions', 'daily_game_questions', 'accepted_answers', 'answer_aliases', 'dive_attempts', 'dive_responses', 'game_settings', 'rarity_tiers', 'blocked_usernames']) t;
select throws_ok('update public.dive_attempts set total_depth = 7000', '42501', null, 'players cannot change scores');
select throws_ok($$ update public.profiles set username = 'hacked' $$, '42501', null, 'players cannot change profiles');
select throws_ok($$ insert into public.dive_responses (dive_id) values (gen_random_uuid()) $$, '42501', null, 'players cannot add responses');
select throws_ok('select private.settle_overdue()', '42501', null, 'helpers are unreachable');
select throws_ok('select * from legacy.accepted_answers', '42501', null, 'the previous tables are unreachable');
reset role; set local role anon;
select throws_ok('select public.get_daily_status()', '42501', null, 'signed-out callers are refused');
reset role;
select is((select array_agg(p.proname::text order by p.proname::text collate "C") from pg_proc p
  where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
    and not exists (select 1 from pg_depend e where e.objid = p.oid and e.deptype = 'e') and p.prosecdef),
  array['create_profile', 'get_daily_leaderboard', 'get_daily_status', 'get_dive_history', 'get_dive_results', 'get_faculty_leaderboard',
    'get_profile', 'get_weekly_leaderboard', 'initialize_player', 'start_daily_dive', 'start_next_question', 'submit_answer', 'timeout_question', 'update_profile'],
  'exactly 14 functions are callable');

select * from finish();
rollback;
