import type { ReactNode } from 'react'
import { Console3ds, GameCart } from '../components/Cartridges'
import { Icon, type IconName } from '../components/Icon'
import { useT } from '../i18n'

/** Home: the official route (two cards) and the shortcut, each card explained in one sentence and three steps. */
export function HomeScreen({
  onGen3,
  onVc,
  onAdv,
}: {
  onGen3: () => void
  onVc: () => void
  onAdv: () => void
}) {
  const t = useT().home
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto p-4 @5xl:p-6">
      {/* my-auto, not justify-center: when it doesn't fit, the top stays reachable by scrolling. */}
      <div className="my-auto">
        <h1 className="mb-4 text-center text-[22px] font-bold @5xl:mb-6 @5xl:text-[26px]">{t.title}</h1>
        <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-3 @5xl:gap-5">
          <Group icon="shield" title={t.officialTitle} text={t.officialText} wide>
            <Choice
              title={t.gen3Title}
              games={t.gen3Games}
              text={t.gen3Text}
              steps={t.gen3Steps}
              start={t.start}
              onStart={onGen3}
              icon="swap"
              from={['S', 'R', 'E']}
              to={<GameCart game="W" />}
              after={t.gen3After}
              afterLabel={t.afterLabel}
            />
            <Choice
              title={t.vcTitle}
              games={t.vcGames}
              text={t.vcText}
              steps={t.vcSteps}
              start={t.start}
              onStart={onVc}
              icon="gameboy"
              from={['RD', 'C', 'GD']}
              gb
              to={
                <g transform="scale(0.82)">
                  <Console3ds />
                </g>
              }
              after={t.vcAfter}
              afterLabel={t.afterLabel}
            />
          </Group>
          <Group icon="sparkle" title={t.shortcutTitle} text={t.shortcutText}>
            <Choice
              title={t.advTitle}
              games={t.advGames}
              text={t.advText}
              steps={t.advSteps}
              start={t.start}
              onStart={onAdv}
              icon="globe"
              from={['RD', 'E', 'Pt']}
              spread={50}
              fanEdge={82.5}
              toHalf={54}
              to={
                <>
                  <g transform="translate(-16 2) rotate(-8)">
                    <GameCart game="SN" />
                  </g>
                  <g transform="translate(16 2) rotate(8)">
                    <GameCart game="MN" />
                  </g>
                </>
              }
              after={t.advAfter}
              afterLabel={t.afterLabel}
              badge={t.advBadge}
            />
          </Group>
        </div>
      </div>
    </div>
  )
}

/** A labelled box around one or more cards. */
function Group({
  icon,
  title,
  text,
  wide = false,
  children,
}: {
  icon: IconName
  title: string
  text: string
  /** Takes two columns, with its cards side by side. */
  wide?: boolean
  children: ReactNode
}) {
  return (
    <section
      className={`flex flex-col gap-3 rounded-[22px] border border-ink-700/70 bg-ink-900/40 p-3 @5xl:p-4 ${wide ? '@3xl:col-span-2' : ''}`}
    >
      <header className="flex flex-col gap-0.5 px-1">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink-100">
          <Icon name={icon} size={16} className="text-accent" />
          {title}
        </h2>
        <p className="text-[13px] text-ink-300">{text}</p>
      </header>
      <div className={`grid flex-1 grid-cols-1 gap-4 ${wide ? '@3xl:grid-cols-2' : ''}`}>{children}</div>
    </section>
  )
}

/** Drawing layout (SVG units): fan centre, arrival centre, and the space around the arrow. */
const FAN_X = 90
const TO_X = 350
const GAP = 16

