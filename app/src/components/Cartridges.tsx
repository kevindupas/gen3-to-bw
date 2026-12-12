import type { ReactNode } from 'react'

/**
 * Drawn cartridges: drop areas (Saves screen, Gen 1/2 page) and transfer animation. Home-made, in flat colours: no
 * official logos. When a file is dragged over the area (`active`), the fan opens.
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
/** 3DS cards: light grey plastic, label in the colour of the game. */
const SUN: Shell = {
  body: '#cfd4de',
  light: '#eef1f6',
  dark: '#8a91a0',
  label: '#f08a24',
  art: '#fff3e0',
  artLight: '#9a3412',
}
const MOON: Shell = { ...SUN, label: '#5b4fd6', art: '#ece9ff', artLight: '#1e1a5c' }
/** DS cards (Gen 4): grey plastic, label in the colour of the game. */
const ds = (label: string, art: string, artLight: string): Shell => ({
  body: '#6b7385',
  light: '#8f98ab',
  dark: '#3a4152',
  label,
  art,
  artLight,
})
const DIAMOND = ds('#3f78d1', '#eaf2ff', '#0d2a5c')
const PEARL = ds('#d98cb0', '#fff0f6', '#5c1634')
const PLATINUM = ds('#8b929e', '#f2f4f8', '#1d2129')
const HEARTGOLD = ds('#e3a92b', '#fff6dc', '#5a3a00')
const SOULSILVER = ds('#b9c1cf', '#ffffff', '#2a3140')
/** 3DS cards (Gen 6), like Sun and Moon. */
const X: Shell = { ...SUN, label: '#2f6fd8', art: '#e8f0ff', artLight: '#0a1d4a' }
const Y: Shell = { ...SUN, label: '#d83a4a', art: '#ffe8ea', artLight: '#4a0a12' }
const OMEGA_RUBY: Shell = { ...SUN, label: '#c9302a', art: '#ffe9e6', artLight: '#480b07' }
const ALPHA_SAPPHIRE: Shell = { ...SUN, label: '#2c6bd0', art: '#e6efff', artLight: '#0a1f48' }

// Game Boy cartridges: grey shell for Gen 1, coloured shells for Gen 2 (Game Boy Color).
const GB_GREY = { body: '#a7a9b3', light: '#c9cbd3', dark: '#6c6f7a' }
const GB_RED: Shell = { ...GB_GREY, label: '#4d0f1b', art: '#e0445b', artLight: '#ff9aa9' }
const GB_BLUE: Shell = { ...GB_GREY, label: '#0e2450', art: '#4a86e8', artLight: '#a9c9ff' }
const GB_GREEN: Shell = { ...GB_GREY, label: '#083824', art: '#3cc07f', artLight: '#a6f0cb' }
const GB_YELLOW: Shell = { ...GB_GREY, label: '#4a3900', art: '#f2c318', artLight: '#fff0a0' }
const GB_GOLD: Shell = {
  body: '#d6ad3c',
  light: '#f0d27a',
  dark: '#8f6d12',
  label: '#3d2c00',
  art: '#e8b923',
  artLight: '#fff1b8',
}
const GB_SILVER: Shell = {
  body: '#b9c0cc',
  light: '#dde2ea',
  dark: '#7b8392',
  label: '#22262e',
  art: '#aeb7c6',
  artLight: '#ffffff',
}
const GB_CRYSTAL: Shell = {
  body: '#5fb7df',
  light: '#9fd8f2',
  dark: '#2d7aa3',
  label: '#0b2c40',
  art: '#6fd0f5',
  artLight: '#d9f6ff',
}

const GB_SHELLS: Record<string, Shell> = {
  RD: GB_RED,
  RB: GB_RED,
  RBY: GB_RED,
  GN: GB_GREEN,
  BU: GB_BLUE,
  YW: GB_YELLOW,
  GD: GB_GOLD,
  GS: GB_GOLD,
  SI: GB_SILVER,
  C: GB_CRYSTAL,
}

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
  D: DIAMOND,
  P: PEARL,
  DP: DIAMOND,
  Pt: PLATINUM,
  HG: HEARTGOLD,
  SS: SOULSILVER,
  HGSS: HEARTGOLD,
  X,
  Y,
  OR: OMEGA_RUBY,
  AS: ALPHA_SAPPHIRE,
  SN: SUN,
  US: SUN,
  MN: MOON,
  UM: MOON,
}

