/**
 * Logo de l'appli (fait maison) : une cartouche GBA « 3 » qui passe dans une carte DS « 5 ».
 * Même dessin que public/favicon.svg.
 */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="gen3-to-bw">
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3cc07f" />
          <stop offset="0.55" stopColor="#2a9fd6" />
          <stop offset="1" stopColor="#1d2a6b" />
        </linearGradient>
        <linearGradient id="logo-shine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#logo-bg)" />
      <rect width="64" height="64" rx="16" fill="url(#logo-shine)" />
      {/* Cartouche GBA */}
      <g transform="rotate(-10 20 33)">
        <path d="M8 18h24v26a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" fill="#f4f7fb" />
        <rect x="11" y="21" width="18" height="3" rx="1.5" fill="#c9d3e3" />
        <text
          x="20"
          y="42"
          textAnchor="middle"
          fontSize="17"
          fontWeight="900"
          fill="#2fa36b"
          fontFamily="ui-sans-serif, -apple-system, sans-serif"
        >
          3
        </text>
      </g>
      {/* Flèche */}
      <path d="M27 12c8-4 16-3 21 2" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M45 9.5l4 5-6 1.5"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Carte DS */}
      <g transform="rotate(8 44 38)">
        <path
          d="M33 23h20a3 3 0 0 1 3 3v24h-23z"
          fill="#0f1522"
          stroke="#fff"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M35 50v3h3v-3m2 0v3h3v-3m2 0v3h3v-3m2 0v3h3v-3" fill="#f2c14e" />
        <text
          x="44.5"
          y="44"
          textAnchor="middle"
          fontSize="17"
          fontWeight="900"
          fill="#fff"
          fontFamily="ui-sans-serif, -apple-system, sans-serif"
        >
          5
        </text>
      </g>
      {/* Étincelle */}
      <path d="M55 46l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2z" fill="#fff" />
    </svg>
  )
}
