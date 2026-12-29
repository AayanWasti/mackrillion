# MacKrillion backend API

The browser calls 14 functions through the official Supabase client. The server decides the questions, timing, depth and rankings; the frontend displays them.

- Exact request and response types: [`shared/api-contract.ts`](../shared/api-contract.ts)
- Ready-made client: [`shared/mackrillion-api.ts`](../shared/mackrillion-api.ts)
- Setup, testing and limits: [`backend-setup.md`](backend-setup.md)

## Frontend integration guide

1. Run `npm install @supabase/supabase-js`, and copy `.env.example` to `.env.local` with the project's values.
2. Copy both files from `shared/` into `src/`, and create the client once:

   ```ts
   import { createClient } from '@supabase/supabase-js'
   import { createMacKrillionApi } from './mackrillion-api'

   export const api = createMacKrillionApi(createClient(
     import.meta.env.VITE_SUPABASE_URL,
     import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
   ))
   ```

3. On page load, call `initializePlayer()`. If `profile` is null, show the username form and call `createProfile()`.
4. Call `getDailyStatus()`. If `diveStatus` is `active`, resume from `dive`: show `currentQuestion`, or if `nextQuestionIndex` is set, the last of `responses` with a "Next question" button. Do not call `startDailyDive()` to resume, because it also starts a waiting question. If it is `completed`, show results.
5. On "Start dive", call `startDailyDive()` and show `currentQuestion`.
6. Send each answer with `submitAnswer(diveId, questionIndex, answer)`:
   - `correct: false` means it is not an accepted answer. Let the player try again. If `suggestion` is set, ask "Did you mean ...?" first: on a yes, call `submitAnswer()` with that text, and on a no, make no call. Capitals, accents and punctuation are ignored, and the singular and plural of an answer both count.
   - `correct: true` means play the descent for `depthAwarded`, then show a "Next question" button. No clock is running.
7. When the countdown reaches zero, call `timeoutQuestion(diveId, questionIndex)`. If `timedOut` is false and that question is still current, call it again after half a second. Then show the same button.
8. When the player taps it, call `startNextQuestion(diveId, dive.nextQuestionIndex)` and show `currentQuestion`.
9. When `dive.status` is `completed`, call `getDiveResults(diveId)`.

These calls replace `src/game.ts`, which should not ship in the live game because it contains an answer key.

### Countdown

Every `Dive` includes `serverTime`. Work out the offset when a response arrives, then count down from it. A player's device clock may be wrong.

```ts
const offset = Date.parse(dive.serverTime) - Date.now()
const msLeft = () => Date.parse(dive.currentQuestion!.deadline) - (Date.now() + offset)
const secondsShown = () => Math.min(25, Math.max(0, Math.ceil(msLeft() / 1000)))
```

### Between questions

The first question's 25 seconds start 2 seconds after `startDailyDive()`. Every later question starts when the player asks for it, so animations between questions can take any time. While a dive waits, `currentQuestion` is null, `nextQuestionIndex` is the question to start, and its category and prompt are not sent.

## Conventions

- Every function resolves to `{ data, error: null }` or `{ data: null, error: { code, message } }`. It never throws.
- Depth is whole metres. Question indexes run from 0 to 6. Timestamps are ISO 8601 in UTC. Game dates are Toronto dates.
- Branch on `error.code`. Messages are written for players but may change.

## Rules the server enforces

| Topic | Behaviour |
| --- | --- |
| Daily game | Seven questions, the same for everyone. Resets at midnight in Toronto. |
| Attempts | One dive per account per day. Starting again returns the unfinished dive. |
| Wrong answers | Up to 30 per question. They change neither the clock nor the depth. |
| Likely typos | One typo in a guess of 5 to 9 letters, or two in a longer one, returns the official answer as `suggestion`. It never does for guesses with digits, guesses equally close to two answers, or the last allowed guess. The typo counts as a wrong guess, the clock keeps running, and the rarity is not revealed. |
| Next question | Waits for `startNextQuestion()`. Repeated calls, refreshes and second tabs never restart the clock. |
| Timeout | Adds 0 m, then waits like any finished question. |
| Leaving the game | An open question times out. A waiting dive stays open until midnight in Toronto after its game day, or 30 minutes after its last question ended if that is later. Then the unanswered questions add 0 m and the dive is ranked for the day it began. |
| Resuming | A refresh returns to the same question with the same deadline, or to the same wait. |
| Midnight | A dive that began before midnight continues and counts for the day it began. The new day's dive opens once it ends. |
| Weekly ranking | Adds up completed dives from Monday to Sunday, Toronto time. |
| Ranking | Equal depths share a rank: 1, 1, 3. Within a tie, whoever finished first is listed first. |
| Percent beaten | Other players with strictly less depth, divided by all other players. Null when there are none. |
| Streaks | Count consecutive published games. Yesterday's streak stands until today ends. A day with no game does not break it. |
| Personal best | Must be deeper than every earlier dive. |

