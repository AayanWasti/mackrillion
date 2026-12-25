// Visual coordinates only. The service supplies all awards and totals.
// The side wings are lower than the entrance storeys of the tower.
export const wingHeight = 390,
  baseHeight = 596,
  moduleHeight = 505,
  modules = 10
export const summit = baseHeight + modules * moduleHeight + 310
export const ascentDuration = (gain: number) =>
  1100 + Math.min(1000, Math.max(0, gain)) * 1.2
export const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))
export const displayedAltitude = (total: number, gain: number, t: number) =>
  total - Math.round(gain * (1 - ease(t)))
// The score that reaches the roof. Anything above it stays on the roof.
export const roof = 5000
// Where a score sits on the 7000-step scale that the tower and sky are drawn on.
export const sceneHeight = (total: number) =>
  (Math.min(roof, Math.max(0, total)) * 7000) / roof
export const travelDistance = (h: number) =>
  h <= 1000 ? h * 0.29 : 290 + ((summit - 290) * (h - 1000)) / 6000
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
  const turn =
    Math.PI * (p < down ? p / down : 1 + (p - down) / (1 - down))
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
// Sideways drift across the face of the tower, from -1 to 1.
export const weave = (progress: number) =>
  Math.sin(clamp(progress) * 2 * Math.PI)
