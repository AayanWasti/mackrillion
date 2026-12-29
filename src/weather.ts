// Fixed campus coordinates. Unix seconds avoid interpreting Toronto times in the visitor's timezone.
export const endpoint =
  'https://api.open-meteo.com/v1/forecast?latitude=43.2609&longitude=-79.9192&current=weather_code&daily=sunrise,sunset&timezone=America%2FToronto&timeformat=unixtime&forecast_days=2'
const toronto = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
})
function local(ms: number) {
  return Object.fromEntries(
    toronto.formatToParts(ms).map((p) => [p.type, Number(p.value)]),
  )
}
type Report = {
  current: { time: number; weather_code: number }
  daily: { sunrise: number[]; sunset: number[] }
}
export function conditions(code: number) {
  if (code >= 95) return 'storm'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 51) return 'rain'
  if (code === 45 || code === 48) return 'fog'
  if (code === 3) return 'overcast'
  return code ? 'clouds' : 'clear'
}
export function sceneAt(ms: number, report?: Report) {
  const { month, day, hour, minute } = local(ms)
  const season = Math.floor((month % 12) / 3) // winter through autumn
  const index =
    report?.daily.sunrise.findIndex((t) => {
      const d = local(t * 1000)
      return month === d.month && day === d.day
    }) ?? -1
  const now = ms / 1000
  const minutes = hour * 60 + minute
  const rise =
    index >= 0 && report
      ? (now - report.daily.sunrise[index]) / 60
      : minutes - 420
  const set =
    index >= 0 && report
      ? (report.daily.sunset[index] - now) / 60
      : 1080 - minutes
  const phase =
    Math.min(rise, set) < -35
      ? 'night'
      : rise < 50
        ? 'dawn'
        : set < 50
          ? 'dusk'
          : 'day'
  const weather =
    report && Math.abs(now - report.current.time) < 3600
      ? conditions(report.current.weather_code)
      : 'clear'
  return { season, phase, weather } as const
}

export function watchCampus(draw: (scene: ReturnType<typeof sceneAt>) => void) {
  let report: Report | undefined
  let last = ''
  let next = 0
  let pending: AbortController | undefined
  let stopped = false
  function render() {
    const scene = sceneAt(Date.now(), report)
    const key = JSON.stringify(scene)
    if (key !== last) draw(scene)
    last = key
  }
  async function refresh() {
    if (document.hidden || stopped) return
    render()
    if (Date.now() < next || pending) return
    const controller = (pending = new AbortController())
    const timer = window.setTimeout(() => controller.abort(), 8000)
    next = Date.now() + 5 * 60000
    try {
      const res = await fetch(endpoint, { signal: controller.signal })
      if (!res.ok) return
      const data: Report = await res.json()
      if (
        stopped ||
        !Number.isInteger(data.current?.weather_code) ||
        !Number.isFinite(data.current.time) ||
        ![data.daily?.sunrise, data.daily?.sunset].every(
          (list) =>
            Array.isArray(list) &&
            list.length === 2 &&
            list.every(Number.isFinite),
        )
      )
        return
      report = data
      next = Date.now() + 15 * 60000
      render()
    } catch {
      // Keep recent conditions through transient outages. Never block a dive.
    } finally {
      clearTimeout(timer)
      pending = undefined
    }
  }
  void refresh()
  const interval = setInterval(refresh, 30000)
  document.addEventListener('visibilitychange', refresh)
  return () => {
    stopped = true
    pending?.abort()
    clearInterval(interval)
    document.removeEventListener('visibilitychange', refresh)
  }
}

// Animate only the transparent foreground, leaving the detailed campus cached.
export function precipitation(
  canvas: HTMLCanvasElement,
  weather: ReturnType<typeof conditions>,
) {
  const ctx = canvas.getContext('2d')!
  const w = canvas.width
  const snow = weather === 'snow'
  const storm = weather === 'storm'
  if (!storm && !snow && weather !== 'rain') return () => {}
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let seed = 313
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const drops = Array.from(
    { length: Math.min(w * (storm ? 1 : 0.65), 900) },
    () => ({ x: random() * w, y: random() * 180, speed: 1 + random() * 0.6 }),
  )
  let frame = 0
  let last = -100
  function paint(t: number) {
    if (!motion.matches) frame = requestAnimationFrame(paint)
    if (t - last < 50) return
    last = t
    ctx.clearRect(0, 0, w, 240)
    for (let i = 0; i < drops.length; i++) {
      const y = (drops[i].y + t * (snow ? 0.016 : 0.13) * drops[i].speed) % 180
      const x = Math.floor(
        (drops[i].x + w + (snow ? 5 * Math.sin(i + t / 750) : -y / 4)) % w,
      )
      ctx.fillStyle = snow ? '#f6fcffdd' : '#ccedff99'
      if (snow) {
        if (y < 172) ctx.fillRect(x, Math.floor(y), 1 + (i % 2), 1 + (i % 2))
      } else if (y < 168) {
        ctx.fillRect(x, Math.floor(y), 1, 2)
        ctx.fillRect(x - 1, Math.floor(y) + 2, 1, 2)
      } else if (y > 172) {
        const r = Math.floor((y - 172) / 2)
        ctx.fillRect(x - r, 174 + (i % 26), 2 * r + 1, 1)
      }
    }
    if (storm && !motion.matches && t % 14000 < 240) {
      ctx.fillStyle = '#dfedffcc'
      for (let y = 0; y < 88; y++)
        ctx.fillRect(
          Math.floor(w * 0.78 - y * 0.45 + (y % 23) * 0.45),
          y,
          y % 23 === 0 ? 11 : 2,
          1,
        )
    }
  }
  function sync() {
    cancelAnimationFrame(frame)
    last = -100
    if (canvas.closest('.surface') && !document.hidden) paint(performance.now())
  }
  const observer = new MutationObserver(sync)
  observer.observe(canvas.closest('.page')!, {
    attributes: true,
    attributeFilter: ['class'],
  })
  motion.addEventListener('change', sync)
  document.addEventListener('visibilitychange', sync)
  sync()
  return () => {
    observer.disconnect()
    motion.removeEventListener('change', sync)
    document.removeEventListener('visibilitychange', sync)
    cancelAnimationFrame(frame)
  }
}
