-- MacKrillion: profiles, seven-question daily dives, leaderboards and statistics.
-- Run after 20261223000000_init.sql and 20261223220000_question_timer.sql.
--
-- public  = tables (locked: RLS on, no policies, no grants) and the 13 API functions
-- private = helpers the API cannot reach
-- legacy  = the previous version's tables, kept so nothing is lost. Once its questions
--           are no longer needed:  drop schema legacy cascade;

-- 1. Retire the previous version ------------------------------------------------

drop function public.get_today();
drop function public.start_question(uuid);
drop function public.submit_answer(uuid, text);
drop function public.check_question(uuid, uuid);
drop function public.player_day(uuid, date);
drop function public.add_answer(uuid, text, int, text[]);
drop function public.tier_for(int);

create schema legacy;
alter table public.questions        set schema legacy;
alter table public.accepted_answers set schema legacy;
alter table public.answer_aliases   set schema legacy;
alter table public.submissions      set schema legacy;
alter table public.question_starts  set schema legacy;
alter function public.normalize_answer(text) set schema legacy;

create schema private;

-- 2. Configuration ----------------------------------------------------------------

create table public.game_settings (
  only_row             boolean primary key default true check (only_row),
  question_seconds     smallint not null default 25 check (question_seconds between 5 and 300),
  intro_seconds        smallint not null default 2  check (intro_seconds between 0 and 30),
  transition_seconds   smallint not null default 4  check (transition_seconds between 0 and 30),
  guesses_per_question smallint not null default 30 check (guesses_per_question > 0),
  username_change_days smallint not null default 7  check (username_change_days >= 0),
  faculty_min_players  smallint not null default 5  check (faculty_min_players > 0)
);
insert into public.game_settings default values;

create table public.rarity_tiers (
  tier  text primary key,
  label text not null,
  depth smallint not null check (depth between 1 and 1000)
);
insert into public.rarity_tiers (tier, label, depth) values
  ('common',               'Common',               100),
  ('uncommon',             'Uncommon',             250),
  ('rare',                 'Rare',                 450),
  ('very_rare',            'Very Rare',            650),
  ('deep_cut',             'Deep Cut',             850),
  ('one_in_a_mackrillion', 'One in a MacKrillion', 1000);

-- "anywhere" terms are blocked inside longer names; the rest only as the whole name.
-- Look-alike digits and underscores are undone first, so adm1n and a_d_m_i_n match too.
create table public.blocked_usernames (
  term     text primary key check (term ~ '^[a-z]+$'),
  anywhere boolean not null default false
);
insert into public.blocked_usernames (term, anywhere) values
  ('mackrillion', true), ('admin', false), ('administrator', false), ('moderator', false),
  ('mod', false), ('mcmaster', false), ('mcmasteru', false), ('mcmasteruniversity', false),
  ('msu', false), ('official', false), ('staff', false), ('support', false), ('system', false),
  ('root', false), ('null', false), ('undefined', false), ('anonymous', false), ('deleted', false),
  ('fuck', true), ('shit', true), ('bitch', true), ('cunt', true), ('whore', true),
  ('slut', true), ('nigger', true), ('nigga', true), ('faggot', true), ('hitler', true),
  ('ass', false), ('asshole', true), ('dick', false), ('cock', false), ('penis', false),
  ('vagina', false), ('porn', false), ('sex', false), ('cum', false), ('fag', false),
  ('nazi', false), ('kkk', false), ('rape', false), ('rapist', false), ('retard', false),
  ('tranny', false), ('kike', false), ('chink', false), ('paki', false);

-- 3. Helpers that the tables need ---------------------------------------------------

-- One place to read the time, so tests can move it.
create function private.clock() returns timestamptz
language sql stable set search_path = ''
as $$ select now() $$;

create function private.today() returns date
language sql stable set search_path = ''
as $$ select (private.clock() at time zone 'America/Toronto')::date $$;

-- Midnight in Toronto at the start of a date. Correct across daylight saving changes.
create function private.midnight(d date) returns timestamptz
language sql stable set search_path = ''
as $$ select d::timestamp at time zone 'America/Toronto' $$;

create function private.iso(t timestamptz) returns text
language sql stable set search_path = ''
as $$ select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

