import type { PracticeLog } from './practice'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  api,
  read,
  faculties,
  validName,
  type Profile,
  type Board,
  type History,
  type Log,
} from './api'
export function Modal({
  title,
  className,
  close,
  children,
}: {
  title: string
  className?: string
  close?: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    const old = document.activeElement as HTMLElement
    el.showModal()
    if (matchMedia('(pointer:fine)').matches) el.querySelector('input')?.focus()
    return () => {
      el.close()
      old?.focus?.()
    }
  }, [])
  return (
    <dialog
      className={title === 'Leaderboard' ? 'leaderboard' : className}
      ref={ref}
      aria-labelledby="panel-title"
      onCancel={(e) => {
        e.preventDefault()
        close?.()
      }}
    >
      <header>
        <h2 id="panel-title">{title}</h2>
        {close && (
          <button aria-label="Close" onClick={close}>
            ×
          </button>
        )}
      </header>
      {children}
    </dialog>
  )
}
export function Player({
  player,
  guest,
  save,
  close,
}: {
  player: Profile | null
  guest: () => void
  save: (p: Profile) => void
  close: () => void
}) {
  const [edit, setEdit] = useState(!player),
    [name, setName] = useState(player?.username ?? ''),
    [faculty, setFaculty] = useState(player?.faculty ?? '')
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [history, setHistory] = useState<History>(),
    [failed, setFailed] = useState(false)
  useEffect(() => {
    if (player)
      read(api.getDiveHistory())
        .then(setHistory)
        .catch(() => setFailed(true))
  }, [player])
  const p = player
  return (
    <Modal
      title={
        edit ? (p ? 'Edit profile' : 'Choose your username') : 'Pilot profile'
      }
      close={busy ? undefined : close}
    >
      {edit ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            if (!validName(name)) {
              setError('Use 3 to 16 letters, numbers or underscores.')
              return
            }
            setBusy(true)
            try {
              const updated = await read(
                (p ? api.updateProfile : api.createProfile)(
                  name,
                  faculty || null,
                ),
              )
              save(updated)
              setEdit(false)
            } catch (e) {
              setError((e as Error).message)
            } finally {
              setBusy(false)
            }
          }}
        >
          <label>
            Username
            <input
              value={name}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(e) => {
                setName(e.target.value)
                setError('')
              }}
              aria-invalid={!!error}
            />
          </label>
          <small>
            3 to 16 letters, numbers or underscores. Use a nickname.
          </small>
          {error && <p role="alert">{error}</p>}
          <label>
            Faculty (optional)
            <select
              value={faculty}
              onChange={(e) => setFaculty(e.target.value)}
            >
              <option value="">No faculty selected</option>
              {faculties.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <p>
            Progress stays in this browser. Clearing browser data may erase your
            access.
          </p>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : p ? 'Save changes' : 'Take Flight'}
          </button>
          {!p && (
            <div className="guest-choice">
              <button
                disabled={busy}
                type="button"
                className="guest"
                onClick={guest}
              >
                Play as Guest
              </button>
              <small>Unranked practice · No profile or saved progress</small>
            </div>
          )}
        </form>
      ) : (
        p && (
          <>
            <h3>{p.username}</h3>
            <p>{p.faculty || 'No faculty selected'}</p>
            <dl>
              {Object.entries({
                'Daily streak': p.streak + ' days',
                'Longest streak': p.longest + ' days',
                'Personal best': p.best + ' m',
                'Flights completed': p.count,
                'Average altitude': p.average + ' m',
                'Daily rank': p.rank ? '#' + p.rank : 'Unranked',
              }).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <button className="primary" onClick={() => setEdit(true)}>
              Edit profile
            </button>
            <h3>Recent flights</h3>
            {failed
              ? 'History unavailable.'
              : !history
                ? 'Loading…'
                : history.length
                  ? history.map((h) => (
                      <div className="history" key={h.date}>
                        {h.date}
                        <b>{h.depth} m</b>
                      </div>
                    ))
                  : 'No flights yet.'}
          </>
        )
      )}
    </Modal>
  )
}
export function Leaders({ close }: { close: () => void }) {
  const [tab, setTab] = useState(0),
    [board, setBoard] = useState<Board>(),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setError('')
    setBoard(undefined)
    read(
      [
        api.getDailyLeaderboard,
        api.getWeeklyLeaderboard,
        api.getFacultyLeaderboard,
      ][tab](),
    )
      .then((b) => {
        if (active) setBoard(b)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [tab, retry])
  const team = tab === 2
  const rows = board?.entries.slice(0, 50) ?? []
  const outside =
    board?.own &&
    !rows.some(
      (r) =>
        r.rank === board.own!.rank &&
        r.id === board.own!.id &&
        r.faculty === board.own!.faculty,
    )
  return (
    <Modal title="Leaderboard" close={close}>
      <div className="tabs">
        {['Daily', 'Weekly', 'Faculties'].map((x, i) => (
          <button key={x} aria-pressed={i === tab} onClick={() => setTab(i)}>
            {x}
          </button>
        ))}
      </div>
      <p>
        {
          [
            'Today’s altitude',
            'Total altitude this week',
            'Average altitude per flight, all time',
          ][tab]
        }
      </p>
      {error ? (
        <p role="alert">
          {error} <button onClick={() => setRetry(retry + 1)}>Retry</button>
        </p>
      ) : !board ? (
        <p role="status">Loading…</p>
      ) : !rows.length && !outside ? (
        <p>
          {team
            ? 'A faculty appears once 5 of its players finish a flight.'
            : 'No flights yet.'}
        </p>
      ) : (
        <div
          className="ranks"
          role="region"
          aria-label="Rankings"
          tabIndex={0}
          key={tab}
        >
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>{team ? 'Faculty' : 'Pilot / Faculty'}</th>
                {team && <th>Players</th>}
                <th>{team ? 'Avg.' : 'Altitude'}</th>
              </tr>
            </thead>
            <tbody>
              {[...rows, ...(outside ? [board.own!] : [])].map((r, i) => {
                const own =
                  board.own &&
                  (team
                    ? r.faculty === board.own.faculty
                    : !!r.id && r.id === board.own.id)
                return (
                  <tr key={i} className={own ? 'own' : ''} data-rank={r.rank}>
                    <td>
                      <span className="place">{r.rank}</span>
                    </td>
                    <td>
                      {team ? r.faculty : r.username}
                      {own && (
                        <span className="you">{team ? 'Yours' : 'You'}</span>
                      )}
                      {!team && <small>{r.faculty || '—'}</small>}
                    </td>
                    {team && <td>{r.players}</td>}
                    <td>
                      {r.depth.toLocaleString()}{' '}
                      <span className="metres">m</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  )
}
export function Countdown({ end }: { end: number }) {
  const [now, set] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const n = Math.max(0, Math.ceil((end - now) / 1000))
  return (
    <small className="countdown">
      {n
        ? 'Next flight in ' +
          [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
            .map((x) => String(x).padStart(2, '0'))
            .join(':')
        : 'New flight available'}
    </small>
  )
}
export function Share({ log }: { log: Log | PracticeLog }) {
  const [label, set] = useState('Share results'),
    [busy, lock] = useState(false),
    [manual, show] = useState('')
  async function share() {
    if (busy) return
    lock(true)
    const icons: Record<string, string> = {
      common: '🟩',
      uncommon: '🟦',
      rare: '🟪',
      'very rare': '🟨',
      'deep cut': '🟧',
      'one in a mackrillion': '🟥',
    }
    const text = [
      'guest' in log
        ? 'MacKrillion 🪽 Guest flight'
        : 'MacKrillion 🪽 #' + String(log.number).padStart(3, '0'),
      log.questions
        .map((q) =>
          q.result ? icons[q.result.tier.toLowerCase()] || '🟧' : '⬜',
        )
        .join(''),
      '',
      '🪶 ' + log.depth.toLocaleString('en-CA') + ' m',
      ...('guest' in log
        ? []
        : [
            '🏆 #' + log.rank + ' / ' + log.players,
            '🔥 ' + log.streak + ' day streak',
            log.faculty && log.faculty !== 'Prefer not to say'
              ? '🎓 ' + log.faculty
              : '',
          ]),
      '',
      'Can you beat my flight?',
      location.origin + location.pathname,
    ].join('\n')
    try {
      if (navigator.share)
        try {
          await navigator.share({ text })
          return
        } catch (e) {
          if ((e as Error).name === 'AbortError') return
        }
      await navigator.clipboard.writeText(text)
      set('Copied!')
    } catch {
      show(text)
    } finally {
      lock(false)
    }
  }
  return (
    <>
      <button className="primary" disabled={busy} onClick={share}>
        {label}
      </button>
      {manual && (
        <Modal title="Copy results" close={() => show('')}>
          <textarea
            aria-label="Share text"
            readOnly
            rows={10}
            value={manual}
            onFocus={(e) => e.target.select()}
          />
        </Modal>
      )}
    </>
  )
}
