import { cue, unlockSound, isMuted, setMuted } from './sound'
import { landmarks } from './landmarks'
import { precipitation, sceneAt, watchCampus } from './weather'
import { practice, type PracticeLog } from './practice'
import { useEffect, useRef, useState } from 'react'
import { api, read, demo, type Day, type Log, type Profile } from './api'
import { Countdown, Leaders, Modal, Player, Share } from './Community'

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
    setRemaining(25)
    setScreen('intro')
  }
  const [profile, setProfile] = useState<Profile | null>(null)
  const [panel, open] = useState<'profile' | 'board' | 'rules' | null>(null)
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
  const question = day?.questions[index]
  const result = question?.result
  const gain = result?.depth ?? 0
  const total = day?.total_depth ?? 0
  const duration = 1250 + gain * 0.6
  const showingPrompt =
    screen === 'prompt' || screen === 'play' || screen === 'out'
  const atSurface = depth === 0
  const moving = screen === 'dive' && gain > 0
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
    if (d.completed) return finish(d)
    const i = d.questions.findIndex((q) => q.status === 'open')
    if (i < 0 || !d.dive_id) throw Error('Question unavailable. Please retry.')
    sync(d)
    setDepth(d.total_depth)
    setIndex(i)
    setAnswer('')
    setWrong(false)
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
        const active = await read(api.startDailyDive())
        if (request !== epoch.current) return
        setProfile(p)
        sync(active)
        return resume(active)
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
      if (d.dive_id !== id) throw Error('The daily dive has changed.')
      sync(d)
      if (d.questions[index].status === 'open') {
        if (expired) {
          await new Promise((done) => setTimeout(done, 500))
          return
        }
        cue('miss')
        setWrong(true)
        const field = input.current
        field?.focus({ preventScroll: true })
        field?.select()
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
      cue(d.questions[index].result ? 'ping' : 'miss')
      input.current?.blur()
      setWrong(false)
      setScreen('out')
    })
  }
  useEffect(() => {
    if (screen === 'intro') cue('ping')
    if (screen === 'dive' && gain > 0) cue('dive')
    if (screen === 'results') cue('finish')
  }, [screen, gain])
  // Keep the same camera and pilot mounted for the entire dive.
  useEffect(() => {
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    let timer = 0,
      frame = 0
    function after(ms: number, next: Screen) {
      timer = window.setTimeout(() => setScreen(next), reduced ? 0 : ms)
    }
    if (screen === 'intro') after(850, 'prompt')
    if (screen === 'prompt')
      run(async () =>
        resume(
          guest.current
            ? guest.current.start(index)
            : day && question?.starts_at && question.status === 'open'
              ? {
                  ...day,
                  server_time: new Date(
                    Date.now() + offset.current,
                  ).toISOString(),
                }
              : await read(api.startDailyDive()),
        ),
      )
    if (screen === 'out') after(430, 'dive')
    if (screen === 'dive') {
      if (!gain || reduced) {
        setDepth(total)
        timer = window.setTimeout(() => setScreen('settle'), 1100)
      } else {
        const then = performance.now()
        function tick(now: number) {
          const t = Math.min(1, Math.max(0, (now - then) / duration))
          setDepth(total - Math.round(gain * (1 - t * t * (3 - 2 * t))))
          if (t === 1) setScreen('settle')
          else frame = requestAnimationFrame(tick)
        }
        frame = requestAnimationFrame(tick)
      }
    }
    if (screen === 'settle') {
      // The answer response already carries the next live question. Let the
      // descent use the gap without another round trip or restarting its clock.
      const nextStart = day?.questions[index + 1]?.starts_at
      const wait = nextStart
        ? Date.parse(nextStart) - Date.now() - offset.current
        : 0
      timer = window.setTimeout(
        () => {
          if (day?.completed) {
            run(() => finish(day))
            return
          }
          setIndex(index + 1)
          setAnswer('')
          setRemaining(25)
          setScreen('prompt')
        },
        Math.max(reduced ? 0 : 600, wait),
      )
    }
    return () => {
      cancelAnimationFrame(frame)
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
        Math.ceil(
          (Date.parse(question!.ends_at!) - Date.now() - offset.current) / 1000,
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
      className={
        'page mode-' +
        screen +
        (atSurface ? ' surface' : '') +
        (moving ? ' moving' : '')
      }
      style={
        {
          '--dive': depth / 7000,
          '--time': duration + 'ms',
          '--travel': 21 + gain * 0.014 + 'svh',
        } as React.CSSProperties
      }
    >
      <div className="scene">
        <div className="shore">
          <Campus />
        </div>
        <div className="rays" />
        <div className="shoal">
          {Array.from({ length: 35 }, (_, i) => (
            <b
              key={i}
              style={{
                left: ((i * 37) % 98) + '%',
                top: ((i * 17) % 100) + '%',
              }}
            />
          ))}
        </div>
        {Array.from({ length: 12 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 17) % 100) + '%',
              animationDelay: -i * 1.7 + 's',
            }}
          />
        ))}
      </div>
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
        <div className="vessel">
          <Submarine />
          {screen !== 'home' && (
            <div className="gauge">{depth.toLocaleString('en-CA')} m</div>
          )}
        </div>
        {screen === 'dive' && (
          <div className="descent" role="status">
            <span>{result ? result.answer : 'Time’s up'}</span>
            {gain
              ? '+' + gain.toLocaleString('en-CA') + ' m'
              : 'Depth unchanged'}
            {result && <span>{result.tier}</span>}
          </div>
        )}
        {(screen === 'home' || screen === 'intro') && (
          <div className="home">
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
                    : 'Start dive'}
              </button>
              <button
                className="guest-dive"
                onClick={startGuest}
                disabled={screen !== 'home' || (busy && !!day)}
                title="Unranked practice"
              >
                Play as guest
              </button>
              {day?.completed && <Countdown end={reset} />}
              <nav>
                <button disabled={busy} onClick={() => open('profile')}>
                  Profile
                </button>
                <button disabled={busy} onClick={() => open('board')}>
                  Leaderboard
                </button>
                <button onClick={() => open('rules')}>How to play</button>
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
                {depth >= 4500
                  ? 'Trench'
                  : depth >= 4000
                    ? 'Abyss'
                    : depth >= 1000
                      ? 'Midnight zone'
                      : depth >= 200
                        ? 'Twilight zone'
                        : 'Sunlit zone'}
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
                if (answer.trim()) submit(answer)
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
                  setAnswer(e.target.value)
                }}
                maxLength={80}
                autoComplete="off"
              />
              <button
                className="primary"
                disabled={screen !== 'play' || busy || !answer.trim()}
                type="submit"
              >
                {wrong ? 'Try again' : 'Lock in answer'} <span>→</span>
              </button>
            </form>
          </div>
        )}
        {screen === 'results' && log && (
          <div className="results">
            <div className="recap">
              <Submarine />
              <h2 className="eyebrow">DIVE COMPLETE</h2>
              <div className="score">
                {log.depth.toLocaleString('en-CA')}
                <span> m</span>
              </div>
              {'guest' in log ? (
                <p>Guest dive · Unranked</p>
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
        {panel === 'rules' && (
          <Modal title="How to play" close={() => open(null)}>
            <p>
              Play as guest for unranked practice or take one ranked dive per
              day. Answer seven questions, each with 25 seconds. Rarer answers
              take you deeper.
            </p>
            <p>
              Retry until time runs out. A timeout adds no depth. Your ranked
              dive resumes in this browser. New questions arrive at midnight in
              Toronto.
            </p>
          </Modal>
        )}
        {error && (
          <Modal title="Dive interrupted">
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
        {demo && <small className="demo">Demo</small>}
      </section>
      {screen === 'home' && (
        <a
          className="weather-credit"
          href="https://open-meteo.com/"
          target="_blank"
          rel="noreferrer"
        >
          Weather by Open-Meteo
        </a>
      )}
      <footer>An unofficial McMaster student game</footer>
    </main>
  )
}

function Campus() {
  const overlay = useRef<HTMLCanvasElement>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const c = canvas.getContext('2d')!
    const effects = overlay.current!
    let stopEffects: () => void = () => {}
    let scene = sceneAt(Date.now())
    function paint() {
      if (!canvas.clientHeight || !canvas.clientWidth) return
      const { season, weather, phase } = scene
      const night = phase === 'night'
      const snow = season === 0 || weather === 'snow'
      const grey = weather !== 'clear' && weather !== 'clouds'
      const storm = weather === 'storm'
      const frost = '#e6f5ff'
      const w = (canvas.width = Math.round(
        (240 * canvas.clientWidth) / canvas.clientHeight,
      ))
      canvas.height = 240
      const mid = Math.floor(w / 2)
      let seed = 47
      const rand = (n: number) =>
        Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n)
      function box(x: number, y: number, a: number, b: number, color: string) {
        c.fillStyle = color
        c.fillRect(Math.floor(x), Math.floor(y), Math.ceil(a), Math.ceil(b))
      }
      function disc(x: number, y: number, r: number, color: string) {
        for (let k = -r; k <= r; k++) {
          const d = Math.round(Math.sqrt(r * r - k * k))
          box(x - d, y + k, 2 * d + 1, 1, color)
        }
      }
      const sky = c.createLinearGradient(0, 0, 0, 157)
      const palettes = {
        night: ['#080e32', '#182557', '#3b4078', '#a57597'],
        dawn: ['#465490', '#ce7994', '#ffbd80', '#fff5b9'],
        day: ['#2273c2', '#52b5e2', '#ade5f1', '#fff4c4'],
        dusk: ['#573567', '#b85a81', '#fd936c', '#ffe79b'],
      }
      const tones = !grey
        ? palettes[phase]
        : night || storm
          ? ['#0f1830', '#243553', '#444868', '#757692']
          : ['#536884', '#819db4', '#acc2cc', '#e4e5db']
      tones.forEach((v, i) => sky.addColorStop(i / 3, v))
      c.fillStyle = sky
      c.fillRect(0, 0, w, 180)
      if (night && !grey) {
        for (let i = 0; i < w / 4; i++) {
          const x = rand(w),
            y = rand(98)
          box(x, y, 1, 1, '#fff3cb')
          if (i % 12 === 0) {
            box(x - 1, y, 3, 1, '#ffeda4')
            box(x, y - 2, 1, 5, '#ffeda4')
          }
        }
      }
      if (!grey) {
        const x = mid + Math.min(12, Math.floor(w * 0.05))
        const y = night ? 79 : phase === 'day' ? 78 : 99
        disc(x, y, 27, '#fffcc527')
        disc(x, y, 22, night ? '#adcffd44' : '#ffdf8c88')
        disc(x, y, night ? 15 : 18, night ? '#ebf7ff' : '#fff8c5')
        if (night) {
          disc(x - 6, y + 3, 4, '#ccdef4')
          disc(x + 5, y - 6, 3, '#ccdef4')
          disc(x + 3, y + 7, 2, '#ccdef4')
        }
      }
      seed = 87
      for (let x = -45; x < w; x += grey ? 26 : 64 + rand(70)) {
        const y = 26 + rand(85)
        if (grey || weather === 'clouds') {
          const shade =
            night || storm ? '#283454' : grey ? '#a3b6ca' : '#fff6e2'
          for (let j = 0; j < 6; j++) disc(x + j * 8, y, 6 + rand(11), shade)
          box(
            x - 6,
            y,
            56,
            8,
            night || storm ? '#202a48' : grey ? '#889eb5' : '#e1edf5',
          )
        }
        for (let j = 0; j < 14; j++)
          box(
            x + rand(40),
            y - rand(3) * 2,
            rand(29) + 3,
            2,
            night ? '#9eb7ef22' : '#fffad344',
          )
      }
      seed = 47
      for (let x = 0; x < w; x += 3) {
        const h = 15 + Math.sin(x / 23) * 6 + rand(5)
        box(x, 146 - h, 3, h + 26, season === 3 ? '#aa5263' : '#63839a')
        box(
          x,
          154 - h + rand(6),
          3,
          h + 24,
          season === 3 ? '#693b59' : '#41647c',
        )
      }
      const ink = '#301f39'
      function tree(x: number, y: number, r: number, colors: string[]) {
        box(x - 2, y, 5, 180 - y, ink)
        for (let i = 0; i < 62; i++) {
          const a = rand(628) / 100,
            d = rand(r)
          const u = x + Math.cos(a) * d,
            v = y + Math.sin(a) * d
          disc(
            u,
            v,
            3 + rand(5),
            colors[
              Math.min(
                3,
                Math.max(0, Math.floor(((y - v) / r) * 2 + 1.5 + rand(2))),
              )
            ],
          )
        }
        for (let i = 0; i < 120; i++)
          box(x + rand(r * 2) - r, y + rand(r * 2) - r, 2, 1, colors[rand(4)])
      }
      const [red, gold] = [
        [
          ['#293457', '#4c6486', '#91b3cf', frost],
          ['#213851', '#315973', '#809fb6', '#cee7fa'],
        ],
        [
          ['#34514c', '#548451', '#89ba55', '#d4eb83'],
          ['#643552', '#b75d7b', '#ef99a6', '#ffdcc7'],
        ],
        [
          ['#153a42', '#215b46', '#408749', '#89ba4a'],
          ['#204445', '#39744c', '#64a447', '#bbd853'],
        ],
        [
          ['#54203c', '#962844', '#d64b38', '#ff9450'],
          ['#803247', '#c95531', '#ee862a', '#ffcd51'],
        ],
      ][snow ? 0 : season]
      for (let x = -6; x < w + 20; x += 18)
        tree(x, 148 + rand(11), 13, rand(2) ? red : gold)
      const { left, right } = landmarks(c, snow, phase !== 'day' || storm, red)
      for (const side of [-1, 1]) {
        const origin = side < 0 ? left : right
        for (
          let d = Math.min(124, Math.max(63, mid * 0.42));
          d < mid + 45;
          d += 37
        )
          tree(
            origin + side * d,
            116 + rand(24),
            21 + rand(16),
            rand(2) ? gold : red,
          )
        for (let d = 57; d < mid + 30; d += 17)
          tree(origin + side * d, 164, 7 + rand(6), red)
      }
      if (mid > 125) tree(mid - 19, 138, 21, gold)
      // Tint the finished landscape once, preserving warm window lights.
      if (night || grey) {
        const layer = c.getImageData(0, 0, w, 172)
        const pixels = layer.data
        for (let i = 0; i < pixels.length; i += 4) {
          if (
            pixels[i] === 255 &&
            pixels[i + 1] === 214 &&
            pixels[i + 2] === 116
          )
            continue
          pixels[i] *= night ? 0.52 : 0.83
          pixels[i + 1] *= night ? 0.61 : 0.88
          pixels[i + 2] = pixels[i + 2] * 0.82 + (night ? 24 : 20)
        }
        c.putImageData(layer, 0, 0)
      }
      if (weather === 'fog') {
        const fog = c.createLinearGradient(0, 60, 0, 175)
        fog.addColorStop(0, '#d5e8f000')
        fog.addColorStop(1, night ? '#a6b8d8aa' : '#e2f1facc')
        c.fillStyle = fog
        c.fillRect(0, 60, w, 115)
      }
      const water = c.createLinearGradient(0, 172, 0, 240)
      water.addColorStop(
        0,
        night || storm ? '#355478' : grey ? '#619eac' : '#51cdc9',
      )
      water.addColorStop(1, '#0c627e')
      c.fillStyle = water
      c.fillRect(0, 172, w, 68)
      for (let x = 0; x < w; x += 3) {
        const y = 172 + Math.round(1.2 * Math.sin(x / 6))
        box(x, y, 3, 2, '#baffea')
        box(x, y + 2, 3, 1, '#428a9b')
      }
      for (let i = 0; i < w / 2; i++)
        box(rand(w), 176 + rand(63), rand(14) + 1, 1, '#d4fff945')
      stopEffects()
      effects.width = w
      effects.height = 240
      stopEffects = precipitation(effects, weather)
    }
    const stop = watchCampus((next) => {
      scene = next
      paint()
    })
    const observer = new ResizeObserver(paint)
    observer.observe(canvas)
    return () => {
      observer.disconnect()
      stop()
      stopEffects()
    }
  }, [])
  return (
    <>
      <canvas ref={ref} aria-hidden="true" />
      <canvas
        ref={overlay}
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0 }}
      />
    </>
  )
}

