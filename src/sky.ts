import { ease } from './flightMath'
import { surface, seeded } from './tower'
import type { sceneAt } from './weather'
type Scene = ReturnType<typeof sceneAt>
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const colors = (a: string, b: string, t: number) =>
  'rgb(' +
  [0, 2, 4]
    .map((i) =>
      Math.round(
        mix(
          parseInt(a.slice(i, i + 2), 16),
          parseInt(b.slice(i, i + 2), 16),
          t,
        ),
      ),
    )
    .join(',') +
  ')'
function cloud(seed: number) {
  const c = surface(212, 80),
    r = seeded(seed)
  // Clustered banks with a lit rim and cool, broken shadow underneath.
  for (let i = 0; i < 25; i++) {
    const x = 22 + r() * 168,
      dist = Math.sin(((x - 20) / 172) * Math.PI)
    const y = 61 - r() * 23 * dist,
      rad = 5 + r() * 15 + dist * 9
    for (let j = 0; j < 34; j++) {
      const dx = (r() - 0.5) * rad * 1.8,
        dy = (r() - 0.5) * rad * 1.4
      c.fillStyle =
        dy < -rad * 0.4
          ? '#fffce8'
          : dy < 0
            ? '#f4f6f6'
            : dy < rad * 0.38
              ? '#d6e4ef'
              : '#b5cee3'
      c.beginPath()
      c.arc(x + dx, Math.min(67, y + dy), 3 + r() * rad * 0.4, 0, 7)
      c.fill()
    }
  }
  for (let i = 0; i < 75; i++) {
    c.fillStyle = '#eaf3fcc9'
    c.fillRect(r() * 185, 65 + r() * 10, 3 + r() * 29, 1 + r() * 2)
  }
  return c.canvas
}
function city() {
  const c = surface(960, 190),
    r = seeded(42)
  for (let i = 0; i < 960; i++) {
    c.fillStyle = '#758ba5'
    c.fillRect(
      i,
      90 + Math.sin(i * 0.03) * 10 + Math.sin(i * 0.012) * 12 + r() * 3,
      1,
      115,
    )
  }
  for (let j = 0; j < 2; j++)
    for (let x = 0; x < 960;) {
      const w = Math.floor(9 + 26 * r()),
        y = Math.floor(88 + j * 17 - r() * 62)
      c.fillStyle = j ? '#475c76' : '#6c849e'
      c.fillRect(x, y, w, 180)
      c.fillRect(x + 3, y - 4, w / 2, 5)
      if (r() < 0.32) c.fillRect(x + 5, y - 19, 1, 18)
      c.fillStyle = '#ffffff30'
      c.fillRect(x, y, w * 0.32, 140)
      for (let a = x + 2; a < x + w - 2; a += 5)
        for (let b = y + 3; b < 135; b += 5) {
          c.fillStyle = r() < 0.1 ? '#ffdc8a' : '#23395e88'
          c.fillRect(a, b, 3, 2)
        }
      x += w + Math.round(r() * 5)
    }
  for (let i = 0; i < 960; i++) {
    const y = 120 + 9 * Math.sin(i * 0.043) + r() * 8
    c.fillStyle = '#296055'
    c.fillRect(i, y, 1, 85)
    c.fillStyle = '#83a46b'
    c.fillRect(i, y, 1, 4 + r() * 4)
  }
  return c.canvas
}
const banks = [cloud(423), cloud(87), cloud(758)],
  skyline = city()
