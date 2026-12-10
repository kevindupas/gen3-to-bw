/**
 * App icons: same grid (24 × 24), same stroke, inherited size and colour.
 * Used instead of emojis, whose size changes from one font to another.
 */
export type IconName =
  | 'check'
  | 'x'
  | 'wrench'
  | 'swap'
  | 'hourglass'
  | 'dot'
  | 'all'
  | 'globe'
  | 'clock'
  | 'sparkle'
  | 'egg'
  | 'warning'
  | 'medal'
  | 'book'
  | 'coin'
  | 'male'
  | 'female'
  | 'pointer'
  | 'download'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'arrow-right'
  | 'gear'
  | 'puzzle'
  | 'shield'
  | 'sd'
  | 'gamepad'
  | 'gameboy'
  | 'box'
  | 'bag'
  | 'cloud'
  | 'folder'
  | 'file'
  | 'refresh'
  | 'play'
  | 'pokeball'
  | 'home'

const PATHS: Record<IconName, React.ReactNode> = {
  home: (
    <>
      <path d="M4 11.2L12 4.5l8 6.7" />
      <path d="M6.2 9.5v9.5a1 1 0 0 0 1 1h3.3v-5.5h3v5.5h3.3a1 1 0 0 0 1-1V9.5" />
    </>
  ),
  gameboy: (
    <>
      <rect x="5.5" y="2.5" width="13" height="19" rx="2" />
      <rect x="8" y="5" width="8" height="6.5" rx="1" />
      <path d="M8.6 15.4v2.6M7.3 16.7h2.6" />
      <circle cx="15.6" cy="15.6" r=".9" fill="currentColor" />
      <circle cx="13.9" cy="17.6" r=".9" fill="currentColor" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5l7 2.6v5.6c0 4.4-3 7.6-7 8.8-4-1.2-7-4.4-7-8.8V6.1z" />
      <path d="M8.8 12l2.2 2.2 4.2-4.4" />
    </>
  ),
  sd: (
    <>
      <path d="M8 3.5h8.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V7z" />
      <path d="M10 7v2.5M12.5 7v2.5M15 7v2.5" />
    </>
  ),
  puzzle: (
    <path d="M9 4.5a2 2 0 1 1 4 0V6h4a1 1 0 0 1 1 1v4h-1.5a2 2 0 1 0 0 4H18v4a1 1 0 0 1-1 1h-4v-1.5a2 2 0 1 0-4 0V20H5a1 1 0 0 1-1-1v-4h1.5a2 2 0 1 0 0-4H4V7a1 1 0 0 1 1-1h4z" />
  ),
  gamepad: (
    <>
      <rect x="2.5" y="7" width="19" height="10.5" rx="5.2" />
      <path d="M7.5 10.2v4.2M5.4 12.3h4.2" />
      <circle cx="15.5" cy="11.2" r=".9" fill="currentColor" />
      <circle cx="17.8" cy="13.6" r=".9" fill="currentColor" />
    </>
  ),
  box: (
    <>
      <path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z" />
      <path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9" />
    </>
  ),
  bag: (
    <>
      <path d="M5 8.5h14l-1 11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5z" />
      <path d="M9 8.5V7a3 3 0 0 1 6 0v1.5" />
    </>
  ),
  cloud: <path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.2 18.5z" />,
  folder: <path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />,
  file: (
    <>
      <path d="M7 3.5h7l4.5 4.5v12.5H7a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 7 3.5z" />
      <path d="M14 3.5V8h4.5M9 12.5h6M9 16h6" />
    </>
  ),
  refresh: <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4.5H15" />,
  pokeball: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h5.3M15.2 12h5.3" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6.5 6.5l11 11m0-11l-11 11" />,
  wrench: (
    <path d="M14.7 6.3a4 4 0 0 0-5.2 5.2l-5 5a1.8 1.8 0 0 0 2.5 2.5l5-5a4 4 0 0 0 5.2-5.2l-2.5 2.5-2.4-.6-.6-2.4z" />
  ),
  swap: <path d="M7 7.5h11l-3-3M17 16.5H6l3 3" />,
  hourglass: (
    <path d="M7 3.5h10M7 20.5h10M8 3.5c0 5 8 5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5-8 8.5s8 3.5 8 8.5" />
  ),
  dot: <circle cx="12" cy="12" r="2.5" fill="currentColor" />,
  all: <path d="M4.5 6.5h15M4.5 12h15M4.5 17.5h15" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.6 2.4 3.6 5.3 3.6 8.5s-1 6.1-3.6 8.5M12 3.5C9.4 5.9 8.4 8.8 8.4 12s1 6.1 3.6 8.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7v5.2l3.3 2" />
    </>
  ),
  sparkle: (
    <path
      d="M12 3.5l1.8 5.4 5.7 1.6-5.7 1.6L12 17.5l-1.8-5.4-5.7-1.6 5.7-1.6zM18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"
      fill="currentColor"
      strokeWidth="1"
    />
  ),
  egg: <path d="M12 3.5c3.6 0 6.5 6 6.5 10a6.5 6.5 0 0 1-13 0c0-4 2.9-10 6.5-10z" />,
  warning: (
    <>
      <path d="M12 4l9 15.5H3z" />
      <path d="M12 10v4.2M12 16.8v.2" />
    </>
  ),
  medal: (
    <>
      <path d="M8.5 3.5L12 9l3.5-5.5" />
      <circle cx="12" cy="14.5" r="5.5" />
      <path d="M12 12v5" />
    </>
  ),
  book: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="2" />
      <circle cx="12" cy="11" r="3.2" />
      <path d="M5 11h3.8M15.2 11H19" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M14.8 8.8c-.6-.8-1.6-1.3-2.8-1.3-1.6 0-2.8.9-2.8 2.2 0 3.1 5.8 1.6 5.8 4.6 0 1.3-1.3 2.2-3 2.2-1.3 0-2.4-.5-3-1.4M12 5.8v1.7M12 16.5v1.7" />
    </>
  ),
  male: (
    <>
      <circle cx="10" cy="14" r="5.5" />
      <path d="M14 10l6-6m-5 0h5v5" />
    </>
  ),
  female: (
    <>
      <circle cx="12" cy="9" r="5.5" />
      <path d="M12 14.5v6.5M9 18h6" />
    </>
  ),
  pointer: (
    <path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1-6 6h-.8a6 6 0 0 1-4.6-2.2L4 15.5a1.6 1.6 0 0 1 2.4-2.1L9 15.5" />
  ),
  download: <path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14" />,
  'chevron-down': <path d="M6.5 9.5L12 15l5.5-5.5" />,
  'chevron-left': <path d="M14.5 5.5L8 12l6.5 6.5" />,
  'chevron-right': <path d="M9.5 5.5L16 12l-6.5 6.5" />,
  'arrow-right': <path d="M4.5 12h15m-5.5-5.5L19.5 12 14 17.5" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
}

export function Icon({
  name,
  size = 16,
  className = '',
  strokeWidth = 2,
  title,
}: {
  name: IconName
  size?: number
  className?: string
  strokeWidth?: number
  title?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title && <title>{title}</title>}
      {PATHS[name]}
    </svg>
  )
}
