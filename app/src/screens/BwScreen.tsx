import { useMemo } from 'react'
import type { MonResult } from '../bindings/MonResult'
import { Sprite } from '../components/Sprite'
import { Alert, Button, Panel, Spinner, Stat } from '../components/ui'
import { GameEmblem } from '../components/GameEmblem'
import { Icon } from '../components/Icon'
import { gameGradient, gameInfo } from '../lib/games'
import { monLabel } from '../lib/ui'
import type { AppState } from '../state'

export function BwScreen({ app, onNext }: { app: AppState; onNext: () => void }) {
  const boxes = app.inventory?.bwBoxes ?? []
  const bw = app.inventory?.bwSave
  const sim = app.simulation
  const slots = bw?.boxSlotCount ?? 30

  const incoming = useMemo(() => {
    const map = new Map<string, MonResult>()
    for (const m of sim?.mons ?? [])
      if (m.status === 'ok' && m.target) map.set(`${m.target.box}:${m.target.slot}`, m)
    return map
  }, [sim])

  const freeFrom = (start: number) =>
    boxes.filter((b) => b.box >= start).reduce((n, b) => n + (slots - b.occupied.length), 0)
  const free = freeFrom(app.startBox)
  const wanted = app.selected.size
  const toPlace = sim?.summary?.transferred ?? null
  const missing = sim?.summary?.missing ?? Math.max(0, wanted - free)

  if (!bw) return <p className="p-10 text-ink-300">Ajoute d'abord la save Noir/Blanc.</p>
  const g = gameInfo(bw.game)

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 p-6">
      <div className="flex flex-wrap items-end gap-3">
        <div
          className="flex items-center gap-3 rounded-xl py-1.5 pr-5 pl-1.5"
          style={{ background: gameGradient(g, 110), color: g.fg }}
        >
          <GameEmblem game={bw.game} size={52} />
          <div>
            <div className="text-lg leading-tight font-bold">{bw.gameName}</div>
            <div className="text-[12px] opacity-80">{bw.trainerName}</div>
          </div>
        </div>
        <Stat label={`Places libres dès la boîte ${app.startBox}`} value={free} tone="var(--color-accent)" />
        <Stat label="Pokémon sélectionnés" value={wanted} />
        <Stat
          label="À placer (simulation)"
          value={toPlace ?? '—'}
          tone={toPlace !== null ? 'var(--color-ok)' : undefined}
        />
        <label className="flex flex-col gap-1">
          <span className="text-[11px] tracking-wide text-ink-300 uppercase">Boîte de départ</span>
          <select
            className="field w-56"
            value={app.startBox}
            onChange={(e) => app.setStartBox(Number(e.target.value))}
          >
            {boxes.map((b) => (
              <option key={b.box} value={b.box}>
                {b.box}. {b.name} ({slots - b.occupied.length} libres)
              </option>
            ))}
          </select>
        </label>
        <div className="ml-auto flex gap-3">
          <Button onClick={() => void app.simulate()} disabled={!!app.busy || wanted === 0}>
            {app.busy?.startsWith('Simulation') ? <Spinner /> : null}
            {sim ? 'Relancer la simulation' : 'Simuler le placement'}
          </Button>
          <Button variant="primary" onClick={onNext} disabled={wanted === 0}>
            Transfert <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        </div>
      </div>

      {missing > 0 && (
        <Alert tone="bad">
          <strong>Pas assez de place :</strong> il manque {missing} emplacement(s) à partir de la boîte{' '}
          {app.startBox}. Choisis une boîte de départ plus tôt, libère de la place dans le jeu, ou sélectionne
          moins de Pokémon.
        </Alert>
      )}
      {!sim && wanted > 0 && (
        <Alert tone="info">
          Lance la simulation pour voir où chaque Pokémon atterrira (en surbrillance).
        </Alert>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(300px,1fr))] content-start gap-4 overflow-auto pr-2">
        {boxes.map((b) => {
          const occupied = new Map(b.occupied.map((o) => [o.slot, o]))
          const before = b.box < app.startBox
          return (
            <Panel key={b.box} className={`p-3 ${before ? 'opacity-50' : ''}`}>
              <header className="mb-2 flex justify-between px-1 text-[13px]">
                <span className="font-semibold">
                  {b.box}. {b.name}
                </span>
                <span className="text-ink-300">{slots - b.occupied.length} libres</span>
              </header>
              <div className="box-bg grid grid-cols-6 gap-1 rounded-lg p-1">
                {Array.from({ length: slots }, (_, i) => {
                  const o = occupied.get(i + 1)
                  const n = incoming.get(`${b.box}:${i + 1}`)
                  if (o) {
                    return (
                      <div
                        key={i}
                        title={`Déjà présent : ${o.speciesName} N.${o.level}`}
                        className="flex aspect-square items-center justify-center overflow-hidden rounded bg-ink-700/60"
                      >
                        <Sprite species={o.species} shiny={o.isShiny} name={o.speciesName} size={36} dim />
                      </div>
                    )
                  }
                  if (n) {
                    return (
                      <div
                        key={i}
                        title={`Nouveau : ${monLabel(n)} (${n.id})`}
                        className="glow flex aspect-square items-center justify-center overflow-hidden rounded border border-accent bg-accent/20"
                      >
                        <Sprite
                          species={n.info.species}
                          shiny={n.info.isShiny}
                          name={n.info.speciesName}
                          size={36}
                        />
                      </div>
                    )
                  }
                  return <div key={i} className="aspect-square rounded bg-ink-950/40" />
                })}
              </div>
            </Panel>
          )
        })}
      </div>
    </div>
  )
}