| `rarityTier` | `rarityLabel` | Depth |
| --- | --- | --- |
| `common` | Common | 100 m |
| `uncommon` | Uncommon | 250 m |
| `rare` | Rare | 450 m |
| `very_rare` | Very Rare | 650 m |
| `deep_cut` | Deep Cut | 850 m |
| `one_in_a_mackrillion` | One in a MacKrillion | 1000 m |

Matching ignores capitals, accents, punctuation, spaces and a leading "the", and reads `&` as "and". Any other spelling needs an alias, or a yes to the suggestion.

## Functions

Every function can also return `INTERNAL_ERROR`, and every function except `initializePlayer()` can return `UNAUTHORIZED`.

| Service function | Supabase RPC | Other errors |
| --- | --- | --- |
| `initializePlayer()` | Auth, then `initialize_player()` | `RATE_LIMITED` |
| `createProfile(username, faculty)` | `create_profile(p_username, p_faculty)` | `INVALID_USERNAME`, `USERNAME_TAKEN`, `INVALID_FACULTY`, `PROFILE_EXISTS` |
| `getProfile()` | `get_profile()` | `PROFILE_NOT_FOUND` |
| `updateProfile(username, faculty)` | `update_profile(p_username, p_faculty)` | `INVALID_USERNAME`, `USERNAME_TAKEN`, `INVALID_FACULTY`, `PROFILE_NOT_FOUND`, `RATE_LIMITED` |
| `getDailyStatus()` | `get_daily_status()` | `NO_DAILY_GAME` |
| `startDailyDive()` | `start_daily_dive()` | `PROFILE_NOT_FOUND`, `NO_DAILY_GAME`, `ALREADY_COMPLETED` |
| `startNextQuestion(diveId, questionIndex)` | `start_next_question(p_dive_id, p_question_index)` | `DIVE_NOT_FOUND`, `ALREADY_COMPLETED`, `INVALID_QUESTION_INDEX` |
| `submitAnswer(diveId, questionIndex, answer)` | `submit_answer(p_dive_id, p_question_index, p_answer)` | `DIVE_NOT_FOUND`, `QUESTION_EXPIRED`, `ALREADY_COMPLETED`, `INVALID_QUESTION_INDEX`, `QUESTION_NOT_STARTED`, `INVALID_ANSWER`, `RATE_LIMITED` |
| `timeoutQuestion(diveId, questionIndex)` | `timeout_question(p_dive_id, p_question_index)` | `DIVE_NOT_FOUND`, `INVALID_QUESTION_INDEX` |
| `getDiveResults(diveId)` | `get_dive_results(p_dive_id)` | `DIVE_NOT_FOUND`, `DIVE_NOT_COMPLETED` |
| `getDailyLeaderboard()` | `get_daily_leaderboard()` | `NO_DAILY_GAME` |
| `getWeeklyLeaderboard()` | `get_weekly_leaderboard()` | None |
| `getFacultyLeaderboard()` | `get_faculty_leaderboard()` | None |
| `getDiveHistory()` | `get_dive_history()` | None |

### Error codes

