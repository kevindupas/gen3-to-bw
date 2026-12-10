import { useCallback, useMemo, useRef, useState } from 'react'
import { api, errorMessage } from './api'
import type { ConsoleOrigin } from './bindings/ConsoleOrigin'
import type { MonFix } from './bindings/MonFix'
import type { MonResult } from './bindings/MonResult'
import type { ReportDocument } from './bindings/ReportDocument'
import type { SavesInput } from './bindings/SavesInput'
import type { TransferInput } from './bindings/TransferInput'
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

/**
 * État de l'appli.
 * - `inventory` : `list` (cartes des saves, boîtes Noir/Blanc).
 * - `analysis` : `plan` sur tous les Pokémon, pour les badges (✅ ⚠️ ❌ 🔁).
 * - `simulation` : `plan` sur la sélection (emplacements cibles), périmé dès que la sélection change.
 * - `result` : `apply`.
 * - `fixes` : corrections demandées (CS, Lettre), appliquées par le CLI sur une copie de chaque Pokémon.
 */
/** Sélection ramenée au nombre de places : ce qui était déjà coché reste, le surplus ajouté est ignoré. */
function limit(prev: Set<string>, next: Set<string>, capacity: number | null): Set<string> {
  if (capacity === null || next.size <= capacity || next.size <= prev.size) return next
  const kept = [...next].filter((id) => prev.has(id))
  const added = [...next].filter((id) => !prev.has(id))
  return new Set([...kept, ...added.slice(0, Math.max(0, capacity - kept.length))])
}

const PLUGIN_3DS_KEY = 'gen3-to-bw.plugin-3ds'
const KEEP_NAMES_KEY = 'gen3-to-bw.keep-box-names'