-- "  The Mills-Library! " and "mills library" both become "millslibrary".
create function private.normalize_answer(raw text) returns text
language sql immutable strict parallel safe set search_path = ''
as $$
  select regexp_replace(
    regexp_replace(
      btrim(replace(regexp_replace(lower(normalize(raw, NFKD)), '[\u0300-\u036f]', '', 'g'), '&', ' and ')),
      '^the\s+', ''),
    '[^[:alnum:]]+', '', 'g')
$$;

create function private.faculties() returns text[]
language sql immutable parallel safe set search_path = ''
as $$ select array['Engineering', 'Science', 'Health Sciences', 'Business',
                   'Humanities', 'Social Sciences', 'Other', 'Prefer not to say'] $$;

-- 4. Tables ---------------------------------------------------------------------------

create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  username             text not null check (username ~ '^[A-Za-z0-9_]{3,16}$'),
  faculty              text check (faculty = any (private.faculties())),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  last_username_change timestamptz
);
create unique index profiles_username_unique on public.profiles (lower(username));

create table public.daily_games (
  id          uuid primary key default gen_random_uuid(),
  game_number int  not null unique check (game_number > 0),
  game_date   date not null unique,
  status      text not null default 'draft' check (status in ('draft', 'published')),
  created_at  timestamptz not null default now()
);

create table public.questions (
  id         uuid primary key default gen_random_uuid(),
  prompt     text not null check (btrim(prompt) <> ''),
  category   text not null check (btrim(category) <> ''),
  created_at timestamptz not null default now()
);

create table public.daily_game_questions (
  daily_game_id  uuid not null references public.daily_games (id) on delete cascade,
  question_id    uuid not null references public.questions (id),
  question_index smallint not null check (question_index between 0 and 6),
  primary key (daily_game_id, question_index),
  unique (daily_game_id, question_id)
);

create table public.accepted_answers (
  id                uuid primary key default gen_random_uuid(),
  question_id       uuid not null references public.questions (id) on delete cascade,
  display_answer    text not null,
  normalized_answer text not null generated always as (private.normalize_answer(display_answer)) stored
                    check (normalized_answer <> ''),
  rarity_tier       text not null references public.rarity_tiers (tier),
  depth_awarded     smallint check (depth_awarded between 1 and 1000),  -- null = the tier's depth
  unique (question_id, normalized_answer),
  unique (id, question_id)
);

-- Every spelling that counts, including the official one, so one lookup finds any of them.
create table public.answer_aliases (
  id                 uuid primary key default gen_random_uuid(),
  question_id        uuid not null,
  accepted_answer_id uuid not null,
  normalized_alias   text not null
    check (normalized_alias <> '' and normalized_alias = private.normalize_answer(normalized_alias)),
  unique (question_id, normalized_alias),  -- one spelling cannot mean two answers
  foreign key (accepted_answer_id, question_id)
    references public.accepted_answers (id, question_id) on delete cascade
);

create table public.dive_attempts (
  id                          uuid primary key default gen_random_uuid(),
  player_id                   uuid not null references public.profiles (id) on delete cascade,
  daily_game_id               uuid not null references public.daily_games (id),
  status                      text not null default 'active' check (status in ('active', 'completed')),
  total_depth                 smallint not null default 0 check (total_depth between 0 and 7000),
  started_at                  timestamptz not null,
  current_question_index      smallint default 0 check (current_question_index between 0 and 6),
  current_question_started_at timestamptz,
  current_question_deadline   timestamptz,
  wrong_guesses               smallint not null default 0,  -- on the current question
  completed_at                timestamptz,
  unique (player_id, daily_game_id),  -- one ranked dive per account per day
  check ((status = 'active') = (completed_at is null)),
  check ((status = 'active') = (current_question_index is not null
         and current_question_started_at is not null and current_question_deadline is not null))
);
create index dive_attempts_game on public.dive_attempts (daily_game_id) where status = 'completed';
create index dive_attempts_overdue on public.dive_attempts (current_question_deadline) where status = 'active';

