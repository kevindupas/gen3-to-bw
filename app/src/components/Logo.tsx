/**
 * App logo (home-made): a ball hopping from the Gen 3 pad to the Black & White one.
 * Same drawing as public/favicon.svg and src-tauri/icons/app-icon.svg.
 */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="PokeHop">
      <rect width="64" height="64" rx="16" fill="#2a8fd0" />
      {/* Hop trail */}
      <path d="M15 46C16 33 20 26 28 22" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" />
      {/* Take-off pad (Gen 3) and landing pad (Black & White) */}
      <rect x="5" y="50" width="21" height="7" rx="3.5" fill="#4ade80" />
      <path d="M48.5 50h-7a3.5 3.5 0 0 0 0 7h7z" fill="#0f1522" />
      <path d="M48.5 50h7a3.5 3.5 0 0 1 0 7h-7z" fill="#f4f7fb" />
      {/* Ball */}
      <g transform="translate(39 26) rotate(18) scale(1.1)">
        <circle r="16" fill="#0f1522" />
        <path d="M-13.4-1.6a13.5 13.5 0 0 1 26.8 0z" fill="#ef4a5a" />
        <path d="M-13.4 1.6a13.5 13.5 0 0 0 26.8 0z" fill="#f4f7fb" />
        <path
          d="M-9.2-5.6a10.6 10.6 0 0 1 5.4-4.6"
          fill="none"
          stroke="#fff"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.85"
        />
        <circle r="5.6" fill="#0f1522" />
        <circle r="3.2" fill="#f4f7fb" />
      </g>
    </svg>
  )
}
