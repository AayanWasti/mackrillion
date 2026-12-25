-- A stricter username filter. The API does not change: a refused name still returns INVALID_USERNAME.
-- Run after 20261224200000_username_filter.sql. It is safe to run more than once.
--
-- What is new:
--   strict    a new way to match, for the worst words. They are caught anywhere in a name, through
--             capitals, underscores, number and symbol swaps, and look-alike letters: iamn1gG3r.
--   Words such as iam, the and big in front of a blocked word no longer hide it: iamdick, bigass.
--   A number swap can no longer be hidden by a capital or an underscore: iamb1tCh.
--   phrase    an exception of two words, with or without a separator (Moby_Dick). An "allowed"
--             exception must now be written as one word: therapist, but not the_rapist.
--   Many more terms. Terms that were deleted or changed in the table are put back.

-- 1. Terms --------------------------------------------------------------------------

alter table public.blocked_usernames drop constraint blocked_usernames_match;
alter table public.blocked_usernames add constraint blocked_usernames_match
  check (match in ('name', 'word', 'start', 'anywhere', 'strict', 'allowed', 'phrase'));

-- Snigger was an exception, so the slur got through after any name ending in s. Slutsk had a similar gap.
delete from public.blocked_usernames where term in ('snigger', 'slutsk') and match = 'allowed';

insert into public.blocked_usernames (match, term)
select 'name', unnest(array[
  'mod', 'mcmaster', 'mcmasteru', 'mcmasteruniversity', 'msu', 'staff', 'support', 'system', 'root',
  'null', 'undefined', 'anonymous', 'deleted'
]) union all
select 'strict', unnest(array[
  'nigger', 'nigga', 'niggr', 'nigguh', 'niggur', 'niggor', 'nigguz', 'niggir', 'nyigger', 'niglet', 'nignog',
  'reggin', 'faggot', 'phaggot', 'toggaf', 'fuck', 'kcuf', 'cunt', 'hitler'
]) union all
select 'word', unnest(array[
  -- Would look like someone in charge
  'admin', 'administrator', 'moderator', 'official',
  -- Offensive alone, but part of ordinary words or names
  'nig', 'niga', 'nigah', 'nigha', 'niger', 'nigor', 'nigur', 'nigr', 'nibba', 'nibber', 'nicca', 'nikker', 'neger', 'negger',
  'negro', 'negroid', 'aggin', 'wigger', 'wigga', 'fagot', 'kunt', 'phag', 'kyke', 'gypo', 'gyppo', 'darkie', 'darky', 'muzzie', 'homo',
  'ass', 'azz', 'arse', 'dick', 'dik', 'dikk', 'cock', 'cawk', 'penis', 'vagina', 'vulva', 'porn', 'sex', 'sexy', 'cum',
  'fag', 'nazi', 'kkk', 'rape', 'raped', 'raper', 'raping', 'rapey', 'tranny', 'trannie', 'kike', 'chink', 'paki', 'spic',
  'spick', 'gook', 'coon', 'beaner', 'injun', 'squaw', 'lesbo', 'incest', 'anus', 'boner', 'boob', 'boobies', 'tits',
  'titty', 'titties', 'sperm', 'orgy', 'orgasm', 'milf', 'hentai', 'nude', 'horny', 'wank', 'wanker', 'wanking',
  'twat', 'prick', 'bastard', 'clit', 'clitoris', 'schlong', 'thot', 'pedo', 'paedo', 'kys', 'kms', 'fuk', 'fuq', 'phuk',
  'phuck', 'phuq', 'fck', 'fcking', 'sht', 'dildo', 'faggy', 'jerkoff', 'jackoff', 'turd', 'jizz', 'mofo', 'skank', 'spaz',
  'tard', 'creampie', 'fap', 'fapping', 'lolicon', 'scrotum', 'testicle', 'suicide', 'bollocks', 'tosser',
  -- Other languages
  'puta', 'puto', 'putain', 'pendejo', 'maricon', 'salope', 'gandu', 'chutia', 'kanjar'
]) union all
select 'anywhere', unnest(array[
  'mackrillion', 'nigg', 'nggr', 'ngger', 'jigaboo', 'porchmonkey', 'junglebunny', 'slanteye', 'chingchong', 'pajeet',
  'zipperhead', 'currymuncher', 'fvck', 'fcuk', 'fukyou', 'fuking', 'fuker', 'phuckyou', 'phucker', 'phucking', 'fcker',
  'bullshit', 'horseshit', 'dipshit', 'dumbshit', 'apeshit', 'batshit', 'holyshit', 'eatshit', 'bitch', 'biatch', 'beotch',
  'btch', 'bytch', 'cvnt', 'whore', 'slut', 'siegheil', 'heilhit', 'kukluxklan', 'whitepower',
  'whitesupremac', 'holocaust', 'auschwitz', 'binladen', 'asshole', 'arsehole', 'dumbass', 'jackass', 'dickhead', 'dickface',
  'dicksuck', 'suckmydick', 'bigdick', 'smalldick', 'cocksuck', 'suckmycock', 'bigcock', 'blowjob', 'handjob', 'rimjob',
  'pussy', 'porno', 'pornhub', 'pornstar', 'onlyfans', 'xvideos', 'xhamster', 'cumshot', 'cumdump', 'cumslut', 'gangbang',
  'analsex', 'deepthroat', 'shemale', 'rapist', 'molester', 'pedophil', 'paedophil', 'necrophil', 'zoophil', 'bestiality',
  'childporn', 'retard', 'mongoloid', 'wetback', 'towelhead', 'raghead', 'redskin', 'chinaman', 'golliwog', 'killyourself',
  'killurself', 'masturbat', 'ejaculat', 'buttplug', 'butthole', 'ballsack', 'nutsack', 'bukkake', 'fellatio', 'cunniling',
  -- Other languages
  'bhenchod', 'behenchod', 'madarchod', 'chutiya', 'bhosdi', 'haramzad', 'sharmuta', 'sharmouta', 'kosomak'
]) union all
select 'start', 'shit'
union all
select 'allowed', unnest(array[
  'therapist', 'whittler', 'shitake', 'shiitake', 'shitzu', 'shital', 'shittu', 'retardant', 'scunthorpe',
  'peacock', 'montenegro', 'kuntz', 'zangger', 'borreggin', 'dreggin', 'overeggin'
]) union all
select 'phrase', unnest(array[
  'pussycat', 'pussyfoot', 'pussywillow', 'spermwhale', 'mobydick', 'cumlaude', 'mainecoon', 'homosapien',
  'rionegro', 'delnegro', 'macuntam', 'macuntil', 'macuntold', 'macuntouch'
])
on conflict (term) do update set match = excluded.match;

