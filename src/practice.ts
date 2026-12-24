import type { Day, Question } from './api'

// Public, unranked practice only. Each group contributes one prompt per dive.
const groups = [
  [
    'Wayfinding',
    [
      [
        'Which two halls frame the submarine on the MacKrillion home screen? Name one.',
        'Hamilton Hall|Hamilton|HH',
        'University Hall|University|UH',
      ],
      [
        'Give the campus code for either the science building named for Burke or the hall named for Chester New.',
        'BSB',
        'CNH',
      ],
      [
        'Your class is in KTH or TSH. Give either building’s full name.',
        'Kenneth Taylor Hall|Kenneth Taylor',
        'Togo Salmon Hall|Togo Salmon',
      ],
      [
        'Finish either Mac building name. L.R. ___ Hall or John ___ Engineering Building.',
        'Wilson|LR Wilson Hall|Wilson Hall',
        'Hodgins|John Hodgins|John Hodgins Engineering Building',
      ],
    ],
  ],
  [
    'Study break',
    [
      [
        'Where would you go for the Makerspace or the Lyons New Media Centre? Name either library.',
        'Mills|Mills Library|Mills Memorial Library|MML',
        'Thode|Thode Library|HG Thode Library|TL',
      ],
      [
        'Complete a Mac library name. ___ Memorial Library or ___ Sciences Library.',
        'Mills|Mills Memorial Library',
        'Health|Health Sciences Library|HSL',
      ],
      [
        'At Thode, what machine would you use to stitch fabric or print a plastic model?',
        '3D printer|3D printing|three dimensional printer',
        'Sewing machine|sewing',
      ],
      [
        'Name the building or room code for Mac’s McCallion Planetarium.',
        'Burke Science Building|BSB|Burke',
        'B149|BSB B149|Room B149',
      ],
    ],
  ],
  [
    'Student life',
    [
      [
        'Name the Mac student newspaper or the campus radio station.',
        'The Silhouette|Silhouette|The Sil|Sil',
        'CFMU|93.3|CFMU 93.3 FM|93.3 CFMU|93.3 FM',
      ],
      [
        'Which MSU team walks you home or provides first aid? Give either acronym.',
        'SWHAT|Student Walk Home Attendant Team',
        'EFRT|Emergency First Response Team',
      ],
      [
        'Name one of the two student centres abbreviated SSC and SWC at Mac.',
        'Student Wellness Centre|Student Wellness Center|Wellness|Student Wellness',
        'Student Success Centre|Student Success Center|Success|Student Success',
      ],
      [
        'Finish a Mac student group name. Food ___ Centre or Women and Gender ___ Network.',
        'Collective|Food Collective Centre|FCC',
        'Equity|Women and Gender Equity Network|WGEN',
      ],
    ],
  ],
  [
    'Mac traditions',
    [
      [
        'What’s the name of Mac’s mascot or the nickname of its teams?',
        'Mac|Mac the Marauder',
        'Marauders|Marauder|McMaster Marauders',
      ],
      [
        'Give the surname of either Mac comedy alum. Martin ___ or Eugene ___.',
        'Levy|Eugene Levy',
        'Short|Martin Short',
      ],
      [
        'What kind of bird or leaf appears on McMaster’s shield?',
        'Eagle|An eagle|Bald eagle',
        'Maple|Maple leaf|Maple leaves',
      ],
      [
        'Give the name of Mac’s original city or the first name of Senator McMaster.',
        'Toronto|Toronto ON|Toronto Ontario',
        'William|William McMaster',
      ],
    ],
  ],
  [
    'Game day',
    [
      [
        'Name either sport Ron Joyce Stadium’s field is sized for.',
        'Football|Canadian football',
        'Soccer|Association football',
      ],
      [
        'Finish a sports building name. David ___ Athletic Centre or Ivor ___ Centre.',
        'Braley|David Braley|DBAC',
        'Wynne|Ivor Wynne|IWC',
      ],
      [
        'Which Mac varsity sport uses a foil or a shuttlecock? Name either.',
        'Badminton',
        'Fencing',
      ],
      [
        'On Mac’s varsity roster, which sport uses a stone or a shell on the water?',
        'Curling',
        'Rowing|Crew',
      ],
    ],
  ],
  [
    'Food run',
    [
      [
        'Which campus spot fits a clue? Bubble tea from the MSU or smoothies from Booster ___.',
        'Juice|Booster Juice',
        'Chatime',
      ],
      [
        'Name the dining hall in Commons or the bistro in Mary E. Keyes.',
        'Centro|Centro at Commons|Centro@Commons',
        'Bistro|Bistro at MKR|Bistro at Keyes|Bistro @ MKR',
      ],
      [
        'Finish a campus food spot. Union ___ or La ___.',
        'Market|Union Market',
        'Piazza|La Piazza',
      ],
      [
        'Name the MSU bar and grill or the student café next door.',
        'TwelvEighty|1280|Twelve Eighty Bar and Grill|1280 Bar and Grill',
        'The Grind|Grind|The Grind Cafe|Grind Cafe',
      ],
    ],
  ],
  [
    'Campus life',
    [
      [
        'Which Mac tool shows course modules or lets you build your timetable?',
        'Avenue to Learn|Avenue|A2L|Avenue2Learn',
        'MyTimetable|Mosaic',
      ],
      [
        'Finish a Mac residence name. Lincoln ___ or Mary E. ___.',
        'Keyes|Mary Keyes|Mary E Keyes',
        'Alexander|Lincoln Alexander|Lincoln Alexander Hall',
      ],
      [
        'Name a Mac residence starting with W.',
        'Whidden|Whidden Hall',
        'Woodstock|Woodstock Hall',
        'Wallingford|Wallingford Hall|Wally',
      ],
      [
        'Finish a Mac landmark. Biology ___ or McMaster Nuclear ___.',
        'Reactor|Nuclear Reactor|McMaster Nuclear Reactor',
        'Greenhouse|Biology Greenhouse',
      ],
    ],
  ],
] as const

const bank = groups.map(([category, items]) =>
  items.map(([prompt, ...answers]) => ({ category, prompt, answers })),
)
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
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '')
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
      const options = round[i].answers
      const n = options.findIndex((s) =>
        s.split('|').some((v) => normalize(v) === normalize(value)),
      )
      if (Date.now() >= Date.parse(q.ends_at!)) q.status = 'timed_out'
      else if (n >= 0) {
        const depth = [100, 250, 450][n]
        q.result = {
          answer: options[n].split('|')[0],
          depth,
          tier: depth >= 450 ? 'Rare' : depth >= 250 ? 'Uncommon' : 'Common',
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