create table public.dive_responses (
  id                 uuid primary key default gen_random_uuid(),
  dive_id            uuid not null references public.dive_attempts (id) on delete cascade,
  question_index     smallint not null check (question_index between 0 and 6),
  question_id        uuid not null references public.questions (id),
  accepted_answer_id uuid references public.accepted_answers (id),
  rarity_tier        text references public.rarity_tiers (tier),
  depth_awarded      smallint not null default 0 check (depth_awarded between 0 and 1000),
  timed_out          boolean not null,
  answered_at        timestamptz not null,
  unique (dive_id, question_index),  -- one scored response per question
  check (case when timed_out then accepted_answer_id is null and rarity_tier is null and depth_awarded = 0
              else accepted_answer_id is not null and rarity_tier is not null end)
);

-- A game can only be published with seven questions that each have an answer.
create function private.check_publishable() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'published' and (
    select count(*) from public.daily_game_questions gq
    where gq.daily_game_id = new.id
      and exists (select 1 from public.answer_aliases a where a.question_id = gq.question_id)
  ) <> 7 then
    raise exception 'Game for % needs 7 questions, each with an accepted answer, before publishing', new.game_date;
  end if;
  return new;
end $$;
create trigger check_publishable before insert or update of status on public.daily_games
  for each row execute function private.check_publishable();

-- 5. Adding content (SQL Editor only) ---------------------------------------------------

-- p_questions is a JSON array of 7 objects, in playing order:
--   { "prompt": "...", "category": "...",
--     "answers": [ { "answer": "Official Name", "tier": "rare", "aliases": ["short name"] } ] }
-- Stays a hidden draft unless p_publish is true. Publishing a future date is safe:
-- players only ever see today's game.
create function private.add_daily_game(p_game_date date, p_questions jsonb, p_publish boolean default false)
returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_game uuid; v_question uuid; v_answer uuid;
  q record; a record;
begin
  insert into public.daily_games (game_number, game_date)
  values ((select coalesce(max(game_number), 0) + 1 from public.daily_games), p_game_date)
  returning id into v_game;

  for q in select value, ordinality - 1 as idx from jsonb_array_elements(p_questions) with ordinality loop
    insert into public.questions (prompt, category)
    values (q.value ->> 'prompt', q.value ->> 'category') returning id into v_question;
    insert into public.daily_game_questions values (v_game, v_question, q.idx);

    for a in select value from jsonb_array_elements(q.value -> 'answers') loop
      insert into public.accepted_answers (question_id, display_answer, rarity_tier)
      values (v_question, a.value ->> 'answer', a.value ->> 'tier') returning id into v_answer;

      insert into public.answer_aliases (question_id, accepted_answer_id, normalized_alias)
      select distinct v_question, v_answer, private.normalize_answer(s)
      from (select a.value ->> 'answer' union all
            select jsonb_array_elements_text(coalesce(a.value -> 'aliases', '[]'))) as spellings (s);
    end loop;
  end loop;

  if p_publish then
    update public.daily_games set status = 'published' where id = v_game;
  end if;
  return v_game;
end $$;

-- 6. Gameplay helpers ---------------------------------------------------------------------

create function private.ok(p_data jsonb) returns jsonb
language sql immutable set search_path = ''
as $$ select jsonb_build_object('data', p_data, 'error', null) $$;

create function private.fail(p_code text, p_message text) returns jsonb
language sql immutable set search_path = ''
as $$ select jsonb_build_object('data', null, 'error', jsonb_build_object('code', p_code, 'message', p_message)) $$;

create function private.unauthorized() returns jsonb
language sql immutable set search_path = ''
as $$ select private.fail('UNAUTHORIZED', 'Sign in before calling this.') $$;

-- Records the result of the current question, then schedules the next one or ends the dive.
-- The caller must hold the row lock.
create function private.finish_question(
  d public.dive_attempts, p_at timestamptz, p_answer_id uuid, p_tier text, p_depth int
) returns public.dive_attempts
language plpgsql set search_path = ''
as $$
declare s public.game_settings;
begin
  select * into s from public.game_settings;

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
      current_question_started_at = p_at + make_interval(secs => s.transition_seconds),
      current_question_deadline = p_at + make_interval(secs => s.transition_seconds + s.question_seconds)
    where id = d.id returning * into d;
  end if;
  return d;
end $$;

-- Times out every question whose deadline has passed. The clock never pauses, so this
-- also plays out dives whose player has left. The caller must hold the row lock.
create function private.settle(d public.dive_attempts) returns public.dive_attempts
language plpgsql set search_path = ''
as $$
begin
  while d.status = 'active' and d.current_question_deadline <= private.clock() loop
    d := private.finish_question(d, d.current_question_deadline, null, null, 0);
  end loop;
  return d;