-- 2. Matching ------------------------------------------------------------------------

-- The regular expression for a term. Three rules avoid catching ordinary words:
--   Outside "anywhere" and "strict", a letter may appear once or stretched to three or more, but not
--   doubled (rapper).
--   Spaced-out letters (f_u_c_k) must fill whole words, so Push_It and Shi_Tao are fine.
--   Only "strict" sees through underscores and capitals in the middle of a longer name.
create or replace function private.username_pattern(p_term text, p_match text) returns text
language sql immutable set search_path = ''
as $$
  with letters as (
    select string_agg(l || '+', '' order by n) as stretched,
           string_agg(l || '(' || l || l || '+)?', '' order by n) as together,
           string_agg(l || '(' || l || l || '+)?', '_*' order by n) as spaced,
           string_agg(l, '_?' order by n) as plain,
           -- Every number or letter that is used to stand for this one.
           string_agg(case l
             when 'a' then '[a4]+'   when 'b' then '[b8]+' when 'e' then '[e3]+' when 'g' then '[g69q]+'
             when 'i' then '([i1]+|l+|y+)' when 'l' then '[l1]+' when 'o' then '[o0]+' when 's' then '[s5z]+'
             when 't' then '[t7]+'   when 'u' then '[uv]+' when 'z' then '[z2s]+' else l || '+' end, '' order by n) as lookalike
    from string_to_table(p_term, null) with ordinality as t(l, n)
  ), parts as (
    select *, '(^|[_ ])((iam|im|ima|the|my|ur|big|fat|mr|lil|hey|its|youre|stupid|dumb)_*)?' as before,
           '(boy|boi|girl|head|face|lover|hater|lord|licker|sucker|eater)?[sz]*([_ ]|$)' as after
    from letters
  )
  select case p_match
    when 'name'     then '(^| )_*' || spaced || '_*s*_*( |$)'
    when 'word'     then before || spaced || '_*' || after
    when 'start'    then before || '(' || together || '|' || spaced || '([_ ]|$))'
    when 'anywhere' then stretched || '|(^|[_ ])' || spaced || '([_ ]|$)'
    when 'strict'   then lookalike
    when 'allowed'  then p_term
    when 'phrase'   then plain
  end from parts
$$;

