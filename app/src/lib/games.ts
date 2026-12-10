/**
 * Look of each game: cartridge colours and mascot (Black/White sprite). The names are in i18n (`games`).
 * Home-made: no official logos.
 */
export type GameInfo = {
  mascot: number
  from: string
  to: string
  fg: string
  kind: 'gb' | 'gba' | 'ds'
  /** Colour(s) of the top of the Poké Ball: one per version (two for a save that covers a pair). */
  ball: [string] | [string, string]
}

const GAMES: Record<string, GameInfo> = {
  RD: {
    mascot: 6,
    from: '#e0445b',
    to: '#6e1022',
    fg: '#fff',
    kind: 'gb',
    ball: ['#e0445b'],
  },
  GN: {
    mascot: 3,
    from: '#3cc07f',
    to: '#0b4a2f',
    fg: '#fff',
    kind: 'gb',
    ball: ['#2fb874'],
  },
  BU: {
    mascot: 9,
    from: '#4a86e8',
    to: '#132c66',
    fg: '#fff',
    kind: 'gb',
    ball: ['#3f7fe0'],
  },
  RB: {
    mascot: 6,
    from: '#e0445b',
    to: '#132c66',
    fg: '#fff',
    kind: 'gb',
    ball: ['#e0445b', '#3f7fe0'],
  },
  RBY: {
    mascot: 6,
    from: '#e0445b',
    to: '#132c66',
    fg: '#fff',
    kind: 'gb',
    ball: ['#e0445b', '#3f7fe0'],
  },
  YW: {
    mascot: 25,
    from: '#f5c518',
    to: '#7a5a00',
    fg: '#1f1600',
    kind: 'gb',
    ball: ['#f2c318'],
  },
  GD: {
    mascot: 250,
    from: '#e8b923',
    to: '#6b4d00',
    fg: '#1f1600',
    kind: 'gb',
    ball: ['#e8b923'],
  },
  SI: {
    mascot: 249,
    from: '#c5ccd9',
    to: '#4b5466',
    fg: '#14161b',
    kind: 'gb',
    ball: ['#c5ccd9'],
  },
  GS: {
    mascot: 250,
    from: '#e8b923',
    to: '#4b5466',
    fg: '#fff',
    kind: 'gb',
    ball: ['#e8b923', '#c5ccd9'],
  },
  C: {
    mascot: 245,
    from: '#6fd0f5',
    to: '#0b3a57',
    fg: '#06202f',
    kind: 'gb',
    ball: ['#6fd0f5'],
  },
  R: {
    mascot: 383,
    from: '#e0445b',
    to: '#6e1022',
    fg: '#fff',
    kind: 'gba',
    ball: ['#e0445b'],
  },
  S: {
    mascot: 382,
    from: '#4a86e8',
    to: '#132c66',
    fg: '#fff',
    kind: 'gba',
    ball: ['#3f7fe0'],
  },
  RS: {
    mascot: 383,
    from: '#e0445b',
    to: '#132c66',
    fg: '#fff',
    kind: 'gba',
    ball: ['#e0445b', '#3f7fe0'],
  },
  E: {
    mascot: 384,
    from: '#3cc07f',
    to: '#0b4a2f',
    fg: '#fff',
    kind: 'gba',
    ball: ['#2fb874'],
  },
  FR: {
    mascot: 6,
    from: '#f37a45',
    to: '#7c210c',
    fg: '#fff',
    kind: 'gba',
    ball: ['#ef6a35'],
  },
  LG: {
    mascot: 3,
    from: '#93d363',
    to: '#245614',
    fg: '#0d1f06',
    kind: 'gba',
    ball: ['#9ccc55'],
  },
  FRLG: {
    mascot: 6,
    from: '#f37a45',
    to: '#245614',
    fg: '#fff',
    kind: 'gba',
    ball: ['#ef6a35', '#9ccc55'],
  },
  B: {
    mascot: 643,
    from: '#3a3f4b',
    to: '#07080b',
    fg: '#f2f4f8',
    kind: 'ds',
    ball: ['#3a3f4b'],
  },
  W: {
    mascot: 644,
    from: '#ffffff',
    to: '#aeb6c4',
    fg: '#14161b',
    kind: 'ds',
    ball: ['#f2f4f8'],
  },
  B2: {
    mascot: 646,
    from: '#2b3446',
    to: '#05070c',
    fg: '#e8f1ff',
    kind: 'ds',
    ball: ['#34425e'],
  },
  W2: {
    mascot: 646,
    from: '#ffffff',
    to: '#e9a28c',
    fg: '#1b1310',
    kind: 'ds',
    ball: ['#f4d3c6'],
  },
  SN: {
    mascot: 791,
    from: '#f39a2b',
    to: '#7a3a05',
    fg: '#fff',
    kind: 'ds',
    ball: ['#f39a2b'],
  },
  MN: {
    mascot: 792,
    from: '#7b6cf0',
    to: '#1e1450',
    fg: '#fff',
    kind: 'ds',
    ball: ['#7b6cf0'],
  },
  US: {
    mascot: 800,
    from: '#f07a2b',
    to: '#4a1a00',
    fg: '#fff',
    kind: 'ds',
    ball: ['#f07a2b'],
  },
  UM: {
    mascot: 800,
    from: '#8a4fd8',
    to: '#160a3a',
    fg: '#fff',
    kind: 'ds',
    ball: ['#8a4fd8'],
  },
}

export function gameInfo(code: string): GameInfo {
  return (
    GAMES[code] ?? {
      mascot: 0,
      from: '#2f4163',
      to: '#131b2b',
      fg: '#fff',
      kind: 'gba',
      ball: ['#5b6b8c'],
    }
  )
}

/** The game's colour, flat (no gradient). */
export const gameGradient = (g: GameInfo) => g.from
