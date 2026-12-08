import { useEffect, useRef, useState } from 'react'
import { SpritesContext } from './lib/settings'
import { Icon, type IconName } from './components/Icon'
import { JournalSettings } from './components/JournalSettings'
import { Logo } from './components/Logo'
import { Alert, Button, Modal, Spinner } from './components/ui'
import { BwScreen } from './screens/BwScreen'
import { PokemonScreen } from './screens/PokemonScreen'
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
  const [settings, setSettings] = useState(() => import.meta.env.DEV && !!import.meta.env.VITE_DEMO_SETTINGS)

  const current = STEPS.findIndex((s) => s.id === screen)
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
  }

  return (
    <SpritesContext.Provider value={sprites}>
      <div className="flex h-full">
        {/* Rail de navigation : les 4 étapes, puis les réglages en bas. */}
        <nav className="flex w-[84px] shrink-0 flex-col items-center gap-1 border-r border-ink-800 bg-ink-950 py-4">
          <div className="mb-4">
            <Logo size={38} />
          </div>
          {STEPS.map((s, i) => {
            const active = screen === s.id
            const done = i < current && enabled[s.id]
            return (
              <button
                key={s.id}
                type="button"
                disabled={!enabled[s.id]}
                onClick={() => setScreen(s.id)}
                title={s.hint}
                className={`relative flex w-[68px] flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] leading-tight transition disabled:cursor-not-allowed disabled:opacity-35 ${
                  active ? 'bg-ink-800 text-accent' : 'text-ink-300 hover:bg-ink-900 hover:text-ink-100'
                }`}
              >
                <Icon name={s.icon} size={22} strokeWidth={1.7} />
                <span className={`text-center ${active ? 'font-semibold text-ink-100' : ''}`}>{s.label}</span>
                {done && !active && (
                  <span className="absolute top-2 right-3 h-1.5 w-1.5 rounded-full bg-ok" />
                )}
              </button>
            )
          })}
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => setSettings(true)}
            className="flex w-[68px] flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] text-ink-300 transition hover:bg-ink-900 hover:text-ink-100"
          >
            <Icon name="gear" size={22} strokeWidth={1.7} />
            Réglages
          </button>
        </nav>

        <div className="relative flex min-w-0 flex-1 flex-col">
          {app.busy && (
            <div className="absolute top-3 right-4 z-40 flex max-w-[420px] items-center gap-2 rounded-lg border border-ink-700 bg-ink-850 px-3 py-2 text-[13px] text-ink-200">
              <Spinner /> <span className="truncate">{app.busy}</span>
            </div>
          )}
          {app.error && (
            <div className="px-6 pt-4">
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

          <main className="min-h-0 flex-1">
            {screen === 'saves' && <SavesScreen app={app} onNext={() => setScreen('pokemon')} />}
            {screen === 'pokemon' && <PokemonScreen app={app} onNext={() => setScreen('bw')} />}
            {screen === 'bw' && <BwScreen app={app} onNext={() => setScreen('transfer')} />}
            {screen === 'transfer' && <TransferScreen app={app} />}
          </main>
        </div>
      </div>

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
            <input
              type="checkbox"
              className="mt-1"
              checked={sprites}
              onChange={(e) => toggleSprites(e.target.checked)}
            />
            <span>
              <span className="font-medium">Afficher les sprites (PokeAPI)</span>
              <span className="block text-[13px] text-ink-300">
                Sprites Noir/Blanc téléchargés à la demande depuis le dépôt GitHub de PokeAPI, puis gardés en
                cache. C'est le seul accès réseau de l'appli. Hors ligne, le numéro et le nom s'affichent à la
                place.
              </span>
            </span>
          </label>
          <JournalSettings onCleared={() => void app.reload()} />
        </Modal>
      )}
    </SpritesContext.Provider>
  )
}
