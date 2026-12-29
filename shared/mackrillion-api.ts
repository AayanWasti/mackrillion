// Implements the contract on top of Supabase. Needs @supabase/supabase-js.
//
//   const supabase = createClient(import.meta.env.VITE_SUPABASE_URL,
//                                 import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
//   export const api = createMacKrillionApi(supabase)

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ApiResponse, MacKrillionApi, Player } from './api-contract'

const internalError = (message: string): { data: null; error: { code: 'INTERNAL_ERROR'; message: string } } =>
  ({ data: null, error: { code: 'INTERNAL_ERROR', message } })

export function createMacKrillionApi(supabase: SupabaseClient): MacKrillionApi {
  async function call<T>(fn: string, args?: Record<string, unknown>): Promise<ApiResponse<T>> {
    try {
      const { data, error, status } = await supabase.rpc(fn, args)
      if (!error) return data as ApiResponse<T> // the database already returns { data, error }
      if (status === 401 || error.code === '42501') {
        return { data: null, error: { code: 'UNAUTHORIZED', message: 'Sign in before calling this.' } }
      }
      return internalError(error.message)
    } catch (e) {
      return internalError(e instanceof Error ? e.message : String(e))
    }
  }

  async function signInAndLoad(captchaToken?: string): Promise<ApiResponse<Player>> {
    try {
      const { data } = await supabase.auth.getSession()
      if (data.session) {
        const player = await call<Player>('initialize_player')
        // Only replace a saved session when the server says its account is gone.
        if (player.error?.code !== 'UNAUTHORIZED') return player
        await supabase.auth.signOut({ scope: 'local' })
      }
      const { error } = await supabase.auth.signInAnonymously(captchaToken ? { options: { captchaToken } } : undefined)
      if (error) {
        return error.status === 429
          ? { data: null, error: { code: 'RATE_LIMITED', message: 'Too many new players from this network. Try again later.' } }
          : internalError(error.message)
      }
      return await call<Player>('initialize_player')
    } catch (e) {
      return internalError(e instanceof Error ? e.message : String(e))
    }
  }

  // Shared while running, so React calling it twice cannot create two players.
  let starting: Promise<ApiResponse<Player>> | null = null

  return {
    initializePlayer: (captchaToken) =>
      (starting ??= signInAndLoad(captchaToken).finally(() => { starting = null })),
    createProfile: (username, faculty) => call('create_profile', { p_username: username, p_faculty: faculty }),
    getProfile: () => call('get_profile'),
    updateProfile: (username, faculty) => call('update_profile', { p_username: username, p_faculty: faculty }),
    getDailyStatus: () => call('get_daily_status'),
    startDailyDive: () => call('start_daily_dive'),
    startNextQuestion: (diveId, questionIndex) =>
      call('start_next_question', { p_dive_id: diveId, p_question_index: questionIndex }),
    submitAnswer: (diveId, questionIndex, answer) =>
      call('submit_answer', { p_dive_id: diveId, p_question_index: questionIndex, p_answer: answer }),
    timeoutQuestion: (diveId, questionIndex) =>
      call('timeout_question', { p_dive_id: diveId, p_question_index: questionIndex }),
    getDiveResults: (diveId) => call('get_dive_results', { p_dive_id: diveId }),
    getDailyLeaderboard: () => call('get_daily_leaderboard'),
    getWeeklyLeaderboard: () => call('get_weekly_leaderboard'),
    getFacultyLeaderboard: () => call('get_faculty_leaderboard'),
    getDiveHistory: () => call('get_dive_history'),
  }
}
