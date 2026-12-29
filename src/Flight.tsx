import { useEffect, useRef } from 'react'
import { watchCampus, sceneAt } from './weather'
import { architecture, seeded } from './tower'
import {
  baseHeight,
  wingHeight,
  moduleHeight,
  modules,
  capHeight,
  summit,
  perches,
  perchFor,
  hop,
  landing,
  ascentDuration,
  flightRank,
  ease,
  clamp,
  wingRate,
} from './flightMath'
import { sky } from './sky'
import { mac, frame as sprite } from './mac'

// Scores before and after the current answer. They are equal while Mac rests.
type Frame = { mode: string; from: number; to: number; tier?: string }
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
      framing = 0,
      camera = Number.NaN,
      stroke = 0,
      effort = 0,
      lean = 0,
      shown = -1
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
      const still = reduced.matches
      const gain = state.to - state.from
      const moving = ['intro', 'out', 'dive', 'settle'].includes(state.mode)
      if (now - last < (still ? 100 : moving ? 12 : 30)) return
      const dt = Math.min(80, now - last)
      last = now
      if (
        still &&
        mode === state.mode &&
        shown === state.to &&
        painted === version
      )
        return
      if (!art) {
        if (!textures.every((a) => a.naturalWidth)) return
        art = architecture(textures[0], textures[1])
      }
      painted = still ? version : -1
      shown = state.to
      if (mode !== state.mode) {
        // Launch on a full downstroke.
        if (state.mode === 'dive') stroke = 0
        mode = state.mode
        since = now
      }
      const age = now - since,
        t = still ? 1600 : now
      const tier = flightRank(state.tier)
      const w = el.width,
        v = el.height
      const wide =
        (el.clientWidth >= 760 && w / v > 1.05) ||
        (el.clientHeight < 510 && w / v > 1.45)
      const approach = (a: number, b: number, ms: number) =>
        still ? b : a + Math.sign(b - a) * Math.min(dt / ms, Math.abs(a - b))

      // Mac. Rest on a perch, or be somewhere on the hop to the next one.
      const start = perchFor(state.from),
        goal = perchFor(state.to)
      const flying = mode === 'dive' && gain > 0 && !still
      const progress = flying ? clamp(age / ascentDuration(gain)) : 0
      const side = start % 2 ? -1 : 1
      const place = (p: number) => {
        const at = hop(perches[start], perches[goal], side, p)
        // The flagpole takes the middle of the roof.
        const a = perches[start] === summit ? -48 : 0,
          b = perches[goal] === summit ? -48 : 0
        at.x += blend(a, b, ease(p))
        return at
      }
      const arrived = still
        ? mode === 'dive' || mode === 'settle'
        : mode === 'settle'
      const pilot = place(flying ? progress : arrived ? 1 : 0)
      const kick = flying ? Math.sin(Math.PI * clamp(progress / landing)) : 0
      const braking = flying ? ease((progress - 0.66) / 0.2) : 0

      // Camera. It chases Mac and is never tied to the kind of screen, so a new
      // question starts exactly where the last landing left the view.
      home = approach(home, mode === 'home' ? 1 : 0, 850)
      framing = approach(
        framing,
        !wide && gain > 0 && (mode === 'out' || flying) ? 1 : 0,
        520,
      )
      const scale = Math.min(v / 594, w / (wide ? 900 : 455))
      const x = Math.round(w * blend(wide ? 0.25 : 0.5, 0.5, ease(home)))
      const anchor = blend(
        blend(wide ? 0.66 : 0.25, 0.52, ease(framing)),
        0.686,
        ease(home),
      )
      const apart = ((pilot.y - camera) * scale) / v
      if (still || !(Math.abs(apart) < 1.2)) camera = pilot.y
      else {
        camera += (pilot.y - camera) * (1 - Math.exp(-dt / 190))
        // Never let him leave the frame on the longest climbs.
        const slack = (v * (wide ? 0.27 : 0.2)) / scale
        camera = Math.max(pilot.y - slack, camera)
      }
      // Position on the 7000-step scale that the sky is drawn on.
      const h = clamp(camera / summit) * 7000
      const ground = Math.round(v * anchor + camera * scale)
      const clouds = sky(c, h, t, scene, Math.max(0, camera) * scale)
      clouds(false)
      // Shared rounded edges. Never allocate a world-size bitmap.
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
          // Flip every other copy so that neighbouring edges always match.
          for (let n = 0; half + n * unit < extent; n++) {
            const left = x + side * (half + n * unit) - (side === 1 ? 0 : unit)
            c.save()
            if (n % 2 === 0) {
              c.translate(2 * left + unit, 0)
              c.scale(-1, 1)
            }
            c.drawImage(
              art.campus,
              side === 1 ? 1708 : 0,
              0,
              560,
              860,
              left,
              top,
              unit,
              bottom - top + 1,
            )
            c.restore()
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
      section(art.cap, baseHeight + modules * moduleHeight, capHeight)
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
      const factor = 2 * scale
      const bx = Math.round(x + pilot.x * scale),
        by = Math.round(ground - pilot.y * scale)
      if (kick > 0 && tier >= 2) {
        const gold = tier >= 4
        if (tier >= 3) {
          // A wake along the path he just flew.
          const count = tier === 5 ? 26 : 16
          let above = by - 4 * factor
          for (let i = 1; i < count && progress - i * 0.007 > 0; i++) {
            const past = place(progress - i * 0.007),
              f = i / count
            const y = ground - past.y * scale - 4 * factor
            if (y - above < 1) continue
            c.globalAlpha = (1 - f) * 0.6 * Math.min(1, kick * 2)
            c.fillStyle = gold ? '#ffce49' : '#d02a5c'
            for (let k = -1; k <= 1; k++)
              c.fillRect(
                Math.round(x + past.x * scale + k * (9 - 5 * f) * factor),
                Math.round(above),
                Math.max(1, Math.round((2.4 - 1.6 * f) * factor)),
                Math.round(y) - Math.round(above),
              )
            above = y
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
      // Poses: rest, crouch and raise the wings, climb, brake with the legs
      // down, then absorb the landing and fold.
      const leaving = mode === 'out' && gain > 0 && !still
      const landed = mode === 'settle' && gain > 0 && !still
      const air = flying && progress > 0.015
      const open = flying
        ? 1
        : leaving
          ? ease((age - 230) / 270)
          : landed
            ? 1 - ease((age - 60) / 330)
            : 0
      const crouch = leaving
        ? ease(age / 260) * (1 - 0.4 * ease((age - 400) / 120))
        : landed
          ? 1 - ease((age - 40) / 380)
          : flying
            ? 1 - ease(progress / 0.05)
            : 0
      effort = approach(effort, flying && progress < 0.66 ? 1 : 0, 200)
      if (still || leaving) stroke = 0
      else if (flying)
        stroke = (stroke + (dt / 1000) * wingRate(effort, tier)) % 1
      const drift = flying ? place(Math.min(1, progress + 0.02)).x - pilot.x : 0
      lean = approach(lean, Math.max(-0.3, Math.min(0.3, drift * 0.05)), 900)
      if (!air) {
        c.globalAlpha = 0.45
        c.fillStyle = '#251729'
        c.beginPath()
        c.ellipse(bx, by, 15 * factor, 2 * factor, 0, 0, 7)
        c.fill()
        c.globalAlpha = 1
      }
      c.drawImage(
        mac({
          time: t,
          phase: stroke,
          air,
          open,
          climb: effort * (1 - braking),
          lean: air ? lean : 0,
          crouch,
        }),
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