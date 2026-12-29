# Frontend integration

Run npm ci and npm run dev. Development defaults to the local demo. Copy .env.example to .env.local and set VITE_USE_MOCK=false plus the project URL and sb_publishable_ key for real data. Restart Vite after changing environment values. Production always selects the live service. Enable anonymous sign ins on the project. Never configure a service role or secret key in Vite.

## Live service

The files in shared/ come unchanged from backend commit 431fd69. The server contract is shared/api-contract.ts. The adapter in src/supabase.ts converts responses to the UI types in src/api.ts. Keep the shared files in sync with the backend developer.

The server owns the seven deadlines, scoring, rankings and daily reset. After each answer or timeout the dive waits, and the frontend shows a Next question button that calls startNextQuestion. A refresh between questions returns to the last result and the button. On load, use getDailyStatus to resume, never startDailyDive, because that also starts a waiting question. When only one diver has finished, the backend returns a null comparison and the UI omits it.

Check the live connection with a dedicated test browser. A completed ranked test will appear on the live leaderboard. Confirm that reloading restores the same dive and that a completed dive opens results. Guest dives use a separate local practice bank.

## Local fixtures

Development uses src/mock.ts and src/game.ts only. The Demo badge indicates simulated competition. State persists per browser under mac.dev.v2. Clear that demo key for a fresh test account. MillsOwl is a reserved fixture name for testing availability. Sample prompts repeat daily. The mock cannot enforce cross-browser uniqueness or protect rankings.