const DS_CARDS = new Set<Shell>([
  BLACK,
  WHITE,
  DIAMOND,
  PEARL,
  PLATINUM,
  HEARTGOLD,
  SOULSILVER,
  X,
  Y,
  OMEGA_RUBY,
  ALPHA_SAPPHIRE,
  SUN,
  MOON,
])

/**
 * Cartridge of a game (GBA, DS or 3DS), centred on the origin of an SVG. A game without its own drawing gets
 * `fallback` if given, otherwise the Emerald cartridge.
 */
export function GameCart({ game, fallback }: { game: string; fallback?: ReactNode }) {
  if (GB_SHELLS[game]) return <GbCart c={GB_SHELLS[game]} />
  if (!SHELLS[game] && fallback !== undefined) return fallback
  const c = SHELLS[game] ?? EMERALD
  return DS_CARDS.has(c) ? <DsCard c={c} /> : <GbaCart c={c} />
}

/** Poké Ball in the colours of a game, centred on the origin of an SVG. */
export function GameBall({ game }: { game: string }) {
  const c = GB_SHELLS[game] ?? SHELLS[game] ?? EMERALD
  return <Ball c={c} x={0} y={0} r={24} top={c.art} bottom="#f2f4f8" />
}

/** Places a cartridge centred on (x, y), rotated, with a soft transition. */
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

/** Two-tone Poké Ball, in the middle of the label. */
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

/** GBA cartridge, 140 × 86, centred on the origin. */
function GbaCart({ c }: { c: Shell }) {
  return (
    <g transform="translate(-70 -43)">
      {/* Shell: wide at the top, shoulder, then the part that goes into the console */}
      <path
        d="M9 0H131Q140 0 140 9V58Q140 61 137 61H135V81Q135 86 130 86H10Q5 86 5 81V61H3Q0 61 0 58V9Q0 0 9 0Z"
        fill={c.body}
        stroke={c.dark}
        strokeWidth="1.5"
      />
      {/* Lit edge and raised band */}
      <path d="M9 2.5H131" stroke={c.light} strokeWidth="2" strokeLinecap="round" />
      <rect x="34" y="6.5" width="72" height="7" rx="3.5" fill={c.dark} />
      <rect x="40" y="9.2" width="60" height="1.6" rx=".8" fill={c.light} />
      {/* Grip lines, on each side */}
      <path
        d="M5 22H11M5 28H11M5 34H11M5 40H11M5 46H11M129 22H135M129 28H135M129 34H135M129 40H135M129 46H135"
        stroke={c.dark}
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Label */}
      <rect x="17" y="18" width="106" height="55" rx="5" fill={c.dark} />
      <rect x="19" y="20" width="102" height="51" rx="3.5" fill={c.label} />
      <Ball c={c} x={70} y={45.5} r={19} top={c.art} bottom="#f2f4f8" />
      {/* Hint of text lines */}
      <path d="M26 27H38M26 32H34M102 64H114" stroke={c.art} strokeWidth="2" strokeLinecap="round" />
      {/* Insertion arrow */}
      <path d="M65 77.5H75L70 82.5Z" fill={c.dark} />
    </g>
  )
}

/** Game Boy cartridge, 90 × 100, centred on the origin: notched top right corner, big label. */
function GbCart({ c }: { c: Shell }) {
  return (
    <g transform="translate(-45 -50)">
      <path
        d="M6 0H78L90 12V94Q90 100 84 100H6Q0 100 0 94V6Q0 0 6 0Z"
        fill={c.body}
        stroke={c.dark}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M6 2.5H77" stroke={c.light} strokeWidth="2" strokeLinecap="round" />
      {/* Grip ridges at the top */}
      <path d="M14 7H64M14 11H64" stroke={c.dark} strokeWidth="1.6" strokeLinecap="round" />
      {/* Label */}
      <rect x="9" y="18" width="72" height="64" rx="5" fill={c.dark} />
      <rect x="11" y="20" width="68" height="60" rx="3.5" fill={c.label} />
      <Ball c={c} x={45} y={49} r={18} top={c.art} bottom="#f2f4f8" />
      <path d="M17 26H29M17 31H24M61 73H73" stroke={c.art} strokeWidth="2" strokeLinecap="round" />
      {/* Insertion arrow */}
      <path d="M40 87H50L45 93Z" fill={c.dark} />
    </g>
  )
}

