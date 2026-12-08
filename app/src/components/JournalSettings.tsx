import { useEffect, useState } from 'react'
import { api, errorMessage } from '../api'
import type { JournalInfo } from '../bindings/JournalInfo'
import { Alert, Button } from './ui'

/**
 * Réglages : journal des Pokémon déjà transférés. Ils ne sont plus proposés aux transferts suivants
 * (les saves 3G ne sont jamais modifiées). Le vider l'archive à côté, il n'est jamais supprimé.
 */
export function JournalSettings({ onCleared }: { onCleared: () => void }) {
  const [info, setInfo] = useState<JournalInfo | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    api
      .journalInfo()
      .then(setInfo)
      .catch((e: unknown) => setErr(errorMessage(e)))
  }, [])

  const clear = async () => {
    try {
      setInfo(await api.clearJournal())
      setConfirm(false)
      onCleared()
    } catch (e) {
      setErr(errorMessage(e))
    }
  }

  return (
    <div className="mt-5 border-t border-ink-700 pt-5">
      <div className="font-medium">Journal des transferts</div>
      <p className="mt-1 text-[13px] text-ink-300">
        {info === null
          ? 'Lecture…'
          : info.count === 0
            ? 'Aucun Pokémon transféré pour l’instant.'
            : `${info.count} Pokémon déjà écrits dans une save Noir/Blanc vérifiée : ils sont marqués « déjà transféré » et ne sont plus proposés.`}
      </p>
      {info && <p className="mt-1 truncate font-mono text-[11px] text-ink-300">{info.path}</p>}
      {err && (
        <div className="mt-3">
          <Alert tone="bad">{err}</Alert>
        </div>
      )}
      {info && info.count > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {confirm ? (
            <>
              <span className="text-[13px]">
                Ces Pokémon seront à nouveau proposés. L’ancien journal est gardé.
              </span>
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                Annuler
              </Button>
              <Button onClick={() => void clear()}>Vider le journal</Button>
            </>
          ) : (
            <Button onClick={() => setConfirm(true)}>Vider le journal…</Button>
          )}
        </div>
      )}
    </div>
  )
}
