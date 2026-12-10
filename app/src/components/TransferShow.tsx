import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { MonInfo } from '../bindings/MonInfo'
import { useT } from '../i18n'
import { playSound } from '../lib/sound'
import { GameBall, GameCart } from './Cartridges'
import { Icon } from './Icon'
import { Sprite } from './Sprite'
import { Button } from './ui'

/** Length of a flight, number of balls in the air, minimum length of the animation (in ms). */
const FLIGHT = 2100
const BALLS = 6
const MIN_SHOW = 4200

type Phase = 'fly' | 'land' | 'done'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** What the show needs of a Pokémon. */
type ShowMon = { id: string; info: MonInfo }

/**
 * Full screen while writing: the Poké Balls go from the cartridges (GBA or Game Boy) to the DS card,
 * or to the 3DS (`target`). The arrival is only celebrated once the save is really written and
 * checked (`ready`).
 */
export function TransferShow({
  mons,
  games,
  bwGame,
  bwName,
  target,
  texts,
  ready,
  onArrived,
  onClose,
}: {
  mons: ShowMon[]
  /** Games the Pokémon leave from. */
  games: string[]
  bwGame: string
  bwName: string
  /** Drawing of the arrival, in place of the card of `bwGame`. */
  target?: ReactNode
  /** Texts in place of those of the Black/White transfer. */
  texts?: { running: string; writing: string; arrived: string; verified: string }
  ready: boolean
  onArrived: () => void
  onClose: () => void
}) {
  const t = useT()
  const label = (m: ShowMon) =>
    m.info.isEgg
      ? t.common.eggOf(m.info.speciesName)
      : m.info.isNicknamed
        ? `${m.info.nickname} (${m.info.speciesName})`
        : m.info.speciesName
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

  // Save checked: no more balls leave, the last ones land, then the arrival is celebrated.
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
    const timer = setInterval(() => setCurrent((i) => (i + 1) % mons.length), 700)
    return () => clearInterval(timer)
  }, [phase, mons.length])

  const carts = games.slice(0, 3)
  const mon = mons[current]
  const done = phase === 'done'
  const n = mons.length

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.show.label}
      className="fixed inset-0 z-55 flex flex-col items-center justify-center bg-ink-950 px-8"
    >
      <h2 className="text-center text-[30px] font-bold" aria-live="polite">
        {done ? (texts?.arrived ?? t.show.arrived(n, bwName)) : (texts?.running ?? t.show.running)}
      </h2>
      <p className="mt-1 text-[14px] text-ink-300">
        {done ? (texts?.verified ?? t.show.verified) : (texts?.writing ?? t.show.writing)}
      </p>

      <svg
        viewBox="0 0 900 390"
        className="my-2 h-auto max-h-[52vh] w-full max-w-[1100px]"
        aria-hidden="true"
      >
        {/* Path */}
        <path
          d="M190 230C330 -20 570 -20 710 230"
          fill="none"
          stroke="var(--color-ink-700)"
          strokeWidth="3"
          strokeDasharray="2 12"
          strokeLinecap="round"
        />
        {/* The balls go behind the cartridges: they come out of one and into the other. */}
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
          <g className={done ? 'show-win' : 'show-catch'}>{target ?? <GameCart game={bwGame} />}</g>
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
              {t.show.next} <Icon name="arrow-right" size={16} strokeWidth={2.4} />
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
              <span className="text-[16px] font-semibold">{label(mon)}</span>
            </>
          )
        )}
      </div>
    </div>
  )
}

/** A ball flying in a loop. `last`: it ends its current flight and doesn't leave again. */
function FlyingBall({ game, delay, last }: { game: string; delay: number; last: boolean }) {
  const [gone, setGone] = useState(false)
  if (gone) return null
  const style = { animationDelay: `${delay}ms`, animationDuration: `${FLIGHT}ms` } as CSSProperties
  return (
    <g
      className="show-fly-x"
      style={style}
      onAnimationIteration={(e) => {
        // Events of the nested animations (height, rotation) also bubble up here.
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
