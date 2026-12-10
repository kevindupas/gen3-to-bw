import { useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '../api'
import { SpritesContext } from '../lib/settings'
import { pad3 } from '../lib/ui'
import { Icon } from './Icon'

const cache = new Map<string, Promise<string | null>>()

function load(species: number, shiny: boolean, animated: boolean): Promise<string | null> {
  const key = `${species}-${shiny}-${animated}`
  let p = cache.get(key)
  if (!p) {
    p = api.sprite(species, shiny, animated).catch(() => null)
    cache.set(key, p)
  }
  return p
}

type Props = {
  species: number
  shiny?: boolean
  name: string
  size?: number
  dim?: boolean
  /** GIF animé de Noir/Blanc (repli sur le sprite fixe). */
  animated?: boolean
  className?: string
  /** Affiché à la place du sprite s'il n'est pas disponible. */
  fallback?: ReactNode
  /** Remplit son conteneur (la taille suit la case) au lieu d'une taille fixe. */
  fill?: boolean
}

/** Pastille « œuf », en bas à droite d'une case (conteneur en `relative`). */
export function EggBadge({ size = 18 }: { size?: number }) {
  return (
    <span
      className="absolute right-0.5 bottom-0.5 z-10 flex items-center justify-center rounded-full bg-amber-100 text-amber-700"
      style={{ width: size, height: size }}
    >
      <Icon name="egg" size={Math.round(size * 0.75)} strokeWidth={2.6} title="Œuf" />
    </span>
  )
}

/** Sprite Noir/Blanc si activé et disponible, sinon numéro de Pokédex + nom. */
export function Sprite({
  species,
  shiny = false,
  name,
  size = 56,
  dim = false,
  animated = false,
  className = '',
  fallback,
  fill = false,
}: Props) {
  const enabled = useContext(SpritesContext)
  const [src, setSrc] = useState<{ key: string; url: string | null } | null>(null)
  const key = `${species}-${shiny}-${animated}`

  useEffect(() => {
    if (!enabled || species <= 0) return
    let live = true
    const run = async () => {
      let url = await load(species, shiny, animated)
      if (!url && animated) url = await load(species, shiny, false)
      if (live) setSrc({ key, url })
    }
    void run()
    return () => {
      live = false
    }
  }, [enabled, species, shiny, animated, key])

  const url = enabled && src?.key === key ? src.url : null
  if (url) {
    return (
      <img
        src={url}
        alt={name}
        width={size}
        height={size}
        draggable={false}
        className={`object-contain ${dim ? 'opacity-40 grayscale' : ''} ${className}`}
        style={{
          imageRendering: 'pixelated',
          width: fill ? '100%' : size,
          height: fill ? '100%' : size,
        }}
      />
    )
  }
  if (fallback !== undefined) return <>{fallback}</>
  return (
    <div
      className={`flex flex-col items-center justify-center leading-tight ${dim ? 'opacity-50' : ''} ${className}`}
      style={{ width: size, height: size }}
    >
      <span
        className="flex items-center justify-center rounded-full border-2 border-ink-500 bg-ink-800 font-mono text-ink-200"
        style={{ width: size * 0.6, height: size * 0.6, fontSize: Math.max(9, size * 0.17) }}
      >
        {pad3(species)}
      </span>
      {size >= 48 && <span className="mt-0.5 max-w-full truncate text-[10px] text-ink-300">{name}</span>}
    </div>
  )
}
