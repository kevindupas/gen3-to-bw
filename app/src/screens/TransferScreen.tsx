import { save } from '@tauri-apps/plugin-dialog'
import { useMemo, useState, type ReactNode } from 'react'
import { api, errorMessage } from '../api'
import type { ConsoleOrigin } from '../bindings/ConsoleOrigin'
import type { ConsoleUpload } from '../bindings/ConsoleUpload'
import type { MonResult } from '../bindings/MonResult'
import type { ReportDocument } from '../bindings/ReportDocument'
import type { SaveSummary } from '../bindings/SaveSummary'
import type { TransporterPlan } from '../bindings/TransporterPlan'
import { GameEmblem } from '../components/GameEmblem'
import { Icon, type IconName } from '../components/Icon'
import { EggBadge, Sprite } from '../components/Sprite'
import { Alert, Button, Modal, Rich, Spinner } from '../components/ui'
import { formatNumber, getT, useT, type Dict } from '../i18n'
import { gameInfo } from '../lib/games'
import { fileName, monLabel } from '../lib/ui'
import { playSound, unlockSound } from '../lib/sound'
import type { AppState } from '../state'

export function TransferScreen({ app }: { app: AppState }) {
  const t = useT()
  const sim = app.simulation
  const [output, setOutput] = useState<string | null>(null)
  /** Built when rendered, so that it follows the language. */
  const [note, setNote] = useState<{ text: (t: Dict) => string } | null>(null)

  if (app.result?.apply)
    return (
      <DoneScreen
        doc={app.result}
        gen3={app.inventory?.gen3Saves ?? []}
        notify={app.notify}
        origin={
          app.plugin3ds && app.bwConsole && app.bwConsole.path === app.saves.bw ? app.bwConsole.origin : null
        }
      />
    )

  const bw = app.inventory?.bwSave ?? null
  const gen3 = app.inventory?.gen3Saves ?? []
  const s = sim?.summary ?? null
  const blocking = !!s && s.missing > 0
  const nationalDex = sim?.nationalDexUnlocked ?? bw?.nationalDex ?? null
  const simulating = app.busy === 'simulating'
  const count = s?.transferred ?? app.selected.size
  const tp = sim?.transporterPlan ?? null
  const bwName = bw?.gameName ?? t.common.blackWhite
  const box1 = tp?.box1Occupied ?? app.inventory?.bwBoxes?.[0]?.occupied.length ?? 0
  const movedTo = tp?.box1MovedTo ?? null

  const chooseOutput = async () => {
    if (!app.saves.bw) return
    try {
      const suggested = await api.defaultOutputPath(app.saves.bw)
      const picked = await save({
        title: t.transfer.saveTitle,
        defaultPath: suggested,
        filters: [{ name: t.transfer.fileFilter, extensions: ['sav'] }],
      })
      if (!picked) return
      if (picked === app.saves.bw) {
        setNote({ text: (t) => t.transfer.isOriginal })
        return
      }
      setNote(null)
      setOutput(picked)
    } catch (e) {
      setNote({ text: (t) => errorMessage(e, t) })
    }
  }

  return (
    <div className="h-full overflow-auto">
      <div className="space-y-5 p-4 @4xl:p-6">
        <Hero gen3={gen3} bw={bw} count={count} simulated={!!s} />

        <div className="grid grid-cols-1 items-start gap-5 @5xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* ---- Checks before writing ---- */}
          <aside className="space-y-4 @5xl:sticky @5xl:top-6 @5xl:order-2">
            <Card>
              <h3 className="mb-3 text-[13px] font-semibold text-ink-200">{t.transfer.heading(bwName)}</h3>
              <ul className="space-y-2.5">
                <Check
                  state={s ? 'ok' : 'todo'}
                  title={s ? t.transfer.ready : t.transfer.toSimulate}
                  text={s ? t.transfer.readyText(s.transferred) : t.transfer.toSimulateText}
                />
                <Check
                  state={!s ? 'todo' : blocking ? 'bad' : 'ok'}
                  title={blocking ? t.transfer.noRoom : t.transfer.room}
                  text={
                    !s
                      ? t.transfer.roomLater
                      : blocking
                        ? t.transfer.roomMissing(s.missing)
                        : movedTo
                          ? t.transfer.roomBox1(box1, movedTo)
                          : t.transfer.roomOk(bwName)
                  }
                />
                <Check state="ok" title={t.transfer.safe} text={t.transfer.safeText} />
              </ul>
            </Card>

            <div className="space-y-2.5">
              <Button
                variant="secondary"
                className="min-h-[44px] w-full text-[14px]"
                onClick={() => void app.simulate()}
                disabled={!!app.busy || app.selected.size === 0}
              >
                {simulating ? <Spinner /> : <Icon name={s ? 'refresh' : 'play'} size={16} />}
                {s ? t.transfer.again : t.transfer.start}
              </Button>
              <button
                type="button"
                onClick={() => void chooseOutput()}
                disabled={!s || blocking || !!app.busy}
                className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg bg-accent text-[14px] font-semibold text-ink-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Icon name="sd" size={18} strokeWidth={2.2} />
                {t.transfer.write}
              </button>
              {!s && <p className="px-1 text-center text-[12px] text-ink-300">{t.transfer.simulateFirst}</p>}
            </div>
            {note && <Alert tone="warn">{note.text(t)}</Alert>}

            <Card>
              <h3 className="text-[13px] font-semibold text-ink-200">{t.transfer.nextHeading}</h3>
              <p className="mt-1 text-[12px] leading-snug text-ink-300">{t.transfer.nextText(bwName)}</p>
              <ul className="mt-3 space-y-3">
                <Check
                  state={tp?.passes[0]?.box === 1 || box1 === 0 ? 'ok' : 'warn'}
                  title={t.transfer.box1}
                  text={
                    tp?.passes[0]?.box === 1
                      ? t.transfer.box1Ready
                      : box1 > 0
                        ? t.transfer.box1Used(box1)
                        : t.transfer.box1Empty
                  }
                />
                {nationalDex !== null && nationalDex !== undefined && (
                  <Check
                    state={nationalDex ? 'ok' : 'warn'}
                    title={t.transfer.nationalDex}
                    text={nationalDex ? t.transfer.nationalDexOk : t.transfer.nationalDexMissing}
                  />
                )}
              </ul>
            </Card>
          </aside>

          {/* ---- Results ---- */}
          <main className="min-w-0 space-y-5 @5xl:order-1">
            {!s || !sim ? (
              <EmptyState busy={simulating} count={app.selected.size} />
            ) : (
              <Results sim={sim} gen3={gen3} />
            )}
          </main>
        </div>
      </div>

      {output && sim && s && (
        <ConfirmWrite
          output={output}
          sim={sim}
          gen3={gen3}
          bw={bw}
          busy={!!app.busy}
          onCancel={() => setOutput(null)}
          onConfirm={async () => {
            const doc = await app.write(output)
            if (doc) setOutput(null)
          }}
        />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Hero({
  gen3,
  bw,
  count,
  simulated,
}: {
  gen3: SaveSummary[]
  bw: SaveSummary | null
  count: number
  simulated: boolean
}) {
  const t = useT()
  const src = gameInfo(gen3[0]?.game ?? 'E')
  return (
    <section className="relative rounded-xl border border-ink-700 bg-ink-900 px-6 py-5">
      <div className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 @4xl:gap-8">
        {/* Gen 3 saves */}
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex shrink-0 -space-x-6">
            {gen3.slice(0, 4).map((g, i) => (
              <div key={g.id} style={{ zIndex: 10 - i }}>
                <GameEmblem game={g.game} size={72} />
              </div>
            ))}
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-ink-200">{t.transfer.from(gen3.length)}</div>
            <div className="truncate text-xl font-bold">{gen3.map((g) => g.gameName).join(' · ')}</div>
            <div className="truncate text-[13px] text-ink-300">
              {[...new Set(gen3.map((g) => g.trainerName))].join(', ')}
            </div>
          </div>
        </div>

        {/* Journey */}
        <div className="flex w-[min(340px,30cqw)] flex-col items-center">
          <div className="text-[36px] leading-none font-bold text-ink-100 tabular-nums">
            {formatNumber(count)}
          </div>
          <div className="mt-1 text-[13px] text-ink-300">
            {simulated ? t.transfer.readyToGo : t.transfer.selected}
          </div>
          <div className="relative mt-4 w-full">
            <div className="h-px w-full bg-ink-600" />
            <div className="absolute inset-x-0 -top-[9px] flex justify-between">
              <Stop label={t.transfer.gen3} color={src.from} />
              <Stop label={t.transfer.gen4} sub={t.transfer.palPark} color="#8aa0c8" />
              <Stop label={t.transfer.gen5} sub={t.transfer.pokeTransfer} color="#4fc3f7" />
            </div>
          </div>
          <div className="mt-8 text-center text-[11px] text-ink-300">{t.transfer.official}</div>
        </div>

        {/* Black/White save */}
        <div className="flex min-w-0 items-center justify-end gap-4 text-right">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-ink-200">{t.transfer.to}</div>
            <div className="truncate text-xl font-bold">{bw?.gameName ?? t.common.blackWhite}</div>
            <div className="truncate text-[13px] text-ink-300">{bw?.trainerName}</div>
          </div>
          <GameEmblem game={bw?.game ?? 'B'} size={72} />
        </div>
      </div>
    </section>
  )
}

function Stop({ label, sub, color }: { label: string; sub?: string; color: string }) {
  return (
    <div className="flex w-0 flex-col items-center first:items-start last:items-end">
      <span
        className="flex h-[21px] min-w-[34px] items-center justify-center rounded-full px-2 text-[11px] font-bold whitespace-nowrap text-ink-950 shadow"
        style={{ background: color }}
      >
        {label}
      </span>
      {sub && <span className="mt-1 text-[10px] whitespace-nowrap text-ink-300">{sub}</span>}
    </div>
  )
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-ink-700 bg-ink-900 p-5 ${className}`}>{children}</section>
  )
}

function Check({
  state,
  title,
  text,
}: {
  state: 'ok' | 'todo' | 'bad' | 'warn'
  title: string
  text: string
}) {
  const style = {
    ok: 'bg-ok/15 text-ok ring-ok/40',
    bad: 'bg-bad/15 text-bad ring-bad/40',
    warn: 'bg-warn/15 text-warn ring-warn/40',
    todo: 'bg-ink-800 text-ink-300 ring-ink-600',
  }[state]
  const icon: IconName = { ok: 'check', bad: 'x', warn: 'warning', todo: 'hourglass' }[state] as IconName
  return (
    <li className="flex gap-3">
      <span
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ${style}`}
      >
        <Icon name={icon} size={14} strokeWidth={2.6} />
      </span>
      <div className="min-w-0">
        <div className="text-[13px] font-semibold">{title}</div>
        <div className="text-[12px] leading-snug text-ink-300">{text}</div>
      </div>
    </li>
  )
}

function EmptyState({ busy, count }: { busy: boolean; count: number }) {
  const t = useT()
  return (
    <Card className="flex min-h-[360px] flex-col items-center justify-center text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-accent/10 text-accent ring-1 ring-accent/30">
        {busy ? <Spinner /> : <Icon name="play" size={34} />}
      </div>
      <h3 className="mt-5 text-xl font-bold">{busy ? t.transfer.simulating : t.transfer.readyToSimulate}</h3>
      <p className="mt-2 max-w-md text-[13px] leading-relaxed text-ink-300">{t.transfer.explain(count)}</p>
    </Card>
  )
}

/* ------------------------------------------------------------------ */

function Results({ sim, gen3 }: { sim: ReportDocument; gen3: SaveSummary[] }) {
  const t = useT()
  const s = sim.summary!
  const fixed = sim.mons.filter((m) => m.status === 'ok' && m.fixesApplied.length > 0).length
  const shiny = sim.mons.filter((m) => m.status === 'ok' && m.info.isShiny).length
  // National Pokédex, box 1 and missing room already have their own line on the right: only the warnings
  // of the saves, games to specify (the CLI names its --game option) and locked boxes are shown here.
  const unlocked = sim.transporterPlan?.unlockedBoxes ?? 0
  const boxCount = sim.bwSave?.boxCount ?? 0
  const warnings = [
    ...new Set([
      ...sim.gen3Saves.flatMap((sv) => sv.warnings),
      ...sim.warnings.filter((w) => w.includes('--game')),
      ...(unlocked > 0 && unlocked < boxCount ? [t.results.unlockedBoxes(unlocked, boxCount)] : []),
    ]),
  ]
  const passes = sim.transporterPlan?.passCount ?? 0

  return (
    <>
      <div className="grid grid-cols-2 gap-2 @3xl:grid-cols-3 @7xl:grid-cols-6">
        <Tile
          icon="check"
          label={t.results.toTransfer}
          value={s.transferred}
          color="var(--color-ok)"
          hint={fixed ? t.results.fixedCount(fixed) : undefined}
        />
        <Tile icon="sparkle" label={t.results.shinies} value={shiny} color="#fde047" />
        <Tile icon="x" label={t.results.refused} value={s.refused} color="var(--color-bad)" />
        <Tile icon="swap" label={t.results.duplicates} value={s.duplicates} color="var(--color-dup)" />
        <Tile icon="bag" label={t.results.itemsRemoved} value={s.itemsRemoved} color="var(--color-ink-200)" />
        <Tile
          icon="box"
          label={t.results.boxesFilled}
          value={passes}
          color="#4fc3f7"
          hint={passes ? t.results.perBox : undefined}
        />
      </div>

      {warnings.map((w) => (
        <Alert key={w} tone="warn">
          {w}
        </Alert>
      ))}

      <Card>
        <h3 className="mb-4 text-[13px] font-semibold text-ink-200">{t.results.perSave}</h3>
        <div className="space-y-4">
          {s.perSave.map((c) => {
            const g = gen3.find((x) => x.id === c.saveId)
            const total = Math.max(1, c.ok + c.refused + c.duplicates + c.notSelected)
            const parts = [
              { n: c.ok, color: 'var(--color-ok)', label: t.results.ok },
              { n: c.duplicates, color: 'var(--color-dup)', label: t.results.duplicatesPart },
              { n: c.refused, color: 'var(--color-bad)', label: t.results.refusedPart },
              { n: c.notSelected, color: 'var(--color-ink-600)', label: t.results.notTicked },
            ].filter((p) => p.n > 0)
            return (
              <div key={c.saveId} className="flex items-center gap-4">
                <GameEmblem game={g?.game ?? ''} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-semibold">
                      {g?.gameName ?? c.saveId}{' '}
                      <span className="font-normal text-ink-300">· {g?.trainerName}</span>
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold text-ok tabular-nums">
                      {formatNumber(c.ok)}
                    </span>
                  </div>
                  <div className="mt-2 flex h-2 gap-[2px] overflow-hidden rounded-full">
                    {parts.map((p) => (
                      <div key={p.label} style={{ width: `${(100 * p.n) / total}%`, background: p.color }} />
                    ))}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 text-[11px] text-ink-300">
                    {parts.map((p) => (
                      <span key={p.label} className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
                        {formatNumber(p.n)} {p.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <Placement sim={sim} />
    </>
  )
}

function Tile({
  icon,
  label,
  value,
  color,
  hint,
}: {
  icon: IconName
  label: string
  value: number
  color: string
  hint?: string
}) {
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-900 px-2.5 py-3.5">
      <div className="flex items-center gap-1 text-[13px] font-semibold text-ink-200">
        <span style={{ color }}>
          <Icon name={icon} size={14} strokeWidth={2.4} />
        </span>
        <span className="truncate" title={label}>
          {label}
        </span>
      </div>
      <div className="mt-1.5 text-[26px] leading-none font-bold tabular-nums" style={{ color }}>
        {formatNumber(value)}
      </div>
      <div className="mt-1 h-4 text-[11px] text-ink-300">{hint}</div>
    </div>
  )
}

/** The Black/White boxes that get Pokémon: the ones already there in grey, the new ones in colour. */
function Placement({ sim }: { sim: ReportDocument }) {
  const t = useT()
  const slots = sim.bwSave?.boxSlotCount || 30
  const byBox = useMemo(() => {
    const map = new Map<number, Map<number, MonResult>>()
    for (const m of sim.mons) {
      if (m.status !== 'ok' || !m.target) continue
      if (!map.has(m.target.box)) map.set(m.target.box, new Map())
      map.get(m.target.box)!.set(m.target.slot, m)
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0])
  }, [sim])
  const boxes = new Map((sim.bwBoxes ?? []).map((b) => [b.box, b]))
  const passes = new Map((sim.transporterPlan?.passes ?? []).map((p) => [p.box, p]))

  return (
    <Card>
      <div className="mb-4 flex items-baseline justify-between">
        <h3 className="text-[13px] font-semibold text-ink-200">{t.results.where}</h3>
        <span className="text-[12px] text-ink-300">
          {t.results.emptyBoxes(byBox.length)}
          {t.common.comma}
          {sim.transporterPlan?.keepBoxNames ? t.results.namesKept : t.results.renamed}
        </span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4">
        {byBox.map(([box, incoming]) => {
          const b = boxes.get(box)
          const pass = passes.get(box)
          const occupied = new Map((b?.occupied ?? []).map((o) => [o.slot, o]))
          return (
            <div key={box} className="rounded-xl bg-ink-850/80 p-3 ring-1 ring-ink-700">
              <div className="mb-2 flex items-center justify-between px-0.5 text-[12px]">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                  <Icon name="box" size={14} className="text-ink-300" />
                  <span className="truncate">
                    {pass ? t.common.quote(pass.boxName) : (b?.name ?? t.common.box(box))}
                    <span className="font-normal text-ink-300"> · {t.results.boxSuffix(box)}</span>
                  </span>
                </span>
                <span className="rounded-full bg-accent/15 px-2 py-0.5 font-semibold text-accent">
                  +{incoming.size}
                </span>
              </div>
              <div className="box-bg grid grid-cols-6 gap-1 rounded-lg p-1">
                {Array.from({ length: slots }, (_, i) => {
                  const n = incoming.get(i + 1)
                  const o = occupied.get(i + 1)
                  if (n)
                    return (
                      <div
                        key={i}
                        title={`${monLabel(n, t)} · ${t.common.lv(n.info.level)}`}
                        className="flex aspect-square items-center justify-center rounded-md bg-accent/15 ring-1 ring-accent/50"
                      >
                        <Sprite
                          species={n.info.species}
                          shiny={n.info.isShiny}
                          name={n.info.speciesName}
                          size={34}
                        />
                      </div>
                    )
                  if (o)
                    return (
                      <div
                        key={i}
                        title={t.results.present(o.isEgg ? t.common.eggOf(o.speciesName) : o.speciesName)}
                        className="relative flex aspect-square items-center justify-center rounded-md bg-ink-700/50"
                      >
                        <Sprite species={o.species} shiny={o.isShiny} name={o.speciesName} size={30} dim />
                        {o.isEgg && <EggBadge size={14} />}
                      </div>
                    )
                  return <div key={i} className="aspect-square rounded-md bg-ink-950/50" />
                })}
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */

function ConfirmWrite({
  output,
  sim,
  gen3,
  bw,
  busy,
  onCancel,
  onConfirm,
}: {
  output: string
  sim: ReportDocument
  gen3: SaveSummary[]
  bw: SaveSummary | null
  busy: boolean
  onCancel: () => void
  onConfirm: () => Promise<void>
}) {
  const t = useT()
  const s = sim.summary!
  const passes = sim.transporterPlan?.passes ?? []
  const moved = sim.transporterPlan?.box1MovedTo ?? null
  const items: { icon: IconName; text: ReactNode }[] = [
    {
      icon: 'box',
      text: (
        <Rich
          bold="text-ok"
          text={t.confirm.added(s.transferred, passes.length, passes[0]?.box ?? sim.startBox ?? 1)}
        />
      ),
    },
    {
      icon: 'box',
      text: sim.transporterPlan?.keepBoxNames ? (
        t.confirm.namesKept
      ) : (
        <Rich text={t.confirm.renamed(passes.map((p) => p.boxName))} />
      ),
    },
    ...(moved
      ? [
          {
            icon: 'swap' as const,
            text: t.confirm.box1Moved(sim.transporterPlan!.box1Occupied, moved),
          },
        ]
      : []),
    {
      icon: 'book',
      text: t.confirm.dex,
    },
    {
      icon: 'shield',
      text: t.confirm.original,
    },
    { icon: 'refresh', text: t.confirm.verified },
  ]
  return (
    <Modal
      title={t.confirm.title}
      onClose={busy ? undefined : onCancel}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            {t.common.cancel}
          </Button>
          <Button variant="primary" onClick={() => void onConfirm()} disabled={busy}>
            {busy ? <Spinner /> : <Icon name="sd" size={16} />}
            {t.confirm.write(s.transferred)}
          </Button>
        </>
      }
    >
      <div className="mb-5 flex items-center justify-center gap-5 rounded-2xl bg-ink-850 py-4">
        <div className="flex -space-x-4">
          {gen3.slice(0, 3).map((g) => (
            <GameEmblem key={g.id} game={g.game} size={48} />
          ))}
        </div>
        <Icon name="arrow-right" size={22} className="text-ink-300" />
        <GameEmblem game={bw?.game ?? 'B'} size={48} />
      </div>
      <ul className="space-y-3 text-[13px]">
        {items.map((it, k) => (
          <li key={k} className="flex gap-3">
            <Icon name={it.icon} size={18} className="mt-0.5 text-accent" />
            <span className="leading-relaxed">{it.text}</span>
          </li>
        ))}
        <li className="flex gap-3">
          <Icon name="file" size={18} className="mt-0.5 text-accent" />
          <span className="min-w-0">
            {t.confirm.file} <span className="font-mono text-accent">{fileName(output)}</span>
            <span className="block truncate font-mono text-[11px] text-ink-300">{output}</span>
          </span>
        </li>
      </ul>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */

function DoneScreen({
  doc,
  gen3,
  origin,
  notify,
}: {
  doc: ReportDocument
  gen3: SaveSummary[]
  origin: ConsoleOrigin | null
  notify: AppState['notify']
}) {
  const t = useT()
  const a = doc.apply!
  const [err, setErr] = useState<unknown>(null)
  const run = (p: Promise<void>) => p.catch((e: unknown) => setErr(e))
  const arrivals = doc.mons.filter((m) => m.status === 'ok').slice(0, 24)
  const [sent, setSent] = useState<ConsoleUpload | null>(null)
  const [sending, setSending] = useState(false)
  const [sendErr, setSendErr] = useState<unknown>(null)

  const send = async () => {
    if (!origin) return
    unlockSound()
    setSending(true)
    setSendErr(null)
    try {
      const up = await api.consoleUpload(origin, a.outputPath)
      setSent(up)
      notify(getT().done.sentToast(up.backup))
      playSound('success')
    } catch (e) {
      setSendErr(e)
      playSound('error')
    } finally {
      setSending(false)
    }
  }

  const gameName = doc.bwSave?.gameName ?? t.common.yourGame
  const steps: { icon: IconName; title: string; text: ReactNode }[] = [
    sent
      ? {
          icon: 'check',
          title: t.done.sentTitle,
          text: <Rich code="text-accent" text={t.done.sentText(sent.backup)} />,
        }
      : {
          icon: 'sd',
          title: t.done.copyTitle,
          text: <Rich code="text-accent" text={t.done.copyText(fileName(a.outputPath))} />,
        },
    {
      icon: 'refresh',
      title: t.done.restoreTitle,
      text: sent ? (
        <Rich code="text-accent" text={t.done.restoreSent(gameName, sent.backup)} />
      ) : (
        t.done.restoreText
      ),
    },
    { icon: 'gamepad', title: t.done.checkTitle, text: t.done.checkText(gameName) },
    { icon: 'cloud', title: t.done.laterTitle, text: t.done.laterText },
  ]

  return (
    <div className="h-full overflow-auto">
      <div className="flex flex-col gap-5 p-6">
        <section className="rise relative rounded-xl border border-ink-700 bg-ink-900 px-8 py-8 text-center">
          <div className="relative">
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ring-2 ${
                a.verified ? 'bg-ok/20 text-ok ring-ok/40' : 'bg-bad/20 text-bad ring-bad/40'
              }`}
            >
              <Icon name={a.verified ? 'check' : 'x'} size={32} strokeWidth={2.6} />
            </div>
            <h2 className="mt-5 text-2xl font-bold">
              {a.verified ? t.done.written(a.written) : t.done.failed}
            </h2>
            <p className="mt-2 text-[13px] text-ink-300">
              {gen3.map((g) => g.gameName).join(t.common.comma)} → {doc.bwSave?.gameName}
            </p>
            {a.verified && arrivals.length > 0 && (
              <div className="mt-5 flex flex-wrap justify-center gap-1">
                {arrivals.map((m) => (
                  <Sprite
                    key={m.id}
                    species={m.info.species}
                    shiny={m.info.isShiny}
                    name={m.info.speciesName}
                    size={44}
                  />
                ))}
                {a.written > arrivals.length && (
                  <span className="flex h-11 items-center px-2 text-[13px] text-ink-300">
                    +{a.written - arrivals.length}
                  </span>
                )}
              </div>
            )}
            <div className="mt-5 inline-flex max-w-full items-center gap-2 rounded-full bg-ink-950 px-4 py-2 font-mono text-[12px] text-ink-200">
              <Icon name="file" size={14} />
              <span className="truncate">{a.outputPath}</span>
            </div>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button onClick={() => void run(api.openReport())}>
                <Icon name="file" size={16} /> {t.done.openReport}
              </Button>
              <Button onClick={() => void run(api.reveal(a.outputPath))}>
                <Icon name="folder" size={16} /> {t.done.showSave}
              </Button>
              {doc.backupDir && (
                <Button onClick={() => void run(api.reveal(doc.backupDir!))}>
                  <Icon name="shield" size={16} /> {t.done.backup}
                </Button>
              )}
            </div>
          </div>
        </section>

        {!a.verified && (
          <Alert tone="bad">
            {t.done.dontUse}
            <ul className="mt-2 list-disc pl-5">
              {a.verificationErrors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Alert>
        )}
        {err != null && <Alert tone="warn">{errorMessage(err, t)}</Alert>}

        {a.verified && origin && (
          <section className="flex flex-wrap items-center gap-4 rounded-xl border border-ink-700 bg-ink-900 px-5 py-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Icon name={sent ? 'check' : 'gamepad'} size={20} />
            </span>
            <div className="min-w-[240px] flex-1">
              <div className="font-semibold">{sent ? t.done.on3ds : t.done.sendBack}</div>
              <p className="mt-0.5 text-[12px] leading-relaxed text-ink-300">
                {sent ? (
                  <Rich code="text-ink-100" text={t.done.on3dsText(gameName, sent.backup)} />
                ) : (
                  <Rich text={t.done.sendBackText(origin.backup)} />
                )}
              </p>
            </div>
            {!sent && (
              <Button variant="primary" onClick={() => void send()} disabled={sending}>
                {sending ? <Spinner /> : <Icon name="arrow-right" size={16} strokeWidth={2.4} />}
                {t.done.send}
              </Button>
            )}
          </section>
        )}
        {sendErr != null && <Alert tone="bad">{errorMessage(sendErr, t)}</Alert>}

        {a.verified && (
          <section>
            <h3 className="mb-3 text-[13px] font-semibold text-ink-200">{t.done.now}</h3>
            <ol className="grid grid-cols-1 gap-4 @3xl:grid-cols-2 @7xl:grid-cols-4">
              {steps.map((st, i) => (
                <li key={st.title} className="rounded-xl border border-ink-700 bg-ink-900 p-5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
                      <Icon name={st.icon} size={20} />
                    </span>
                    <span className="text-[11px] font-bold tracking-wider text-ink-300">
                      {t.done.step(i + 1)}
                    </span>
                  </div>
                  <div className="mt-3 font-semibold">{st.title}</div>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-300">{st.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {a.verified && doc.transporterPlan && doc.transporterPlan.passCount > 0 && (
          <TransporterChecklist
            plan={doc.transporterPlan}
            storageKey={`gen3-to-bw.transporter.${a.sha256}`}
          />
        )}
      </div>
    </div>
  )
}

function loadDone(key: string): number[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(v) ? v.filter((n): n is number => typeof n === 'number') : []
  } catch {
    return []
  }
}

/** Poké Transporter runs, ticked one by one (remembered on this Mac, for each written save). */
function TransporterChecklist({ plan, storageKey }: { plan: TransporterPlan; storageKey: string }) {
  const t = useT()
  const [done, setDone] = useState<Set<number>>(() => new Set(loadDone(storageKey)))
  const toggle = (pass: number) => {
    const next = new Set(done)
    if (next.has(pass)) next.delete(pass)
    else next.add(pass)
    setDone(next)
    localStorage.setItem(storageKey, JSON.stringify([...next]))
  }
  const n = plan.passCount
  const count = plan.passes.filter((p) => done.has(p.pass)).length
  const nextPass = plan.passes.find((p) => !done.has(p.pass))?.pass

  return (
    <section className="rounded-xl border border-ink-700 bg-ink-900 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-semibold text-ink-200">{t.transporter.heading}</h3>
          <p className="mt-1 text-[13px] text-ink-300">{t.transporter.text}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-semibold tabular-nums">{t.transporter.count(count, n)}</span>
          <div className="h-2 w-48 overflow-hidden rounded-full bg-ink-800">
            <div
              className="h-full rounded-full bg-ok transition-[width] duration-500"
              style={{ width: `${(100 * count) / n}%` }}
            />
          </div>
        </div>
      </div>

      {plan.box1MovedTo && (
        <p className="mt-3 text-[13px] text-ink-200">
          {t.transporter.box1Moved(plan.box1Occupied, plan.box1MovedTo)}
        </p>
      )}
      {plan.box1Occupied > 0 && !plan.box1MovedTo && (
        <div className="mt-4">
          <Alert tone="warn">
            <Rich text={t.transporter.box1Used(plan.box1Occupied)} />
          </Alert>
        </div>
      )}

      <ol className="mt-4 space-y-2">
        {plan.passes.map((p) => {
          const checked = done.has(p.pass)
          const current = p.pass === nextPass
          return (
            <li key={p.pass}>
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggle(p.pass)}
                className={`flex w-full items-center gap-4 rounded-xl px-4 py-3 text-left ring-1 transition ${
                  checked
                    ? 'bg-ok/10 ring-ok/30'
                    : current
                      ? 'bg-accent/10 ring-accent/50'
                      : 'bg-ink-850/80 ring-ink-700 hover:ring-ink-600'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-2 ${
                    checked ? 'bg-ok text-ink-950 ring-ok' : 'text-transparent ring-ink-600'
                  }`}
                >
                  <Icon name="check" size={16} strokeWidth={3} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className={`text-[14px] font-semibold ${checked ? 'text-ink-300 line-through' : ''}`}>
                    {t.transporter.run(p.pass, n, p.mons.length)}
                  </div>
                  <div className="text-[13px] leading-snug text-ink-300">
                    {p.box === 1 ? t.transporter.inBox1 : t.transporter.move(p.boxName, p.box)}
                  </div>
                </div>
                <div className="hidden max-w-[45%] shrink flex-wrap justify-end gap-0.5 overflow-hidden xl:flex">
                  {p.mons.slice(0, 15).map((m) => (
                    <Sprite key={m.id} species={m.species} shiny={m.isShiny} name={m.speciesName} size={28} />
                  ))}
                  {p.mons.length > 15 && (
                    <span className="flex h-7 items-center px-1 text-[12px] text-ink-300">
                      +{p.mons.length - 15}
                    </span>
                  )}
                </div>
              </button>
            </li>
          )
        })}
      </ol>
      {count === n && (
        <p className="mt-4 text-center text-[13px] font-semibold text-ok">{t.transporter.allDone}</p>
      )}
    </section>
  )
}
