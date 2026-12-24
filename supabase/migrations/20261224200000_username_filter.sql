-- A stronger username filter. The API does not change: a refused name still returns INVALID_USERNAME.
-- Run after 20261224000000_daily_dives.sql.
--
-- Each term says how it matches:
--   name      only as the whole username, for reserved names (msu, but not MSU_Fan)
--   word      as a separate word in it (Big_Dick, xXdickXx, d1ck99, but not Dickens)
--   start     at the start of a word in it (shithead, but not the names Harshit or Ishita)
--   anywhere  even inside a longer word (superfucker)
--   allowed   an ordinary word or name that would otherwise be caught (pussycat)
--
-- Digits that look like letters, repeated letters, underscores between letters, capitals that
-- mark new words, and a final s are all handled, so list each term once, in its plain spelling.
-- The list is English and will never be complete. docs/backend-setup.md says how to extend it.

-- 1. Terms --------------------------------------------------------------------------

alter table public.blocked_usernames add column match text;
update public.blocked_usernames set match = case when anywhere then 'anywhere' else 'name' end;
alter table public.blocked_usernames
  alter column match set not null,
  add constraint blocked_usernames_match check (match in ('name', 'word', 'start', 'anywhere', 'allowed')),
  drop column anywhere;

insert into public.blocked_usernames (match, term)
select 'word', unnest(array[
  -- Would look like someone in charge
  'admin', 'administrator', 'moderator', 'official',
  -- Offensive alone, but part of ordinary words or names
  'ass', 'arse', 'dick', 'cock', 'penis', 'vagina', 'porn', 'sex', 'cum', 'fag', 'nazi', 'kkk', 'rape',
  'raper', 'raping', 'tranny', 'kike', 'chink', 'paki', 'spic', 'gook', 'coon', 'beaner', 'injun', 'squaw',
  'lesbo', 'incest', 'anus', 'boner', 'boob', 'boobies', 'tits', 'titties', 'sperm', 'orgy',
  'orgasm', 'milf', 'hentai', 'nude', 'horny', 'wank', 'wanker', 'twat', 'prick', 'bastard', 'clit',
  'clitoris', 'schlong', 'thot', 'pedo', 'paedo', 'kys', 'fuk', 'fuq', 'phuk', 'phuck', 'phucker', 'fck', 'sht', 'dildo',
  'faggy', 'jerkoff', 'jackoff', 'turd', 'jizz'
]) union all
select 'anywhere', unnest(array[
  'fuck', 'fvck', 'fcuk', 'fukyou', 'bullshit', 'horseshit', 'dipshit', 'dumbshit', 'apeshit',
  'batshit', 'holyshit', 'eatshit', 'bitch', 'biatch', 'beotch', 'btch', 'cunt', 'whore',
  'slut', 'nigger', 'nigga', 'nigguh', 'niglet', 'faggot', 'hitler', 'siegheil', 'kukluxklan', 'whitepower',
  'asshole', 'arsehole', 'dumbass', 'dickhead', 'dickface', 'dicksuck', 'suckmydick', 'bigdick', 'smalldick',
  'cocksuck', 'suckmycock', 'bigcock', 'blowjob', 'handjob', 'rimjob', 'pussy', 'porno', 'pornhub',
  'pornstar', 'cumshot', 'cumdump', 'gangbang', 'analsex', 'deepthroat', 'shemale', 'rapist', 'molester', 'pedophile',
  'paedophile', 'retard', 'wetback', 'towelhead', 'raghead', 'redskin', 'chinaman', 'golliwog',
  'killyourself', 'killurself'
]) union all
select 'start', 'shit'
union all
select 'allowed', unnest(array[
  'therapist', 'whittler', 'snigger', 'shitake', 'shiitake', 'shitzu', 'shital', 'shittu', 'pussycat', 'pussyfoot',
  'pussywillow', 'retardant', 'scunthorpe', 'slutsk', 'spermwhale', 'mobydick', 'cumlaude',
  'mainecoon', 'peacock'
])
on conflict (term) do update set match = excluded.match;

