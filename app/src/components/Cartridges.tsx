import type { ReactNode } from 'react'

/**
 * Cartouches dessinées : zones de dépôt (écran Saves) et spectacle du transfert. Faites maison, en aplats : pas de logos officiels.
 * Quand un fichier survole la zone (`active`), l'éventail s'ouvre.
 */

type Shell = { body: string; light: string; dark: string; label: string; art: string; artLight: string }

const RUBY: Shell = {
  body: '#c9364c',
  light: '#e4637a',
  dark: '#8c1f31',
  label: '#4d0f1b',
  art: '#e0445b',
  artLight: '#ff9aa9',
}
const SAPPHIRE: Shell = {
  body: '#3269c4',
  light: '#6295e6',
  dark: '#1c4388',
  label: '#0e2450',
  art: '#4a86e8',
  artLight: '#a9c9ff',
}
const EMERALD: Shell = {
  body: '#2a9c66',
  light: '#5cc994',
  dark: '#166340',
  label: '#083824',
  art: '#3cc07f',
  artLight: '#a6f0cb',
}
const FIRE: Shell = {
  body: '#e2622f',
  light: '#f79a70',
  dark: '#99381a',
  label: '#4f1a08',
  art: '#f37a45',
  artLight: '#ffc7ab',
}
const LEAF: Shell = {
  body: '#74b944',
  light: '#a8dd80',
  dark: '#467a24',
  label: '#1d3a0d',
  art: '#93d363',
  artLight: '#d6f5bd',
}
const BLACK: Shell = {
  body: '#3b4457',
  light: '#5d6981',
  dark: '#262d3b',
  label: '#12151c',
  art: '#3a4150',
  artLight: '#f2f4f8',
}
const WHITE: Shell = { ...BLACK, label: '#f2f4f8', art: '#c5ccd9', artLight: '#14161b' }

const SHELLS: Record<string, Shell> = {
  R: RUBY,
  S: SAPPHIRE,
  RS: RUBY,
  E: EMERALD,
  FR: FIRE,
  LG: LEAF,
  FRLG: FIRE,
  B: BLACK,
  B2: BLACK,
  W: WHITE,
  W2: WHITE,
}

/** Cartouche d'un jeu (GBA ou DS), centrée sur l'origine d'un SVG. */
export function GameCart({ game }: { game: string }) {
  const c = SHELLS[game] ?? EMERALD
  return c === BLACK || c === WHITE ? <DsCard c={c} /> : <GbaCart c={c} />
}

/** Poké Ball aux couleurs d'un jeu 3G, centrée sur l'origine d'un SVG. */
export function GameBall({ game }: { game: string }) {
  const c = SHELLS[game] ?? EMERALD
  return <Ball c={c} x={0} y={0} r={24} top={c.art} bottom="#f2f4f8" />
}

/** Place une cartouche centrée en (x, y), tournée, avec une transition douce. */
function Place({ x, y, angle, children }: { x: number; y: number; angle: number; children: ReactNode }) {
  return (
    <g
      className="transition-transform duration-300 ease-out motion-reduce:transition-none"
      style={{ transform: `translate(${x}px, ${y}px) rotate(${angle}deg)` }}
    >
      {children}
    </g>
  )
}