const night = ['101338', '373872', 'b3839d']
const dusk = ['654d92', 'e88182', 'ffda8c']
const blue = ['3179ba', '76b6df', 'fff1cc']
const grey = ['526488', '94adc1', 'e3e2d9']
export function sky(
  c: CanvasRenderingContext2D,
  h: number,
  t: number,
  s: Scene,
  ground: number,
) {
  const { width: w, height: v } = c.canvas
  const dark = s.phase === 'night',
    wet = ['overcast', 'rain', 'storm', 'fog', 'snow'].includes(s.weather)
  const initial = dark ? night : wet ? grey : s.phase === 'day' ? blue : dusk
  const stops = [
    initial,
    initial,
    blue,
    blue,
    ['437ac0', 'a4bcdf', 'fbcda2'],
    dusk,
    ['392465', '8151a3', 'f09598'],
    ['090b2a', '172262', '573886'],
  ]
  const p = Math.min(6.999, h / 1000),
    k = Math.floor(p)
  const g = c.createLinearGradient(0, 0, 0, v)
  for (let i = 0; i < 3; i++)
    g.addColorStop(i / 2, colors(stops[k][i], stops[k + 1][i], ease(p - k)))
  c.fillStyle = g
  c.fillRect(0, 0, w, v)
  const stars = Math.max(dark ? ease(1.8 - p) : 0, ease(p - 5))
  const rand = seeded(194)
  if (stars) {
    for (let i = 0; i < 210; i++) {
      c.globalAlpha = stars * (0.55 + 0.42 * Math.sin(t * 0.002 + i))
      const x = Math.floor(rand() * w),
        y = Math.floor((rand() * v + h * 0.018) % v)
      c.fillStyle = '#fff4cb'
      c.fillRect(x, y, 1.6, 1.6)
      if (i % 15 === 0) {
        c.fillRect(x - 2, y, 5, 1)
        c.fillRect(x, y - 2, 1, 5)
      }
    }
  }
  if (p > 6) {
    const glow = c.createLinearGradient(0, 0, 0, v * 0.5)
    glow.addColorStop(0, '#b787fe00')
    glow.addColorStop(0.8, '#69ffdd99')
    glow.addColorStop(1, '#4edeb600')
    c.fillStyle = glow
    for (let x = 0; x < w; x += 2) {
      const y =
        Math.sin((x / w) * 8 + t * 0.0005) * v * 0.105 +
        Math.cos((x / w) * 14) * v * 0.055
      c.globalAlpha = ease(p - 6) * (0.48 + 0.2 * Math.sin(x * 0.12))
      c.save()
      c.translate(x, y)
      c.fillRect(0, 0, 2, v * 0.51)
      c.restore()
    }
  }
  c.globalAlpha = 1
  const sx = Math.round(w * 0.79),
    sy = Math.round(v * (0.22 + 0.41 * ease(p - 3.7)))
  if (!wet || p > 1) {
    c.globalAlpha = 1 - ease(p - 5)
    const light = c.createRadialGradient(sx, sy, 0, sx, sy, v * 0.27)
    light.addColorStop(0, '#fff6beb0')
    light.addColorStop(1, '#ffeead00')
    c.fillStyle = light
    c.fillRect(0, 0, w, v)
    c.fillStyle = '#fffad9'
    c.beginPath()
    c.arc(sx, sy, v * 0.043, 0, 7)
    c.fill()
  }
  c.globalAlpha = 1
  const cityY = Math.min(ground - v * 0.42, v * (0.46 + (h - 1000) * 0.00054))
  if (cityY < v && cityY > -v) {
    c.globalAlpha = 0.76 * ease(h / 740)
    for (let x = 0; x < w; x += Math.round(v * 2.42))
      c.drawImage(
        skyline,
        x,
        Math.round(cityY),
        Math.round(v * 2.42),
        Math.round(v * 0.48),
      )
    c.fillStyle = '#305652'
    c.fillRect(0, Math.round(cityY + v * 0.46), w, v)
    c.globalAlpha = 1
  }
  return (front: boolean) => {
    const count = front ? 5 : 14
    for (let i = 0; i < count; i++) {
      const size = Math.round((front ? 0.73 : 0.32 + (i % 4) * 0.126) * v)
      const x =
        ((i * 0.38197 * (w + size) + t * (front ? 0.013 : 0.004) + 17) %
          (w + size)) -
        size
      const y =
        ((i * 0.618 * v + h * (front ? 0.39 : 0.075) + v * 0.08) %
          (v + size * 0.4)) -
        size * 0.4
      const thick = ease(p - 2) * ease(5 - p)
      c.globalAlpha =
        (front ? 0.09 + thick * 0.35 : 0.48 + thick * 0.29 + (wet ? 0.19 : 0)) *
        (1 - 0.77 * stars)
      c.drawImage(
        banks[i % 3],
        Math.floor(x),
        Math.floor(y),
        size,
        Math.round(size * 0.38),
      )
    }
    c.globalAlpha = 1
  }
}
