import { wingPose } from './flightMath'
// The original goggled pilot, drawn on a small pixel grid.
const ink = '#21132d'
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
// Separate wings, feet, scarf, tail and head so the silhouette changes
// through the wing stroke. Rasterize once per pose, never rotate the face.
const jersey = [
  '    kkkkkkkkkkk',
  '  kkrrrrrrrrrrrkk',
  ' krhrrrryyyyrrrrk',
  'krhrrrrrrrrrrrrrrk',
  'krrrwwrrrrrrwwrrak',
  'krrrwwwrrrrwwwraak',
  'karrwwwwrrwwwwraak',
  'karrwwrwwwwrwwraak',
  'kaarwwrrwwrrwwraak',
  ' karwwrrrrrrwwaak',
  ' karyyyyyyyyyyyak',
  '  kaaaaaaaaaaaak',
  '   kkkkkkkkkkkk',
]
const folded = [
  '     kkkkk',
  '   kkpppppk',
  '  kppbbpppbk',
  ' kppbbbpbbek',
  ' kpbbebbbeek',
  'kpbbeebbeek',
  'kbbeeebeek',
  'kbeekebek',
  'keekkekk',
  'kkk kk',
]
const standing = [
  ' kkkkk',
  ' ksswk',
  ' ksswk',
  ' ksswk',
  '  kggk',
  ' kyyyykk',
  'kyygygyyk',
  'kkkkkkkkk',
]
const dangling = [
  'kssswk',
  'kssswk',
  ' kggk',
  ' kggk',
  'kyyyyk',
  'kygygyk',
  'kykykyk',
  ' k k k',
]
const trailing = [
  'kssswk',
  'kssswk',
  ' kssk',
  ' kggk',
  ' kggk',
  ' kyyk',
  ' kygk',
  '  kk',
]
const tail = [
  ' kkkkkkkkkkkk',
  ' kswwswwswwsk',
  'kswwswwwswwswk',
  'kswwswwwswwswk',
  'kwwkswwwskwwwk',
  ' kk kwwwk kkk',
  '     kkk',
]
Object.assign(colors, {
  a: '#791039',
  h: '#f14b52',
  p: '#8f556a',
  b: '#572940',
  e: '#37213e',
  f: '#34152c',
})
// Wide enough for a full wing stroke, tall enough for the trailing scarf.
export const frame = { width: 104, height: 76, x: 52, y: 52 }
const bird = document.createElement('canvas')
bird.width = frame.width
bird.height = frame.height
const pen = bird.getContext('2d')!
function stamp(rows: string[], x: number, y: number, blink = false) {
  rows.forEach((line, j) =>
    [...line].forEach((v, i) => {
      if (!colors[v]) return
      pen.fillStyle =
        blink && j >= 6 && j <= 8 && i >= 4 && i <= 15
          ? j === 7
            ? ink
            : colors.d
          : colors[v]
      pen.fillRect(x + i, y + j, 1, 1)
    }),
  )
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
type Feather = { x: number; y: number; dx: number; dy: number; length: number }
// Feathers hang off a two-part arm, so the wrist folds on the way up and the
// whole fan opens to push on the way down.
// `open` runs from folded against the body to fully spread.
function wing(
  side: number,
  phase: number,
  lean: number,
  y: number,
  open: number,
) {
  const pose = wingPose(phase)
  const arm = mix(-1.2, pose.arm + side * lean, open),
    hand = mix(-1.5, pose.hand + side * lean, open),
    size = mix(0.5, 1, open)
  const shoulder = { x: side < 0 ? 29 : 42, y: y + 3 }
  const wrist = {
    x: shoulder.x + side * Math.cos(arm) * 11 * pose.reach * size,
    y: shoulder.y - Math.sin(arm) * 11 * pose.reach * size,
  }
  const feathers: Feather[] = []
  const add = (x: number, y: number, angle: number, length: number) =>
    feathers.push({
      x,
      y,
      dx: side * Math.cos(angle),
      dy: -Math.sin(angle),
      length: length * size,
    })
  const down = -1.5
  const inner = Math.max(down, hand - 1.25)
  for (let i = 0; i < 5; i++) {
    const u = i / 5
    add(
      mix(shoulder.x, wrist.x, u),
      mix(shoulder.y, wrist.y, u),
      mix(down, inner, u),
      mix(8, 12, u),
    )
  }
  for (let i = 0; i < 7; i++) {
    const u = i / 6
    add(
      wrist.x + side * Math.cos(hand) * 8 * u * size,
      wrist.y - Math.sin(hand) * 8 * u * size,
      Math.max(down, mix(inner, hand, u)),
      mix(12, 15, u),
    )
  }
  const strokes = [
    [shoulder, wrist],
    [
      wrist,
      {
        x: wrist.x + side * Math.cos(hand) * 9 * size,
        y: wrist.y - Math.sin(hand) * 9 * size,
      },
    ],
  ]
  for (let outline = 1; outline >= 0; outline--) {
    feathers.forEach((f, i) => {
      for (let j = 0; j <= f.length; j += 0.5) {
        const left = f.length - j
        pen.fillStyle = outline
          ? ink
          : left < 3.5
            ? '#ffe8af'
            : j < 4
              ? colors.b
              : i % 2
                ? colors.e
                : '#572d49'
        pen.fillRect(
          Math.round(f.x + f.dx * j) - 1 - outline,
          Math.round(f.y + f.dy * j) - 1 - outline,
          (left < 1 ? 2 : 3) + 2 * outline,
          (left < 1 ? 2 : 3) + 2 * outline,
        )
      }
    })
    // The lit leading edge sits over the feather roots.
    for (const [a, b] of strokes)
      for (let j = 0; j <= 1; j += 0.05) {
        pen.fillStyle = outline ? ink : colors.p
        pen.fillRect(
          Math.round(mix(a.x, b.x, j)) - 1 - outline,
          Math.round(mix(a.y, b.y, j)) - 2 - outline,
          3 + 2 * outline,
          3 + 2 * outline,
        )
      }
  }
}
// The loose end streams sideways in a hover and straight down in a climb.
function scarf(x: number, y: number, phase: number, climb: number) {
  const angle = mix(0.12, 1.45, climb),
    length = 13 + Math.round(climb * 9)
  for (let outline = 1; outline >= 0; outline--)
    for (let i = 0; i < length; i++) {
      const wave = Math.sin(phase * 2 * Math.PI - i * 0.55) * (i / length) * 2.4
      const px = x - Math.cos(angle) * i - Math.sin(angle) * wave,
        py = y + Math.sin(angle) * i + Math.cos(angle) * wave
      pen.fillStyle = outline ? ink : i % 6 < 3 ? colors.r : colors.a
      pen.fillRect(
        Math.round(px) - outline,
        Math.round(py) - outline,
        3 + 2 * outline,
        3 + 2 * outline,
      )
    }
}
export type Pose = {
  time: number
  // Position in the wing stroke, from 0 to 1. Accumulated by the caller, so
  // the beat can change speed without skipping.
  phase: number
  // Feet off the ground.
  air: boolean
  // Wings, from folded to spread.
  open: number
  climb: number
  lean: number
  crouch: number
}
export function mac({ time, phase, air, open, climb, lean, crouch }: Pose) {
  pen.setTransform(1, 0, 0, 1, 0, 0)
  pen.clearRect(0, 0, frame.width, frame.height)
  pen.translate(frame.x - 36, frame.y - 40)
  const y =
    20 + Math.round(crouch * 4) + (air ? 0 : Math.round(Math.sin(time * 0.003)))
  if (air) {
    scarf(26, y - 1, phase, climb)
    const sway = Math.round(lean * -6)
    stamp(tail, 28 + sway, y + 11)
    for (const x of [30, 37])
      stamp(climb > 0.35 ? trailing : dangling, x + sway, y + 12)
    wing(1, phase, lean, y, open)
    wing(-1, phase, lean, y, open)
  } else {
    stamp(['kkk', 'kswkk', 'ksswwkk', ' ksswwkk', '  kkkkkk'], 20, y + 7)
    for (const x of [29, 37]) stamp(standing, x, 32)
    if (open > 0.08) {
      wing(1, phase, 0, y, open)
      wing(-1, phase, 0, y, open)
    } else stamp(folded, 38, y + 2)
  }
  stamp(jersey, 26, y)
  stamp(
    ['kkkkkkkkkkkkkk', 'krrrhrrrraaaak', ' krrraaaaaaak', '  kkkkkkkkkk'],
    27,
    y - 1,
  )
  if (!air) {
    stamp(
      ['kkkkkkkkkkk', ' krhhhrrraak', '  krrrrraaak', ' kraaaakkkk', 'kkkkkkk'],
      17,
      y - 2,
    )
    if (open <= 0.08) stamp(folded, 22, y + 2)
  }
  // Chin up and leaning into the turn while climbing.
  stamp(
    pilot,
    26 + Math.round(lean * 4),
    y - 16 - Math.round(climb),
    time % 3530 < 145,
  )
  return bird
}
