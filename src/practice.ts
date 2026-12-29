import type { Day, Question } from './api'

import { bank, matchPractice, suggestPractice } from './game.ts'
const key = 'mackrillion.practice.seen.v1'
let memory: string[] = []

function seen() {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) || 'null')
    if (Array.isArray(stored))
      memory = stored.filter((v) => typeof v === 'string')
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
  return memory
}
function remember(prompt: string) {
  memory = [...seen().filter((x) => x !== prompt), prompt].slice(
    -bank.flat().length,
  )
  try {
    localStorage.setItem(key, JSON.stringify(memory))
  } catch {
    /* Keep session history. */
  }
}
function shuffled<T>(items: T[]) {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
function draw() {
  const history = seen()
  // Unseen first, then the least recently played prompt in each group.
  return shuffled(
    bank.map(
      (group) =>
        shuffled(group).sort(
          (a, b) => history.indexOf(a.prompt) - history.indexOf(b.prompt),
        )[0],
    ),
  )
}
export function practice() {
  const round = draw()
  const questions: Question[] = round.map(({ category, prompt }, i) => ({
    id: 'practice-' + i,
    category,
    prompt,
    status: 'ready',
    ends_at: null,
    result: null,
  }))
  const day: Day = {
    questions,
    dive_id: 'practice',
    completed: false,
    total_depth: 0,
    server_time: '',
    next_challenge_at: '',
  }
  function snapshot() {
    return {
      ...day,
      server_time: new Date().toISOString(),
      questions: questions.map((q) => ({ ...q })),
    }
  }
  return {
    start(i: number) {
      const q = questions[i]
      if (q.status === 'ready') {
        remember(round[i].prompt)
        q.status = 'open'
        q.ends_at = new Date(Date.now() + 25000).toISOString()
      }
      return snapshot()
    },
    answer(i: number, value: string) {
      const q = questions[i]
      if (q.status !== 'open') return snapshot()
      const result = matchPractice(round[i], value)
      if (Date.now() >= Date.parse(q.ends_at!)) q.status = 'timed_out'
      else if (result) {
        q.result = result
        q.status = 'answered'
        day.total_depth += result.depth
      }
      day.completed = questions.every(
        (x) => x.status === 'answered' || x.status === 'timed_out',
      )
      return {
        ...snapshot(),
        suggestion:
          q.status === 'open' ? suggestPractice(round[i], value) : null,
      }
    },
  }
}
export type PracticeLog = { guest: true; questions: Question[]; depth: number }
