-- Run with: supabase test db
-- Everything happens in one transaction that is rolled back.
begin;
create extension if not exists pgtap;
select no_plan();

delete from public.dive_attempts;
delete from public.daily_games;

create function pg_temp.forms(guess text) returns text[] language sql as $$ select private.other_forms(guess) $$;

select ok('grades' = any (pg_temp.forms('Grade')), 'grade finds grades');
select ok('grade' = any (pg_temp.forms(' GRADES! ')), 'grades finds grade');
select ok('strawberries' = any (pg_temp.forms('strawberry')), 'y to ies');
select ok('strawberry' = any (pg_temp.forms('Strawberries')), 'ies to y');
select ok('cookie' = any (pg_temp.forms('cookies')), 'ies to ie');
select ok('boxes' = any (pg_temp.forms('box')), 'x to xes');
select ok('sandwich' = any (pg_temp.forms('sandwiches')), 'ches to ch');
select ok('potato' = any (pg_temp.forms('potatoes')), 'oes to o');
select ok('shoe' = any (pg_temp.forms('shoes')), 'oes to oe');
select ok('tofu' = any (pg_temp.forms('tofus')), 'us to u');
select ok('parks' = any (pg_temp.forms('Park')), 'ordinary words that are also surnames');
select ok('buses' = any (pg_temp.forms('bus')), 'bus finds buses');
select ok('geese' = any (pg_temp.forms('goose')), 'irregular plural');
select ok('mapleleafs' = any (pg_temp.forms('Maple Leaf')), 'the hockey team works too');
select ok('chickenwing' = any (pg_temp.forms('chicken wings')), 'only the last word changes');

select is(pg_temp.forms(g), '{}', 'left alone: ' || g) from unnest(array[
  'Texas', 'Texa', 'Pari', 'James', 'Jame', 'Mars', 'Mar', 'Adams', 'Adam', 'St. John', 'St. John''s',
  'MATH 1A03', 'BA', 'BAs', 'NE', 'NES', 'MUSC', '', '!!!', '数学']) g;

-- One game: question 0 has the interesting answers.
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f2');
insert into public.profiles (id, username) values ('00000000-0000-4000-8000-0000000000f2', 'plural_test');
select private.add_daily_game(private.today(), (
  select jsonb_agg(jsonb_build_object('prompt', 'Q' || n, 'category', 'Test', 'answers', '[
    {"answer": "Grades", "tier": "common", "aliases": ["marks"]},
    {"answer": "Wing", "tier": "uncommon"}, {"answer": "Wings", "tier": "rare"},
    {"answer": "Potatos", "tier": "common"}, {"answer": "Potatoes", "tier": "rare"},
    {"answer": "Texas", "tier": "rare"}, {"answer": "Strawberry", "tier": "deep_cut"}]'::jsonb))
  from generate_series(1, 7) n), true);

create function pg_temp.match(guess text) returns text language sql as $$
  select a.display_answer from public.accepted_answers a where a.id = private.match_answer(
    (select question_id from public.daily_game_questions where question_index = 0), guess) $$;
select is(pg_temp.match('grade'), 'Grades', 'singular of a listed plural');
select is(pg_temp.match('STRAWBERRIES'), 'Strawberry', 'plural of a listed singular');
select is(pg_temp.match('wing'), 'Wing', 'the listed spelling wins');
select is(pg_temp.match('wings'), 'Wings', 'the listed spelling wins, plural');
select is(pg_temp.match('potato'), null, 'a guess that fits two answers counts for neither');
select is(pg_temp.match('texa'), null, 'a name that ends in s is not a plural');
select is(pg_temp.match('banana'), null, 'a wrong answer stays wrong');

-- Through the API, as a player.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2"}', true);
set local role authenticated;
select set_config('test.dive', public.start_daily_dive() #>> '{data,diveId}', true);
select is(public.submit_answer(current_setting('test.dive')::uuid, 0, 'grade') #>> '{data,answer}', 'Grades',
  'grade scores as Grades');
select lives_ok(format('select public.start_next_question(%L, 1)', current_setting('test.dive')), 'the next question opens');
select is(public.submit_answer(current_setting('test.dive')::uuid, 1, 'Texa') #>> '{data,correct}', 'false', 'refused');
select is(public.submit_answer(current_setting('test.dive')::uuid, 1, 'Mark') #>> '{data,depthAwarded}', '100',
  'the singular of another spelling scores too');
select throws_ok('select private.other_forms(''x'')', '42501', null, 'players cannot call the helper');
select throws_ok('select * from private.word_forms', '42501', null, 'players cannot read the word list');
reset role;

select * from finish();
rollback;
