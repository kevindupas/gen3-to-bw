import { getCurrentWebview } from '@tauri-apps/api/webview'
import { open } from '@tauri-apps/plugin-dialog'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, errorMessage } from '../api'
import type { SaveSummary } from '../bindings/SaveSummary'
import { Cartridges } from '../components/Cartridges'
import { ConsoleModal } from '../components/ConsoleModal'
import { Icon } from '../components/Icon'
import { SaveCard } from '../components/SaveCard'
import { Alert, Button, Spinner } from '../components/ui'
import { formatTime, getLang, getT, useT, type Dict } from '../i18n'
import { fileName } from '../lib/ui'
import type { AppState } from '../state'

const EXTENSIONS = ['sav', 'dsv', 'SAV']

type Side = 'gen3' | 'bw' | null

export function SavesScreen({ app, onNext }: { app: AppState; onNext: () => void }) {
  const t = useT()
  const [hover, setHover] = useState<Side>(null)
  /** Built when rendered, so that it follows the language. */
  const [dropNote, setDropNote] = useState<{ text: (t: Dict) => string } | null>(null)
  const { saves, updateSaves, inventory } = app
  // Several Gen 3 saves: only one card open at a time (the last one added by default).
  const [openPath, setOpenPath] = useState<string | null>(null)
  // The "added" confirmation is shown once the save has really been read (its game is known).
  const { notify } = app
  const [fromConsole, setFromConsole] = useState(false)
  /** Last backup made with the button. */
  const [backup, setBackup] = useState<{ dir: string; at: Date } | null>(null)
  const [backingUp, setBackingUp] = useState(false)
  const pending = useRef(new Set<string>())
  const expect = useCallback((paths: string[]) => {
    for (const p of paths) pending.current.add(p)
    if (paths.length) setOpenPath(paths[paths.length - 1])
  }, [])

  useEffect(() => {
    if (app.error != null) pending.current.clear()
    if (!inventory || pending.current.size === 0) return
    const all = [...inventory.gen3Saves, ...(inventory.bwSave ? [inventory.bwSave] : [])]
    const done = all.filter((sv) => pending.current.has(sv.path))
    if (done.length === 0) return
    for (const sv of done) pending.current.delete(sv.path)
    const t = getT().saves
    notify(
      done.length === 1
        ? t.added(done[0].gameName, done[0].trainerName)
        : t.addedMany(done.map((sv) => sv.gameName)),
    )
  }, [inventory, app.error, notify])

  // Drag and drop from the Finder. The column under the pointer lights up; Rust tells the kind of each
  // file from its size (128 KB → Gen 3, 512 KB → Black/White).
  useEffect(() => {
    const sideAt = (x: number): Side => (x / window.devicePixelRatio < window.innerWidth / 2 ? 'gen3' : 'bw')
    const un = getCurrentWebview().onDragDropEvent(async (event) => {
      const p = event.payload
      if (p.type === 'enter' || p.type === 'over') setHover(sideAt(p.position.x))
      else if (p.type === 'leave') setHover(null)
      else if (p.type === 'drop') {
        const side = sideAt(p.position.x)
        setHover(null)
        try {
          const classified = await api.classifySaves(p.paths)
          const gen3 = classified.filter((c) => c.kind === 'gen3').map((c) => c.path)
          const bw = classified.filter((c) => c.kind === 'bw').map((c) => c.path)
          const unknown = classified.filter((c) => c.kind === 'unknown').map((c) => fileName(c.path))
          const text = ({ saves: t }: Dict) =>
            [
              side === 'gen3' && bw.length > 0 && t.dropBwOnLeft(fileName(bw[0])),
              side === 'bw' && gen3.length > 0 && t.dropGen3OnRight(gen3.map(fileName)),
              bw.length > 1 && t.dropOneBw(fileName(bw[0])),
              unknown.length > 0 && t.dropUnknown(unknown),
            ]
              .filter(Boolean)
              .join(' ')
          setDropNote({ text })
          if (gen3.length || bw.length) {
            expect([...gen3, ...bw.slice(0, 1)])
            updateSaves((s) => ({ ...s, gen3: [...new Set([...s.gen3, ...gen3])], bw: bw[0] ?? s.bw }))
          }
        } catch (e) {
          setDropNote({ text: (t) => errorMessage(e, t) })
        }
      }
    })
    return () => {
      void un.then((f) => f())
    }
  }, [updateSaves, expect])

  const filters = [{ name: t.saves.fileFilter, extensions: EXTENSIONS }]

  const addGen3 = async () => {
    const picked = await open({ multiple: true, directory: false, filters, title: t.saves.gen3Title })
    if (!picked) return
    const list = Array.isArray(picked) ? picked : [picked]
    const fresh = list.filter((p) => !saves.gen3.includes(p))
    if (fresh.length === 0) return notify(t.saves.alreadyListed)
    expect(fresh)
    updateSaves((s) => ({ ...s, gen3: [...new Set([...s.gen3, ...list])] }))
  }

  const pickBw = async () => {
    const picked = await open({
      multiple: false,
      directory: false,
      filters,
      title: t.saves.bwTitle,
    })
    if (typeof picked !== 'string') return
    if (picked === saves.bw) return notify(t.saves.alreadyLoaded)
    expect([picked])
    updateSaves((s) => ({ ...s, bw: picked }))
  }

  // When the CLI reads the saves, it always starts with a dated, checked copy (SHA-256).
  const createBackup = async () => {
    setBackingUp(true)
    try {
      const doc = await api.loadSaves(
        {
          gen3: saves.gen3,
          bw: saves.bw,
          games: Object.entries(saves.games).map(([path, game]) => ({ path, game })),
        },
        getLang(),
      )
      if (!doc.backupDir) throw new Error(getT().saves.noBackup)
      const n = saves.gen3.length + (saves.bw ? 1 : 0)
      setBackup({ dir: doc.backupDir, at: new Date() })
      notify(getT().saves.backupDone(n))
    } catch (e) {
      const t = getT()
      notify(t.saves.backupFailed(errorMessage(e, t)), false)
    } finally {
      setBackingUp(false)
    }
  }

  const summaryFor = (path: string): SaveSummary | undefined =>
    inventory?.gen3Saves.find((s) => s.path === path) ??
    (inventory?.bwSave?.path === path ? inventory.bwSave : undefined)

  const canContinue = !!inventory && !!inventory.bwSave
  const total = inventory?.mons.length ?? 0

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-scroll p-4 @5xl:overflow-visible @5xl:p-6">
      {dropNote?.text(t) && <Alert tone="warn">{dropNote.text(t)}</Alert>}

      <div className="grid grid-cols-1 gap-4 @5xl:min-h-0 @5xl:flex-1 @5xl:grid-cols-[1fr_auto_1fr] @5xl:gap-5">
        {/* Left: Gen 3 saves */}
        <Column
          kind="gba"
          title={t.saves.gen3Title}
          hint={t.saves.gen3Hint}
          active={hover === 'gen3'}
          action={
            <Button className="shrink-0" onClick={addGen3}>
              {saves.gen3.length ? t.saves.addSave : t.saves.pickSaves}
            </Button>
          }
          empty={saves.gen3.length === 0}
          emptyText={t.saves.gen3Drop}
        >
          {saves.gen3.map((path) => (
            <SaveCard
              key={path}
              path={path}
              open={saves.gen3.length === 1 || path === (openPath ?? saves.gen3[saves.gen3.length - 1])}
              onToggle={
                saves.gen3.length > 1
                  ? () =>
                      setOpenPath((cur) => ((cur ?? saves.gen3[saves.gen3.length - 1]) === path ? '' : path))
                  : undefined
              }
              summary={summaryFor(path)}
              mons={app.mons.filter((m) => m.source.saveId === summaryFor(path)?.id)}
              game={saves.games[path]}
              onGame={(g) => {
                updateSaves((s) => ({ ...s, games: { ...s.games, [path]: g } }))
                notify(t.saves.gameSet)
              }}
              onRemove={() => {
                updateSaves((s) => {
                  const games = { ...s.games }
                  delete games[path]
                  return { ...s, gen3: s.gen3.filter((p) => p !== path), games }
                })
                notify(t.saves.removed)
              }}
            />
          ))}
        </Column>

        {/* Arrow in the middle */}
        <div className="flex items-center justify-center gap-3 text-ink-300 @5xl:flex-col @5xl:gap-2">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-ink-600 bg-ink-900 text-accent">
            <Icon name="arrow-right" size={26} className="rotate-90 @5xl:rotate-0" />
          </div>
          <span className="text-[12px]">{total > 0 ? t.common.pokemon(total) : t.saves.transfer}</span>
        </div>

        {/* Right: Black/White save */}
        <Column
          kind="ds"
          title={t.saves.bwTitle}
          hint={t.saves.bwHint}
          active={hover === 'bw'}
          action={
            <div className="flex shrink-0 gap-2">
              {app.plugin3ds && (
                <Button onClick={() => setFromConsole(true)}>
                  <Icon name="download" size={16} /> {t.saves.from3ds}
                </Button>
              )}
              <Button onClick={pickBw}>{saves.bw ? t.saves.change : t.saves.pickSave}</Button>
            </div>
          }
          empty={!saves.bw}
          emptyText={t.saves.bwDrop}
        >
          {saves.bw && (
            <SaveCard
              path={saves.bw}
              summary={summaryFor(saves.bw)}
              boxes={inventory?.bwBoxes ?? null}
              bw
              onRemove={() => {
                updateSaves((s) => ({ ...s, bw: null }))
                notify(t.saves.bwRemoved)
              }}
            />
          )}
        </Column>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-ink-300">
          {backup ? t.saves.lastBackup(formatTime(backup.at)) : t.saves.neverModified}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {backup && (
            <Button
              variant="ghost"
              onClick={() =>
                void api.reveal(backup.dir).catch((e: unknown) => notify(errorMessage(e, getT()), false))
              }
            >
              <Icon name="folder" size={16} /> {t.common.showInFinder}
            </Button>
          )}
          <Button
            onClick={() => void createBackup()}
            disabled={!inventory || !!app.busy || backingUp}
            title={t.saves.backupTip}
          >
            {backingUp ? <Spinner /> : <Icon name="shield" size={16} />} {t.saves.createBackup}
          </Button>
          <Button variant="primary" disabled={!canContinue} onClick={onNext}>
            {t.saves.seePokemon} <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        </div>
      </div>

      {fromConsole && (
        <ConsoleModal
          onClose={() => setFromConsole(false)}
          onLoaded={(d) => {
            setFromConsole(false)
            app.setBwConsole({ path: d.path, origin: d.origin })
            notify(t.saves.fetched(d.origin.backup))
            expect([d.path])
            updateSaves((s) => ({ ...s, bw: d.path }))
          }}
        />
      )}
    </div>
  )
}

function Column({
  kind,
  title,
  hint,
  active,
  action,
  empty,
  emptyText,
  children,
}: {
  kind: 'gba' | 'ds'
  title: string
  hint: string
  active: boolean
  action: ReactNode
  empty: boolean
  emptyText: string
  children: ReactNode
}) {
  const t = useT()
  return (
    <section
      className={`flex flex-col rounded-2xl border-2 transition @5xl:min-h-0 ${
        active ? 'border-accent bg-accent/10' : 'border-ink-700 bg-ink-900'
      }`}
    >
      <header className="flex items-center justify-between gap-4 border-b border-ink-700 px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-[12px] text-ink-300">{hint}</p>
        </div>
        {action}
      </header>
      <div className="space-y-4 p-4 @5xl:min-h-0 @5xl:flex-1 @5xl:overflow-y-scroll @5xl:p-5">
        {empty ? (
          <div
            className={`flex h-full min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed py-5 text-center transition ${
              active ? 'border-accent text-accent' : 'border-ink-600 text-ink-300'
            }`}
          >
            <Cartridges kind={kind} active={active} />
            <span className="mt-2 text-[16px] font-medium">{emptyText}</span>
            <span className="text-[13px]">{t.saves.orButton}</span>
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  )
}