| Code | Meaning | Suggested handling |
| --- | --- | --- |
| `INVALID_USERNAME` | Wrong format, reserved or inappropriate | Show the message |
| `USERNAME_TAKEN` | In use, ignoring capitals | Ask for another |
| `INVALID_FACULTY` | Not one of the eight options | Fix the form |
| `PROFILE_NOT_FOUND` | No profile yet | Show the username form |
| `PROFILE_EXISTS` | The player already has a profile | Use `updateProfile()` |
| `NO_DAILY_GAME` | Nothing published today | Say there is no game today |
| `ALREADY_COMPLETED` | Today's dive, or this dive, is finished | Call `getDailyStatus()` and show results |
| `DIVE_NOT_FOUND` | Unknown dive, or another player's | Call `getDailyStatus()` |
| `DIVE_NOT_COMPLETED` | Results requested too early | Continue the dive |
| `INVALID_QUESTION_INDEX` | Not the current question, including one already answered | Call `getDailyStatus()` |
| `QUESTION_NOT_STARTED` | An answer to a question that is still waiting | Call `startNextQuestion()` |
| `INVALID_ANSWER` | Empty, only punctuation, or over 120 characters. **Not** the code for a wrong answer | Ask for an answer |
| `QUESTION_EXPIRED` | The answer arrived after the deadline | Call `timeoutQuestion()` for the new state |
| `RATE_LIMITED` | Over 30 wrong guesses on a question, a second username change within 7 days, or too many new players on one network | Show the message |
| `UNAUTHORIZED` | No valid session | Call `initializePlayer()` |
| `INTERNAL_ERROR` | Network or unexpected failure | Offer a retry, starting with `getDailyStatus()` |

## Example responses

These come from a test run against the development questions. `"<Dive>"` stands for the full object shown under `getDiveResults()`.

### `initializePlayer()`

```json
{
  "data": {
    "playerId": "ecb6ea68-764f-42db-9f7c-d90da9e18ffb",
    "profile": null
  },
  "error": null
}
```

### `createProfile("Marauder_1", "Engineering")`

`getProfile()` and `updateProfile()` return the same shape.

```json
{
  "data": {
    "playerId": "ecb6ea68-764f-42db-9f7c-d90da9e18ffb",
    "username": "Marauder_1",
    "faculty": "Engineering",
    "createdAt": "2026-12-23T21:52:01.978Z",
    "usernameChangeAllowedAt": null
  },
  "error": null
}
```

### `getDailyStatus()`

```json
{
  "data": {
    "gameNumber": 1,
    "gameDate": "2026-12-23",
    "diveStatus": "not_started",
    "dive": null,
    "hasProfile": true,
    "nextGameAt": "2026-12-24T05:00:00.000Z",
    "serverTime": "2026-12-23T21:52:01.986Z",
    "questionCount": 7,
    "secondsPerQuestion": 25
  },
  "error": null
}
```

### `startDailyDive()`

An active `Dive`.

```json
{
  "data": {
    "diveId": "c1b42c62-483f-4906-98a9-136924f0e464",
    "gameNumber": 1,
    "gameDate": "2026-12-23",
    "status": "active",
    "totalDepth": 0,
    "responses": [],
    "startedAt": "2026-12-23T21:52:01.993Z",
    "serverTime": "2026-12-23T21:52:01.993Z",
    "completedAt": null,
    "questionCount": 7,
    "currentQuestion": {
      "questionIndex": 0,
      "category": "Around campus",
      "prompt": "Name a building on McMaster's campus.",
      "startsAt": "2026-12-23T21:52:03.993Z",
      "deadline": "2026-12-23T21:52:28.993Z"
    },
    "nextQuestionIndex": null,
    "waitingUntil": null
  },
  "error": null
}
```

### `startNextQuestion(diveId, 1)`

The same shape as `startDailyDive()`, with question 1 in `currentQuestion`. Before the call, the dive has `"currentQuestion": null, "nextQuestionIndex": 1, "waitingUntil": "2026-12-24T05:00:00.000Z"`.

### `submitAnswer(diveId, 0, "musc")`

```json
{
  "data": {
    "correct": true,
    "answer": "McMaster University Student Centre",
    "rarityTier": "common",
    "rarityLabel": "Common",
    "depthAwarded": 100,
    "suggestion": null,
    "dive": "<Dive>"
  },
  "error": null
}
```

### `submitAnswer(diveId, 0, "CN Tower")`

```json
{
  "data": {
    "correct": false,
    "answer": null,
    "rarityTier": null,
    "rarityLabel": null,
    "depthAwarded": 0,
    "suggestion": null,
    "dive": "<Dive>"
  },
  "error": null
}
```

A likely typo, such as "musc buildng" for a listed "MUSC Building", looks the same except that `suggestion` holds the official answer.

### `timeoutQuestion(diveId, 1)`

Called too early here, so nothing changed. After the deadline, `timedOut` is true.

```json
{
  "data": {
    "timedOut": false,
    "dive": "<Dive>"
  },
  "error": null
}
```

### `getDiveResults(diveId)`

Shortened: a completed dive has seven responses. The second one illustrates a timeout.

