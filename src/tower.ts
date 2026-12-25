import { baseHeight, moduleHeight, wingHeight } from './flightMath'
// Source coordinates are in the supplied 756 x 1344 paintings.
// One cached campus, the entrance storeys, one reusable module and one crown.
// Every piece meets the next at a string course, at the same window spacing.
export function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  return ctx
}
export function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
export function architecture(hall: HTMLImageElement, stone: HTMLImageElement) {
  const tile = surface(260, moduleHeight)
  // Trim projecting ledges and the transparent outer gutter. Both ends sit
  // just below a string course, so no window or gable is cut in half.
  tile.drawImage(stone, 206, 231, 347, 674, 0, 0, 260, moduleHeight)
  // The same storeys mirrored, so the ivy and lit windows do not line up.
  const mirror = surface(260, moduleHeight)
  mirror.scale(-1, 1)
  mirror.drawImage(tile.canvas, -260, 0)
  // Paint out the wisps of cloud that cross the stone in the source picture.
  const clean = surface(756, 1344)
  clean.drawImage(hall, 0, 0)
  // Plain stone from just above or below, except beside the one arched window.
  clean.drawImage(hall, 442, 214, 66, 18, 442, 196, 66, 18)
  clean.drawImage(hall, 248, 206, 73, 13, 248, 220, 73, 13)
  clean.drawImage(hall, 248, 381, 55, 28, 248, 409, 55, 28)
  clean.scale(-1, 1)
  clean.drawImage(hall, 434, 424, 18, 13, -321, 424, 18, 13)
  // The entrance storeys, enlarged to the scale of the shaft above. The outline
  // keeps the walls straight and as wide as the modules above.
  const foot = surface(320, baseHeight)
  foot.drawImage(stone, 206, 231, 347, 10, 30, 0, 260, 8)
  foot.translate(160, 7)
  foot.scale(1.13, 1.13)
  foot.beginPath()
  foot.rect(-115, 0, 230, 521)
  foot.clip()
  foot.drawImage(hall, 217, 823, 321, 521, -160.5, 0, 321, 521)
  const cap = surface(260, 470)
  cap.save()
  cap.scale(260 / 230, 470 / 418)
  cap.translate(-263, -36)
  cap.beginPath()
  const outline = [
    [264, 454],
    [264, 355],
    [269, 354],
    [269, 286],
    [273, 279],
    [273, 177],
    [280, 164],
    [280, 120],
    [291, 69],
    [302, 119],
    [302, 136],
    [314, 136],
    [314, 151],
    [326, 151],
    [326, 136],
    [343, 136],
    [343, 151],
    [355, 151],
    [355, 136],
    [373, 136],
    [373, 151],
    [375, 151],
    [375, 40],
    [379, 39],
    [380, 47],
    [396, 47],
    [440, 56],
    [439, 69],
    [442, 95],
    [424, 94],
    [397, 87],
    [380, 90],
    [380, 151],
    [384, 151],
    [384, 136],
    [402, 136],
    [402, 151],
    [414, 151],
    [414, 136],
    [431, 136],
    [431, 151],
    [444, 151],
    [444, 136],
    [454, 136],
    [454, 119],
    [465, 69],
    [475, 120],
    [475, 165],
    [482, 180],
    [482, 279],
    [487, 287],
    [487, 354],
    [491, 355],
    [491, 454],
  ]
  for (const [x, y] of outline) cap.lineTo(x, y)
  cap.closePath()
  cap.clip()
  cap.drawImage(clean.canvas, 0, 0)
  cap.restore()
  const campus = surface(2268, 860)
  const facade = surface(756, wingHeight)
  facade.drawImage(hall, 0, 954, 756, 390, 0, 0, 756, 390)
  const pixels = facade.getImageData(0, 0, 756, 390)
  // Remove the pale sky surrounding the treetops, leaving the entrance intact.
  for (let y = 0; y < 232; y++)
    for (let x = 0; x < 756; x++) {
      if (x >= 248 && x < 509) continue
      const i = (y * 756 + x) * 4
      const [r, g, b] = [pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]]
      if (
        y < 117 ||
        (r > 165 && g > 175 && b > 162 && Math.abs(r - b) < 50 && g - b < 30)
      )
        pixels.data[i + 3] = 0
    }
  facade.putImageData(pixels, 0, 0)
  // Isolate foliage separately so enlarging a tree does not magnify
  // the roof behind it. Keep the trunk and roots through the lower crown.
  const tree = surface(94, 265)
  tree.drawImage(facade.canvas, 26, 125, 94, 265, 0, 0, 94, 265)
  const leaves = tree.getImageData(0, 0, 94, 265)
  for (let y = 0; y < 265; y++)
    for (let x = 0; x < 94; x++) {
      const j = (y * 94 + x) * 4
      const red = leaves.data[j],
        green = leaves.data[j + 1],
        blue = leaves.data[j + 2]
      const foliage = y < 225 && green >= red + 5 && green >= blue + 14
      const trunk = y >= 140 && x <= (y < 240 ? 8 : 15) && red >= green && red < 135
      if (!foliage && !trunk)
        leaves.data[j + 3] = 0
    }
  tree.putImageData(leaves, 0, 0)
  const rand = seeded(535)
  const box = (x: number, y: number, w: number, h: number, col: string) => {
    campus.fillStyle = col
    campus.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h))
  }
  const center = 1134
  campus.drawImage(facade.canvas, 756, 0)
  for (const side of [-1, 1]) {
    campus.save()
    if (side < 0) {
      campus.translate(2268, 0)
      campus.scale(-1, 1)
    }
    // Repeat one bay of the plain wing, flipping every other copy so both
    // sides of each join are the same pixels. It also replaces the trees cut
    // off at the edges of the painting.
    const start = side > 0 ? 1378 : 1400
    campus.clearRect(start, 0, 2268 - start, 390)
    for (let x = start, n = 0; x < 2268; x += 57, n++) {
      campus.save()
      campus.translate(n % 2 ? x : x + 57, 0)
      if (n % 2 === 0) campus.scale(-1, 1)
      campus.drawImage(facade.canvas, 565, 226, 57, 164, 0, 226, 57, 164)
      campus.restore()
    }
    // Additional mature trees at the edges, sampled from the same campus.
    for (const [pos, size] of [
      // The first tree of each side covers the joint with the painting.
      [start + 30, 1.2],
      [1600, 1.34],
      [1800, 1.06],
      [1970, 1.54],
      [2125, 1.25],
    ]) {
      campus.save()
      campus.translate(pos, 390)
      for (const dir of [1, -1]) {
        campus.scale(dir, 1)
        campus.drawImage(tree.canvas, -1, -265 * size, 94 * size, 265 * size)
      }
      campus.restore()
    }
    campus.restore()
  }
  const lawn = campus.createLinearGradient(0, 390, 0, 800)
  lawn.addColorStop(0, '#8e994b')
  lawn.addColorStop(1, '#30452f')
  campus.fillStyle = lawn
  campus.fillRect(0, 390, 2268, 470)
  for (let i = 0; i < 18000; i++)
    box(
      rand() * 2268,
      390 + rand() * 460,
      2 + rand() * 10,
      2,
      rand() < 0.5 ? '#d9cf7040' : '#36432640',
    )
  for (let j = 0; j < 470; j++) {
    const half = 60 + 1.16 * j
    box(center - half - 12, 390 + j, half * 2 + 24, 1, '#7f7867')
    box(center - half - 9, 390 + j, half * 2 + 18, 1, '#e4d4b1')
    box(center - half, 390 + j, half * 2, 1, '#c5b49d')
    if ([10, 39, 77, 126, 190, 272, 378].includes(j))
      box(center - half, 390 + j, half * 2, 2, '#a19381')
    for (let i = -2; i <= 2; i++)
      box(center + i * half * 0.45, 390 + j, 1, 1, '#af9f8b')
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = center + side * (215 + i * 175),
        y = 411 + 58 * i
      for (let j = 0; j < 350; j++) {
        const dx = rand() * 78 - 39,
          dy = rand() * 13 + dx * dx * 0.004
        box(
          x + dx,
          y + dy,
          7,
          6,
          ['#2e482d', '#546931', '#72813c', '#94954b'][Math.floor(rand() * 4)],
        )
        if (rand() < 0.1)
          box(x + dx, y + dy, 4, 4, rand() < 0.45 ? '#ffdaa2' : '#bb4361')
      }
      if (i === 1) continue
      for (const [w, h, b] of [
        [24, 6, 0],
        [16, 15, 5],
        [12, 22, 19],
        [7, 129, 40],
        [16, 7, 166],
        [23, 4, 173],
        [8, 8, 199],
      ]) {
        box(x - w / 2, y - b - h, w, h, '#232432')
        box(x - w / 2 + 2, y - b - h, w * 0.28, h, '#65605b')
      }
      for (let k = -11; k < 12; k++) {
        const radius = Math.sqrt(137 - k * k)
        box(x - radius, y - 188 + k, radius * 2, 1, '#f9c975')
        box(x - radius * 0.72, y - 188 + k, radius * 1.45, 1, '#fff8d4')
      }
    }
  }
  return {
    tiles: [tile.canvas, mirror.canvas],
    foot: foot.canvas,
    cap: cap.canvas,
    campus: campus.canvas,
  }
}