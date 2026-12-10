import { useEffect, useMemo } from 'react'
import type { MonResult } from '../bindings/MonResult'
import { EggBadge, Sprite } from '../components/Sprite'
import { Alert, Button, Panel, Rich, Spinner, Toggle } from '../components/ui'
import { GameEmblem } from '../components/GameEmblem'
import { Icon } from '../components/Icon'
import { formatNumber, useT, type Dict } from '../i18n'
import { gameGradient, gameInfo } from '../lib/games'
import { monLabel } from '../lib/ui'
import type { AppState } from '../state'

export function BwScreen({ app, onNext }: { app: AppState; onNext: () => void }) {
  const t = useT()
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

  // Batches of 30: only completely empty (and unlocked) boxes get Pokémon.
  const tp = sim?.transporterPlan ?? null
  const unlocked = tp?.unlockedBoxes ?? boxes.length
  const skipped = new Set(tp?.skippedBoxes ?? [])
  const batchName = new Map(
    (tp?.passes ?? []).map((p) => [
      p.box,
      tp?.keepBoxNames ? t.bw.receives : `→ ${t.common.quote(p.boxName)}`,
    ]),
  )
  const free =
    sim?.summary?.freeSlotsBefore ??
    boxes.filter((b) => b.box >= app.startBox && b.occupied.length === 0).length * slots
  const wanted = app.selected.size
  const toPlace = sim?.summary?.transferred ?? null
  const missing = sim?.summary?.missing ?? Math.max(0, wanted - free)

  // The simulation runs again on its own as soon as it is missing (start box or selection changed): the
  // preview is never empty. Read-only, nothing is written. No endless retry after an error.
  const { simulate, busy, error } = app
  // There are only two starts: box 1 or box 2.
  const { startBox, setStartBox } = app
  useEffect(() => {
    if (startBox > 2) setStartBox(2)
  }, [startBox, setStartBox])
  useEffect(() => {
    if (bw && !sim && !busy && error == null && wanted > 0) void simulate()
  }, [bw, sim, busy, error, wanted, simulate])

  if (!bw) return <p className="p-10 text-ink-300">{t.bw.addSave}</p>
  const g = gameInfo(bw.game)
  const box1Count = boxes[0]?.occupied.length ?? 0
  const movedTo = tp?.box1MovedTo ?? null

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 pb-0 @6xl:p-6 @6xl:pb-0">
        {/* ---- In plain words: where the Pokémon go ---- */}
        <div className="mr-4 ml-1 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-ink-700 bg-ink-900 p-4">
          <div
            className="flex items-center gap-3 rounded-xl py-1.5 pr-5 pl-1.5"
            style={{ background: gameGradient(g), color: g.fg }}
          >
            <GameEmblem game={bw.game} size={48} />
            <div>
              <div className="text-lg leading-tight font-bold">{bw.gameName}</div>
              <div className="text-[12px] opacity-80">{bw.trainerName}</div>
            </div>
          </div>
          <div className="min-w-[280px] flex-1 space-y-1">
            <p className="text-[15px] text-ink-100">
              {wanted === 0 ? (
                t.bw.noneTicked
              ) : tp && toPlace !== null ? (
                <Rich
                  bold="text-accent"
                  text={t.bw.placed(
                    toPlace,
                    tp.passCount,
                    boxRange(
                      tp.passes.map((p) => p.box),
                      t,
                    ),
                  )}
                />
              ) : (
                t.bw.computing
              )}
            </p>
            <p className="text-[13px] text-ink-300">
              {movedTo ? t.bw.box1Moves(box1Count, movedTo) : t.bw.nothingMoves(bw.gameName)}
            </p>
          </div>
          <div className="flex max-w-[340px] flex-col gap-3">
            <label className="flex cursor-pointer items-start gap-3">
              <span className="mt-0.5">
                <Toggle
                  checked={app.startBox === 1}
                  disabled={!!app.busy}
                  onChange={(on) => app.setStartBox(on ? 1 : 2)}
                />
              </span>
              <span>
                <span className="block text-[14px] font-medium">
                  {box1Count > 0 ? t.bw.freeBox1 : t.bw.startInBox1}
                </span>
                <span className="block text-[12px] text-ink-300">
                  {box1Count > 0
                    ? movedTo
                      ? t.bw.freeBox1Moved(box1Count, movedTo)
                      : t.bw.freeBox1Hint(box1Count)
                    : t.bw.startInBox1Hint}
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3">
              <span className="mt-0.5">
                <Toggle checked={app.keepBoxNames} disabled={!!app.busy} onChange={app.setKeepBoxNames} />
              </span>
              <span>
                <span className="block text-[14px] font-medium">{t.bw.keepNames}</span>
                <span className="block text-[12px] text-ink-300">
                  {app.keepBoxNames ? t.bw.keepNamesOn : t.bw.keepNamesOff}
                </span>
              </span>
            </label>
          </div>
        </div>

        {missing > 0 && (
          <Alert tone="bad">
            <Rich text={t.bw.notEnough(missing)} />
          </Alert>
        )}
        <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(250px,1fr))] content-start gap-4 overflow-auto p-1 pr-2 pb-4">
          {boxes.map((b) => {
            // Preview after writing: the contents of box 1 are shown in their new box.
            const content = movedTo
              ? b.box === 1
                ? []
                : b.box === movedTo
                  ? boxes[0].occupied
                  : b.occupied
              : b.occupied
            const occupied = new Map(content.map((o) => [o.slot, o]))
            const before = b.box < app.startBox
            const locked = b.box > unlocked
            const batch = batchName.get(b.box)
            const ignored = !before && !locked && (skipped.has(b.box) || (!tp && b.occupied.length > 0))
            const tag = batch
              ? { text: batch, cls: 'bg-accent/20 text-accent' }
              : b.box === movedTo
                ? { text: t.bw.oldBox1, cls: 'bg-ok/15 text-ok' }
                : locked
                  ? { text: t.bw.locked, cls: 'bg-ink-700 text-ink-300' }
                  : ignored
                    ? { text: t.bw.occupied, cls: 'bg-ink-700 text-ink-300' }
                    : b.box === 1
                      ? b.occupied.length > 0
                        ? { text: t.bw.occupied, cls: 'bg-ink-700 text-ink-300' }
                        : null
                      : null
            return (
              <Panel
                key={b.box}
                className={`p-3 ${(before && b.box !== 1) || locked || ignored ? 'opacity-50' : ''} ${batch ? 'ring-1 ring-accent/60' : ''}`}
              >
                <header className="mb-2 flex items-center justify-between gap-2 px-1 text-[13px]">
                  <span className="truncate font-semibold">
                    {b.box}. {b.box === movedTo && !tp?.keepBoxNames ? boxes[0].name : b.name}
                  </span>
                  {tag ? (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tag.cls}`}
                    >
                      {tag.text}
                    </span>
                  ) : (
                    <span className="shrink-0 text-ink-300">{t.bw.free(slots - content.length)}</span>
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
                          title={t.bw.present(
                            o.isEgg
                              ? t.common.eggOf(o.speciesName)
                              : `${o.speciesName} ${t.common.lv(o.level)}`,
                          )}
                          className="relative flex aspect-square items-center justify-center overflow-hidden rounded bg-ink-700/60"
                        >
                          <Sprite species={o.species} shiny={o.isShiny} name={o.speciesName} size={36} dim />
                          {o.isEgg && <EggBadge size={15} />}
                        </div>
                      )
                    }
                    if (n) {
                      return (
                        <div
                          key={i}
                          title={t.bw.incoming(`${monLabel(n, t)} (${n.id})`)}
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

      {/* ---- Bottom bar ---- */}
      <footer className="flex flex-wrap items-center gap-4 border-t border-ink-700 bg-ink-950 px-6 py-3 [@media(max-height:760px)]:py-2">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-accent tabular-nums">
            {formatNumber(toPlace ?? wanted)}
          </span>
          <span className="text-[13px] text-ink-300">
            {toPlace !== null ? t.bw.placedCount(tp ? tp.passCount : null) : t.bw.toSimulate}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => void app.simulate()} disabled={!!app.busy || wanted === 0}>
            {app.busy === 'simulating' ? <Spinner /> : null}
            {sim ? t.bw.again : t.bw.simulate}
          </Button>
          <Button variant="primary" onClick={onNext} disabled={wanted === 0}>
            {t.bw.transfer} <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        </div>
      </footer>
    </div>
  )
}

/** "box 2", "boxes 2 to 9" or "boxes 2, 3 and 5". */
function boxRange(list: number[], t: Dict): string {
  const b = [...list].sort((x, y) => x - y)
  const last = b[b.length - 1]
  if (b.length === 0) return t.bw.boxesNone
  if (b.length === 1) return t.bw.boxesOne(b[0])
  if (b.every((n, i) => i === 0 || n === b[i - 1] + 1)) return t.bw.boxesRange(b[0], last)
  return t.bw.boxesList(b.slice(0, -1), last)
}
