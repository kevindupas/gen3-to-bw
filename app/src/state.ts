import { useCallback, useMemo, useRef, useState } from 'react'
import { api } from './api'
import type { ConsoleOrigin } from './bindings/ConsoleOrigin'
import type { MonFix } from './bindings/MonFix'
import type { MonResult } from './bindings/MonResult'
import type { ReportDocument } from './bindings/ReportDocument'
import type { SavesInput } from './bindings/SavesInput'
import type { TransferInput } from './bindings/TransferInput'
import { getLang, getT, type Dict } from './i18n'
import { playSound, unlockSound } from './lib/sound'
import type { Filter } from './lib/ui'

export type Screen = 'saves' | 'pokemon' | 'bw' | 'transfer'

export type Saves = { gen3: string[]; bw: string | null; games: Record<string, string> }
export type Fixes = Record<string, MonFix>

function toInput(s: Saves): SavesInput {
  return {
    gen3: s.gen3,
    bw: s.bw,
    games: Object.entries(s.games).map(([path, game]) => ({ path, game })),
  }
}

/** Selection cut down to the number of slots: what was already ticked stays, the extra is ignored. */
function limit(prev: Set<string>, next: Set<string>, capacity: number | null): Set<string> {
  if (capacity === null || next.size <= capacity || next.size <= prev.size) return next
  const kept = [...next].filter((id) => prev.has(id))
  const added = [...next].filter((id) => !prev.has(id))
  return new Set([...kept, ...added.slice(0, Math.max(0, capacity - kept.length))])
}

/**
 * Analysis read again in another language once the save is written. The journal now gives the written
 * Pokémon as already transferred: they keep the status they had, only their texts change.
 */
function keepStatuses(before: ReportDocument, fresh: ReportDocument): ReportDocument {
  const old = new Map(before.mons.map((m) => [m.id, m]))
  return {
    ...fresh,
    summary: before.summary,
    mons: fresh.mons.map((m) => {
      const o = old.get(m.id)
      if (!o || o.status !== 'ok' || m.status === 'ok') return m
      if (o.fixesApplied.length > 0 && m.fixesApplied.length === 0) return o
      return { ...m, status: o.status, reasons: o.reasons, target: o.target, duplicateOf: o.duplicateOf }
    }),
  }
}

/** Current task; its text is in i18n (`busy`). */
export type Busy = keyof Dict['busy']

const PLUGIN_3DS_KEY = 'gen3-to-bw.plugin-3ds'
const KEEP_NAMES_KEY = 'gen3-to-bw.keep-box-names'

/**
 * App state.
 * - `inventory`: `list` (save cards, Black/White boxes).
 * - `analysis`: `plan` on every Pokémon, for the badges.
 * - `simulation`: `plan` on the selection (target slots), outdated as soon as the selection changes.
 * - `result`: `apply`.
 * - `fixes`: requested fixes (HM moves, Mail), applied by the CLI to a copy of each Pokémon.
 */