export function useAppState() {
  const [saves, setSaves] = useState<Saves>({ gen3: [], bw: null, games: {} })
  const [inventory, setInventory] = useState<ReportDocument | null>(null)
  const [analysis, setAnalysis] = useState<ReportDocument | null>(null)
  const [simulation, setSimulation] = useState<ReportDocument | null>(null)
  const [result, setResult] = useState<ReportDocument | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  // 2 (par défaut) : la boîte 1 n'est pas touchée. 1, au choix de l'utilisateur : premier envoi directement
  // dans la boîte 1 ; si elle est occupée, le CLI déplace son contenu dans une boîte vide.
  const [startBox, setStartBoxRaw] = useState(2)
  /** Messages brefs en bas de l'écran, les 3 derniers au plus. */
  const [toasts, setToasts] = useState<{ id: number; message: string; ok: boolean }[]>([])
  const toastId = useRef(0)
  const notify = useCallback((message: string, ok = true) => {
    const id = ++toastId.current
    setToasts((list) => [...list.filter((t) => t.message !== message), { id, message, ok }].slice(-3))
  }, [])
  const hideToast = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])
  /** Option boîte 1 tout juste activée : la prochaine simulation annonce le résultat. */
  const announceBox1 = useRef(false)
  /** Garder les noms des boîtes au lieu de les renommer « Envoi N ». */
  const [keepBoxNames, setKeepBoxNamesRaw] = useState(() => localStorage.getItem(KEEP_NAMES_KEY) === '1')
  /** Spectacle plein écran pendant l'écriture. `message` : toast affiché à la fermeture, une fois la save vérifiée. */
  const [show, setShow] = useState<{ doc: ReportDocument; message: string | null } | null>(null)
  const [fixes, setFixesRaw] = useState<Fixes>({})
  /** Save 3G affichée sur l'écran Pokémon (choisie dans la liste de gauche). */
  const [currentSave, setCurrentSave] = useState(0)
  /** Filtre de l'écran Pokémon (dans la liste de gauche, sous la save affichée). */
  const [pokemonFilter, setPokemonFilter] = useState<Filter>('tous')
  /** Plugin 3DS (ftpd + Checkpoint) : désactivé par défaut, activable dans les réglages. */
  const [plugin3ds, setPlugin3dsState] = useState(() => localStorage.getItem(PLUGIN_3DS_KEY) === '1')
  const setPlugin3ds = useCallback(
    (on: boolean) => {
      setPlugin3dsState(on)
      localStorage.setItem(PLUGIN_3DS_KEY, on ? '1' : '0')
      notify(on ? 'Plugin « 3DS sans fil » activé.' : 'Plugin « 3DS sans fil » désactivé.')
    },
    [notify],
  )
  /** Save Noir/Blanc récupérée sur la 3DS (ftpd) : d'où elle vient, pour y renvoyer la save écrite. */
  const [bwConsole, setBwConsole] = useState<{ path: string; origin: ConsoleOrigin } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const loadId = useRef(0)

  /** Places disponibles : boîtes entièrement vides et débloquées. Null sans save Noir/Blanc analysée. */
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
      setSimulation(null)
      setResult(null)
      setError(null)
      if (next.gen3.length === 0) {
        setInventory(null)
        setAnalysis(null)
        setSelected(new Set())
        // Sans save 3G, on ne peut pas encore interroger le CLI : la save Noir/Blanc sera lue avec elles.
        return
      }
      setBusy('Lecture des saves…')
      try {
        const inv = await api.loadSaves(toInput(next))
        if (id !== loadId.current) return
        setInventory(inv)
        let source: MonResult[] = inv.mons
        let places: number | null = null
        if (next.bw) {
          setBusy('Analyse : conversion et légalité de chaque Pokémon…')
          const all = await api.plan({
            saves: toInput(next),
            only: null,
            startBox: box,
            keepBoxNames,
            fixes: fx,
          })
          if (id !== loadId.current) return
          setAnalysis(all)
          source = all.mons
          places = all.summary?.freeSlotsBefore ?? null
        } else {
          setAnalysis(null)
        }
        // Par défaut : tout ce qui peut passer, dans la limite des places.
        const all = source.filter((m) => m.status === 'ok' || m.status === 'inventaire').map((m) => m.id)
        setSelected(limit(new Set(), new Set(all), places))
        if (places !== null)
          notify(
            `Analyse terminée : ${all.length} Pokémon transférables, ${places} places dans Noir/Blanc.`,
            places > 0,
          )
      } catch (e) {
        if (id !== loadId.current) return
        setError(errorMessage(e))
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
      // Autre save Noir/Blanc : l'option boîte 1 doit être choisie à nouveau.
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
   * Corrige (ou annule la correction de) un ou plusieurs Pokémon, puis relance l'analyse.
   * Un Pokémon qui devient transférable est coché ; un Pokémon qui ne l'est plus est décoché.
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
      setBusy('Vérification des corrections…')
      try {
        const all = await api.plan({ saves: toInput(saves), only: null, startBox, keepBoxNames, fixes: next })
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
        if (ok > 0) notify(`${ok} Pokémon corrigé${ok > 1 ? 's' : ''} : transférable${ok > 1 ? 's' : ''}.`)
        if (ko > 0)
          notify(
            `${ko} Pokémon corrigé${ko > 1 ? 's' : ''}, mais toujours pas transférable${ko > 1 ? 's' : ''}.`,
            false,
          )
        if (asked.length === 0) notify('Correction annulée.')
      } catch (e) {
        if (id === loadId.current) setError(errorMessage(e))
      } finally {
        if (id === loadId.current) setBusy(null)
      }
    },
    [fixes, saves, startBox, keepBoxNames, capacity, notify],
  )

  const simulate = useCallback(async () => {
    setBusy('Simulation…')
    setError(null)
    try {
      const doc = await api.plan(transferInput())
      setSimulation(doc)
      if (announceBox1.current) {
        const tp = doc.transporterPlan
        if (tp?.box1MovedTo)
          notify(
            `Boîte 1 libérée dans l’aperçu : ses ${tp.box1Occupied} Pokémon iront dans la boîte ${tp.box1MovedTo}.`,
          )
        else if (tp && tp.box1Occupied > 0)
          notify('Impossible de libérer la boîte 1 : pas assez de boîtes vides.', false)
        else notify('Le premier envoi ira directement dans la boîte 1.')
      } else if (doc.summary && doc.summary.missing > 0) {
        notify(`Il manque ${doc.summary.missing} places dans Noir/Blanc.`, false)
      } else if (doc.summary) {
        const n = doc.transporterPlan?.passCount ?? 0
        notify(
          `Simulation réussie : ${doc.summary.transferred} Pokémon placés dans ${n} boîte${n > 1 ? 's' : ''}.`,
        )
      }
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      announceBox1.current = false
      setBusy(null)
    }
  }, [transferInput, notify])

  const write = useCallback(
    async (output: string) => {
      unlockSound()
      setBusy('Écriture de la save et vérification…')
      setError(null)
      if (simulation) setShow({ doc: simulation, message: null })
      try {
        const doc = await api.apply(transferInput(), output)
        setResult(doc)
        if (doc.apply?.verified) {
          const n = doc.apply.written
          const moved = doc.transporterPlan?.box1MovedTo
          const message = `Save écrite et vérifiée : ${n} Pokémon ajouté${n > 1 ? 's' : ''}${moved ? `, ancienne boîte 1 rangée dans la boîte ${moved}` : ''}.`
          setShow((s) => s && { ...s, message })
        } else {
          setShow(null)
          playSound('error')
          notify(
            doc.apply
              ? 'La vérification de la save écrite a échoué : ne l’utilise pas.'
              : 'Rien n’a été écrit : pas assez de place dans Noir/Blanc.',
            false,
          )
        }
        return doc
      } catch (e) {
        setShow(null)
        playSound('error')
        setError(errorMessage(e))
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
      notify(
        on
          ? 'Tes noms de boîtes seront gardés.'
          : 'Les boîtes remplies seront renommées « Envoi 1 », « Envoi 2 »…',
      )
    },
    [notify],
  )

  /** Statut de référence de chaque Pokémon : analyse complète si dispo, sinon inventaire. */
  const mons = useMemo(() => analysis?.mons ?? inventory?.mons ?? [], [analysis, inventory])

  return {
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
