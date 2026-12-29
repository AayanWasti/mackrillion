import { ascentDuration, sceneHeight } from './flightMath'
import { cue, unlockSound, isMuted, setMuted } from './sound'
import { Flight } from './Flight'
import { practice, type PracticeLog } from './practice'
import { useEffect, useRef, useState } from 'react'
import { api, read, type Day, type Log, type Profile } from './api'
import { Countdown, Leaders, Modal, Player, Share } from './Community'
import { hasNewUpdate, markUpdatesSeen } from './changelog'
import { WhatsNew } from './WhatsNew'

type Screen =
  'home' | 'dive' | 'play' | 'intro' | 'prompt' | 'out' | 'settle' | 'results'

export default function App() {
  useEffect(() => {
    // Mobile keyboards can shrink the visual viewport without changing CSS vh.
    const viewport = window.visualViewport
    const root = document.getElementById('root')!
    function resize() {
      if (viewport && viewport.scale !== 1) return
      root.style.height = (viewport?.height ?? window.innerHeight) + 'px'
      root.style.top = (viewport?.offsetTop ?? 0) + 'px'
    }
    resize()
    viewport?.addEventListener('resize', resize)
    viewport?.addEventListener('scroll', resize)
    window.addEventListener('resize', resize)
    return () => {
      viewport?.removeEventListener('resize', resize)
      viewport?.removeEventListener('scroll', resize)
      window.removeEventListener('resize', resize)
    }
  }, [])
  const [screen, setScreen] = useState<Screen>('home')
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [silent, silence] = useState(isMuted)
  const epoch = useRef(0)
  const guest = useRef<ReturnType<typeof practice> | null>(null)
  function startGuest() {
    // A pending ranked connection must never interrupt a local game.
    epoch.current++
    pending.current = false
    setBusy(false)
    guest.current = practice()
    open(null)
    fail('')
    setLog(undefined)
    setDay(undefined)
    setDepth(0)
    setIndex(0)
    setAnswer('')
    setWrong(false)
    setOffer(null)
    setRemaining(25)
    setScreen('intro')
  }
  const [profile, setProfile] = useState<Profile | null>(null)
  const [panel, open] = useState<
    'profile' | 'board' | 'rules' | 'updates' | null
  >(null)
  const [day, setDay] = useState<Day>()
  const [log, setLog] = useState<Log | PracticeLog>()
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const offset = useRef(0)
  const [remaining, setRemaining] = useState(25)
  const input = useRef<HTMLInputElement>(null)
  const [depth, setDepth] = useState(0)
  const [wrong, setWrong] = useState(false)
  // The answer on offer after a likely typo: "Did you mean...?"
  const [offer, setOffer] = useState<string | null>(null)
  const offeredAt = useRef(0)
  const question = day?.questions[index]
  const result = question?.result
  const gain = result?.depth ?? 0
  const total = day?.total_depth ?? 0
  const duration = ascentDuration(gain)
  const travelling =
    screen === 'out' || screen === 'dive' || screen === 'settle'
  const showingPrompt =
    screen === 'prompt' || screen === 'play' || screen === 'out'
  const reset =
    day && !guest.current
      ? Date.parse(day.next_challenge_at) - offset.current
      : 0
  function sync(d: Day) {
    offset.current = Date.parse(d.server_time) - Date.now()
    setDay(d)
  }
  async function run(task: () => Promise<void>) {
    if (pending.current) return
    const request = epoch.current
    pending.current = true
    setBusy(true)
    fail('')
    try {
      await task()
    } catch (e) {
      if (request === epoch.current)
        fail((e as Error).message || 'Connection lost.')
    } finally {
      if (request === epoch.current) {
        pending.current = false
        setBusy(false)
      }
    }
  }
  async function finish(d: Day) {
    if (guest.current) {
      setLog({ guest: true, questions: d.questions, depth: d.total_depth })
      setDepth(d.total_depth)
      setScreen('results')
      return
    }
    const summary = await read(api.getDiveResults(d.dive_id!))
    if (
      !summary ||
      summary.questions?.length !== 7 ||
      ![
        summary.depth,
        summary.rank,
        summary.players,
        summary.beaten ?? 0,
        summary.streak,
        summary.best,
        summary.number,
      ].every(Number.isFinite)
    )
      throw Error('Results unavailable.')
    setLog(summary)
    setDepth(summary.depth)
    setScreen('results')
  }
  async function resume(d: Day) {
    if (d.completed) {
      sync(d)
      return finish(d)
    }
    const i = d.questions.findIndex((q) => q.status === 'open')
    const next = d.questions.findIndex((q) => q.status === 'ready')
    if ((i < 0 && next < 1) || !d.dive_id)
      throw Error('Question unavailable. Please retry.')
    sync(d)
    setDepth(d.total_depth)
    setIndex(i < 0 ? next - 1 : i)
    setAnswer('')
    setWrong(false)
    setOffer(null)
    if (i < 0) {
      // Between questions: show the last result and wait for the button.
      setScreen('settle')
      return
    }
    setRemaining(
      Math.min(
        25,
        Math.max(
          0,
          Math.ceil(
            (Date.parse(d.questions[i].ends_at!) - Date.parse(d.server_time)) /
              1000,
          ),
        ),
      ),
    )
    setScreen('play')
  }
  function boot() {
    const request = epoch.current
    run(async () => {
      await read(api.initializePlayer())
      if (request !== epoch.current) return
      const p = await read(api.getProfile())
      const d = await read(api.getDailyStatus())
      if (request !== epoch.current) return
      if (p && !d.completed && d.dive_id) {
        // Resuming must never start a waiting question, so nothing is started here.
        setProfile(p)
        return resume(d)
      }
      setProfile(p)
      sync(d)
      setLog(undefined)
      setAnswer('')
      setWrong(false)
      setIndex(0)
      setDepth(0)
      setScreen('home')
    })
  }
  useEffect(() => {
    boot()
  }, [])
  useEffect(() => {
    if (!reset || screen !== 'home' || error || busy) return
    const timer = setTimeout(
      () => {
        open(null)
        boot()
      },
      Math.max(100, reset - Date.now() + 100),
    )
    return () => clearTimeout(timer)
  }, [reset, screen, error, busy])
  useEffect(() => {
    // Wait for the home screen to settle: a resumed flight must not be covered.
    if (screen !== 'home' || !day || busy || error || panel) return
    if (hasNewUpdate()) open('updates')
  }, [screen, day, busy, error, panel])
  function start() {
    if (day?.completed) {
      run(() => finish(day))
      return
    }
    if (!profile) {
      open('profile')
      return
    }
    setScreen('intro')
  }
  function confirm() {
    // A second tap of Enter on the typo must not say yes unseen.
    if (offer && Date.now() - offeredAt.current > 350) submit(offer)
  }
  function decline() {
    setOffer(null)
    input.current?.focus({ preventScroll: true })
    input.current?.select()
  }
  async function submit(value: string) {
    if (!day || !question || screen !== 'play' || pending.current || error)
      return
    const id = day.dive_id!
    const expired = Date.now() + offset.current >= Date.parse(question.ends_at!)
    await run(async () => {
      const d = guest.current
        ? guest.current.answer(index, expired ? '' : value)
        : await read(
            expired
              ? api.timeoutQuestion(id, index)
              : api.submitAnswer(id, index, value),
          )
      if (d.dive_id !== id) throw Error('The daily flight has changed.')
      sync(d)
      if (d.questions[index].status === 'open') {
        if (expired) {
          await new Promise((done) => setTimeout(done, 500))
          return
        }
        const field = input.current
        field?.focus({ preventScroll: true })
        field?.select()
        if (d.suggestion) {
          setOffer(d.suggestion)
          offeredAt.current = Date.now()
          return
        }
        cue('wrong')
        setWrong(true)
        if (field && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          field.getAnimations().forEach((a) => a.cancel())
          field.animate(
            [0, -7, 7, -5, 5, -2, 0].map((x) => ({
              transform: 'translateX(' + x + 'px)',
            })),
            320,
          )
        }
        return
      }
      cue(d.questions[index].result ? 'chime' : 'wrong')
      input.current?.blur()
      setWrong(false)
      setOffer(null)
      setScreen('out')
    })
  }
  useEffect(() => {
    if (screen === 'intro') cue('chime')
    if (screen === 'dive' && gain > 0) cue('takeoff')
    if (screen === 'results') cue('finish')
  }, [screen, gain])
  // Keep the same camera and pilot mounted for the entire flight.
  useEffect(() => {
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    let timer = 0
    function after(ms: number, next: Screen) {
      timer = window.setTimeout(() => setScreen(next), reduced ? 0 : ms)
    }
    if (screen === 'intro') after(850, 'prompt')
    if (screen === 'prompt')
      run(async () =>
        resume(
          guest.current
            ? guest.current.start(index)
            : await read(
                index && day?.dive_id
                  ? api.startNextQuestion(day.dive_id, index)
                  : api.startDailyDive(),
              ),
        ),
      )
    if (screen === 'out') after(520, 'dive')
    if (screen === 'dive') {
      // The flight animates itself. Only its end matters here.
      timer = window.setTimeout(
        () => {
          setDepth(total)
          setScreen('settle')
        },
        !gain || reduced ? 1100 : duration,
      )
    }
    if (screen === 'settle') {
      // Players move on when they tap the button, so no clock runs while they read.
      if (!day?.completed) return
      timer = window.setTimeout(
        () => run(() => finish(day)),
        reduced ? 0 : 480,
      )
    }
    return () => {
      window.clearTimeout(timer)
    }
  }, [screen, index, gain, duration, total])
  useEffect(() => {
    if (screen !== 'play') return
    if (!question?.ends_at || error) return
    input.current?.focus({ preventScroll: true })
    function tick() {
      const seconds = Math.max(
        0,
        Math.min(
          25,
          Math.ceil(
            (Date.parse(question!.ends_at!) - Date.now() - offset.current) /
              1000,
          ),
        ),
      )
      setRemaining(seconds)
      if (!seconds) submit('')
    }
    tick()
    const timer = setInterval(tick, 100)
    return () => clearInterval(timer)
  }, [screen, question, error])
  return (
    <main
      onPointerDownCapture={unlockSound}
      onKeyDownCapture={unlockSound}
      className={'page mode-' + screen}
    >
      <Flight
        mode={screen}
        from={travelling ? total - gain : depth}
        to={travelling ? total : depth}
        tier={result?.tier}
      />
      <button
        type="button"
        className="sound-switch"
        aria-label="Sound effects"
        aria-pressed={!silent}
        title={silent ? 'Enable sound effects' : 'Mute sound effects'}
        onClick={() => {
          setMuted(!silent)
          silence(!silent)
        }}
      >
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="currentColor"
        >
          <path d="M2 9h4l6-5v16l-6-5H2z" />
          <path
            d={silent ? 'M16 9l6 6m0-6-6 6' : 'M15 8q4 4 0 8m3-11q7 7 0 14'}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
      </button>
      <section className="content">
        {screen === 'settle' && !day?.completed && (
          <button
            className="next-question"
            autoFocus
            onClick={() => {
              setIndex(index + 1)
              setAnswer('')
              setRemaining(25)
              setScreen('prompt')
            }}
          >
            Next question →
          </button>
        )}
        {(screen === 'out' || screen === 'dive' || screen === 'settle') && (
          <div className="award" role="status">
            <span>{result ? result.answer : 'Time’s up'}</span>
            {gain
              ? '+' + gain.toLocaleString('en-CA') + ' m'
              : 'Altitude unchanged'}
            {result && <span>{result.tier}</span>}
          </div>
        )}
        {(screen === 'home' || screen === 'intro') && (
          <div className="home" inert={screen !== 'home'}>
            <button className="view-updates" onClick={() => open('updates')}>
              View updates
            </button>
            <header>
              <h1>
                Mac<span>Krillion</span>
              </h1>
              <div className="edition">
                ✦ &nbsp; McMaster University &nbsp; ✦
              </div>
            </header>
            <div className="menu">
              <button
                className="primary"
                onClick={start}
                disabled={screen !== 'home' || busy || !day}
              >
                {busy
                  ? 'Connecting…'
                  : day?.completed
                    ? 'View today’s results'
                    : 'Take Flight'}
              </button>
              <button
                className="guest-flight"
                onClick={startGuest}
                disabled={screen !== 'home' || (busy && !!day)}
                title="Unranked practice"
              >
                Play as Guest
              </button>
              {day?.completed && <Countdown end={reset} />}
              <nav>
                <button disabled={busy} onClick={() => open('profile')}>
                  Profile
                </button>
                <button disabled={busy} onClick={() => open('board')}>
                  Leaderboard
                </button>
                <button onClick={() => open('rules')}>How to Play</button>
              </nav>
            </div>
          </div>
        )}
        {showingPrompt && day && question && (
          <div className="game">
            <div className="game-meta">
              <span>
                {guest.current ? 'GUEST' : 'PROMPT'} {index + 1} /{' '}
                {day.questions.length}
              </span>
              <strong>
                {
                  [
                    'Campus',
                    'Hamilton',
                    'Open sky',
                    'Cloudbank',
                    'Golden hour',
                    'Twilight',
                    'Aurora',
                    'Summit',
                  ][Math.min(7, Math.floor(sceneHeight(depth) / 1000))]
                }
              </strong>
            </div>
            <div className="segments" aria-hidden="true">
              {day.questions.map((q, i) => (
                <div
                  key={q.id}
                  className={
                    q.status === 'timed_out' || q.status === 'answered'
                      ? q.result
                        ? 'correct'
                        : 'missed'
                      : i === index
                        ? 'active'
                        : ''
                  }
                />
              ))}
            </div>
            <div className="question-top">
              <span className="category">{question.category}</span>
              {
                <span className={'timer ' + (remaining <= 5 ? 'urgent' : '')}>
                  {remaining}s
                </span>
              }
            </div>
            {
              <progress
                aria-label="Time remaining"
                value={remaining}
                max={25}
              />
            }
            <h2>{question.prompt ?? 'Loading…'}</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (offer) confirm()
                else if (answer.trim()) submit(answer)
              }}
            >
              <label htmlFor="answer">Your answer</label>
              <input
                readOnly={busy}
                disabled={screen !== 'play'}
                ref={input}
                id="answer"
                placeholder="Type your answer…"
                value={answer}
                aria-invalid={wrong}
                onChange={(e) => {
                  setWrong(false)
                  setOffer(null)
                  setAnswer(e.target.value)
                }}
                onKeyDown={(e) => {
                  if (offer && e.key === 'Escape') decline()
                }}
                maxLength={80}
                autoComplete="off"
              />
              <div className="offer-status" role="status">
                {offer && (
                  <p className="offer">
                    Did you mean <strong>{offer}</strong>?
                  </p>
                )}
              </div>
              {offer ? (
                <div className="offer-actions">
                  <button
                    className="primary"
                    type="submit"
                    disabled={screen !== 'play' || busy}
                  >
                    Yes, lock it in
                  </button>
                  <button
                    className="offer-no"
                    type="button"
                    disabled={screen !== 'play' || busy}
                    onClick={decline}
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  className="primary"
                  disabled={screen !== 'play' || busy || !answer.trim()}
                  type="submit"
                >
                  {wrong ? 'Try again' : 'Lock in answer'} <span>→</span>
                </button>
              )}
            </form>
          </div>
        )}
        {screen === 'results' && log && (
          <div className="results">
            <div className="recap">
              <h2 className="eyebrow">FLIGHT COMPLETE</h2>
              <div className="score">
                {log.depth.toLocaleString('en-CA')}
                <span> m</span>
              </div>
              {'guest' in log ? (
                <p>Guest flight · Unranked</p>
              ) : (
                <>
                  {' '}
                  <p>
                    #{log.rank} / {log.players} on campus
                    {log.beaten !== null && <> · Beat {log.beaten}%</>}
                  </p>
                  <p>
                    {log.streak} day streak ·{' '}
                    {log.personalBest ? 'New best!' : 'Best'}{' '}
                    {log.best.toLocaleString()} m
                  </p>
                  <Countdown end={reset} />
                </>
              )}
            </div>
            <div className="result-list">
              {log.questions.map((q) => (
                <div key={q.id}>
                  <div>
                    <strong>{q.result?.tier || 'Timed out'}</strong>
                    <small>{q.result?.answer || q.category || q.prompt}</small>
                  </div>
                  <b>+{q.result?.depth ?? 0} m</b>
                </div>
              ))}
            </div>
            <div className="actions">
              <Share log={log} />
              {'guest' in log ? (
                <button onClick={startGuest}>Play again</button>
              ) : (
                <button disabled={busy} onClick={() => open('board')}>
                  Leaderboard
                </button>
              )}
              <button
                onClick={() => {
                  guest.current = null
                  setDay(undefined)
                  setScreen('home')
                  setDepth(0)
                  boot()
                }}
              >
                Return home
              </button>
            </div>
          </div>
        )}
        {panel === 'profile' && (
          <Player
            player={profile}
            guest={startGuest}
            close={() => open(null)}
            save={(p) => {
              setProfile(p)
              if (!profile) {
                open(null)
                setScreen('intro')
              }
            }}
          />
        )}
        {panel === 'board' && <Leaders close={() => open(null)} />}
        {panel === 'updates' && (
          <WhatsNew
            close={() => {
              markUpdatesSeen()
              open(null)
            }}
          />
        )}
        {panel === 'rules' && (
          <Modal title="How to play" close={() => open(null)}>
            <p>
              Play as a guest for unranked practice or take one ranked Daily
              Flight. Answer seven questions, each with 25 seconds. Rarer
              answers take you higher.
            </p>
            <p>
              Retry until time runs out. A timeout adds no altitude. Rest
              between questions if you like. Your ranked flight waits in this
              browser until midnight in Toronto, when new questions arrive.
            </p>
            <p>
              <small>
                An unofficial McMaster student game.{' '}
                <a
                  href="https://open-meteo.com/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Weather by Open-Meteo
                </a>
              </small>
            </p>
          </Modal>
        )}
        {error && (
          <Modal title="Flight interrupted">
            <p role="alert">{error}</p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => location.reload()}
            >
              Reconnect
            </button>
            <button className="guest" onClick={startGuest}>
              Play as guest
            </button>
          </Modal>
        )}
      </section>
    </main>
  )
}