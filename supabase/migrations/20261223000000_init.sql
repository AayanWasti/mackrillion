-- MacKrillion backend v1: tables, validation, scoring and the two API functions.
-- DRAFT: implements the API contract. Run once on an empty Supabase project.

-- Tables ---------------------------------------------------------------------

-- Daily rotation: a question is live on its play_date (Toronto) and no other day.
create table public.questions (
  id         uuid primary key default gen_random_uuid(),
  play_date  date not null,
  position   smallint not null check (position > 0),
  prompt     text not null,
  unique (play_date, position)
);

create table public.accepted_answers (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  answer      text not null,
  points      smallint not null check (points between 1 and 100),
  unique (id, question_id)
);

-- Turns "  The Mills-Library! " into "mills library" so spellings compare equal.
create function public.normalize_answer(raw text) returns text
language sql immutable strict parallel safe set search_path = ''
as $$
  select regexp_replace(btrim(regexp_replace(
    regexp_replace(
      replace(regexp_replace(lower(normalize(raw, NFKD)), '[\u0300-\u036f''’.]', '', 'g'), '&', ' and '),
      '[^[:alnum:]]+', ' ', 'g'),
    '\s+', ' ', 'g')), '^the ', '')
$$;

-- Every spelling that counts, including the official one.
create table public.answer_aliases (
  question_id uuid not null,
  answer_id   uuid not null,
  alias       text not null,
  alias_key   text not null generated always as (public.normalize_answer(alias)) stored,
  check (alias_key <> ''),
  primary key (question_id, alias_key),  -- one spelling cannot mean two answers
  foreign key (answer_id, question_id)
    references public.accepted_answers (id, question_id) on delete cascade
);

-- Every guess. Wrong ones have no answer_id; they feed the rate limit and show
-- which aliases are missing.
create table public.submissions (
  id          bigint generated always as identity primary key,
  player_id   uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  guess       text not null,
  answer_id   uuid references public.accepted_answers (id),
  created_at  timestamptz not null default now()
);
create unique index one_correct_answer_per_question
  on public.submissions (player_id, question_id) where answer_id is not null;
create index submissions_recent on public.submissions (player_id, created_at);

-- Adding content (run from the SQL editor) -------------------------------------
-- select public.add_answer('<question id>', 'Official Name', 45, array['abbr', 'nickname']);

create function public.add_answer(
  p_question_id uuid, p_answer text, p_points int, p_aliases text[] default '{}'
) returns uuid
language plpgsql set search_path = ''
as $$
declare v_id uuid;
begin
  insert into public.accepted_answers (question_id, answer, points)
  values (p_question_id, p_answer, p_points) returning id into v_id;

  insert into public.answer_aliases (question_id, answer_id, alias)
  select distinct on (public.normalize_answer(a)) p_question_id, v_id, a
  from unnest(array_prepend(p_answer, p_aliases)) as a;
  return v_id;
end $$;

-- API ------------------------------------------------------------------------

create function public.tier_for(points int) returns text
language sql immutable set search_path = ''
as $$
  select case when points >= 90 then 'legendary' when points >= 70 then 'rare'
              when points >= 40 then 'uncommon' else 'common' end
$$;

create function public.get_today() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_player uuid := auth.uid();
  v_today  date := (now() at time zone 'America/Toronto')::date;
  v_iso    constant text := 'YYYY-MM-DD"T"HH24:MI:SS"Z"';
  v_result jsonb;
begin
  if v_player is null then
    raise sqlstate 'PT401' using message = 'NOT_SIGNED_IN';
  end if;

  -- Players answer in order, so show answered questions and the current one only.
  with day as (
    select q.id, q.position, q.prompt, a.answer, a.points,
      a.id is not null as answered,
      count(*) filter (where a.id is null) over (order by q.position) as open_so_far
    from public.questions q
    left join public.submissions s
      on s.question_id = q.id and s.player_id = v_player and s.answer_id is not null
    left join public.accepted_answers a on a.id = s.answer_id
    where q.play_date = v_today
  )
  select jsonb_build_object(
    'challenge_date', v_today,
    'server_time', to_char(now() at time zone 'UTC', v_iso),
    'next_challenge_at',
      to_char(((v_today + 1)::timestamp at time zone 'America/Toronto') at time zone 'UTC', v_iso),
    'questions', jsonb_agg(jsonb_build_object(
      'id', d.id,
      'position', d.position,
      'prompt', d.prompt,
      'status', case when d.answered then 'answered' else 'open' end,
      'result', case when d.answered then jsonb_build_object(
        'answer', d.answer, 'points', d.points, 'tier', public.tier_for(d.points)) end
    ) order by d.position) filter (where d.open_so_far <= 1),
    'total_questions', count(*),
    'total_points', coalesce(sum(d.points), 0),
    'max_points', count(*) * 100,
    'completed', bool_and(d.answered)
  ) into v_result
  from day d
  having count(*) > 0;

  if v_result is null then
    raise sqlstate 'PT404' using message = 'NO_CHALLENGE';
  end if;
  return v_result;
end $$;

create function public.submit_answer(p_question_id uuid, p_answer text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_player    uuid := auth.uid();
  v_today     date := (now() at time zone 'America/Toronto')::date;
  v_guess     text := btrim(coalesce(p_answer, ''));
  v_play_date date;
  v_position  smallint;
  v_answer_id uuid;
begin
  if v_player is null then
    raise sqlstate 'PT401' using message = 'NOT_SIGNED_IN';
  end if;
  if length(v_guess) > 80 or public.normalize_answer(v_guess) = '' then
    raise sqlstate 'PT400' using message = 'INVALID_ANSWER';
  end if;

  select play_date, position into v_play_date, v_position from public.questions where id = p_question_id;
  if v_play_date is null or v_play_date > v_today then  -- never hint at future questions
    raise sqlstate 'PT404' using message = 'QUESTION_NOT_FOUND';
  elsif v_play_date < v_today then
    raise sqlstate 'PT409' using message = 'DAY_CLOSED';
  end if;

  -- One guess at a time per player, so parallel requests cannot dodge the checks below.
  perform pg_advisory_xact_lock(hashtextextended(v_player::text, 0));

  if exists (select 1 from public.submissions
             where player_id = v_player and question_id = p_question_id
               and answer_id is not null) then
    raise sqlstate 'PT409' using message = 'QUESTION_CLOSED';
  end if;

  -- Answer in order: a question the player has not reached yet does not exist for them.
  if exists (select 1 from public.questions q
             where q.play_date = v_play_date and q.position < v_position
               and not exists (select 1 from public.submissions s
                               where s.player_id = v_player and s.question_id = q.id
                                 and s.answer_id is not null)) then
    raise sqlstate 'PT404' using message = 'QUESTION_NOT_FOUND';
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

-- Security ---------------------------------------------------------------------
-- Row Level Security with no policies: the browser cannot touch any table.

alter table public.questions        enable row level security;
alter table public.accepted_answers enable row level security;
alter table public.answer_aliases   enable row level security;
alter table public.submissions      enable row level security;

revoke all on public.questions, public.accepted_answers,
  public.answer_aliases, public.submissions from public, anon, authenticated;

revoke execute on function
  public.normalize_answer(text), public.tier_for(int),
  public.add_answer(uuid, text, int, text[]),
  public.get_today(), public.submit_answer(uuid, text)
from public, anon, authenticated;

grant execute on function public.get_today(), public.submit_answer(uuid, text) to authenticated;
