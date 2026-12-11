import { useState } from 'react'
import { api, errorMessage } from '../api'
import type { ConsoleDownload } from '../bindings/ConsoleDownload'
import type { ConsoleGame } from '../bindings/ConsoleGame'
import type { ConsoleOrigin } from '../bindings/ConsoleOrigin'
import type { VcReportDocument } from '../bindings/VcReportDocument'
import { formatDateTime, gameName, LANG_NAMES, useT, type Lang } from '../i18n'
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

/** Name of a Virtual Console game's language, in that language. */
function langName(code: string | undefined): string {
  if (!code) return ''
  return code === 'ko' ? '한국어' : (LANG_NAMES[code as Lang] ?? code)
}

/** Same rule as the Rust side (`console::vc_compatible`), which checks it again before sending. */
function vcCompatible(g: ConsoleGame, doc: VcReportDocument): boolean {
  const group = (x: string) => ({ RD: 1, GN: 1, BU: 1, YW: 2, GD: 3, SI: 3, C: 4 })[x] ?? 0
  return (
    g.language !== 'ko' &&
    (g.language === 'ja') === (doc.transferLanguage === 'ja') &&
    group(g.game) !== 0 &&
    group(g.game) === group(doc.transferGame)
  )
}

/** Address field and Connect button, shared by the two modals. */
function AddressForm({
  address,
  setAddress,
  busy,
  onConnect,
}: {
  address: string
  setAddress: (a: string) => void
  busy: boolean
  onConnect: () => void
}) {
  const t = useT()
  return (
    <form
      className="flex flex-wrap items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        onConnect()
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
      <Button type="submit" disabled={!address.trim() || busy}>
        {busy ? <Spinner /> : <Icon name="refresh" size={16} />}
        {t.console.connect}
      </Button>
    </form>
  )
}

