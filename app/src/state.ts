import { useCallback, useMemo, useRef, useState } from 'react'
import { api, errorMessage } from './api'
import type { MonResult } from './bindings/MonResult'
import type { ReportDocument } from './bindings/ReportDocument'
import type { SavesInput } from './bindings/SavesInput'
import type { TransferInput } from './bindings/TransferInput'

export type Screen = 'saves' | 'pokemon' | 'bw' | 'transfer'

export type Saves = { gen3: string[]; bw: string | null; games: Record<string, string> }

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
 */
export function useAppState() {
  const [saves, setSaves] = useState<Saves>({ gen3: [], bw: null, games: {} })
  const [inventory, setInventory] = useState<ReportDocument | null>(null)
  const [analysis, setAnalysis] = useState<ReportDocument | null>(null)
  const [simulation, setSimulation] = useState<ReportDocument | null>(null)
  const [result, setResult] = useState<ReportDocument | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [startBox, setStartBoxRaw] = useState(1)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const loadId = useRef(0)

  const reload = useCallback(
    async (next: Saves, box = startBox) => {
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
        if (next.bw) {
          setBusy('Analyse : conversion et légalité de chaque Pokémon…')
          const all = await api.plan({ saves: toInput(next), only: null, startBox: box })
          if (id !== loadId.current) return
          setAnalysis(all)
          source = all.mons
        } else {
          setAnalysis(null)
        }
        // Par défaut : tout ce qui peut passer.
        setSelected(
          new Set(source.filter((m) => m.status === 'ok' || m.status === 'inventaire').map((m) => m.id)),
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
    [startBox],
  )

  const updateSaves = useCallback(
    (fn: (s: Saves) => Saves) => {
      const next = fn(saves)
      setSaves(next)
      void reload(next)
    },
    [saves, reload],
  )

  const transferInput = useCallback(
    (): TransferInput => ({ saves: toInput(saves), only: [...selected], startBox }),
    [saves, selected, startBox],
  )

  const simulate = useCallback(async () => {
    setBusy('Simulation…')
    setError(null)
    try {
      setSimulation(await api.plan(transferInput()))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }, [transferInput])

  const write = useCallback(
    async (output: string) => {
      setBusy('Écriture de la save et vérification…')
      setError(null)
      try {
        const doc = await api.apply(transferInput(), output)
        setResult(doc)
        return doc
      } catch (e) {
        setError(errorMessage(e))
        return null
      } finally {
        setBusy(null)
      }
    },
    [transferInput],
  )

  const setSelection = useCallback((fn: (s: Set<string>) => Set<string>) => {
    setSelected((prev) => fn(new Set(prev)))
    setSimulation(null)
    setResult(null)
  }, [])

  const setStartBox = useCallback((n: number) => {
    setStartBoxRaw(n)
    setSimulation(null)
    setResult(null)
  }, [])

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
    startBox,
    setStartBox,
    simulate,
    write,
    busy,
    error,
    clearError: () => setError(null),
  }
}

export type AppState = ReturnType<typeof useAppState>