/** Poké Ball en deux tons, au centre de l'étiquette. */
function Ball({
  c,
  x,
  y,
  r,
  top,
  bottom,
}: {
  c: Shell
  x: number
  y: number
  r: number
  top: string
  bottom: string
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 21})`}>
      <circle r="21" fill={bottom} />
      <path d="M-21 0A21 21 0 0 1 21 0Z" fill={top} />
      <path d="M-21 0H21" stroke={c.label} strokeWidth="4" />
      <circle r="8" fill={c.label} />
      <circle r="4.2" fill={c.artLight} />
    </g>
  )
}

/** Cartouche GBA, 140 × 86, centrée sur l'origine. */
function GbaCart({ c }: { c: Shell }) {
  return (
    <g transform="translate(-70 -43)">
      {/* Coque : large en haut, épaulement, puis partie qui entre dans la console */}
      <path
        d="M9 0H131Q140 0 140 9V58Q140 61 137 61H135V81Q135 86 130 86H10Q5 86 5 81V61H3Q0 61 0 58V9Q0 0 9 0Z"
        fill={c.body}
        stroke={c.dark}
        strokeWidth="1.5"
      />
      {/* Arête éclairée et bandeau en relief */}
      <path d="M9 2.5H131" stroke={c.light} strokeWidth="2" strokeLinecap="round" />
      <rect x="34" y="6.5" width="72" height="7" rx="3.5" fill={c.dark} />
      <rect x="40" y="9.2" width="60" height="1.6" rx=".8" fill={c.light} />
      {/* Stries de prise, de chaque côté */}
      <path
        d="M5 22H11M5 28H11M5 34H11M5 40H11M5 46H11M129 22H135M129 28H135M129 34H135M129 40H135M129 46H135"
        stroke={c.dark}
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Étiquette */}
      <rect x="17" y="18" width="106" height="55" rx="5" fill={c.dark} />
      <rect x="19" y="20" width="102" height="51" rx="3.5" fill={c.label} />
      <Ball c={c} x={70} y={45.5} r={19} top={c.art} bottom="#f2f4f8" />
      {/* Lignes de texte évoquées */}
      <path d="M26 27H38M26 32H34M102 64H114" stroke={c.art} strokeWidth="2" strokeLinecap="round" />
      {/* Flèche d'insertion */}
      <path d="M65 77.5H75L70 82.5Z" fill={c.dark} />
    </g>
  )
}

/** Carte DS, 92 × 98, centrée sur l'origine. */
function DsCard({ c }: { c: Shell }) {
  return (
    <g transform="translate(-46 -49)">
      {/* Coque : encoche à droite, coin bas gauche coupé */}
      <path
        d="M7 0H85Q92 0 92 7V66H89V78H92V91Q92 98 85 98H12L0 86V7Q0 0 7 0Z"
        fill={c.body}
        stroke={c.dark}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M7 2.5H85" stroke={c.light} strokeWidth="2" strokeLinecap="round" />
      {/* Marquage en relief */}
      <rect x="9" y="7.5" width="30" height="3" rx="1.5" fill={c.light} />
      <rect x="71" y="7.5" width="12" height="3" rx="1.5" fill={c.dark} />
      {/* Étiquette */}
      <rect x="7" y="15" width="78" height="66" rx="5" fill={c.dark} />
      <rect x="9" y="17" width="74" height="62" rx="3.5" fill={c.label} />
      <Ball c={c} x={46} y={48} r={21} top={c.artLight} bottom={c.art} />
      <path d="M15 23H27M15 28H22M65 73H77" stroke={c.art} strokeWidth="2" strokeLinecap="round" />
      {/* Flèche d'insertion */}
      <path d="M41 86.5H51L46 92Z" fill={c.dark} />
    </g>
  )
}

export function Cartridges({ kind, active }: { kind: 'gba' | 'ds'; active: boolean }) {
  return (
    <svg viewBox="0 0 280 150" className="h-auto w-[280px] max-w-[80%] overflow-visible" aria-hidden="true">
      {kind === 'gba' ? (
        <>
          <Place x={active ? 46 : 62} y={active ? 72 : 70} angle={active ? -18 : -12}>
            <GbaCart c={SAPPHIRE} />
          </Place>
          <Place x={active ? 234 : 218} y={active ? 72 : 70} angle={active ? 18 : 12}>
            <GbaCart c={RUBY} />
          </Place>
          <Place x={140} y={active ? 80 : 88} angle={0}>
            <GbaCart c={EMERALD} />
          </Place>
        </>
      ) : (
        <>
          <Place x={active ? 88 : 104} y={74} angle={active ? -14 : -9}>
            <DsCard c={BLACK} />
          </Place>
          <Place x={active ? 192 : 176} y={active ? 74 : 80} angle={active ? 14 : 8}>
            <DsCard c={WHITE} />
          </Place>
        </>
      )}
    </svg>
  )
}
