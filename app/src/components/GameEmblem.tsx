import { gameName, useT } from '../i18n'
import { gameInfo } from '../lib/games'
import { GameCart } from './Cartridges'

/**
 * Emblem of a game: its cartridge (Game Boy, GBA, DS or 3DS card), in the game's colours. Fallback (a game
 * without a cartridge drawing): pixel art Poké Ball in the game's colours, split in two for a save that covers
 * two versions. Home-made SVG drawings.
 */
const BALL = [
  '....KKKKKKKK....',
  '..KKAAAAAAAAKK..',
  '.KAAhhAAAAAAAaK.',
  '.KAhHHhAAAAAAaK.',
  'KAAhHHhAAAAAAaaK',
  'KAAAhhAAAAAAAaaK',
  'KAAAAAKKKKAAaaaK',
  'KGGGGKWWWWKGGGGK',
  'KGGGGKWWWWKGGggK',
  'KLLLLLKKKKLLLLlK',
  'KLLLLLLLLLLLLllK',
  '.KLLLLLLLLLLLlK.',
  '.KlLLLLLLLLLllK.',
  '..KKllllllllKK..',
  '....KKKKKKKK....',
]

function mix(hex: string, to: number, f: number): string {
  const n = parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * f))
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

const FIXED: Record<string, string> = {
  K: '#0b0d12',
  G: '#3b414d',
  g: '#2a2f39',
  W: '#f4f6fa',
  L: '#dcd8ea',
  l: '#a9a5bf',
}

export function GameEmblem({
  game,
  size = 56,
  className = '',
}: {
  game: string
  size?: number
  className?: string
}) {
  const name = gameName(useT(), game)
  return (
    <svg
      viewBox="-60 -60 120 120"
      width={size}
      height={size}
      className={`shrink-0 overflow-visible ${className}`}
      role="img"
      aria-label={name}
    >
      <title>{name}</title>
      <g transform="scale(0.8)">
        <GameCart game={game} fallback={<BallPixels game={game} />} />
      </g>
    </svg>
  )
}

/** The pixel art Poké Ball, drawn in the emblem's SVG (centred on the origin). */
function BallPixels({ game }: { game: string }) {
  const g = gameInfo(game)
  const [left, right = left] = g.ball
  const rects: { x: number; y: number; c: string }[] = []
  BALL.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]
      if (ch === '.') continue
      // Two versions: slanted split, half and half.
      const base = x + (6 - y) * 0.5 < 8 ? left : right
      const c =
        ch === 'A'
          ? base
          : ch === 'a'
            ? mix(base, 0, 0.3)
            : ch === 'h'
              ? mix(base, 255, 0.45)
              : ch === 'H'
                ? '#ffffff'
                : FIXED[ch]
      rects.push({ x, y, c })
    }
  })
  return (
    <g transform="translate(-48 -48) scale(6)" shapeRendering="crispEdges">
      {rects.map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={1.02} height={1.02} fill={r.c} />
      ))}
    </g>
  )
}
