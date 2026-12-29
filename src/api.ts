/// <reference types="vite/client" />
export const faculties = [
  'Engineering',
  'Science',
  'Health Sciences',
  'Business',
  'Humanities',
  'Social Sciences',
  'Other',
  'Prefer not to say',
]
export const validName = (name: string) => /^[a-z0-9_]{3,16}$/i.test(name)
export type Profile = {
  id: string
  username: string
  faculty: string | null
  streak: number
  longest: number
  best: number
  count: number
  average: number
  rank: number | null
}
export type Row = {
  id?: string
  username?: string
  faculty: string | null
  rank: number
  depth: number
  players?: number
}
export type Board = { entries: Row[]; own: Row | null }
export type Question = {
  id: string
  prompt: string | null
  category?: string
  status: 'ready' | 'open' | 'answered' | 'timed_out'
  ends_at: string | null
  result: null | { answer: string; tier: string; depth: number }
}
export type Day = {
  dive_id: string | null
  server_time: string
  next_challenge_at: string
  questions: Question[]
  total_depth: number
  completed: boolean
  /** Only after a wrong guess that looks like a typo: the answer to offer. */
  suggestion?: string | null
}
export type Log = {
  number: number
  depth: number
  rank: number
  players: number
  beaten: number | null
  streak: number
  best: number
  personalBest: boolean
  faculty: string | null
  questions: Question[]
}
export type History = { date: string; depth: number }[]
type Faculty = string | null
export interface Service {
  initializePlayer(): Promise<string>
  createProfile(username: string, faculty: Faculty): Promise<Profile>
  getProfile(): Promise<Profile | null>
  updateProfile(username: string, faculty: Faculty): Promise<Profile>
  getDailyStatus(): Promise<Day>
  startDailyDive(): Promise<Day>
  /** Reveals the waiting question and starts its clock. Repeating it never restarts the clock. */
  startNextQuestion(diveId: string, questionIndex: number): Promise<Day>
  submitAnswer(
    diveId: string,
    questionIndex: number,
    answer: string,
  ): Promise<Day>
  timeoutQuestion(diveId: string, questionIndex: number): Promise<Day>
  getDiveResults(diveId: string): Promise<Log>
  getDailyLeaderboard(): Promise<Board>
  getWeeklyLeaderboard(): Promise<Board>
  getFacultyLeaderboard(): Promise<Board>
  getDiveHistory(): Promise<History>
}
export const demo =
  import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false'
type ResponseOf<T> =
  | { data: T; error: null }
  | { data: null; error: { code: string; message: string } }
type Api = {
  [K in keyof Service]: (
    ...args: Parameters<Service[K]>
  ) => Promise<ResponseOf<Awaited<ReturnType<Service[K]>>>>
}
let service: Promise<Service> | undefined
function connect() {
  return (service ??= demo
    ? import('./mock').then((m) => m.mock)
    : import('./supabase').then((m) => m.real))
}
export const api = new Proxy({} as Api, {
  get:
    (_, key: keyof Service) =>
    async (...args: unknown[]) => {
      try {
        const target = await connect()
        const data = await Reflect.apply(target[key], target, args)
        return { data, error: null }
      } catch (e) {
        const err = e as { code?: string; message?: string }
        const code = err.code || 'NETWORK'
        const message =
          /taken|unavailable username|23505|unique|username_exists/i.test(
            code + ' ' + err.message,
          )
            ? 'That username is taken. Try another.'
            : /session|jwt|refresh.token|PGRST301/i.test(
                  code + ' ' + err.message,
                )
              ? 'Session expired. Reload to reconnect.'
              : code === 'PGRST202'
                ? 'This service is not available yet.'
                : code === 'PT429'
                  ? 'Too many attempts. Please wait a moment.'
                  : e instanceof Error &&
                      code === 'NETWORK' &&
                      !/fetch|network|load failed/i.test(e.message)
                    ? e.message.replace(
                        /\bdives?\b/gi,
                        (word) =>
                          (word[0] === 'D' ? 'Flight' : 'flight') +
                          (word.length === 5 ? 's' : ''),
                      )
                    : 'Could not connect. Please retry.'
        return { data: null, error: { code, message } }
      }
    },
})
export async function read<T>(response: Promise<ResponseOf<T>>): Promise<T> {
  const r = await response
  if (r.error) throw new Error(r.error.message)
  return r.data
}