create or replace function private.is_blocked_username(p_username text) returns boolean
language plpgsql stable set search_path = ''
as $$
declare v_name text; v_words text; v_trimmed text; v_joined text; v_allowed text; v_blocked text; v_hit text;
begin
  -- The game refuses symbols before this check. They are still read here, so that the filter
  -- also holds for a name that arrives some other way: n!gg3r, $h!t, f.u.c.k
  v_name := regexp_replace(translate(p_username, '@$!|+€', 'asiite'), '[^A-Za-z0-9]', '_', 'g');

  -- Start a new word at each capital that follows a small letter or a digit: BigDick, Big_Dick.
  v_words := lower(regexp_replace(v_name, '([a-z0-9])([A-Z])', '\1_\2', 'g'));

  -- Drop the decoration in names like xXdickXx.
  v_words := regexp_replace(v_words, '^x_?x|x_?x$', '_', 'g');

  select string_agg(private.username_pattern(term, match), '|' order by length(term) desc) into v_allowed
  from public.blocked_usernames where match in ('allowed', 'phrase');

  -- The worst words, with the name run together. A year at the end is not a disguise (Dani1994), and a
  -- match needs two real letters (Ryan1994). The second reading skips numbers: n0i0g0g0e0r.
  -- Only an exception that contains the whole word counts here, such as Scunthorpe.
  select string_agg(private.username_pattern(term, match), '|') into v_blocked
  from public.blocked_usernames where match = 'strict';
  if v_blocked is not null then
    select string_agg(private.username_pattern(term, match), '|') into v_hit
    from public.blocked_usernames where match in ('allowed', 'phrase') and term ~ v_blocked;
    v_joined := regexp_replace(v_words, coalesce(v_hit, '^$'), '#', 'g');
    v_joined := replace(regexp_replace(v_joined, '(19|20)[0-9]{2}(?=_|$)', '', 'g'), '_', '');
    for v_hit in
      select m[1] from regexp_matches(v_joined || ' ' || regexp_replace(v_joined, '[0-9]', '', 'g'),
        '(' || v_blocked || ')', 'g') m
    loop
      if length(regexp_replace(v_hit, '[^a-z]', '', 'g')) >= 2 then return true; end if;
    end loop;
  end if;

  -- The rest. Exceptions are taken out first.
  if v_allowed is not null then
    v_words := regexp_replace(v_words, v_allowed, '_', 'g');
  end if;

  -- 69 and 420 at the end of a word are only decoration.
  v_words := regexp_replace(v_words, '(69|420)(?=_|$)', '_', 'g');

  -- A number between letters is a swap, so read the name run together as well: iamb1tCh.
  v_joined := case when v_words ~ '[a-z]_?[0-9]{1,2}_?[a-z]' then replace(v_words, '_', '') else '' end;

  -- Capitals that do not start real words (thewhorEs, theCUnts) are a disguise too, so read those
  -- names without splitting at the capitals. RabbitChaser is still two words.
  if regexp_replace(v_name, '([a-z0-9])([A-Z])', '\1_\2', 'g')
     ~ '(^|_)((?!GG)[A-Za-z]{1,2}|[B-DF-HJ-NP-TV-Zb-df-hj-np-tv-z]{3,}|[A-Z]{2,}[a-z]+)(_|$)' then
    v_joined := v_joined || ' ' || lower(v_name);
    if v_allowed is not null then
      v_joined := regexp_replace(v_joined, v_allowed, '_', 'g');
    end if;
  end if;

  -- Numbers are not words (455, or the 17 in Josh17), and neither are digits around a word (dick99).
  v_words := regexp_replace(v_words, '(^|_|[a-z]{3})[0-9]{2,}(?=_|$)', '\1', 'g');
  v_trimmed := regexp_replace(v_words, '(^|_)[0-9]+|[0-9]+(?=_|$)', '\1', 'g');

  select string_agg(private.username_pattern(term, match), '|') into v_blocked
  from public.blocked_usernames where match not in ('allowed', 'phrase', 'strict');
  return coalesce(concat_ws(' ',
    translate(v_words,   '013456789', 'oieasgtbg'),
    translate(v_words,   '013456789', 'oleasgtbg'),
    translate(v_trimmed, '013456789', 'oieasgtbg'),
    translate(v_trimmed, '013456789', 'oleasgtbg'),
    translate(v_joined,  '013456789', 'oieasgtbg'),
    translate(v_joined,  '013456789', 'oleasgtbg'),
    regexp_replace(v_words, '[0-9]+', '_', 'g')) ~ v_blocked, false);
end $$;

revoke execute on function private.username_pattern(text, text), private.is_blocked_username(text)
from public, anon, authenticated;

-- 3. Existing players whose username the new filter refuses. Nothing is changed for them here.

select username as "Existing usernames to review", created_at from public.profiles
where private.is_blocked_username(username) order by 1;
