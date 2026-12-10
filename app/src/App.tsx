import { useEffect, useRef, useState } from 'react'
import { SpritesContext } from './lib/settings'
import { playSound, setSoundsEnabled, soundsEnabled, unlockSound } from './lib/sound'
import { Icon, type IconName } from './components/Icon'
import { JournalSettings } from './components/JournalSettings'
import { Rail, type Page } from './components/Rail'
import { TransferShow } from './components/TransferShow'
import { Alert, Button, Modal, Spinner, Toast, Toggle } from './components/ui'
import { BwScreen } from './screens/BwScreen'
import { PokemonScreen } from './screens/PokemonScreen'
import { PluginsScreen } from './screens/PluginsScreen'
import { ReportScreen } from './screens/ReportScreen'
import { SavesScreen } from './screens/SavesScreen'
import { TransferScreen } from './screens/TransferScreen'
import { useAppState, type Screen } from './state'

const STEPS: { id: Screen; label: string; hint: string; icon: IconName }[] = [
  { id: 'saves', label: 'Saves', hint: 'Choisir les fichiers', icon: 'folder' },
  { id: 'pokemon', label: 'Pokémon 3G', hint: 'Trier et corriger', icon: 'pokeball' },
  { id: 'bw', label: 'Noir/Blanc', hint: 'Placer dans les boîtes', icon: 'box' },
  { id: 'transfer', label: 'Transfert', hint: 'Simuler et écrire', icon: 'swap' },
]

const SPRITES_KEY = 'gen3-to-bw.sprites'

