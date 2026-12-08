import { useEffect, useMemo } from 'react'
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

  // Fournées de 30 : seules les boîtes entièrement vides (et débloquées) reçoivent des Pokémon.
  const tp = sim?.transporterPlan ?? null
  const unlocked = tp?.unlockedBoxes ?? boxes.length
  const skipped = new Set(tp?.skippedBoxes ?? [])
  const batchName = new Map((tp?.passes ?? []).map((p) => [p.box, p.boxName]))
  const free =
    sim?.summary?.freeSlotsBefore ??
    boxes.filter((b) => b.box >= app.startBox && b.occupied.length === 0).length * slots
  const wanted = app.selected.size
  const toPlace = sim?.summary?.transferred ?? null
  const missing = sim?.summary?.missing ?? Math.max(0, wanted - free)

  // Simulation relancée d'elle-même dès qu'elle manque (boîte de départ ou sélection changée) :
  // l'aperçu n'est jamais vide. Lecture seule, rien n'est écrit. Pas de relance en boucle sur une erreur.
  const { simulate, busy, error } = app
  useEffect(() => {
    if (bw && !sim && !busy && !error && wanted > 0) void simulate()
  }, [bw, sim, busy, error, wanted, simulate])

  if (!bw) return <p className="p-10 text-ink-300">Ajoute d'abord la save Noir/Blanc.</p>
  const g = gameInfo(bw.game)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 pb-0 @6xl:p-6 @6xl:pb-0">
        <div className="flex flex-wrap items-end gap-3 pr-4 pl-1">
          <div
            className="flex items-center gap-3 rounded-xl py-1.5 pr-5 pl-1.5"
            style={{ background: gameGradient(g), color: g.fg }}
          >
            <GameEmblem game={bw.game} size={52} />
            <div>
              <div className="text-lg leading-tight font-bold">{bw.gameName}</div>
              <div className="text-[12px] opacity-80">{bw.trainerName}</div>
            </div>
          </div>
          <Stat
            className="min-w-[150px] flex-1"
            label={`Places libres dès la boîte ${app.startBox}`}
            value={free}
            tone="var(--color-accent)"
          />
          <Stat className="min-w-[150px] flex-1" label="Pokémon sélectionnés" value={wanted} />
          <Stat
            className="min-w-[150px] flex-1"
            label="À placer (simulation)"
            value={toPlace ?? '—'}
            tone={toPlace !== null ? 'var(--color-ok)' : undefined}
          />
          <Stat
            className="min-w-[150px] flex-1"
            label="Passages Poké Transporter"
            value={tp ? tp.passCount : '—'}
            tone={tp ? 'var(--color-accent)' : undefined}
          />
          <label className="flex min-w-[200px] flex-1 flex-col gap-1">
            <span className="text-[12px] text-ink-300">Boîte de départ</span>
            <select
              className="field w-full"
              value={app.startBox}
              onChange={(e) => app.setStartBox(Number(e.target.value))}
            >
              {boxes.map((b) => (
                <option key={b.box} value={b.box}>
                  {b.box}. {b.name} (
                  {b.occupied.length === 0 ? 'vide' : `${b.occupied.length} Pokémon, ignorée`})
                </option>
              ))}
            </select>
          </label>
        </div>

        {missing > 0 && (
          <Alert tone="bad">
            <strong>Pas assez de place :</strong> il manque {missing} emplacement(s) à partir de la boîte{' '}
            {app.startBox}. Seules les boîtes entièrement vides servent (une boîte = un passage Poké
            Transporter) : vide des boîtes dans le jeu, débloque-en d'autres, ou sélectionne moins de Pokémon.
          </Alert>
        )}
        {app.startBox > 1 && (boxes[0]?.occupied.length ?? 0) > 0 && (
          <Alert tone="warn">
            <strong>La boîte 1 contient déjà {boxes[0].occupied.length} Pokémon.</strong> Poké Transporter
            envoie tout le contenu de la boîte 1 : vide-la en jeu avant le premier passage.
          </Alert>
        )}
        {!sim && wanted > 0 && (
          <Alert tone="info">
            Lance la simulation pour voir où chaque Pokémon atterrira (en surbrillance).
          </Alert>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(250px,1fr))] content-start gap-4 overflow-auto p-1 pr-2 pb-4">
          {boxes.map((b) => {
            const occupied = new Map(b.occupied.map((o) => [o.slot, o]))
            const before = b.box < app.startBox
            const locked = b.box > unlocked
            const batch = batchName.get(b.box)
            const ignored = !before && !locked && (skipped.has(b.box) || (!tp && b.occupied.length > 0))
            const tag = batch
              ? { text: `→ « ${batch} »`, cls: 'bg-accent/20 text-accent' }
              : locked
                ? { text: 'Verrouillée', cls: 'bg-ink-700 text-ink-300' }
                : ignored
                  ? { text: 'Occupée, ignorée', cls: 'bg-ink-700 text-ink-300' }
                  : b.box === 1
                    ? { text: 'Boîte Transporter', cls: 'bg-warn/15 text-warn' }
                    : null
            return (
              <Panel
                key={b.box}
                className={`p-3 ${(before && b.box !== 1) || locked || ignored ? 'opacity-50' : ''} ${batch ? 'ring-1 ring-accent/60' : ''}`}
              >
                <header className="mb-2 flex items-center justify-between gap-2 px-1 text-[13px]">
                  <span className="truncate font-semibold">
                    {b.box}. {b.name}
                  </span>
                  {tag ? (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tag.cls}`}
                    >
                      {tag.text}
                    </span>
                  ) : (
                    <span className="shrink-0 text-ink-300">{slots - b.occupied.length} libres</span>
                  )}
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
                          className="flex aspect-square items-center justify-center overflow-hidden rounded border border-accent bg-accent/20"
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

      {/* ---- Barre du bas ---- */}
      <footer className="flex flex-wrap items-center gap-4 border-t border-ink-700 bg-ink-950 px-6 py-3 [@media(max-height:760px)]:py-2">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-accent tabular-nums">{toPlace ?? wanted}</span>
          <span className="text-[13px] text-ink-300">
            {toPlace !== null
              ? `Pokémon placés${tp ? ` en ${tp.passCount} passage${tp.passCount > 1 ? 's' : ''} Poké Transporter` : ''}`
              : 'Pokémon sélectionnés, simulation à lancer'}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => void app.simulate()} disabled={!!app.busy || wanted === 0}>
            {app.busy?.startsWith('Simulation') ? <Spinner /> : null}
            {sim ? 'Relancer la simulation' : 'Simuler le placement'}
          </Button>
          <Button variant="primary" onClick={onNext} disabled={wanted === 0}>
            Transfert <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        </div>
      </footer>
    </div>
  )
}