/** One game and its backups, one of them picked. */
function GameBackups({
  g,
  choice,
  onPick,
}: {
  g: ConsoleGame
  choice: ConsoleOrigin | null
  onPick: (backup: { name: string; file: string }) => void
}) {
  const t = useT()
  return (
    <section className="rounded-xl border border-ink-700">
      <header className="flex items-center gap-2 border-b border-ink-700 px-4 py-3">
        <Icon name={g.language ? 'gameboy' : 'gamepad'} size={18} className="text-accent" />
        <span className="font-semibold">{t.console.game(gameName(t, g.game))}</span>
        {g.language && <span className="text-[12px] text-ink-200">{langName(g.language)}</span>}
        <span className="text-[12px] text-ink-300">{g.code}</span>
      </header>
      <ul className="divide-y divide-ink-800">
        {g.backups.map((b) => {
          const active = choice?.folder === g.folder && choice.backup === b.name
          return (
            <li key={b.name}>
              <button
                type="button"
                onClick={() => onPick(b)}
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
  )
}

/**
 * Gets a save backed up by Checkpoint on the 3DS, through ftpd (Wi-Fi): a Black/White cartridge,
 * or (`vc`) a Gen 1/2 Virtual Console game. The 3DS is never changed here: we only list and download.
 */
export function ConsoleModal({
  onClose,
  onLoaded,
  vc = false,
  gen7 = false,
}: {
  onClose: () => void
  onLoaded: (d: ConsoleDownload) => void
  vc?: boolean
  /** Sun, Moon, Ultra Sun or Ultra Moon. */
  gen7?: boolean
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
      const list = await (gen7 ? api.consoleListGen7 : vc ? api.consoleListVc : api.consoleList)(
        address.trim(),
      )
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
      onLoaded(
        await (gen7 ? api.consoleDownloadGen7 : vc ? api.consoleDownloadVc : api.consoleDownload)(choice),
      )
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

        <AddressForm
          address={address}
          setAddress={setAddress}
          busy={!!busy}
          onConnect={() => void connect()}
        />

        {error != null && <Alert tone="bad">{errorMessage(error, t)}</Alert>}

        {games && games.length === 0 && (
          <Alert tone="warn">{gen7 ? t.adv.consoleNone : vc ? t.vc.none : t.console.none}</Alert>
        )}

        {games?.map((g) => (
          <GameBackups
            key={g.folder}
            g={g}
            choice={choice}
            onPick={(b) =>
              setChoice({ address: address.trim(), folder: g.folder, backup: b.name, file: b.file })
            }
          />
        ))}

        <p className="text-[12px] text-ink-300">{t.console.note}</p>
      </div>
    </Modal>
  )
}

/**
 * Puts a checked Gen 1/2 save into a Virtual Console game of the 3DS: one of the game's Checkpoint
 * backups is copied to a new folder with the save in it, then read back. Nothing is overwritten.
 * Only on the user's click.
 */
export function VcSendModal({
  doc,
  error: sendError,
  onClose,
  onSend,
}: {
  doc: VcReportDocument
  /** Error of the last send (the page sends, and shows the animation meanwhile). */
  error: unknown
  onClose: () => void
  onSend: (choice: ConsoleOrigin) => void
}) {
  const t = useT()
  const [address, setAddress] = useState(savedAddress)
  const [games, setGames] = useState<ConsoleGame[] | null>(null)
  const [choice, setChoice] = useState<ConsoleOrigin | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const fits = games?.filter((g) => g.backups.length > 0 && vcCompatible(g, doc)) ?? []
  const others = games?.filter((g) => !fits.includes(g)) ?? []
  const picked = fits.find((g) => g.folder === choice?.folder)
  const langDiffers =
    picked?.language != null && picked.language !== 'ja' && picked.language !== doc.transferLanguage
  const shownError = error ?? sendError

  const connect = async () => {
    setBusy(true)
    setError(null)
    setGames(null)
    setChoice(null)
    try {
      const list = await api.consoleListVc(address.trim())
      localStorage.setItem(ADDRESS_KEY, address.trim())
      setGames(list)
      const first = list.find((g) => g.backups.length > 0 && vcCompatible(g, doc))
      if (first)
        setChoice({
          address: address.trim(),
          folder: first.folder,
          backup: first.backups[0].name,
          file: first.backups[0].file,
        })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={t.vc.sendTitle}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t.common.cancel}
          </Button>
          <Button variant="primary" onClick={() => choice && onSend(choice)} disabled={!choice || busy}>
            <Icon name="arrow-right" size={16} strokeWidth={2.4} />
            {t.vc.sendButton}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[13px] leading-relaxed text-ink-200">
          <Rich text={t.vc.sendIntro} />
        </p>
        <AddressForm address={address} setAddress={setAddress} busy={busy} onConnect={() => void connect()} />
        {shownError != null && <Alert tone="bad">{errorMessage(shownError, t)}</Alert>}
        {games && fits.length === 0 && <Alert tone="warn">{t.vc.sendNone}</Alert>}
        {fits.map((g) => (
          <GameBackups
            key={g.folder}
            g={g}
            choice={choice}
            onPick={(b) =>
              setChoice({ address: address.trim(), folder: g.folder, backup: b.name, file: b.file })
            }
          />
        ))}
        {langDiffers && (
          <Alert tone="warn">
            {t.vc.langMismatch(langName(picked.language ?? undefined), langName(doc.transferLanguage))}
          </Alert>
        )}
        {others.length > 0 && (
          <p className="text-[12px] text-ink-300">
            {t.vc.incompatible(
              others
                .map((g) => `${t.console.game(gameName(t, g.game))} (${langName(g.language ?? undefined)})`)
                .join(', '),
            )}
          </p>
        )}
      </div>
    </Modal>
  )
}

/**
 * Puts a Sun/Moon/Ultra save written by PokeHop into its game on the 3DS: one of the game's
 * Checkpoint backups is copied to a new folder with the save in it, then read back. Nothing is
 * overwritten. Only on the user's click.
 */
export function Gen7SendModal({
  game,
  busy: sending,
  error: sendError,
  onClose,
  onSend,
}: {
  /** Game of the save (`SN`, `MN`, `US`, `UM`): only its backups are offered. */
  game: string
  busy: boolean
  error: unknown
  onClose: () => void
  onSend: (choice: ConsoleOrigin) => void
}) {
  const t = useT()
  const [address, setAddress] = useState(savedAddress)
  const [games, setGames] = useState<ConsoleGame[] | null>(null)
  const [choice, setChoice] = useState<ConsoleOrigin | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const fits = games?.filter((g) => g.game === game && g.backups.length > 0) ?? []
  const shownError = error ?? sendError

  const connect = async () => {
    setBusy(true)
    setError(null)
    setGames(null)
    setChoice(null)
    try {
      const list = await api.consoleListGen7(address.trim())
      localStorage.setItem(ADDRESS_KEY, address.trim())
      setGames(list)
      const first = list.find((g) => g.game === game && g.backups.length > 0)
      if (first)
        setChoice({
          address: address.trim(),
          folder: first.folder,
          backup: first.backups[0].name,
          file: first.backups[0].file,
        })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={t.adv.sendTitle}
      onClose={busy || sending ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy || sending}>
            {t.common.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={() => choice && onSend(choice)}
            disabled={!choice || busy || sending}
          >
            {sending ? <Spinner /> : <Icon name="arrow-right" size={16} strokeWidth={2.4} />}
            {sending ? t.adv.sending : t.adv.sendButton}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[13px] leading-relaxed text-ink-200">
          <Rich text={t.adv.sendIntro} />
        </p>
        <AddressForm
          address={address}
          setAddress={setAddress}
          busy={busy || sending}
          onConnect={() => void connect()}
        />
        {shownError != null && <Alert tone="bad">{errorMessage(shownError, t)}</Alert>}
        {games && fits.length === 0 && <Alert tone="warn">{t.adv.sendNone(gameName(t, game))}</Alert>}
        {fits.map((g) => (
          <GameBackups
            key={g.folder}
            g={g}
            choice={choice}
            onPick={(b) =>
              setChoice({ address: address.trim(), folder: g.folder, backup: b.name, file: b.file })
            }
          />
        ))}
      </div>
    </Modal>
  )
}
