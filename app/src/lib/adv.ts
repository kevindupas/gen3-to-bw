import { useCallback, useState } from 'react'
import { api } from '../api'
import type { SmReportDocument } from '../bindings/SmReportDocument'
import { getLang, getT, type Lang } from '../i18n'

/** State of the advanced transfer page, kept by App so that it survives a page change. */
export type AdvState = {
  /** Starting save (Gen 1/2 for now). */
  from: string | null
  /** Arrival save (Sun, Moon, Ultra Sun, Ultra Moon). */
  to: string | null
  /** Simulation (`sm`), or the result of the write (`sm-apply`). */
  doc: SmReportDocument | null
  /** Language the texts of `doc` were produced in. */
  docLang: Lang | null
  error: unknown
  /** `check`: simulation running; `write`: the new save is being written. */
  busy: 'check' | 'write' | null
  /** Page shown: the two saves (`saves`), or the Pokémon once checked (`check`). */
  step: 'saves' | 'check'
  setStep: (step: 'saves' | 'check') => void
  setFrom: (path: string | null) => void
  setTo: (path: string | null) => void
  /** Simulation again (after a language change, or to refresh). */
  recheck: () => Promise<void>
  /** Writes a new arrival save; the two saves given are never changed. */
  write: () => Promise<SmReportDocument | null>
}

export function useAdv(notify: (message: string, ok?: boolean) => void): AdvState {
  const [from, setFromPath] = useState<string | null>(null)
  const [to, setToPath] = useState<string | null>(null)
  const [doc, setDoc] = useState<SmReportDocument | null>(null)
  const [docLang, setDocLang] = useState<Lang | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState<'check' | 'write' | null>(null)
  const [step, setStep] = useState<'saves' | 'check'>('saves')

  const plan = useCallback(async (f: string | null, t: string | null, jump = true) => {
    setDoc(null)
    setError(null)
    if (!f || !t) return
    const lang = getLang()
    setBusy('check')
    try {
      setDoc(await api.planSm(f, t, lang))
      setDocLang(lang)
      // A new pair of saves goes straight to the Pokémon; a re-check (language) stays on the page shown.
      if (jump) setStep('check')
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }, [])

  const setFrom = useCallback(
    (p: string | null) => {
      setFromPath(p)
      void plan(p, to)
    },
    [plan, to],
  )

  const setTo = useCallback(
    (p: string | null) => {
      setToPath(p)
      void plan(from, p)
    },
    [plan, from],
  )

  const recheck = useCallback(() => plan(from, to, false), [plan, from, to])

  const write = useCallback(async () => {
    if (!from || !to) return null
    const lang = getLang()
    setBusy('write')
    setError(null)
    try {
      const d = await api.applySm(from, to, lang)
      setDoc(d)
      setDocLang(lang)
      if (d.apply?.verified) notify(getT().adv.doneToast(d.apply.written, d.target.gameName))
      return d
    } catch (e) {
      setError(e)
      return null
    } finally {
      setBusy(null)
    }
  }, [from, to, notify])

  return { from, to, doc, docLang, error, busy, step, setStep, setFrom, setTo, recheck, write }
}