end $$;

-- Finishes abandoned dives so rankings include them. Skips dives in use right now.
create function private.settle_overdue() returns void
language plpgsql set search_path = ''
as $$
declare d public.dive_attempts;
begin
  for d in select * from public.dive_attempts
           where status = 'active' and current_question_deadline <= private.clock()
           for update skip locked loop
    perform private.settle(d);
  end loop;
end $$;

-- Locks and settles one of the player's dives. Returns null if it is not theirs.
create function private.lock_dive(p_player uuid, p_dive_id uuid) returns public.dive_attempts
language plpgsql set search_path = ''
as $$
declare d public.dive_attempts;
begin
  select * into d from public.dive_attempts where id = p_dive_id and player_id = p_player for update;
  if not found then return null; end if;
  return private.settle(d);
end $$;

-- What the player may see: finished questions and the current one, never later ones.
create function private.dive_state(p_dive_id uuid) returns jsonb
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
      where gq.daily_game_id = d.daily_game_id and gq.question_index = d.current_question_index),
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

-- 7. Profile helpers -------------------------------------------------------------------------

create function private.profile_json(p_player uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'playerId', p.id, 'username', p.username, 'faculty', p.faculty,
    'createdAt', private.iso(p.created_at),
    'usernameChangeAllowedAt', private.iso(
      p.last_username_change + make_interval(days => s.username_change_days)))
  from public.profiles p cross join public.game_settings s where p.id = p_player
$$;

-- Returns an error envelope, or null when the values are acceptable.
create function private.check_profile_input(p_username text, p_faculty text) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare v_plain text;
begin
  if p_username is null or p_username !~ '^[A-Za-z0-9_]{3,16}$' then
    return private.fail('INVALID_USERNAME', 'Use 3 to 16 letters, numbers or underscores.');
  end if;
  v_plain := replace(lower(p_username), '_', '');
  if exists (
    select 1 from public.blocked_usernames b,
      unnest(array[v_plain, regexp_replace(v_plain, '\d+$', '')]) as candidate,
      translate(candidate, '0134578', 'oieastb') as word
    where word = b.term or (b.anywhere and strpos(word, b.term) > 0)
  ) then
    return private.fail('INVALID_USERNAME', 'That username is not available. Try another.');
  end if;
  if p_faculty is not null and p_faculty <> all (private.faculties()) then
    return private.fail('INVALID_FACULTY', 'Choose a faculty from the list, or leave it empty.');
  end if;
  return null;
end $$;

-- 8. Ranking and statistics helpers -------------------------------------------------------------

-- Every player's total over a range of game dates. Ties share a rank (1, 1, 3).
create function private.standings(p_from date, p_to date)
returns table (player_id uuid, username text, faculty text, depth int, dives int, finished timestamptz,
               place int, players int, percent_beaten numeric)
language sql stable set search_path = ''
as $$
  with totals as (
    select d.player_id, sum(d.total_depth)::int as depth, count(*)::int as dives, max(d.completed_at) as finished
    from public.dive_attempts d join public.daily_games g on g.id = d.daily_game_id
    where d.status = 'completed' and g.game_date between p_from and p_to
    group by d.player_id
  )
  select t.player_id, p.username, nullif(p.faculty, 'Prefer not to say'), t.depth, t.dives, t.finished,
    (rank() over (order by t.depth desc))::int,
    (count(*) over ())::int,
    -- Players strictly below, out of everyone else. Null when there is nobody else.
    round(100.0 * (count(*) over () - count(*) over (order by t.depth desc))
          / nullif(count(*) over () - 1, 0), 1)
  from totals t join public.profiles p on p.id = t.player_id
$$;

create function private.board(p_from date, p_to date, p_player uuid) returns jsonb
language sql stable set search_path = ''
as $$
  with s as materialized (select * from private.standings(p_from, p_to))
  select jsonb_build_object(
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', place, 'username', username, 'faculty', faculty, 'depth', depth,
        'completedDives', dives, 'isYou', player_id = p_player
      ) order by place, finished, username)
      from (select * from s order by place, finished, username limit 50) top), '[]'),
    'you', (
      select jsonb_build_object(
        'rank', place, 'username', username, 'faculty', faculty, 'depth', depth,
        'completedDives', dives, 'percentBeaten', percent_beaten)
      from s where player_id = p_player),
    'totalPlayers', (select count(*) from s))
