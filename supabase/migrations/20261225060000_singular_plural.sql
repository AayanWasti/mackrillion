-- MacKrillion: the singular and the plural of an accepted answer both count.
-- Run after 20261224200000_username_filter.sql. Safe to run while a game is being played:
-- it changes no questions, answers, scores or dives, and nothing that was accepted is refused.
--
-- The spelling on the answer list always wins. Only if there is none is the last word of the
-- guess tried in its other form: grade and grades, berry and berries, box and boxes.

-- 1. Words the usual endings get wrong ----------------------------------------------

-- singular = plural means the word has one form: it ends in s but is not a plural (Texas).
create table private.word_forms (
  singular text not null check (singular ~ '^[a-z]+$'),
  plural   text not null check (plural ~ '^[a-z]+$'),
  primary key (singular, plural)
);
create index word_forms_plural on private.word_forms (plural);
alter table private.word_forms enable row level security;

insert into private.word_forms (singular, plural) values
  ('man', 'men'), ('woman', 'women'), ('child', 'children'), ('person', 'people'), ('foot', 'feet'),
  ('tooth', 'teeth'), ('goose', 'geese'), ('mouse', 'mice'), ('leaf', 'leaves'), ('loaf', 'loaves'),
  ('half', 'halves'), ('shelf', 'shelves'), ('bookshelf', 'bookshelves'), ('wolf', 'wolves'),
  ('knife', 'knives'), ('wife', 'wives'), ('life', 'lives'), ('scarf', 'scarves'), ('thief', 'thieves'),
  ('quiz', 'quizzes'), ('gas', 'gases'), ('lens', 'lenses'), ('canvas', 'canvases'), ('atlas', 'atlases'),
  ('analysis', 'analyses'), ('thesis', 'theses'), ('crisis', 'crises'), ('hypothesis', 'hypotheses'),
  ('cactus', 'cacti'), ('fungus', 'fungi'), ('nucleus', 'nuclei'), ('stimulus', 'stimuli'),
  ('bacterium', 'bacteria'), ('phenomenon', 'phenomena'), ('criterion', 'criteria'),
  ('menu', 'menus'), ('emu', 'emus'), ('taxi', 'taxis'), ('ski', 'skis'), ('kiwi', 'kiwis'), ('panini', 'paninis'),
  ('zucchini', 'zucchinis'), ('bikini', 'bikinis'), ('safari', 'safaris');

insert into private.word_forms (singular, plural)
select w, w from regexp_split_to_table(btrim(
  -- Places
  'texas kansas arkansas dallas vegas massachusetts athens wales honduras caracas barbados bahamas laos
   naples brussels cannes nantes rhodes versailles angeles aires moines orleans leeds algiers dundas hastings
   ames seychelles netherlands johns andrews '
  -- People
  'adams williams roberts edwards richards stevens stephens peters phillips matthews mathews andrews daniels
   james charles thomas nicholas douglas lucas jonas elias judas chris jones hughes evans rogers myers meyers
   simmons simmonds saunders walters watkins wilkins jenkins hopkins hawkins hoskins hodgins perkins collins
   robbins rollins reynolds holmes hicks hanes edmonds
   dickens keyes knowles abrams owens sanders bates mendes siemens '
  -- Myths, planets and other words
  'mars ares hades hermes hercules heracles ceres atlas midas pallas boreas eros kratos kronos cronos chronos
   helios hypnos thanatos phobos deimos ouranos pontos christmas xmas news series species always
   pancreas biceps triceps forceps sassafras pocahontas chaos cosmos ethos pathos asbestos '
  -- Codes and short names that end in s
  'eces macs muscs pnbs scars socs'
), '\s+') as w
where w not in (select singular from private.word_forms)
on conflict do nothing;

-- 2. Matching -------------------------------------------------------------------------

