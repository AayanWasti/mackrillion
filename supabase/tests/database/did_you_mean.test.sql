-- Run with: supabase test db
-- Everything happens in one transaction that is rolled back.
begin;
create extension if not exists pgtap;
select no_plan();

delete from public.dive_attempts;
delete from public.daily_games;

insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f3');
insert into public.profiles (id, username) values ('00000000-0000-4000-8000-0000000000f3', 'typo_test');
select private.add_daily_game(private.today(), (
  select jsonb_agg(jsonb_build_object('prompt', 'Q' || n, 'category', 'Test', 'answers', '[
    {"answer": "Westdale", "tier": "common", "aliases": ["westdale village"]},
    {"answer": "Strawberries", "tier": "uncommon"},
    {"answer": "Mouse", "tier": "rare"}, {"answer": "House", "tier": "rare"},
    {"answer": "Cootes Paradise", "tier": "deep_cut", "aliases": ["coots"]},
    {"answer": "Bus", "tier": "common"}, {"answer": "Math 1ZA3", "tier": "rare"}]'::jsonb))
  from generate_series(1, 7) n), true);

create function pg_temp.offer(guess text) returns text language sql as $$
  select private.suggest_answer((select question_id from public.daily_game_questions where question_index = 0), guess) $$;
select is(pg_temp.offer('Westdle'), 'Westdale', 'a missing letter');
select is(pg_temp.offer('westdalle!'), 'Westdale', 'an extra letter');
select is(pg_temp.offer('wesrdale'), 'Westdale', 'a wrong letter');
select is(pg_temp.offer('wetsdale'), 'Westdale', 'two letters swapped');
select is(pg_temp.offer('wstdle'), null, 'two typos are too many for a short guess');
select is(pg_temp.offer('cotes pardise'), 'Cootes Paradise', 'two typos in a long guess');
select is(pg_temp.offer('ctes pardse'), null, 'but not more');
select is(pg_temp.offer('coote'), 'Cootes Paradise', 'a typo of another spelling offers the official name');
select is(pg_temp.offer('strawbery'), 'Strawberries', 'a typo in the singular of a listed plural');
select is(pg_temp.offer('nouse'), null, 'equally close to two answers');
select is(pg_temp.offer('buss'), null, 'guesses under five letters are left alone');
select is(pg_temp.offer(g), null, 'no offer: ' || g) from unnest(array[
  'Math 1ZB3', 'Math 1ZA', 'CN Tower', '', '!!!', '数学', repeat('w', 120), repeat('ﷺ', 120)]) g;

-- Through the API, as a player.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f3"}', true);
set local role authenticated;
select set_config('test.dive', public.start_daily_dive() #>> '{data,diveId}', true);
create function pg_temp.say(i int, guess text) returns jsonb language sql as $$
  select public.submit_answer(current_setting('test.dive')::uuid, i, guess) -> 'data' $$;
create temp table typo as select pg_temp.say(0, 'Westdlae') as r;
select is(r ->> 'correct', 'false', 'a typo is not accepted by itself') from typo;
select is(r ->> 'suggestion', 'Westdale', 'it comes with an offer') from typo;
select is(r #>> '{dive,totalDepth}', '0', 'and scores nothing') from typo;
select is(r ->> 'rarityTier', null, 'the offer does not say how rare the answer is') from typo;
select ok(pg_temp.say(0, 'CN Tower') @> '{"correct": false, "suggestion": null}', 'a wrong answer has no offer');
select ok(pg_temp.say(0, 'Westdale') @> '{"correct": true, "suggestion": null, "depthAwarded": 100}', 'yes scores normally');
select throws_ok('select private.suggest_answer(null, ''x'')', '42501', null, 'players cannot call the helper');
reset role;
select is(wrong_guesses::int, 0, 'the next question starts with no wrong guesses')
from public.dive_attempts where id = current_setting('test.dive')::uuid;

update public.dive_attempts set wrong_guesses = 28 where id = current_setting('test.dive')::uuid;
set local role authenticated;
select lives_ok(format('select public.start_next_question(%L, 1)', current_setting('test.dive')), 'the next question opens');
select is(pg_temp.say(1, 'Westdle') ->> 'suggestion', 'Westdale', 'the 29th wrong guess still gets an offer');
select is(pg_temp.say(1, 'Westdle') ->> 'suggestion', null, 'the 30th does not, as no guess is left for a yes');
reset role;

select * from finish();
rollback;
