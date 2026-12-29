/** Pale clouds and a few stars on both sides of the companion on Home. Drawn for LUMI, coloured by the skin. */
const CLOUD =
  'M14 40C5 40 0 34 0 27 0 20 6 15 13 15 15 6 23 0 33 0 42 0 49 5 52 12 55 10 59 9 63 9 73 9 80 16 80 25 80 26 80 26 80 27 86 27 91 31 91 34 91 38 87 40 82 40Z'
const STAR = 'M0-10C1.3-3 3-1.3 10 0 3 1.3 1.3 3 0 10-1.3 3-3 1.3-10 0-3-1.3-1.3-3 0-10Z'
type Spot = [x: number, y: number, size: number]
const clouds: [Spot, Spot][] = [
  [
    [64, 86, 1.25],
    [6, 168, 0.72]
  ],
  [
    [2, 64, 1.05],
    [79, 150, 0.86]
  ]
]
const stars: [Spot, Spot][] = [
  [
    [204, 72, 0.6],
    [40, 60, 0.45]
  ],
  [
    [126, 98, 0.6],
    [-24, 150, 0.5]
  ]
]
export const SKY_BOX = '-34 0 260 230'
/** The left and the right side, each as a list of shapes. */
export const homeSky = [0, 1].map((side) => [
  ...clouds[side].map(([x, y, size]) => ({
    name: 'sky-cloud',
    d: CLOUD,
    at: `translate(${x} ${y}) scale(${size})`
  })),
  ...stars[side].map(([x, y, size], i) => ({
    name: i ? 'sky-star quiet' : 'sky-star',
    d: STAR,
    at: `translate(${x} ${y}) scale(${size})`
  }))
])
