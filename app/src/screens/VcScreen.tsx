import { getCurrentWebview } from '@tauri-apps/api/webview'
import { open } from '@tauri-apps/plugin-dialog'
import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../api'
import type { ConsoleOrigin } from '../bindings/ConsoleOrigin'
import type { ConsoleUpload } from '../bindings/ConsoleUpload'
import type { VcMon } from '../bindings/VcMon'
import type { VcReportDocument } from '../bindings/VcReportDocument'
import { Console3ds, GbCartridges } from '../components/Cartridges'
import { ConsoleModal, VcSendModal } from '../components/ConsoleModal'
import { GameEmblem } from '../components/GameEmblem'
import { Icon } from '../components/Icon'
import { SaveInfo } from '../components/SaveInfo'
import { EggBadge, Sprite } from '../components/Sprite'
import { TransferShow } from '../components/TransferShow'
import { Alert, Button, Rich, Spinner } from '../components/ui'
import { getT, useLang, useT } from '../i18n'
import { playSound, unlockSound } from '../lib/sound'
import { pad3, pad5 } from '../lib/ui'
import type { VcState } from '../lib/vc'

const EXTENSIONS = ['sav', 'SAV', 'dat']

/** Party, or a box number (1 = the box Poké Transporter sends). */
type View = 'party' | number

/**
 * Gen 1/2 page: a Red, Blue, Yellow, Gold, Silver or Crystal save checked for Poké Transporter.
 * The save itself is never changed. With the "Wireless 3DS" plugin, it can come from the 3DS
 * Virtual Console, or go into it.
 */