$$;

create function private.player_stats(p_player uuid) returns jsonb
language sql stable set search_path = ''
as $$
  with games as (  -- numbered, so a day with no published game cannot break a streak
    select id, game_date, row_number() over (order by game_date) as n
    from public.daily_games where status = 'published' and game_date <= private.today()
  ),
  mine as (
    select g.n, g.game_date, d.total_depth
    from public.dive_attempts d join games g on g.id = d.daily_game_id
    where d.player_id = p_player and d.status = 'completed'
  ),
  runs as (
    select count(*) as days, max(n) as last_n
    from (select n, n - row_number() over (order by n) as run from mine) x group by run
  ),
  -- The latest game a player must have finished to keep a streak: not today's.
  required as (select coalesce(max(n), 0) as n from games where game_date < private.today()),
  latest as (select * from mine order by n desc limit 1),
  today as (select * from private.standings(private.today(), private.today()) where player_id = p_player)
  select jsonb_build_object(
    'currentStreak', coalesce((select max(days) from runs, required where last_n >= required.n), 0),
    'longestStreak', coalesce((select max(days) from runs), 0),
    'personalBestDepth', (select max(total_depth) from mine),
    'averageDepth', (select round(avg(total_depth))::int from mine),
    'totalCompletedDives', (select count(*) from mine),
    'dailyRank', (select place from today),
    'dailyPercentBeaten', (select percent_beaten from today),
    'latestDiveIsPersonalBest', coalesce((
      select l.total_depth > coalesce((select max(m.total_depth) from mine m where m.n < l.n), 0)
      from latest l), false))
$$;

-- 9. API: profile ---------------------------------------------------------------------------------

create function public.initialize_player() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_player uuid := auth.uid();
begin
  -- A saved session can outlive its account, for example after a cleanup of old players.
  if v_player is null or not exists (select 1 from auth.users where id = v_player) then
    return private.unauthorized();
  end if;
  return private.ok(jsonb_build_object('playerId', v_player, 'profile', private.profile_json(v_player)));
end $$;

create function public.get_profile() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_player uuid := auth.uid(); v_profile jsonb;
begin
  if v_player is null then return private.unauthorized(); end if;
  v_profile := private.profile_json(v_player);
  if v_profile is null then
    return private.fail('PROFILE_NOT_FOUND', 'Create a profile first.');
  end if;
  return private.ok(v_profile);
end $$;

