// Visual coordinates only. The service supplies all awards and totals.
// One vertical world, measured in art pixels above the campus lawn.
export const wingHeight = 390,
  baseHeight = 596,
  moduleHeight = 505,
  modules = 15,
  capHeight = 470
const capBottom = baseHeight + modules * moduleHeight
// Takeoff to touchdown. With the pause before it and the fold after it, the
// whole hop has to fit inside the service's four second gap between questions.
export const ascentDuration = (gain: number) =>
  1300 + Math.min(1000, Math.max(0, gain)) * 1.05
export const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))
// The score that reaches the roof. Anything above it stays on the roof.
export const roof = 5000
// Where a score sits on the 7000-step scale that the tower and sky are drawn on.
export const sceneHeight = (total: number) =>
  (Math.min(roof, Math.max(0, total)) * 7000) / roof
// Every place Mac can stand: the lawn, the parapet of each bay window, the
// gallery under the crown and the battlements. Heights are where feet touch.
export const ground = -34
export const summit = capBottom + 357
export const perches = [
  ground,
  136,
  266,
  415,
  551,
  ...Array.from({ length: modules * 3 }, (_, i) => {
    const storey = i % 3
    return (
      baseHeight + Math.floor(i / 3) * moduleHeight + [125, 294, 461][storey]
    )
  }),
  capBottom + 90,
  capBottom + 253,
  summit,
]
// The resting place for a score. Height is proportional to the score, snapped
// to the nearest perch. They are close enough that every award reaches a new one.
export const perchFor = (total: number) => {
  if (total >= roof) return perches.length - 1
  const height = (Math.max(0, total) / roof) * summit
  let best = 0
  for (let i = 1; i < perches.length - 1; i++)
    if (Math.abs(perches[i] - height) < Math.abs(perches[best] - height))
      best = i
  return best
}
export const landing = 0.86
// Where Mac is on a hop between two heights: a leap, a climb that swings out
// from the wall, then a short drop onto the ledge.
export const hop = (from: number, to: number, side: number, p: number) => {
  const distance = to - from
  if (!distance) {
    // Already on the roof: a circle above it.
    return {
      x: side * 70 * Math.sin(clamp(p) * 2 * Math.PI),
      y: to + 120 * Math.sin(clamp(p) * Math.PI),
    }
  }
  const t = clamp(p / landing),
    over = Math.min(26, distance * 0.16)
  const rise = 0.72 * ease(t) + 0.28 * (1 - (1 - t) ** 3)
  return {
    x: side * Math.min(104, 34 + distance * 0.1) * Math.sin(t * Math.PI),
    y:
      p < landing
        ? from + (distance + over) * rise
        : to + over * (1 - ease((p - landing) / (1 - landing))),
  }
}
const ranks = [
  'common',
  'uncommon',
  'rare',
  'very rare',
  'deep cut',
  'one in a mackrillion',
]
export const flightRank = (tier?: string) =>
  Math.max(0, ranks.indexOf(tier?.toLowerCase().replaceAll('_', ' ') ?? ''))
// One wing stroke. A quick push down with the wing spread, then a slower
// recovery with the wrist folded. Angles are radians above the horizon.
export const wingPose = (phase: number) => {
  const p = phase - Math.floor(phase),
    down = 0.42
  const turn = Math.PI * (p < down ? p / down : 1 + (p - down) / (1 - down))
  const arm = 0.2 + 0.85 * Math.cos(turn),
    drag = Math.sin(turn)
  return {
    arm,
    hand: arm + drag * (drag > 0 ? 0.35 : 1.15),
    reach: 1 + 0.18 * Math.min(0, drag),
  }
}
// Strokes per second: a lazy hover, or a hard climb for rarer answers.
export const wingRate = (climb: number, tier: number) =>
  1.7 + clamp(climb) * (1.3 + 0.16 * tier)
