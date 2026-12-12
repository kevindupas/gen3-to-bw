import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../api'
import type { SaveSummary } from '../bindings/SaveSummary'
import { useLang, useT } from '../i18n'
import { pad5 } from '../lib/ui'
import { GameCart } from './Cartridges'
import { Icon } from './Icon'
import { Chip, Tile, TrainerAvatar } from './SaveCard'
import { Alert, Spinner } from './ui'

const fileName = (p: string) => p.split(/[\\/]/).pop() ?? p

/** Card of a save given in a zone: game, Trainer, Pokémon, and the details on demand. Read only. */
export function SaveInfo({
  path,
  defaultOpen = false,
  grow = true,
  onLoaded,
}: {
  path: string
  /** Details shown from the start. */
  defaultOpen?: boolean
  /** Takes the height of its zone (otherwise only its own). */
  grow?: boolean
  /** Called with the card once read (the generation of the save, for instance). */
  onLoaded?: (save: SaveSummary) => void
}) {
  const t = useT()
  const lang = useLang()
  const [info, setInfo] = useState<
    { path: string; save: SaveSummary } | { path: string; error: unknown } | null
  >(null)
  const [open, setOpen] = useState(defaultOpen)
  const loaded = useRef(onLoaded)
  useEffect(() => {
    loaded.current = onLoaded
  }, [onLoaded])

  useEffect(() => {
    let live = true
    api
      .saveInfo(path, lang)
      .then((d) => {
        if (!live) return
        setInfo({ path, save: d.save })
        loaded.current?.(d.save)
      })
      .catch((e: unknown) => live && setInfo({ path, error: e }))
    return () => {
      live = false
    }
  }, [path, lang])

  const box = `flex ${grow ? 'min-h-[200px] flex-1' : 'h-fit w-full'} flex-col rounded-xl border-2 border-ok/50 bg-ink-900`
  if (!info || info.path !== path)
    return (
      <div className={`${box} items-center justify-center gap-2 text-[14px] text-ink-300`}>
        <Spinner /> {t.card.loadingLong}
      </div>
    )
  if ('error' in info)
    return (
      <div className={`${box} justify-center gap-2 border-bad/50 p-4`}>
        <span className="truncate font-mono text-[12px] text-ink-300" title={path}>
          {fileName(path)}
        </span>
        <Alert tone="bad">{errorMessage(info.error, t)}</Alert>
      </div>
    )

  const s = info.save
  // Badges are only read from the Gen 3 and Gen 5 saves.
  const badges = s.kind === 'gen3' || s.kind === 'gen5'
  return (
    <div className={`${box} @container`}>
      <div className="flex items-center gap-4 px-4 py-3.5">
        <svg
          viewBox="-60 -45 120 90"
          className="h-[64px] w-auto shrink-0 overflow-visible"
          aria-hidden="true"
        >
          <g style={{ transform: 'scale(0.8)' }}>
            <GameCart game={s.game} />
          </g>
        </svg>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[18px] font-semibold">{s.gameName}</div>
          <div className="truncate text-[13px] text-ink-200">
            {s.trainerName || '—'} · {pad5(s.tid)} · {t.common.pokemon(s.pokemonCount)}
          </div>
          <div className="truncate font-mono text-[11px] text-ink-300" title={path}>
            {fileName(path)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-ink-800 px-3 text-[13px] font-medium text-ink-200 transition hover:bg-ink-700"
        >
          {open ? t.card.hide : t.card.details}
          <Icon name="chevron-down" size={15} className={`transition ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && (
        <div className="space-y-3 border-t border-ink-700 p-4">
          <div className="flex items-center gap-4">
            <TrainerAvatar gender={s.trainerGender} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-lg font-bold">{s.trainerName || '—'}</div>
              <div className="font-mono text-[12px] text-ink-300">{t.card.ids(pad5(s.tid), pad5(s.sid))}</div>
            </div>
            <Chip icon="globe">{s.language}</Chip>
          </div>
          <div className="grid grid-cols-2 gap-2.5 @[560px]:grid-cols-4">
            {badges && (
              <Tile icon="medal" label={t.card.badges} value={`${s.badges}/8`}>
                <div className="flex gap-[3px] pl-0.5">
                  {Array.from({ length: 8 }, (_, i) => (
                    <span
                      key={i}
                      className={`h-2 w-2 rotate-45 rounded-[2px] ${i < s.badges ? 'bg-warn' : 'bg-ink-700'}`}
                    />
                  ))}
                </div>
              </Tile>
            )}
            <Tile
              icon="book"
              label={t.card.pokedex}
              value={
                <>
                  {s.dexCaught}
                  <span className="text-[12px] font-medium text-ink-300"> / {s.dexMax}</span>
                </>
              }
            >
              <div className="h-1.5 overflow-hidden rounded-full bg-ink-700" title={t.card.seen(s.dexSeen)}>
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${s.dexMax ? (100 * s.dexCaught) / s.dexMax : 0}%` }}
                />
              </div>
            </Tile>
            <Tile icon="coin" label={t.card.money} value={t.card.moneyValue(s.money)}>
              <span className="text-[11px] text-ink-300">{t.card.moneyUnit}</span>
            </Tile>
            <Tile icon="clock" label={t.card.playTime} value={s.playTime}>
              <span className="text-[11px] text-ink-300">{t.card.playTimeUnit}</span>
            </Tile>
            {!badges && (
              <Tile icon="pokeball" label={t.card.contents} value={t.common.pokemon(s.pokemonCount)}>
                <span className="text-[11px] text-ink-300">{t.card.boxes(s.boxCount)}</span>
              </Tile>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
