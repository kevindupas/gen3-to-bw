import { useEffect, useRef, useState } from 'react'
import { SpritesContext } from './lib/settings'
import { Alert, Button, Modal, Spinner } from './components/ui'
import { BwScreen } from './screens/BwScreen'
import { PokemonScreen } from './screens/PokemonScreen'
import { SavesScreen } from './screens/SavesScreen'
import { TransferScreen } from './screens/TransferScreen'
import { useAppState, type Screen } from './state'

const STEPS: { id: Screen; label: string }[] = [
  { id: 'saves', label: 'Saves' },
  { id: 'pokemon', label: 'Pokémon 3G' },
  { id: 'bw', label: 'Aperçu Noir/Blanc' },
  { id: 'transfer', label: 'Transfert' },
]

const SPRITES_KEY = 'gen3-to-bw.sprites'

export default function App() {
  const app = useAppState()
  const [screen, setScreen] = useState<Screen>(
    () => (import.meta.env.DEV && (import.meta.env.VITE_DEMO_SCREEN as Screen | undefined)) || 'saves',
  )
  // Sprites activés par défaut ; désactivables dans les réglages (seul accès réseau de l'appli).
  const [sprites, setSprites] = useState(() => localStorage.getItem(SPRITES_KEY) !== '0')
  const [settings, setSettings] = useState(false)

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

  const toggleSprites = (on: boolean) => {
    setSprites(on)
    localStorage.setItem(SPRITES_KEY, on ? '1' : '0')
  }

  return (
    <SpritesContext.Provider value={sprites}>
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-6 border-b border-ink-700 bg-ink-900 px-6 py-3">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold tracking-tight">gen3-to-bw</span>
            <span className="text-[12px] text-ink-300">3G → Noir/Blanc</span>
          </div>
          <nav className="flex gap-1">
            {STEPS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                disabled={!enabled[s.id]}
                onClick={() => setScreen(s.id)}
                className={`flex min-h-[34px] items-center gap-2 rounded-lg px-3 text-[13px] transition disabled:cursor-not-allowed disabled:opacity-35 ${
                  screen === s.id
                    ? 'bg-ink-700 text-ink-100'
                    : 'text-ink-300 hover:bg-ink-800 hover:text-ink-100'
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                    screen === s.id ? 'bg-accent text-ink-950' : 'bg-ink-700'
                  }`}
                >
                  {i + 1}
                </span>
                {s.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {app.busy && (
              <span className="flex items-center gap-2 text-[13px] text-accent">
                <Spinner /> {app.busy}
              </span>
            )}
            <Button variant="ghost" onClick={() => setSettings(true)}>
              Réglages
            </Button>
          </div>
        </header>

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
        </Modal>
      )}
    </SpritesContext.Provider>
  )
}