create function public.create_profile(p_username text, p_faculty text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_player uuid := auth.uid(); v_error jsonb; v_constraint text;
begin
  if v_player is null then return private.unauthorized(); end if;
  v_error := private.check_profile_input(p_username, p_faculty);
  if v_error is not null then return v_error; end if;

  insert into public.profiles (id, username, faculty) values (v_player, p_username, p_faculty);
  return private.ok(private.profile_json(v_player));
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'profiles_username_unique' then
      return private.fail('USERNAME_TAKEN', 'That username is taken.');
    end if;
    return private.fail('PROFILE_EXISTS', 'You already have a profile. Update it instead.');
  when foreign_key_violation then
    return private.unauthorized();
end $$;

create function public.update_profile(p_username text, p_faculty text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player uuid := auth.uid(); v_error jsonb; p public.profiles; v_days int;
begin
  if v_player is null then return private.unauthorized(); end if;
  select * into p from public.profiles where id = v_player for update;
  if not found then return private.fail('PROFILE_NOT_FOUND', 'Create a profile first.'); end if;
  v_error := private.check_profile_input(p_username, p_faculty);
  if v_error is not null then return v_error; end if;

  if p_username <> p.username then
    select username_change_days into v_days from public.game_settings;
    if p.last_username_change + make_interval(days => v_days) > private.clock() then
      return private.fail('RATE_LIMITED', format('You can change your username once every %s days.', v_days));
    end if;
    p.last_username_change := private.clock();
  end if;

  update public.profiles set username = p_username, faculty = p_faculty,
    last_username_change = p.last_username_change, updated_at = private.clock()
  where id = v_player;
  return private.ok(private.profile_json(v_player));
exception when unique_violation then
  return private.fail('USERNAME_TAKEN', 'That username is taken.');
end $$;

-- 10. API: diving -----------------------------------------------------------------------------------

create function public.get_daily_status() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player uuid := auth.uid(); v_today date := private.today();
  g public.daily_games; d public.dive_attempts; s public.game_settings;
begin
  if v_player is null then return private.unauthorized(); end if;
  select * into s from public.game_settings;

  -- An unfinished dive comes first, even if midnight has passed since it began.
  select * into d from public.dive_attempts where player_id = v_player and status = 'active'
  order by started_at limit 1 for update;
  if found then d := private.settle(d); end if;

  if d.status = 'active' then
    select * into g from public.daily_games where id = d.daily_game_id;
  else
    select * into g from public.daily_games where game_date = v_today and status = 'published';
    if not found then return private.fail('NO_DAILY_GAME', 'There is no game today.'); end if;
    select * into d from public.dive_attempts where player_id = v_player and daily_game_id = g.id;
  end if;

  return private.ok(jsonb_build_object(
    'gameNumber', g.game_number,
    'gameDate', g.game_date,
    'questionCount', 7,
    'secondsPerQuestion', s.question_seconds,
    'diveStatus', coalesce(d.status, 'not_started'),
    'dive', private.dive_state(d.id),
    'hasProfile', exists (select 1 from public.profiles where id = v_player),
    'nextGameAt', private.iso(private.midnight(v_today + 1)),
    'serverTime', private.iso(private.clock())));
end $$;

create function public.start_daily_dive() returns jsonb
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
    if d.status = 'active' then return private.ok(private.dive_state(d.id)); end if;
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

create function public.submit_answer(p_dive_id uuid, p_question_index int, p_answer text) returns jsonb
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
  join public.answer_aliases al on al.question_id = gq.question_id and al.normalized_alias = v_key
  join public.accepted_answers aa on aa.id = al.accepted_answer_id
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

create function public.timeout_question(p_dive_id uuid, p_question_index int) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_player uuid := auth.uid(); d public.dive_attempts;
begin
  if v_player is null then return private.unauthorized(); end if;
  d := private.lock_dive(v_player, p_dive_id);
  if d.id is null then return private.fail('DIVE_NOT_FOUND', 'That dive does not exist.'); end if;
  if p_question_index is null or p_question_index not between 0 and coalesce(d.current_question_index, 6) then
    return private.fail('INVALID_QUESTION_INDEX', 'That question has not been reached.');
  end if;
  return private.ok(jsonb_build_object(
    'timedOut', exists (select 1 from public.dive_responses
                        where dive_id = d.id and question_index = p_question_index and timed_out),
    'dive', private.dive_state(d.id)));
end $$;

create function public.get_dive_results(p_dive_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_player uuid := auth.uid(); d public.dive_attempts; v_date date; r record;
begin
  if v_player is null then return private.unauthorized(); end if;
  d := private.lock_dive(v_player, p_dive_id);
  if d.id is null then return private.fail('DIVE_NOT_FOUND', 'That dive does not exist.'); end if;
  if d.status = 'active' then
    return private.fail('DIVE_NOT_COMPLETED', 'Finish the dive to see its results.');
  end if;

  perform private.settle_overdue();
  select game_date into v_date from public.daily_games where id = d.daily_game_id;
  select * into r from private.standings(v_date, v_date) where player_id = v_player;
  return private.ok(jsonb_build_object(
    'dive', private.dive_state(d.id),
    'rank', r.place,
    'totalPlayers', r.players,
    'percentBeaten', r.percent_beaten,
    'isPersonalBest', d.total_depth > coalesce((
      select max(o.total_depth) from public.dive_attempts o
      join public.daily_games g on g.id = o.daily_game_id
      where o.player_id = v_player and o.status = 'completed' and g.game_date < v_date), 0),
    'stats', private.player_stats(v_player)));
end $$;

-- 11. API: leaderboards and history --------------------------------------------------------------------

create function public.get_daily_leaderboard() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_today date := private.today(); v_number int;
begin
  if auth.uid() is null then return private.unauthorized(); end if;
  select game_number into v_number from public.daily_games where game_date = v_today and status = 'published';
  if not found then return private.fail('NO_DAILY_GAME', 'There is no game today.'); end if;
  perform private.settle_overdue();
  return private.ok(private.board(v_today, v_today, auth.uid()) || jsonb_build_object(
    'gameNumber', v_number, 'gameDate', v_today, 'resetsAt', private.iso(private.midnight(v_today + 1))));
end $$;

create function public.get_weekly_leaderboard() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_monday date := date_trunc('week', private.today()::timestamp)::date;
begin
  if auth.uid() is null then return private.unauthorized(); end if;
  perform private.settle_overdue();
  return private.ok(private.board(v_monday, v_monday + 6, auth.uid()) || jsonb_build_object(
    'weekStart', v_monday, 'weekEnd', v_monday + 6, 'resetsAt', private.iso(private.midnight(v_monday + 7))));
end $$;

create function public.get_faculty_leaderboard() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_today date := private.today(); v_min int;
begin
  if auth.uid() is null then return private.unauthorized(); end if;
  if not exists (select 1 from public.daily_games where game_date = v_today and status = 'published') then
    return private.fail('NO_DAILY_GAME', 'There is no game today.');
  end if;
  perform private.settle_overdue();
  select faculty_min_players into v_min from public.game_settings;
  return private.ok(jsonb_build_object(
    'gameDate', v_today,
    'minimumParticipants', v_min,
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', place, 'faculty', faculty, 'averageDepth', average, 'participants', participants
      ) order by place, faculty)
      from (
        select faculty, round(avg(depth))::int as average, count(*)::int as participants,
          rank() over (order by round(avg(depth)) desc) as place
        from private.standings(v_today, v_today)
        where faculty is not null group by faculty having count(*) >= v_min
      ) f), '[]'),
    'resetsAt', private.iso(private.midnight(v_today + 1))));