function Choice({
  title,
  games,
  text,
  steps,
  start,
  onStart,
  icon,
  from,
  to,
  badge,
  gb = false,
  spread = 34,
  fanEdge,
  toHalf = 37,
  after,
  afterLabel,
}: {
  title: string
  games: string
  text: string
  steps: string[]
  start: string
  onStart: () => void
  /** Same icon as this page in the rail, as a reminder. */
  icon: IconName
  /** Cartridges the Pokémon leave from (fanned out). */
  from: string[]
  /** Drawing of where they arrive. */
  to: ReactNode
  /** The fan holds Game Boy carts, narrower than the GBA ones. */
  gb?: boolean
  /** Distance between two cartridges of the fan (wider when they are of different kinds). */
  spread?: number
  /** Right edge of the fan, from its centre, when it isn't the usual one (GBA or Game Boy carts, usual spread). */
  fanEdge?: number
  /** Half the width of the arrival drawing, once on the page: the arrow stops GAP before it. */
  toHalf?: number
  /** Small label next to the title. */
  badge?: string
  /** What comes after PokeHop, on the official route. */
  after?: string
  afterLabel?: string
}) {
  // Right edge of the fan: Game Boy carts are narrower than GBA ones.
  const fanRight = FAN_X + (fanEdge ?? (gb ? 69 : 88))
  const arrowStart = fanRight + GAP
  const arrowTip = TO_X - toHalf - GAP
  return (
    <button
      type="button"
      onClick={onStart}
      className="group flex flex-col rounded-2xl border border-ink-700 bg-ink-900 text-left transition hover:border-accent/70 hover:bg-ink-850"
    >
      <div className="flex items-center justify-center border-b border-ink-700 px-4 py-6 @5xl:py-8">
        <svg
          viewBox="-18 0 425 150"
          className="h-auto w-full max-w-[425px] overflow-visible"
          aria-hidden="true"
        >
          <g transform={`translate(${FAN_X} 78) scale(0.8)`}>
            {from.map((game, i) => {
              const side = i - (from.length - 1) / 2
              return (
                <g
                  key={game}
                  transform={`translate(${side * spread} ${Math.abs(side) * 8}) rotate(${side * 9})`}
                >
                  <GameCart game={game} />
                </g>
              )
            })}
          </g>
          {/* Dotted arrow, centred in the gap between the fan and the arrival. */}
          <path
            d={`M${arrowStart} 78H${arrowTip - 10}`}
            stroke="var(--color-accent)"
            strokeWidth="4"
            strokeDasharray="2 10"
            strokeLinecap="round"
          />
          <path
            d={`M${arrowTip - 9} 70l9 8-9 8`}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g transform={`translate(${TO_X} 78) scale(0.8)`}>{to}</g>
        </svg>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5 @5xl:p-6">
        <div>
          <h3 className="flex items-center gap-2 text-[19px] font-bold">
            {title}
            {badge && (
              <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-accent">
                {badge}
              </span>
            )}
          </h3>
          <p className="text-[13px] text-ink-300">{games}</p>
        </div>
        <p className="text-[14px] leading-relaxed text-ink-200">{text}</p>
        <ol className="space-y-2 text-[14px] text-ink-200">
          {steps.map((s, i) => (
            <li key={s} className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink-800 text-[12px] font-semibold text-ink-300">
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
        <div className="mt-auto flex flex-col gap-4 pt-3">
          {after && (
            <div className="border-t border-ink-700 pt-3">
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-ink-300 uppercase">
                {afterLabel}
              </div>
              <ol className="flex flex-wrap items-center gap-1.5">
                {after.split(' → ').map((stop, i, all) => (
                  <li key={stop} className="flex items-center gap-1.5">
                    {i > 0 && <Icon name="chevron-right" size={14} className="text-ink-500" />}
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[12px] font-medium whitespace-nowrap ${
                        i === all.length - 1
                          ? 'border-accent/50 bg-accent/10 text-accent'
                          : 'border-ink-700 bg-ink-850 text-ink-200'
                      }`}
                    >
                      {stop}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div>
            <span className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-5 text-[14px] transition bg-accent text-ink-950 hover:brightness-110 font-semibold">
              <Icon name={icon} size={17} strokeWidth={2.2} /> {start}
            </span>
          </div>
        </div>
      </div>
    </button>
  )
}