-- 2. Matching ------------------------------------------------------------------------

-- The regular expression for a term. Two rules avoid catching ordinary words:
--   Outside "anywhere", a letter may appear once or stretched to three or more, but not doubled (rapper).
--   Spaced-out letters (f_u_c_k) must fill whole words, so Push_It and Shi_Tao are fine.
create function private.username_pattern(p_term text, p_match text) returns text
language sql immutable set search_path = ''
as $$
  with letters as (
    select string_agg(l || '+', '' order by n) as stretched,
           string_agg(l || '(' || l || l || '+)?', '' order by n) as together,
           string_agg(l || '(' || l || l || '+)?', '_*' order by n) as spaced,
           string_agg(l, '_?' order by n) as plain
    from string_to_table(p_term, null) with ordinality as t(l, n)
  )
  select case p_match
    when 'name'     then '(^| )_*' || spaced || '_*s*_*( |$)'
    when 'word'     then '(^|[_ ])' || spaced || '_*s*([_ ]|$)'
    when 'start'    then '(^|[_ ])(' || together || '|' || spaced || '([_ ]|$))'
    when 'anywhere' then stretched || '|(^|[_ ])' || spaced || '([_ ]|$)'
    when 'allowed'  then plain
  end from letters
$$;

create function private.is_blocked_username(p_username text) returns boolean
language plpgsql stable set search_path = ''
as $$
declare v_words text; v_trimmed text; v_allowed text; v_blocked text;
begin
  -- Start a new word at each capital that follows a small letter or a digit: BigDick, Big_Dick.
  v_words := lower(regexp_replace(p_username, '([a-z0-9])([A-Z])', '\1_\2', 'g'));

  -- Drop the decoration in names like xXdickXx.
  v_words := regexp_replace(v_words, '^x_?x|x_?x$', '_', 'g');

  select string_agg(private.username_pattern(term, match), '|' order by length(term) desc) into v_allowed
  from public.blocked_usernames where match = 'allowed';
  if v_allowed is not null then
    v_words := regexp_replace(v_words, v_allowed, '_', 'g');
  end if;

  -- Numbers are not words (455, or the 17 in Josh17), and neither are digits around a word (dick99).
  v_words := regexp_replace(v_words, '(^|_|[a-z]{3})[0-9]{2,}(?=_|$)', '\1', 'g');
  v_trimmed := regexp_replace(v_words, '(^|_)[0-9]+|[0-9]+(?=_|$)', '\1', 'g');

  select string_agg(private.username_pattern(term, match), '|') into v_blocked
  from public.blocked_usernames where match <> 'allowed';
  return coalesce(concat_ws(' ',
    translate(v_words,   '013456789', 'oieasgtbg'),
    translate(v_words,   '013456789', 'oleasgtbg'),
    translate(v_trimmed, '013456789', 'oieasgtbg'),
    translate(v_trimmed, '013456789', 'oleasgtbg'),
    regexp_replace(v_words, '[0-9]+', '_', 'g')) ~ v_blocked, false);
end $$;

create or replace function private.check_profile_input(p_username text, p_faculty text) returns jsonb
language plpgsql stable set search_path = ''
as $$
begin
  if p_username is null or p_username !~ '^[A-Za-z0-9_]{3,16}$' then
    return private.fail('INVALID_USERNAME', 'Use 3 to 16 letters, numbers or underscores.');
  end if;
  if private.is_blocked_username(p_username) then
    return private.fail('INVALID_USERNAME', 'That username is not available. Try another.');
  end if;
  if p_faculty is not null and p_faculty <> all (private.faculties()) then
    return private.fail('INVALID_FACULTY', 'Choose a faculty from the list, or leave it empty.');
  end if;
  return null;
end $$;

revoke execute on function private.username_pattern(text, text), private.is_blocked_username(text)
from public, anon, authenticated;

-- 3. Existing players whose username the new filter would refuse. Nothing is changed for them.

select username as "Existing usernames to review" from public.profiles
where private.is_blocked_username(username) order by 1;
