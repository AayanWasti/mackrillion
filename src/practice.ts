import type { Day, Question } from './api'

// This bank is public and separate from all daily ranked questions.
const bank = [
  [
    'Campus life',
    'Name one of the four seasons on campus.',
    ['Winter', 'Summer', 'Fall|Autumn', 'Spring'],
  ],
  [
    'Between classes',
    'Name a day of the week that starts with T or S.',
    ['Tuesday|Tue|Tues', 'Thursday|Thu|Thurs', 'Saturday|Sat', 'Sunday|Sun'],
  ],
  [
    'Study break',
    'Name a standard chess piece.',
    ['King', 'Queen', 'Pawn', 'Knight|Horse', 'Bishop', 'Rook|Castle'],
  ],
  [
    'Out on the lake',
    'Name a compass direction on an eight-point compass.',
    [
      'North|N',
      'South|S',
      'East|E',
      'West|W',
      'Northeast|NE',
      'Southwest|SW',
      'Northwest|NW',
      'Southeast|SE',
    ],
  ],
  [
    'Campus calendar',
    'Name a month with exactly 30 days.',
    ['April|Apr', 'June|Jun', 'September|Sep|Sept', 'November|Nov'],
  ],
  [
    'Road trip',
    'Name one of Canada’s ten provinces.',
    [
      'Ontario',
      'British Columbia|BC',
      'Quebec|QC',
      'Alberta|AB',
      'Manitoba|MB',
      'Saskatchewan|SK',
      'New Brunswick|NB',
      'Nova Scotia|NS',
      'Prince Edward Island|PEI|PE',
      'Newfoundland and Labrador|NL|Newfoundland & Labrador|Newfoundland',
    ],
  ],
  [
    'Night sky',
    'Name a planet in our solar system other than Earth.',
    ['Mars', 'Jupiter', 'Saturn', 'Venus', 'Mercury', 'Neptune', 'Uranus'],
  ],
] as const
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s.-]/g, '')
export function practice() {
  const questions: Question[] = bank.map(([category, prompt], i) => ({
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
        q.status = 'open'
        q.ends_at = new Date(Date.now() + 25000).toISOString()
      }
      return snapshot()
    },
    answer(i: number, value: string) {
      const q = questions[i]
      if (q.status !== 'open') return snapshot()
      const options = bank[i][2]
      const n = options.findIndex((s) =>
        s.split('|').some((v) => normalize(v) === normalize(value)),
      )
      if (Date.now() >= Date.parse(q.ends_at!)) q.status = 'timed_out'
      else if (n >= 0) {
        const depth = Math.round(2 + (8 * n) / (options.length - 1)) * 100
        q.result = {
          answer: options[n].split('|')[0],
          depth,
          tier: depth >= 800 ? 'Rare' : depth >= 500 ? 'Uncommon' : 'Common',
        }
        q.status = 'answered'
        day.total_depth += depth
      }
      day.completed = questions.every(
        (x) => x.status === 'answered' || x.status === 'timed_out',
      )
      return snapshot()
    },
  }
}
export type PracticeLog = { guest: true; questions: Question[]; depth: number }
