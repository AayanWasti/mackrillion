import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Day, Service } from './api'
let client: SupabaseClient
let current: Day | undefined
let identity: string | undefined
async function initializePlayer() {
  const url = import.meta.env.VITE_SUPABASE_URL,
    key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key || !key.startsWith('sb_publishable_'))
    throw Error('Supabase configuration is missing or invalid.')
  client ??= createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  })
  const session = await client.auth.getSession()
  if (session.error) throw session.error
  let user = session.data.session?.user
  if (!user) {
    if (identity) throw Error('Session expired. Reload to reconnect.')
    const r = await client.auth.signInAnonymously()
    if (r.error) throw r.error
    user = r.data.user ?? undefined
  }
  if (!user || !user.is_anonymous || (identity && identity !== user.id))
    throw Error('Session changed. Reload to reconnect.')
  return (identity = user.id)
}
async function rpc(name: string, args: Record<string, unknown> = {}) {
  await initializePlayer()
  const { data, error } = await client.rpc(name, args)
  if (error?.message === 'INVALID_ANSWER')
    return { outcome: 'incorrect', today: await getDailyStatus() }
  if (error) throw error
  if (data?.error) throw data.error
  return data && 'data' in Object(data) && 'error' in Object(data)
    ? data.data
    : data
}
function accept(day: Day) {
  if (
    day?.questions?.length !== 7 ||
    !Number.isInteger(day.total_depth) ||
    !Number.isFinite(Date.parse(day.next_challenge_at)) ||
    !Number.isFinite(Date.parse(day.server_time)) ||
    day.questions.some(
      (q) =>
        (q.status === 'open' &&
          !Number.isFinite(Date.parse(q.ends_at || ''))) ||
        (q.status === 'answered' && !Number.isInteger(q.result?.depth)),
    )
  )
    throw Error('Daily dive data is not ready.')
  return (current = day)
}
async function getDailyStatus(): Promise<Day> {
  return accept(await rpc('get_today'))
}
function question(id: string, i: number) {
  const q = current?.questions[i]
  if (!q || !id || current?.dive_id !== id)
    throw Error('Dive changed. Refresh your status.')
  return q.id
}
const fields = (username: string, faculty: string | null) => ({
  p_username: username,
  p_faculty: faculty,
})
export const real: Service = {
  initializePlayer,
  getDailyStatus,
  createProfile: (...a) => rpc('create_profile', fields(...a)),
  getProfile: () => rpc('get_profile'),
  updateProfile: (...a) => rpc('update_profile', fields(...a)),
  async startDailyDive() {
    const d = await getDailyStatus()
    const q = d.questions.find(
      (q) => q.status === 'ready' || q.status === 'open',
    )
    return q?.status === 'ready'
      ? accept(await rpc('start_question', { p_question_id: q.id }))
      : d
  },
  async submitAnswer(id, i, answer) {
    const r = await rpc('submit_answer', {
      p_question_id: question(id, i),
      p_answer: answer,
    })
    return accept(r.today)
  },
  async timeoutQuestion(id, i) {
    question(id, i)
    return getDailyStatus()
  },
  getDiveResults: (id) => rpc('get_dive_results', { p_dive_id: id }),
  getDailyLeaderboard: () => rpc('get_daily_leaderboard'),
  getWeeklyLeaderboard: () => rpc('get_weekly_leaderboard'),
  getFacultyLeaderboard: () => rpc('get_faculty_leaderboard'),
  getDiveHistory: () => rpc('get_dive_history'),
}
