// Visual coordinates only. The service supplies all awards and totals.
export const baseHeight = 390,
  moduleHeight = 577,
  modules = 9
export const summit = baseHeight + modules * moduleHeight + 310
export const ascentDuration = (gain: number) =>
  1100 + Math.min(1000, Math.max(0, gain)) * 1.2
export const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))
export const displayedAltitude = (total: number, gain: number, t: number) =>
  total - Math.round(gain * (1 - ease(t)))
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
