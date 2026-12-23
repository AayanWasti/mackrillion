# Frontend/backend integration draft (not yet agreed)

The frontend currently uses a local adapter in `src/game.ts`. Please agree on the server endpoint names and payloads before integration.

- Challenge: `{ id: string, questions: { id: string, category: string, prompt: string }[], secondsPerQuestion: number }`
- Answer request: challenge ID, question ID, answer string, authenticated or ephemeral game session ID.
- Answer result: `{ questionId: string, answer: string, valid: boolean, canonical: string | null, points: number }`

In production the server must enforce deadlines, one submission per question, daily challenge date in America/Toronto, and fixed scoring for all participants. Never return the full accepted-answer list or rarity table to the frontend. The frontend must await real server results rather than trusting local validation. Mock data will be removed when connected.

These are provisional interface shapes, not requirements sent by the backend developer.
