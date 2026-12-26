-- MacKrillion: "Did you mean...?" for likely typos.
-- Run after 20261225060000_singular_plural.sql. Safe to run while a game is being played:
-- it changes no questions, answers, scores or dives, and what counts as correct stays the same.
--
-- submit_answer gains one field, suggestion. It is the official answer to offer when a wrong guess
-- is a likely typo, and null otherwise. A yes is an ordinary submit_answer call with that text.

begin;

do $$ begin
  if to_regprocedure('private.match_answer(uuid, text)') is null then
    raise exception 'Run 20261225060000_singular_plural.sql first, then this file.';
  end if;
end $$;

create schema if not exists extensions;
create extension if not exists fuzzystrmatch with schema extensions;

-- 1. Finding the typo -----------------------------------------------------------------

-- One typo is a missing, extra or wrong letter, or two neighbouring letters swapped.
-- Guesses of 5 to 9 letters may have one, longer ones two. Shorter guesses, and anything with a
-- digit (course codes), never get a suggestion. Neither does a guess equally close to two answers.
create function private.suggest_answer(p_question_id uuid, p_answer text) returns text
language plpgsql stable set search_path = ''
as $$
declare
  v_key text := private.normalize_answer(p_answer);
  v_max int := case when length(v_key) < 10 then 1 else 2 end;
  v_names text[];
begin
  if v_key ~ '[0-9]' or length(v_key) not between 5 and 120 then return null; end if;

  with near as (
    select al.accepted_answer_id as id,
      min(case
        when length(al.normalized_alias) = length(g.k) and exists (
          select 1 from generate_series(1, length(g.k) - 1) as i
          where al.normalized_alias = overlay(g.k placing substr(g.k, i + 1, 1) || substr(g.k, i, 1) from i for 2)) then 1
        else extensions.levenshtein_less_equal(al.normalized_alias, g.k, v_max)
      end) as typos
    -- The guess in its other form too, so "strawbery" finds "Strawberries".
    from unnest(v_key || private.other_forms(p_answer)) as g (k)
    join public.answer_aliases al on al.question_id = p_question_id
      and length(al.normalized_alias) between greatest(5, length(g.k) - v_max) and length(g.k) + v_max
      and al.normalized_alias !~ '[0-9]'
    group by al.accepted_answer_id
  )
  select array_agg(a.display_answer) into v_names
  from near join public.accepted_answers a on a.id = near.id
  where near.typos <= v_max and near.typos = (select min(typos) from near);

  return case when cardinality(v_names) = 1 then v_names[1] end;
end $$;

revoke execute on function private.suggest_answer(uuid, text) from public, anon, authenticated;

-- 2. The same submit_answer as before, with the suggestion ----------------------------------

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

commit;

-- 3. A quick look that it works -------------------------------------------------------------

select extensions.levenshtein_less_equal('mcmastre', 'mcmaster', 2) as "Should show 2";