end $$;

create function public.get_dive_history() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_player uuid := auth.uid();
begin
  if v_player is null then return private.unauthorized(); end if;
  perform private.settle_overdue();
  return private.ok(jsonb_build_object(
    'stats', private.player_stats(v_player),
    'dives', coalesce((
      select jsonb_agg(jsonb_build_object(
        'diveId', id, 'gameNumber', game_number, 'gameDate', game_date, 'totalDepth', total_depth,
        'questionsAnswered', answered, 'completedAt', private.iso(completed_at)) order by game_date desc)
      from (
        select d.id, g.game_number, g.game_date, d.total_depth, d.completed_at,
          (select count(*) from public.dive_responses r where r.dive_id = d.id and not r.timed_out) as answered
        from public.dive_attempts d join public.daily_games g on g.id = d.daily_game_id
        where d.player_id = v_player and d.status = 'completed'
        order by g.game_date desc limit 30
      ) recent), '[]')));
end $$;

-- 12. Security -------------------------------------------------------------------------------------------
-- Row Level Security with no policies denies the browser every row of every table.
-- Players only reach the functions granted at the end.

do $$
declare t text;
begin
  foreach t in array array['game_settings', 'rarity_tiers', 'blocked_usernames', 'profiles', 'daily_games',
    'questions', 'daily_game_questions', 'accepted_answers', 'answer_aliases', 'dive_attempts', 'dive_responses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

revoke all on schema private, legacy from public, anon, authenticated;
revoke execute on all functions in schema private, legacy from public, anon, authenticated;

revoke execute on function
  public.initialize_player(), public.get_profile(), public.create_profile(text, text),
  public.update_profile(text, text), public.get_daily_status(), public.start_daily_dive(),
  public.submit_answer(uuid, int, text), public.timeout_question(uuid, int), public.get_dive_results(uuid),
  public.get_daily_leaderboard(), public.get_weekly_leaderboard(), public.get_faculty_leaderboard(),
  public.get_dive_history()
from public, anon;

grant execute on function
  public.initialize_player(), public.get_profile(), public.create_profile(text, text),
  public.update_profile(text, text), public.get_daily_status(), public.start_daily_dive(),
  public.submit_answer(uuid, int, text), public.timeout_question(uuid, int), public.get_dive_results(uuid),
  public.get_daily_leaderboard(), public.get_weekly_leaderboard(), public.get_faculty_leaderboard(),
  public.get_dive_history()
to authenticated;
