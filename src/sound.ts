type Cue = 'chime' | 'wrong' | 'takeoff' | 'finish'
const key = 'mackrillion.muted'
let muted = false
try {
  muted = localStorage.getItem(key) === 'yes'
} catch {
  /* Session only */
}
let context: AudioContext | undefined
const clips = new Map<Cue, Promise<AudioBuffer>>()
let generation = 0
let music: GainNode | undefined
const musicVolume = 0.15

// One quiet loop under the effects. It is fetched once; a missing file is silent.
function startMusic(ctx: AudioContext) {
  if (music) return
  const gain = (music = ctx.createGain())
  gain.gain.value = musicVolume
  gain.connect(ctx.destination)
  void fetch('/music/theme.mp3')
    .then((r) => r.arrayBuffer())
    .then((bytes) => ctx.decodeAudioData(bytes))
    .then((buffer) => {
      const node = ctx.createBufferSource()
      node.buffer = buffer
      node.loop = true
      node.connect(gain)
      node.start()
    })
    .catch(() => {})
}
// Pause all audio while the tab is in the background.
globalThis.document?.addEventListener('visibilitychange', () => {
  if (!context) return
  void (document.hidden ? context.suspend() : context.resume()).catch(() => {})
})
export const isMuted = () => muted

// Unlock on a real gesture, including keyboard play. No audio can block a dive.
export function unlockSound() {
  if (muted || !window.AudioContext) return
  try {
    const ctx = (context ??= new AudioContext())
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    startMusic(ctx)
    for (const cue of ['chime', 'wrong', 'takeoff', 'finish'] as const) {
      if (clips.has(cue)) continue
      const clip = fetch('/sfx/' + cue + '.mp3')
        .then((r) => r.arrayBuffer())
        .then((bytes) => ctx.decodeAudioData(bytes))
      clips.set(cue, clip)
      void clip.catch(() => clips.delete(cue))
    }
  } catch {
    /* A blocked or unsupported audio device leaves gameplay silent. */
  }
}
const playing = new Set<AudioBufferSourceNode>()
export function setMuted(value: boolean) {
  muted = value
  try {
    localStorage.setItem(key, muted ? 'yes' : 'no')
  } catch {
    /* Session only */
  }
  if (music) music.gain.value = muted ? 0 : musicVolume
  if (muted) {
    generation++
    playing.forEach((node) => node.stop())
  } else {
    unlockSound()
    cue('chime')
  }
}
export function cue(id: Cue) {
  const ctx = context
  if (!ctx || muted || document.hidden || ctx.state !== 'running') return
  const version = generation,
    time = performance.now()
  void clips
    .get(id)
    ?.then((buffer) => {
      if (
        muted ||
        version !== generation ||
        document.hidden ||
        performance.now() - time > 450
      )
        return
      const node = ctx.createBufferSource()
      const gain = ctx.createGain()
      gain.gain.value = id === 'wrong' ? 0.27 : 0.42
      node.buffer = buffer
      node.connect(gain).connect(ctx.destination)
      node.onended = () => playing.delete(node)
      playing.add(node)
      node.start()
    })
    .catch(() => {})
}