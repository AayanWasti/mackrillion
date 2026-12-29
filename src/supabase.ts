import { createClient } from '@supabase/supabase-js'
import type {
  ApiResponse,
  DailyLeaderboard,
  Dive,
  MacKrillionApi,
  PlayerStats,
  Profile as ServerProfile,
  WeeklyLeaderboard,
} from '../shared/api-contract'
import { createMacKrillionApi } from '../shared/mackrillion-api'
import type { Board, Day, Profile, Question, Service } from './api'

let backend: MacKrillionApi | undefined
let nextGameAt = ''

function server() {
  if (backend) return backend
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key?.startsWith('sb_publishable_'))
    throw Error('Supabase configuration is missing or invalid.')
  return (backend = createMacKrillionApi(
    createClient(url, key, { auth: { detectSessionInUrl: false } }),
  ))
}

async function unwrap<T>(response: Promise<ApiResponse<T>>): Promise<T> {
  const { data, error } = await response
  if (!error) return data
  if (error.code === 'UNAUTHORIZED')
    throw Error('Session expired. Reload to reconnect.')
  if (error.code === 'INTERNAL_ERROR')
    throw Object.assign(Error(error.message), { code: error.code })
  throw Error(error.message)
}

// Keep future questions hidden. Only the server reveals prompts and results.
function toQuestions(dive: Dive | null): Question[] {
  return Array.from({ length: 7 }, (_, i): Question => {
    const id = (dive?.diveId ?? 'today') + '-' + i
    const done = dive?.responses.find((r) => r.questionIndex === i)
    if (done)
      return {
        id,
        category: done.category,
        prompt: done.prompt,
        status: done.timedOut ? 'timed_out' : 'answered',
        ends_at: null,
        result: done.timedOut
          ? null
          : {
              answer: done.answer!,
              tier: done.rarityLabel!,
              depth: done.depthAwarded,
            },
      }
    const now = dive?.currentQuestion
    if (now?.questionIndex === i)
      return {
        id,
        category: now.category,
        prompt: now.prompt,
        status: 'open',
        ends_at: now.deadline,
        result: null,
      }
    return { id, prompt: null, status: 'ready', ends_at: null, result: null }
  })
}

function toDay(dive: Dive | null, serverTime: string): Day {
  return {
    dive_id: dive?.diveId ?? null,
    server_time: serverTime,
    next_challenge_at: nextGameAt,
    questions: toQuestions(dive),
    total_depth: dive?.totalDepth ?? 0,
    completed: dive?.status === 'completed',
  }
}

async function getDailyStatus(): Promise<Day> {
  const status = await unwrap(server().getDailyStatus())
  nextGameAt = status.nextGameAt
  return toDay(status.dive, status.serverTime)
}

function toProfile(p: ServerProfile, stats?: PlayerStats): Profile {
  return {
    id: p.playerId,
    username: p.username,
    faculty: p.faculty,
    streak: stats?.currentStreak ?? 0,
    longest: stats?.longestStreak ?? 0,
    best: stats?.personalBestDepth ?? 0,
    count: stats?.totalCompletedDives ?? 0,
    average: Math.round(stats?.averageDepth ?? 0),
    rank: stats?.dailyRank ?? null,
  }
}

async function toBoard(
  response: Promise<ApiResponse<DailyLeaderboard | WeeklyLeaderboard>>,
): Promise<Board> {
  const { entries, you } = await unwrap(response)
  return {
    entries: entries.map((e) => ({
      id: e.isYou ? 'you' : undefined,
      username: e.username,
      faculty: e.faculty,
      rank: e.rank,
      depth: e.depth,
    })),
    own: you && {
      id: 'you',
      username: you.username,
      faculty: you.faculty,
      rank: you.rank,
      depth: you.depth,
    },
  }
}

