import {
  faculties,
  validName,
  type Day,
  type Profile,
  type Service,
  type Log,
  type History,
  type Row,
} from './api'
import { getChallenge, checkAnswer, suggestAnswer } from './game.ts'
const key = 'mac.dev.v3'
type State = {
  id: string
  profile: Profile | null
  day?: Day
  log?: Log
  history: History
}
const iso = (n = Date.now()) => new Date(n).toISOString()
const date = (n = Date.now()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(n)
function midnight() {
  let n = Math.floor(Date.now() / 3600000) * 3600000
  const today = date()
  while (date(n) === today) n += 3600000
  return iso(n)
}
function save(s: State) {
  localStorage.setItem(key, JSON.stringify(s))
}
function state(): State {
  const s: State = JSON.parse(localStorage.getItem(key) || 'null') ?? {
    id: crypto.randomUUID(),
    profile: null,
    history: [],
  }
  if (!s.day || Date.parse(s.day.next_challenge_at) <= Date.now()) {
    delete s.log
    if (s.profile) s.profile.rank = null
    s.day = {
      dive_id: null,
      server_time: iso(),
      next_challenge_at: midnight(),
      total_depth: 0,
      completed: false,
      questions: getChallenge(date()).questions.map((q) => ({
        ...q,
        status: 'ready',
        ends_at: null,
        result: null,
      })),
    }
  }
  save(s)
  return s
}
const names = ['MillsOwl', 'WestdaleWave', 'ThodeFan', 'Marauder_7', 'Bayfront']
const divers = Array.from({ length: 64 }, (_, i) => ({
  id: '00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'),
  username: names[i % 5] + (i < 5 ? '' : i),
  faculty: faculties[i % 6],
  depth: 6200 - i * 85,
}))
function board(s: State, weekly = false) {
  const rows: Omit<Row, 'rank'>[] = divers.map((r, i) => ({
    ...r,
    depth: weekly ? r.depth * 2 + (i % 6) * 480 : r.depth,
  }))
  const p = s.profile
  const monday = new Date(date() + 'T00:00:00Z')
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
  const week = s.history.filter(
    (h) => h.date >= monday.toISOString().slice(0, 10),
  )
  if (p && (weekly ? week.length : s.day?.completed))
    rows.push({
      id: s.id,
      username: p.username,
      faculty: p.faculty,
      depth: weekly
        ? week.reduce((a, h) => a + h.depth, 0)
        : s.day!.total_depth,
    })
  return rows
    .sort((a, b) => b.depth - a.depth)
    .map((r, i) => ({ ...r, rank: i + 1 }))
}
function profile(username: string, faculty: string | null, create = false) {
  const s = state()
  if (!validName(username)) throw Error('Invalid username.')
  if (divers.some((r) => r.username.toLowerCase() === username.toLowerCase()))
    throw Error('Username taken')
  if (create && s.profile) throw Error('Profile already exists.')
  const p = s.profile ?? {
    id: s.id,
    streak: 0,
    longest: 0,
    best: 0,
    count: 0,
    average: 0,
    rank: null,
  }
  s.profile = { ...p, username, faculty }
  save(s)
  return s.profile
}
function day(action = 'status', id?: string, index?: number, answer?: string) {
  const s = state(),
    d = s.day!,
    p = s.profile
  d.server_time = iso()
  d.suggestion = null
  if (id && id !== d.dive_id) throw Error('Flight changed. Refresh your status.')
  const q = d.questions.find((q) => ['ready', 'open'].includes(q.status))
  if (!q || !p) return d
  if (
    q.status === 'ready' &&
    (action === 'start' ||
      (action === 'next' && index === d.questions.indexOf(q)))
  ) {
    d.dive_id ??= crypto.randomUUID()
    q.status = 'open'
    q.ends_at = iso(Date.now() + 25000)
  }
  if (q.status === 'open') {
    if (Date.parse(q.ends_at!) <= Date.now()) q.status = 'timed_out'
    else if (answer && index === d.questions.indexOf(q)) {
      const r = checkAnswer(q.id, answer)
      if (r) {
        q.status = 'answered'
        q.result = r
        d.total_depth += r.depth
      } else d.suggestion = suggestAnswer(q.id, answer)
    }
  }
  d.completed = d.questions.every((q) =>
    ['answered', 'timed_out'].includes(q.status),
  )
  if (d.completed && !s.log) {
    const personalBest = d.total_depth > p.best
    const yesterday = new Date(date() + 'T00:00:00Z')
    yesterday.setUTCDate(yesterday.getUTCDate() - 1)
    p.streak =
      s.history[0]?.date === yesterday.toISOString().slice(0, 10)
        ? p.streak + 1
        : 1
    p.longest = Math.max(p.streak, p.longest)
    p.best = Math.max(d.total_depth, p.best)
    s.history.unshift({ date: date(), depth: d.total_depth })
    p.count = s.history.length
    p.average = Math.round(s.history.reduce((a, h) => a + h.depth, 0) / p.count)
    const rows = board(s)
    p.rank = rows.find((r) => r.id === p.id)!.rank
    s.log = {
      number: 24,
      depth: d.total_depth,
      rank: p.rank,
      players: rows.length,
      beaten: Math.round(
        (100 * rows.filter((r) => r.depth < d.total_depth).length) /
          (rows.length - 1),
      ),
      personalBest,
      best: p.best,
      streak: p.streak,
      faculty: p.faculty,
      questions: d.questions,
    }
  }
  save(s)
  return d
}
function leaders(weekly = false, faculty = false) {
  const s = state(),
    rows = board(s, weekly)
  if (!faculty)
    return {
      entries: rows.slice(0, 50),
      own: rows.find((r) => r.id === s.id) ?? null,
    }
  const entries = faculties
    .slice(0, 7)
    .map((f) => {
      const team = rows.filter((r) => r.faculty === f)
      return {
        faculty: f,
        players: team.length,
        depth: Math.round(
          team.reduce((n, r) => n + r.depth, 0) / (team.length || 1),
        ),
      }
    })
    .filter((r) => r.players)
    .sort((a, b) => b.depth - a.depth)
    .map((r, i) => ({ ...r, rank: i + 1 }))
  return {
    entries,
    own: entries.find((r) => r.faculty === s.profile?.faculty) ?? null,
  }
}
export const mock: Service = {
  initializePlayer: async () => state().id,
  createProfile: async (n, f) => profile(n, f, true),
  getProfile: async () => state().profile,
  updateProfile: async (n, f) => profile(n, f),
  getDailyStatus: async () => day(),
  startDailyDive: async () => day('start'),
  startNextQuestion: async (id, i) => day('next', id, i),
  submitAnswer: async (id, i, a) => day('answer', id, i, a),
  timeoutQuestion: async (id, i) => day('timeout', id, i),
  getDiveResults: async (id) => {
    const s = state()
    if (!s.log || s.day?.dive_id !== id) throw Error('Flight unavailable.')
    return s.log
  },
  getDailyLeaderboard: async () => leaders(),
  getWeeklyLeaderboard: async () => leaders(true),
  getFacultyLeaderboard: async () => leaders(false, true),
  getDiveHistory: async () => state().history.slice(0, 7),
}