function Submarine() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!.getContext('2d')!
    const ink = '#201930',
      wine = '#892044',
      gold = '#ffba39'
    function rect(x: number, y: number, w: number, h: number, color: string) {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    function oval(x: number, y: number, a: number, b: number, color: string) {
      for (let j = -b; j <= b; j++) {
        const r = Math.round(a * Math.sqrt(1 - (j * j) / (b * b)))
        rect(x - r, y + j, r * 2 + 1, 1, color)
      }
    }
    rect(34, 5, 6, 15, ink)
    rect(34, 3, 13, 6, ink)
    rect(36, 5, 9, 2, gold)
    rect(36, 7, 2, 10, '#cc8847')
    rect(2, 31, 15, 7, ink)
    for (const y of [26, 42]) {
      oval(4, y, 3, 7, ink)
      oval(4, y, 1, 5, gold)
    }
    oval(40, 33, 31, 18, ink)
    oval(40, 33, 29, 16, wine)
    oval(39, 30, 27, 12, '#c33c51')
    rect(13, 32, 55, 4, ink)
    rect(13, 33, 55, 2, gold)
    rect(22, 19, 19, 2, '#ff9273')
    for (const x of [21, 33]) {
      oval(x, 28, 5, 5, ink)
      oval(x, 28, 3, 3, '#4796aa')
      rect(x - 2, 26, 3, 2, '#b4fff9')
    }
    oval(58, 31, 17, 17, ink)
    oval(58, 31, 15, 15, gold)
    oval(58, 31, 13, 13, ink)
    oval(58, 31, 11, 11, '#175777')
    oval(58, 29, 10, 9, '#28849b')
    rect(51, 24, 3, 2, '#d4ffff')
    rect(54, 22, 5, 2, '#d4ffff')
    // Original pilot with burgundy flight goggles and a hooked gold beak.
    const pilot = [
      '      kkkkkk',
      '    kkwwwwwwkk',
      '   kwwwwwwwwwwk',
      '  kwwwwwwwwwwwwk',
      ' kkkkkkkkkkkkkkkk',
      ' krrrkkkkkkkkkrrk',
      'krrrkdlllddllldkrk',
      'krrkdlwwddldwwddkk',
      'krrkddddddddddddkk',
      ' krrkkkkkkkyyyyyykk',
      ' kwwwwwwwkyyyyyyyyyk',
      '  kswwwwwkggggkkkyyk',
      '  ksswwwwwkkkkwkkgk',
      ' kwwsswwwwwwwwsk k',
      '  kwwwsswwwwwsk',
      '   krrwwsswwwk',
      '    krrrrrrrk',
      '     kkyyykk',
    ]
    const colors: Record<string, string> = {
      k: ink,
      r: '#b32147',
      w: '#fffae1',
      s: '#c1bdcb',
      d: '#244464',
      l: '#70e3f5',
      y: '#ffcd42',
      g: '#ed8327',
    }
    pilot.forEach((line, j) =>
      [...line].forEach((v, i) => {
        if (colors[v]) rect(49 + i, 23 + j, 1, 1, colors[v])
      }),
    )
    rect(73, 30, 5, 7, ink)
    rect(75, 31, 3, 5, '#fff7b9')
    rect(20, 49, 40, 3, ink)
    rect(22, 49, 36, 1, gold)
  }, [])
  return (
    <div className="sub">
      <div className="wake" />
      <canvas width="80" height="56" ref={ref} aria-hidden="true" />
    </div>
  )
}
