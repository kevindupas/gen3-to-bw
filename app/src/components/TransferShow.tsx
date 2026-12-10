import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { MonResult } from '../bindings/MonResult'
import { playSound } from '../lib/sound'
import { monLabel } from '../lib/ui'
import { GameBall, GameCart } from './Cartridges'
import { Icon } from './Icon'
import { Sprite } from './Sprite'
import { Button } from './ui'

/** Durée d'un vol, nombre de balls en l'air, durée minimale du spectacle (en ms). */
const FLIGHT = 2100
const BALLS = 6
const MIN_SHOW = 4200

type Phase = 'fly' | 'land' | 'done'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Plein écran pendant l'écriture : les Poké Balls passent de la cartouche GBA à la carte DS.
 * L'arrivée n'est fêtée qu'une fois la save réellement écrite et vérifiée (`ready`).
 */
export function TransferShow({
  mons,
  games,
  bwGame,
  bwName,
  ready,
  onArrived,
  onClose,
}: {
  mons: MonResult[]
  /** Jeux 3G d'où partent les Pokémon. */
  games: string[]
  bwGame: string
  bwName: string
  ready: boolean
  onArrived: () => void
  onClose: () => void
}) {
  const [phase, setPhase] = useState<Phase>('fly')
  const [current, setCurrent] = useState(0)
  const start = useRef(0)
  const arrived = useRef(onArrived)
  useEffect(() => {
    arrived.current = onArrived
  }, [onArrived])
  useEffect(() => {
    start.current = performance.now()
  }, [])

  // Save vérifiée : plus aucune ball ne part, les dernières se posent, puis on fête l'arrivée.
  useEffect(() => {
    if (!ready) return
    const still = reducedMotion()
    const wait = still ? 0 : Math.max(0, MIN_SHOW - (performance.now() - start.current))
    const land = setTimeout(() => setPhase('land'), wait)
    const done = setTimeout(
      () => {
        setPhase('done')
        arrived.current()
      },
      wait + (still ? 0 : FLIGHT),
    )
    return () => {
      clearTimeout(land)
      clearTimeout(done)
    }
  }, [ready])

  useEffect(() => {
    if (phase === 'done' || mons.length < 2) return
    const t = setInterval(() => setCurrent((i) => (i + 1) % mons.length), 700)
    return () => clearInterval(t)
  }, [phase, mons.length])

  const carts = games.slice(0, 3)
  const mon = mons[current]
  const done = phase === 'done'
  const n = mons.length

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Transfert en cours"
      className="fixed inset-0 z-55 flex flex-col items-center justify-center bg-ink-950 px-8"
    >
      <h2 className="text-center text-[30px] font-bold" aria-live="polite">
        {done
          ? `${n} Pokémon ${n > 1 ? 'sont arrivés' : 'est arrivé'} dans ${bwName} !`
          : 'Transfert en cours…'}
      </h2>
      <p className="mt-1 text-[14px] text-ink-300">
        {done ? 'Save écrite, relue et vérifiée Pokémon par Pokémon.' : 'Écriture et vérification de la save'}
      </p>

      <svg
        viewBox="0 0 900 390"
        className="my-2 h-auto max-h-[52vh] w-full max-w-[1100px]"
        aria-hidden="true"
      >
        {/* Trajectoire */}
        <path
          d="M190 230C330 -20 570 -20 710 230"
          fill="none"
          stroke="var(--color-ink-700)"
          strokeWidth="3"
          strokeDasharray="2 12"
          strokeLinecap="round"
        />
        {/* Les balls passent derrière les cartouches : elles en sortent et y entrent. */}
        <g transform="translate(190 230)">
          {!done &&
            Array.from({ length: BALLS }, (_, i) => (
              <FlyingBall
                key={i}
                game={carts[i % Math.max(1, carts.length)] ?? 'E'}
                delay={(i * FLIGHT) / BALLS}
                last={phase === 'land'}
              />
            ))}
        </g>
        <g transform="translate(190 245) scale(1.45)">
          <g className={done ? '' : 'show-kick'}>
            {carts.map((game, i) => {
              const side = i - (carts.length - 1) / 2
              return (
                <g key={game} transform={`translate(${side * 34} ${Math.abs(side) * 8}) rotate(${side * 9})`}>
                  <GameCart game={game} />
                </g>
              )
            })}
          </g>
        </g>
        {done && (
          <g
            transform="translate(710 240)"
            stroke="var(--color-accent)"
            strokeWidth="6"
            strokeLinecap="round"
          >
            {Array.from({ length: 12 }, (_, i) => (
              <g key={i} transform={`rotate(${i * 30})`}>
                <path className="show-ray" d="M0 -118V-142" />
              </g>
            ))}
          </g>
        )}
        <g transform="translate(710 240) scale(1.45)">
          <g className={done ? 'show-win' : 'show-catch'}>
            <GameCart game={bwGame} />
          </g>
        </g>
      </svg>

      <div className="flex h-[150px] flex-col items-center justify-start gap-3">
        {done ? (
          <>
            <div className="flex h-[72px] items-end justify-center">
              {mons.slice(0, 10).map((m, i) => (
                <div key={m.id} className="show-hop" style={{ animationDelay: `${i * 90}ms` }}>
                  <Sprite
                    species={m.info.species}
                    shiny={m.info.isShiny}
                    name={m.info.speciesName}
                    size={72}
                  />
                </div>
              ))}
              {n > 10 && <span className="self-center pl-3 text-[16px] text-ink-300">+{n - 10}</span>}
            </div>
            <Button variant="primary" autoFocus className="min-h-[42px] px-6 text-[15px]" onClick={onClose}>
              Voir la suite <Icon name="arrow-right" size={16} strokeWidth={2.4} />
            </Button>
          </>
        ) : (
          mon && (
            <>
              <Sprite
                species={mon.info.species}
                shiny={mon.info.isShiny}
                name={mon.info.speciesName}
                size={96}
              />
              <span className="text-[16px] font-semibold">{monLabel(mon)}</span>
            </>
          )
        )}
      </div>
    </div>
  )
}

/** Une ball qui vole en boucle. `last` : elle finit son vol en cours et ne repart pas. */
function FlyingBall({ game, delay, last }: { game: string; delay: number; last: boolean }) {
  const [gone, setGone] = useState(false)
  if (gone) return null
  const style = { animationDelay: `${delay}ms`, animationDuration: `${FLIGHT}ms` } as CSSProperties
  return (
    <g
      className="show-fly-x"
      style={style}
      onAnimationIteration={(e) => {
        // Les animations imbriquées (hauteur, rotation) remontent aussi ici.
        if (e.target !== e.currentTarget) return
        playSound('pop')
        if (last) setGone(true)
      }}
    >
      <g className="show-fly-y" style={style}>
        <g className="show-spin" style={style}>
          <GameBall game={game} />
        </g>
      </g>
    </g>
  )
}