/** Game Boy cartridges of the Gen 1/2 page (drop area): the fan opens when a file is dragged over it. */
export function GbCartridges({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 280 150" className="h-auto w-[280px] max-w-[80%] overflow-visible" aria-hidden="true">
      <Place x={active ? 62 : 80} y={active ? 74 : 76} angle={active ? -18 : -12}>
        <GbCart c={GB_RED} />
      </Place>
      <Place x={active ? 218 : 200} y={active ? 74 : 76} angle={active ? 18 : 12}>
        <GbCart c={GB_GOLD} />
      </Place>
      <Place x={140} y={active ? 70 : 78} angle={0}>
        <GbCart c={GB_CRYSTAL} />
      </Place>
    </svg>
  )
}

/** DS card, 92 × 98, centred on the origin. */
function DsCard({ c }: { c: Shell }) {
  return (
    <g transform="translate(-46 -49)">
      {/* Shell: notch on the right, bottom left corner cut */}
      <path
        d="M7 0H85Q92 0 92 7V66H89V78H92V91Q92 98 85 98H12L0 86V7Q0 0 7 0Z"
        fill={c.body}
        stroke={c.dark}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M7 2.5H85" stroke={c.light} strokeWidth="2" strokeLinecap="round" />
      {/* Raised marking */}
      <rect x="9" y="7.5" width="30" height="3" rx="1.5" fill={c.light} />
      <rect x="71" y="7.5" width="12" height="3" rx="1.5" fill={c.dark} />
      {/* Label */}
      <rect x="7" y="15" width="78" height="66" rx="5" fill={c.dark} />
      <rect x="9" y="17" width="74" height="62" rx="3.5" fill={c.label} />
      <Ball c={c} x={46} y={48} r={21} top={c.artLight} bottom={c.art} />
      <path d="M15 23H27M15 28H22M65 73H77" stroke={c.art} strokeWidth="2" strokeLinecap="round" />
      {/* Insertion arrow */}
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

/** An open 3DS, centred on the origin of an SVG (about the size of a cartridge). */
export function Console3ds() {
  const body = '#3b4457'
  const light = '#5d6981'
  const dark = '#262d3b'
  return (
    <g>
      {/* Top half: the 3D screen */}
      <rect x="-56" y="-66" width="112" height="62" rx="9" fill={body} stroke={dark} strokeWidth="1.5" />
      <path d="M-47 -63.5H47" stroke={light} strokeWidth="2" strokeLinecap="round" />
      <rect x="-42" y="-57" width="84" height="46" rx="3" fill={dark} />
      <rect x="-39" y="-54" width="78" height="40" rx="2" fill="#6fd0f5" />
      <path d="M-33 -46H-14M-33 -40H-22" stroke="#d9f6ff" strokeWidth="2.4" strokeLinecap="round" />
      {/* Hinge */}
      <rect x="-50" y="-5" width="100" height="8" rx="4" fill={dark} />
      {/* Bottom half: touch screen and buttons */}
      <rect x="-56" y="2" width="112" height="62" rx="9" fill={body} stroke={dark} strokeWidth="1.5" />
      <rect x="-28" y="9" width="56" height="42" rx="3" fill={dark} />
      <rect x="-25.5" y="11.5" width="51" height="37" rx="2" fill="#9fd8f2" />
      <circle cx="-42" cy="20" r="7" fill={dark} />
      <path d="M-47 37H-37M-42 32V42" stroke={dark} strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="42" cy="18" r="2.6" fill={light} />
      <circle cx="37" cy="23" r="2.6" fill={light} />
      <circle cx="47" cy="23" r="2.6" fill={light} />
      <circle cx="42" cy="28" r="2.6" fill={light} />
      <circle cx="0" cy="57" r="2.4" fill={light} />
    </g>
  )
}
