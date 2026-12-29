// MacKrillion API contract. Shared by the frontend and backend: change it only by agreement.
// Full documentation with example responses: docs/backend-api.md

/** A UUID string. */
export type Uuid = string
/** ISO 8601 in UTC, such as "2027-01-05T15:30:02.000Z". */
export type Timestamp = string
/** A calendar date in Toronto, "YYYY-MM-DD". */
export type GameDate = string

export const FACULTIES = [
  'Engineering', 'Science', 'Health Sciences', 'Business',
  'Humanities', 'Social Sciences', 'Other', 'Prefer not to say',
] as const
/** Self-reported. Never present it as verified. */
export type Faculty = (typeof FACULTIES)[number]

export type RarityTier =
  | 'common' | 'uncommon' | 'rare' | 'very_rare' | 'deep_cut' | 'one_in_a_mackrillion'

export type ApiErrorCode =
  | 'USERNAME_TAKEN' | 'INVALID_USERNAME' | 'INVALID_FACULTY'
  | 'PROFILE_NOT_FOUND' | 'PROFILE_EXISTS'
  | 'NO_DAILY_GAME' | 'ALREADY_COMPLETED' | 'DIVE_NOT_FOUND' | 'DIVE_NOT_COMPLETED'
  | 'INVALID_QUESTION_INDEX' | 'QUESTION_NOT_STARTED' | 'INVALID_ANSWER' | 'QUESTION_EXPIRED'
  | 'UNAUTHORIZED' | 'RATE_LIMITED'
  | 'INTERNAL_ERROR' // network failure or anything unexpected

export interface ApiError { code: ApiErrorCode; message: string }
export type ApiResponse<T> = { data: T; error: null } | { data: null; error: ApiError }

export interface Profile {
  playerId: Uuid
  username: string
  faculty: Faculty | null
  createdAt: Timestamp
  /** Null until the first change. A new change is refused before this time. */
  usernameChangeAllowedAt: Timestamp | null
}

export interface Player {
  playerId: Uuid
  /** Null for a new player: show the username form. */
  profile: Profile | null
}

export interface CurrentQuestion {
  questionIndex: number // 0 to 6
  category: string
  prompt: string
  /** When the 25 seconds begin. The time before it is for the descent animation. */
  startsAt: Timestamp
  deadline: Timestamp
}

export interface DiveResponse {
  questionIndex: number
  category: string
  prompt: string
  timedOut: boolean
  /** Official spelling. The next three are null when the question timed out. */
  answer: string | null
  rarityTier: RarityTier | null
  rarityLabel: string | null
  depthAwarded: number // metres, 0 to 1000
  answeredAt: Timestamp
}

export interface Dive {
  diveId: Uuid
  gameNumber: number
  gameDate: GameDate
  status: 'active' | 'completed'
  totalDepth: number // metres, 0 to 7000
  questionCount: number
  startedAt: Timestamp
  completedAt: Timestamp | null
  /** Compare deadlines with this, never with the device clock. */
  serverTime: Timestamp
  /** Null when the dive is completed, or while it waits for startNextQuestion. */
  currentQuestion: CurrentQuestion | null
  /** The question waiting to be started, 1 to 6. Null if one is open or the dive is completed. */
  nextQuestionIndex: number | null
  /** When a waiting dive closes by itself. Null unless nextQuestionIndex is set. */
  waitingUntil: Timestamp | null
  /** Finished questions, in order. */
  responses: DiveResponse[]
}

export interface DailyStatus {
  gameNumber: number
  gameDate: GameDate
  questionCount: number
  secondsPerQuestion: number
  diveStatus: 'not_started' | 'active' | 'completed'
  dive: Dive | null
  hasProfile: boolean
  nextGameAt: Timestamp
  serverTime: Timestamp
}

