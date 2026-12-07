import { gameGradient, gameInfo } from '../lib/games'
import { Sprite } from './Sprite'

/**
 * Emblème d'un jeu : cartouche (GBA ou carte DS) aux couleurs du jeu, avec sa mascotte.
 * Fait maison, pas de logo officiel.
 */
export function GameEmblem({
  game,
  size = 56,
  className = '',
}: {
  game: string
  size?: number
  className?: string
}) {
  const g = gameInfo(game)
  const ds = g.kind === 'ds'
  const w = ds ? size * 0.86 : size
  return (
    <div
      className={`relative flex shrink-0 items-end justify-center overflow-hidden shadow-lg ring-1 ring-white/15 ${className}`}
      style={{
        width: w,
        height: size,
        background: gameGradient(g, 160),
        borderRadius: ds ? size * 0.1 : `${size * 0.12}px ${size * 0.12}px ${size * 0.2}px ${size * 0.2}px`,
      }}
      title={g.name}
    >
      {/* Reflet et étiquette de la cartouche */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
      {!ds && (
        <div
          className="absolute rounded-sm bg-black/20"
          style={{ top: size * 0.07, left: size * 0.12, right: size * 0.12, height: size * 0.07 }}
        />
      )}
      {g.mascot > 0 && (
        <Sprite
          species={g.mascot}
          name={g.name}
          size={Math.round(size * 0.95)}
          className="relative -mb-[8%] drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]"
          fallback={
            <span
              className="relative mb-[22%] px-1 text-center leading-none font-black tracking-tight"
              style={{ color: g.fg, fontSize: Math.max(9, size * 0.2) }}
            >
              {g.short}
            </span>
          }
        />
      )}
    </div>
  )
}
