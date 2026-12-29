export type Update = {
  /** Any text not used before. Players see the window again when the top id changes. */
  id: string
  date: string
  changes: { title: string; text: string }[]
}

// To announce an update, add a new block at the TOP of this list.
export const changelog: Update[] = [
  {
    id: '2026-12-29',
    date: 'December 29, 2026',
    changes: [
      {
        title: 'Rest between ranked questions',
        text: 'Ranked flights now wait for you. Read your result, then tap Next question when you’re ready. The 25 second timer only starts after you tap. Your flight waits until midnight in Toronto.',
      },
      {
        title: 'All-time faculties leaderboard',
        text: 'Faculty scores no longer reset. Every finished ranked flight counts, and faculties are ranked by their average altitude per flight.',
      },
    ],
  },
]

const key = 'mackrillion.updates'
const latest = changelog[0]?.id
let seen = false

export function hasNewUpdate() {
  if (seen || !latest) return false
  try {
    return localStorage.getItem(key) !== latest
  } catch {
    return true
  }
}

export function markUpdatesSeen() {
  seen = true
  try {
    if (latest) localStorage.setItem(key, latest)
  } catch {
    /* Session only */
  }
}
