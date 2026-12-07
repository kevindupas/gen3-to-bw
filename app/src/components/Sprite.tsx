import { useContext, useEffect, useState } from 'react'
import { api } from '../api'
import { SpritesContext } from '../lib/settings'
import { pad3 } from '../lib/ui'

const cache = new Map<string, Promise<string | null>>()

function load(species: number, shiny: boolean): Promise<string | null> {
  const key = `${species}-${shiny}`
  let p = cache.get(key)
  if (!p) {
    p = api.sprite(species, shiny).catch(() => null)
    cache.set(key, p)
  }
  return p
}

type Props = { species: number; shiny?: boolean; name: string; size?: number; dim?: boolean }

/** Sprite Noir/Blanc si activé et disponible, sinon numéro de Pokédex + nom. */
export function Sprite({ species, shiny = false, name, size = 56, dim = false }: Props) {
  const enabled = useContext(SpritesContext)
  const [src, setSrc] = useState<{ key: string; url: string | null } | null>(null)
  const key = `${species}-${shiny}`

  useEffect(() => {
    if (!enabled) return
    let live = true
    load(species, shiny).then((url) => live && setSrc({ key, url }))
    return () => {
      live = false
    }
  }, [enabled, species, shiny, key])

  const url = enabled && src?.key === key ? src.url : null
  if (url) {
    return (
      <img
        src={url}
        alt={name}
        width={size}
        height={size}
        draggable={false}
        className={dim ? 'opacity-40 grayscale' : ''}
        style={{ imageRendering: 'pixelated' }}
      />
    )
  }
  return (
    <div className={`flex flex-col items-center leading-tight ${dim ? 'opacity-50' : ''}`}>
      <span className="font-mono text-[10px] text-ink-300">#{pad3(species)}</span>
      <span className="max-w-full truncate text-[11px] font-medium">{name}</span>
    </div>
  )
}