export default function App() {
  const app = useAppState()
  const [screen, setScreen] = useState<Screen>(
    () => (import.meta.env.DEV && (import.meta.env.VITE_DEMO_SCREEN as Screen | undefined)) || 'saves',
  )
  // Sprites activés par défaut ; désactivables dans les réglages (seul accès réseau de l'appli).
  const [sprites, setSprites] = useState(() => localStorage.getItem(SPRITES_KEY) !== '0')
  const [sounds, setSounds] = useState(soundsEnabled)
  const [page, setPage] = useState<Page>('transfer')
  const [help, setHelp] = useState(false)
  const [settings, setSettings] = useState(() => import.meta.env.DEV && !!import.meta.env.VITE_DEMO_SETTINGS)

  const current = STEPS.findIndex((s) => s.id === screen)
  // Étapes au nom des jeux des saves chargées : « Émeraude », « Noir 2 »… (noms génériques sinon).
  const gen3Names = [...new Set(app.inventory?.gen3Saves.map((sv) => sv.gameName) ?? [])]
  const stepLabel = (id: Screen, fallback: string) =>
    id === 'pokemon' && gen3Names.length > 0
      ? gen3Names.length <= 2
        ? gen3Names.join(' + ')
        : `${gen3Names.length} jeux 3G`
      : id === 'bw' && app.inventory?.bwSave
        ? app.inventory.bwSave.gameName
        : fallback
  const ready = !!app.inventory?.bwSave
  const enabled: Record<Screen, boolean> = {
    saves: true,
    pokemon: !!app.inventory,
    bw: ready,
    transfer: ready && app.selected.size > 0,
  }

  // Développement uniquement : saves chargées au démarrage (VITE_DEMO_GEN3, VITE_DEMO_BW, VITE_DEMO_SCREEN).
  const demo = useRef(false)
  useEffect(() => {
    const gen3 = import.meta.env.VITE_DEMO_GEN3 as string | undefined
    if (!import.meta.env.DEV || !gen3 || demo.current) return
    demo.current = true
    app.updateSaves(() => ({
      gen3: gen3.split('|'),
      bw: (import.meta.env.VITE_DEMO_BW as string) || null,
      games: {},
    }))
  }, [app])

  // Démo (dev) sur les écrans Noir/Blanc et Transfert : simulation lancée une fois l'analyse prête.
  const demoSim = useRef(false)
  useEffect(() => {
    if (
      !import.meta.env.DEV ||
      !['bw', 'transfer'].includes(import.meta.env.VITE_DEMO_SCREEN as string) ||
      demoSim.current
    )
      return
    if (!app.analysis || app.busy || app.simulation) return
    demoSim.current = true
    void app.simulate()
  }, [app])

  const toggleSprites = (on: boolean) => {
    setSprites(on)
    localStorage.setItem(SPRITES_KEY, on ? '1' : '0')
    app.notify(on ? 'Sprites activés.' : 'Sprites désactivés.')
  }

  const toggleSounds = (on: boolean) => {
    setSounds(on)
    setSoundsEnabled(on)
    if (on) {
      unlockSound()
      setTimeout(() => playSound('success'), 60)
    }
    app.notify(on ? 'Sons activés.' : 'Sons désactivés.')
  }

  const show = app.show
  const leaving = show?.doc.mons.filter((m) => m.status === 'ok') ?? []

  return (
    <SpritesContext.Provider value={sprites}>
      <div className="app-bg" aria-hidden="true" />
      <div className="flex h-full gap-3 p-3">
        <Rail
          page={page}
          onPage={setPage}
          onHelp={() => setHelp(true)}
          onSettings={() => setSettings(true)}
        />

        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* Même hauteur que la place des feux au-dessus du rail : tout est aligné. */}
          <div data-tauri-drag-region className="h-8 shrink-0" />
          {/* Étapes du transfert */}
          <header data-tauri-drag-region className="flex shrink-0 items-start justify-center gap-3 pb-3">
            {page !== 'transfer' ? (
              <div className="flex min-h-[46px] items-center text-[15px] font-semibold text-ink-100">
                {page === 'plugins' ? 'Plugins' : 'Rapport'}
              </div>
            ) : (
              <nav className="flex items-center gap-0.5 rounded-2xl border border-ink-700 bg-ink-900/85 p-1">
                {STEPS.map((s, i) => {
                  const active = screen === s.id
                  const done = i < current && enabled[s.id]
                  return (
                    <div key={s.id} className="flex items-center">
                      {i > 0 && <Icon name="chevron-right" size={14} className="mx-0.5 text-ink-500" />}
                      <button
                        type="button"
                        disabled={!enabled[s.id]}
                        onClick={() => setScreen(s.id)}
                        title={s.hint}
                        className={`flex min-h-[38px] items-center gap-2 rounded-xl px-3.5 text-[14px] transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          active
                            ? 'bg-ink-700 font-semibold text-ink-100'
                            : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
                        }`}
                      >
                        <span
                          className={`flex h-[22px] w-[22px] items-center justify-center rounded-full text-[12px] font-semibold ${
                            active
                              ? 'bg-accent text-ink-950'
                              : done
                                ? 'bg-ok/20 text-ok'
                                : 'bg-ink-800 text-ink-300'
                          }`}
                        >
                          {done && !active ? <Icon name="check" size={13} strokeWidth={3} /> : i + 1}
                        </span>
                        <span className={active ? '' : 'hidden min-[1000px]:inline'}>
                          {stepLabel(s.id, s.label)}
                        </span>
                      </button>
                    </div>
                  )
                })}
              </nav>
            )}
            {app.busy && (
              <div className="absolute right-0 flex max-w-[340px] items-center gap-2 rounded-xl border border-ink-700 bg-ink-900/85 px-3 py-2 text-[13px] text-ink-200">
                <Spinner /> <span className="truncate">{app.busy}</span>
              </div>
            )}
          </header>
          {app.error && (
            <div className="pb-3">
              <Alert tone="bad">
                <div className="flex items-start justify-between gap-4">
                  <span className="whitespace-pre-line">{app.error}</span>
                  <Button variant="ghost" onClick={app.clearError}>
                    Fermer
                  </Button>
                </div>
              </Alert>
            </div>
          )}

          <main className="@container min-h-0 flex-1 overflow-hidden rounded-2xl border border-ink-700 bg-ink-950/60">
            {page === 'plugins' && <PluginsScreen app={app} />}
            {page === 'report' && <ReportScreen notify={app.notify} />}
            {page === 'transfer' && screen === 'saves' && (
              <SavesScreen app={app} onNext={() => setScreen('pokemon')} />
            )}
            {page === 'transfer' && screen === 'pokemon' && (
              <PokemonScreen app={app} onNext={() => setScreen('bw')} />
            )}
            {page === 'transfer' && screen === 'bw' && (
              <BwScreen app={app} onNext={() => setScreen('transfer')} />
            )}
            {page === 'transfer' && screen === 'transfer' && <TransferScreen app={app} />}
          </main>
        </div>
      </div>

      {show && (
        <TransferShow
          mons={leaving}
          games={[
            ...new Set(
              show.doc.gen3Saves
                .filter((sv) => leaving.some((m) => m.source.saveId === sv.id))
                .map((sv) => sv.game),
            ),
          ]}
          bwGame={show.doc.bwSave?.game ?? 'B'}
          bwName={show.doc.bwSave?.gameName ?? 'Noir/Blanc'}
          ready={show.message !== null}
          onArrived={() => playSound('success')}
          onClose={() => {
            app.closeShow()
            if (show.message) app.notify(show.message)
          }}
        />
      )}

      <div className="pointer-events-none fixed top-4 right-6 z-60 flex max-w-[460px] flex-col items-end gap-2">
        {app.toasts.map((t) => (
          <Toast key={t.id} message={t.message} ok={t.ok} onDone={() => app.hideToast(t.id)} />
        ))}
      </div>

      {help && (
        <Modal
          title="Comment ça marche"
          onClose={() => setHelp(false)}
          footer={
            <Button variant="primary" onClick={() => setHelp(false)}>
              Fermer
            </Button>
          }
        >
          <ol className="list-decimal space-y-2.5 pl-5 text-[14px] leading-relaxed">
            <li>Ajoute tes saves 3G et la save Noir/Blanc extraite avec Checkpoint.</li>
            <li>Coche les Pokémon à transférer ; corrige ceux qui ont une CS ou une Lettre.</li>
            <li>
              Vérifie l’aperçu : une boîte par fournée de 30. Tu peux y libérer la boîte 1 et garder tes noms
              de boîtes.
            </li>
            <li>Simule, puis écris la save. Tes saves d’origine ne sont jamais modifiées.</li>
            <li>Remets la save sur la cartouche avec Checkpoint (Restore).</li>
            <li>
              C’est fini : tes Pokémon sont dans le jeu. Plus tard, si tu veux les envoyer plus loin :
              mets-les dans la boîte 1, sauvegarde, puis lance Poké Transporter. Ensuite Pokémon Bank → HOME →
              Écarlate/Violet.
            </li>
          </ol>
        </Modal>
      )}

      {settings && (
        <Modal
          title="Réglages"
          onClose={() => setSettings(false)}
          footer={
            <Button variant="primary" onClick={() => setSettings(false)}>
              Fermer
            </Button>
          }
        >
          <label className="flex cursor-pointer items-start gap-3">
            <span className="mt-0.5">
              <Toggle checked={sprites} onChange={toggleSprites} />
            </span>
            <span>
              <span className="font-medium">Afficher les sprites (PokeAPI)</span>
              <span className="block text-[13px] text-ink-300">
                Sprites Noir/Blanc téléchargés à la demande depuis le dépôt GitHub de PokeAPI, puis gardés en
                cache. C'est le seul accès Internet de l'appli. Hors ligne, le numéro et le nom s'affichent à
                la place.
              </span>
            </span>
          </label>
          <label className="mt-5 flex cursor-pointer items-start gap-3 border-t border-ink-700 pt-5">
            <span className="mt-0.5">
              <Toggle checked={sounds} onChange={toggleSounds} />
            </span>
            <span>
              <span className="font-medium">Sons</span>
              <span className="block text-[13px] text-ink-300">
                Petits sons pendant le transfert, à l’arrivée des Pokémon et à l’envoi sur la 3DS.
              </span>
            </span>
          </label>
          <JournalSettings
            onCleared={() => {
              app.notify('Journal vidé : l’ancien est archivé à côté.')
              void app.reload()
            }}
          />
        </Modal>
      )}
    </SpritesContext.Provider>
  )
}