```json
{
  "data": {
    "rank": 1,
    "dive": {
      "diveId": "c1b42c62-483f-4906-98a9-136924f0e464",
      "gameNumber": 1,
      "gameDate": "2026-12-23",
      "status": "completed",
      "totalDepth": 4000,
      "responses": [
        {
          "timedOut": false,
          "questionIndex": 0,
          "category": "Around campus",
          "prompt": "Name a building on McMaster's campus.",
          "answer": "McMaster University Student Centre",
          "rarityTier": "common",
          "rarityLabel": "Common",
          "depthAwarded": 100,
          "answeredAt": "2026-12-23T21:52:02.009Z"
        },
        {
          "timedOut": true,
          "questionIndex": 1,
          "category": "Study spots",
          "prompt": "Name a McMaster library.",
          "answer": null,
          "rarityTier": null,
          "rarityLabel": null,
          "depthAwarded": 0,
          "answeredAt": "2026-12-23T21:52:02.051Z"
        }
      ],
      "startedAt": "2026-12-23T21:52:01.993Z",
      "serverTime": "2026-12-23T21:52:02.056Z",
      "completedAt": "2026-12-23T21:52:02.051Z",
      "questionCount": 7,
      "currentQuestion": null,
      "nextQuestionIndex": null,
      "waitingUntil": null
    },
    "stats": {
      "dailyRank": 1,
      "averageDepth": 4000,
      "currentStreak": 1,
      "longestStreak": 1,
      "personalBestDepth": 4000,
      "dailyPercentBeaten": null,
      "totalCompletedDives": 1,
      "latestDiveIsPersonalBest": true
    },
    "totalPlayers": 1,
    "percentBeaten": null,
    "isPersonalBest": true
  },
  "error": null
}
```

### `getDailyLeaderboard()`

```json
{
  "data": {
    "gameNumber": 1,
    "gameDate": "2026-12-23",
    "entries": [
      {
        "rank": 1,
        "username": "Marauder_1",
        "faculty": "Engineering",
        "depth": 4000,
        "isYou": true,
        "completedDives": 1
      }
    ],
    "you": {
      "rank": 1,
      "username": "Marauder_1",
      "faculty": "Engineering",
      "depth": 4000,
      "percentBeaten": null,
      "completedDives": 1
    },
    "resetsAt": "2026-12-24T05:00:00.000Z",
    "totalPlayers": 1
  },
  "error": null
}
```

### `getWeeklyLeaderboard()`

```json
{
  "data": {
    "entries": [
      {
        "rank": 1,
        "username": "Marauder_1",
        "faculty": "Engineering",
        "depth": 4000,
        "isYou": true,
        "completedDives": 1
      }
    ],
    "you": {
      "rank": 1,
      "username": "Marauder_1",
      "faculty": "Engineering",
      "depth": 4000,
      "percentBeaten": null,
      "completedDives": 1
    },
    "weekEnd": "2026-12-27",
    "resetsAt": "2026-12-28T05:00:00.000Z",
    "weekStart": "2026-12-21",
    "totalPlayers": 1
  },
  "error": null
}
```

### `getFacultyLeaderboard()`

All time: it never resets, and it works on days without a game. `averageDepth` is the average of every finished dive by the faculty's players, and `participants` counts different players. Dives count for the faculty now on the player's profile.

The entry is an illustration. A faculty appears once five of its players have finished a dive.

```json
{
  "data": {
    "entries": [
      {
        "rank": 1,
        "faculty": "Humanities",
        "averageDepth": 1300,
        "participants": 5
      }
    ],
    "minimumParticipants": 5
  },
  "error": null
}
```

### `getDiveHistory()`

```json
{
  "data": {
    "dives": [
      {
        "diveId": "c1b42c62-483f-4906-98a9-136924f0e464",
        "gameNumber": 1,
        "gameDate": "2026-12-23",
        "totalDepth": 4000,
        "completedAt": "2026-12-23T21:52:02.051Z",
        "questionsAnswered": 7
      }
    ],
    "stats": {
      "dailyRank": 1,
      "averageDepth": 4000,
      "currentStreak": 1,
      "longestStreak": 1,
      "personalBestDepth": 4000,
      "dailyPercentBeaten": null,
      "totalCompletedDives": 1,
      "latestDiveIsPersonalBest": true
    }
  },
  "error": null
}
```

### An error, from any function

```json
{ "data": null, "error": { "code": "USERNAME_TAKEN", "message": "That username is taken." } }
```
