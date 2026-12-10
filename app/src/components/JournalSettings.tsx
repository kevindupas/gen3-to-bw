import { useEffect, useState } from 'react'
import { api, errorMessage } from '../api'
import type { JournalInfo } from '../bindings/JournalInfo'
import { useT } from '../i18n'
import { Alert, Button } from './ui'

/**
 * Settings: journal of the Pokémon already transferred. They are no longer offered for later transfers
 * (the Gen 3 saves are never changed). Clearing it archives it next to the new one, it is never deleted.
 */
export function JournalSettings({ onCleared }: { onCleared: () => void }) {
  const t = useT()
  const [info, setInfo] = useState<JournalInfo | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState<unknown>(null)

  useEffect(() => {
    api
      .journalInfo()
      .then(setInfo)
      .catch((e: unknown) => setErr(e))
  }, [])

  const clear = async () => {
    try {
      setInfo(await api.clearJournal())
      setConfirm(false)
      onCleared()
    } catch (e) {
      setErr(e)
    }
  }

  return (
    <div className="mt-5 border-t border-ink-700 pt-5">
      <div className="font-medium">{t.settings.journal}</div>
      <p className="mt-1 text-[13px] text-ink-300">
        {info === null
          ? t.settings.journalLoading
          : info.count === 0
            ? t.settings.journalEmpty
            : t.settings.journalCount(info.count)}
      </p>
      {info && <p className="mt-1 truncate font-mono text-[11px] text-ink-300">{info.path}</p>}
      {err != null && (
        <div className="mt-3">
          <Alert tone="bad">{errorMessage(err, t)}</Alert>
        </div>
      )}
      {info && info.count > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {confirm ? (
            <>
              <span className="text-[13px]">{t.settings.journalConfirm}</span>
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                {t.common.cancel}
              </Button>
              <Button onClick={() => void clear()}>{t.settings.journalClear}</Button>
            </>
          ) : (
            <Button onClick={() => setConfirm(true)}>{t.settings.journalClear}…</Button>
          )}
        </div>
      )}
    </div>
  )
}
