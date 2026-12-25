import { useEffect, useRef } from 'react'
import { watchCampus, sceneAt } from './weather'
import { architecture, seeded } from './tower'
import {
  baseHeight,
  wingHeight,
  moduleHeight,
  modules,
  summit,
  travelDistance,
  ascentDuration,
  flightRank,
  ease,
  clamp,
  wingRate,
  weave,
} from './flightMath'
import { sky } from './sky'
import { mac, frame as sprite } from './mac'

type Frame = { mode: string; height: number; gain: number; tier?: string }
const blend = (a: number, b: number, t: number) => a + (b - a) * t
const textures = ['hall', 'middle'].map((name) => {
  const image = new Image()
  image.src = import.meta.env.BASE_URL + name + '.webp'
  return image
})
const random = seeded(491)
const drops = Array.from({ length: 420 }, () => [random(), random(), random()])
export function Flight(frame: Frame) {
  const canvas = useRef<HTMLCanvasElement>(null),
    latest = useRef(frame)
  latest.current = frame
  useEffect(() => {
    const el = canvas.current!,
      c = el.getContext('2d', { alpha: false })!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let version = 0,
      painted = -1
    let scene = sceneAt(Date.now()),
      art: ReturnType<typeof architecture> | undefined
    const stop = watchCampus((s) => {
      scene = s
      version++
    })
    let last = -100,
      raf = 0,
      mode = '',
      since = 0,
      home = 1,
      reveal = 0,
      zoom = 0,
      stroke = 0,
      effort = 0
    const size = new ResizeObserver(() => {
      version++
      const w = el.clientWidth,
        h = el.clientHeight
      const ratio = Math.min(1, 640 / Math.max(1, h), 1450 / Math.max(1, w))
      el.width = Math.max(1, Math.round(w * ratio))
      el.height = Math.max(1, Math.round(h * ratio))
      c.imageSmoothingEnabled = false
    })
    size.observe(el)
    function paint(now: number) {
      raf = requestAnimationFrame(paint)
      const state = latest.current
      const h = state.height
      const still = reduced.matches
      const flying = state.mode === 'dive' && state.gain > 0
      if (now - last < (flying ? 12 : still ? 100 : 30)) return
      const dt = Math.min(80, now - last)
      last = now
      if (still && mode === state.mode && painted === version) return
      if (!art) {
        if (!textures.every((a) => a.naturalWidth)) return
        art = architecture(textures[0], textures[1])
      }
      painted = still ? version : -1
      if (mode !== state.mode) {
        mode = state.mode
        since = now
      }
      const age = now - since,
        t = still ? 1600 : now
      const tier = flightRank(state.tier)
      const progress = clamp(age / ascentDuration(state.gain))
      const kick = flying && !still ? Math.sin(Math.PI * progress) : 0
      const approach = (a: number, b: number, ms: number) =>
        still ? b : a + Math.sign(b - a) * Math.min(dt / ms, Math.abs(a - b))
      home = approach(home, mode === 'home' ? 1 : 0, 800)
      reveal = approach(reveal, mode === 'out' || mode === 'dive' ? 1 : 0, 460)
      zoom = approach(zoom, mode === 'results' ? 1 : 0, 850)
      const w = el.width,
        v = el.height
      const wide =
        (el.clientWidth >= 760 && w / v > 1.05) ||
        (el.clientHeight < 510 && w / v > 1.45)
      const start = ease(home),
        travel = ease(reveal),
        end = ease(zoom)
      const cinematic = tier === 5 ? kick : 0
      const baseScale = Math.min(v / 594, w / 455)
      const playing = Math.min(v / 690, w / (wide ? 945 : 544))
      const scale = blend(
        playing * (1 - 0.14 * travel - 0.22 * end + 0.135 * cinematic),
        baseScale,
        start,
      )
      const x = Math.round(
        w * blend(blend(wide ? 0.223 : 0.335, 0.397, travel), 0.5, start),
      )
      const high = ease((h - 6680) / 320)
      const anchor = blend(
        blend(wide ? 0.56 : 0.207, 0.61, travel),
        0.686,
        start,
      )
      const distance = travelDistance(h)
      const feet = v * anchor
      const ground = Math.round(feet + distance * scale)
      const clouds = sky(c, h, t, scene, ground)
      clouds(false)
      // Shared rounded edges, including during zoom. Never allocate a world-size bitmap.
      const edge = (u: number) => Math.round(ground - scale * u)
      function section(img: HTMLCanvasElement, bottom: number, height: number) {
        const left = Math.round(x - (img.width / 2) * scale),
          width = 2 * (x - left)
        const y = edge(bottom + height),
          b = edge(bottom)
        if (b > 0 && y < v) c.drawImage(img, left, y, width, b - y + 1)
      }
      if (edge(wingHeight) < v) {
        const half = Math.round(1134 * scale),
          top = edge(wingHeight),
          bottom = edge(-470)
        c.drawImage(art.campus, x - half, top, 2 * half, bottom - top + 1)
        for (const side of [-1, 1]) {
          const unit = Math.max(1, Math.round(560 * scale))
          const extent = side === 1 ? w - x : x
          for (let offset = half; offset < extent; offset += unit) {
            c.drawImage(
              art.campus,
              side === 1 ? 1708 : 0,
              0,
              560,
              860,
              side === 1 ? x + offset : x - offset - unit,
              top,
              unit,
              bottom - top + 1,
            )
          }
        }
        if (bottom < v) {
          c.fillStyle = '#405933'
          c.fillRect(0, bottom, w, v)
        }
      }
      section(art.foot, 0, baseHeight)
      const first = Math.max(
        0,
        Math.floor(((ground - v) / scale - baseHeight) / moduleHeight),
      )
      for (
        let i = first;
        i < modules && edge(baseHeight + i * moduleHeight) > 0;
        i++
      )
        section(art.tiles[i % 2], baseHeight + i * moduleHeight, moduleHeight)
      section(art.cap, baseHeight + modules * moduleHeight, 470)
      clouds(true)
      const night = scene.phase === 'night',
        weather = scene.weather,
        local = 1 - ease(h / 1700)
      const shade =
        local * (night ? 0.43 : scene.phase !== 'day' ? 0.15 : 0) +
        ease((h - 4850) / 2000) * 0.22
      if (shade) {
        c.fillStyle = 'rgba(23,20,73,' + shade + ')'
        c.fillRect(0, 0, w, v)
      }
      if (weather === 'fog' || weather === 'overcast' || weather === 'storm') {
        c.globalAlpha = local * 0.28
        c.fillStyle = weather === 'fog' ? '#cad2df' : '#354967'
        c.fillRect(0, 0, w, v)
        c.globalAlpha = 1
      }
      if (ground < v * 1.5) {
        for (const side of [-1, 1]) {
          const px = x + side * 215 * scale,
            py = ground - 167 * scale
          const aura = c.createRadialGradient(px, py, 0, px, py, 52 * scale)
          aura.addColorStop(0, '#fff2a7')
          aura.addColorStop(0.24, '#ffba5455')
          aura.addColorStop(1, '#ffb53800')
          c.fillStyle = aura
          c.fillRect(px - 52 * scale, py - 52 * scale, 104 * scale, 104 * scale)
        }
      }
      if (
        local &&
        (weather === 'rain' || weather === 'snow' || weather === 'storm')
      ) {
        const snow = weather === 'snow'
        c.globalAlpha = 0.74 * local
        c.fillStyle = snow ? '#fff' : '#d3ecff'
        for (const [a, b, d] of drops.slice(
          0,
          weather === 'storm' ? 420 : 225,
        )) {
          const y = (v * b + t * (snow ? 0.033 : 0.31) * (1 + d)) % v
          const px = Math.floor(
            (w * (a + 2) +
              (snow ? Math.cos(t * 0.001 + 20 * b) * 8 : -y * 0.16)) %
              w,
          )
          c.fillRect(
            px,
            Math.floor(y),
            snow ? 1 + Math.round(d) : 1,
            snow ? 2 : 6,
          )
        }
        c.globalAlpha = 1
      }
      const landing = h >= 7000 ? end : 0
      // Gather for a moment, then beat hard for the length of the climb.
      const gather =
        mode === 'out' && state.gain > 0 && !still
          ? Math.sin(Math.PI * clamp(age / 520))
          : 0
      effort = approach(effort, flying && progress < 0.9 ? 1 : 0, 260)
      // Accumulated so that a change of pace never skips part of a stroke.
      if (still) stroke = 0.2
      else stroke = (stroke + (dt / 1000) * wingRate(effort, tier)) % 1
      const ready = mode === 'intro' ? clamp(age / 260) : 1
      const airborne = 1 - start
      const factor =
        Math.min(v / (wide ? 302 : 359), w / (wide ? 156 : 212)) *
        (1 + 0.22 * cinematic + 0.15 * start)
      // Mac flies up the face of the tower, weaving a little as he goes.
      const reach = Math.min(74 * scale, w * 0.12)
      const drift = (at: number) =>
        still ? 0 : weave(at) * reach * (flying ? 1 : 0)
      const idle = still ? 0 : Math.sin(t * 0.0011) * reach * 0.16
      const center = blend(x, x - 48 * scale, landing)
      const bx = Math.round(center + (drift(progress) + idle) * airborne)
      const lean =
        flying && !still ? 0.3 * Math.cos(progress * 2 * Math.PI) * kick : 0
      // The body rises on each push and sinks as the wings recover.
      const bob = still ? 0 : Math.cos(2 * Math.PI * (stroke - 0.5)) * factor
      const lift =
        airborne * (v * 0.026 + bob * (1 + effort) * (1 - landing)) +
        kick * v * 0.13 -
        gather * v * 0.022
      const by = Math.round(blend(feet - lift, edge(summit + 47), landing))
      if (start || landing) {
        c.globalAlpha = 0.48 * Math.max(start, landing)
        c.fillStyle = '#251729'
        c.beginPath()
        c.ellipse(bx, by, 17 * factor, 3 * factor, 0, 0, 7)
        c.fill()
        c.globalAlpha = 1
      }
      if (kick > 0 && tier >= 2) {
        const gold = tier >= 4
        if (tier >= 3) {
          // A wake that follows the path he just flew.
          const length = (tier === 5 ? 118 : 66) * kick * factor
          const step = Math.max(2, Math.round(factor))
          for (let y = 0; y < length; y += step) {
            const f = y / length
            const past = center + drift(progress - f * 0.16) + idle
            c.globalAlpha = (1 - f) * 0.62
            c.fillStyle = gold ? '#ffce49' : '#d02a5c'
            for (let i = -1; i <= 1; i++)
              c.fillRect(
                Math.round(past + i * (9 - 5 * f) * factor),
                Math.round(by - 4 * factor + y),
                Math.max(1, Math.round((2.4 - 1.6 * f) * factor)),
                step,
              )
          }
          c.globalAlpha = 1
        }
        for (let i = 0; i < 8 + tier * tier * 2; i++) {
          const f = (t * 0.0015 + drops[i][0]) % 1
          c.globalAlpha = kick * (1 - f)
          const px = Math.round(
              bx + (drops[i][1] - 0.5) * factor * (40 + f * 44),
            ),
            py = Math.round(by + f * v * 0.41)
          c.fillStyle = gold && i % 3 ? '#ffca45' : '#fffde5'
          c.fillRect(px, py, 3, 3)
          if (tier === 5 && i % 4 === 0) {
            c.fillRect(px - 3, py + 1, 9, 1)
            c.fillRect(px + 1, py - 3, 1, 9)
          }
        }
        c.globalAlpha = 1
      }
      const pilot = mac({
        time: t,
        phase: stroke,
        air: airborne > 0.18 && landing < 0.85,
        climb: still ? 0 : effort,
        lean,
        crouch: still
          ? 0
          : mode === 'intro'
            ? Math.sin(ready * Math.PI)
            : Math.max(gather, Math.sin(landing * Math.PI)),
      })
      c.drawImage(
        pilot,
        bx - Math.round(sprite.x * factor),
        by - Math.round(sprite.y * factor),
        Math.round(sprite.width * factor),
        Math.round(sprite.height * factor),
      )
    }
    raf = requestAnimationFrame(paint)
    return () => {
      cancelAnimationFrame(raf)
      stop()
      size.disconnect()
    }
  }, [])
  return <canvas ref={canvas} className="flight" aria-hidden="true" />
}
