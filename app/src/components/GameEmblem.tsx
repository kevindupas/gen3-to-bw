import { gameName, useT } from '../i18n'
import { gameInfo } from '../lib/games'
import { Sprite } from './Sprite'

/**
 * Emblem of a game: its mascot (Black/White sprite). Fallback (sprites off, offline, unknown game):
 * pixel art Poké Ball in the game's colours, split in two for a save that covers two versions.
 * Home-made SVG drawing.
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
  const g = gameInfo(game)
  const ball = <Ball game={game} size={size} className={className} />
  if (g.mascot <= 0) return ball
  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: size, height: size }} title={name}>
      {/* Drawn 25% larger than its space (transparent margin of the sprites), without a transform:
          a CSS scale blurs the pixel art as soon as the layout moves. */}
      <div className="absolute -inset-[12.5%] flex items-center justify-center">
        <Sprite
          species={g.mascot}
          name={name}
          size={Math.round(size * 1.25)}
          fallback={<Ball game={game} size={size} />}
        />
      </div>
    </div>
  )
}

function Ball({ game, size, className = '' }: { game: string; size: number; className?: string }) {
  const name = gameName(useT(), game)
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
    <svg
      viewBox="0 -0.5 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label={name}
    >
      <title>{name}</title>
      {rects.map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={1.02} height={1.02} fill={r.c} />
      ))}
    </svg>
  )
}