export function VcScreen({
  vc,
  notify,
  plugin3ds,
}: {
  vc: VcState
  notify: (message: string, ok?: boolean) => void
  plugin3ds: boolean
}) {
  const t = useT()
  const lang = useLang()
  const [hover, setHover] = useState(false)
  const { path, doc, docLang, busy, check } = vc
  const [fromConsole, setFromConsole] = useState(false)
  const [picking, setPicking] = useState(false)
  const [sendError, setSendError] = useState<unknown>(null)
  const [show, setShow] = useState<{ ready: boolean } | null>(null)
  const { sent, setSent } = vc

  // Drag and drop from the Finder: one save at a time (the first file).
  useEffect(() => {
    const un = getCurrentWebview().onDragDropEvent((event) => {
      const p = event.payload
      if (p.type === 'enter' || p.type === 'over') setHover(true)
      else if (p.type === 'leave') setHover(false)
      else if (p.type === 'drop') {
        setHover(false)
        if (p.paths.length > 0) void check(p.paths[0])
      }
    })
    return () => {
      void un.then((f) => f())
    }
  }, [check])

  // Language changed: the texts of the check follow (species, natures, reasons).
  const asked = useRef<string | null>(null)
  useEffect(() => {
    if (!path || !doc || busy || docLang === lang) return
    const key = `${path}|${lang}`
    if (asked.current === key) return
    asked.current = key
    void check(path, undefined, false)
  }, [path, doc, busy, docLang, lang, check])

  const pick = async () => {
    const picked = await open({
      multiple: false,
      directory: false,
      filters: [{ name: t.vc.fileFilter, extensions: EXTENSIONS }],
      title: t.vc.title,
    })
    if (typeof picked === 'string') void check(picked)
  }

  // Sending: the animation runs during the upload; its arrival waits for the read-back.
  const send = async (choice: ConsoleOrigin) => {
    if (!doc || !path) return
    unlockSound()
    setSendError(null)
    setShow({ ready: false })
    try {
      const up = await api.consoleUploadVc(choice, path, doc.transferGame, doc.transferLanguage)
      setSent({ path, up })
      setPicking(false)
      setShow({ ready: true })
    } catch (e) {
      setShow(null)
      setSendError(e)
      playSound('error')
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {vc.error != null && (
        <div className="px-4 pt-4">
          <Alert tone="bad">{errorMessage(vc.error, t)}</Alert>
        </div>
      )}

      {!doc || vc.step === 'save' ? (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 @5xl:p-6">
          <section
            className={`flex flex-1 flex-col rounded-2xl border-2 transition ${
              hover ? 'border-accent bg-accent/10' : 'border-ink-700 bg-ink-900'
            }`}
          >
            <header className="flex items-center justify-between gap-4 border-b border-ink-700 px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold">{t.vc.title}</h2>
                <p className="text-[12px] text-ink-300">{t.vc.hint}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {plugin3ds && (
                  <Button onClick={() => setFromConsole(true)} disabled={busy}>
                    <Icon name="download" size={16} /> {t.vc.from3ds}
                  </Button>
                )}
                <Button onClick={() => void pick()} disabled={busy}>
                  {t.vc.pick}
                </Button>
              </div>
            </header>
            <div className="flex flex-1 p-4 @5xl:p-5">
              {/* The save already checked: its card (another one can still be dropped or picked). */}
              {doc && path && !busy && !hover ? (
                <SaveInfo path={path} defaultOpen grow={false} />
              ) : (
                <div
                  className={`flex min-h-[260px] flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed py-5 text-center transition ${
                    hover ? 'border-accent text-accent' : 'border-ink-600 text-ink-300'
                  }`}
                >
                  {busy ? (
                    <span className="flex items-center gap-2 text-[15px]">
                      <Spinner /> {t.vc.checking}
                    </span>
                  ) : (
                    <>
                      <GbCartridges active={hover} />
                      <span className="mt-2 text-[16px] font-medium">{t.vc.drop}</span>
                      <span className="text-[13px]">{t.saves.orButton}</span>
                    </>
                  )}
                </div>
              )}
            </div>
            <p className="border-t border-ink-700 px-5 py-3 text-[13px] text-ink-300">{t.vc.readOnly}</p>
          </section>
          {doc && !busy && (
            <div className="flex justify-end">
              <Button variant="primary" onClick={() => vc.setStep('check')}>
                {t.saves.seePokemon} <Icon name="arrow-right" size={16} strokeWidth={2.4} />
              </Button>
            </div>
          )}
        </div>
      ) : (
        <Board
          key={path}
          doc={doc}
          busy={busy}
          origin={vc.origin}
          sent={sent && sent.path === path ? sent.up : null}
          onRecheck={() => path && void check(path)}
          onPick={() => void pick()}
          onFrom3ds={plugin3ds ? () => setFromConsole(true) : null}
          onSend={plugin3ds && !vc.origin ? () => setPicking(true) : null}
          onReveal={(dir) =>
            void api.reveal(dir).catch((e: unknown) => notify(errorMessage(e, getT()), false))
          }
        />
      )}

      {fromConsole && (
        <ConsoleModal
          vc
          onClose={() => setFromConsole(false)}
          onLoaded={(d) => {
            setFromConsole(false)
            void check(d.path, d.origin)
          }}
        />
      )}

      {picking && doc && (
        <VcSendModal
          doc={doc}
          error={sendError}
          onClose={() => {
            setPicking(false)
            setSendError(null)
          }}
          onSend={(choice) => void send(choice)}
        />
      )}

      {show && doc && (
        <TransferShow
          mons={doc.mons.filter((m) => m.inBox1 && m.status === 'ok')}
          games={[doc.save.game]}
          bwGame=""
          bwName=""
          target={<Console3ds />}
          texts={{
            running: t.vc.showRunning,
            writing: t.vc.showWriting,
            arrived: t.vc.showArrived(doc.summary.box1Ok),
            verified: t.vc.showVerified,
          }}
          ready={show.ready}
          onArrived={() => playSound('success')}
          onClose={() => {
            setShow(null)
            if (sent) notify(getT().vc.sentToast(sent.up.backup))
          }}
        />
      )}
    </div>
  )
}

function Board({
  doc,
  busy,
  origin,
  sent,
  onRecheck,
  onPick,
  onFrom3ds,
  onSend,
  onReveal,
}: {
  doc: VcReportDocument
  busy: boolean
  origin: ConsoleOrigin | null
  sent: ConsoleUpload | null
  onRecheck: () => void
  onPick: () => void
  /** `null`: the "Wireless 3DS" plugin is off. */
  onFrom3ds: (() => void) | null
  /** `null`: plugin off, or the save already comes from the 3DS. */
  onSend: (() => void) | null
  onReveal: (dir: string) => void
}) {
  const t = useT()
  const s = doc.save
  const [view, setView] = useState<View>(1)
  const [focusId, setFocusId] = useState<string | null>(null)

  // Escape closes the details.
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
  const title = view === 'party' ? t.common.party : (boxes[view - 1]?.name ?? t.common.box(view))
  const focus = doc.mons.find((m) => m.id === focusId) ?? null
  const step = (d: number) => {
    if (view === 'party') return setView(d > 0 ? 1 : boxes.length)
    const n = view + d
    setView(n < 1 || n > boxes.length ? 'party' : n)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* ---- The save, and what to do with it ---- */}
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-ink-700 px-4 py-2.5">
        <GameEmblem game={s.game} size={36} />
        <div className="min-w-0">
          <div className="truncate font-semibold">{s.gameName}</div>
          <div className="truncate text-[12px] text-ink-300">
            {s.trainerName} · {pad5(s.tid)} · {s.playTime} · {t.common.pokemon(s.pokemonCount)}
          </div>
        </div>
        <span className="flex-1" />
        <Chip tone="ok" text={t.vc.ready(doc.summary.box1Ok)} />
        {doc.summary.box1Refused > 0 && <Chip tone="bad" text={t.vc.toFix(doc.summary.box1Refused)} />}
        <Button onClick={onRecheck} disabled={busy} title={t.vc.recheck}>
          {busy ? <Spinner /> : <Icon name="refresh" size={16} />}
          <span className="hidden @6xl:inline">{t.vc.recheck}</span>
        </Button>
        <Button onClick={onPick} disabled={busy}>
          {t.vc.change}
        </Button>
        {onFrom3ds && (
          <Button onClick={onFrom3ds} disabled={busy}>
            <Icon name="download" size={16} /> {t.vc.from3ds}
          </Button>
        )}
        {onSend && (
          <Button variant="primary" onClick={onSend} disabled={busy}>
            {t.vc.send} <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        )}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[140px_minmax(0,1fr)_280px] gap-3 p-3 @5xl:grid-cols-[170px_minmax(0,1fr)_330px] @6xl:gap-4 @6xl:p-4 @7xl:grid-cols-[190px_minmax(0,1fr)_380px]">
        {/* ---- Left: the boxes ---- */}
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
              sent={b.index === 1}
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
          <div
            className={`shrink-0 border-b border-ink-700 px-4 py-2 text-[13px] ${
              view === 1 ? 'bg-accent/10 text-accent' : 'text-ink-300'
            }`}
          >
            {view === 1 ? (shown.length === 0 ? t.vc.box1Empty : t.vc.box1) : t.vc.othersHint}
          </div>
          {/* Square cells: the grid follows the space available in width AND height. */}
          <div className="box-bg min-h-0 flex-1 p-2 [container-type:size] @6xl:p-3">
            <div
              className="mx-auto grid grid-cols-5 gap-1.5"
              style={{ width: 'min(100cqw, calc(100cqh * 1.2))' }}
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

        {/* ---- Right: details, or the route ---- */}
        <div className="flex min-h-0 flex-col">
          {focus ? (
            <DetailPanel mon={focus} game={s.game} onClose={() => setFocusId(null)} />
          ) : (
            <aside className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto rounded-2xl border border-ink-700 bg-ink-900 p-5">
              <div className="text-[13px] text-ink-200">
                {t.vc.origin(doc.transferGameName, s.language)}
                {!s.languageDetected && (
                  <p className="mt-1 text-[12px] text-ink-300">{t.vc.languageGuessed}</p>
                )}
                {origin && <p className="mt-1 text-[12px] text-ink-300">{t.vc.fromConsole(origin.backup)}</p>}
              </div>
              {sent && (
                <Alert tone="ok">
                  <Rich code="text-accent" text={t.vc.sent(sent.backup)} />
                </Alert>
              )}
              <p className="flex items-center gap-2 text-[13px] text-ink-300">
                <Icon name="pointer" size={16} className="shrink-0 text-ink-500" /> {t.pokemon.clickOne}
              </p>
              <div>
                <h3 className="mb-3 text-[12px] font-semibold tracking-wider text-ink-300">
                  {t.vc.routeTitle}
                </h3>
                <ol className="space-y-2.5 text-[13px] leading-relaxed text-ink-200">
                  {t.vc.route.map((r, i) => (
                    <li key={r} className="flex gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink-800 text-[11px] font-semibold text-ink-300">
                        {i + 1}
                      </span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <Alert tone="warn">{t.vc.oneWay}</Alert>
              {doc.warnings.map((w) => (
                <Alert key={w} tone="warn">
                  {w}
                </Alert>
              ))}
              <div className="mt-auto flex items-center gap-2">
                <p className="flex-1 text-[12px] text-ink-300">{t.vc.readOnly}</p>
                {doc.backupDir && (
                  <Button variant="ghost" className="shrink-0" onClick={() => onReveal(doc.backupDir!)}>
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
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <path
          d={dir === 'left' ? 'M11 3.5 5.5 9l5.5 5.5' : 'M7 3.5 12.5 9 7 14.5'}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  )
}

function BoxRow({
  name,
  mons,
  active,
  sent = false,
  onClick,
}: {
  name: string
  mons: VcMon[]
  active: boolean
  /** Box 1: the one Poké Transporter sends. */
  sent?: boolean
  onClick: () => void
}) {
  const t = useT()
  const bad = mons.filter((m) => m.status !== 'ok').length
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[34px] shrink-0 items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition ${
        active ? 'bg-ink-700 font-semibold text-ink-100' : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
      } ${mons.length === 0 ? 'opacity-45' : ''}`}
    >
      <span className={`min-w-0 flex-1 truncate ${sent ? 'text-accent' : ''}`}>{name}</span>
      {sent && (
        <span className="hidden shrink-0 rounded bg-accent/15 px-1.5 text-[11px] font-semibold text-accent @6xl:inline">
          {t.vc.sentTag}
        </span>
      )}
      {bad > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-bad" title={t.vc.toFix(bad)} />}
      <span className="shrink-0 text-[12px] font-normal text-ink-300 tabular-nums">{mons.length}</span>
    </button>
  )
}

function MonCell({ mon, focused, onFocus }: { mon: VcMon; focused: boolean; onFocus: () => void }) {
  const t = useT()
  const ok = mon.status === 'ok'
  const i = mon.info
  return (
    <button
      type="button"
      onClick={onFocus}
      title={`${i.isEgg ? t.common.eggOf(i.speciesName) : i.speciesName} · ${
        ok ? (mon.inBox1 ? t.vc.statusOk : t.vc.statusStays) : t.vc.statusRefused
      }`}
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

function DetailPanel({ mon, game, onClose }: { mon: VcMon; game: string; onClose: () => void }) {
  const t = useT()
  const i = mon.info
  const ok = mon.status === 'ok'
  const tr = mon.transported
  const status = !ok ? t.vc.statusRefused : mon.inBox1 ? t.vc.statusOk : t.vc.statusStays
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
            !ok ? 'bg-bad' : mon.inBox1 ? 'bg-ok' : 'bg-ink-300'
          }`}
        >
          <Icon name={ok ? 'check' : 'x'} size={13} strokeWidth={3} /> {status}
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-5 pt-4 pb-5">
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

        {tr && (
          <div className="rounded-lg border border-accent/30 bg-accent/5 p-3">
            <h4 className="mb-2 text-[12px] font-semibold tracking-wider text-accent">{t.vc.after}</h4>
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
