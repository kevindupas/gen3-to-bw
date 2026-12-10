import { useCallback, useState } from 'react'
import { api } from '../api'
import type { VcReportDocument } from '../bindings/VcReportDocument'
import { getLang, getT, type Lang } from '../i18n'

/** State of the Gen 1/2 page, kept by App so that it survives a page change. */
export type VcState = {
  path: string | null
  doc: VcReportDocument | null
  /** Language the texts of `doc` were produced in. */
  docLang: Lang | null
  error: unknown
  busy: boolean
  check: (path: string) => Promise<void>
}

export function useVc(notify: (message: string, ok?: boolean) => void): VcState {
  const [path, setPath] = useState<string | null>(null)
  const [doc, setDoc] = useState<VcReportDocument | null>(null)
  const [docLang, setDocLang] = useState<Lang | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  const check = useCallback(
    async (p: string) => {
      const lang = getLang()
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
    [notify],
  )

  return { path, doc, docLang, error, busy, check }
}
