/**
 * Emblèmes des jeux : couleurs de la cartouche et mascotte (sprite Noir/Blanc).
 * Faits maison : pas de logos officiels.
 */
export type GameInfo = {
  name: string
  short: string
  mascot: number
  from: string
  to: string
  fg: string
  kind: 'gba' | 'ds'
  /** Couleur(s) du haut de la Poké Ball : une par version (deux pour une save « paire »). */
  ball: [string] | [string, string]
}

const GAMES: Record<string, GameInfo> = {
  R: {
    name: 'Rubis',
    short: 'Rubis',
    mascot: 383,
    from: '#e0445b',
    to: '#6e1022',
    fg: '#fff',
    kind: 'gba',
    ball: ['#e0445b'],
  },
  S: {
    name: 'Saphir',
    short: 'Saphir',
    mascot: 382,
    from: '#4a86e8',
    to: '#132c66',
    fg: '#fff',
    kind: 'gba',
    ball: ['#3f7fe0'],
  },
  RS: {
    name: 'Rubis/Saphir',
    short: 'R/S',
    mascot: 383,
    from: '#e0445b',
    to: '#132c66',
    fg: '#fff',
    kind: 'gba',
    ball: ['#e0445b', '#3f7fe0'],
  },
  E: {
    name: 'Émeraude',
    short: 'Émeraude',
    mascot: 384,
    from: '#3cc07f',
    to: '#0b4a2f',
    fg: '#fff',
    kind: 'gba',
    ball: ['#2fb874'],
  },
  FR: {
    name: 'Rouge Feu',
    short: 'Rouge Feu',
    mascot: 6,
    from: '#f37a45',
    to: '#7c210c',
    fg: '#fff',
    kind: 'gba',
    ball: ['#ef6a35'],
  },
  LG: {
    name: 'Vert Feuille',
    short: 'Vert Feuille',
    mascot: 3,
    from: '#93d363',
    to: '#245614',
    fg: '#0d1f06',
    kind: 'gba',
    ball: ['#9ccc55'],
  },
  FRLG: {
    name: 'Rouge Feu/Vert Feuille',
    short: 'RF/VF',
    mascot: 6,
    from: '#f37a45',
    to: '#245614',
    fg: '#fff',
    kind: 'gba',
    ball: ['#ef6a35', '#9ccc55'],
  },
  B: {
    name: 'Noir',
    short: 'Noir',
    mascot: 643,
    from: '#3a3f4b',
    to: '#07080b',
    fg: '#f2f4f8',
    kind: 'ds',
    ball: ['#3a3f4b'],
  },
  W: {
    name: 'Blanc',
    short: 'Blanc',
    mascot: 644,
    from: '#ffffff',
    to: '#aeb6c4',
    fg: '#14161b',
    kind: 'ds',
    ball: ['#f2f4f8'],
  },
  B2: {
    name: 'Noir 2',
    short: 'Noir 2',
    mascot: 646,
    from: '#2b3446',
    to: '#05070c',
    fg: '#e8f1ff',
    kind: 'ds',
    ball: ['#34425e'],
  },
  W2: {
    name: 'Blanc 2',
    short: 'Blanc 2',
    mascot: 646,
    from: '#ffffff',
    to: '#e9a28c',
    fg: '#1b1310',
    kind: 'ds',
    ball: ['#f4d3c6'],
  },
}

export function gameInfo(code: string): GameInfo {
  return (
    GAMES[code] ?? {
      name: code || 'Jeu inconnu',
      short: code || '?',
      mascot: 0,
      from: '#2f4163',
      to: '#131b2b',
      fg: '#fff',
      kind: 'gba',
      ball: ['#5b6b8c'],
    }
  )
}

/** Couleur du jeu, en aplat (pas de dégradé). */
export const gameGradient = (g: GameInfo) => g.from