export function useAppState() {
  /** Language of the texts in `inventory` and `analysis`. */
  const [dataLang, setDataLang] = useState(getLang)
  const [saves, setSaves] = useState<Saves>({ gen3: [], bw: null, games: {} })
  const [inventory, setInventory] = useState<ReportDocument | null>(null)
  const [analysis, setAnalysis] = useState<ReportDocument | null>(null)
  const [simulation, setSimulation] = useState<ReportDocument | null>(null)
  const [result, setResult] = useState<ReportDocument | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  // 2 (default): box 1 is left alone. 1, if the user wants it: the first batch goes straight to box 1;
  // if it is in use, the CLI moves its contents to an empty box.
  const [startBox, setStartBoxRaw] = useState(2)
  /** Short messages, the last 3 at most. */
  const [toasts, setToasts] = useState<{ id: number; message: string; ok: boolean }[]>([])
  const toastId = useRef(0)
  const notify = useCallback((message: string, ok = true) => {
    const id = ++toastId.current
    setToasts((list) => [...list.filter((t) => t.message !== message), { id, message, ok }].slice(-3))
  }, [])
  const hideToast = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])
  /** Box 1 option just turned on: the next simulation announces the outcome. */
  const announceBox1 = useRef(false)
  /** Keep the box names instead of renaming them "Send N". */
  const [keepBoxNames, setKeepBoxNamesRaw] = useState(() => localStorage.getItem(KEEP_NAMES_KEY) === '1')
  /** Full-screen animation while writing. `message`: toast shown on closing, once the save is checked. */
  const [show, setShow] = useState<{
    doc: ReportDocument
    message: ((t: Dict) => string) | null
  } | null>(null)
  const [fixes, setFixesRaw] = useState<Fixes>({})
  /** Gen 3 save shown on the Pokémon screen (picked in the list on the left). */
  const [currentSave, setCurrentSave] = useState(0)
  /** Filter of the Pokémon screen. */
  const [pokemonFilter, setPokemonFilter] = useState<Filter>('all')
  /** 3DS plugin (ftpd + Checkpoint): on by default, can be turned off from the Plugins page. */
  const [plugin3ds, setPlugin3dsState] = useState(() => localStorage.getItem(PLUGIN_3DS_KEY) !== '0')
  const setPlugin3ds = useCallback(
    (on: boolean) => {
      setPlugin3dsState(on)
      localStorage.setItem(PLUGIN_3DS_KEY, on ? '1' : '0')
      const t = getT().plugins.console
      notify(on ? t.enabled : t.disabled)
    },
    [notify],
  )
  /** Black/White save fetched from the 3DS (ftpd): where it comes from, to send the written save back. */
  const [bwConsole, setBwConsole] = useState<{ path: string; origin: ConsoleOrigin } | null>(null)
  const [busy, setBusy] = useState<Busy | null>(null)
  /** Raw error, turned into text when rendered. */
  const [error, setError] = useState<unknown>(null)
  const loadId = useRef(0)

  /** Available slots: completely empty, unlocked boxes. Null without an analysed Black/White save. */
  const capacity = useMemo(() => {
    const unlocked = analysis?.transporterPlan?.unlockedBoxes
    if (!analysis?.bwBoxes || unlocked === undefined) return null
    const empty = analysis.bwBoxes.filter(
      (b) => b.box >= startBox && b.box <= unlocked && b.occupied.length === 0,
    )
    return empty.length * (analysis.bwSave?.boxSlotCount || 30)
  }, [analysis, startBox])

  const reload = useCallback(
    async (next: Saves, box = startBox, fx: Fixes = fixes) => {
      const id = ++loadId.current
      const lang = getLang()
      setSimulation(null)
      setResult(null)
      setError(null)
      if (next.gen3.length === 0) {
        setInventory(null)
        setAnalysis(null)
        setSelected(new Set())
        setBusy(null)
        // Without a Gen 3 save the CLI can't be called yet: the Black/White save is read with them.
        return
      }
      setBusy('reading')
      setDataLang(lang)
      try {
        const inv = await api.loadSaves(toInput(next), lang)
        if (id !== loadId.current) return
        setInventory(inv)
        let source: MonResult[] = inv.mons
        let places: number | null = null
        if (next.bw) {
          setBusy('analysing')
          const all = await api.plan(
            { saves: toInput(next), only: null, startBox: box, keepBoxNames, fixes: fx },
            lang,
          )
          if (id !== loadId.current) return
          setAnalysis(all)
          source = all.mons
          places = all.summary?.freeSlotsBefore ?? null
        } else {
          setAnalysis(null)
        }
        // By default: everything that can go through, within the number of slots.
        const all = source.filter((m) => m.status === 'ok' || m.status === 'listed').map((m) => m.id)
        setSelected(limit(new Set(), new Set(all), places))
        if (places !== null) notify(getT().toasts.analysed(all.length, places), places > 0)
      } catch (e) {
        if (id !== loadId.current) return
        setError(e)
        setInventory(null)
        setAnalysis(null)
      } finally {
        if (id === loadId.current) setBusy(null)
      }
    },
    [startBox, keepBoxNames, fixes, notify],
  )

  const updateSaves = useCallback(
    (fn: (s: Saves) => Saves) => {
      const next = fn(saves)
      setSaves(next)
      // Another Black/White save: the box 1 option has to be chosen again.
      const box = next.bw === saves.bw ? startBox : 2
      setStartBoxRaw(box)
      void reload(next, box)
    },
    [saves, reload, startBox],
  )

  const transferInput = useCallback(
    (): TransferInput => ({ saves: toInput(saves), only: [...selected], startBox, keepBoxNames, fixes }),
    [saves, selected, startBox, keepBoxNames, fixes],
  )

  /**
   * Fixes one or more Pokémon (or removes their fix), then runs the analysis again.
   * A Pokémon that becomes transferable is ticked; one that no longer is gets unticked.
   */
  const setFixes = useCallback(
    async (changes: Record<string, MonFix | null>) => {
      const next: Fixes = { ...fixes }
      for (const [id, fix] of Object.entries(changes)) {
        if (fix) next[id] = fix
        else delete next[id]
      }
      setFixesRaw(next)
      setSimulation(null)
      setResult(null)
      setError(null)
      if (!saves.bw) return
      const id = ++loadId.current
      setBusy('fixing')
      try {
        const all = await api.plan(
          { saves: toInput(saves), only: null, startBox, keepBoxNames, fixes: next },
          getLang(),
        )
        if (id !== loadId.current) return
        setAnalysis(all)
        setSelected((prev) => {
          const s = new Set(prev)
          for (const m of all.mons) {
            if (!(m.id in changes)) continue
            if (m.status === 'ok') s.add(m.id)
            else s.delete(m.id)
          }
          return limit(prev, s, capacity)
        })
        const asked = Object.keys(changes).filter((k) => changes[k])
        const ok = all.mons.filter((m) => asked.includes(m.id) && m.status === 'ok').length
        const ko = asked.length - ok
        const t = getT().fix
        if (ok > 0) notify(t.done(ok))
        if (ko > 0) notify(t.stillRefused(ko), false)
        if (asked.length === 0) notify(t.undone)
      } catch (e) {
        if (id === loadId.current) setError(e)
      } finally {
        if (id === loadId.current) setBusy(null)
      }
    },
    [fixes, saves, startBox, keepBoxNames, capacity, notify],
  )

  const simulate = useCallback(async () => {
    setBusy('simulating')
    setError(null)
    try {
      const doc = await api.plan(transferInput(), getLang())
      setSimulation(doc)
      const t = getT().toasts
      if (announceBox1.current) {
        const tp = doc.transporterPlan
        if (tp?.box1MovedTo) notify(t.box1Freed(tp.box1Occupied, tp.box1MovedTo))
        else if (tp && tp.box1Occupied > 0) notify(t.box1NotFreed, false)
        else notify(t.box1First)
      } else if (doc.summary && doc.summary.missing > 0) {
        notify(t.missing(doc.summary.missing), false)
      } else if (doc.summary) {
        notify(t.simulated(doc.summary.transferred, doc.transporterPlan?.passCount ?? 0))
      }
    } catch (e) {
      setError(e)
    } finally {
      announceBox1.current = false
      setBusy(null)
    }
  }, [transferInput, notify])

  const write = useCallback(
    async (output: string) => {
      unlockSound()
      setBusy('writing')
      setError(null)
      if (simulation) setShow({ doc: simulation, message: null })
      try {
        const doc = await api.apply(transferInput(), output, getLang())
        setResult(doc)
        if (doc.apply?.verified) {
          const { written } = doc.apply
          const moved = doc.transporterPlan?.box1MovedTo ?? null
          const message = (t: Dict) => t.toasts.written(written, moved)
          setShow((s) => s && { ...s, message })
        } else {
          setShow(null)
          playSound('error')
          const t = getT().toasts
          notify(doc.apply ? t.checkFailed : t.notWritten, false)
        }
        return doc
      } catch (e) {
        setShow(null)
        playSound('error')
        setError(e)
        return null
      } finally {
        setBusy(null)
      }
    },
    [transferInput, simulation, notify],
  )

  const setSelection = useCallback(
    (fn: (s: Set<string>) => Set<string>) => {
      setSelected((prev) => limit(prev, fn(new Set(prev)), capacity))
      setSimulation(null)
      setResult(null)
    },
    [capacity],
  )

  const setStartBox = useCallback((n: number) => {
    announceBox1.current = n === 1
    setStartBoxRaw(n)
    setSimulation(null)
    setResult(null)
  }, [])

  const setKeepBoxNames = useCallback(
    (on: boolean) => {
      setKeepBoxNamesRaw(on)
      localStorage.setItem(KEEP_NAMES_KEY, on ? '1' : '0')
      setSimulation(null)
      setResult(null)
      const t = getT().toasts
      notify(on ? t.namesKept : t.namesChanged)
    },
    [notify],
  )

  /**
   * Language changed: reads the CLI texts again (names, reasons, warnings, report) without touching the
   * selection, the options or a finished result. Read-only calls: nothing is ever written to a save here.
   */
  const refreshLanguage = useCallback(async () => {
    if (!inventory) return reload(saves)
    const id = ++loadId.current
    const lang = getLang()
    const stale = () => id !== loadId.current
    const keepReport = !!result?.apply
    setBusy('language')
    try {
      const inv = await api.loadSaves(toInput(saves), lang, keepReport)
      if (stale()) return
      const all =
        analysis &&
        (await api.plan(
          { saves: toInput(saves), only: null, startBox, keepBoxNames, fixes },
          lang,
          keepReport,
        ))
      if (stale()) return
      const sim = simulation && !result ? await api.plan(transferInput(), lang) : null
      if (stale()) return
      setInventory(inv)
      if (all) setAnalysis(keepReport ? keepStatuses(analysis, all) : all)
      // The selection may have changed in the meantime: an outdated simulation doesn't come back.
      if (sim) setSimulation((now) => (now === simulation ? sim : now))
    } catch (e) {
      if (!stale()) setError(e)
    } finally {
      if (!stale()) {
        // Also after an error: the old texts stay, without trying again in a loop.
        setDataLang(lang)
        setBusy(null)
      }
    }
  }, [inventory, analysis, simulation, result, saves, startBox, keepBoxNames, fixes, transferInput, reload])

  /** Reference status of each Pokémon: full analysis if there is one, otherwise the inventory. */
  const mons = useMemo(() => analysis?.mons ?? inventory?.mons ?? [], [analysis, inventory])

  return {
    dataLang,
    refreshLanguage,
    saves,
    updateSaves,
    reload: () => reload(saves),
    inventory,
    analysis,
    simulation,
    result,
    mons,
    selected,
    setSelection,
    capacity,
    startBox,
    setStartBox,
    keepBoxNames,
    setKeepBoxNames,
    show,
    closeShow: () => setShow(null),
    currentSave,
    setCurrentSave,
    pokemonFilter,
    setPokemonFilter,
    simulate,
    write,
    fixes,
    setFixes,
    plugin3ds,
    setPlugin3ds,
    bwConsole,
    setBwConsole,
    toasts,
    notify,
    hideToast,
    busy,
    error,
    clearError: () => setError(null),
  }
}

export type AppState = ReturnType<typeof useAppState>
