import { getCurrentWebview } from '@tauri-apps/api/webview'
import { open } from '@tauri-apps/plugin-dialog'
import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../api'
import type { ConsoleOrigin } from '../bindings/ConsoleOrigin'
import type { ConsoleUpload } from '../bindings/ConsoleUpload'
import type { SmReportDocument } from '../bindings/SmReportDocument'
import type { VcMon } from '../bindings/VcMon'
import { GameCart } from '../components/Cartridges'
import { ConsoleModal, Gen7SendModal } from '../components/ConsoleModal'
import { GameEmblem } from '../components/GameEmblem'
import { SaveInfo } from '../components/SaveInfo'
import { Icon } from '../components/Icon'
import { EggBadge, Sprite } from '../components/Sprite'
import { TransferShow } from '../components/TransferShow'
import { Alert, Button, Rich, Spinner } from '../components/ui'
import { getT, useLang, useT } from '../i18n'
import type { AdvState } from '../lib/adv'
import { playSound, unlockSound } from '../lib/sound'
import { pad3, pad5 } from '../lib/ui'

const EXTENSIONS = ['sav', 'SAV', 'dat', 'bin', 'main']

type View = 'party' | number

/** What becomes of a Pokémon: it goes (to a slot), it has no room left, or it is refused. */
type Fate = 'goes' | 'noRoom' | 'refused'
const fate = (m: VcMon): Fate => (m.status !== 'ok' ? 'refused' : m.target ? 'goes' : 'noRoom')

const fileName = (p: string) => p.split(/[\\/]/).pop() ?? p

/**
 * Advanced transfer: from one save straight into another, along the official route (Gen 1/2 → Gen 7, Gen 3 →
 * Gen 4 to 7, and so on, or a trade within one generation). The two saves are never changed: the result is a new
 * arrival save, read back before it is shown.
 */