export interface AnswerResult {
  /** False means "not an accepted answer": let the player try again. */
  correct: boolean
  answer: string | null
  rarityTier: RarityTier | null
  rarityLabel: string | null
  depthAwarded: number
  /**
   * The official answer to offer when a wrong guess is a likely typo, otherwise null.
   * On a yes, send it with submitAnswer. On a no, let the player keep typing.
   */
  suggestion: string | null
  dive: Dive
}

export interface TimeoutResult {
  /** False if the server's clock has time left, or the question was answered. */
  timedOut: boolean
  dive: Dive
}

export interface PlayerStats {
  currentStreak: number
  longestStreak: number
  personalBestDepth: number | null
  averageDepth: number | null
  totalCompletedDives: number
  /** Null until today's dive is completed. */
  dailyRank: number | null
  dailyPercentBeaten: number | null
  latestDiveIsPersonalBest: boolean
}

export interface DiveResults {
  dive: Dive
  rank: number
  totalPlayers: number
  /** Share of other players with strictly less depth, 0 to 100. Null if there are none. */
  percentBeaten: number | null
  isPersonalBest: boolean
  stats: PlayerStats
}

export interface LeaderboardEntry {
  rank: number // ties share a rank: 1, 1, 3
  username: string
  faculty: Faculty | null
  depth: number
  completedDives: number
  isYou: boolean
}

export interface YourRanking {
  rank: number
  username: string
  faculty: Faculty | null
  depth: number
  completedDives: number
  percentBeaten: number | null
}

interface Leaderboard {
  entries: LeaderboardEntry[] // at most 50
  /** Your place, even outside the top 50. Null until you complete a dive. */
  you: YourRanking | null
  totalPlayers: number
  resetsAt: Timestamp
}
export interface DailyLeaderboard extends Leaderboard { gameNumber: number; gameDate: GameDate }
export interface WeeklyLeaderboard extends Leaderboard { weekStart: GameDate; weekEnd: GameDate }

/** All time: it never resets. */
export interface FacultyLeaderboard {
  minimumParticipants: number
  /** averageDepth is per finished dive; participants counts different players. */
  entries: { rank: number; faculty: Faculty; averageDepth: number; participants: number }[]
}

export interface DiveHistory {
  stats: PlayerStats
  dives: { // the 30 most recent, newest first
    diveId: Uuid
    gameNumber: number
    gameDate: GameDate
    totalDepth: number
    questionsAnswered: number
    completedAt: Timestamp
  }[]
}

export interface MacKrillionApi {
  /** Reuses the saved session, or creates an anonymous player. Call once on load. */
  initializePlayer(captchaToken?: string): Promise<ApiResponse<Player>>
  createProfile(username: string, faculty: Faculty | null): Promise<ApiResponse<Profile>>
  getProfile(): Promise<ApiResponse<Profile>>
  updateProfile(username: string, faculty: Faculty | null): Promise<ApiResponse<Profile>>
  getDailyStatus(): Promise<ApiResponse<DailyStatus>>
  startDailyDive(): Promise<ApiResponse<Dive>>
  /** Reveals the waiting question and starts its 25 seconds. Repeating it never restarts the clock. */
  startNextQuestion(diveId: Uuid, questionIndex: number): Promise<ApiResponse<Dive>>
  submitAnswer(diveId: Uuid, questionIndex: number, answer: string): Promise<ApiResponse<AnswerResult>>
  timeoutQuestion(diveId: Uuid, questionIndex: number): Promise<ApiResponse<TimeoutResult>>
  getDiveResults(diveId: Uuid): Promise<ApiResponse<DiveResults>>
  getDailyLeaderboard(): Promise<ApiResponse<DailyLeaderboard>>
  getWeeklyLeaderboard(): Promise<ApiResponse<WeeklyLeaderboard>>
  getFacultyLeaderboard(): Promise<ApiResponse<FacultyLeaderboard>>
  getDiveHistory(): Promise<ApiResponse<DiveHistory>>
}