-- The guess with its last word in the other form or forms, normalized. Words with digits
-- (course codes) are left alone, and so is anything whose singular is under three letters (BA, NE).
-- A made-up form does no harm, because it only counts if it is on the question's answer list.
create function private.other_forms(p_answer text) returns text[]
language plpgsql stable set search_path = ''
as $$
declare
  v_key text := private.normalize_answer(p_answer);
  v_word text := substring(
    regexp_replace(regexp_replace(lower(normalize(p_answer, NFKD)), '[\u0300-\u036f]', '', 'g'), '[''’]', '', 'g')
    from '([[:alnum:]]+)[^[:alnum:]]*$');
  v_forms text[] := '{}';
begin
  if v_word is null or v_word !~ '^[a-z]{3,}$' or right(v_key, length(v_word)) <> v_word then return v_forms; end if;
  if exists (select 1 from private.word_forms where singular = v_word and plural = v_word) then return v_forms; end if;

  if v_word ~ '(ss|us|is|x|z|ch|sh)$' then                                  -- class, bus, box
    v_forms := array[v_word || 'es'];
    if v_word ~ '[iu]s$' then v_forms := v_forms || left(v_word, -1); end if;              -- tofus
  elsif v_word ~ 's$' then                                                  -- grades
    v_forms := array[left(v_word, -1)];
    if v_word ~ 'ies$' then v_forms := v_forms || (left(v_word, -3) || 'y'); end if;       -- berries
    if v_word ~ '(s|x|z|ch|sh|o)es$' then v_forms := v_forms || left(v_word, -2); end if;  -- boxes
  elsif v_word ~ '[^aeiou]y$' then                                          -- berry
    v_forms := array[left(v_word, -1) || 'ies'];
  elsif v_word ~ 'o$' then                                                  -- potato, photo
    v_forms := array[v_word || 's', v_word || 'es'];
  elsif v_word !~ '[iu]$' then                                              -- not Pari for Paris
    v_forms := array[v_word || 's'];
  end if;

  return array(
    select left(v_key, -length(v_word)) || f from (
      select x from unnest(v_forms) as x where length(x) > 2
      except select singular from private.word_forms where singular = plural
      union select plural from private.word_forms where singular = v_word
      union select singular from private.word_forms where plural = v_word) as t (f)
    order by f);
end $$;

-- The accepted answer that a guess stands for, or null. A form that fits two answers counts for neither.
create function private.match_answer(p_question_id uuid, p_answer text) returns uuid
language plpgsql stable set search_path = ''
as $$
declare v_id uuid; v_ids uuid[];
begin
  select accepted_answer_id into v_id from public.answer_aliases
  where question_id = p_question_id and normalized_alias = private.normalize_answer(p_answer);
  if found then return v_id; end if;

  select array_agg(distinct accepted_answer_id) into v_ids from public.answer_aliases
  where question_id = p_question_id and normalized_alias = any (private.other_forms(p_answer));
  return case when cardinality(v_ids) = 1 then v_ids[1] end;
end $$;

revoke all on private.word_forms from public, anon, authenticated;
revoke execute on function private.other_forms(text), private.match_answer(uuid, text)
from public, anon, authenticated;

-- 3. The same submit_answer as before, using match_answer ---------------------------------

create or replace function public.submit_answer(p_dive_id uuid, p_question_index int, p_answer text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player uuid := auth.uid(); v_key text := private.normalize_answer(coalesce(p_answer, ''));
  d public.dive_attempts; a record;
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
    return private.ok(jsonb_build_object('correct', false, 'answer', null, 'rarityTier', null,
      'rarityLabel', null, 'depthAwarded', 0, 'dive', private.dive_state(d.id)));
  end if;

  perform private.finish_question(d, private.clock(), a.id, a.tier, a.depth);
  return private.ok(jsonb_build_object('correct', true, 'answer', a.display_answer, 'rarityTier', a.tier,
    'rarityLabel', a.label, 'depthAwarded', a.depth, 'dive', private.dive_state(d.id)));
end $$;

-- 4. A quick look that it works ------------------------------------------------------------

select private.other_forms('grade') as "Should show grades";
