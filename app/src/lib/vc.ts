import { useCallback, useState } from 'react'
import { api } from '../api'
import type { ConsoleOrigin } from '../bindings/ConsoleOrigin'
import type { ConsoleUpload } from '../bindings/ConsoleUpload'
import type { VcReportDocument } from '../bindings/VcReportDocument'
import { getLang, getT, type Lang } from '../i18n'

/** State of the Gen 1/2 page, kept by App so that it survives a page change. */
export type VcState = {
  path: string | null
  doc: VcReportDocument | null
  /** Language the texts of `doc` were produced in. */
  docLang: Lang | null
  /** Checkpoint backup the save was downloaded from, when it comes from the 3DS. */
  origin: ConsoleOrigin | null
  /** Last save sent to the 3DS (its path and the new backup), kept while that save is on the page. */
  sent: { path: string; up: ConsoleUpload } | null
  setSent: (s: { path: string; up: ConsoleUpload } | null) => void
  error: unknown
  busy: boolean
  /** `origin`: the save comes from the 3DS. Left out: the one of the current save is kept if it's the same file. */
  check: (path: string, origin?: ConsoleOrigin | null) => Promise<void>
}

export function useVc(notify: (message: string, ok?: boolean) => void): VcState {
  const [path, setPath] = useState<string | null>(null)
  const [doc, setDoc] = useState<VcReportDocument | null>(null)
  const [docLang, setDocLang] = useState<Lang | null>(null)
  const [origin, setOrigin] = useState<ConsoleOrigin | null>(null)
  const [sent, setSent] = useState<{ path: string; up: ConsoleUpload } | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  const check = useCallback(
    async (p: string, from?: ConsoleOrigin | null) => {
      const lang = getLang()
      if (from !== undefined) setOrigin(from)
      else setOrigin((o) => (p === path ? o : null))
      setPath(p)
      setBusy(true)
      setError(null)
      try {
        const d = await api.checkVc(p, lang)
        setDoc(d)
        setDocLang(lang)
        notify(getT().vc.checked(d.save.gameName, d.save.trainerName))
      } catch (e) {
        setDoc(null)
        setError(e)
      } finally {
        setBusy(false)
      }
    },
    [notify, path],
  )

  return { path, doc, docLang, origin, sent, setSent, error, busy, check }
}
