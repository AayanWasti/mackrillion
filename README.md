# MacKrillion

An original daily campus trivia game for McMaster students. Find valid answers that other players are less likely to choose.

## MVP

- Five daily campus trivia questions
- Timed answers and validation
- Rarity-based scoring
- Shareable results

## Collaboration

- `main`: stable integration branch
- `frontend`: Aayan's React + TypeScript + Vite development
- `backend`: Supabase data and server-side game logic

Use pull requests to merge completed work into `main`. Keep secrets out of Git. Agree on the API contract before integrating the frontend and backend.

## Run the frontend prototype

```sh
npm install
npm run dev
```

`npm run build` checks TypeScript and creates the production build.

The current game is a local practice prototype: questions, aliases, and points are illustrative, incomplete, and not based on player statistics. No Supabase connection yet. The `src/game.ts` adapter is the intended integration boundary; confirm its types with the backend developer before replacing the mock.