export const real: Service = {
  async initializePlayer() {
    return (await unwrap(server().initializePlayer())).playerId
  },
  async createProfile(username, faculty) {
    return toProfile(
      await unwrap(
        server().createProfile(username, faculty as ServerProfile['faculty']),
      ),
    )
  },
  async getProfile() {
    const r = await server().getProfile()
    if (r.error?.code === 'PROFILE_NOT_FOUND') return null
    const p = await unwrap(Promise.resolve(r))
    return toProfile(p, (await unwrap(server().getDiveHistory())).stats)
  },
  async updateProfile(username, faculty) {
    const { stats } = await unwrap(server().getDiveHistory())
    const p = await unwrap(
      server().updateProfile(username, faculty as ServerProfile['faculty']),
    )
    return toProfile(p, stats)
  },
  getDailyStatus,
  async startDailyDive() {
    const r = await server().startDailyDive()
    if (r.error?.code === 'ALREADY_COMPLETED') return getDailyStatus()
    const dive = await unwrap(Promise.resolve(r))
    const now = Date.parse(dive.serverTime)
    const wait = dive.currentQuestion
      ? Date.parse(dive.currentQuestion.startsAt) - now
      : 0
    if (wait <= 0) return toDay(dive, dive.serverTime)
    // The first clock opens after a short intro. Include any browser timer delay.
    const from = performance.now()
    await new Promise((done) => setTimeout(done, wait))
    return toDay(dive, new Date(now + (performance.now() - from)).toISOString())
  },
  async startNextQuestion(diveId, index) {
    const r = await server().startNextQuestion(diveId, index)
    // Another tab has already moved on.
    if (r.error?.code === 'INVALID_QUESTION_INDEX') return getDailyStatus()
    // The wait ended at midnight, so show how that flight finished.
    if (r.error?.code === 'ALREADY_COMPLETED') {
      const { dive } = await unwrap(server().getDiveResults(diveId))
      await getDailyStatus().catch(() => {}) // the next reset has changed too
      return toDay(dive, dive.serverTime)
    }
    const dive = await unwrap(Promise.resolve(r))
    return toDay(dive, dive.serverTime)
  },
  async submitAnswer(diveId, index, answer) {
    const r = await server().submitAnswer(diveId, index, answer)
    switch (r.error?.code) {
      case 'INVALID_ANSWER':
      case 'QUESTION_EXPIRED':
        return real.timeoutQuestion(diveId, index)
      case 'ALREADY_COMPLETED':
      case 'INVALID_QUESTION_INDEX':
        return getDailyStatus()
    }
    const { dive, suggestion } = await unwrap(Promise.resolve(r))
    return { ...toDay(dive, dive.serverTime), suggestion }
  },
  async timeoutQuestion(diveId, index) {
    const r = await server().timeoutQuestion(diveId, index)
    if (
      r.error?.code === 'ALREADY_COMPLETED' ||
      r.error?.code === 'INVALID_QUESTION_INDEX'
    )
      return getDailyStatus()
    const { dive } = await unwrap(Promise.resolve(r))
    return toDay(dive, dive.serverTime)
  },
  async getDiveResults(diveId) {
    const [r, p] = await Promise.all([
      unwrap(server().getDiveResults(diveId)),
      unwrap(server().getProfile()),
    ])
    return {
      number: r.dive.gameNumber,
      depth: r.dive.totalDepth,
      rank: r.rank,
      players: r.totalPlayers,
      beaten: r.percentBeaten,
      streak: r.stats.currentStreak,
      best: r.stats.personalBestDepth ?? r.dive.totalDepth,
      personalBest: r.isPersonalBest,
      faculty: p.faculty,
      questions: toQuestions(r.dive),
    }
  },
  getDailyLeaderboard: () => toBoard(server().getDailyLeaderboard()),
  getWeeklyLeaderboard: () => toBoard(server().getWeeklyLeaderboard()),
  async getFacultyLeaderboard() {
    const [board, player] = await Promise.all([
      unwrap(server().getFacultyLeaderboard()),
      server().getProfile(),
    ])
    const entries = board.entries.map((e) => ({
      faculty: e.faculty,
      rank: e.rank,
      depth: e.averageDepth,
      players: e.participants,
    }))
    return {
      entries,
      own: entries.find((e) => e.faculty === player.data?.faculty) ?? null,
    }
  },
  async getDiveHistory() {
    const { dives } = await unwrap(server().getDiveHistory())
    return dives.map((d) => ({ date: d.gameDate, depth: d.totalDepth }))
  },
}
