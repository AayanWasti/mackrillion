export type Question = { id: string; category: string; prompt: string }
export type Challenge = { id: string; questions: Question[]; secondsPerQuestion: number }
export type AnswerResult = { questionId: string; answer: string; valid: boolean; canonical: string | null; points: number }
type Entry = { name: string; aliases: string[]; points: number }
const entry = (name: string, points: number, ...aliases: string[]): Entry => ({ name, aliases, points })

// Prototype data only; do not ship this answer key to browsers in the live game.
const fixtures: { question: Question; answers: Entry[] }[] = [
  { question: { id: 'buildings', category: 'Around campus', prompt: 'Name a building on McMaster’s campus.' }, answers: [
    entry('McMaster University Student Centre', 15, 'MUSC', 'Student Centre'),
    entry('Mills Memorial Library', 20, 'Mills', 'Mills Library'),
    entry('Burke Science Building', 60, 'BSB'), entry('University Hall', 45, 'UH'),
    entry('Hamilton Hall', 80),
    entry('Alumni Memorial Hall', 100, 'Alumni Hall'), entry('John Hodgins Engineering Building', 55, 'JHE'),
    entry('David Braley Athletic Centre', 50, 'DBAC'), entry('Thode Library', 40, 'Thode')
  ] },
  { question: { id: 'libraries', category: 'Study spots', prompt: 'Name a McMaster library.' }, answers: [
    entry('Mills Memorial Library', 15, 'Mills', 'Mills Library'),
    entry('Thode Library', 35, 'Thode'), entry('Innis Library', 100, 'Innis'),
    entry('Health Sciences Library', 70, 'HSL', 'Health Sci Library')
  ] },
  { question: { id: 'courses', category: 'Academics', prompt: 'Name a first-year McMaster computer science course code.' }, answers: [
    entry('COMPSCI 1MD3', 25, '1MD3', 'CS 1MD3'), entry('COMPSCI 1JC3', 50, '1JC3', 'CS 1JC3'),
    entry('COMPSCI 1DM3', 100, '1DM3', 'CS 1DM3')
  ] },
  { question: { id: 'residences', category: 'Campus life', prompt: 'Name a McMaster student residence.' }, answers: [
    entry('Brandon Hall', 30, 'Brandon'), entry('Bates Residence', 65, 'Bates'),
    entry('Hedden Hall', 55, 'Hedden'), entry('McKay Hall', 45, 'McKay'),
    entry('Matthews Hall', 70, 'Matthews'), entry('Whidden Hall', 80, 'Whidden'),
    entry('Woodstock Hall', 100, 'Woodstock'), entry('Les Prince Hall', 60, 'Les Prince'),
    entry('Mary E. Keyes Residence', 70, 'Mary Keyes', 'Keyes', 'Mary E Keyes'),
    entry('Peter George Centre for Living and Learning', 25, 'PGCLL', 'Peter George')
  ] },
  { question: { id: 'math', category: 'Academics', prompt: 'Name a first-year McMaster math course code.' }, answers: [
    entry('MATH 1B03', 25, '1B03'), entry('MATH 1ZA3', 25, '1ZA3'),
    entry('MATH 1ZB3', 60, '1ZB3'), entry('MATH 1ZC3', 100, '1ZC3'),
    entry('MATH 1A03', 55, '1A03'), entry('MATH 1AA3', 75, '1AA3'),
    entry('MATH 1LS3', 50, '1LS3'), entry('MATH 1LT3', 80, '1LT3')
  ] }
]
export const normalize = (value: string) => value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '')
export function getChallenge(): Challenge {
  return { id: 'practice-001', secondsPerQuestion: 25, questions: fixtures.map(({ question }) => question) }
}
export function checkAnswer(questionId: string, answer: string): AnswerResult {
  const key = normalize(answer)
  const match = key ? fixtures.find(({ question }) => question.id === questionId)?.answers.find(item =>
    [item.name, ...item.aliases].some(alias => normalize(alias) === key)) : undefined
  return { questionId, answer: answer.trim(), valid: Boolean(match), canonical: match?.name ?? null, points: match?.points ?? 0 }
}
