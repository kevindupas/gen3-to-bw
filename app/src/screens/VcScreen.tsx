import { getCurrentWebview } from '@tauri-apps/api/webview'
import { open } from '@tauri-apps/plugin-dialog'
import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../api'
import type { ConsoleOrigin } from '../bindings/ConsoleOrigin'
import type { ConsoleUpload } from '../bindings/ConsoleUpload'
import type { VcMon } from '../bindings/VcMon'
import type { VcReportDocument } from '../bindings/VcReportDocument'
import { GbCartridges } from '../components/Cartridges'
import { ConsoleModal, VcSendModal } from '../components/ConsoleModal'
import { GameEmblem } from '../components/GameEmblem'
import { Icon } from '../components/Icon'
import { EggBadge, Sprite } from '../components/Sprite'
import { Alert, Button, Rich, Spinner } from '../components/ui'
import { getT, useLang, useT } from '../i18n'
import { pad5 } from '../lib/ui'
import type { VcState } from '../lib/vc'

const EXTENSIONS = ['sav', 'SAV', 'dat']

/**
 * Gen 1/2 page: a Red, Blue, Yellow, Gold, Silver or Crystal save checked for Poké Transporter.
 * Read only: Poké Transporter does the transfer itself, from the 3DS Virtual Console.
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
  const [sending, setSending] = useState(false)
  // Last save sent to the 3DS (path and backup), to show it while that save stays on the page.
  const [sent, setSent] = useState<{ path: string; up: ConsoleUpload } | null>(null)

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
    void check(path)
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

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto p-4 @5xl:p-6">
      {vc.error != null && <Alert tone="bad">{errorMessage(vc.error, t)}</Alert>}

      {!doc ? (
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
          </div>
          <p className="border-t border-ink-700 px-5 py-3 text-[13px] text-ink-300">{t.vc.readOnly}</p>
        </section>
      ) : (
        <Report
          doc={doc}
          busy={busy}
          origin={vc.origin}
          sent={sent && sent.path === path ? sent.up : null}
          onRecheck={() => path && void check(path)}
          onPick={() => void pick()}
          onFrom3ds={plugin3ds ? () => setFromConsole(true) : null}
          onSend={plugin3ds && !vc.origin ? () => setSending(true) : null}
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

      {sending && doc && path && (
        <VcSendModal
          doc={doc}
          path={path}
          onClose={() => setSending(false)}
          onSent={(up) => {
            setSent({ path, up })
            notify(getT().vc.sentToast(up.backup))
          }}
        />
      )}
    </div>
  )
}

function Report({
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
  const box1 = doc.mons.filter((m) => m.inBox1)
  const others = doc.mons.filter((m) => !m.inBox1)
  const s = doc.save

  return (
    <div className="grid grid-cols-1 gap-4 @5xl:grid-cols-[minmax(0,1fr)_380px] @5xl:gap-5">
      <div className="min-w-0 space-y-4">
        <section className="rounded-2xl border border-ink-700 bg-ink-900">
          <header className="flex flex-wrap items-center gap-3 border-b border-ink-700 px-5 py-4">
            <h2 className="mr-auto text-lg font-semibold">{t.vc.box1}</h2>
            <Chip tone="ok" text={t.vc.ready(doc.summary.box1Ok)} />
            {doc.summary.box1Refused > 0 && <Chip tone="bad" text={t.vc.toFix(doc.summary.box1Refused)} />}
            <Button onClick={onRecheck} disabled={busy}>
              {busy ? <Spinner /> : <Icon name="refresh" size={16} />} {t.vc.recheck}
            </Button>
          </header>
          <div className="p-4 @5xl:p-5">
            {box1.length === 0 ? <Alert tone="warn">{t.vc.box1Empty}</Alert> : <MonGrid mons={box1} />}
          </div>
        </section>

        {others.length > 0 && (
          <section className="rounded-2xl border border-ink-700 bg-ink-900/70">
            <header className="border-b border-ink-700 px-5 py-4">
              <h2 className="text-lg font-semibold text-ink-200">{t.vc.others}</h2>
              <p className="text-[13px] text-ink-300">{t.vc.othersHint}</p>
            </header>
            <div className="p-4 opacity-80 @5xl:p-5">
              <MonGrid mons={others} />
            </div>
          </section>
        )}
      </div>

      <aside className="min-w-0 space-y-4 @5xl:sticky @5xl:top-0 @5xl:self-start">
        <section className="rounded-2xl border border-ink-700 bg-ink-900 p-5">
          <div className="flex items-center gap-4">
            <GameEmblem game={s.game} size={56} />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold">{s.gameName}</h2>
              <p className="truncate text-[13px] text-ink-300">
                {s.trainerName} · {pad5(s.tid)} · {s.playTime} · {t.common.pokemon(s.pokemonCount)}
              </p>
            </div>
          </div>
          <p className="mt-4 text-[13px] text-ink-200">{t.vc.origin(doc.transferGameName, s.language)}</p>
          {!s.languageDetected && <p className="mt-1 text-[12px] text-ink-300">{t.vc.languageGuessed}</p>}
          {origin && <p className="mt-1 text-[12px] text-ink-300">{t.vc.fromConsole(origin.backup)}</p>}
          {onSend && (
            <Button variant="primary" className="mt-4 w-full justify-center" onClick={onSend} disabled={busy}>
              <Icon name="arrow-right" size={16} strokeWidth={2.4} /> {t.vc.send}
            </Button>
          )}
          {sent && (
            <div className="mt-3">
              <Alert tone="ok">
                <Rich code="text-accent" text={t.vc.sent(sent.backup)} />
              </Alert>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={onPick} disabled={busy}>
              {t.vc.change}
            </Button>
            {onFrom3ds && (
              <Button onClick={onFrom3ds} disabled={busy}>
                <Icon name="download" size={16} /> {t.vc.from3ds}
              </Button>
            )}
            {doc.backupDir && (
              <Button variant="ghost" onClick={() => onReveal(doc.backupDir!)}>
                <Icon name="folder" size={16} /> {t.common.showInFinder}
              </Button>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-ink-700 bg-ink-900 p-5">
          <h3 className="mb-3 text-[12px] font-semibold tracking-wider text-ink-300">{t.vc.routeTitle}</h3>
          <ol className="space-y-2.5 text-[13px] leading-relaxed text-ink-200">
            {t.vc.route.map((step, i) => (
              <li key={step} className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink-800 text-[11px] font-semibold text-ink-300">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-4">
            <Alert tone="warn">{t.vc.oneWay}</Alert>
          </div>
        </section>

        {doc.warnings.map((w) => (
          <Alert key={w} tone="warn">
            {w}
          </Alert>
        ))}
        <p className="px-1 text-[12px] text-ink-300">{t.vc.readOnly}</p>
      </aside>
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

function MonGrid({ mons }: { mons: VcMon[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-2 @[1500px]:grid-cols-3">
      {mons.map((m) => (
        <MonCard key={m.id} m={m} />
      ))}
    </div>
  )
}

function MonCard({ m }: { m: VcMon }) {
  const t = useT()
  const ok = m.status === 'ok'
  const info = m.info
  const where = m.source.box != null ? t.common.box(m.source.box) : t.common.party
  return (
    <div className={`flex gap-3 rounded-xl border bg-ink-850 p-3 ${ok ? 'border-ink-700' : 'border-bad/40'}`}>
      <div className="relative h-14 w-14 shrink-0 self-start">
        <Sprite species={info.species} shiny={info.isShiny} name={info.speciesName} size={56} />
        {info.isEgg && <EggBadge />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-semibold">
            {info.isEgg
              ? t.common.eggOf(info.speciesName)
              : info.isNicknamed
                ? info.nickname
                : info.speciesName}
          </span>
          {info.isNicknamed && !info.isEgg && (
            <span className="truncate text-[12px] text-ink-300">{info.speciesName}</span>
          )}
          {info.isShiny && (
            <Icon name="sparkle" size={14} className="shrink-0 text-warn" title={t.common.shiny} />
          )}
          <span className="ml-auto shrink-0 text-[12px] text-ink-300">{t.common.lv(info.level)}</span>
          <Icon
            name={ok ? 'check' : 'x'}
            size={16}
            strokeWidth={2.6}
            className={`shrink-0 ${ok ? 'text-ok' : 'text-bad'}`}
          />
        </div>
        <p className="text-[12px] text-ink-300">
          {where} · {m.source.slot}
        </p>
        {ok && m.transported ? (
          <p className="mt-1 text-[13px] text-ink-200">
            {t.vc.nature(m.transported.nature)} · {m.transported.ability}
            {m.transported.hiddenAbility && (
              <span className="ml-1.5 rounded bg-accent/15 px-1.5 py-0.5 text-[11px] font-semibold text-accent">
                {t.vc.hidden}
              </span>
            )}
          </p>
        ) : (
          m.reasons.map((r) => (
            <div key={r.code + r.message} className="mt-1 text-[13px] text-bad">
              {r.message}
              {r.details && r.details.length > 0 && (
                <ul className="mt-0.5 list-disc pl-4 text-[12px] text-ink-300">
                  {r.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
