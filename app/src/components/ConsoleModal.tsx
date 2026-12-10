import { useState } from 'react'
import { api, errorMessage } from '../api'
import type { ConsoleDownload } from '../bindings/ConsoleDownload'
import type { ConsoleGame } from '../bindings/ConsoleGame'
import type { ConsoleOrigin } from '../bindings/ConsoleOrigin'
import { formatDateTime, gameName, useT } from '../i18n'
import { Icon } from './Icon'
import { Alert, Button, Modal, Rich, Spinner } from './ui'

const ADDRESS_KEY = 'gen3-to-bw.3ds-address'
const DEFAULT_ADDRESS = '3ds-ftpd.local'

function savedAddress(): string {
  return localStorage.getItem(ADDRESS_KEY) || DEFAULT_ADDRESS
}

/** "BW-20120521-102441" → date and time in the current language (otherwise the name as it is). */
function backupLabel(name: string): string {
  const m = name.match(/(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/)
  return m ? formatDateTime(new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])) : name
}

/**
 * Gets a Black/White save backed up by Checkpoint on the 3DS, through ftpd (Wi-Fi).
 * The 3DS is never changed here: we only list and download.
 */
export function ConsoleModal({
  onClose,
  onLoaded,
}: {
  onClose: () => void
  onLoaded: (d: ConsoleDownload) => void
}) {
  const t = useT()
  const [address, setAddress] = useState(savedAddress)
  const [games, setGames] = useState<ConsoleGame[] | null>(null)
  const [choice, setChoice] = useState<ConsoleOrigin | null>(null)
  const [busy, setBusy] = useState<'list' | 'get' | null>(null)
  const [error, setError] = useState<unknown>(null)

  const connect = async () => {
    setBusy('list')
    setError(null)
    setGames(null)
    setChoice(null)
    try {
      const list = await api.consoleList(address.trim())
      localStorage.setItem(ADDRESS_KEY, address.trim())
      setGames(list)
      const first = list[0]?.backups[0]
      if (first)
        setChoice({ address: address.trim(), folder: list[0].folder, backup: first.name, file: first.file })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }

  const download = async () => {
    if (!choice) return
    setBusy('get')
    setError(null)
    try {
      onLoaded(await api.consoleDownload(choice))
    } catch (e) {
      setError(e)
      setBusy(null)
    }
  }

  return (
    <Modal
      title={t.console.title}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={!!busy}>
            {t.common.cancel}
          </Button>
          <Button variant="primary" onClick={download} disabled={!choice || !!busy}>
            {busy === 'get' ? <Spinner /> : <Icon name="download" size={16} />}
            {t.console.use}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[13px] leading-relaxed text-ink-200">
          <Rich text={t.console.intro} />
        </p>

        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void connect()
          }}
        >
          <input
            className="field min-w-[240px] flex-1 px-3"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={t.console.placeholder}
            aria-label={t.console.address}
            spellCheck={false}
            autoFocus
          />
          <Button type="submit" disabled={!address.trim() || !!busy}>
            {busy === 'list' ? <Spinner /> : <Icon name="refresh" size={16} />}
            {t.console.connect}
          </Button>
        </form>

        {error != null && <Alert tone="bad">{errorMessage(error, t)}</Alert>}

        {games && games.length === 0 && <Alert tone="warn">{t.console.none}</Alert>}

        {games?.map((g) => (
          <section key={g.folder} className="rounded-xl border border-ink-700">
            <header className="flex items-center gap-2 border-b border-ink-700 px-4 py-3">
              <Icon name="gamepad" size={18} className="text-accent" />
              <span className="font-semibold">{t.console.game(gameName(t, g.game))}</span>
              <span className="text-[12px] text-ink-300">{g.code}</span>
            </header>
            <ul className="divide-y divide-ink-800">
              {g.backups.map((b) => {
                const active = choice?.folder === g.folder && choice.backup === b.name
                return (
                  <li key={b.name}>
                    <button
                      type="button"
                      onClick={() =>
                        setChoice({ address: address.trim(), folder: g.folder, backup: b.name, file: b.file })
                      }
                      className={`flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-[13px] transition ${
                        active ? 'bg-accent/10 text-ink-100' : 'text-ink-200 hover:bg-ink-800'
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${
                          active ? 'border-accent' : 'border-ink-500'
                        }`}
                      >
                        {active && <span className="h-2 w-2 rounded-full bg-accent" />}
                      </span>
                      <span className="font-medium">{backupLabel(b.name)}</span>
                      <span className="text-ink-300">{b.name}</span>
                      <span className="ml-auto text-ink-300">{b.file}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}

        <p className="text-[12px] text-ink-300">{t.console.note}</p>
      </div>
    </Modal>
  )
}
