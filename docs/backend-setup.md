# Backend setup, testing and limits

Everything runs in Postgres functions on Supabase's free plan. There are no Edge Functions, scheduled jobs or paid services.

## Set up the live project

The migrations do not change dashboard settings. Steps 2 to 4 are manual.

1. **Run the migrations** in the SQL Editor, each once and in this order. Skip any you have already run.
   1. `supabase/migrations/20261223000000_init.sql`
   2. `supabase/migrations/20261223220000_question_timer.sql`
   3. `supabase/migrations/20261224000000_daily_dives.sql`
   4. `supabase/migrations/20261224200000_username_filter.sql`
   5. `supabase/migrations/20261225060000_singular_plural.sql`
   6. `supabase/migrations/20261225070000_did_you_mean.sql`
   7. `supabase/migrations/20261225230000_username_filter_v2.sql`
   8. `supabase/migrations/20261229210000_start_next_question.sql`. Run it before deploying a frontend that calls `startNextQuestion()`
   9. `supabase/migrations/20261229220000_faculty_all_time.sql`

   The third replaces the first version of the game. It moves the old tables, with any questions in them, to a schema called `legacy` that the game does not use.
2. **Turn on anonymous sign-ins** on the [Auth providers page](https://supabase.com/dashboard/project/_/auth/providers).
3. **Raise the anonymous sign-in limit** under Authentication rate limits. The default is [30 per hour for each IP address](https://supabase.com/docs/guides/auth/auth-anonymous), and students on campus Wi-Fi may share one.
4. **Consider CAPTCHA** before sharing the game widely. [Supabase recommends it](https://supabase.com/docs/guides/auth/auth-anonymous) for anonymous sign-ins and supports [Cloudflare Turnstile and hCaptcha](https://supabase.com/docs/guides/auth/auth-captcha). Turning it on makes every sign-in need a token, so first add the widget to the frontend and pass its token to `initializePlayer(token)`. This has not been tested here.
5. **Add questions**, as described next.

## Add daily games

Run this in the SQL Editor, once per day of questions. Keep real answers out of this repository.

```sql
select private.add_daily_game('2027-01-05', $json$[
  { "prompt": "...", "category": "...", "answers": [
    { "answer": "Official Name", "tier": "rare", "aliases": ["short name"] }
  ] }
]$json$, false);
```

A game needs exactly seven questions, in playing order. It stays a hidden draft until published:

```sql
update public.daily_games set status = 'published' where game_date = '2027-01-05';
```

Publishing ahead is safe, because players only receive today's game. Do not edit a game's questions or answers once its day has started.

### Singular and plural

The singular and the plural of every answer and alias both count, so list only one of them. A spelling on the list always wins, and a guess whose other form fits two answers counts for neither. Only the last word changes: `chicken wing` finds `Chicken wings`, but `student centre` does not find `Students Centre`, so add an alias for that.

Course codes and names that end in `s`, such as Texas, are left alone. To add a name that is not a plural, or an unusual plural:

```sql
insert into private.word_forms (singular, plural) values ('cairns', 'cairns'), ('ox', 'oxen');
```

To see what a guess would score as on a given day (questions count from 0):

```sql
select a.display_answer from public.daily_games g
join public.daily_game_questions q on q.daily_game_id = g.id and q.question_index = 0
join public.accepted_answers a on a.id = private.match_answer(q.question_id, 'your guess')
where g.game_date = '2027-01-05';
```

### Typos

A wrong guess that is one typo away from an answer (two typos in guesses of 10 letters or more) comes back with that answer to confirm. Guesses under five letters, guesses with a digit such as course codes, and guesses equally close to two answers never do, so list common misspellings of those as aliases. To see what a guess would bring up, use the query above with `private.suggest_answer(q.question_id, 'your guess')` in the `select`, and leave out the `accepted_answers` join.

## Change the rules

```sql
update public.game_settings set question_seconds = 30;            -- also intro_seconds,
                                                                  -- guesses_per_question, username_change_days,
                                                                  -- faculty_min_players
update public.rarity_tiers set depth = 500 where tier = 'rare';   -- finished dives keep their depth
insert into public.blocked_usernames (term, match) values ('newterm', 'word');
```

Usernames are checked against `blocked_usernames`. `match` says how a term counts:

- `name`: only as the whole username
- `word`: as a separate word in it
- `start`: at the start of a word in it
- `anywhere`: even inside a longer word
- `strict`: anywhere in the name, even through underscores, capitals and look-alike letters. Only for the worst words
- `allowed`: an ordinary word or name that would otherwise be caught, written as one word
- `phrase`: the same, but its words may be separated (`Moby_Dick`)

Be careful with `allowed`: it hides that text from the check, so a term that starts or ends like a blocked word can let the blocked word through.

Write each term once in small letters. Number swaps such as `sh1t`, stretched letters, underscores, capitals and a final `s` are handled. The list is English and cannot catch everything, so check the leaderboards now and then. To test a name, and to rename a player:

```sql
select private.is_blocked_username('Some_Name');
update public.profiles set username = 'renamed_1' where lower(username) = 'bad_name';
```

## Test

The tests need the [Supabase CLI](https://supabase.com/docs/guides/local-development) and Docker. The concurrency test also needs `psql` and Bash (Git Bash or WSL on Windows).

```sh
npx supabase init       # first time only; keep the existing files
npx supabase start
npx supabase db reset   # runs the migrations, then loads supabase/seed.sql
npx supabase test db    # 430 checks
bash supabase/tests/concurrency.sh
```

To use the frontend with the local database, set `enable_anonymous_sign_ins = true` under `[auth]` in `supabase/config.toml` and restart.

`supabase/seed.sql` holds sample questions for development only. Do not run it on the live project.

## What has been tested

| Area | Status |
| --- | --- |
| Migrations on top of the first version, with its data in place | Tested on Postgres 16 |
| Profiles, gameplay, timing, rankings, streaks, clock changes, permissions | 164 automated checks pass |
| Username filter; singular and plural answers | 188 and 48 automated checks pass |
| Simultaneous usernames, starts, answers, next questions and guesses | Concurrency test passes |
| `shared/mackrillion-api.ts` with `@supabase/supabase-js` | Tested through PostgREST 16.8 with a stand-in for Supabase Auth |
| The hosted Supabase project, its Auth service and the Supabase CLI commands above | **Not tested yet** |
| CAPTCHA | **Not tested** |

## Security

- Every table has Row Level Security on with no policies, and no grants to players. The browser cannot read or write any table.
- Players can call only the 14 documented functions. Each one identifies the player from their session, not from an argument.
- Answers are never sent, except the player's own accepted ones. Later prompts are not sent until reached.
- Leaderboards contain no player ids.
- The frontend uses only the publishable key. Keep secret keys out of the repository and Vercel's `VITE_` variables.

## Limits of anonymous accounts

- Clearing browser storage, using a private window or switching device creates a new account. That person can dive again and appear twice in rankings. CAPTCHA and sign-in limits slow this down but cannot stop it.
- A player who loses their session cannot recover their username or streak.
- Usernames and faculties are self-reported. Do not describe players as verified McMaster students.

## Upkeep

- Supabase [does not delete anonymous users automatically](https://supabase.com/docs/guides/auth/auth-anonymous). This removes old accounts that never chose a username, so rankings are unaffected:

  ```sql
  delete from auth.users u
  where u.is_anonymous and u.created_at < now() - interval '30 days'
    and not exists (select 1 from public.profiles p where p.id = u.id);
  ```

- [Free projects pause after a week without activity](https://supabase.com/pricing). Check that the project is awake before sharing the game after a quiet spell.
- Once the old questions are no longer needed: `drop schema legacy cascade;`
