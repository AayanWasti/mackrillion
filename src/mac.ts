// The original goggled pilot, on a 72 by 48 animation grid.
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
// Separate shoulders, feet, scarf, tail and head so the silhouette changes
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
Object.assign(colors, {
  a: '#791039',
  h: '#f14b52',
  p: '#8f556a',
  b: '#572940',
  e: '#37213e',
  f: '#34152c',
})
const bird = document.createElement('canvas')
bird.width = 72
bird.height = 48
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
function wing(side: number, lift: number, y: number) {
  const x = side < 0 ? 29 : 41
  // Overlapping feather fans, with flex at the wrist.
  for (let outline = 1; outline >= 0; outline--) {
    for (let i = 0; i < 6; i++) {
      const length = 23 - i * 2
      for (let j = 0; j < length; j++) {
        const u = j / length
        const px = x + side * j
        const py =
          y +
          Math.round(
            9 - i * 1.55 - u * (4 + i * 0.65) - lift * (u * u * 12 + u * 4),
          )
        const thick = j > length - 4 ? 2 : 4
        pen.fillStyle = outline
          ? ink
          : j < 8
            ? i === 5
              ? colors.p
              : colors.b
            : i === 5
              ? '#9e6b70'
              : j > length - 4
                ? '#ffe8af'
                : i % 2
                  ? colors.e
                  : '#572d49'
        pen.fillRect(
          px - outline,
          py - outline,
          2 + 2 * outline,
          thick + 2 * outline,
        )
      }
    }
  }
}
export function mac(time: number, air: boolean, fast: number, crouch: number) {
  pen.clearRect(0, 0, 72, 48)
  const beat = Math.round(4 * Math.sin(time * (0.013 + fast * 0.005))) / 4
  const y =
    20 +
    Math.round(crouch * 3) +
    (air ? Math.round(beat) : Math.round(Math.sin(time * 0.003)))
  const feet = air ? y + 10 : 32
  stamp(
    ['kkk', 'kswkk', 'ksswwkk', ' ksswwkk', '  kkkkkk'],
    air ? 21 : 20,
    y + 7,
  )
  for (const left of [false, true]) {
    const x = left ? 29 : 37
    stamp(
      [
        ' kkkkk',
        ' ksswk',
        ' ksswk',
        ' ksswk',
        '  kggk',
        ' kyyyykk',
        'kyygygyyk',
        'kkkkkkkkk',
      ],
      x - (air ? (left ? 4 : 2) : 0),
      feet,
    )
  }
  if (air) wing(1, beat, y)
  else stamp(folded, 38, y + 2)
  stamp(jersey, 26, y)
  stamp(
    ['kkkkkkkkkkkkkk', 'krrrhrrrraaaak', ' krrraaaaaaak', '  kkkkkkkkkk'],
    27,
    y - 1,
  )
  stamp(
    ['kkkkkkkkkkk', ' krhhhrrraak', '  krrrrraaak', ' kraaaakkkk', 'kkkkkkk'],
    17,
    y - 2 + Math.round(beat),
  )
  if (air) wing(-1, beat, y)
  else stamp(folded, 22, y + 2)
  stamp(pilot, 26, y - 16, time % 3530 < 145)
  return bird
}