export function AdvancedScreen({
  adv,
  notify,
  plugin3ds,
}: {
  adv: AdvState
  notify: (message: string, ok?: boolean) => void
  /** "Wireless 3DS" plugin on (hacked 3DS, Checkpoint and ftpd). */
  plugin3ds: boolean
}) {
  const t = useT()
  const lang = useLang()
  const { doc, busy } = adv
  const [show, setShow] = useState<{ ready: boolean; doc: SmReportDocument } | null>(null)
  const [fromConsole, setFromConsole] = useState(false)
  const [sendOpen, setSendOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<unknown>(null)
  // Last save sent to the 3DS: its path and the new Checkpoint backup.
  const [sent, setSent] = useState<{ path: string; up: ConsoleUpload } | null>(null)
  const written = doc?.mode === 'sm-apply' && doc.apply?.verified ? doc.apply : null

  const send = async (choice: ConsoleOrigin) => {
    if (!doc || !written) return
    setSending(true)
    setSendError(null)
    try {
      const up = await api.consoleUploadGen7(choice, written.outputPath, doc.target.game)
      setSent({ path: written.outputPath, up })
      setSendOpen(false)
      playSound('success')
      notify(getT().vc.sentToast(up.backup))
    } catch (e) {
      setSendError(e)
      playSound('error')
    } finally {
      setSending(false)
    }
  }

  // Language changed: the simulation is read again (species, natures, reasons). Not after a write.
  const asked = useRef<string | null>(null)
  useEffect(() => {
    if (!doc || busy || doc.mode !== 'sm' || adv.docLang === lang) return
    const key = `${adv.from}|${adv.to}|${lang}`
    if (asked.current === key) return
    asked.current = key
    void adv.recheck()
  }, [doc, busy, adv, lang])

  const write = async () => {
    if (!doc) return
    unlockSound()
    setShow({ ready: false, doc })
    const d = await adv.write()
    if (d?.apply?.verified) setShow({ ready: true, doc: d })
    else {
      setShow(null)
      playSound('error')
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {adv.error != null && (
        <div className="px-4 pt-4">
          <Alert tone="bad">{errorMessage(adv.error, t)}</Alert>
        </div>
      )}

      {!doc || adv.step === 'saves' ? (
        <Setup adv={adv} onFrom3ds={plugin3ds ? () => setFromConsole(true) : null} />
      ) : (
        <Board
          key={`${adv.from}|${adv.to}`}
          doc={doc}
          busy={busy}
          onBack={() => adv.setStep('saves')}
          onWrite={() => void write()}
          onSend={plugin3ds && written && doc.target.kind === 'gen7' ? () => setSendOpen(true) : null}
          sent={sent && written && sent.path === written.outputPath ? sent.up : null}
          onReveal={(p) => void api.reveal(p).catch((e: unknown) => notify(errorMessage(e, getT()), false))}
        />
      )}

      {fromConsole && (
        <ConsoleModal
          gen7
          onClose={() => setFromConsole(false)}
          onLoaded={(d) => {
            setFromConsole(false)
            adv.setTo(d.path)
          }}
        />
      )}

      {sendOpen && doc && (
        <Gen7SendModal
          game={doc.target.game}
          busy={sending}
          error={sendError}
          onClose={() => {
            setSendOpen(false)
            setSendError(null)
          }}
          onSend={(choice) => void send(choice)}
        />
      )}

      {show && (
        <TransferShow
          mons={show.doc.mons.filter((m) => m.target)}
          games={[show.doc.save.game]}
          bwGame=""
          bwName=""
          target={<GameCart game={show.doc.target.game} />}
          texts={{
            running: t.adv.showRunning,
            writing: t.adv.showWriting,
            arrived: t.adv.showArrived(show.doc.apply?.written ?? show.doc.summary.ok),
            verified: t.adv.showVerified,
          }}
          ready={show.ready}
          onArrived={() => playSound('success')}
          onClose={() => setShow(null)}
        />
      )}
    </div>
  )
}

/** The two saves to choose, and what the official route allows. */
function Setup({ adv, onFrom3ds }: { adv: AdvState; onFrom3ds: (() => void) | null }) {
  const t = useT()
  const [hover, setHover] = useState<'from' | 'to' | null>(null)
  // Generation of each save given, to light up its row and column in the table of routes.
  type Kind = { path: string; gen: number } | null
  const [kinds, setKinds] = useState<{ from: Kind; to: Kind }>({ from: null, to: null })
  const fromRef = useRef<HTMLDivElement>(null)
  const toRef = useRef<HTMLDivElement>(null)
  const { setFrom, setTo } = adv

  // Drag and drop from the Finder: the file goes to the zone it is dropped on.
  useEffect(() => {
    const zoneAt = (x: number, y: number): 'from' | 'to' | null => {
      const r = window.devicePixelRatio || 1
      for (const [zone, ref] of [
        ['from', fromRef],
        ['to', toRef],
      ] as const) {
        const b = ref.current?.getBoundingClientRect()
        if (b && x / r >= b.left && x / r <= b.right && y / r >= b.top && y / r <= b.bottom) return zone
      }
      return null
    }
    const un = getCurrentWebview().onDragDropEvent((event) => {
      const p = event.payload
      if (p.type === 'enter' || p.type === 'over') setHover(zoneAt(p.position.x, p.position.y))
      else if (p.type === 'leave') setHover(null)
      else if (p.type === 'drop') {
        const zone = zoneAt(p.position.x, p.position.y)
        setHover(null)
        if (!zone || p.paths.length === 0) return
        if (zone === 'from') setFrom(p.paths[0])
        else setTo(p.paths[0])
      }
    })
    return () => {
      void un.then((f) => f())
    }
  }, [setFrom, setTo])

  const pick = async (zone: 'from' | 'to') => {
    const picked = await open({
      multiple: false,
      directory: false,
      filters: [{ name: t.adv.fileFilter, extensions: EXTENSIONS }],
      title: zone === 'from' ? t.adv.pickFrom : t.adv.pickTo,
    })
    if (typeof picked !== 'string') return
    if (zone === 'from') setFrom(picked)
    else setTo(picked)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 @5xl:p-6">
      <div>
        <h2 className="text-lg font-semibold">{t.adv.title}</h2>
        <p className="text-[13px] text-ink-300">{t.adv.hint}</p>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-3 @5xl:gap-5">
        <Zone
          ref={fromRef}
          title={t.adv.fromTitle}
          path={adv.from}
          hover={hover === 'from'}
          drop={t.adv.dropFrom}
          pickLabel={adv.from ? t.adv.change : t.adv.pickFrom}
          onPick={() => void pick('from')}
          art={<Fan games={['RD', 'E', 'Pt']} active={hover === 'from'} />}
          card={
            adv.from ? (
              <SaveInfo
                path={adv.from}
                onLoaded={(sv) => setKinds((k) => ({ ...k, from: { path: sv.path, gen: genOf(sv.kind) } }))}
              />
            ) : null
          }
          disabled={adv.busy != null}
        />
        <div className="flex items-center text-accent">
          {adv.busy === 'check' ? <Spinner /> : <Icon name="arrow-right" size={28} strokeWidth={2.4} />}
        </div>
        <Zone
          ref={toRef}
          title={t.adv.toTitle}
          path={adv.to}
          hover={hover === 'to'}
          drop={t.adv.dropTo}
          pickLabel={adv.to ? t.adv.change : t.adv.pickTo}
          onPick={() => void pick('to')}
          extra={
            onFrom3ds && (
              <Button onClick={onFrom3ds} disabled={adv.busy != null} className="shrink-0">
                <Icon name="download" size={16} /> {t.adv.from3ds}
              </Button>
            )
          }
          art={<Fan games={['B', 'X', 'SN']} active={hover === 'to'} />}
          card={
            adv.to ? (
              <SaveInfo
                path={adv.to}
                onLoaded={(sv) => setKinds((k) => ({ ...k, to: { path: sv.path, gen: genOf(sv.kind) } }))}
              />
            ) : null
          }
          disabled={adv.busy != null}
        />
      </div>
      {adv.busy === 'check' && (
        <p className="flex items-center justify-center gap-2 text-[14px] text-ink-200">
          <Spinner /> {t.adv.checking}
        </p>
      )}
      {adv.doc && adv.busy == null && (
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => adv.setStep('check')}>
            {t.saves.seePokemon} <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        </div>
      )}

      <RouteTable
        from={kinds.from && kinds.from.path === adv.from ? kinds.from.gen : null}
        to={kinds.to && kinds.to.path === adv.to ? kinds.to.gen : null}
      />
    </div>
  )
}

/** Generation of a save from its `kind` (gen1 … gen7); Gen 1 and 2 share one row. */
const genOf = (kind: string) => Math.max(2, Number(kind.replace('gen', '')) || 0)

/** Rows (where the Pokémon leave) and columns (where they arrive) of the table, with a cartridge each. */
const ROUTE_FROM = [
  { gen: 2, game: 'RD' },
  { gen: 3, game: 'E' },
  { gen: 4, game: 'Pt' },
  { gen: 5, game: 'B' },
  { gen: 6, game: 'X' },
  { gen: 7, game: 'SN' },
]
const ROUTE_TO = ROUTE_FROM.slice(1)

/** Same rule as the CLI (Hop.CanReach): Gen 1/2 → Gen 7 only; from Gen 3 on, any later game or the same one. */
const reach = (from: number, to: number): 'route' | 'trade' | null =>
  from <= 2 ? (to === 7 ? 'route' : null) : to > from ? 'route' : to === from ? 'trade' : null

/**
 * What the official route allows, as a table: where the Pokémon leave (rows) and arrive (columns). The row and
 * the column of the saves given light up.
 */
function RouteTable({ from, to }: { from: number | null; to: number | null }) {
  const t = useT()
  const label = (gen: number) => (gen <= 2 ? t.adv.genGb : t.adv.gen(gen))
  const cart = (game: string) => (
    <svg viewBox="-60 -45 120 90" className="h-[30px] w-auto shrink-0 overflow-visible" aria-hidden="true">
      <g transform="scale(0.8)">
        <GameCart game={game} />
      </g>
    </svg>
  )
  return (
    <section className="rounded-2xl border border-ink-700 bg-ink-900 p-5">
      <h3 className="mb-3 text-[12px] font-semibold tracking-wider text-ink-300">{t.adv.reachTitle}</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-[14px]">
          <thead>
            <tr>
              <th className="w-[160px] px-2 text-left text-[12px] font-medium text-ink-300">
                {t.adv.fromTo}
              </th>
              {ROUTE_TO.map((c) => (
                <th
                  key={c.gen}
                  scope="col"
                  className={`rounded-lg px-2 py-1.5 font-semibold transition ${to === c.gen ? 'bg-accent/15 text-accent' : 'text-ink-200'}`}
                >
                  <span className="flex flex-col items-center gap-1">
                    {cart(c.game)}
                    {label(c.gen)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROUTE_FROM.map((r) => {
              const lit = from === r.gen
              return (
                <tr key={r.gen}>
                  <th
                    scope="row"
                    className={`rounded-lg px-2 py-1 text-left font-semibold transition ${lit ? 'bg-accent/15 text-accent' : 'text-ink-200'}`}
                  >
                    <span className="flex items-center gap-2.5">
                      {cart(r.game)}
                      {label(r.gen)}
                    </span>
                  </th>
                  {ROUTE_TO.map((c) => {
                    const how = reach(r.gen, c.gen)
                    const here = lit && to === c.gen
                    return (
                      <td
                        key={c.gen}
                        title={
                          how === 'route' ? t.adv.legendRoute : how === 'trade' ? t.adv.sameGen : undefined
                        }
                        className={`h-11 rounded-lg text-center transition ${
                          here
                            ? how
                              ? 'bg-ok/20 ring-2 ring-ok'
                              : 'bg-bad/15 ring-2 ring-bad'
                            : lit || to === c.gen
                              ? 'bg-ink-800'
                              : 'bg-ink-850'
                        }`}
                      >
                        {how === 'route' ? (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-ok/20 text-ok">
                            <Icon name="check" size={14} strokeWidth={3} />
                          </span>
                        ) : how === 'trade' ? (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-accent/15 text-accent">
                            <Icon name="swap" size={14} strokeWidth={2.4} />
                          </span>
                        ) : here ? (
                          <Icon name="x" size={16} strokeWidth={3} className="inline text-bad" />
                        ) : (
                          <span className="text-ink-600">·</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-ink-300">
        <span className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ok/20 text-ok">
            <Icon name="check" size={12} strokeWidth={3} />
          </span>
          {t.adv.legendRoute}
        </span>
        <span className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Icon name="swap" size={12} strokeWidth={2.4} />
          </span>
          {t.adv.sameGen}
        </span>
      </div>
    </section>
  )
}

/** A few cartridges fanned out, as on the home page; they open while a file is dragged over. */
function Fan({ games, active }: { games: string[]; active: boolean }) {
  return (
    <svg viewBox="-150 -70 300 140" className="h-[110px] w-auto overflow-visible" aria-hidden="true">
      {games.map((game, i) => {
        const side = i - (games.length - 1) / 2
        const spread = active ? 1.4 : 1
        return (
          <g
            key={game}
            className="transition-transform duration-300 ease-out motion-reduce:transition-none"
            style={{
              transform: `translate(${side * 62 * spread}px, ${Math.abs(side) * 8}px) rotate(${side * 9 * spread}deg) scale(0.75)`,
            }}
          >
            <GameCart game={game} />
          </g>
        )
      })}
    </svg>
  )
}

function Zone({
  ref,
  title,
  path,
  hover,
  drop,
  pickLabel,
  onPick,
  art,
  disabled,
  extra,
  card,
}: {
  ref: React.Ref<HTMLDivElement>
  title: string
  path: string | null
  hover: boolean
  drop: string
  pickLabel: string
  onPick: () => void
  art: React.ReactNode
  disabled: boolean
  /** Another button next to the file picker. */
  extra?: React.ReactNode
  /** Card of the save given, in place of the drop zone (which still takes a dropped file). */
  card?: React.ReactNode
}) {
  return (
    <section
      ref={ref}
      className={`flex min-w-0 flex-col rounded-2xl border-2 transition ${
        hover ? 'border-accent bg-accent/10' : 'border-ink-700 bg-ink-900'
      }`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700 px-5 py-3.5">
        <h3 className="min-w-0 text-[16px] font-semibold">{title}</h3>
        <div className="flex min-w-0 flex-wrap justify-end gap-2">
          {extra}
          <Button onClick={onPick} disabled={disabled} className="shrink-0">
            {pickLabel}
          </Button>
        </div>
      </header>
      <div className="flex flex-1 p-4">
        {card && !hover ? (
          card
        ) : (
          <div
            className={`flex min-h-[200px] flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-3 py-5 text-center transition ${
              hover
                ? 'border-accent text-accent'
                : path
                  ? 'border-ok/50 text-ink-100'
                  : 'border-ink-600 text-ink-300'
            }`}
          >
            {art}
            {path ? (
              <span className="mt-2 flex max-w-full items-center gap-2 text-[14px] font-medium">
                <Icon name="check" size={16} strokeWidth={3} className="shrink-0 text-ok" />
                <span className="truncate" title={path}>
                  {fileName(path)}
                </span>
              </span>
            ) : (
              <span className="mt-2 text-[14px] font-medium">{drop}</span>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function Board({
  doc,
  busy,
  onBack,
  onWrite,
  onSend,
  sent,
  onReveal,
}: {
  doc: SmReportDocument
  busy: AdvState['busy']
  /** Back to the two saves (they stay chosen). */
  onBack: () => void
  onWrite: () => void
  /** `null`: plugin off, or nothing written yet. */
  onSend: (() => void) | null
  sent: ConsoleUpload | null
  onReveal: (path: string) => void
}) {
  const t = useT()
  const s = doc.save
  const written = doc.mode === 'sm-apply' && doc.apply?.verified ? doc.apply : null
  const [view, setView] = useState<View>(1)
  const [focusId, setFocusId] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFocusId(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const party = doc.mons.filter((m) => m.source.box == null)
  const boxes = Array.from({ length: s.boxCount }, (_, b) => ({
    index: b + 1,
    name: s.boxNames[b] || t.common.box(b + 1),
    mons: doc.mons.filter((m) => m.source.box === b + 1),
  }))
  const shown = view === 'party' ? party : (boxes[view - 1]?.mons ?? [])
  const slots = view === 'party' ? 6 : s.boxSlotCount || 20
  // Boxes of 30 (Gen 3 on) are 6 × 5, those of 20 (Gen 1/2) 5 × 4, the party one row of 6.
  const cols = slots % 6 === 0 ? 6 : 5
  const rows = Math.ceil(slots / cols)
  const title = view === 'party' ? t.common.party : (boxes[view - 1]?.name ?? t.common.box(view))
  const focus = doc.mons.find((m) => m.id === focusId) ?? null
  const step = (d: number) => {
    if (view === 'party') return setView(d > 0 ? 1 : boxes.length)
    const n = view + d
    setView(n < 1 || n > boxes.length ? 'party' : n)
  }
  const going = doc.mons.filter((m) => m.target).length
  const canWrite = !written && doc.summary.missing === 0 && going > 0

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* ---- The two saves, and the write ---- */}
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-ink-700 px-4 py-2.5">
        <SaveTag
          game={s.game}
          name={s.gameName}
          detail={`${s.trainerName} · ${pad5(s.tid)}`}
          onChange={onBack}
        />
        <Icon name="arrow-right" size={20} strokeWidth={2.4} className="shrink-0 text-accent" />
        <SaveTag
          game={doc.target.game}
          name={doc.target.gameName}
          detail={`${doc.target.trainerName} · ${pad5(doc.target.tid)}`}
          onChange={onBack}
        />
        <span className="flex-1" />
        <Chip tone="ok" text={t.adv.goes(going)} />
        {doc.summary.refused > 0 && <Chip tone="bad" text={t.adv.refused(doc.summary.refused)} />}
        {!written && (
          <Button variant="primary" onClick={onWrite} disabled={!canWrite || busy != null}>
            {busy === 'write' ? <Spinner /> : null}
            {t.adv.write(doc.target.gameName)} <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        )}
        {onSend && (
          <Button variant={sent ? 'secondary' : 'primary'} onClick={onSend}>
            {t.adv.send} <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        )}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[140px_minmax(0,1fr)_280px] gap-3 p-3 @5xl:grid-cols-[170px_minmax(0,1fr)_330px] @6xl:gap-4 @6xl:p-4 @7xl:grid-cols-[190px_minmax(0,1fr)_380px]">
        {/* ---- Left: the boxes of the starting save ---- */}
        <nav className="flex min-h-0 flex-col gap-1 overflow-y-auto rounded-2xl border border-ink-700 bg-ink-900 p-1.5">
          {party.length > 0 && (
            <BoxRow
              name={t.common.party}
              mons={party}
              active={view === 'party'}
              onClick={() => setView('party')}
            />
          )}
          {boxes.map((b) => (
            <BoxRow
              key={b.index}
              name={b.name}
              mons={b.mons}
              active={view === b.index}
              onClick={() => setView(b.index)}
            />
          ))}
        </nav>

        {/* ---- Middle: the box ---- */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ink-700 bg-ink-900">
          <header className="flex shrink-0 items-center gap-2 border-b border-ink-700 px-2 py-1.5">
            <NavButton label={t.pokemon.previousBox} dir="left" onClick={() => step(-1)} />
            <div className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold">
              {title} <span className="font-normal text-ink-300">· {shown.length}</span>
            </div>
            <NavButton label={t.pokemon.nextBox} dir="right" onClick={() => step(1)} />
          </header>
          <div className="box-bg min-h-0 flex-1 p-2 [container-type:size] @6xl:p-3">
            <div
              data-box-grid
              className="mx-auto grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                // Square cells: the width follows the space in width AND height (gaps included).
                width: `min(100cqw, calc((100cqh - ${(rows - 1) * 6}px) * ${cols / rows} + ${(cols - 1) * 6}px))`,
              }}
            >
              {Array.from({ length: slots }, (_, i) => {
                const m = shown.find((x) => x.source.slot === i + 1)
                if (!m) return <div key={i} className="aspect-square rounded-lg bg-ink-950/50" />
                return (
                  <MonCell key={m.id} mon={m} focused={focusId === m.id} onFocus={() => setFocusId(m.id)} />
                )
              })}
            </div>
          </div>
        </section>

        {/* ---- Right: details, or what happens ---- */}
        <div className="flex min-h-0 flex-col">
          {focus ? (
            <DetailPanel
              mon={focus}
              game={s.game}
              targetName={doc.target.gameName}
              onClose={() => setFocusId(null)}
            />
          ) : (
            <aside className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto rounded-2xl border border-ink-700 bg-ink-900 p-5">
              {written ? (
                <>
                  <Alert tone="ok">
                    <Rich code="text-accent break-all" text={t.adv.done(written.outputPath)} />
                  </Alert>
                  {sent && (
                    <Alert tone="ok">
                      <Rich code="text-accent" text={t.adv.sent(sent.backup)} />
                    </Alert>
                  )}
                </>
              ) : doc.summary.missing > 0 ? (
                <Alert tone="bad">{t.adv.noRoom(doc.summary.missing)}</Alert>
              ) : going === 0 ? (
                <Alert tone="warn">{t.adv.noneGo}</Alert>
              ) : null}
              <p className="flex items-center gap-2 text-[13px] text-ink-300">
                <Icon name="pointer" size={16} className="shrink-0 text-ink-500" /> {t.pokemon.clickOne}
              </p>
              <div>
                <h3 className="mb-3 text-[12px] font-semibold tracking-wider text-ink-300">
                  {t.adv.nextTitle}
                </h3>
                <ol className="space-y-2.5 text-[13px] leading-relaxed text-ink-200">
                  {t.adv.next(doc.target.kind).map((r, i) => (
                    <li key={r} className="flex gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink-800 text-[11px] font-semibold text-ink-300">
                        {i + 1}
                      </span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ol>
              </div>
              {doc.warnings.map((w) => (
                <Alert key={w} tone="warn">
                  {w}
                </Alert>
              ))}
              <div className="mt-auto flex items-center gap-2">
                <p className="flex-1 text-[12px] text-ink-300">{t.adv.safe}</p>
                {(written?.outputPath ?? doc.backupDir) && (
                  <Button
                    variant="ghost"
                    className="shrink-0"
                    onClick={() => onReveal((written?.outputPath ?? doc.backupDir)!)}
                  >
                    <Icon name="folder" size={16} /> {t.common.showInFinder}
                  </Button>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  )
}

function SaveTag({
  game,
  name,
  detail,
  onChange,
}: {
  game: string
  name: string
  detail: string
  onChange: () => void
}) {
  const t = useT()
  return (
    <button
      type="button"
      onClick={onChange}
      title={t.adv.change}
      className="flex min-h-[40px] min-w-0 items-center gap-2.5 rounded-xl px-2 py-1 text-left transition hover:bg-ink-850"
    >
      <GameEmblem game={game} size={56} />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{name}</span>
        <span className="block truncate text-[12px] text-ink-300">{detail}</span>
      </span>
    </button>
  )
}

function Chip({ tone, text }: { tone: 'ok' | 'bad'; text: string }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${
        tone === 'ok' ? 'bg-ok/15 text-ok' : 'bg-bad/15 text-bad'
      }`}
    >
      {text}
    </span>
  )
}

function NavButton({ label, dir, onClick }: { label: string; dir: 'left' | 'right'; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-200 transition hover:bg-ink-800 hover:text-ink-100"
    >
      <Icon name={dir === 'left' ? 'chevron-left' : 'chevron-right'} size={18} strokeWidth={2.4} />
    </button>
  )
}

function BoxRow({
  name,
  mons,
  active,
  onClick,
}: {
  name: string
  mons: VcMon[]
  active: boolean
  onClick: () => void
}) {
  const t = useT()
  const goes = mons.filter((m) => fate(m) === 'goes').length
  const bad = mons.length - goes
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[34px] shrink-0 items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition ${
        active ? 'bg-ink-700 font-semibold text-ink-100' : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
      } ${mons.length === 0 ? 'opacity-45' : ''}`}
    >
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {bad > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-bad" title={t.adv.refused(bad)} />}
      <span className="shrink-0 text-[12px] font-normal text-ink-300 tabular-nums">{mons.length}</span>
    </button>
  )
}

function statusText(t: ReturnType<typeof useT>, f: Fate) {
  return f === 'goes' ? t.adv.statusGoes : f === 'noRoom' ? t.adv.statusNoRoom : t.adv.statusRefused
}

function MonCell({ mon, focused, onFocus }: { mon: VcMon; focused: boolean; onFocus: () => void }) {
  const t = useT()
  const f = fate(mon)
  const ok = f === 'goes'
  const i = mon.info
  return (
    <button
      type="button"
      onClick={onFocus}
      title={`${i.isEgg ? t.common.eggOf(i.speciesName) : i.speciesName} · ${statusText(t, f)}`}
      className={`group @container relative flex aspect-square cursor-pointer select-none flex-col items-center justify-center rounded-lg border-2 transition ${
        focused
          ? 'border-accent bg-ink-700'
          : 'border-transparent bg-ink-800/80 hover:border-ink-500 hover:bg-ink-700'
      }`}
    >
      <span
        className={`absolute top-1 left-1 z-10 flex h-[18px] w-[18px] items-center justify-center rounded-full text-ink-950 ${
          ok ? 'bg-ok' : 'bg-bad'
        }`}
      >
        <Icon name={ok ? 'check' : 'x'} size={12} strokeWidth={3} />
      </span>
      {i.isShiny && (
        <Icon
          name="sparkle"
          size={15}
          className="absolute top-1 right-1 z-10 text-yellow-300"
          title={t.common.shiny}
        />
      )}
      {i.isEgg && <EggBadge size={20} />}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden p-1">
        <Sprite
          species={i.species}
          shiny={i.isShiny}
          name={i.speciesName}
          size={64}
          fill
          className="scale-[1.15]"
        />
      </div>
      <span className="absolute bottom-1 left-1 z-10 rounded-md border border-ink-600/70 bg-ink-950/75 px-1 text-[11px] leading-[16px] font-semibold whitespace-nowrap text-ink-100">
        <span className="@[56px]:hidden">{i.level}</span>
        <span className="hidden @[56px]:inline">{t.common.lv(i.level)}</span>
      </span>
      <span className={`absolute inset-x-2 -bottom-0.5 h-[3px] rounded-full ${ok ? 'bg-ok' : 'bg-bad'}`} />
    </button>
  )
}

function DetailPanel({
  mon,
  game,
  targetName,
  onClose,
}: {
  mon: VcMon
  game: string
  targetName: string
  onClose: () => void
}) {
  const t = useT()
  const i = mon.info
  const f = fate(mon)
  const tr = mon.transported
  return (
    <aside
      key={mon.id}
      className="rise flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-ink-700 bg-ink-900"
    >
      <div className="relative flex flex-col items-center border-b border-ink-700 bg-ink-850 px-5 pt-5 pb-4">
        <div className="absolute top-3 left-3" title={i.originGame}>
          <GameEmblem game={game} size={30} />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          title={t.common.close}
          className="absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-lg text-ink-300 transition hover:bg-ink-800 hover:text-ink-100"
        >
          <Icon name="x" size={16} />
        </button>
        <div className="relative flex h-28 items-end">
          <Sprite species={i.species} shiny={i.isShiny} name={i.speciesName} size={112} animated />
        </div>
        <div className="relative mt-2 text-center">
          <div className="text-xl font-bold">
            {i.isEgg
              ? t.common.eggOf(i.speciesName)
              : i.isNicknamed
                ? `${i.nickname} (${i.speciesName})`
                : i.speciesName}{' '}
            {i.isShiny && <Icon name="sparkle" size={18} className="inline align-[-2px] text-yellow-300" />}
          </div>
          <div className="text-[13px] text-ink-300">
            #{pad3(i.species)} · {t.common.level(i.level)}
          </div>
        </div>
        <span
          className={`relative mt-3 flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold text-ink-950 ${
            f === 'goes' ? 'bg-ok' : 'bg-bad'
          }`}
        >
          <Icon name={f === 'goes' ? 'check' : 'x'} size={13} strokeWidth={3} /> {statusText(t, f)}
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-5 pt-4 pb-5">
        {mon.target && (
          <div className="rounded-lg border border-ok/30 bg-ok/5 p-3 text-[13px]">
            <span className="text-ink-300">{t.adv.goesTo} </span>
            <span className="font-semibold">
              {targetName} · {t.pokemon.inBox(mon.target.box, mon.target.slot)}
            </span>
          </div>
        )}
        {mon.reasons.length > 0 && (
          <div className="space-y-2">
            {mon.reasons.map((r, k) => (
              <div
                key={k}
                className="rounded-lg border border-ink-700 bg-ink-850 p-3 text-[13px] leading-relaxed"
              >
                <p>{r.message}</p>
                {r.details && r.details.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-ink-300">
                    {r.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}

        {mon.item && (
          <div className="rounded-lg border border-ink-700 bg-ink-850 p-3 text-[13px] leading-relaxed">
            {mon.item.kept
              ? t.adv.itemKept(mon.item.to ?? mon.item.from ?? '')
              : t.adv.itemStays(mon.item.from ?? '')}
          </div>
        )}
        {tr && (
          <div className="rounded-lg border border-accent/30 bg-accent/5 p-3">
            <h4 className="mb-2 text-[12px] font-semibold tracking-wider text-accent">{t.adv.after}</h4>
            <dl className="grid grid-cols-[90px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
              <dt className="text-ink-300">{t.vc.natureLabel}</dt>
              <dd>{tr.nature}</dd>
              <dt className="text-ink-300">{t.vc.ability}</dt>
              <dd>
                {tr.ability}
                {tr.hiddenAbility && (
                  <span className="ml-1.5 rounded bg-accent/15 px-1.5 py-0.5 text-[11px] font-semibold text-accent">
                    {t.vc.hidden}
                  </span>
                )}
              </dd>
              <dt className="text-ink-300">{t.vc.ivsLabel}</dt>
              <dd>{t.vc.ivs(tr.guaranteedPerfectIvs)}</dd>
            </dl>
          </div>
        )}

        {i.moves.length > 0 && (
          <div>
            <h4 className="mb-2 text-[13px] font-semibold text-ink-200">{t.pokemon.moves}</h4>
            <div className="grid grid-cols-2 gap-1.5">
              {i.moves.map((mv) => (
                <span key={mv.id} className="truncate rounded-md bg-ink-800 px-2.5 py-1.5 text-[13px]">
                  {mv.name}
                </span>
              ))}
            </div>
          </div>
        )}

        <dl className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
          <dt className="text-ink-300">{t.pokemon.location}</dt>
          <dd>
            {mon.source.box
              ? t.pokemon.inBox(mon.source.box, mon.source.slot)
              : t.pokemon.inParty(mon.source.slot)}
          </dd>
          <dt className="text-ink-300">{t.pokemon.item}</dt>
          <dd>{i.heldItem ?? '—'}</dd>
          <dt className="text-ink-300">{t.pokemon.trainer}</dt>
          <dd>
            {i.otName} <span className="font-mono text-[12px] text-ink-300">{pad5(i.tid)}</span>
          </dd>
          <dt className="text-ink-300">{t.pokemon.origin}</dt>
          <dd>{i.originGame}</dd>
          <dt className="text-ink-300">{t.pokemon.language}</dt>
          <dd>{i.language}</dd>
        </dl>
      </div>
    </aside>
  )
}
