// Shoreline composition in the campus canvas's 240-pixel coordinate system.
// Facade references: University Hall entrance photo and McMaster News,
// "Origin story: All the right angles" (Hamilton Hall).
export function landmarks(
  c: CanvasRenderingContext2D,
  snow: boolean,
  lit: boolean,
  foliage: string[],
) {
  const mid = Math.floor(c.canvas.width / 2)
  const spread = Math.min(99, Math.round(mid * 0.55))
  const left = mid - spread
  const right = mid + spread
  const ink = '#2b223a',
    shade = '#564051',
    joint = '#77605d',
    edge = '#bfa28a',
    trim = '#e4c69e',
    light = '#ffe2ae',
    cap = snow ? '#e6f5ff' : trim
  const stone = [
    '#907363',
    '#a58972',
    '#967b6a',
    '#896d63',
    '#ae9177',
    '#9e816d',
  ]
  let seed = 751
  const rand = (n: number) =>
    Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n)
  function box(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function wall(x: number, y: number, w: number, h: number) {
    box(x - 1, y - 1, w + 2, h + 2, ink)
    box(x, y, w, h, joint)
    for (let j = 0; j < h; j += 2) {
      for (let i = 0; i < w;) {
        const size = Math.min(w - i, 2 + rand(6))
        box(x + i, y + j, size - 1, 1 + rand(2), stone[rand(stone.length)])
        i += size
      }
    }
    box(x, y, 1, h, edge)
    box(x + w - 2, y, 2, h, shade)
  }
  function ledge(x: number, y: number, w: number, top = trim) {
    box(x, y, w, 3, shade)
    box(x, y, w, 1, top)
    box(x + 1, y + 1, w - 2, 1, edge)
  }
  function windows(
    x: number,
    y: number,
    count: number,
    h: number,
    ornate = false,
  ) {
    const w = count * 4 + 1
    box(x - 1, y - 1, w + 2, h + 3, shade)
    box(x, y, w, h, edge)
    const bright = lit && rand(5) !== 0
    for (let i = 0; i < count; i++) {
      const u = x + 1 + 4 * i
      box(u, y, 3, h, ink)
      box(
        u + 1,
        y + 1,
        2,
        h - 2,
        bright ? '#ffd674' : lit ? '#504362' : '#78a0ad',
      )
      box(
        u + 1,
        y + 1,
        1,
        h - 2,
        bright ? '#ffb957' : lit ? '#383451' : '#436081',
      )
      box(u, y + Math.floor(h * 0.4), 3, 1, shade)
      if (ornate) {
        box(u, y, 1, 2, trim)
        box(u + 2, y, 1, 2, trim)
        box(u + 1, y, 1, 1, edge)
      }
    }
    box(x - 1, y - 1, w + 2, 1, trim)
    box(x - 1, y + h, w + 2, 1, trim)
  }
  function peak(x: number, y: number, r: number) {
    for (let j = 0; j <= r; j++) {
      box(x - j - 1, y + j, 2 * j + 3, 1, shade)
      box(x - j, y + j, 2 * j + 1, 1, cap)
      if (j > 1) box(x - j + 2, y + j, 2 * j - 3, 1, stone[j % 4])
    }
  }
  function arch(x: number, bottom: number, r: number, open = false) {
    // Nested pointed stone surrounds with a deep inner reveal.
    for (let i = 0; i < 5; i++) {
      const a = r - i
      for (let j = -a; j <= a; j++) {
        const top =
          bottom -
          r -
          3 -
          Math.round(Math.sqrt(a * a - j * j) * 0.56 + (a - Math.abs(j)) * 0.36)
        box(x + j, top, 1, bottom - top, [shade, trim, edge, joint, ink][i])
      }
    }
    if (open) {
      box(x - 6, bottom - 9, 13, 9, '#685051')
      box(x - 4, bottom - 11, 9, 3, '#adcab3')
      for (const dx of [-5, -1, 3])
        box(x + dx, bottom - 8, 2, 3, lit ? '#ffd674' : '#92b1bf')
      box(x - 2, bottom - 4, 5, 4, ink)
      box(x - 7, bottom - 1, 15, 1, light)
      for (let i = 0; i < 24; i++)
        box(x + 3 + rand(5), bottom - 11 + rand(9), 2, 2, foliage[rand(3)])
    } else {
      box(x, bottom - 11, 1, 11, shade)
      box(x - 2, bottom - 5, 1, 1, light)
    }
  }
  function oriel(x: number, y: number, rows: number) {
    box(x - 12, y, 25, rows * 16 + 3, shade)
    for (let i = 0; i < rows; i++) {
      const v = y + i * 16
      windows(x - 10, v, 5, 12, true)
      for (const dx of [-11, 7]) box(x + dx, v, 5, 12, '#38244155')
      ledge(x - 12, v + 12, 25)
      for (let j = -10; j <= 10; j += 4) box(x + j, v + 12, 1, 3, light)
    }
    ledge(x - 12, y - 3, 25, cap)
    for (let j = -11; j <= 11; j += 2) box(x + j, y - 5, 1, 4, trim)
  }
  function flag() {
    c.save()
    if (c.canvas.clientHeight < 500) c.translate(0, 3)
    box(0, 55, 1, 25, trim)
    box(0, 54, 1, 1, light)
    // McMaster shield on maroon cloth. Keep the crest intact between folds.
    const crest = [
      'sssssssssssss',
      'ssgsggmggsgss',
      'sgggggmgggggs',
      'ssgsmmmmmsgss',
      'gggggmmmggggg',
      'gmggggmggggmg',
      'gmmmggmggmmmg',
      'ggmmmmgmmmmgg',
      'gmmmgmgmgmmmg',
      'ggmmgggggmmgg',
      ' gmgmmgmmgmg ',
      ' ggmggmggmgg ',
      '  ggmmmmmgg  ',
      '   gggmggg   ',
      '     ggg     ',
    ]
    for (let j = 0; j < 25; j++) {
      const y = 55 + Number(j > 4) + Number(j > 20)
      box(-1 - j, y, 1, 17, j < 4 || j > 20 ? '#76002f' : '#a21247')
      box(-1 - j, y, 1, 1, '#d44962')
    }
    crest.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const pixel = row[x]
        if (pixel !== ' ')
          box(
            -19 + x,
            57 + y,
            1,
            1,
            pixel === 's' ? '#bac0c5' : pixel === 'g' ? '#ffbd41' : '#70002c',
          )
      }
    })
    c.restore()
  }
  // University Hall. Gabled west wing, stepped buttresses and two-storey oriel.
  c.save()
  c.translate(right, 0)
  // The west wing reaches the middle of the scene, even on narrow phones.
  wall(-spread, 112, spread + 1, 54)
  wall(23, 121, 76, 45)
  ledge(23, 120, 76, cap)
  for (const x of [36, 57, 78]) {
    windows(x, 128, 3, 11)
    windows(x, 146, 3, 11)
  }
  for (let j = 0; j < 16; j++)
    box(
      -spread,
      96 + j,
      spread - 16,
      1,
      snow && j < 4 ? cap : ['#445062', '#536173', '#637382'][j % 3],
    )
  ledge(-spread, 112, spread - 18, cap)
  for (const x of [-85, -57]) {
    if (x - 12 < -spread) continue
    peak(x, 91, 12)
    wall(x - 11, 104, 23, 11)
    windows(x - 6, 105, 3, 7)
    windows(x - 8, 122, 4, 14, true)
    if (x !== -57) windows(x - 8, 144, 4, 12)
  }
  if (spread >= 69) arch(-57, 164, 10)
  wall(-25, 82, 51, 84)
  for (let j = -18; j < 20; j += 8) {
    wall(j, 77, 5, 6)
    box(j, 76, 5, 2, cap)
  }
  ledge(-26, 86, 53)
  for (const side of [-1, 1]) {
    const x = side * 23
    wall(x - 3, 74, 7, 92)
    ledge(x - 4, 73, 9, cap)
    box(x - 1, 69, 3, 4, edge)
    for (let i = 0; i < 3; i++) {
      const r = 4 + i
      wall(x - r, 104 + i * 21, r * 2 + 1, 20)
      ledge(x - r - 1, 103 + i * 21, r * 2 + 3)
    }
  }
  windows(-6, 90, 3, 10, true)
  oriel(0, 105, 2)
  ledge(-18, 136, 37)
  for (let x = -17; x <= 17; x += 3) {
    box(x, 137, 2, 5, joint)
    box(x + 2, 137, 1, 5, trim)
  }
  ledge(-18, 142, 37)
  arch(0, 166, 13, true)
  flag()
  c.restore()

  // Hamilton Hall. Low parapet, tall tracery, side bay and raised entrance.
  c.save()
  c.translate(left, 0)
  const wing = 105
  box(-wing, 153, wing + spread, 15, snow ? '#b3cbdd' : '#66904c')
  wall(-wing, 101, wing + spread, 56)
  for (let j = -wing; j + 15 <= spread; j += 17) {
    box(j, 98, 15, 4, joint)
    box(j, 98, 15, 1, cap)
    box(j + 14, 99, 1, 4, shade)
  }
  ledge(-wing, 113, spread + wing, edge)
  for (const x of [-88, -65, -44, -23, 0, 25, 48, 70, 90]) {
    if (x + 9 > spread) continue
    windows(x - 4, 103, 2, 7)
    if (x === 25) {
      box(x - 8, 116, 19, 23, shade)
      ledge(x - 8, 114, 17, cap)
      windows(x - 6, 117, 3, 16, true)
      for (const dx of [-7, 3]) box(x + dx, 117, 5, 16, '#34234455')
      ledge(x - 8, 133, 17)
      for (let j = 0; j < 7; j++)
        box(x - 7 + j, 136 + j, 15 - 2 * j, 1, j % 2 ? edge : joint)
    } else if (x === -44) {
      wall(x - 12, 115, 25, 38)
      windows(x - 10, 118, 5, 14, true)
      windows(x - 10, 135, 5, 14, true)
    } else {
      windows(x === 0 ? -4 : x - 8, 118, x === 0 ? 2 : 4, 12)
      if (x !== 0) windows(x - 8, 136, 4, 12)
    }
  }
  for (const x of [13, 38]) {
    if (x + 4 > spread) continue
    wall(x, 98, 4, 57)
    ledge(x - 1, 97, 6, cap)
  }
  peak(0, 123, 11)
  wall(-11, 135, 23, 21)
  arch(0, 156, 9)
  for (let i = 0; i < 6; i++) {
    box(-10 - i, 156 + 2 * i, 21 + i * 2, 2, shade)
    box(-10 - i, 156 + 2 * i, 21 + i * 2, 1, cap)
    for (const side of [-1, 1]) box(side * (10 + i), 153 + 2 * i, 1, 5, ink)
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 56; j++) {
      const x = side * (18 + rand(36))
      box(x, 158 + rand(7), 4, 3, foliage[rand(4)])
    }
  }
  // Ivy climbing the masonry.
  if (!snow)
    for (const x of [-14, 17, 36, 60]) {
      if (x + 6 > spread) continue
      for (let j = 0; j < 22; j++) {
        const width = 10 - Math.floor(j / 3)
        box(
          x + rand(width) - Math.floor(width / 2),
          154 - j,
          3,
          3,
          foliage[rand(3)],
        )
      }
    }
  c.restore()
  // Limestone path, maroon wayfinding boards and banner lamps.
  box(0, 168, c.canvas.width, 4, snow ? cap : '#af927c')
  for (const x of [left - 34, right + 37]) {
    box(x - 8, 155, 2, 13, joint)
    box(x + 7, 155, 2, 13, joint)
    box(x - 7, 156, 14, 7, '#871d43')
    box(x - 5, 159, 10, 1, trim)
    box(x - 8, 154, 17, 1, cap)
  }
  for (const x of [left + 48, right + 35]) {
    if (Math.abs(x - mid) < 26) continue
    box(x, 127, 1, 41, ink)
    box(x - 5, 127, 6, 2, ink)
    box(x - 5, 129, 4, 1, lit ? '#ffd674' : trim)
    box(x - 8, 134, 8, 12, '#a91c50')
    box(x - 8, 146, 8, 3, '#f5e4cc')
    box(x - 7, 138, 6, 1, light)
    box(x - 6, 140, 4, 1, light)
  }
  return { left, right }
}
