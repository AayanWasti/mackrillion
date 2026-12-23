# Frontend integration

Run npm ci and npm run dev. Development defaults to the local demo. Copy .env.example to .env.local and set VITE_USE_MOCK=false plus the project URL and sb_publishable_ key for real data. Restart Vite after changing environment values. Production always selects the live service. Enable anonymous sign ins on the project. Never configure a service role or secret key in Vite.

## Contract for the backend developer

src/api.ts defines the 13 client methods, response types and envelopes. src/supabase.ts maps the two existing migrations to these methods. Anonymous identity comes from the Supabase client session. RPCs should use auth.uid() and enforce authorization. RPCs may return the typed payload directly or use the shared data/error envelope. We still need agreement on the following additions.

* get_today and start_question(p_question_id) return Day. submit_answer(p_question_id,p_answer) returns an outcome and today: Day. Preserve the existing question order and open/ready/answered/timed_out statuses. Question indexes 0 through 6 map to the ordered UUIDs. Add dive_id (UUID, null until started), total_depth and each result.depth (integer metres). Supply category when available. Return ISO UTC server_time, next_challenge_at for Toronto midnight, and ends_at for the one open question. Enforce 25 seconds and one dive per anonymous user per Toronto day. Return the same dive on retries. get_today must resolve expired questions. Errors INVALID_ANSWER should leave the current question open. The client calls start_question only when ready to display each prompt.
* get_profile returns Profile or null. create_profile and update_profile take p_username and p_faculty and return Profile. Validate the username and enforce case-insensitive uniqueness atomically. Return USERNAME_TAKEN for conflicts. Faculty is nullable. Do not publish a private faculty selection. Provide streak, longest, best, count, average and nullable daily rank.
* get_dive_results(p_dive_id) returns Log including number, depth, rank, players, beaten (0 to 100), streak, best, personalBest, faculty and seven ordered question results including the tier. get_dive_history returns History (newest first).
* get_daily_leaderboard, get_weekly_leaderboard and get_faculty_leaderboard return Board with at most 50 sorted entries and own (including players outside the first 50, null when unranked). Include id, username, faculty, rank and depth in individual rows. Weekly depth is cumulative for the current Toronto week. Faculty rows contain faculty, rank, depth (daily average) and players. Exclude unassigned and private faculty choices. Tie handling, rank, percent beaten, streaks and all depth values are server decisions.

## Local fixtures

Development uses src/mock.ts and src/game.ts only. The Demo badge indicates simulated competition. State persists per browser under mac.dev.v2. Clear that demo key for a fresh test account. MillsOwl is a reserved fixture name for testing availability. Sample prompts repeat daily. The mock cannot enforce cross-browser uniqueness or protect rankings.
